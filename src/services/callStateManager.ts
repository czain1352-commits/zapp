import { DirectCall, DirectCallStatus } from '../models/types';
import { CallConnectionState } from './rtcConfig';

export const TERMINAL_CALL_STATUSES = new Set<DirectCallStatus>([
  'declined',
  'missed',
  'busy',
  'ended',
  'failed',
]);

export const ACTIVE_CALL_STATUSES = new Set<DirectCallStatus>([
  'ringing',
  'accepted',
  'connected',
]);

export const CALL_STALE_THRESHOLDS = {
  /** Ringing calls older than 45s are expired (above 35s ring timeout). */
  RINGING_MAX_AGE_MS: 45_000,
  /** Non-terminal accepted/connected calls without a live local controller older than 35s are orphaned. */
  ORPHANED_ACTIVE_MAX_AGE_MS: 35_000,
  /** Maximum ICE disconnect/failure grace window before marking the call failed. */
  RECONNECT_FAIL_MS: 22_000,
} as const;

export function isCallTerminalStatus(status?: DirectCallStatus | null): boolean {
  if (!status) return true;
  return TERMINAL_CALL_STATUSES.has(status);
}

/**
 * Extracts a reliable epoch timestamp for a DirectCall even while Firestore
 * serverTimestamp() is still pending locally (by falling back to the `dc_<ms>_...` ID).
 */
export function getDirectCallActivityMs(call: DirectCall, fallbackNowMs = Date.now()): number {
  const updatedMs = call.updatedAt?.toMillis?.();
  if (typeof updatedMs === 'number' && updatedMs > 0) return updatedMs;
  const createdMs = call.createdAt?.toMillis?.();
  if (typeof createdMs === 'number' && createdMs > 0) return createdMs;
  const idMatch = /^dc_(\d{12,15})_/.exec(call.id || '');
  if (idMatch) {
    const parsed = Number(idMatch[1]);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  return fallbackNowMs;
}

export function getDirectCallCreatedMs(call: DirectCall, fallbackNowMs = Date.now()): number {
  const createdMs = call.createdAt?.toMillis?.();
  if (typeof createdMs === 'number' && createdMs > 0) return createdMs;
  const idMatch = /^dc_(\d{12,15})_/.exec(call.id || '');
  if (idMatch) {
    const parsed = Number(idMatch[1]);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  return fallbackNowMs;
}

export interface StaleCallCheck {
  stale: boolean;
  reason?: 'terminal' | 'ring_expired' | 'orphaned_session';
  suggestedNextStatus?: 'missed' | 'ended';
}

export function isDirectCallStale(
  call: DirectCall,
  opts: {
    nowMs?: number;
    hasLiveController: boolean;
    liveControllerCallId?: string | null;
  },
): StaleCallCheck {
  const nowMs = opts.nowMs ?? Date.now();

  if (isCallTerminalStatus(call.status)) {
    return { stale: true, reason: 'terminal' };
  }

  const isOwnedByLiveController =
    opts.hasLiveController && opts.liveControllerCallId === call.id;

  if (call.status === 'ringing') {
    const createdAge = nowMs - getDirectCallCreatedMs(call, nowMs);
    if (createdAge > CALL_STALE_THRESHOLDS.RINGING_MAX_AGE_MS) {
      return { stale: true, reason: 'ring_expired', suggestedNextStatus: 'missed' };
    }
    return { stale: false };
  }

  // accepted or connected
  if (!isOwnedByLiveController) {
    const activityAge = nowMs - getDirectCallActivityMs(call, nowMs);
    if (activityAge > CALL_STALE_THRESHOLDS.ORPHANED_ACTIVE_MAX_AGE_MS) {
      return { stale: true, reason: 'orphaned_session', suggestedNextStatus: 'ended' };
    }
  }

  return { stale: false };
}

export interface EffectiveDirectCallState {
  activeCall: DirectCall | null;
  isTrulyActive: boolean;
  needsReset: boolean;
  reason?: 'none' | 'missing_doc' | 'terminal' | 'ring_expired' | 'orphaned_session' | 'disconnected';
}

/**
 * Single source of truth determining whether the user is genuinely in an active direct call
 * vs holding a stale/zombie activeDirectCallId that must be cleared.
 */
export function resolveActiveDirectCallState(params: {
  activeCallId: string | null;
  activeCallDoc: DirectCall | null;
  directCalls: DirectCall[];
  hasLiveController: boolean;
  liveControllerCallId?: string | null;
  connState?: CallConnectionState;
  nowMs?: number;
}): EffectiveDirectCallState {
  const nowMs = params.nowMs ?? Date.now();

  if (!params.activeCallId) {
    return { activeCall: null, isTrulyActive: false, needsReset: false, reason: 'none' };
  }

  const call =
    (params.activeCallDoc && params.activeCallDoc.id === params.activeCallId
      ? params.activeCallDoc
      : null) ||
    params.directCalls.find((c) => c.id === params.activeCallId) ||
    null;

  if (!call) {
    return {
      activeCall: null,
      isTrulyActive: false,
      needsReset: true,
      reason: 'missing_doc',
    };
  }

  if (isCallTerminalStatus(call.status)) {
    return {
      activeCall: call,
      isTrulyActive: false,
      needsReset: true,
      reason: 'terminal',
    };
  }

  if (
    (params.connState === 'failed' || params.connState === 'closed') &&
    !params.hasLiveController
  ) {
    return {
      activeCall: call,
      isTrulyActive: false,
      needsReset: true,
      reason: 'disconnected',
    };
  }

  const staleCheck = isDirectCallStale(call, {
    nowMs,
    hasLiveController: params.hasLiveController,
    liveControllerCallId: params.liveControllerCallId,
  });

  if (staleCheck.stale) {
    return {
      activeCall: call,
      isTrulyActive: false,
      needsReset: true,
      reason: staleCheck.reason,
    };
  }

  return {
    activeCall: call,
    isTrulyActive: true,
    needsReset: false,
  };
}

export interface CallStartEligibility {
  allowed: boolean;
  reason?: string;
  shouldResetStale: boolean;
  staleCallToClose?: DirectCall | null;
}

export function evaluateCallStartEligibility(params: {
  isStartingCall: boolean;
  activeCallId: string | null;
  activeCallDoc: DirectCall | null;
  directCalls: DirectCall[];
  hasLiveController: boolean;
  liveControllerCallId?: string | null;
  connState?: CallConnectionState;
  nowMs?: number;
}): CallStartEligibility {
  if (params.isStartingCall) {
    return {
      allowed: false,
      reason: 'Starting call...',
      shouldResetStale: false,
    };
  }

  const resolved = resolveActiveDirectCallState(params);
  if (resolved.isTrulyActive) {
    return {
      allowed: false,
      reason: 'You are already on a call.',
      shouldResetStale: false,
    };
  }

  if (resolved.needsReset) {
    return {
      allowed: true,
      shouldResetStale: true,
      staleCallToClose:
        resolved.activeCall && !isCallTerminalStatus(resolved.activeCall.status)
          ? resolved.activeCall
          : null,
    };
  }

  return {
    allowed: true,
    shouldResetStale: false,
  };
}

export interface StaleCallCleanupAction {
  call: DirectCall;
  nextStatus: 'missed' | 'ended';
}

/**
 * Finds stale non-terminal DirectCall records involving `myUid` that should be
 * marked terminal so they never jam future calls or appear as ghost rings.
 */
export function findStaleDirectCalls(
  directCalls: DirectCall[],
  myUid: string,
  liveControllerCallId: string | null,
  hasLiveController: boolean,
  nowMs = Date.now(),
): StaleCallCleanupAction[] {
  const actions: StaleCallCleanupAction[] = [];
  for (const call of directCalls) {
    if (!call.members?.includes(myUid)) continue;
    if (isCallTerminalStatus(call.status)) continue;

    const check = isDirectCallStale(call, {
      nowMs,
      hasLiveController,
      liveControllerCallId,
    });
    if (check.stale && check.suggestedNextStatus) {
      actions.push({ call, nextStatus: check.suggestedNextStatus });
    }
  }
  return actions;
}

/**
 * Returns the newest valid incoming ringing call for `myUid`, ignoring any expired rings.
 */
export function findFreshIncomingCall(
  directCalls: DirectCall[],
  myUid: string,
  nowMs = Date.now(),
): DirectCall | null {
  for (const call of directCalls) {
    if (call.calleeUid !== myUid || call.status !== 'ringing') continue;
    const age = nowMs - getDirectCallCreatedMs(call, nowMs);
    if (age <= CALL_STALE_THRESHOLDS.RINGING_MAX_AGE_MS) {
      return call;
    }
  }
  return null;
}
