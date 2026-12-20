import type {
  AffiliateClickStatus,
  PointTransaction,
  PointWallet,
  RewardCatalogItem,
  RewardCategoryId,
  RewardRedemption,
  VrHeadsetTierId,
  VrRealityConfig,
  VrUserAccess,
} from '../models/types';

export const DAY_MS = 86_400_000;
export const MAX_WALLET_POINTS = 10_000_000;
export const MAX_WALLET_INVITE_POINTS = 100_000;
export const MAX_WALLET_VR_TRIALS = 10_000;
export const MAX_SINGLE_TX_POINTS = 100_000;
export const MAX_VR_PURCHASE_HISTORY = 1_000;

export interface WalletBalances {
  uid: string;
  totalEarned: number;
  pendingPoints: number;
  approvedPoints: number;
  redeemedPoints: number;
  invitePoints: number;
  redeemedVrTrials: number;
  lastPendingClickId?: string;
}

export function createEmptyWallet(uid: string): WalletBalances {
  return {
    uid,
    totalEarned: 0,
    pendingPoints: 0,
    approvedPoints: 0,
    redeemedPoints: 0,
    invitePoints: 0,
    redeemedVrTrials: 0,
  };
}

function safeNonNegativeInt(value: unknown, max: number): number {
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) return 0;
  return Math.min(max, Math.round(num));
}

export function normalizeWallet(uid: string, raw?: Partial<PointWallet> | null): WalletBalances {
  if (!raw) return createEmptyWallet(uid);
  const lastPendingClickId =
    typeof (raw as { lastPendingClickId?: unknown }).lastPendingClickId === 'string'
      ? (raw as { lastPendingClickId: string }).lastPendingClickId
      : undefined;
  return {
    uid: typeof raw.uid === 'string' && raw.uid ? raw.uid : uid,
    totalEarned: safeNonNegativeInt(raw.totalEarned, MAX_WALLET_POINTS),
    pendingPoints: safeNonNegativeInt(raw.pendingPoints, MAX_WALLET_POINTS),
    approvedPoints: safeNonNegativeInt(raw.approvedPoints, MAX_WALLET_POINTS),
    redeemedPoints: safeNonNegativeInt(raw.redeemedPoints, MAX_WALLET_POINTS),
    invitePoints: safeNonNegativeInt(raw.invitePoints, MAX_WALLET_INVITE_POINTS),
    redeemedVrTrials: safeNonNegativeInt(raw.redeemedVrTrials, MAX_WALLET_VR_TRIALS),
    ...(lastPendingClickId ? { lastPendingClickId } : {}),
  };
}

export function assertValidPointAmount(raw: unknown, label = 'points'): number {
  const num = Number(raw);
  if (!Number.isFinite(num) || !Number.isInteger(num) || num < 0 || num > MAX_SINGLE_TX_POINTS) {
    throw new Error(`Invalid ${label} amount.`);
  }
  return num;
}

// ---------------------------------------------------------------------------
// Deterministic Idempotent Ledger Transaction IDs
// ---------------------------------------------------------------------------
export function buildAffiliateApprovedTxId(clickId: string): string {
  return `tx_aff_${clickId}`;
}

export function buildAffiliateRejectedTxId(clickId: string): string {
  return `tx_aff_rej_${clickId}`;
}

export function buildReferralApprovedTxId(inviteeUid: string): string {
  return `tx_ref_${inviteeUid}`;
}

export function buildRedemptionTxId(redemptionId: string): string {
  return `tx_red_${redemptionId}`;
}

export function buildPromoTxId(idempotencyKey?: string): string {
  if (idempotencyKey) {
    const clean = idempotencyKey.trim().replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 80);
    if (clean.length >= 3) {
      return `tx_promo_${clean}`;
    }
  }
  return `tx_promo_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

// ---------------------------------------------------------------------------
// Pure Atomic Wallet State Transitions
// ---------------------------------------------------------------------------
export function applyPendingAffiliateClaimToWallet(
  current: WalletBalances,
  expectedPoints: number,
  clickId: string,
): WalletBalances {
  const pts = assertValidPointAmount(expectedPoints, 'expectedPoints');
  return {
    ...current,
    pendingPoints: Math.min(MAX_WALLET_POINTS, current.pendingPoints + pts),
    lastPendingClickId: clickId,
  };
}

export function applyAffiliateDecisionToWallet(
  current: WalletBalances,
  params: {
    previousStatus: AffiliateClickStatus;
    expectedPoints: number;
    decision: 'verified' | 'rejected';
    pointsToAward: number;
  },
): WalletBalances {
  const expected = assertValidPointAmount(params.expectedPoints, 'expectedPoints');
  const pendingToRelease = params.previousStatus === 'pending_verification' ? expected : 0;
  const nextPending = Math.max(0, current.pendingPoints - pendingToRelease);

  if (params.decision === 'rejected') {
    return {
      ...current,
      pendingPoints: nextPending,
    };
  }

  const award = assertValidPointAmount(params.pointsToAward, 'pointsToAward');
  const nextTotalEarned = current.totalEarned + award;
  const nextApproved = current.approvedPoints + award;
  if (nextTotalEarned > MAX_WALLET_POINTS || nextApproved > MAX_WALLET_POINTS) {
    throw new Error('Wallet point limit exceeded.');
  }
  return {
    ...current,
    totalEarned: nextTotalEarned,
    pendingPoints: nextPending,
    approvedPoints: nextApproved,
  };
}

export function applyReferralVerificationToWallet(current: WalletBalances): WalletBalances {
  const nextInvitePoints = current.invitePoints + 1;
  if (nextInvitePoints > MAX_WALLET_INVITE_POINTS) {
    throw new Error('Invite point wallet limit exceeded.');
  }
  return {
    ...current,
    invitePoints: nextInvitePoints,
  };
}

export function applyPromotionalCreditToWallet(
  current: WalletBalances,
  points: number,
): WalletBalances {
  const pts = assertValidPointAmount(points, 'promotional points');
  if (pts < 1) {
    throw new Error('Promotional points must be at least 1.');
  }
  const nextTotalEarned = current.totalEarned + pts;
  const nextApproved = current.approvedPoints + pts;
  if (nextTotalEarned > MAX_WALLET_POINTS || nextApproved > MAX_WALLET_POINTS) {
    throw new Error('Wallet point limit exceeded.');
  }
  return {
    ...current,
    totalEarned: nextTotalEarned,
    approvedPoints: nextApproved,
  };
}

export function applyRedemptionFulfillmentToWallet(
  current: WalletBalances,
  params: {
    costPoints: number;
    costInvitePoints: number;
    category: RewardCategoryId;
  },
): WalletBalances {
  const costPoints = safeNonNegativeInt(params.costPoints, 1_000_000);
  const costInvitePoints = safeNonNegativeInt(params.costInvitePoints, 1_000);

  if ((costPoints > 0 && costInvitePoints > 0) || (costPoints === 0 && costInvitePoints === 0)) {
    throw new Error('Redemption must specify exactly one valid point currency cost.');
  }
  if (costPoints > current.approvedPoints) {
    throw new Error('User no longer has enough approved Zapp Points for this redemption.');
  }
  if (costInvitePoints > current.invitePoints) {
    throw new Error('User no longer has enough Invite Points for this redemption.');
  }

  return {
    ...current,
    approvedPoints: current.approvedPoints - costPoints,
    redeemedPoints: Math.min(MAX_WALLET_POINTS, current.redeemedPoints + costPoints),
    invitePoints: current.invitePoints - costInvitePoints,
    redeemedVrTrials: Math.min(
      MAX_WALLET_VR_TRIALS,
      current.redeemedVrTrials + (params.category === 'vr_trial' ? 1 : 0),
    ),
  };
}

// ---------------------------------------------------------------------------
// Catalog Cost Matching, Reservation & Display Consistency
// ---------------------------------------------------------------------------
export function isVrRewardCategory(category: RewardCategoryId): boolean {
  return category === 'vr_trial' || category === 'vr_access';
}

export function isVrReward(reward: Pick<RewardCatalogItem, 'category' | 'requiresVrEnabled'>): boolean {
  return reward.requiresVrEnabled === true || isVrRewardCategory(reward.category);
}

export function matchesCatalogPaymentCost(
  costPoints: number,
  costInvitePoints: number,
  catalog: Pick<RewardCatalogItem, 'costPoints' | 'costInvitePoints'>,
): boolean {
  const zappOption =
    catalog.costPoints > 0 && costPoints === catalog.costPoints && costInvitePoints === 0;
  const inviteOption =
    catalog.costInvitePoints > 0 &&
    costInvitePoints === catalog.costInvitePoints &&
    costPoints === 0;
  return zappOption || inviteOption;
}

/**
 * Prevents double-counting pending affiliate points once wallet.pendingPoints
 * is tracked atomically, while still accurately reflecting legacy claims submitted
 * before pendingPoints synchronization existed.
 */
export function computeDisplayedPendingPoints(
  walletPendingPoints: number,
  pendingAffiliateClaimPoints: number,
): number {
  const w = Number.isFinite(walletPendingPoints) && walletPendingPoints > 0 ? Math.round(walletPendingPoints) : 0;
  const c =
    Number.isFinite(pendingAffiliateClaimPoints) && pendingAffiliateClaimPoints > 0
      ? Math.round(pendingAffiliateClaimPoints)
      : 0;
  return Math.max(w, c);
}

export function computeReservedRedemptionTotals(
  redemptions: ReadonlyArray<Pick<RewardRedemption, 'status' | 'costPoints' | 'costInvitePoints'>>,
): { reservedPoints: number; reservedInvitePoints: number } {
  let reservedPoints = 0;
  let reservedInvitePoints = 0;
  for (const r of redemptions) {
    if (r.status === 'pending' || r.status === 'approved') {
      reservedPoints += safeNonNegativeInt(r.costPoints, MAX_WALLET_POINTS);
      reservedInvitePoints += safeNonNegativeInt(r.costInvitePoints, MAX_WALLET_INVITE_POINTS);
    }
  }
  return { reservedPoints, reservedInvitePoints };
}

// ---------------------------------------------------------------------------
// VR Access Grant Calculation (for vr_trial / vr_access redemptions)
// ---------------------------------------------------------------------------
export function pickEnabledVrTier(
  enabledTiers: ReadonlyArray<VrHeadsetTierId> | undefined,
  existingTier: VrUserAccess['tier'],
): VrHeadsetTierId {
  const validTiers: VrHeadsetTierId[] = ['vr_lite', 'vr_plus', 'vr_ultimate'];
  if (existingTier !== 'none' && validTiers.includes(existingTier)) {
    return existingTier;
  }
  const available = (enabledTiers || []).filter((t): t is VrHeadsetTierId => validTiers.includes(t));
  if (available.includes('vr_lite')) return 'vr_lite';
  return available[0] || 'vr_lite';
}

export function parseVrAccessDurationDays(
  reward: Pick<RewardCatalogItem, 'category' | 'title' | 'description'>,
  vrConfig: Pick<VrRealityConfig, 'trialDurationDays'>,
): number {
  if (reward.category === 'vr_trial') {
    const raw = Number(vrConfig.trialDurationDays);
    if (!Number.isFinite(raw) || raw < 1) return 7;
    return Math.min(90, Math.round(raw));
  }
  const text = `${reward.title} ${reward.description}`;
  const match = /(\d{1,3})\s*(?:extra\s+)?days?/i.exec(text);
  if (match) {
    const parsed = Number(match[1]);
    if (Number.isFinite(parsed) && parsed >= 1 && parsed <= 365) {
      return Math.round(parsed);
    }
  }
  return 14;
}

export function computeNextVrAccessForRedemption(params: {
  uid: string;
  current: Omit<VrUserAccess, 'updatedAt'>;
  reward: Pick<RewardCatalogItem, 'id' | 'title' | 'description' | 'category'>;
  vrConfig: Pick<VrRealityConfig, 'enabled' | 'trialDurationDays' | 'enabledTiers'>;
  nowMs?: number;
}): Omit<VrUserAccess, 'updatedAt'> {
  if (!isVrRewardCategory(params.reward.category)) {
    return params.current;
  }
  if (params.vrConfig.enabled !== true) {
    throw new Error('VR Reality Call is currently locked (disabled). Cannot grant VR access.');
  }

  const nowMs = params.nowMs ?? Date.now();
  if (
    params.reward.category === 'vr_trial' &&
    (params.current.trialStatus === 'active' || params.current.trialStatus === 'used')
  ) {
    throw new Error('User has already used or currently holds an active VR trial.');
  }

  const durationDays = parseVrAccessDurationDays(params.reward, params.vrConfig);
  const baseMs = Math.max(nowMs, Number(params.current.expiresAtMs) || 0);
  const nextExpiresAtMs = baseMs + durationDays * DAY_MS;
  const nextTier = pickEnabledVrTier(params.vrConfig.enabledTiers, params.current.tier);

  if (params.reward.category === 'vr_trial') {
    return {
      uid: params.uid,
      trialStatus: 'active',
      activePackageId: params.reward.id.slice(0, 64),
      activePackageName: params.reward.title.slice(0, 80),
      tier: nextTier,
      expiresAtMs: nextExpiresAtMs,
      renewalStatus: 'manual_only',
      purchaseHistoryCount: safeNonNegativeInt(params.current.purchaseHistoryCount, MAX_VR_PURCHASE_HISTORY),
    };
  }

  return {
    uid: params.uid,
    trialStatus: params.current.trialStatus,
    activePackageId: params.reward.id.slice(0, 64),
    activePackageName: params.reward.title.slice(0, 80),
    tier: nextTier,
    expiresAtMs: nextExpiresAtMs,
    renewalStatus: 'manual_only',
    purchaseHistoryCount: Math.min(
      MAX_VR_PURCHASE_HISTORY,
      safeNonNegativeInt(params.current.purchaseHistoryCount, MAX_VR_PURCHASE_HISTORY) + 1,
    ),
  };
}

// ---------------------------------------------------------------------------
// Ledger Consistency Auditor (used by tests & verification checks)
// ---------------------------------------------------------------------------
export function verifyWalletLedgerConsistency(
  wallet: WalletBalances,
  transactions: ReadonlyArray<Pick<PointTransaction, 'points' | 'invitePointsDelta' | 'status'>>,
): {
  consistent: boolean;
  issues: string[];
  computedTotalEarned: number;
  computedRedeemedPoints: number;
  computedApprovedPoints: number;
  computedInvitePoints: number;
} {
  let computedTotalEarned = 0;
  let computedRedeemedPoints = 0;
  let computedInvitePoints = 0;
  const issues: string[] = [];

  for (const tx of transactions) {
    if (tx.status === 'approved') {
      if (tx.points > 0) computedTotalEarned += tx.points;
      computedInvitePoints += tx.invitePointsDelta;
    } else if (tx.status === 'redeemed') {
      if (tx.points < 0) computedRedeemedPoints += Math.abs(tx.points);
      computedInvitePoints += tx.invitePointsDelta;
    }
  }

  const computedApprovedPoints = computedTotalEarned - computedRedeemedPoints;

  if (wallet.totalEarned !== computedTotalEarned) {
    issues.push(`totalEarned mismatch: wallet=${wallet.totalEarned}, ledger=${computedTotalEarned}`);
  }
  if (wallet.redeemedPoints !== computedRedeemedPoints) {
    issues.push(
      `redeemedPoints mismatch: wallet=${wallet.redeemedPoints}, ledger=${computedRedeemedPoints}`,
    );
  }
  if (wallet.approvedPoints !== computedApprovedPoints) {
    issues.push(
      `approvedPoints mismatch: wallet=${wallet.approvedPoints}, ledger=${computedApprovedPoints}`,
    );
  }
  if (wallet.invitePoints !== computedInvitePoints) {
    issues.push(
      `invitePoints mismatch: wallet=${wallet.invitePoints}, ledger=${computedInvitePoints}`,
    );
  }
  if (wallet.totalEarned !== wallet.approvedPoints + wallet.redeemedPoints) {
    issues.push(
      `balance invariant broken: totalEarned (${wallet.totalEarned}) != approvedPoints (${wallet.approvedPoints}) + redeemedPoints (${wallet.redeemedPoints})`,
    );
  }
  if (wallet.pendingPoints < 0) {
    issues.push(`pendingPoints cannot be negative (${wallet.pendingPoints})`);
  }

  return {
    consistent: issues.length === 0,
    issues,
    computedTotalEarned,
    computedRedeemedPoints,
    computedApprovedPoints,
    computedInvitePoints,
  };
}
