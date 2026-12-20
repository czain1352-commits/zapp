import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  Unsubscribe,
} from 'firebase/firestore';
import { COLLECTIONS, VR_CONFIG_DOC_ID } from '../core/constants';
import { db, handleFirestoreError, OperationType } from '../core/firebase';
import { evaluateVrRewardRedemptionPolicy } from '../core/vrFeaturePolicy';
import {
  PointTransaction,
  PointWallet,
  RewardCatalogItem,
  RewardCategoryId,
  RewardRedemption,
  VrRealityConfig,
  VrUserAccess,
} from '../models/types';
import { recordAdminAuditLog } from './adminAuthService';
import { trackAnalyticsEvent } from './analyticsService';
import {
  applyPromotionalCreditToWallet,
  applyRedemptionFulfillmentToWallet,
  assertValidPointAmount,
  buildPromoTxId,
  buildRedemptionTxId,
  computeNextVrAccessForRedemption,
  computeReservedRedemptionTotals,
  createEmptyWallet,
  isVrReward,
  isVrRewardCategory,
  matchesCatalogPaymentCost,
  normalizeWallet,
} from './walletLedger';

export const EMPTY_POINT_WALLET = (uid: string): PointWallet => createEmptyWallet(uid);

export const STARTER_REWARDS: Array<Omit<RewardCatalogItem, 'id' | 'createdAt' | 'updatedAt'>> = [
  {
    title: 'VR Lite 7-Day Trial Pass',
    description:
      'Redeem 1 Invite Point (or 250 Zapp Points) for a 7-day VR Lite trial once VR Reality Call launches.',
    category: 'vr_trial',
    costPoints: 250,
    costInvitePoints: 1,
    requiresVrEnabled: true,
    active: true,
    terms: 'Activates only when VR Reality Call is enabled by Zapp. Never auto-charges after trial.',
  },
  {
    title: 'Extended VR Access Pack (+14 Days)',
    description: 'Add 14 extra days of VR Reality Call access to your active tier when launched.',
    category: 'vr_access',
    costPoints: 600,
    costInvitePoints: 0,
    requiresVrEnabled: true,
    active: true,
    terms: 'Subject to VR availability and compatible headset tier.',
  },
  {
    title: 'Premium Zapp Studio Theme Unlock',
    description: 'Unlock curated luxury visual themes and wallpapers inside Zapp Visual Studio.',
    category: 'premium_theme',
    costPoints: 150,
    costInvitePoints: 0,
    requiresVrEnabled: false,
    active: true,
    terms: 'Applied to your Zapp account after quick verification.',
  },
  {
    title: 'Gaming World Arena Perks',
    description: 'Unlock bonus Jigsaw collections and priority private room badges in Gaming World.',
    category: 'gaming_reward',
    costPoints: 200,
    costInvitePoints: 0,
    requiresVrEnabled: false,
    active: true,
    terms: 'Non-transferable digital reward for your Zapp account.',
  },
];

export function evaluateRedemptionEligibility(params: {
  wallet: PointWallet;
  reward: RewardCatalogItem;
  vrEnabled: boolean;
  vrRewardAccessEnabled?: boolean;
  vrTrialEnabled?: boolean;
  vrAccess?: VrUserAccess;
  pendingRedemptions?: ReadonlyArray<Pick<RewardRedemption, 'status' | 'costPoints' | 'costInvitePoints'>>;
}): { eligible: boolean; reason?: string; useInvitePoints: boolean } {
  if (!params.reward.active) {
    return { eligible: false, reason: 'This reward is currently unavailable.', useInvitePoints: false };
  }
  const policyCheck = evaluateVrRewardRedemptionPolicy({
    rewardCategory: params.reward.category,
    requiresVrEnabled: isVrReward(params.reward),
    realityConfig: {
      enabled: params.vrEnabled === true,
      rewardAccessEnabled: params.vrRewardAccessEnabled ?? true,
      trialEnabled: params.vrTrialEnabled ?? true,
    },
    userAccess: params.vrAccess
      ? {
          uid: params.vrAccess.uid,
          trialStatus: params.vrAccess.trialStatus,
          activePackageId: params.vrAccess.activePackageId,
          tier: params.vrAccess.tier,
          expiresAtMs: params.vrAccess.expiresAtMs,
        }
      : null,
  });
  if (!policyCheck.allowed) {
    return {
      eligible: false,
      reason: policyCheck.reason || 'VR Reality Call is currently locked (Coming Soon). Save your points for launch!',
      useInvitePoints: false,
    };
  }

  const { reservedPoints, reservedInvitePoints } = computeReservedRedemptionTotals(
    params.pendingRedemptions || [],
  );
  const availablePoints = Math.max(0, (params.wallet.approvedPoints || 0) - reservedPoints);
  const availableInvitePoints = Math.max(0, (params.wallet.invitePoints || 0) - reservedInvitePoints);

  if (params.reward.costInvitePoints > 0 && availableInvitePoints >= params.reward.costInvitePoints) {
    return { eligible: true, useInvitePoints: true };
  }
  if (params.reward.costPoints > 0 && availablePoints >= params.reward.costPoints) {
    return { eligible: true, useInvitePoints: false };
  }
  if (params.reward.costInvitePoints > 0 && params.reward.costPoints > 0) {
    return {
      eligible: false,
      reason:
        reservedPoints > 0 || reservedInvitePoints > 0
          ? `Requires ${params.reward.costInvitePoints} available Invite Point(s) or ${params.reward.costPoints} available approved Zapp Points (some points are reserved in pending requests).`
          : `Requires ${params.reward.costInvitePoints} Invite Point(s) or ${params.reward.costPoints} approved Zapp Points.`,
      useInvitePoints: false,
    };
  }
  if (params.reward.costInvitePoints > 0) {
    return {
      eligible: false,
      reason:
        reservedInvitePoints > 0
          ? `Requires ${params.reward.costInvitePoints} available Invite Point(s) (${reservedInvitePoints} reserved).`
          : `Requires ${params.reward.costInvitePoints} verified Invite Point(s).`,
      useInvitePoints: true,
    };
  }
  return {
    eligible: false,
    reason:
      reservedPoints > 0
        ? `Requires ${params.reward.costPoints} available approved Zapp Points (${reservedPoints} reserved).`
        : `Requires ${params.reward.costPoints} approved Zapp Points.`,
    useInvitePoints: false,
  };
}

export function subscribePointWallet(
  uid: string,
  onData: (wallet: PointWallet) => void,
): Unsubscribe {
  const path = `${COLLECTIONS.POINT_WALLETS}/${uid}`;
  return onSnapshot(
    doc(db, COLLECTIONS.POINT_WALLETS, uid),
    (snap) => {
      onData(snap.exists() ? (snap.data() as PointWallet) : EMPTY_POINT_WALLET(uid));
    },
    (error) => handleFirestoreError(error, OperationType.GET, path),
  );
}

export function subscribeMyPointTransactions(
  uid: string,
  onData: (txs: PointTransaction[]) => void,
): Unsubscribe {
  const path = COLLECTIONS.POINT_TRANSACTIONS;
  const q = query(
    collection(db, COLLECTIONS.POINT_TRANSACTIONS),
    where('userUid', '==', uid),
    limit(80),
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<PointTransaction, 'id'>),
      }));
      items.sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
      onData(items);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path),
  );
}

export function subscribeActiveRewardCatalog(
  onData: (rewards: RewardCatalogItem[]) => void,
): Unsubscribe {
  const path = COLLECTIONS.REWARD_CATALOG;
  const q = query(
    collection(db, COLLECTIONS.REWARD_CATALOG),
    where('active', '==', true),
    limit(50),
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<RewardCatalogItem, 'id'>),
      }));
      items.sort((a, b) => a.costPoints - b.costPoints);
      onData(items);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path),
  );
}

export function subscribeMyRewardRedemptions(
  uid: string,
  onData: (items: RewardRedemption[]) => void,
): Unsubscribe {
  const path = COLLECTIONS.REWARD_REDEMPTIONS;
  const q = query(
    collection(db, COLLECTIONS.REWARD_REDEMPTIONS),
    where('userUid', '==', uid),
    limit(60),
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<RewardRedemption, 'id'>),
      }));
      items.sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
      onData(items);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path),
  );
}

/**
 * Atomically reads the trusted catalog item, VR gate, live wallet, and (for VR rewards)
 * existing vrAccess inside a Firestore transaction before creating a pending redemption.
 * Ignores client-supplied cost, title, category, and vrEnabled flags.
 */
export async function requestRewardRedemption(params: {
  uid: string;
  wallet: PointWallet;
  reward: RewardCatalogItem;
  vrEnabled: boolean;
  vrAccess?: VrUserAccess;
  pendingRedemptions?: ReadonlyArray<Pick<RewardRedemption, 'status' | 'costPoints' | 'costInvitePoints'>>;
}): Promise<string> {
  const redemptionId = `red_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  const path = `${COLLECTIONS.REWARD_REDEMPTIONS}/${redemptionId}`;
  const rewardRef = doc(db, COLLECTIONS.REWARD_CATALOG, params.reward.id);
  const walletRef = doc(db, COLLECTIONS.POINT_WALLETS, params.uid);
  const vrConfigRef = doc(db, COLLECTIONS.APP_CONFIG, VR_CONFIG_DOC_ID);
  const vrAccessRef = doc(db, COLLECTIONS.VR_ACCESS, params.uid);
  const redemptionRef = doc(db, COLLECTIONS.REWARD_REDEMPTIONS, redemptionId);

  try {
    await runTransaction(db, async (tx) => {
      const [rewardSnap, walletSnap, vrConfigSnap] = await Promise.all([
        tx.get(rewardRef),
        tx.get(walletRef),
        tx.get(vrConfigRef),
      ]);

      if (!rewardSnap.exists()) {
        throw new Error('This reward is no longer available.');
      }
      const catalogReward: RewardCatalogItem = {
        id: rewardSnap.id,
        ...(rewardSnap.data() as Omit<RewardCatalogItem, 'id'>),
      };

      const vrData = vrConfigSnap.exists() ? (vrConfigSnap.data() as Partial<VrRealityConfig>) : null;
      const liveVrEnabled = vrData?.enabled === true;
      const liveVrRewardAccessEnabled = vrData?.rewardAccessEnabled === true;
      const liveVrTrialEnabled = vrData?.trialEnabled === true;
      let liveVrAccess: VrUserAccess | undefined = params.vrAccess;
      if (isVrReward(catalogReward)) {
        const vrAccessSnap = await tx.get(vrAccessRef);
        liveVrAccess = vrAccessSnap.exists()
          ? (vrAccessSnap.data() as VrUserAccess)
          : {
              uid: params.uid,
              trialStatus: 'eligible',
              activePackageId: '',
              activePackageName: '',
              tier: 'none',
              expiresAtMs: 0,
              renewalStatus: 'none',
              purchaseHistoryCount: 0,
            };
      }

      if (!walletSnap.exists()) {
        throw new Error('You do not have any approved points in your wallet yet.');
      }
      const liveWallet = normalizeWallet(params.uid, walletSnap.data() as PointWallet);

      const check = evaluateRedemptionEligibility({
        wallet: liveWallet,
        reward: catalogReward,
        vrEnabled: liveVrEnabled,
        vrRewardAccessEnabled: liveVrRewardAccessEnabled,
        vrTrialEnabled: liveVrTrialEnabled,
        vrAccess: liveVrAccess,
        pendingRedemptions: params.pendingRedemptions,
      });
      if (!check.eligible) {
        throw new Error(check.reason || 'Not eligible to redeem this reward yet.');
      }

      const costPoints = check.useInvitePoints ? 0 : catalogReward.costPoints;
      const costInvitePoints = check.useInvitePoints ? catalogReward.costInvitePoints : 0;

      if (!matchesCatalogPaymentCost(costPoints, costInvitePoints, catalogReward)) {
        throw new Error('Reward cost validation failed against catalog.');
      }

      tx.set(redemptionRef, {
        userUid: params.uid,
        rewardId: catalogReward.id,
        rewardTitle: catalogReward.title.slice(0, 100),
        category: catalogReward.category,
        costPoints,
        costInvitePoints,
        status: 'pending',
        adminNote: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });
    return redemptionId;
  } catch (error) {
    if (error instanceof Error && !error.message.includes('permission') && !error.message.includes('PERMISSION_DENIED')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

// ---------------------------------------------------------------------------
// Admin Reward Catalog, Adjustments & Redemption Approval
// ---------------------------------------------------------------------------
export async function fetchAllRewardsAdmin(): Promise<RewardCatalogItem[]> {
  const snap = await getDocs(query(collection(db, COLLECTIONS.REWARD_CATALOG), limit(100)));
  return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<RewardCatalogItem, 'id'>) }));
}

export async function seedStarterRewardsAdmin(): Promise<number> {
  const existing = await getDocs(query(collection(db, COLLECTIONS.REWARD_CATALOG), limit(1)));
  if (!existing.empty) return 0;

  let count = 0;
  for (let i = 0; i < STARTER_REWARDS.length; i += 1) {
    const item = STARTER_REWARDS[i];
    await setDoc(doc(db, COLLECTIONS.REWARD_CATALOG, `starter_reward_${i + 1}`), {
      ...item,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    count += 1;
  }
  await recordAdminAuditLog({
    action: 'seed_starter_rewards',
    targetType: 'reward',
    targetId: 'starter_rewards',
    summary: `Created ${count} starter Zapp Points & VR Trial rewards`,
  });
  return count;
}

export async function saveRewardCatalogItemAdmin(params: {
  id?: string;
  title: string;
  description: string;
  category: RewardCategoryId;
  costPoints: number;
  costInvitePoints: number;
  requiresVrEnabled: boolean;
  active: boolean;
  terms: string;
}): Promise<string> {
  const id = params.id || `rew_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const ref = doc(db, COLLECTIONS.REWARD_CATALOG, id);
  const payload = {
    title: params.title.trim().slice(0, 100),
    description: params.description.trim().slice(0, 320),
    category: params.category,
    costPoints: Math.max(0, Math.min(1_000_000, Math.round(params.costPoints || 0))),
    costInvitePoints: Math.max(0, Math.min(1000, Math.round(params.costInvitePoints || 0))),
    requiresVrEnabled: Boolean(params.requiresVrEnabled) || isVrRewardCategory(params.category),
    active: Boolean(params.active),
    terms: params.terms.trim().slice(0, 240),
  };

  if (params.id) {
    await updateDoc(ref, { ...payload, updatedAt: serverTimestamp() });
  } else {
    await setDoc(ref, { ...payload, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
  }
  await recordAdminAuditLog({
    action: params.id ? 'update_reward_item' : 'create_reward_item',
    targetType: 'reward',
    targetId: id,
    summary: `Saved reward "${payload.title}" (${payload.costPoints} pts / ${payload.costInvitePoints} invite pts)`,
  });
  return id;
}

export async function deleteRewardCatalogItemAdmin(rewardId: string, title: string): Promise<void> {
  await deleteDoc(doc(db, COLLECTIONS.REWARD_CATALOG, rewardId));
  await recordAdminAuditLog({
    action: 'delete_reward_item',
    targetType: 'reward',
    targetId: rewardId,
    summary: `Deleted reward "${title}"`,
  });
}

export async function fetchAllRedemptionsAdmin(): Promise<RewardRedemption[]> {
  const snap = await getDocs(
    query(collection(db, COLLECTIONS.REWARD_REDEMPTIONS), orderBy('createdAt', 'desc'), limit(150)),
  );
  return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<RewardRedemption, 'id'>) }));
}

/**
 * Atomically approves/fulfills or rejects a redemption using runTransaction.
 * - Re-reads redemption, catalog, VR config, wallet, idempotent tx doc, and vrAccess inside the transaction.
 * - Prevents duplicate deductions and race conditions.
 * - Verifies reward cost and active/VR eligibility from trusted Firestore documents.
 * - Grants or extends `/vrAccess/{userUid}` atomically when fulfilling `vr_trial` or `vr_access` rewards.
 */
export async function reviewRedemptionAdmin(params: {
  redemption: RewardRedemption;
  decision: 'fulfilled' | 'rejected';
  adminNote?: string;
}): Promise<void> {
  const redemptionId = params.redemption.id;
  const note = (params.adminNote || '').trim().slice(0, 240);
  const redemptionRef = doc(db, COLLECTIONS.REWARD_REDEMPTIONS, redemptionId);
  const txId = buildRedemptionTxId(redemptionId);
  const txRef = doc(db, COLLECTIONS.POINT_TRANSACTIONS, txId);

  let auditSummary = '';
  let targetUserUid = params.redemption.userUid;
  let rewardTitle = params.redemption.rewardTitle;

  await runTransaction(db, async (tx) => {
    const [redSnap, txSnap] = await Promise.all([tx.get(redemptionRef), tx.get(txRef)]);
    if (!redSnap.exists()) {
      throw new Error('Redemption request was not found.');
    }
    const liveRed = {
      id: redSnap.id,
      ...(redSnap.data() as Omit<RewardRedemption, 'id'>),
    };
    targetUserUid = liveRed.userUid;
    rewardTitle = liveRed.rewardTitle;

    if (liveRed.status === 'fulfilled' || liveRed.status === 'rejected') {
      throw new Error('This redemption has already been finalized.');
    }
    if (txSnap.exists()) {
      throw new Error('This redemption transaction has already been processed.');
    }

    const now = serverTimestamp();

    if (params.decision === 'fulfilled') {
      const rewardRef = doc(db, COLLECTIONS.REWARD_CATALOG, liveRed.rewardId);
      const walletRef = doc(db, COLLECTIONS.POINT_WALLETS, liveRed.userUid);
      const vrConfigRef = doc(db, COLLECTIONS.APP_CONFIG, VR_CONFIG_DOC_ID);
      const vrAccessRef = doc(db, COLLECTIONS.VR_ACCESS, liveRed.userUid);

      const [rewardSnap, walletSnap, vrConfigSnap, vrAccessSnap] = await Promise.all([
        tx.get(rewardRef),
        tx.get(walletRef),
        tx.get(vrConfigRef),
        tx.get(vrAccessRef),
      ]);

      if (!rewardSnap.exists()) {
        throw new Error('Reward catalog item no longer exists.');
      }
      const catalogReward: RewardCatalogItem = {
        id: rewardSnap.id,
        ...(rewardSnap.data() as Omit<RewardCatalogItem, 'id'>),
      };
      if (!catalogReward.active) {
        throw new Error('This reward is inactive and cannot be fulfilled.');
      }
      if (catalogReward.category !== liveRed.category) {
        throw new Error('Reward category does not match the catalog.');
      }
      if (!matchesCatalogPaymentCost(liveRed.costPoints, liveRed.costInvitePoints, catalogReward)) {
        throw new Error('Redemption cost does not match the current reward catalog.');
      }

      const curWallet = normalizeWallet(
        liveRed.userUid,
        walletSnap.exists() ? (walletSnap.data() as PointWallet) : null,
      );
      const nextWallet = applyRedemptionFulfillmentToWallet(curWallet, {
        costPoints: liveRed.costPoints,
        costInvitePoints: liveRed.costInvitePoints,
        category: liveRed.category,
      });

      let nextVrAccess: Omit<VrUserAccess, 'updatedAt'> | null = null;
      if (isVrReward(catalogReward)) {
        const vrConfig: Pick<
          VrRealityConfig,
          'enabled' | 'rewardAccessEnabled' | 'trialEnabled' | 'trialDurationDays' | 'enabledTiers'
        > = vrConfigSnap.exists()
          ? (vrConfigSnap.data() as VrRealityConfig)
          : {
              enabled: false,
              rewardAccessEnabled: false,
              trialEnabled: false,
              trialDurationDays: 7,
              enabledTiers: ['vr_lite'],
            };
        const policyCheck = evaluateVrRewardRedemptionPolicy({
          rewardCategory: catalogReward.category,
          requiresVrEnabled: true,
          realityConfig: {
            enabled: vrConfig.enabled === true,
            rewardAccessEnabled: vrConfig.rewardAccessEnabled === true,
            trialEnabled: vrConfig.trialEnabled === true,
          },
        });
        if (!policyCheck.allowed) {
          throw new Error(policyCheck.reason || 'VR Reality Call is currently locked. Cannot fulfill a VR reward.');
        }

        if (isVrRewardCategory(catalogReward.category)) {
          const curVrAccess: Omit<VrUserAccess, 'updatedAt'> = vrAccessSnap.exists()
            ? (vrAccessSnap.data() as Omit<VrUserAccess, 'updatedAt'>)
            : {
                uid: liveRed.userUid,
                trialStatus: 'eligible',
                activePackageId: '',
                activePackageName: '',
                tier: 'none',
                expiresAtMs: 0,
                renewalStatus: 'none',
                purchaseHistoryCount: 0,
              };
          nextVrAccess = computeNextVrAccessForRedemption({
            uid: liveRed.userUid,
            current: curVrAccess,
            reward: catalogReward,
            vrConfig,
          });
        }
      }

      if (walletSnap.exists()) {
        tx.update(walletRef, {
          totalEarned: nextWallet.totalEarned,
          pendingPoints: nextWallet.pendingPoints,
          approvedPoints: nextWallet.approvedPoints,
          redeemedPoints: nextWallet.redeemedPoints,
          invitePoints: nextWallet.invitePoints,
          redeemedVrTrials: nextWallet.redeemedVrTrials,
          updatedAt: now,
        });
      } else {
        tx.set(walletRef, {
          uid: liveRed.userUid,
          totalEarned: nextWallet.totalEarned,
          pendingPoints: nextWallet.pendingPoints,
          approvedPoints: nextWallet.approvedPoints,
          redeemedPoints: nextWallet.redeemedPoints,
          invitePoints: nextWallet.invitePoints,
          redeemedVrTrials: nextWallet.redeemedVrTrials,
          updatedAt: now,
        });
      }

      tx.set(txRef, {
        userUid: liveRed.userUid,
        sourceType: 'redemption',
        sourceId: liveRed.id,
        points: -liveRed.costPoints,
        invitePointsDelta: -liveRed.costInvitePoints,
        status: 'redeemed',
        title: `Redeemed: ${liveRed.rewardTitle}`.slice(0, 140),
        createdAt: now,
        updatedAt: now,
      });

      if (nextVrAccess) {
        tx.set(vrAccessRef, {
          ...nextVrAccess,
          updatedAt: now,
        });
      }

      auditSummary = `Fulfilled "${liveRed.rewardTitle}" for user ${liveRed.userUid}${
        nextVrAccess ? ` (granted ${nextVrAccess.tier} VR access until ${new Date(nextVrAccess.expiresAtMs).toISOString().slice(0, 10)})` : ''
      }`;
    } else {
      auditSummary = `Rejected "${liveRed.rewardTitle}" for user ${liveRed.userUid}`;
    }

    tx.update(redemptionRef, {
      status: params.decision,
      adminNote: note,
      updatedAt: now,
    });
  });

  await recordAdminAuditLog({
    action: params.decision === 'fulfilled' ? 'fulfill_redemption' : 'reject_redemption',
    targetType: 'points',
    targetId: redemptionId,
    summary: auditSummary || `${params.decision === 'fulfilled' ? 'Fulfilled' : 'Rejected'} "${rewardTitle}" for user ${targetUserUid}`,
  });
}

/**
 * Atomically awards promotional Zapp Points using runTransaction with optional idempotencyKey.
 */
export async function awardPromotionalPointsAdmin(params: {
  targetUid: string;
  points: number;
  title: string;
  idempotencyKey?: string;
}): Promise<string> {
  const uid = params.targetUid.trim();
  if (!uid) throw new Error('Target user UID is required.');
  const pts = assertValidPointAmount(Math.round(params.points), 'promotional points');
  if (pts < 1) throw new Error('Promotional points must be at least 1.');

  const txId = buildPromoTxId(params.idempotencyKey);
  const walletRef = doc(db, COLLECTIONS.POINT_WALLETS, uid);
  const txRef = doc(db, COLLECTIONS.POINT_TRANSACTIONS, txId);
  const userRef = doc(db, COLLECTIONS.USERS, uid);
  const cleanTitle = params.title.trim().slice(0, 140) || 'Zapp Promotional Reward';

  await runTransaction(db, async (tx) => {
    const [userSnap, txSnap, walletSnap] = await Promise.all([
      tx.get(userRef),
      tx.get(txRef),
      tx.get(walletRef),
    ]);

    if (!userSnap.exists()) {
      throw new Error('Target user account does not exist.');
    }
    if (txSnap.exists()) {
      throw new Error('This promotional point award was already processed.');
    }

    const now = serverTimestamp();
    const curWallet = normalizeWallet(
      uid,
      walletSnap.exists() ? (walletSnap.data() as PointWallet) : null,
    );
    const nextWallet = applyPromotionalCreditToWallet(curWallet, pts);

    if (walletSnap.exists()) {
      tx.update(walletRef, {
        totalEarned: nextWallet.totalEarned,
        pendingPoints: nextWallet.pendingPoints,
        approvedPoints: nextWallet.approvedPoints,
        redeemedPoints: nextWallet.redeemedPoints,
        invitePoints: nextWallet.invitePoints,
        redeemedVrTrials: nextWallet.redeemedVrTrials,
        updatedAt: now,
      });
    } else {
      tx.set(walletRef, {
        uid,
        totalEarned: nextWallet.totalEarned,
        pendingPoints: nextWallet.pendingPoints,
        approvedPoints: nextWallet.approvedPoints,
        redeemedPoints: nextWallet.redeemedPoints,
        invitePoints: nextWallet.invitePoints,
        redeemedVrTrials: nextWallet.redeemedVrTrials,
        updatedAt: now,
      });
    }

    tx.set(txRef, {
      userUid: uid,
      sourceType: 'promo',
      sourceId: txId,
      points: pts,
      invitePointsDelta: 0,
      status: 'approved',
      title: cleanTitle,
      createdAt: now,
      updatedAt: now,
    });
  });

  void trackAnalyticsEvent('reward_earned', 'promo');
  await recordAdminAuditLog({
    action: 'award_promo_points',
    targetType: 'points',
    targetId: uid,
    summary: `Awarded ${pts} Zapp Points to ${uid}: ${cleanTitle.slice(0, 80)}`,
  });
  return txId;
}
