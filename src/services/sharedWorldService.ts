import {
  doc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
  Unsubscribe,
} from 'firebase/firestore';
import { COLLECTIONS, SHARED_WORLD_SESSION_ID } from '../core/constants';
import { db, handleFirestoreError, OperationType } from '../core/firebase';
import { trackAnalyticsEvent } from './analyticsService';
import { getPresetById } from '../features/reality/backgroundLibrary';
import {
  clampNumber,
  clampRealitySettings,
  clampWorld3dCamera,
  DEFAULT_REALITY_SETTINGS,
  DEFAULT_WORLD3D_CAMERA,
  RealitySettings,
} from '../features/reality/realityTypes';
import { getWorld3dById } from '../features/reality/worlds3dMeta';
import {
  SharedWorldCallTarget,
  SharedWorldEnvironmentKind,
  SharedWorldEnvironmentSelection,
  SharedWorldParticipantStatus,
  SharedWorldSession,
} from '../models/types';
import { ensureWorldAssetsCached } from './realityWorldCache';

const MAX_PARTICIPANTS_TRACKED = 20;

export function getSharedWorldDocPath(target: SharedWorldCallTarget): string {
  const parentCol = target.kind === 'direct' ? COLLECTIONS.DIRECT_CALLS : COLLECTIONS.ROOMS;
  return `${parentCol}/${target.id}/${COLLECTIONS.SHARED_WORLD}/${SHARED_WORLD_SESSION_ID}`;
}

function getSharedWorldDocRef(target: SharedWorldCallTarget) {
  const parentCol = target.kind === 'direct' ? COLLECTIONS.DIRECT_CALLS : COLLECTIONS.ROOMS;
  return doc(db, parentCol, target.id, COLLECTIONS.SHARED_WORLD, SHARED_WORLD_SESSION_ID);
}

export function clampSharedWorldSelection(
  raw?: Partial<SharedWorldEnvironmentSelection> | null,
): SharedWorldEnvironmentSelection {
  const kind: SharedWorldEnvironmentKind =
    raw?.environmentKind === 'replace' || raw?.environmentKind === 'animated'
      ? raw.environmentKind
      : 'world3d';

  const world = getWorld3dById(raw?.world3dId || DEFAULT_REALITY_SETTINGS.world3dId);
  const preset = getPresetById(
    raw?.presetId ||
      (kind === 'world3d' ? world.fallbackPresetId : DEFAULT_REALITY_SETTINGS.presetId),
  );

  return {
    environmentKind: kind,
    world3dId: world.id,
    presetId: preset.id,
    world3dCamera: clampWorld3dCamera(raw?.world3dCamera || DEFAULT_WORLD3D_CAMERA),
    bgBrightness: Math.round(
      clampNumber(raw?.bgBrightness ?? DEFAULT_REALITY_SETTINGS.bgBrightness, 50, 150),
    ),
    naturalLighting: Math.round(
      clampNumber(raw?.naturalLighting ?? DEFAULT_REALITY_SETTINGS.naturalLighting, 0, 100),
    ),
  };
}

export function selectionFromRealitySettings(
  settings: RealitySettings,
): SharedWorldEnvironmentSelection {
  const kind: SharedWorldEnvironmentKind =
    settings.mode === 'replace' || settings.mode === 'animated' ? settings.mode : 'world3d';
  return clampSharedWorldSelection({
    environmentKind: kind,
    world3dId: settings.world3dId,
    presetId: settings.presetId,
    world3dCamera: settings.world3dCamera,
    bgBrightness: settings.bgBrightness,
    naturalLighting: settings.naturalLighting,
  });
}

export function getSharedWorldLabel(selection: SharedWorldEnvironmentSelection): {
  title: string;
  subtitle: string;
  accentHex: string;
} {
  if (selection.environmentKind === 'world3d') {
    const world = getWorld3dById(selection.world3dId);
    return {
      title: world.name,
      subtitle: `3D World · ${world.category}`,
      accentHex: world.accentHex,
    };
  }
  const preset = getPresetById(selection.presetId);
  return {
    title: preset.name,
    subtitle: `${selection.environmentKind === 'animated' ? 'Animated Scene' : 'Static Scene'} · ${preset.category}`,
    accentHex: preset.accentHex,
  };
}

export function isUserJoinedInSharedWorld(
  session: SharedWorldSession | null,
  myUid: string,
): boolean {
  if (!session || session.status !== 'active' || !myUid) return false;
  return session.participantStates?.[myUid] === 'joined';
}

/**
 * Determines whether a participant should see the shared world invitation / join prompt.
 * Handles both explicit invitations AND late joiners connecting to an active group call.
 */
export function isUserInvitedToSharedWorld(
  session: SharedWorldSession | null,
  myUid: string,
  isActiveInCall: boolean,
): boolean {
  if (!session || session.status !== 'active' || !myUid) return false;
  const myState = session.participantStates?.[myUid];
  if (myState === 'invited') return true;
  if (isActiveInCall && !myState) {
    // Late joiner entering an ongoing call where a Shared World is already active
    return Object.values(session.participantStates || {}).includes('joined');
  }
  return false;
}

export function shouldAutoSyncSharedWorld(
  session: SharedWorldSession | null,
  myUid: string,
  currentReality: RealitySettings,
): boolean {
  if (!isUserJoinedInSharedWorld(session, myUid) || !session) return false;
  const clamped = clampSharedWorldSelection(session);
  const cam = clampWorld3dCamera(currentReality.world3dCamera);
  return (
    currentReality.mode !== clamped.environmentKind ||
    currentReality.world3dId !== clamped.world3dId ||
    currentReality.presetId !== clamped.presetId ||
    currentReality.bgBrightness !== clamped.bgBrightness ||
    currentReality.naturalLighting !== clamped.naturalLighting ||
    cam.yaw !== clamped.world3dCamera.yaw ||
    cam.pitch !== clamped.world3dCamera.pitch ||
    cam.zoom !== clamped.world3dCamera.zoom
  );
}

/**
 * Applies synchronized shared environment selection & camera/lighting settings cleanly
 * while preserving the local participant's adaptive device quality, vlog tracking, and AR toggles.
 */
export function applySharedWorldToRealitySettings(
  selectionOrSession: SharedWorldEnvironmentSelection,
  currentReality: RealitySettings,
): RealitySettings {
  const selection = clampSharedWorldSelection(selectionOrSession);
  return clampRealitySettings({
    ...currentReality,
    mode: selection.environmentKind,
    world3dId: selection.world3dId,
    presetId: selection.presetId,
    world3dCamera: { ...selection.world3dCamera },
    bgBrightness: selection.bgBrightness,
    naturalLighting: selection.naturalLighting,
  });
}

export function restoreNormalRealitySettings(currentReality: RealitySettings): RealitySettings {
  return clampRealitySettings({
    ...currentReality,
    mode: 'normal',
  });
}

function capParticipantStates(
  states: Record<string, SharedWorldParticipantStatus>,
): Record<string, SharedWorldParticipantStatus> {
  const entries = Object.entries(states).filter(
    ([uid, st]) =>
      Boolean(uid) && (st === 'joined' || st === 'invited' || st === 'declined' || st === 'left'),
  );
  const bounded = entries.slice(0, MAX_PARTICIPANTS_TRACKED);
  return Object.fromEntries(bounded);
}

function capTargetUids(uids: string[], excludeUid?: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const uid of uids) {
    if (!uid || uid === excludeUid || seen.has(uid)) continue;
    seen.add(uid);
    out.push(uid);
    if (out.length >= MAX_PARTICIPANTS_TRACKED) break;
  }
  return out;
}

export function buildSharedWorldStartPayload(params: {
  myUid: string;
  inviteTargetUids: string[];
  selection: SharedWorldEnvironmentSelection;
  existingSession: SharedWorldSession | null;
}) {
  const cleanSelection = clampSharedWorldSelection(params.selection);
  const cleanTargets = capTargetUids(params.inviteTargetUids, params.myUid);
  const existing = params.existingSession;
  const keepActiveHost = existing && existing.status === 'active';

  const nextStates: Record<string, SharedWorldParticipantStatus> = keepActiveHost
    ? { ...existing.participantStates }
    : {};

  nextStates[params.myUid] = 'joined';
  for (const targetUid of cleanTargets) {
    if (!keepActiveHost || nextStates[targetUid] !== 'joined') {
      nextStates[targetUid] = 'invited';
    }
  }

  const nextTargets = capTargetUids(
    Object.entries(nextStates)
      .filter(([, st]) => st === 'invited')
      .map(([uid]) => uid),
    params.myUid,
  );

  return {
    status: 'active' as const,
    hostUid: keepActiveHost ? existing.hostUid : params.myUid,
    environmentKind: cleanSelection.environmentKind,
    world3dId: cleanSelection.world3dId,
    presetId: cleanSelection.presetId,
    world3dCamera: cleanSelection.world3dCamera,
    bgBrightness: cleanSelection.bgBrightness,
    naturalLighting: cleanSelection.naturalLighting,
    pendingInviteFromUid: nextTargets.length > 0 ? params.myUid : '',
    pendingInviteTargetUids: nextTargets,
    participantStates: capParticipantStates(nextStates),
    revision: Math.min(1000000, Math.max(1, (existing?.revision || 0) + 1)),
    updatedByUid: params.myUid,
  };
}

export function buildSharedWorldRespondPayload(params: {
  myUid: string;
  decision: 'accept' | 'decline';
  existingSession: SharedWorldSession;
}) {
  const nextStates: Record<string, SharedWorldParticipantStatus> = {
    ...params.existingSession.participantStates,
    [params.myUid]: params.decision === 'accept' ? 'joined' : 'declined',
  };
  const nextTargets = capTargetUids(
    (params.existingSession.pendingInviteTargetUids || []).filter((uid) => uid !== params.myUid),
  );
  return {
    pendingInviteFromUid: nextTargets.length > 0 ? params.existingSession.pendingInviteFromUid : '',
    pendingInviteTargetUids: nextTargets,
    participantStates: capParticipantStates(nextStates),
    revision: Math.min(1000000, Math.max(1, (params.existingSession.revision || 0) + 1)),
    updatedByUid: params.myUid,
  };
}

export function buildSharedWorldInvitePayload(params: {
  myUid: string;
  peerUids: string[];
  existingSession: SharedWorldSession;
}) {
  const cleanPeers = capTargetUids(params.peerUids, params.myUid);
  const nextStates: Record<string, SharedWorldParticipantStatus> = {
    ...params.existingSession.participantStates,
  };
  for (const uid of cleanPeers) {
    if (nextStates[uid] !== 'joined') {
      nextStates[uid] = 'invited';
    }
  }
  const nextTargets = capTargetUids(
    Object.entries(nextStates)
      .filter(([, st]) => st === 'invited')
      .map(([uid]) => uid),
    params.myUid,
  );
  return {
    pendingInviteFromUid: nextTargets.length > 0 ? params.myUid : '',
    pendingInviteTargetUids: nextTargets,
    participantStates: capParticipantStates(nextStates),
    revision: Math.min(1000000, Math.max(1, (params.existingSession.revision || 0) + 1)),
    updatedByUid: params.myUid,
  };
}

export function buildSharedWorldLeavePayload(params: {
  myUid: string;
  existingSession: SharedWorldSession;
}) {
  const nextStates: Record<string, SharedWorldParticipantStatus> = {
    ...params.existingSession.participantStates,
    [params.myUid]: 'left',
  };
  const nextTargets = capTargetUids(
    (params.existingSession.pendingInviteTargetUids || []).filter((uid) => uid !== params.myUid),
  );
  return {
    pendingInviteFromUid: nextTargets.length > 0 ? params.existingSession.pendingInviteFromUid : '',
    pendingInviteTargetUids: nextTargets,
    participantStates: capParticipantStates(nextStates),
    revision: Math.min(1000000, Math.max(1, (params.existingSession.revision || 0) + 1)),
    updatedByUid: params.myUid,
  };
}

export function buildSharedWorldEndPayload(params: {
  myUid: string;
  existingSession: SharedWorldSession;
}) {
  const nextStates: Record<string, SharedWorldParticipantStatus> = {
    ...params.existingSession.participantStates,
  };
  for (const uid of Object.keys(nextStates)) {
    if (nextStates[uid] === 'joined' || nextStates[uid] === 'invited') {
      nextStates[uid] = 'left';
    }
  }
  return {
    status: 'ended' as const,
    pendingInviteFromUid: '',
    pendingInviteTargetUids: [] as string[],
    participantStates: capParticipantStates(nextStates),
    revision: Math.min(1000000, Math.max(1, (params.existingSession.revision || 0) + 1)),
    updatedByUid: params.myUid,
  };
}

export function getSharedWorldParticipantSummary(
  session: SharedWorldSession | null,
  participantUids: string[],
): Array<{ uid: string; status: SharedWorldParticipantStatus | 'normal' }> {
  const seen = new Set<string>();
  const ordered: string[] = [];
  for (const uid of participantUids) {
    if (uid && !seen.has(uid)) {
      seen.add(uid);
      ordered.push(uid);
    }
  }
  if (session) {
    for (const uid of Object.keys(session.participantStates || {})) {
      if (uid && !seen.has(uid)) {
        seen.add(uid);
        ordered.push(uid);
      }
    }
  }
  return ordered.map((uid) => ({
    uid,
    status: session?.participantStates?.[uid] || 'normal',
  }));
}

export function subscribeSharedWorldSession(
  target: SharedWorldCallTarget,
  onData: (session: SharedWorldSession | null) => void,
): Unsubscribe {
  const path = getSharedWorldDocPath(target);
  const ref = getSharedWorldDocRef(target);
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      const data = snap.data() as Omit<SharedWorldSession, 'id'>;
      const session: SharedWorldSession = {
        id: snap.id,
        ...data,
        ...clampSharedWorldSelection(data),
      };
      // Pre-cache matching 3D world locally in background (zero media transfer over WebRTC)
      if (session.status === 'active' && session.environmentKind === 'world3d') {
        void ensureWorldAssetsCached(session.world3dId);
      }
      onData(session);
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, path);
    },
  );
}

export async function startOrChangeSharedWorld(params: {
  target: SharedWorldCallTarget;
  myUid: string;
  inviteTargetUids: string[];
  selection: SharedWorldEnvironmentSelection;
  existingSession: SharedWorldSession | null;
}): Promise<void> {
  const path = getSharedWorldDocPath(params.target);
  const ref = getSharedWorldDocRef(params.target);
  const payload = buildSharedWorldStartPayload(params);

  if (payload.environmentKind === 'world3d') {
    await ensureWorldAssetsCached(payload.world3dId);
  }

  try {
    if (!params.existingSession) {
      await setDoc(ref, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        ...payload,
        updatedAt: serverTimestamp(),
      });
    }
    void trackAnalyticsEvent('vr_session', payload.environmentKind);
  } catch (error) {
    handleFirestoreError(
      error,
      params.existingSession ? OperationType.UPDATE : OperationType.CREATE,
      path,
    );
  }
}

export async function respondToSharedWorldInvite(params: {
  target: SharedWorldCallTarget;
  myUid: string;
  decision: 'accept' | 'decline';
  existingSession: SharedWorldSession;
}): Promise<void> {
  const path = getSharedWorldDocPath(params.target);
  const ref = getSharedWorldDocRef(params.target);
  const payload = buildSharedWorldRespondPayload(params);

  if (params.decision === 'accept' && params.existingSession.environmentKind === 'world3d') {
    await ensureWorldAssetsCached(params.existingSession.world3dId);
  }

  try {
    await updateDoc(ref, {
      ...payload,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function invitePeersToSharedWorld(params: {
  target: SharedWorldCallTarget;
  myUid: string;
  peerUids: string[];
  existingSession: SharedWorldSession;
}): Promise<void> {
  const path = getSharedWorldDocPath(params.target);
  const ref = getSharedWorldDocRef(params.target);
  const payload = buildSharedWorldInvitePayload(params);

  try {
    await updateDoc(ref, {
      ...payload,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateSharedWorldEnvironmentSettings(params: {
  target: SharedWorldCallTarget;
  myUid: string;
  selection: SharedWorldEnvironmentSelection;
  existingSession: SharedWorldSession;
}): Promise<void> {
  if (params.existingSession.status !== 'active') return;
  const path = getSharedWorldDocPath(params.target);
  const ref = getSharedWorldDocRef(params.target);
  const clean = clampSharedWorldSelection(params.selection);

  if (clean.environmentKind === 'world3d') {
    await ensureWorldAssetsCached(clean.world3dId);
  }

  try {
    await updateDoc(ref, {
      environmentKind: clean.environmentKind,
      world3dId: clean.world3dId,
      presetId: clean.presetId,
      world3dCamera: clean.world3dCamera,
      bgBrightness: clean.bgBrightness,
      naturalLighting: clean.naturalLighting,
      revision: Math.min(1000000, Math.max(1, (params.existingSession.revision || 0) + 1)),
      updatedByUid: params.myUid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function leaveSharedWorldSession(params: {
  target: SharedWorldCallTarget;
  myUid: string;
  existingSession: SharedWorldSession;
}): Promise<void> {
  if (params.existingSession.status !== 'active') return;
  const path = getSharedWorldDocPath(params.target);
  const ref = getSharedWorldDocRef(params.target);
  const payload = buildSharedWorldLeavePayload(params);

  try {
    await updateDoc(ref, {
      ...payload,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function returnCallToNormalMode(params: {
  target: SharedWorldCallTarget;
  myUid: string;
  existingSession: SharedWorldSession | null;
}): Promise<void> {
  if (!params.existingSession || params.existingSession.status !== 'active') return;
  const path = getSharedWorldDocPath(params.target);
  const ref = getSharedWorldDocRef(params.target);
  const isHost = params.existingSession.hostUid === params.myUid;
  const otherJoined = Object.entries(params.existingSession.participantStates || {}).some(
    ([uid, st]) => uid !== params.myUid && st === 'joined',
  );

  // If the host returns to normal call or no other joined participant remains, end the shared session cleanly.
  const shouldEndAll = isHost || !otherJoined;
  const payload = shouldEndAll
    ? buildSharedWorldEndPayload({ myUid: params.myUid, existingSession: params.existingSession })
    : buildSharedWorldLeavePayload({ myUid: params.myUid, existingSession: params.existingSession });

  try {
    await updateDoc(ref, {
      ...payload,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
