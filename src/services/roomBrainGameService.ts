import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  updateDoc,
  type Unsubscribe,
} from 'firebase/firestore';
import { COLLECTIONS } from '../core/constants';
import { db, handleFirestoreError, OperationType } from '../core/firebase';
import { getBrainGameById } from '../features/roomGames/GameRegistry';
import type { BrainGameId } from '../features/roomGames/GameTypes';
import type {
  BrainActionResult,
  BrainEventType,
  BrainGameConfig,
  BrainTeamId,
  RoomBrainEventDoc,
  RoomBrainPlayerStateDoc,
  RoomBrainSessionDoc,
} from '../features/roomGames/GameSessionTypes';
import {
  assignDefaultTeams,
  BRAIN_SESSION_LIMITS,
  buildDeterministicActionId,
  buildFinalResultRef,
  buildTurnOrder,
  canJoinBrainSession,
  canStartBrainSession,
  checkRevisionConflict,
  computeNextHostAfterLeave,
  computeNextTurn,
  isTerminalSessionStatus,
  isValidBrainEntityId,
  isValidStatusTransition,
  isValidTeamAssignment,
  sanitizeSessionConfig,
} from '../features/roomGames/core/gameUtils';
import { dispatchCrossDeviceNotification } from './notificationService';
import { trackAnalyticsEvent } from './analyticsService';
import type { HangoutRoom } from '../models/types';
import {
  applyWoodenPuzzleSwap,
  createInitialWoodenPuzzleBoard,
  expireWoodenPuzzleBoardState,
} from '../features/roomGames/games/woodenPuzzle/woodenPuzzleEngine';
import type {
  WoodenPuzzleBoardDoc,
  WoodenPuzzleMoveResult,
  WoodenPuzzleSetupOptions,
} from '../features/roomGames/games/woodenPuzzle/woodenPuzzleTypes';

/**
 * Firestore Real-Time Multiplayer Foundation Service for Zapp Rooms Brain Games Hub.
 *
 * Security & Integrity Notes:
 * - Every shared state mutation runs inside Firestore `runTransaction` with strict `revision`
 *   checks and deterministic `eventId === actionId` idempotency docs.
 * - Individual player state lives in `/playerStates/{playerId}` (owner-only write rules) so
 *   players cannot forge another player's score or overwrite concurrent player updates.
 * - Client-side Firestore rules CANNOT provide full server-authoritative anti-cheat against a
 *   modified client forging its own score or inspecting answers shipped in the JS bundle.
 *   Trusted scoring & hidden answer verification require Firebase Cloud Functions or a
 *   dedicated backend with database write IAM.
 */

function brainGamesCol(roomId: string) {
  return collection(db, COLLECTIONS.ROOMS, roomId, COLLECTIONS.BRAIN_GAMES);
}

function brainSessionRef(roomId: string, sessionId: string) {
  return doc(db, COLLECTIONS.ROOMS, roomId, COLLECTIONS.BRAIN_GAMES, sessionId);
}

function brainPlayerStatesCol(roomId: string, sessionId: string) {
  return collection(
    db,
    COLLECTIONS.ROOMS,
    roomId,
    COLLECTIONS.BRAIN_GAMES,
    sessionId,
    COLLECTIONS.PLAYER_STATES,
  );
}

function brainPlayerStateRef(roomId: string, sessionId: string, playerId: string) {
  return doc(
    db,
    COLLECTIONS.ROOMS,
    roomId,
    COLLECTIONS.BRAIN_GAMES,
    sessionId,
    COLLECTIONS.PLAYER_STATES,
    playerId,
  );
}

function brainEventsCol(roomId: string, sessionId: string) {
  return collection(
    db,
    COLLECTIONS.ROOMS,
    roomId,
    COLLECTIONS.BRAIN_GAMES,
    sessionId,
    COLLECTIONS.EVENTS,
  );
}

function brainEventRef(roomId: string, sessionId: string, eventId: string) {
  return doc(
    db,
    COLLECTIONS.ROOMS,
    roomId,
    COLLECTIONS.BRAIN_GAMES,
    sessionId,
    COLLECTIONS.EVENTS,
    eventId,
  );
}

function brainBoardRef(roomId: string, sessionId: string) {
  return doc(
    db,
    COLLECTIONS.ROOMS,
    roomId,
    COLLECTIONS.BRAIN_GAMES,
    sessionId,
    COLLECTIONS.BOARDS,
    'main',
  );
}

// ---------------------------------------------------------------------------
// Subscriptions (strictly bounded with limit(), always return unsubscribe)
// ---------------------------------------------------------------------------

export function subscribeRoomBrainSessions(
  roomId: string,
  onData: (sessions: RoomBrainSessionDoc[]) => void,
): Unsubscribe {
  const path = `${COLLECTIONS.ROOMS}/${roomId}/${COLLECTIONS.BRAIN_GAMES}`;
  const q = query(brainGamesCol(roomId), orderBy('updatedAt', 'desc'), limit(12));
  return onSnapshot(
    q,
    (snap) => {
      onData(
        snap.docs.map((d) => ({
          ...(d.data() as Omit<RoomBrainSessionDoc, 'sessionId'>),
          sessionId: d.id,
        })),
      );
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path),
  );
}

export function subscribeBrainSession(
  roomId: string,
  sessionId: string,
  onData: (session: RoomBrainSessionDoc | null) => void,
): Unsubscribe {
  const path = `${COLLECTIONS.ROOMS}/${roomId}/${COLLECTIONS.BRAIN_GAMES}/${sessionId}`;
  return onSnapshot(
    brainSessionRef(roomId, sessionId),
    (snap) => {
      onData(
        snap.exists()
          ? { ...(snap.data() as Omit<RoomBrainSessionDoc, 'sessionId'>), sessionId: snap.id }
          : null,
      );
    },
    (error) => handleFirestoreError(error, OperationType.GET, path),
  );
}

export function subscribeBrainPlayerStates(
  roomId: string,
  sessionId: string,
  onData: (players: RoomBrainPlayerStateDoc[]) => void,
): Unsubscribe {
  const path = `${COLLECTIONS.ROOMS}/${roomId}/${COLLECTIONS.BRAIN_GAMES}/${sessionId}/${COLLECTIONS.PLAYER_STATES}`;
  const q = query(brainPlayerStatesCol(roomId, sessionId), limit(BRAIN_SESSION_LIMITS.MAX_PLAYERS));
  return onSnapshot(
    q,
    (snap) => {
      onData(
        snap.docs.map((d) => ({
          ...(d.data() as Omit<RoomBrainPlayerStateDoc, 'playerId'>),
          playerId: d.id,
        })),
      );
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path),
  );
}

export function subscribeBrainEvents(
  roomId: string,
  sessionId: string,
  onData: (events: RoomBrainEventDoc[]) => void,
): Unsubscribe {
  const path = `${COLLECTIONS.ROOMS}/${roomId}/${COLLECTIONS.BRAIN_GAMES}/${sessionId}/${COLLECTIONS.EVENTS}`;
  const q = query(brainEventsCol(roomId, sessionId), orderBy('createdAt', 'desc'), limit(40));
  return onSnapshot(
    q,
    (snap) => {
      onData(
        snap.docs.map((d) => ({
          ...(d.data() as Omit<RoomBrainEventDoc, 'eventId'>),
          eventId: d.id,
        })),
      );
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path),
  );
}

// ---------------------------------------------------------------------------
// Internal Membership Verification
// ---------------------------------------------------------------------------

async function loadAndVerifyRoomMember(roomId: string, uid: string): Promise<HangoutRoom> {
  if (!isValidBrainEntityId(roomId) || !isValidBrainEntityId(uid)) {
    throw new Error('Invalid room or user identifier.');
  }
  const snap = await getDoc(doc(db, COLLECTIONS.ROOMS, roomId));
  if (!snap.exists()) {
    throw new Error('Room does not exist.');
  }
  const room = { id: snap.id, ...(snap.data() as Omit<HangoutRoom, 'id'>) };
  if (!Array.isArray(room.members) || !room.members.includes(uid)) {
    throw new Error('Only members of this room can access Brain Games.');
  }
  return room;
}

function buildEventPayload(params: {
  actionId: string;
  sessionId: string;
  roomId: string;
  actorUid: string;
  type: BrainEventType;
  roundIndex: number;
  revision: number;
  summary: string;
  payload?: Record<string, unknown>;
}) {
  const rawJson = JSON.stringify(params.payload || {});
  return {
    eventId: params.actionId,
    actionId: params.actionId,
    sessionId: params.sessionId,
    roomId: params.roomId,
    actorUid: params.actorUid,
    type: params.type,
    roundIndex: Math.max(0, Math.trunc(params.roundIndex)),
    revision: params.revision,
    summary: params.summary.trim().slice(0, BRAIN_SESSION_LIMITS.MAX_SUMMARY_LENGTH),
    payloadJson: rawJson.slice(0, BRAIN_SESSION_LIMITS.MAX_EVENT_PAYLOAD_BYTES),
    createdAt: serverTimestamp(),
  };
}

// ---------------------------------------------------------------------------
// Session Lifecycle (Transactional + Revision-Checked + Idempotent)
// ---------------------------------------------------------------------------

export async function createBrainGameSession(params: {
  roomId: string;
  hostUid: string;
  gameId: BrainGameId;
  config?: Partial<BrainGameConfig>;
  invitedUids?: string[];
  allowPlannedLobbyPreview?: boolean;
}): Promise<RoomBrainSessionDoc> {
  const game = getBrainGameById(params.gameId);
  if (!game) {
    throw new Error('Unknown Brain Game ID.');
  }
  if (!game.implemented && !params.allowPlannedLobbyPreview) {
    throw new Error(`${game.title} is planned for a future stage and is not playable yet.`);
  }

  const room = await loadAndVerifyRoomMember(params.roomId, params.hostUid);
  const config = sanitizeSessionConfig({
    ...params.config,
    mode: params.config?.mode && game.supportedModes.includes(params.config.mode)
      ? params.config.mode
      : game.supportedModes[0],
  });

  const invitedUids = Array.from(
    new Set((params.invitedUids || []).filter((uid) => uid !== params.hostUid && room.members.includes(uid))),
  ).slice(0, BRAIN_SESSION_LIMITS.MAX_INVITED);

  const sessionRef = doc(brainGamesCol(params.roomId));
  const sessionId = sessionRef.id;
  const teamAssignments = assignDefaultTeams([params.hostUid], config.mode);
  const actionId = buildDeterministicActionId({
    sessionId,
    actorUid: params.hostUid,
    roundIndex: 0,
    actionSeq: 1,
    actionKey: 'create',
  });
  const now = serverTimestamp();

  const sessionData = {
    sessionId,
    roomId: params.roomId,
    gameId: params.gameId,
    hostUid: params.hostUid,
    playerUids: [params.hostUid],
    invitedUids,
    teamAssignments,
    status: 'lobby' as const,
    currentTurnUid: params.hostUid,
    turnOrder: [params.hostUid],
    turnIndex: 0,
    turnEndsAtMs: 0,
    roundIndex: 0,
    revision: 1,
    lastActionId: actionId,
    pointsAwarded: false,
    config,
    finalResultRef: null,
    createdAt: now,
    startedAt: null,
    completedAt: null,
    updatedAt: now,
  };

  try {
    await runTransaction(db, async (tx) => {
      tx.set(sessionRef, sessionData);
      tx.set(brainPlayerStateRef(params.roomId, sessionId, params.hostUid), {
        playerId: params.hostUid,
        sessionId,
        roomId: params.roomId,
        role: 'host',
        team: teamAssignments[params.hostUid],
        ready: false,
        connected: true,
        connectionState: 'connected',
        score: 0,
        streak: 0,
        progressPct: 0,
        movesCount: 0,
        lastActionId: actionId,
        lastActionSeq: 1,
        lastHeartbeatAtMs: Date.now(),
        joinedAt: now,
        updatedAt: now,
      });
      tx.set(
        brainEventRef(params.roomId, sessionId, actionId),
        buildEventPayload({
          actionId,
          sessionId,
          roomId: params.roomId,
          actorUid: params.hostUid,
          type: 'session_created',
          roundIndex: 0,
          revision: 1,
          summary: `Created ${game.title} lobby (${config.mode})`,
          payload: { gameId: params.gameId, mode: config.mode, maxPlayers: config.maxPlayers },
        }),
      );
    });

    void trackAnalyticsEvent('game_session', `brain_${params.gameId}`);
    return {
      ...sessionData,
      createdAt: undefined,
      startedAt: null,
      completedAt: null,
      updatedAt: undefined,
    };
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.CREATE,
      `${COLLECTIONS.ROOMS}/${params.roomId}/${COLLECTIONS.BRAIN_GAMES}/${sessionId}`,
    );
  }
}

export async function inviteFriendsToBrainSession(params: {
  roomId: string;
  sessionId: string;
  hostUid: string;
  hostName: string;
  roomName: string;
  targetUids: string[];
  expectedRevision?: number;
}): Promise<BrainActionResult> {
  const room = await loadAndVerifyRoomMember(params.roomId, params.hostUid);
  const validTargets = Array.from(
    new Set(params.targetUids.filter((uid) => uid !== params.hostUid && room.members.includes(uid))),
  ).slice(0, BRAIN_SESSION_LIMITS.MAX_INVITED);
  if (validTargets.length === 0) {
    return { ok: false, reason: 'Select at least one room member to invite.' };
  }

  let gameTitle = 'Brain Game';
  const result = await runTransaction(db, async (tx) => {
    const sRef = brainSessionRef(params.roomId, params.sessionId);
    const snap = await tx.get(sRef);
    if (!snap.exists()) return { ok: false, reason: 'Session not found.' };
    const session = snap.data() as RoomBrainSessionDoc;
    if (session.hostUid !== params.hostUid) {
      return { ok: false, reason: 'Only the host can invite players.' };
    }
    if (isTerminalSessionStatus(session.status)) {
      return { ok: false, reason: 'Cannot invite players to an ended session.' };
    }
    const rev = checkRevisionConflict(session.revision, params.expectedRevision);
    if (!rev.ok) return { ok: false, conflict: true, reason: rev.reason };

    gameTitle = getBrainGameById(session.gameId)?.title || 'Brain Game';
    const nextInvited = Array.from(new Set([...session.invitedUids, ...validTargets])).slice(
      0,
      BRAIN_SESSION_LIMITS.MAX_INVITED,
    );
    const actionId = buildDeterministicActionId({
      sessionId: params.sessionId,
      actorUid: params.hostUid,
      roundIndex: session.roundIndex,
      actionSeq: rev.nextRevision,
      actionKey: 'invite',
    });

    tx.update(sRef, {
      invitedUids: nextInvited,
      revision: rev.nextRevision,
      lastActionId: actionId,
      updatedAt: serverTimestamp(),
    });
    return { ok: true, revision: rev.nextRevision };
  });

  if (result.ok) {
    void dispatchCrossDeviceNotification({
      recipientUids: validTargets,
      senderUid: params.hostUid,
      senderName: params.hostName,
      kind: 'game_invite',
      title: `${gameTitle} Invite`,
      body: `${params.hostName} invited you to play ${gameTitle} in ${params.roomName}.`,
      targetType: 'room',
      targetId: params.roomId,
      tag: `zapp-brain-${params.sessionId}`,
    });
  }
  return result;
}

export async function joinBrainGameSession(params: {
  roomId: string;
  sessionId: string;
  uid: string;
  blockedUids?: ReadonlySet<string>;
  expectedRevision?: number;
}): Promise<BrainActionResult> {
  const room = await loadAndVerifyRoomMember(params.roomId, params.uid);

  return runTransaction(db, async (tx) => {
    const sRef = brainSessionRef(params.roomId, params.sessionId);
    const pRef = brainPlayerStateRef(params.roomId, params.sessionId, params.uid);
    const snap = await tx.get(sRef);
    if (!snap.exists()) return { ok: false, reason: 'Session not found.' };

    const session = snap.data() as RoomBrainSessionDoc;
    const access = canJoinBrainSession({
      session,
      uid: params.uid,
      roomMemberUids: room.members,
      blockedUids: params.blockedUids,
    });
    if (!access.allowed) return { ok: false, reason: access.reason };

    if (session.playerUids.includes(params.uid)) {
      return { ok: true, duplicate: true, revision: session.revision };
    }

    const rev = checkRevisionConflict(session.revision, params.expectedRevision);
    if (!rev.ok) return { ok: false, conflict: true, reason: rev.reason };

    const nextPlayers = [...session.playerUids, params.uid].slice(
      0,
      BRAIN_SESSION_LIMITS.MAX_PLAYERS,
    );
    const assignedTeam: BrainTeamId =
      session.config.mode === '2v2'
        ? (() => {
            const alpha = nextPlayers.filter((id) => session.teamAssignments[id] === 'alpha').length;
            const beta = nextPlayers.filter((id) => session.teamAssignments[id] === 'beta').length;
            return alpha <= beta ? 'alpha' : 'beta';
          })()
        : 'solo';
    const nextTeams = { ...session.teamAssignments, [params.uid]: assignedTeam };
    const actionId = buildDeterministicActionId({
      sessionId: params.sessionId,
      actorUid: params.uid,
      roundIndex: 0,
      actionSeq: rev.nextRevision,
      actionKey: 'join',
    });
    const now = serverTimestamp();

    tx.update(sRef, {
      playerUids: nextPlayers,
      teamAssignments: nextTeams,
      status: 'lobby',
      revision: rev.nextRevision,
      lastActionId: actionId,
      updatedAt: now,
    });
    tx.set(pRef, {
      playerId: params.uid,
      sessionId: params.sessionId,
      roomId: params.roomId,
      role: 'player',
      team: assignedTeam,
      ready: false,
      connected: true,
      connectionState: 'connected',
      score: 0,
      streak: 0,
      progressPct: 0,
      movesCount: 0,
      lastActionId: actionId,
      lastActionSeq: 1,
      lastHeartbeatAtMs: Date.now(),
      joinedAt: now,
      updatedAt: now,
    });
    tx.set(
      brainEventRef(params.roomId, params.sessionId, actionId),
      buildEventPayload({
        actionId,
        sessionId: params.sessionId,
        roomId: params.roomId,
        actorUid: params.uid,
        type: 'player_joined',
        roundIndex: 0,
        revision: rev.nextRevision,
        summary: 'Player joined the lobby',
        payload: { team: assignedTeam },
      }),
    );

    return { ok: true, revision: rev.nextRevision };
  });
}

export async function leaveBrainGameSession(params: {
  roomId: string;
  sessionId: string;
  uid: string;
  expectedRevision?: number;
}): Promise<BrainActionResult> {
  return runTransaction(db, async (tx) => {
    const sRef = brainSessionRef(params.roomId, params.sessionId);
    const snap = await tx.get(sRef);
    if (!snap.exists()) return { ok: false, reason: 'Session not found.' };
    const session = snap.data() as RoomBrainSessionDoc;

    if (!session.playerUids.includes(params.uid)) {
      return { ok: true, duplicate: true, revision: session.revision };
    }
    if (isTerminalSessionStatus(session.status)) {
      return { ok: false, reason: 'Session is already finished.' };
    }
    const rev = checkRevisionConflict(session.revision, params.expectedRevision);
    if (!rev.ok) return { ok: false, conflict: true, reason: rev.reason };

    const { nextPlayers, nextHostUid, shouldCancel } = computeNextHostAfterLeave(
      session.playerUids,
      params.uid,
      session.hostUid,
    );
    const nextTeams = { ...session.teamAssignments };
    delete nextTeams[params.uid];
    const hostChanged = nextHostUid !== session.hostUid && !shouldCancel;
    const actionId = buildDeterministicActionId({
      sessionId: params.sessionId,
      actorUid: params.uid,
      roundIndex: session.roundIndex,
      actionSeq: rev.nextRevision,
      actionKey: 'leave',
    });
    const now = serverTimestamp();

    const nextStatus = shouldCancel ? 'cancelled' : session.status;
    const nextTurnOrder = session.turnOrder.filter((id) => id !== params.uid);
    const nextTurnUid =
      nextTurnOrder.length === 0
        ? ''
        : session.currentTurnUid === params.uid
          ? nextTurnOrder[0]
          : session.currentTurnUid;

    const bRef = brainBoardRef(params.roomId, params.sessionId);
    const bSnap = await tx.get(bRef);

    tx.update(sRef, {
      playerUids: nextPlayers,
      hostUid: nextHostUid,
      teamAssignments: nextTeams,
      turnOrder: nextTurnOrder,
      currentTurnUid: nextTurnUid,
      status: nextStatus,
      ...(shouldCancel ? { completedAt: now } : {}),
      revision: rev.nextRevision,
      lastActionId: actionId,
      updatedAt: now,
    });

    if (hostChanged) {
      tx.update(brainPlayerStateRef(params.roomId, params.sessionId, nextHostUid), {
        role: 'host',
        updatedAt: now,
      });
    }

    if (bSnap.exists()) {
      const board = bSnap.data() as WoodenPuzzleBoardDoc;
      if (
        (board.status === 'preview' || board.status === 'active') &&
        board.activeTurnUid === params.uid
      ) {
        const filteredOrder = board.turnOrder.filter((id) => id !== params.uid);
        const nextBoardTurnUid =
          filteredOrder.length === 0 ? '' : filteredOrder[0];
        tx.update(bRef, {
          turnOrder: filteredOrder,
          turnIndex: 0,
          activeTurnUid: nextBoardTurnUid,
          revision: board.revision + 1,
          updatedAt: now,
        });
      }
    }

    tx.set(
      brainEventRef(params.roomId, params.sessionId, actionId),
      buildEventPayload({
        actionId,
        sessionId: params.sessionId,
        roomId: params.roomId,
        actorUid: params.uid,
        type: hostChanged ? 'host_migrated' : 'player_left',
        roundIndex: session.roundIndex,
        revision: rev.nextRevision,
        summary: shouldCancel
          ? 'Last player left — session cancelled'
          : hostChanged
            ? 'Host left — host role migrated to next player'
            : 'Player left session',
        payload: { nextHostUid, shouldCancel },
      }),
    );

    return { ok: true, revision: rev.nextRevision };
  });
}

export async function setBrainPlayerReady(params: {
  roomId: string;
  sessionId: string;
  uid: string;
  ready: boolean;
}): Promise<BrainActionResult> {
  return runTransaction(db, async (tx) => {
    const sRef = brainSessionRef(params.roomId, params.sessionId);
    const pRef = brainPlayerStateRef(params.roomId, params.sessionId, params.uid);
    const [sSnap, pSnap] = await Promise.all([tx.get(sRef), tx.get(pRef)]);
    if (!sSnap.exists() || !pSnap.exists()) {
      return { ok: false, reason: 'Session or player state not found.' };
    }
    const session = sSnap.data() as RoomBrainSessionDoc;
    const player = pSnap.data() as RoomBrainPlayerStateDoc;
    if (!session.playerUids.includes(params.uid)) {
      return { ok: false, reason: 'You are not a member of this session.' };
    }
    if (session.status !== 'lobby' && session.status !== 'ready') {
      return { ok: false, reason: 'Ready status can only change before match start.' };
    }
    if (player.ready === params.ready) {
      return { ok: true, duplicate: true };
    }

    const nextSeq = player.lastActionSeq + 1;
    const actionId = buildDeterministicActionId({
      sessionId: params.sessionId,
      actorUid: params.uid,
      roundIndex: 0,
      actionSeq: nextSeq,
      actionKey: 'ready',
    });

    tx.update(pRef, {
      ready: params.ready,
      lastActionId: actionId,
      lastActionSeq: nextSeq,
      lastHeartbeatAtMs: Date.now(),
      updatedAt: serverTimestamp(),
    });
    return { ok: true };
  });
}

export async function updateBrainTeams(params: {
  roomId: string;
  sessionId: string;
  hostUid: string;
  nextTeams: Record<string, BrainTeamId>;
  expectedRevision?: number;
}): Promise<BrainActionResult> {
  return runTransaction(db, async (tx) => {
    const sRef = brainSessionRef(params.roomId, params.sessionId);
    const snap = await tx.get(sRef);
    if (!snap.exists()) return { ok: false, reason: 'Session not found.' };
    const session = snap.data() as RoomBrainSessionDoc;
    if (session.hostUid !== params.hostUid) {
      return { ok: false, reason: 'Only the host can assign teams.' };
    }
    if (session.status !== 'lobby' && session.status !== 'ready') {
      return { ok: false, reason: 'Teams cannot be changed after match start.' };
    }
    const check = isValidTeamAssignment(session.playerUids, params.nextTeams, session.config.mode);
    if (!check.valid) return { ok: false, reason: check.reason };
    const rev = checkRevisionConflict(session.revision, params.expectedRevision);
    if (!rev.ok) return { ok: false, conflict: true, reason: rev.reason };

    const actionId = buildDeterministicActionId({
      sessionId: params.sessionId,
      actorUid: params.hostUid,
      roundIndex: 0,
      actionSeq: rev.nextRevision,
      actionKey: 'teams',
    });
    tx.update(sRef, {
      teamAssignments: params.nextTeams,
      revision: rev.nextRevision,
      lastActionId: actionId,
      updatedAt: serverTimestamp(),
    });
    tx.set(
      brainEventRef(params.roomId, params.sessionId, actionId),
      buildEventPayload({
        actionId,
        sessionId: params.sessionId,
        roomId: params.roomId,
        actorUid: params.hostUid,
        type: 'teams_updated',
        roundIndex: 0,
        revision: rev.nextRevision,
        summary: 'Host updated 2v2 team assignments',
      }),
    );
    return { ok: true, revision: rev.nextRevision };
  });
}

export async function startBrainGameSession(params: {
  roomId: string;
  sessionId: string;
  hostUid: string;
  expectedRevision?: number;
}): Promise<BrainActionResult> {
  const playerSnap = await getDocs(
    query(brainPlayerStatesCol(params.roomId, params.sessionId), limit(BRAIN_SESSION_LIMITS.MAX_PLAYERS)),
  );
  const playerStates = playerSnap.docs.map((d) => ({
    ...(d.data() as Omit<RoomBrainPlayerStateDoc, 'playerId'>),
    playerId: d.id,
  }));

  return runTransaction(db, async (tx) => {
    const sRef = brainSessionRef(params.roomId, params.sessionId);
    const snap = await tx.get(sRef);
    if (!snap.exists()) return { ok: false, reason: 'Session not found.' };
    const session = snap.data() as RoomBrainSessionDoc;

    const game = getBrainGameById(session.gameId);
    if (!game?.implemented) {
      return {
        ok: false,
        reason: `${game?.title || 'This game'} is a planned module (Stage 0 foundation only).`,
      };
    }

    const startCheck = canStartBrainSession({
      session,
      actorUid: params.hostUid,
      playerStates,
    });
    if (!startCheck.allowed) return { ok: false, reason: startCheck.reason };

    const rev = checkRevisionConflict(session.revision, params.expectedRevision);
    if (!rev.ok) return { ok: false, conflict: true, reason: rev.reason };

    const turnOrder = buildTurnOrder(
      session.playerUids,
      session.config.mode,
      session.teamAssignments,
      session.config.seed,
    );
    const actionId = buildDeterministicActionId({
      sessionId: params.sessionId,
      actorUid: params.hostUid,
      roundIndex: 1,
      actionSeq: rev.nextRevision,
      actionKey: 'start',
    });
    const now = serverTimestamp();

    tx.update(sRef, {
      status: 'active',
      turnOrder,
      turnIndex: 0,
      currentTurnUid: turnOrder[0] || '',
      roundIndex: 1,
      turnEndsAtMs: Date.now() + session.config.turnSeconds * 1000,
      startedAt: now,
      revision: rev.nextRevision,
      lastActionId: actionId,
      updatedAt: now,
    });
    tx.set(
      brainEventRef(params.roomId, params.sessionId, actionId),
      buildEventPayload({
        actionId,
        sessionId: params.sessionId,
        roomId: params.roomId,
        actorUid: params.hostUid,
        type: 'match_started',
        roundIndex: 1,
        revision: rev.nextRevision,
        summary: 'Match started',
        payload: { turnOrder },
      }),
    );

    return { ok: true, revision: rev.nextRevision };
  });
}

export async function advanceBrainTurn(params: {
  roomId: string;
  sessionId: string;
  actorUid: string;
  expectedRevision: number;
  actionId?: string;
}): Promise<BrainActionResult> {
  return runTransaction(db, async (tx) => {
    const sRef = brainSessionRef(params.roomId, params.sessionId);
    const snap = await tx.get(sRef);
    if (!snap.exists()) return { ok: false, reason: 'Session not found.' };
    const session = snap.data() as RoomBrainSessionDoc;

    if (!isValidStatusTransition(session.status, 'active') || session.status !== 'active') {
      return { ok: false, reason: 'Session is not active.' };
    }
    if (session.currentTurnUid !== params.actorUid && session.hostUid !== params.actorUid) {
      return { ok: false, reason: 'Only the current turn player or host can advance the turn.' };
    }

    const actionId =
      params.actionId ||
      buildDeterministicActionId({
        sessionId: params.sessionId,
        actorUid: params.actorUid,
        roundIndex: session.roundIndex,
        actionSeq: session.revision + 1,
        actionKey: 'turn',
      });

    if (session.lastActionId === actionId) {
      return { ok: true, duplicate: true, revision: session.revision };
    }

    const evRef = brainEventRef(params.roomId, params.sessionId, actionId);
    const evSnap = await tx.get(evRef);
    if (evSnap.exists()) {
      return { ok: true, duplicate: true, revision: session.revision };
    }

    const rev = checkRevisionConflict(session.revision, params.expectedRevision);
    if (!rev.ok) return { ok: false, conflict: true, reason: rev.reason };

    const next = computeNextTurn(
      session.turnOrder,
      session.turnIndex,
      session.roundIndex,
      session.config.roundCount,
    );

    tx.update(sRef, {
      turnIndex: next.nextTurnIndex,
      currentTurnUid: next.nextTurnUid,
      roundIndex: next.nextRoundIndex,
      turnEndsAtMs: Date.now() + session.config.turnSeconds * 1000,
      revision: rev.nextRevision,
      lastActionId: actionId,
      updatedAt: serverTimestamp(),
    });
    tx.set(
      evRef,
      buildEventPayload({
        actionId,
        sessionId: params.sessionId,
        roomId: params.roomId,
        actorUid: params.actorUid,
        type: 'turn_advanced',
        roundIndex: next.nextRoundIndex,
        revision: rev.nextRevision,
        summary: `Turn moved to next player (round ${next.nextRoundIndex})`,
        payload: { nextTurnUid: next.nextTurnUid, wrappedRound: next.wrappedRound },
      }),
    );

    return { ok: true, revision: rev.nextRevision };
  });
}

export async function recordBrainPlayerEvent(params: {
  roomId: string;
  sessionId: string;
  actorUid: string;
  actionId: string;
  roundIndex: number;
  summary: string;
  payload?: Record<string, unknown>;
  nextProgressPct?: number;
  scoreDelta?: number;
}): Promise<BrainActionResult> {
  if (!isValidBrainEntityId(params.actionId)) {
    return { ok: false, reason: 'Invalid action ID.' };
  }

  return runTransaction(db, async (tx) => {
    const sRef = brainSessionRef(params.roomId, params.sessionId);
    const pRef = brainPlayerStateRef(params.roomId, params.sessionId, params.actorUid);
    const evRef = brainEventRef(params.roomId, params.sessionId, params.actionId);

    const [sSnap, pSnap, evSnap] = await Promise.all([tx.get(sRef), tx.get(pRef), tx.get(evRef)]);
    if (!sSnap.exists() || !pSnap.exists()) {
      return { ok: false, reason: 'Session or player state not found.' };
    }
    if (evSnap.exists()) {
      return { ok: true, duplicate: true };
    }

    const session = sSnap.data() as RoomBrainSessionDoc;
    const player = pSnap.data() as RoomBrainPlayerStateDoc;
    if (session.status !== 'active') {
      return { ok: false, reason: 'Actions are only accepted while the match is active.' };
    }
    if (!session.playerUids.includes(params.actorUid)) {
      return { ok: false, reason: 'You are not a player in this session.' };
    }

    const clampedDelta = Math.max(
      0,
      Math.min(BRAIN_SESSION_LIMITS.MAX_SCORE_DELTA_PER_ACTION, Math.round(params.scoreDelta ?? 0)),
    );
    const nextScore = Math.max(0, Math.min(BRAIN_SESSION_LIMITS.MAX_SCORE, player.score + clampedDelta));
    const nextProgress = Math.max(
      player.progressPct,
      Math.min(100, Math.round(params.nextProgressPct ?? player.progressPct)),
    );
    const nextSeq = player.lastActionSeq + 1;

    tx.update(pRef, {
      score: nextScore,
      progressPct: nextProgress,
      movesCount: player.movesCount + 1,
      lastActionId: params.actionId,
      lastActionSeq: nextSeq,
      lastHeartbeatAtMs: Date.now(),
      updatedAt: serverTimestamp(),
    });
    tx.set(
      evRef,
      buildEventPayload({
        actionId: params.actionId,
        sessionId: params.sessionId,
        roomId: params.roomId,
        actorUid: params.actorUid,
        type: 'player_action',
        roundIndex: params.roundIndex,
        revision: session.revision,
        summary: params.summary,
        payload: params.payload,
      }),
    );

    return { ok: true, revision: session.revision };
  });
}

export async function completeBrainGameSession(params: {
  roomId: string;
  sessionId: string;
  hostUid: string;
  expectedRevision?: number;
}): Promise<BrainActionResult> {
  const playerSnap = await getDocs(
    query(brainPlayerStatesCol(params.roomId, params.sessionId), limit(BRAIN_SESSION_LIMITS.MAX_PLAYERS)),
  );
  const playerStates = playerSnap.docs.map((d) => ({
    ...(d.data() as Omit<RoomBrainPlayerStateDoc, 'playerId'>),
    playerId: d.id,
  }));

  return runTransaction(db, async (tx) => {
    const sRef = brainSessionRef(params.roomId, params.sessionId);
    const snap = await tx.get(sRef);
    if (!snap.exists()) return { ok: false, reason: 'Session not found.' };
    const session = snap.data() as RoomBrainSessionDoc;

    if (session.hostUid !== params.hostUid) {
      return { ok: false, reason: 'Only the host can finalize match results.' };
    }
    if (session.status === 'completed') {
      return { ok: true, duplicate: true, revision: session.revision };
    }
    if (!isValidStatusTransition(session.status, 'completed')) {
      return { ok: false, reason: 'Match cannot be completed from its current status.' };
    }
    const rev = checkRevisionConflict(session.revision, params.expectedRevision);
    if (!rev.ok) return { ok: false, conflict: true, reason: rev.reason };

    const finalResultRef = buildFinalResultRef({
      mode: session.config.mode,
      playerStates,
    });
    const actionId = buildDeterministicActionId({
      sessionId: params.sessionId,
      actorUid: params.hostUid,
      roundIndex: session.roundIndex,
      actionSeq: rev.nextRevision,
      actionKey: 'complete',
    });
    const now = serverTimestamp();

    tx.update(sRef, {
      status: 'completed',
      finalResultRef,
      completedAt: now,
      revision: rev.nextRevision,
      lastActionId: actionId,
      updatedAt: now,
    });
    tx.set(
      brainEventRef(params.roomId, params.sessionId, actionId),
      buildEventPayload({
        actionId,
        sessionId: params.sessionId,
        roomId: params.roomId,
        actorUid: params.hostUid,
        type: 'match_completed',
        roundIndex: session.roundIndex,
        revision: rev.nextRevision,
        summary: 'Match completed and results locked',
        payload: { summaryCode: finalResultRef.summaryCode, isDraw: finalResultRef.isDraw },
      }),
    );

    return { ok: true, revision: rev.nextRevision };
  });
}

// ---------------------------------------------------------------------------
// Reconnection Heartbeat (Strictly throttled — never called per frame)
// ---------------------------------------------------------------------------

export async function sendBrainPlayerHeartbeat(params: {
  roomId: string;
  sessionId: string;
  playerId: string;
}): Promise<void> {
  try {
    await updateDoc(brainPlayerStateRef(params.roomId, params.sessionId, params.playerId), {
      connected: true,
      connectionState: 'connected',
      lastHeartbeatAtMs: Date.now(),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-fatal; retried on next heartbeat interval or reconnect
  }
}

// ---------------------------------------------------------------------------
// Stage 1: Wooden Puzzle Shared Board Synchronization
// ---------------------------------------------------------------------------

export function subscribeWoodenPuzzleBoard(
  roomId: string,
  sessionId: string,
  onData: (board: WoodenPuzzleBoardDoc | null) => void,
): Unsubscribe {
  const path = `${COLLECTIONS.ROOMS}/${roomId}/${COLLECTIONS.BRAIN_GAMES}/${sessionId}/${COLLECTIONS.BOARDS}/main`;
  return onSnapshot(
    brainBoardRef(roomId, sessionId),
    (snap) => {
      onData(snap.exists() ? (snap.data() as WoodenPuzzleBoardDoc) : null);
    },
    (error) => handleFirestoreError(error, OperationType.GET, path),
  );
}

/**
 * Starts a Wooden Puzzle match atomically:
 * - Verifies host authority, mode capacity, balanced 2v2 teams, and ready flags.
 * - Transitions session to `active` AND creates `/boards/main` seeded deterministically.
 */
export async function startWoodenPuzzleSession(params: {
  roomId: string;
  sessionId: string;
  hostUid: string;
  options: Omit<WoodenPuzzleSetupOptions, 'mode'>;
  expectedRevision?: number;
}): Promise<BrainActionResult> {
  const playerSnap = await getDocs(
    query(brainPlayerStatesCol(params.roomId, params.sessionId), limit(BRAIN_SESSION_LIMITS.MAX_PLAYERS)),
  );
  const playerStates = playerSnap.docs.map((d) => ({
    ...(d.data() as Omit<RoomBrainPlayerStateDoc, 'playerId'>),
    playerId: d.id,
  }));

  return runTransaction(db, async (tx) => {
    const sRef = brainSessionRef(params.roomId, params.sessionId);
    const bRef = brainBoardRef(params.roomId, params.sessionId);
    const [sSnap, bSnap] = await Promise.all([tx.get(sRef), tx.get(bRef)]);
    if (!sSnap.exists()) return { ok: false, reason: 'Session not found.' };
    if (bSnap.exists()) return { ok: true, duplicate: true, revision: (sSnap.data() as RoomBrainSessionDoc).revision };

    const session = sSnap.data() as RoomBrainSessionDoc;
    if (session.gameId !== 'wooden_puzzle') {
      return { ok: false, reason: 'This session is not a Wooden Puzzle match.' };
    }
    const startCheck = canStartBrainSession({
      session,
      actorUid: params.hostUid,
      playerStates,
    });
    if (!startCheck.allowed) return { ok: false, reason: startCheck.reason };

    const rev = checkRevisionConflict(session.revision, params.expectedRevision);
    if (!rev.ok) return { ok: false, conflict: true, reason: rev.reason };

    const startedAtMs = Date.now();
    const initialBoard = createInitialWoodenPuzzleBoard({
      sessionId: params.sessionId,
      roomId: params.roomId,
      puzzleSize: params.options.puzzleSize,
      categoryId: params.options.categoryId,
      itemId: params.options.itemId,
      playStyle: params.options.playStyle,
      mode: session.config.mode,
      playerUids: session.playerUids,
      teamAssignments: session.teamAssignments,
      seed: session.config.seed,
      timeLimitSec: params.options.timeLimitSec,
      startedAtMs,
    });

    const actionId = buildDeterministicActionId({
      sessionId: params.sessionId,
      actorUid: params.hostUid,
      roundIndex: 1,
      actionSeq: rev.nextRevision,
      actionKey: 'wp_start',
    });
    const now = serverTimestamp();

    tx.update(sRef, {
      status: 'active',
      turnOrder: initialBoard.turnOrder,
      turnIndex: 0,
      currentTurnUid: initialBoard.activeTurnUid,
      roundIndex: 1,
      turnEndsAtMs: initialBoard.matchEndsAtMs,
      startedAt: now,
      revision: rev.nextRevision,
      lastActionId: actionId,
      updatedAt: now,
    });
    tx.set(bRef, {
      ...initialBoard,
      updatedAt: now,
    });
    tx.set(
      brainEventRef(params.roomId, params.sessionId, actionId),
      buildEventPayload({
        actionId,
        sessionId: params.sessionId,
        roomId: params.roomId,
        actorUid: params.hostUid,
        type: 'match_started',
        roundIndex: 1,
        revision: rev.nextRevision,
        summary: `Started Wooden Puzzle (${initialBoard.puzzleSize} pieces, ${initialBoard.categoryId})`,
        payload: {
          puzzleSize: initialBoard.puzzleSize,
          categoryId: initialBoard.categoryId,
          itemId: initialBoard.itemId,
          playStyle: initialBoard.playStyle,
        },
      }),
    );

    return { ok: true, revision: rev.nextRevision };
  });
}

/**
 * Executes a single validated Wooden Puzzle swap/placement inside Firestore `runTransaction`.
 * - Rejects invalid indices, locked tiles, out-of-turn moves, and stale revisions.
 * - Uses deterministic `eventId === actionId` to guarantee zero duplicate scoring.
 * - Provisional score is updated on `playerStates/{actorUid}` (never grants wallet points).
 */
export async function submitWoodenPuzzleMove(params: {
  roomId: string;
  sessionId: string;
  actorUid: string;
  fromSlot: number;
  toSlot: number;
  expectedBoardRevision: number;
  actionId: string;
}): Promise<WoodenPuzzleMoveResult> {
  if (!isValidBrainEntityId(params.actionId)) {
    return { ok: false, invalid: true, reason: 'Invalid action identifier.' };
  }

  return runTransaction(db, async (tx) => {
    const sRef = brainSessionRef(params.roomId, params.sessionId);
    const bRef = brainBoardRef(params.roomId, params.sessionId);
    const pRef = brainPlayerStateRef(params.roomId, params.sessionId, params.actorUid);
    const evRef = brainEventRef(params.roomId, params.sessionId, params.actionId);

    const [sSnap, bSnap, pSnap, evSnap] = await Promise.all([
      tx.get(sRef),
      tx.get(bRef),
      tx.get(pRef),
      tx.get(evRef),
    ]);

    if (!sSnap.exists() || !bSnap.exists() || !pSnap.exists()) {
      return { ok: false, invalid: true, reason: 'Match state is not ready.' };
    }
    if (evSnap.exists()) {
      return { ok: true, duplicate: true, pointsDelta: 0 };
    }

    const session = sSnap.data() as RoomBrainSessionDoc;
    const board = bSnap.data() as WoodenPuzzleBoardDoc;
    const player = pSnap.data() as RoomBrainPlayerStateDoc;

    if (session.status !== 'active') {
      return { ok: false, invalid: true, reason: 'Match is not currently active.' };
    }

    const result = applyWoodenPuzzleSwap({
      board,
      actorUid: params.actorUid,
      fromSlot: params.fromSlot,
      toSlot: params.toSlot,
      actionId: params.actionId,
      expectedRevision: params.expectedBoardRevision,
      mode: session.config.mode,
      playerUids: session.playerUids,
      teamAssignments: session.teamAssignments,
      nowMs: Date.now(),
    });

    if (!result.ok || result.duplicate || !result.nextBoard) {
      return result;
    }

    const nextBoard = result.nextBoard;
    const pointsDelta = Math.max(0, Math.min(2000, result.pointsDelta ?? 0));
    const myLockedCount = Object.values(nextBoard.lockedBySlot).filter(
      (owner) => owner === params.actorUid,
    ).length;
    const nextProgressPct = Math.max(
      player.progressPct,
      Math.min(100, Math.round((myLockedCount / nextBoard.puzzleSize) * 100)),
    );
    const now = serverTimestamp();

    tx.update(bRef, {
      status: nextBoard.status,
      slots: nextBoard.slots,
      lockedBySlot: nextBoard.lockedBySlot,
      placedCount: nextBoard.placedCount,
      movesCount: nextBoard.movesCount,
      lastMoveFromSlot: nextBoard.lastMoveFromSlot,
      lastMoveToSlot: nextBoard.lastMoveToSlot,
      lastMoveByUid: nextBoard.lastMoveByUid,
      lastActionId: nextBoard.lastActionId,
      turnOrder: nextBoard.turnOrder,
      turnIndex: nextBoard.turnIndex,
      activeTurnUid: nextBoard.activeTurnUid,
      completedAtMs: nextBoard.completedAtMs,
      winnerUid: nextBoard.winnerUid,
      winnerTeam: nextBoard.winnerTeam,
      isDraw: nextBoard.isDraw,
      revision: nextBoard.revision,
      updatedAt: now,
    });

    tx.update(pRef, {
      score: Math.min(BRAIN_SESSION_LIMITS.MAX_SCORE, player.score + pointsDelta),
      streak: pointsDelta > 0 ? Math.min(500, player.streak + (result.lockedSlotIndices?.length ?? 1)) : 0,
      progressPct: nextProgressPct,
      movesCount: player.movesCount + 1,
      lastActionId: params.actionId,
      lastActionSeq: player.lastActionSeq + 1,
      lastHeartbeatAtMs: Date.now(),
      updatedAt: now,
    });

    tx.set(
      evRef,
      buildEventPayload({
        actionId: params.actionId,
        sessionId: params.sessionId,
        roomId: params.roomId,
        actorUid: params.actorUid,
        type: 'player_action',
        roundIndex: 1,
        revision: nextBoard.revision,
        summary:
          pointsDelta > 0
            ? `Locked ${result.lockedSlotIndices?.length ?? 1} wooden piece(s)`
            : 'Swapped two puzzle tiles',
        payload: {
          fromSlot: params.fromSlot,
          toSlot: params.toSlot,
          locked: result.lockedSlotIndices || [],
          solved: Boolean(result.solved),
        },
      }),
    );

    return result;
  });
}

/**
 * Safely marks a Wooden Puzzle board as `expired` once its timer reaches 0.
 * Can be triggered by any session player; idempotent and transactionally guarded.
 */
export async function expireWoodenPuzzleBoard(params: {
  roomId: string;
  sessionId: string;
}): Promise<BrainActionResult> {
  return runTransaction(db, async (tx) => {
    const sRef = brainSessionRef(params.roomId, params.sessionId);
    const bRef = brainBoardRef(params.roomId, params.sessionId);
    const [sSnap, bSnap] = await Promise.all([tx.get(sRef), tx.get(bRef)]);
    if (!sSnap.exists() || !bSnap.exists()) return { ok: false, reason: 'Session or board not found.' };

    const session = sSnap.data() as RoomBrainSessionDoc;
    const board = bSnap.data() as WoodenPuzzleBoardDoc;
    const outcome = expireWoodenPuzzleBoardState({
      board,
      mode: session.config.mode,
      playerUids: session.playerUids,
      teamAssignments: session.teamAssignments,
      nowMs: Date.now(),
    });
    if (!outcome.ok || !outcome.nextBoard) {
      return { ok: false, reason: outcome.reason };
    }

    tx.update(bRef, {
      status: 'expired',
      completedAtMs: outcome.nextBoard.completedAtMs,
      winnerUid: outcome.nextBoard.winnerUid,
      winnerTeam: outcome.nextBoard.winnerTeam,
      isDraw: outcome.nextBoard.isDraw,
      revision: outcome.nextBoard.revision,
      updatedAt: serverTimestamp(),
    });

    return { ok: true, revision: outcome.nextBoard.revision };
  });
}
