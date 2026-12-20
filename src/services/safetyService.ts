import {
  collection,
  deleteDoc,
  doc,
  DocumentData,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  Query,
  QueryDocumentSnapshot,
  QuerySnapshot,
  serverTimestamp,
  setDoc,
  startAfter,
  updateDoc,
  where,
  Unsubscribe,
} from 'firebase/firestore';
import { CALL_LIMITS, COLLECTIONS } from '../core/constants';
import { auth, db, handleFirestoreError, OperationType } from '../core/firebase';
import {
  AbuseReport,
  AbuseReportContext,
  AbuseReportStatus,
  BlockedUserLink,
  CallPrivacyMode,
  CallPrivacySettings,
  ReportReason,
} from '../models/types';
import { recordAdminAuditLog } from './adminAuthService';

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

export const REPORT_DUPLICATE_WINDOW_MS = 24 * 60 * 60 * 1000;
export const REPORT_COOLDOWN_MS = 30 * 1000;
export const REPORT_BURST_WINDOW_MS = 10 * 60 * 1000;
export const REPORT_MAX_PER_WINDOW = 3;

interface StoredReportRecord {
  reportedUid: string;
  contextId: string;
  reason: ReportReason;
  createdAtMs: number;
}

const REPORT_GUARD_KEY_PREFIX = 'zapp_report_guard_v1_';
const memoryReportHistory = new Map<string, StoredReportRecord[]>();

function loadStoredReportHistory(reporterUid: string): StoredReportRecord[] {
  const mem = memoryReportHistory.get(reporterUid) || [];
  if (typeof localStorage === 'undefined') return mem;
  try {
    const raw = localStorage.getItem(`${REPORT_GUARD_KEY_PREFIX}${reporterUid}`);
    if (!raw) return mem;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return mem;
    const fromStorage = parsed.filter(
      (r): r is StoredReportRecord =>
        Boolean(r) &&
        typeof r.reportedUid === 'string' &&
        typeof r.contextId === 'string' &&
        typeof r.reason === 'string' &&
        typeof r.createdAtMs === 'number',
    );
    const merged = [...fromStorage, ...mem];
    const deduped = new Map<string, StoredReportRecord>();
    for (const item of merged) {
      deduped.set(`${item.reportedUid}|${item.contextId}|${item.reason}|${item.createdAtMs}`, item);
    }
    return Array.from(deduped.values());
  } catch {
    return mem;
  }
}

function recordSubmittedReportAttempt(reporterUid: string, entry: StoredReportRecord): void {
  const cutoff = entry.createdAtMs - REPORT_DUPLICATE_WINDOW_MS;
  const next = [...loadStoredReportHistory(reporterUid), entry]
    .filter((r) => r.createdAtMs >= cutoff)
    .slice(-25);
  memoryReportHistory.set(reporterUid, next);
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(`${REPORT_GUARD_KEY_PREFIX}${reporterUid}`, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  }
}

export interface ReportGuardResult {
  allowed: boolean;
  code?: 'invalid' | 'duplicate' | 'cooldown' | 'rate_limited';
  message?: string;
}

export function evaluateReportSubmissionGuard(params: {
  reporterUid: string;
  reportedUid: string;
  contextId: string;
  reason: ReportReason;
  existingReports?: AbuseReport[];
  recentLocalRecords?: StoredReportRecord[];
  nowMs?: number;
}): ReportGuardResult {
  const now = params.nowMs ?? Date.now();
  if (!params.reporterUid || !params.reportedUid || params.reporterUid === params.reportedUid) {
    return { allowed: false, code: 'invalid', message: 'Invalid report target.' };
  }

  const normalizedContext = params.contextId.slice(0, 128);
  const allRecords: StoredReportRecord[] = [...(params.recentLocalRecords || [])];
  for (const r of params.existingReports || []) {
    const ts = r.createdAt?.toMillis?.() ?? 0;
    if (ts > 0) {
      allRecords.push({
        reportedUid: r.reportedUid,
        contextId: r.contextId,
        reason: r.reason,
        createdAtMs: ts,
      });
    }
  }

  const duplicate = allRecords.find(
    (r) =>
      r.reportedUid === params.reportedUid &&
      r.contextId === normalizedContext &&
      r.reason === params.reason &&
      now - r.createdAtMs < REPORT_DUPLICATE_WINDOW_MS,
  );
  if (duplicate) {
    return {
      allowed: false,
      code: 'duplicate',
      message: 'You already submitted this report recently. Our safety team has received it.',
    };
  }

  const lastAttempt = allRecords.reduce((max, r) => Math.max(max, r.createdAtMs), 0);
  if (lastAttempt > 0 && now - lastAttempt < REPORT_COOLDOWN_MS) {
    const waitSec = Math.max(1, Math.ceil((REPORT_COOLDOWN_MS - (now - lastAttempt)) / 1000));
    return {
      allowed: false,
      code: 'cooldown',
      message: `Please wait ${waitSec}s before submitting another report.`,
    };
  }

  const recentBurstCount = allRecords.filter((r) => now - r.createdAtMs < REPORT_BURST_WINDOW_MS).length;
  if (recentBurstCount >= REPORT_MAX_PER_WINDOW) {
    return {
      allowed: false,
      code: 'rate_limited',
      message: 'Too many reports submitted in a short period. Please try again later.',
    };
  }

  return { allowed: true };
}

export async function submitAbuseReport(params: {
  reporterUid: string;
  reportedUid: string;
  contextType: AbuseReportContext;
  contextId: string;
  reason: ReportReason;
  details: string;
  blockRequested: boolean;
  existingReports?: AbuseReport[];
}): Promise<string> {
  const nowMs = Date.now();
  const guard = evaluateReportSubmissionGuard({
    reporterUid: params.reporterUid,
    reportedUid: params.reportedUid,
    contextId: params.contextId,
    reason: params.reason,
    existingReports: params.existingReports,
    recentLocalRecords: loadStoredReportHistory(params.reporterUid),
    nowMs,
  });
  if (!guard.allowed) {
    throw new Error(guard.message || 'Unable to submit report right now.');
  }

  const reportId = `rep_${nowMs}_${Math.random().toString(36).slice(2, 8)}`;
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
    recordSubmittedReportAttempt(params.reporterUid, {
      reportedUid: params.reportedUid,
      contextId: params.contextId.slice(0, 128),
      reason: params.reason,
      createdAtMs: nowMs,
    });
    if (params.blockRequested) {
      await blockUser(params.reporterUid, params.reportedUid, `Reported: ${params.reason}`);
    }
    return reportId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export const ALLOWED_ABUSE_REPORT_STATUSES: ReadonlyArray<AbuseReportStatus> = [
  'submitted',
  'reviewing',
  'resolved',
  'dismissed',
];

export function validateAbuseReportAdminUpdate(params: {
  reportId: string;
  status: string;
  resolutionNote?: string;
}): { ok: true; status: AbuseReportStatus; resolutionNote: string } | { ok: false; error: string } {
  const reportId = (params.reportId || '').trim();
  if (!/^[a-zA-Z0-9_-]{4,128}$/.test(reportId)) {
    return { ok: false, error: 'Invalid abuse report ID.' };
  }
  if (!ALLOWED_ABUSE_REPORT_STATUSES.includes(params.status as AbuseReportStatus)) {
    return { ok: false, error: 'Invalid abuse report status.' };
  }
  const cleanNote = String(params.resolutionNote || '')
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .trim()
    .slice(0, 500);
  return {
    ok: true,
    status: params.status as AbuseReportStatus,
    resolutionNote: cleanNote,
  };
}

/**
 * Paginated Super Admin loader for abuse & safety reports.
 * Firestore rules restrict read/list of other users' reports strictly to isAdmin().
 */
export async function fetchAbuseReportsAdmin(maxPages = 10): Promise<AbuseReport[]> {
  const path = COLLECTIONS.REPORTS;
  const pageSize = 200;
  const all: AbuseReport[] = [];
  let cursor: QueryDocumentSnapshot | null = null;
  try {
    for (let page = 0; page < Math.max(1, Math.min(maxPages, 25)); page += 1) {
      const q: Query<DocumentData> = cursor
        ? query(
            collection(db, COLLECTIONS.REPORTS),
            orderBy('createdAt', 'desc'),
            startAfter(cursor),
            limit(pageSize),
          )
        : query(
            collection(db, COLLECTIONS.REPORTS),
            orderBy('createdAt', 'desc'),
            limit(pageSize),
          );
      const snap: QuerySnapshot<DocumentData> = await getDocs(q);
      for (const d of snap.docs) {
        all.push({
          id: d.id,
          ...(d.data() as Omit<AbuseReport, 'id'>),
        });
      }
      if (snap.docs.length < pageSize) break;
      cursor = snap.docs[snap.docs.length - 1];
    }
    return all;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

/**
 * Super Admin review update for an abuse report.
 * Only modifies status, resolutionNote, reviewedByUid, and updatedAt — original
 * reporter/reported/reason/details/createdAt fields remain strictly immutable.
 */
export async function updateAbuseReportAdmin(params: {
  reportId: string;
  status: AbuseReportStatus;
  resolutionNote?: string;
}): Promise<void> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Authentication required to review abuse reports.');
  }
  const check = validateAbuseReportAdminUpdate(params);
  if (!check.ok) {
    throw new Error(check.error);
  }
  const path = `${COLLECTIONS.REPORTS}/${params.reportId}`;
  try {
    await updateDoc(doc(db, COLLECTIONS.REPORTS, params.reportId), {
      status: check.status,
      resolutionNote: check.resolutionNote,
      reviewedByUid: user.uid,
      updatedAt: serverTimestamp(),
    });
    await recordAdminAuditLog({
      action: 'review_abuse_report',
      targetType: 'report',
      targetId: params.reportId,
      summary: `Updated abuse report ${params.reportId} to ${check.status}${check.resolutionNote ? ` (${check.resolutionNote.slice(0, 120)})` : ''}`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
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
