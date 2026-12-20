import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import {
  AffiliateClickRecord,
  PointTransaction,
  RewardCatalogItem,
  RewardRedemption,
  VrRealityConfig,
  VrUserAccess,
} from '../../models/types';
import { evaluateRedemptionEligibility } from '../pointsService';
import {
  applyAffiliateDecisionToWallet,
  applyPendingAffiliateClaimToWallet,
  applyPromotionalCreditToWallet,
  applyRedemptionFulfillmentToWallet,
  applyReferralVerificationToWallet,
  buildAffiliateApprovedTxId,
  buildAffiliateRejectedTxId,
  buildPromoTxId,
  buildRedemptionTxId,
  buildReferralApprovedTxId,
  computeDisplayedPendingPoints,
  computeNextVrAccessForRedemption,
  createEmptyWallet,
  DAY_MS,
  matchesCatalogPaymentCost,
  normalizeWallet,
  verifyWalletLedgerConsistency,
  WalletBalances,
} from '../walletLedger';

const ROOT_DIR = path.resolve(__dirname, '../../..');
const POINTS_SVC = fs.readFileSync(path.join(ROOT_DIR, 'src/services/pointsService.ts'), 'utf8');
const SHOP_SVC = fs.readFileSync(path.join(ROOT_DIR, 'src/services/shopService.ts'), 'utf8');
const REF_SVC = fs.readFileSync(path.join(ROOT_DIR, 'src/services/referralService.ts'), 'utf8');
const RULES_SRC = fs.readFileSync(path.join(ROOT_DIR, 'firestore.rules'), 'utf8');
const HUB_TSX = fs.readFileSync(
  path.join(ROOT_DIR, 'src/features/ecosystem/ZappStoreRewardsHub.tsx'),
  'utf8',
);

// ---------------------------------------------------------------------------
// Optimistic-Concurrency In-Memory Transaction Engine (mirrors Firestore OCC)
// ---------------------------------------------------------------------------
interface VersionedDoc {
  version: number;
  data: Record<string, unknown>;
}

class MockTransactionStore {
  private docs = new Map<string, VersionedDoc>();
  public retryCount = 0;

  set(docPath: string, data: Record<string, unknown>): void {
    const prev = this.docs.get(docPath);
    this.docs.set(docPath, {
      version: (prev?.version ?? 0) + 1,
      data: structuredClone(data),
    });
  }

  get(docPath: string): Record<string, unknown> | undefined {
    const entry = this.docs.get(docPath);
    return entry ? structuredClone(entry.data) : undefined;
  }

  has(docPath: string): boolean {
    return this.docs.has(docPath);
  }

  listPrefix(prefix: string): Array<{ path: string; data: Record<string, unknown> }> {
    const out: Array<{ path: string; data: Record<string, unknown> }> = [];
    for (const [k, v] of this.docs.entries()) {
      if (k.startsWith(prefix)) {
        out.push({ path: k, data: structuredClone(v.data) });
      }
    }
    return out;
  }

  async runTransaction<T>(
    fn: (tx: {
      get: (p: string) => Promise<Record<string, unknown> | undefined>;
      set: (p: string, data: Record<string, unknown>) => void;
      update: (p: string, patch: Record<string, unknown>) => void;
    }) => Promise<T>,
    maxAttempts = 8,
  ): Promise<T> {
    for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
      const readVersions = new Map<string, number>();
      const stagedWrites: Array<{ kind: 'set' | 'update'; path: string; data: Record<string, unknown> }> = [];

      const tx = {
        get: async (p: string) => {
          // Microtask yield forces genuine interleaving between concurrent Promise.all calls
          await Promise.resolve();
          const cur = this.docs.get(p);
          readVersions.set(p, cur?.version ?? 0);
          return cur ? structuredClone(cur.data) : undefined;
        },
        set: (p: string, data: Record<string, unknown>) => {
          stagedWrites.push({ kind: 'set', path: p, data: structuredClone(data) });
        },
        update: (p: string, patch: Record<string, unknown>) => {
          stagedWrites.push({ kind: 'update', path: p, data: structuredClone(patch) });
        },
      };

      const result = await fn(tx);

      // Optimistic conflict check: abort and retry if any read doc changed while executing
      let conflict = false;
      for (const [p, seenVersion] of readVersions.entries()) {
        const curVersion = this.docs.get(p)?.version ?? 0;
        if (curVersion !== seenVersion) {
          conflict = true;
          break;
        }
      }

      if (conflict) {
        this.retryCount += 1;
        continue;
      }

      // Atomic commit (all staged writes applied synchronously together)
      for (const w of stagedWrites) {
        if (w.kind === 'set') {
          this.set(w.path, w.data);
        } else {
          const existing = this.docs.get(w.path);
          if (!existing) throw new Error(`Document missing on update: ${w.path}`);
          this.set(w.path, { ...existing.data, ...w.data });
        }
      }
      return result;
    }
    throw new Error('Transaction aborted after maximum optimistic concurrency retries.');
  }
}

// Mirrors firestore.rules `isValidOwnerPendingAffiliateCreate` / `isValidOwnerPendingAffiliateUpdate`
function evalOwnerWalletPendingRule(params: {
  actorUid: string;
  targetWalletUid: string;
  walletBefore?: WalletBalances;
  walletAfter: WalletBalances;
  clickBefore?: { userUid: string; status: string; expectedPoints: number };
  clickAfter?: { userUid: string; status: string; expectedPoints: number };
  changedKeys: string[];
}): boolean {
  if (params.actorUid !== params.targetWalletUid) return false;
  const clickId = params.walletAfter.lastPendingClickId;
  if (!clickId || !params.clickBefore || !params.clickAfter) return false;
  const validTransition =
    params.clickBefore.userUid === params.actorUid &&
    params.clickBefore.status === 'clicked' &&
    params.clickAfter.userUid === params.actorUid &&
    params.clickAfter.status === 'pending_verification' &&
    params.clickAfter.expectedPoints === params.clickBefore.expectedPoints;
  if (!validTransition) return false;

  if (!params.walletBefore) {
    return (
      params.walletAfter.totalEarned === 0 &&
      params.walletAfter.approvedPoints === 0 &&
      params.walletAfter.redeemedPoints === 0 &&
      params.walletAfter.invitePoints === 0 &&
      params.walletAfter.redeemedVrTrials === 0 &&
      params.walletAfter.pendingPoints === params.clickBefore.expectedPoints
    );
  }
  const allowedKeys = new Set(['pendingPoints', 'lastPendingClickId', 'updatedAt']);
  if (!params.changedKeys.every((k) => allowedKeys.has(k))) return false;
  return (
    params.walletAfter.pendingPoints - params.walletBefore.pendingPoints ===
    params.clickBefore.expectedPoints
  );
}

// ---------------------------------------------------------------------------
// 1. Structural Verification
// ---------------------------------------------------------------------------
describe('Step 2 Structural Safeguards — Transactions & Rules', () => {
  it('verifies all wallet balance services use runTransaction and drop writeBatch mutations', () => {
    assert.match(POINTS_SVC, /runTransaction\(/);
    assert.ok(!POINTS_SVC.includes('writeBatch('), 'pointsService.ts must not use writeBatch for wallets');

    assert.match(SHOP_SVC, /runTransaction\(/);
    assert.ok(!SHOP_SVC.includes('writeBatch('), 'shopService.ts must not use writeBatch for wallets');

    assert.match(REF_SVC, /runTransaction\(/);
    // reviewReferralAdmin specifically must run inside runTransaction
    const refReviewBlock = REF_SVC.slice(REF_SVC.indexOf('export async function reviewReferralAdmin'));
    assert.match(refReviewBlock, /runTransaction\(/);
    assert.ok(!refReviewBlock.includes('writeBatch('));
  });

  it('verifies firestore.rules keeps Step 1 protections and enforces Step 2 pendingPoints & VR fulfillment locks', () => {
    // Step 1 preserved
    assert.match(RULES_SRC, /function matchesRewardCatalogForRedemption\(data, catalog\)/);
    assert.match(RULES_SRC, /function matchesPublishedShopProduct\(data, product\)/);
    assert.match(RULES_SRC, /match \/referralOwners\/\{userId\}/);

    // Step 2 additions
    assert.match(RULES_SRC, /function matchesPendingAffiliateTransition\(/);
    assert.match(RULES_SRC, /function isValidOwnerPendingAffiliateCreate\(/);
    assert.match(RULES_SRC, /function isValidOwnerPendingAffiliateUpdate\(/);
    assert.match(RULES_SRC, /existing\(\)\.status in \['clicked', 'pending_verification'\]/);
    assert.match(
      RULES_SRC,
      /incoming\(\)\.status != 'fulfilled'\s*\|\|\s*!\(existing\(\)\.category in \['vr_trial', 'vr_access'\]\)\s*\|\|\s*isVrRealityCallEnabled\(\)/,
    );
  });

  it('verifies ZappStoreRewardsHub avoids double-counting wallet.pendingPoints + pendingAffiliatePoints', () => {
    assert.match(HUB_TSX, /computeDisplayedPendingPoints\(wallet\.pendingPoints, pendingAffiliatePoints\)/);
    assert.ok(!HUB_TSX.includes('wallet.pendingPoints + pendingAffiliatePoints'));
  });
});

// ---------------------------------------------------------------------------
// 2. Duplicate Transactions, Concurrent Requests & Rollback Tests
// ---------------------------------------------------------------------------
describe('Wallet Transactions — Duplicate Prevention, Concurrency & Atomicity', () => {
  const baseVrConfig: Pick<VrRealityConfig, 'enabled' | 'trialDurationDays' | 'enabledTiers'> = {
    enabled: true,
    trialDurationDays: 7,
    enabledTiers: ['vr_lite', 'vr_plus'],
  };

  const themeReward: RewardCatalogItem = {
    id: 'rew_theme',
    title: 'Premium Theme',
    description: 'Studio theme unlock',
    category: 'premium_theme',
    costPoints: 150,
    costInvitePoints: 0,
    requiresVrEnabled: false,
    active: true,
    terms: 'Account unlock',
  };

  const vrTrialReward: RewardCatalogItem = {
    id: 'rew_vr_trial',
    title: 'VR Lite 7-Day Trial Pass',
    description: '7-day VR trial pass',
    category: 'vr_trial',
    costPoints: 250,
    costInvitePoints: 1,
    requiresVrEnabled: true,
    active: true,
    terms: 'No auto-charge',
  };

  const vrExtendReward: RewardCatalogItem = {
    id: 'rew_vr_ext',
    title: 'Extended VR Access Pack (+14 Days)',
    description: 'Add 14 extra days of VR Reality Call access.',
    category: 'vr_access',
    costPoints: 600,
    costInvitePoints: 0,
    requiresVrEnabled: true,
    active: true,
    terms: 'Manual renewal only',
  };

  const emptyVrAccess = (uid: string): Omit<VrUserAccess, 'updatedAt'> => ({
    uid,
    trialStatus: 'eligible',
    activePackageId: '',
    activePackageName: '',
    tier: 'none',
    expiresAtMs: 0,
    renewalStatus: 'none',
    purchaseHistoryCount: 0,
  });

  async function execApproveAffiliate(store: MockTransactionStore, clickId: string) {
    return store.runTransaction(async (tx) => {
      const clickPath = `affiliateClicks/${clickId}`;
      const txPath = `pointTransactions/${buildAffiliateApprovedTxId(clickId)}`;
      const click = (await tx.get(clickPath)) as unknown as AffiliateClickRecord | undefined;
      const existingTx = await tx.get(txPath);
      if (!click) throw new Error('Missing click');
      if (click.status === 'verified' || existingTx) throw new Error('Duplicate affiliate credit blocked');
      if (click.status === 'rejected') throw new Error('Already rejected');

      const walletPath = `pointWallets/${click.userUid}`;
      const cur = normalizeWallet(click.userUid, (await tx.get(walletPath)) as unknown as WalletBalances);
      const next = applyAffiliateDecisionToWallet(cur, {
        previousStatus: click.status,
        expectedPoints: click.expectedPoints,
        decision: 'verified',
        pointsToAward: click.expectedPoints,
      });

      tx.update(clickPath, { status: 'verified' });
      tx.set(walletPath, { ...next });
      tx.set(txPath, {
        userUid: click.userUid,
        sourceType: 'affiliate_purchase',
        sourceId: clickId,
        points: click.expectedPoints,
        invitePointsDelta: 0,
        status: 'approved',
        title: `Verified purchase: ${click.productName}`,
      });
    });
  }

  async function execRejectAffiliate(store: MockTransactionStore, clickId: string) {
    return store.runTransaction(async (tx) => {
      const clickPath = `affiliateClicks/${clickId}`;
      const txPath = `pointTransactions/${buildAffiliateRejectedTxId(clickId)}`;
      const click = (await tx.get(clickPath)) as unknown as AffiliateClickRecord | undefined;
      const existingTx = await tx.get(txPath);
      if (!click) throw new Error('Missing click');
      if (click.status === 'verified' || click.status === 'rejected' || existingTx) {
        throw new Error('Click already finalized');
      }
      const walletPath = `pointWallets/${click.userUid}`;
      const cur = normalizeWallet(click.userUid, (await tx.get(walletPath)) as unknown as WalletBalances);
      const next = applyAffiliateDecisionToWallet(cur, {
        previousStatus: click.status,
        expectedPoints: click.expectedPoints,
        decision: 'rejected',
        pointsToAward: 0,
      });
      tx.update(clickPath, { status: 'rejected' });
      tx.set(walletPath, { ...next });
      tx.set(txPath, {
        userUid: click.userUid,
        sourceType: 'affiliate_purchase',
        sourceId: clickId,
        points: 0,
        invitePointsDelta: 0,
        status: 'rejected',
        title: `Rejected claim: ${click.productName}`,
      });
    });
  }

  async function execPromoCredit(
    store: MockTransactionStore,
    uid: string,
    points: number,
    idempotencyKey: string,
  ) {
    return store.runTransaction(async (tx) => {
      const txId = buildPromoTxId(idempotencyKey);
      const txPath = `pointTransactions/${txId}`;
      const walletPath = `pointWallets/${uid}`;
      const [existingTx, rawWallet] = await Promise.all([tx.get(txPath), tx.get(walletPath)]);
      if (existingTx) throw new Error('Duplicate promo award blocked');
      const cur = normalizeWallet(uid, rawWallet as unknown as WalletBalances);
      const next = applyPromotionalCreditToWallet(cur, points);
      tx.set(walletPath, { ...next });
      tx.set(txPath, {
        userUid: uid,
        sourceType: 'promo',
        sourceId: txId,
        points,
        invitePointsDelta: 0,
        status: 'approved',
        title: 'Promo Bonus',
      });
    });
  }

  async function execApproveReferral(store: MockTransactionStore, inviteeUid: string) {
    return store.runTransaction(async (tx) => {
      const refPath = `referrals/${inviteeUid}`;
      const txPath = `pointTransactions/${buildReferralApprovedTxId(inviteeUid)}`;
      const [refDoc, existingTx] = await Promise.all([tx.get(refPath), tx.get(txPath)]);
      if (!refDoc) throw new Error('Referral missing');
      if (refDoc.invitePointAwarded === true || existingTx) {
        throw new Error('Duplicate referral reward blocked');
      }
      const inviterUid = String(refDoc.inviterUid);
      const walletPath = `pointWallets/${inviterUid}`;
      const cur = normalizeWallet(inviterUid, (await tx.get(walletPath)) as unknown as WalletBalances);
      const next = applyReferralVerificationToWallet(cur);
      tx.update(refPath, { status: 'verified', invitePointAwarded: true });
      tx.set(walletPath, { ...next });
      tx.set(txPath, {
        userUid: inviterUid,
        sourceType: 'referral_invite',
        sourceId: inviteeUid,
        points: 0,
        invitePointsDelta: 1,
        status: 'approved',
        title: `Verified invitation: ${String(refDoc.inviteeName)}`,
      });
    });
  }

  async function execFulfillRedemption(
    store: MockTransactionStore,
    redemptionId: string,
    nowMs: number,
  ) {
    return store.runTransaction(async (tx) => {
      const redPath = `rewardRedemptions/${redemptionId}`;
      const txPath = `pointTransactions/${buildRedemptionTxId(redemptionId)}`;
      const [red, existingTx] = await Promise.all([tx.get(redPath), tx.get(txPath)]);
      if (!red) throw new Error('Redemption not found');
      if (red.status === 'fulfilled' || red.status === 'rejected' || existingTx) {
        throw new Error('Duplicate redemption blocked');
      }

      const catalogPath = `rewardCatalog/${String(red.rewardId)}`;
      const vrCfgPath = 'appConfig/vrRealityCall';
      const userUid = String(red.userUid);
      const walletPath = `pointWallets/${userUid}`;
      const vrAccessPath = `vrAccess/${userUid}`;

      const [catalog, vrCfg, rawWallet, rawVrAccess] = await Promise.all([
        tx.get(catalogPath),
        tx.get(vrCfgPath),
        tx.get(walletPath),
        tx.get(vrAccessPath),
      ]);

      if (!catalog || catalog.active !== true) throw new Error('Inactive reward');
      const costPoints = Number(red.costPoints);
      const costInvitePoints = Number(red.costInvitePoints);
      if (
        !matchesCatalogPaymentCost(
          costPoints,
          costInvitePoints,
          catalog as unknown as RewardCatalogItem,
        )
      ) {
        throw new Error('Cost mismatch with trusted catalog');
      }

      const curWallet = normalizeWallet(userUid, rawWallet as unknown as WalletBalances);
      const nextWallet = applyRedemptionFulfillmentToWallet(curWallet, {
        costPoints,
        costInvitePoints,
        category: red.category as RewardRedemption['category'],
      });

      const curVr = (rawVrAccess as unknown as Omit<VrUserAccess, 'updatedAt'>) || emptyVrAccess(userUid);
      const nextVr = computeNextVrAccessForRedemption({
        uid: userUid,
        current: curVr,
        reward: {
          id: String(catalog.id),
          title: String(catalog.title),
          description: String(catalog.description),
          category: catalog.category as RewardCatalogItem['category'],
        },
        vrConfig: (vrCfg as unknown as VrRealityConfig) || {
          enabled: false,
          trialDurationDays: 7,
          enabledTiers: ['vr_lite'],
        },
        nowMs,
      });

      tx.set(walletPath, { ...nextWallet });
      tx.set(txPath, {
        userUid,
        sourceType: 'redemption',
        sourceId: redemptionId,
        points: -costPoints,
        invitePointsDelta: -costInvitePoints,
        status: 'redeemed',
        title: `Redeemed: ${String(red.rewardTitle)}`,
      });
      if (red.category === 'vr_trial' || red.category === 'vr_access') {
        tx.set(vrAccessPath, { ...nextVr });
      }
      tx.update(redPath, { status: 'fulfilled' });
    });
  }

  it('prevents duplicate credits on concurrent affiliate, promo, and referral requests', async () => {
    const store = new MockTransactionStore();
    store.set('pointWallets/alice', { ...createEmptyWallet('alice'), pendingPoints: 400 });
    store.set('affiliateClicks/clk_1', {
      id: 'clk_1',
      userUid: 'alice',
      productName: 'VR Headset',
      expectedPoints: 400,
      status: 'pending_verification',
    });
    store.set('referrals/bob', {
      inviterUid: 'alice',
      inviteeUid: 'bob',
      inviteeName: 'Bob',
      status: 'pending',
      invitePointAwarded: false,
    });

    // Fire 3 concurrent approvals for the SAME affiliate click
    const affResults = await Promise.allSettled([
      execApproveAffiliate(store, 'clk_1'),
      execApproveAffiliate(store, 'clk_1'),
      execApproveAffiliate(store, 'clk_1'),
    ]);
    assert.equal(affResults.filter((r) => r.status === 'fulfilled').length, 1);
    assert.equal(affResults.filter((r) => r.status === 'rejected').length, 2);

    // Fire 2 concurrent promo awards with the SAME idempotencyKey
    const promoResults = await Promise.allSettled([
      execPromoCredit(store, 'alice', 250, 'launch_campaign_1'),
      execPromoCredit(store, 'alice', 250, 'launch_campaign_1'),
    ]);
    assert.equal(promoResults.filter((r) => r.status === 'fulfilled').length, 1);

    // Fire 2 concurrent referral approvals for the SAME invitee
    const refResults = await Promise.allSettled([
      execApproveReferral(store, 'bob'),
      execApproveReferral(store, 'bob'),
    ]);
    assert.equal(refResults.filter((r) => r.status === 'fulfilled').length, 1);

    const wallet = store.get('pointWallets/alice') as unknown as WalletBalances;
    assert.equal(wallet.pendingPoints, 0);
    assert.equal(wallet.totalEarned, 650);
    assert.equal(wallet.approvedPoints, 650);
    assert.equal(wallet.invitePoints, 1);

    const txs = store
      .listPrefix('pointTransactions/')
      .map((d) => d.data as unknown as PointTransaction);
    const audit = verifyWalletLedgerConsistency(wallet, txs);
    assert.equal(audit.consistent, true, audit.issues.join('; '));
  });

  it('prevents lost updates when concurrent distinct wallet credits & redemptions run simultaneously', async () => {
    const store = new MockTransactionStore();
    store.set('pointWallets/alice', { ...createEmptyWallet('alice'), pendingPoints: 500 });
    store.set('affiliateClicks/clk_a', {
      id: 'clk_a',
      userUid: 'alice',
      productName: 'Earbuds',
      expectedPoints: 200,
      status: 'pending_verification',
    });
    store.set('affiliateClicks/clk_b', {
      id: 'clk_b',
      userUid: 'alice',
      productName: 'Controller',
      expectedPoints: 300,
      status: 'pending_verification',
    });
    store.set('referrals/friend_1', {
      inviterUid: 'alice',
      inviteeUid: 'friend_1',
      inviteeName: 'F1',
      status: 'pending',
      invitePointAwarded: false,
    });

    await Promise.all([
      execApproveAffiliate(store, 'clk_a'),
      execApproveAffiliate(store, 'clk_b'),
      execPromoCredit(store, 'alice', 100, 'bonus_a'),
      execApproveReferral(store, 'friend_1'),
    ]);

    const wallet = store.get('pointWallets/alice') as unknown as WalletBalances;
    assert.equal(wallet.pendingPoints, 0);
    assert.equal(wallet.totalEarned, 600);
    assert.equal(wallet.approvedPoints, 600);
    assert.equal(wallet.invitePoints, 1);
    assert.ok(store.retryCount >= 1, 'OCC retries should resolve concurrent wallet conflicts safely');

    const txs = store
      .listPrefix('pointTransactions/')
      .map((d) => d.data as unknown as PointTransaction);
    assert.equal(verifyWalletLedgerConsistency(wallet, txs).consistent, true);
  });

  it('prevents double-spend when two concurrent redemptions compete for limited balance', async () => {
    const store = new MockTransactionStore();
    store.set('pointWallets/alice', {
      ...createEmptyWallet('alice'),
      totalEarned: 200,
      approvedPoints: 200,
    });
    store.set('pointTransactions/tx_seed', {
      userUid: 'alice',
      sourceType: 'promo',
      sourceId: 'seed',
      points: 200,
      invitePointsDelta: 0,
      status: 'approved',
      title: 'Seed points',
    });
    store.set('rewardCatalog/rew_theme', { ...themeReward });
    store.set('appConfig/vrRealityCall', { ...baseVrConfig });
    store.set('rewardRedemptions/red_1', {
      userUid: 'alice',
      rewardId: 'rew_theme',
      rewardTitle: themeReward.title,
      category: 'premium_theme',
      costPoints: 150,
      costInvitePoints: 0,
      status: 'pending',
    });
    store.set('rewardRedemptions/red_2', {
      userUid: 'alice',
      rewardId: 'rew_theme',
      rewardTitle: themeReward.title,
      category: 'premium_theme',
      costPoints: 150,
      costInvitePoints: 0,
      status: 'pending',
    });

    const results = await Promise.allSettled([
      execFulfillRedemption(store, 'red_1', 1_800_000_000_000),
      execFulfillRedemption(store, 'red_2', 1_800_000_000_000),
    ]);
    assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1);
    assert.equal(results.filter((r) => r.status === 'rejected').length, 1);

    const wallet = store.get('pointWallets/alice') as unknown as WalletBalances;
    assert.equal(wallet.totalEarned, 200);
    assert.equal(wallet.approvedPoints, 50);
    assert.equal(wallet.redeemedPoints, 150);

    const txs = store
      .listPrefix('pointTransactions/')
      .map((d) => d.data as unknown as PointTransaction);
    assert.equal(verifyWalletLedgerConsistency(wallet, txs).consistent, true);
  });

  it('rolls back failed VR redemptions when VR is disabled or cost is tampered, and grants/extends VR access when valid', async () => {
    const store = new MockTransactionStore();
    const t0 = 1_800_000_000_000;
    store.set('pointWallets/alice', {
      ...createEmptyWallet('alice'),
      totalEarned: 600,
      approvedPoints: 600,
      invitePoints: 2,
    });
    store.set('pointTransactions/tx_seed_pts', {
      userUid: 'alice',
      points: 600,
      invitePointsDelta: 0,
      status: 'approved',
    });
    store.set('pointTransactions/tx_seed_ref', {
      userUid: 'alice',
      points: 0,
      invitePointsDelta: 2,
      status: 'approved',
    });
    store.set('rewardCatalog/rew_vr_trial', { ...vrTrialReward });
    store.set('rewardCatalog/rew_vr_ext', { ...vrExtendReward });
    store.set('appConfig/vrRealityCall', { ...baseVrConfig, enabled: false });
    store.set('rewardRedemptions/red_vr_trial', {
      userUid: 'alice',
      rewardId: 'rew_vr_trial',
      rewardTitle: vrTrialReward.title,
      category: 'vr_trial',
      costPoints: 0,
      costInvitePoints: 1,
      status: 'pending',
    });
    store.set('rewardRedemptions/red_tampered', {
      userUid: 'alice',
      rewardId: 'rew_vr_ext',
      rewardTitle: vrExtendReward.title,
      category: 'vr_access',
      costPoints: 10, // tampered! catalog costs 600
      costInvitePoints: 0,
      status: 'pending',
    });

    // 1. VR disabled -> rollback completely
    await assert.rejects(() => execFulfillRedemption(store, 'red_vr_trial', t0), /locked/i);
    assert.equal((store.get('pointWallets/alice') as unknown as WalletBalances).invitePoints, 2);
    assert.equal(store.has('vrAccess/alice'), false);

    // 2. Enable VR -> tampered cost still rejected and rolled back
    store.set('appConfig/vrRealityCall', { ...baseVrConfig, enabled: true });
    await assert.rejects(() => execFulfillRedemption(store, 'red_tampered', t0), /mismatch/i);
    assert.equal((store.get('pointWallets/alice') as unknown as WalletBalances).approvedPoints, 600);

    // 3. Valid VR trial fulfillment grants 7-day vrAccess atomically
    await execFulfillRedemption(store, 'red_vr_trial', t0);
    const vrAfterTrial = store.get('vrAccess/alice') as unknown as Omit<VrUserAccess, 'updatedAt'>;
    assert.equal(vrAfterTrial.trialStatus, 'active');
    assert.equal(vrAfterTrial.tier, 'vr_lite');
    assert.equal(vrAfterTrial.renewalStatus, 'manual_only');
    assert.equal(vrAfterTrial.expiresAtMs, t0 + 7 * DAY_MS);

    const wAfterTrial = store.get('pointWallets/alice') as unknown as WalletBalances;
    assert.equal(wAfterTrial.invitePoints, 1);
    assert.equal(wAfterTrial.redeemedVrTrials, 1);

    // 4. Second VR trial attempt rejected cleanly (no duplicate trial, no invite point lost)
    store.set('rewardRedemptions/red_vr_trial_2', {
      userUid: 'alice',
      rewardId: 'rew_vr_trial',
      rewardTitle: vrTrialReward.title,
      category: 'vr_trial',
      costPoints: 0,
      costInvitePoints: 1,
      status: 'pending',
    });
    await assert.rejects(() => execFulfillRedemption(store, 'red_vr_trial_2', t0 + DAY_MS), /trial/i);
    assert.equal((store.get('pointWallets/alice') as unknown as WalletBalances).invitePoints, 1);

    // 5. Extended VR Access Pack (+14 Days) stacks cleanly onto remaining trial expiry
    store.set('rewardRedemptions/red_vr_ext', {
      userUid: 'alice',
      rewardId: 'rew_vr_ext',
      rewardTitle: vrExtendReward.title,
      category: 'vr_access',
      costPoints: 600,
      costInvitePoints: 0,
      status: 'pending',
    });
    await execFulfillRedemption(store, 'red_vr_ext', t0 + DAY_MS);
    const vrAfterExt = store.get('vrAccess/alice') as unknown as Omit<VrUserAccess, 'updatedAt'>;
    assert.equal(vrAfterExt.expiresAtMs, t0 + 21 * DAY_MS);
    assert.equal(vrAfterExt.purchaseHistoryCount, 1);
    assert.equal(vrAfterExt.renewalStatus, 'manual_only');

    const finalWallet = store.get('pointWallets/alice') as unknown as WalletBalances;
    assert.equal(finalWallet.approvedPoints, 0);
    assert.equal(finalWallet.redeemedPoints, 600);
    assert.equal(finalWallet.totalEarned, 600);
    const txs = store
      .listPrefix('pointTransactions/')
      .map((d) => d.data as unknown as PointTransaction);
    assert.equal(verifyWalletLedgerConsistency(finalWallet, txs).consistent, true);
  });

  it('tracks pendingPoints cleanly on claim/reject/verify without double-counting and blocks tampered client updates', async () => {
    const store = new MockTransactionStore();
    store.set('affiliateClicks/clk_p', {
      id: 'clk_p',
      userUid: 'alice',
      productName: 'USB-C Hub',
      expectedPoints: 120,
      status: 'clicked',
    });

    // Submitting claim moves wallet.pendingPoints from 0 -> 120
    const nextW = applyPendingAffiliateClaimToWallet(createEmptyWallet('alice'), 120, 'clk_p');
    assert.equal(nextW.pendingPoints, 120);
    assert.equal(computeDisplayedPendingPoints(nextW.pendingPoints, 120), 120); // ZERO double-count!
    assert.equal(computeDisplayedPendingPoints(0, 120), 120); // legacy fallback still works!

    // Rule allows exact atomic pendingPoints create
    assert.equal(
      evalOwnerWalletPendingRule({
        actorUid: 'alice',
        targetWalletUid: 'alice',
        walletAfter: nextW,
        clickBefore: { userUid: 'alice', status: 'clicked', expectedPoints: 120 },
        clickAfter: { userUid: 'alice', status: 'pending_verification', expectedPoints: 120 },
        changedKeys: ['pendingPoints', 'lastPendingClickId', 'updatedAt'],
      }),
      true,
    );

    // Tampered client delta (500 instead of 120) -> DENIED
    assert.equal(
      evalOwnerWalletPendingRule({
        actorUid: 'alice',
        targetWalletUid: 'alice',
        walletAfter: { ...nextW, pendingPoints: 500 },
        clickBefore: { userUid: 'alice', status: 'clicked', expectedPoints: 120 },
        clickAfter: { userUid: 'alice', status: 'pending_verification', expectedPoints: 120 },
        changedKeys: ['pendingPoints', 'lastPendingClickId', 'updatedAt'],
      }),
      false,
    );

    // Tampered approvedPoints write during pending update -> DENIED
    assert.equal(
      evalOwnerWalletPendingRule({
        actorUid: 'alice',
        targetWalletUid: 'alice',
        walletBefore: nextW,
        walletAfter: { ...nextW, pendingPoints: 240, approvedPoints: 999 },
        clickBefore: { userUid: 'alice', status: 'clicked', expectedPoints: 120 },
        clickAfter: { userUid: 'alice', status: 'pending_verification', expectedPoints: 120 },
        changedKeys: ['pendingPoints', 'approvedPoints', 'lastPendingClickId', 'updatedAt'],
      }),
      false,
    );

    // Replaying an already-pending click -> DENIED
    assert.equal(
      evalOwnerWalletPendingRule({
        actorUid: 'alice',
        targetWalletUid: 'alice',
        walletBefore: nextW,
        walletAfter: { ...nextW, pendingPoints: 240 },
        clickBefore: { userUid: 'alice', status: 'pending_verification', expectedPoints: 120 },
        clickAfter: { userUid: 'alice', status: 'pending_verification', expectedPoints: 120 },
        changedKeys: ['pendingPoints', 'lastPendingClickId', 'updatedAt'],
      }),
      false,
    );

    // Rejection clears pendingPoints cleanly and records 0-impact rejected transaction
    store.set('pointWallets/alice', { ...nextW });
    store.set('affiliateClicks/clk_p', {
      id: 'clk_p',
      userUid: 'alice',
      productName: 'USB-C Hub',
      expectedPoints: 120,
      status: 'pending_verification',
    });
    await execRejectAffiliate(store, 'clk_p');
    const afterReject = store.get('pointWallets/alice') as unknown as WalletBalances;
    assert.equal(afterReject.pendingPoints, 0);
    assert.equal(afterReject.approvedPoints, 0);
    assert.equal(afterReject.totalEarned, 0);

    // Subsequent attempt to approve rejected claim MUST fail
    await assert.rejects(() => execApproveAffiliate(store, 'clk_p'), /rejected/i);
  });

  it('prevents over-reserving points across multiple pending redemption requests and blocks misconfigured VR rewards', () => {
    const wallet = { ...createEmptyWallet('alice'), totalEarned: 200, approvedPoints: 200 };
    const existingPending: Array<Pick<RewardRedemption, 'status' | 'costPoints' | 'costInvitePoints'>> = [
      { status: 'pending', costPoints: 150, costInvitePoints: 0 },
    ];

    const second = evaluateRedemptionEligibility({
      wallet,
      reward: themeReward,
      vrEnabled: false,
      pendingRedemptions: existingPending,
    });
    assert.equal(second.eligible, false);
    assert.match(second.reason || '', /reserved/i);

    // Misconfigured vr_access reward with requiresVrEnabled: false must still be blocked while VR locked
    const misconfiguredVr: RewardCatalogItem = {
      ...vrExtendReward,
      requiresVrEnabled: false,
    };
    const vrCheck = evaluateRedemptionEligibility({
      wallet: { ...wallet, approvedPoints: 1000 },
      reward: misconfiguredVr,
      vrEnabled: false,
    });
    assert.equal(vrCheck.eligible, false);
    assert.match(vrCheck.reason || '', /locked/i);

    // Active trial blocks requesting another trial
    const activeTrialCheck = evaluateRedemptionEligibility({
      wallet: { ...wallet, invitePoints: 2 },
      reward: vrTrialReward,
      vrEnabled: true,
      vrAccess: { ...emptyVrAccess('alice'), trialStatus: 'active' },
    });
    assert.equal(activeTrialCheck.eligible, false);
    assert.match(activeTrialCheck.reason || '', /already active/i);
  });
});
