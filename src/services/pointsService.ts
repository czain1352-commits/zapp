import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  Unsubscribe,
} from 'firebase/firestore';
import { COLLECTIONS } from '../core/constants';
import { db, handleFirestoreError, OperationType } from '../core/firebase';
import {
  PointTransaction,
  PointWallet,
  RewardCatalogItem,
  RewardCategoryId,
  RewardRedemption,
} from '../models/types';
import { recordAdminAuditLog } from './adminAuthService';
import { trackAnalyticsEvent } from './analyticsService';

export const EMPTY_POINT_WALLET = (uid: string): PointWallet => ({
  uid,
  totalEarned: 0,
  pendingPoints: 0,
  approvedPoints: 0,
  redeemedPoints: 0,
  invitePoints: 0,
  redeemedVrTrials: 0,
});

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
}): { eligible: boolean; reason?: string; useInvitePoints: boolean } {
  if (!params.reward.active) {
    return { eligible: false, reason: 'This reward is currently unavailable.', useInvitePoints: false };
  }
  if (params.reward.requiresVrEnabled && !params.vrEnabled) {
    return {
      eligible: false,
      reason: 'VR Reality Call is currently locked (Coming Soon). Save your points for launch!',
      useInvitePoints: false,
    };
  }
  if (params.reward.costInvitePoints > 0 && params.wallet.invitePoints >= params.reward.costInvitePoints) {
    return { eligible: true, useInvitePoints: true };
  }
  if (params.reward.costPoints > 0 && params.wallet.approvedPoints >= params.reward.costPoints) {
    return { eligible: true, useInvitePoints: false };
  }
  if (params.reward.costInvitePoints > 0 && params.reward.costPoints > 0) {
    return {
      eligible: false,
      reason: `Requires ${params.reward.costInvitePoints} Invite Point(s) or ${params.reward.costPoints} approved Zapp Points.`,
      useInvitePoints: false,
    };
  }
  if (params.reward.costInvitePoints > 0) {
    return {
      eligible: false,
      reason: `Requires ${params.reward.costInvitePoints} verified Invite Point(s).`,
      useInvitePoints: true,
    };
  }
  return {
    eligible: false,
    reason: `Requires ${params.reward.costPoints} approved Zapp Points.`,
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

export async function requestRewardRedemption(params: {
  uid: string;
  wallet: PointWallet;
  reward: RewardCatalogItem;
  vrEnabled: boolean;
}): Promise<string> {
  const check = evaluateRedemptionEligibility({
    wallet: params.wallet,
    reward: params.reward,
    vrEnabled: params.vrEnabled,
  });
  if (!check.eligible) {
    throw new Error(check.reason || 'Not eligible to redeem this reward yet.');
  }

  const redemptionId = `red_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  const path = `${COLLECTIONS.REWARD_REDEMPTIONS}/${redemptionId}`;
  try {
    await setDoc(doc(db, COLLECTIONS.REWARD_REDEMPTIONS, redemptionId), {
      userUid: params.uid,
      rewardId: params.reward.id,
      rewardTitle: params.reward.title.slice(0, 100),
      category: params.reward.category,
      costPoints: check.useInvitePoints ? 0 : params.reward.costPoints,
      costInvitePoints: check.useInvitePoints ? params.reward.costInvitePoints : 0,
      status: 'pending',
      adminNote: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return redemptionId;
  } catch (error) {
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
    requiresVrEnabled: Boolean(params.requiresVrEnabled),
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

export async function reviewRedemptionAdmin(params: {
  redemption: RewardRedemption;
  decision: 'fulfilled' | 'rejected';
  adminNote?: string;
}): Promise<void> {
  if (params.redemption.status === 'fulfilled' || params.redemption.status === 'rejected') {
    throw new Error('This redemption has already been finalized.');
  }
  const now = serverTimestamp();
  const note = (params.adminNote || '').trim().slice(0, 240);
  const batch = writeBatch(db);

  if (params.decision === 'fulfilled') {
    const walletRef = doc(db, COLLECTIONS.POINT_WALLETS, params.redemption.userUid);
    const walletSnap = await getDoc(walletRef);
    const cur = walletSnap.exists()
      ? (walletSnap.data() as PointWallet)
      : EMPTY_POINT_WALLET(params.redemption.userUid);

    if (params.redemption.costPoints > cur.approvedPoints) {
      throw new Error('User no longer has enough approved Zapp Points for this redemption.');
    }
    if (params.redemption.costInvitePoints > cur.invitePoints) {
      throw new Error('User no longer has enough Invite Points for this redemption.');
    }

    batch.set(walletRef, {
      uid: params.redemption.userUid,
      totalEarned: cur.totalEarned,
      pendingPoints: cur.pendingPoints,
      approvedPoints: cur.approvedPoints - params.redemption.costPoints,
      redeemedPoints: cur.redeemedPoints + params.redemption.costPoints,
      invitePoints: cur.invitePoints - params.redemption.costInvitePoints,
      redeemedVrTrials:
        cur.redeemedVrTrials + (params.redemption.category === 'vr_trial' ? 1 : 0),
      updatedAt: now,
    });

    const txId = `tx_red_${params.redemption.id}`;
    batch.set(doc(db, COLLECTIONS.POINT_TRANSACTIONS, txId), {
      userUid: params.redemption.userUid,
      sourceType: 'redemption',
      sourceId: params.redemption.id,
      points: -params.redemption.costPoints,
      invitePointsDelta: -params.redemption.costInvitePoints,
      status: 'redeemed',
      title: `Redeemed: ${params.redemption.rewardTitle}`.slice(0, 140),
      createdAt: now,
      updatedAt: now,
    });
  }

  batch.update(doc(db, COLLECTIONS.REWARD_REDEMPTIONS, params.redemption.id), {
    status: params.decision,
    adminNote: note,
    updatedAt: now,
  });

  await batch.commit();
  await recordAdminAuditLog({
    action: params.decision === 'fulfilled' ? 'fulfill_redemption' : 'reject_redemption',
    targetType: 'points',
    targetId: params.redemption.id,
    summary: `${params.decision === 'fulfilled' ? 'Fulfilled' : 'Rejected'} "${params.redemption.rewardTitle}" for user ${params.redemption.userUid}`,
  });
}

export async function awardPromotionalPointsAdmin(params: {
  targetUid: string;
  points: number;
  title: string;
}): Promise<void> {
  const uid = params.targetUid.trim();
  const pts = Math.max(1, Math.min(100_000, Math.round(params.points)));
  if (!uid) throw new Error('Target user UID is required.');

  const now = serverTimestamp();
  const walletRef = doc(db, COLLECTIONS.POINT_WALLETS, uid);
  const walletSnap = await getDoc(walletRef);
  const cur = walletSnap.exists() ? (walletSnap.data() as PointWallet) : EMPTY_POINT_WALLET(uid);

  const txId = `tx_promo_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const batch = writeBatch(db);
  batch.set(walletRef, {
    uid,
    totalEarned: cur.totalEarned + pts,
    pendingPoints: cur.pendingPoints,
    approvedPoints: cur.approvedPoints + pts,
    redeemedPoints: cur.redeemedPoints,
    invitePoints: cur.invitePoints,
    redeemedVrTrials: cur.redeemedVrTrials,
    updatedAt: now,
  });
  batch.set(doc(db, COLLECTIONS.POINT_TRANSACTIONS, txId), {
    userUid: uid,
    sourceType: 'promo',
    sourceId: txId,
    points: pts,
    invitePointsDelta: 0,
    status: 'approved',
    title: params.title.trim().slice(0, 140) || 'Zapp Promotional Reward',
    createdAt: now,
    updatedAt: now,
  });
  await batch.commit();
  void trackAnalyticsEvent('reward_earned', 'promo');
  await recordAdminAuditLog({
    action: 'award_promo_points',
    targetType: 'points',
    targetId: uid,
    summary: `Awarded ${pts} Zapp Points to ${uid}: ${params.title.trim().slice(0, 80)}`,
  });
}
