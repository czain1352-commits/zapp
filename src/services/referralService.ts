import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
  Unsubscribe,
} from 'firebase/firestore';
import { COLLECTIONS } from '../core/constants';
import { db, handleFirestoreError, OperationType } from '../core/firebase';
import { PointWallet, ReferralRecord } from '../models/types';
import { recordAdminAuditLog } from './adminAuthService';
import { trackAnalyticsEvent } from './analyticsService';
import { EMPTY_POINT_WALLET } from './pointsService';

const PENDING_REF_STORAGE_KEY = 'zapp_pending_ref_code_v1';

export function normalizeReferralCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 24);
}

/**
 * Deterministic, human-friendly unique referral code per UID.
 */
export function buildDeterministicReferralCode(uid: string): string {
  const clean = uid.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  let hash = 2166136261;
  for (let i = 0; i < uid.length; i += 1) {
    hash ^= uid.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const suffix = (hash >>> 0).toString(36).toUpperCase().padStart(4, '0').slice(0, 4);
  const head = clean.slice(0, 4).padEnd(4, 'Z');
  return `ZAPP-${head}${suffix}`;
}

export function buildReferralShareUrl(code: string): string {
  if (typeof window === 'undefined') {
    return `https://zapp.app/?ref=${encodeURIComponent(code)}`;
  }
  const base = `${window.location.origin}${window.location.pathname}`;
  return `${base}?ref=${encodeURIComponent(code)}`;
}

export function capturePendingReferralFromUrl(): string {
  if (typeof window === 'undefined') return '';
  try {
    const params = new URLSearchParams(window.location.search);
    const refParam = normalizeReferralCode(params.get('ref') || '');
    if (refParam.length >= 4) {
      sessionStorage.setItem(PENDING_REF_STORAGE_KEY, refParam);
      return refParam;
    }
    return normalizeReferralCode(sessionStorage.getItem(PENDING_REF_STORAGE_KEY) || '');
  } catch {
    return '';
  }
}

export function getPendingReferralCode(): string {
  if (typeof sessionStorage === 'undefined') return '';
  try {
    return normalizeReferralCode(sessionStorage.getItem(PENDING_REF_STORAGE_KEY) || '');
  } catch {
    return '';
  }
}

export function clearPendingReferralCode(): void {
  if (typeof sessionStorage === 'undefined') return;
  try {
    sessionStorage.removeItem(PENDING_REF_STORAGE_KEY);
  } catch {
    // Ignore
  }
}

export async function ensureUserReferralCode(uid: string): Promise<string> {
  const code = buildDeterministicReferralCode(uid);
  const ownerRef = doc(db, COLLECTIONS.REFERRAL_OWNERS, uid);
  const codeRef = doc(db, COLLECTIONS.REFERRAL_CODES, code);
  try {
    const ownerSnap = await getDoc(ownerRef);
    if (ownerSnap.exists()) {
      const existingCode = String(ownerSnap.data()?.code || '');
      if (existingCode) return existingCode;
    }

    const codeSnap = await getDoc(codeRef);
    if (codeSnap.exists()) {
      return code;
    }

    const now = serverTimestamp();
    const payload = { code, uid, createdAt: now };
    const batch = writeBatch(db);
    batch.set(ownerRef, payload);
    batch.set(codeRef, payload);
    await batch.commit();
    return code;
  } catch {
    return code;
  }
}

/**
 * Registers a pending referral for a newly created Zapp account.
 * Anti-fraud invariants:
 * - Document ID is `inviteeUid` -> strictly 1 referral per new account.
 * - Rejects self-referrals (`inviterUid === inviteeUid`).
 * - Never awards Invite Points on signup — awaits Admin/server verification!
 */
export async function registerReferralForNewUser(params: {
  inviteeUid: string;
  inviteeName: string;
  rawCode: string;
}): Promise<{ recorded: boolean; reason?: string }> {
  const code = normalizeReferralCode(params.rawCode);
  if (code.length < 4) return { recorded: false, reason: 'Invalid referral code.' };

  try {
    const codeSnap = await getDoc(doc(db, COLLECTIONS.REFERRAL_CODES, code));
    if (!codeSnap.exists()) {
      return { recorded: false, reason: 'Referral code not found.' };
    }
    const inviterUid = String(codeSnap.data().uid || '');
    if (!inviterUid || inviterUid === params.inviteeUid) {
      return { recorded: false, reason: 'Self-referrals are not allowed.' };
    }

    const existingRef = await getDoc(doc(db, COLLECTIONS.REFERRALS, params.inviteeUid));
    if (existingRef.exists()) {
      return { recorded: false, reason: 'This account already has a recorded referral.' };
    }

    await setDoc(doc(db, COLLECTIONS.REFERRALS, params.inviteeUid), {
      inviterUid,
      inviteeUid: params.inviteeUid,
      inviteeName: params.inviteeName.trim().slice(0, 60) || 'New Zapp Member',
      code,
      status: 'pending',
      invitePointAwarded: false,
      fraudFlags: [],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    clearPendingReferralCode();
    void trackAnalyticsEvent('invite_sent', 'signup_referral');
    return { recorded: true };
  } catch {
    return { recorded: false, reason: 'Could not register referral right now.' };
  }
}

export function subscribeMyReferrals(
  inviterUid: string,
  onData: (referrals: ReferralRecord[]) => void,
): Unsubscribe {
  const path = COLLECTIONS.REFERRALS;
  const q = query(
    collection(db, COLLECTIONS.REFERRALS),
    where('inviterUid', '==', inviterUid),
    limit(100),
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<ReferralRecord, 'id'>),
      }));
      list.sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
      onData(list);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path),
  );
}

export async function fetchAllReferralsAdmin(): Promise<ReferralRecord[]> {
  const path = COLLECTIONS.REFERRALS;
  try {
    const snap = await getDocs(
      query(collection(db, COLLECTIONS.REFERRALS), orderBy('createdAt', 'desc'), limit(200)),
    );
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<ReferralRecord, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

/**
 * Admin-only referral verification:
 * Initial rule: 1 successful verified invitation = 1 Invite Point (redeemable for 1 eligible VR Trial).
 * Guards against duplicate point awards and self-referrals.
 */
export async function reviewReferralAdmin(params: {
  referral: ReferralRecord;
  decision: 'verified' | 'rejected' | 'flagged';
  fraudFlag?: string;
}): Promise<void> {
  if (params.referral.inviterUid === params.referral.inviteeUid) {
    throw new Error('Self-referral cannot be approved.');
  }
  if (params.referral.invitePointAwarded && params.decision === 'verified') {
    throw new Error('Invite Point was already awarded for this referral.');
  }

  const now = serverTimestamp();
  const nextFlags = params.fraudFlag
    ? Array.from(new Set([...(params.referral.fraudFlags || []), params.fraudFlag.slice(0, 40)])).slice(0, 8)
    : params.referral.fraudFlags || [];

  const batch = writeBatch(db);
  const awardNow = params.decision === 'verified' && !params.referral.invitePointAwarded;

  batch.update(doc(db, COLLECTIONS.REFERRALS, params.referral.id), {
    status: params.decision,
    invitePointAwarded: params.referral.invitePointAwarded || awardNow,
    fraudFlags: nextFlags,
    updatedAt: now,
  });

  if (awardNow) {
    const walletRef = doc(db, COLLECTIONS.POINT_WALLETS, params.referral.inviterUid);
    const walletSnap = await getDoc(walletRef);
    const cur: PointWallet = walletSnap.exists()
      ? (walletSnap.data() as PointWallet)
      : EMPTY_POINT_WALLET(params.referral.inviterUid);

    batch.set(walletRef, {
      uid: params.referral.inviterUid,
      totalEarned: cur.totalEarned,
      pendingPoints: cur.pendingPoints,
      approvedPoints: cur.approvedPoints,
      redeemedPoints: cur.redeemedPoints,
      invitePoints: cur.invitePoints + 1,
      redeemedVrTrials: cur.redeemedVrTrials,
      updatedAt: now,
    });

    const txId = `tx_ref_${params.referral.inviteeUid}`;
    batch.set(doc(db, COLLECTIONS.POINT_TRANSACTIONS, txId), {
      userUid: params.referral.inviterUid,
      sourceType: 'referral_invite',
      sourceId: params.referral.inviteeUid,
      points: 0,
      invitePointsDelta: 1,
      status: 'approved',
      title: `Verified invitation: ${params.referral.inviteeName}`.slice(0, 140),
      createdAt: now,
      updatedAt: now,
    });
  }

  await batch.commit();
  if (awardNow) {
    void trackAnalyticsEvent('reward_earned', 'referral_invite');
  }
  await recordAdminAuditLog({
    action: `referral_${params.decision}`,
    targetType: 'referral',
    targetId: params.referral.id,
    summary: `Marked referral ${params.referral.code} (${params.referral.inviteeName}) as ${params.decision}${awardNow ? ' (+1 Invite Point)' : ''}`,
  });
}
