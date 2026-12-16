import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
  Unsubscribe,
} from 'firebase/firestore';
import { CALL_LIMITS, COLLECTIONS } from '../core/constants';
import { db, handleFirestoreError, OperationType } from '../core/firebase';
import {
  AbuseReport,
  AbuseReportContext,
  BlockedUserLink,
  CallPrivacyMode,
  CallPrivacySettings,
  ReportReason,
} from '../models/types';

export const DEFAULT_CALL_PRIVACY: CallPrivacySettings = {
  callPrivacy: 'friends',
  silenceUnknownCallers: true,
  relayOnlyIce: false,
};

export function subscribeCallPrivacySettings(
  uid: string,
  onData: (settings: CallPrivacySettings) => void,
): Unsubscribe {
  const path = `${COLLECTIONS.USERS}/${uid}/${COLLECTIONS.PRIVACY}/call`;
  return onSnapshot(
    doc(db, COLLECTIONS.USERS, uid, COLLECTIONS.PRIVACY, 'call'),
    (snap) => {
      if (!snap.exists()) {
        onData({ ...DEFAULT_CALL_PRIVACY });
        return;
      }
      const raw = snap.data() as Partial<CallPrivacySettings>;
      const mode: CallPrivacyMode =
        raw.callPrivacy === 'everyone' || raw.callPrivacy === 'nobody' || raw.callPrivacy === 'friends'
          ? raw.callPrivacy
          : 'friends';
      onData({
        callPrivacy: mode,
        silenceUnknownCallers:
          typeof raw.silenceUnknownCallers === 'boolean' ? raw.silenceUnknownCallers : true,
        relayOnlyIce: typeof raw.relayOnlyIce === 'boolean' ? raw.relayOnlyIce : false,
        updatedAt: raw.updatedAt,
      });
    },
    (error) => handleFirestoreError(error, OperationType.GET, path),
  );
}

export async function saveCallPrivacySettings(
  uid: string,
  settings: Pick<CallPrivacySettings, 'callPrivacy' | 'silenceUnknownCallers' | 'relayOnlyIce'>,
): Promise<void> {
  const path = `${COLLECTIONS.USERS}/${uid}/${COLLECTIONS.PRIVACY}/call`;
  try {
    await setDoc(doc(db, COLLECTIONS.USERS, uid, COLLECTIONS.PRIVACY, 'call'), {
      callPrivacy: settings.callPrivacy,
      silenceUnknownCallers: Boolean(settings.silenceUnknownCallers),
      relayOnlyIce: Boolean(settings.relayOnlyIce),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeBlockedUsers(
  uid: string,
  onData: (blocked: BlockedUserLink[]) => void,
): Unsubscribe {
  const path = `${COLLECTIONS.USERS}/${uid}/${COLLECTIONS.BLOCKED}`;
  const q = query(collection(db, COLLECTIONS.USERS, uid, COLLECTIONS.BLOCKED), limit(200));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => d.data() as BlockedUserLink);
      items.sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
      onData(items);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path),
  );
}

export async function blockUser(
  myUid: string,
  targetUid: string,
  reason = '',
): Promise<void> {
  if (!myUid || !targetUid || myUid === targetUid) {
    throw new Error('Cannot block this user.');
  }
  const path = `${COLLECTIONS.USERS}/${myUid}/${COLLECTIONS.BLOCKED}/${targetUid}`;
  try {
    await setDoc(doc(db, COLLECTIONS.USERS, myUid, COLLECTIONS.BLOCKED, targetUid), {
      blockedUid: targetUid,
      reason: reason.trim().slice(0, 200),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function unblockUser(myUid: string, targetUid: string): Promise<void> {
  const path = `${COLLECTIONS.USERS}/${myUid}/${COLLECTIONS.BLOCKED}/${targetUid}`;
  try {
    await deleteDoc(doc(db, COLLECTIONS.USERS, myUid, COLLECTIONS.BLOCKED, targetUid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeMyReports(
  myUid: string,
  onData: (reports: AbuseReport[]) => void,
): Unsubscribe {
  const path = COLLECTIONS.REPORTS;
  const q = query(
    collection(db, COLLECTIONS.REPORTS),
    where('reporterUid', '==', myUid),
    limit(50),
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<AbuseReport, 'id'>),
      }));
      list.sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
      onData(list);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path),
  );
}

export async function submitAbuseReport(params: {
  reporterUid: string;
  reportedUid: string;
  contextType: AbuseReportContext;
  contextId: string;
  reason: ReportReason;
  details: string;
  blockRequested: boolean;
}): Promise<string> {
  if (!params.reporterUid || !params.reportedUid || params.reporterUid === params.reportedUid) {
    throw new Error('Invalid report target.');
  }
  const reportId = `rep_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const path = `${COLLECTIONS.REPORTS}/${reportId}`;
  try {
    await setDoc(doc(db, COLLECTIONS.REPORTS, reportId), {
      reporterUid: params.reporterUid,
      reportedUid: params.reportedUid,
      contextType: params.contextType,
      contextId: params.contextId.slice(0, 128),
      reason: params.reason,
      details: params.details.trim().slice(0, 500),
      blockRequested: Boolean(params.blockRequested),
      status: 'submitted',
      createdAt: serverTimestamp(),
    });
    if (params.blockRequested) {
      await blockUser(params.reporterUid, params.reportedUid, `Reported: ${params.reason}`);
    }
    return reportId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export interface IncomingCallEvaluation {
  allowed: boolean;
  silenced: boolean;
  rejectReason?: 'blocked' | 'privacy_nobody' | 'non_friend' | 'rate_limited';
  nextHistory: number[];
}

/**
 * Pure policy evaluator enforcing blocked-user rejection, Friends-Only / Nobody rules,
 * unknown caller silencing, and repeated unwanted call rate limiting.
 */
export function evaluateIncomingCallPolicy(params: {
  callerUid: string;
  calleeUid: string;
  privacy: CallPrivacySettings;
  blockedUids: Set<string>;
  friendUids: Set<string>;
  recentAttemptTimestamps?: number[];
  nowMs?: number;
}): IncomingCallEvaluation {
  const now = params.nowMs ?? Date.now();
  const recent = (params.recentAttemptTimestamps || []).filter(
    (ts) => now - ts < CALL_LIMITS.MAX_REPEATED_ATTEMPTS_WINDOW_MS,
  );

  if (!params.callerUid || params.callerUid === params.calleeUid || params.blockedUids.has(params.callerUid)) {
    return {
      allowed: false,
      silenced: true,
      rejectReason: 'blocked',
      nextHistory: recent,
    };
  }

  if (params.privacy.callPrivacy === 'nobody') {
    return {
      allowed: false,
      silenced: true,
      rejectReason: 'privacy_nobody',
      nextHistory: recent,
    };
  }

  const isFriend = params.friendUids.has(params.callerUid);
  if (params.privacy.callPrivacy === 'friends' && !isFriend) {
    return {
      allowed: false,
      silenced: true,
      rejectReason: 'non_friend',
      nextHistory: recent,
    };
  }

  if (recent.length >= CALL_LIMITS.MAX_REPEATED_ATTEMPTS) {
    return {
      allowed: false,
      silenced: true,
      rejectReason: 'rate_limited',
      nextHistory: recent,
    };
  }

  const nextHistory = [...recent, now];
  const silenced = !isFriend && params.privacy.silenceUnknownCallers;

  return {
    allowed: true,
    silenced,
    nextHistory,
  };
}

export function evaluateOutgoingCallPolicy(params: {
  callerUid: string;
  calleeUid: string;
  blockedUids: Set<string>;
  lastAttemptMs?: number;
  nowMs?: number;
}): { allowed: boolean; reason?: string } {
  const now = params.nowMs ?? Date.now();
  if (!params.callerUid || !params.calleeUid || params.callerUid === params.calleeUid) {
    return { allowed: false, reason: 'Invalid call recipient.' };
  }
  if (params.blockedUids.has(params.calleeUid)) {
    return { allowed: false, reason: 'Unblock this user before placing a call.' };
  }
  if (params.lastAttemptMs && now - params.lastAttemptMs < CALL_LIMITS.OUTGOING_COOLDOWN_MS) {
    return { allowed: false, reason: 'Please wait a moment before calling again.' };
  }
  return { allowed: true };
}

export function canJoinGroupCall(params: {
  uid: string;
  roomMembers: string[];
  roomAdminUid: string;
  blockedUids: Set<string>;
}): { allowed: boolean; reason?: string } {
  if (!params.uid || !params.roomMembers.includes(params.uid)) {
    return { allowed: false, reason: 'Only authorized room members can join this group call.' };
  }
  if (params.blockedUids.has(params.roomAdminUid)) {
    return { allowed: false, reason: 'Cannot join a call hosted by a blocked user.' };
  }
  return { allowed: true };
}
