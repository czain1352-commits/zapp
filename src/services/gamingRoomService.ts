import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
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
  AppUser,
  GamingCategoryId,
  GamingConnectionStatus,
  GamingInvite,
  GamingRoom,
  GamingRoomMode,
  GamingRoomPlayer,
  GamingRoomState,
} from '../models/types';
import { trackAnalyticsEvent } from './analyticsService';

export const GAMING_ROOM_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours
export const GAMING_INVITE_TTL_MS = 15 * 60 * 1000; // 15 minutes
export const GAMING_PLAYER_STALE_MS = 75_000; // 75s without heartbeat -> offline
export const GAMING_PLAYER_RECONNECT_MS = 35_000; // 35s..75s -> reconnecting
const ACTIVE_ROOM_STORAGE_KEY = 'zapp_gaming_active_room_v1';

const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateRoomCode(): string {
  let suffix = '';
  for (let i = 0; i < 4; i += 1) {
    suffix += ROOM_CODE_ALPHABET[Math.floor(Math.random() * ROOM_CODE_ALPHABET.length)];
  }
  return `ZAP-${suffix}`;
}

export function isGamingInviteExpired(
  invite: Pick<GamingInvite, 'status' | 'expiresAtMs'>,
  nowMs = Date.now(),
): boolean {
  if (invite.status !== 'pending') return false;
  return !Number.isFinite(invite.expiresAtMs) || nowMs >= invite.expiresAtMs;
}

export function isGamingRoomExpired(
  room: Pick<GamingRoom, 'status' | 'expiresAtMs'>,
  nowMs = Date.now(),
): boolean {
  if (room.status === 'closed') return true;
  return !Number.isFinite(room.expiresAtMs) || nowMs >= room.expiresAtMs;
}

export function resolveGamingPlayerConnection(
  player: Pick<GamingRoomPlayer, 'connectionStatus' | 'lastHeartbeatAt'>,
  nowMs = Date.now(),
): GamingConnectionStatus {
  if (player.connectionStatus === 'offline') return 'offline';
  if (!player.lastHeartbeatAt) {
    return player.connectionStatus;
  }
  const lastMs =
    typeof player.lastHeartbeatAt.toMillis === 'function'
      ? player.lastHeartbeatAt.toMillis()
      : Number((player.lastHeartbeatAt as unknown as { seconds?: number })?.seconds || 0) * 1000;
  if (!Number.isFinite(lastMs) || lastMs <= 0) return player.connectionStatus;

  const age = nowMs - lastMs;
  if (age >= GAMING_PLAYER_STALE_MS) return 'offline';
  if (age >= GAMING_PLAYER_RECONNECT_MS || player.connectionStatus === 'reconnecting') {
    return 'reconnecting';
  }
  return 'connected';
}

export function canUserJoinGamingRoom(
  room: GamingRoom | null | undefined,
  uid: string,
  blockedUids: Set<string>,
  nowMs = Date.now(),
): { allowed: boolean; reason?: string } {
  if (!room) return { allowed: false, reason: 'Room no longer exists.' };
  if (isGamingRoomExpired(room, nowMs)) {
    return { allowed: false, reason: 'This multiplayer room has closed or expired.' };
  }
  if (room.members.includes(uid)) {
    return { allowed: true };
  }
  if (room.status !== 'lobby') {
    return { allowed: false, reason: 'This room is already in progress.' };
  }
  if (blockedUids.has(room.hostUid)) {
    return { allowed: false, reason: 'Cannot join a room hosted by a blocked user.' };
  }
  if (room.members.length >= room.maxPlayers) {
    return { allowed: false, reason: 'This room is full.' };
  }
  if (room.mode === 'private' && !room.invitedUids.includes(uid)) {
    return { allowed: false, reason: 'This is a private room. Only invited friends can join.' };
  }
  return { allowed: true };
}

export function computeNextHostAfterLeave(
  members: string[],
  leavingUid: string,
  currentHostUid: string,
): { nextMembers: string[]; nextHostUid: string; nextStatus: 'closed' | 'keep' } {
  const nextMembers = members.filter((m) => m !== leavingUid);
  if (nextMembers.length === 0) {
    return {
      nextMembers: [],
      nextHostUid: currentHostUid,
      nextStatus: 'closed',
    };
  }
  const nextHostUid = leavingUid === currentHostUid ? nextMembers[0] : currentHostUid;
  return {
    nextMembers,
    nextHostUid,
    nextStatus: 'keep',
  };
}

export function saveActiveGamingRoomId(roomId: string | null): void {
  try {
    if (typeof sessionStorage === 'undefined') return;
    if (roomId) {
      sessionStorage.setItem(ACTIVE_ROOM_STORAGE_KEY, roomId);
    } else {
      sessionStorage.removeItem(ACTIVE_ROOM_STORAGE_KEY);
    }
  } catch {
    // Ignore restricted storage contexts
  }
}

export function loadActiveGamingRoomId(): string | null {
  try {
    if (typeof sessionStorage === 'undefined') return null;
    return sessionStorage.getItem(ACTIVE_ROOM_STORAGE_KEY);
  } catch {
    return null;
  }
}

export async function createGamingRoom(params: {
  host: AppUser;
  name: string;
  categoryId: GamingCategoryId;
  gameId: string;
  mode: GamingRoomMode;
  maxPlayers?: number;
}): Promise<GamingRoom> {
  const roomRef = doc(collection(db, COLLECTIONS.GAMING_ROOMS));
  const cleanName = params.name.trim().slice(0, 60) || 'Gaming Lobby';
  const cleanGameId = (params.gameId || 'lobby').trim().slice(0, 64);
  const maxPlayers = Math.max(2, Math.min(8, Math.round(params.maxPlayers ?? 4)));
  const code = generateRoomCode();
  const expiresAtMs = Date.now() + GAMING_ROOM_TTL_MS;
  const now = serverTimestamp();

  const roomDocData = {
    code,
    name: cleanName,
    categoryId: params.categoryId,
    gameId: cleanGameId,
    mode: params.mode,
    status: 'lobby' as const,
    hostUid: params.host.uid,
    members: [params.host.uid],
    invitedUids: [] as string[],
    maxPlayers,
    expiresAtMs,
    createdAt: now,
    updatedAt: now,
  };

  try {
    await setDoc(roomRef, roomDocData);

    const batch = writeBatch(db);
    batch.set(doc(db, COLLECTIONS.GAMING_ROOMS, roomRef.id, COLLECTIONS.PLAYERS, params.host.uid), {
      uid: params.host.uid,
      displayName: params.host.displayName.slice(0, 60),
      photoUrl: (params.host.photoUrl || '').slice(0, 150000),
      ready: false,
      connectionStatus: 'connected',
      voiceActive: false,
      voiceMuted: false,
      voiceSpeaking: false,
      joinedAt: now,
      lastHeartbeatAt: now,
    });
    batch.set(doc(db, COLLECTIONS.GAMING_ROOMS, roomRef.id, COLLECTIONS.STATE, 'current'), {
      roomId: roomRef.id,
      gameId: cleanGameId,
      phase: 'waiting',
      revision: 1,
      payloadJson: '{}',
      updatedByUid: params.host.uid,
      updatedAt: now,
    });
    await batch.commit();

    saveActiveGamingRoomId(roomRef.id);
    void trackAnalyticsEvent('game_session', cleanGameId);
    return {
      id: roomRef.id,
      code,
      name: cleanName,
      categoryId: params.categoryId,
      gameId: cleanGameId,
      mode: params.mode,
      status: 'lobby',
      hostUid: params.host.uid,
      members: [params.host.uid],
      invitedUids: [],
      maxPlayers,
      expiresAtMs,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `${COLLECTIONS.GAMING_ROOMS}/${roomRef.id}`);
  }
}

export async function joinGamingRoom(params: {
  roomId: string;
  user: AppUser;
  blockedUids: Set<string>;
}): Promise<GamingRoom> {
  const roomRef = doc(db, COLLECTIONS.GAMING_ROOMS, params.roomId);
  const path = `${COLLECTIONS.GAMING_ROOMS}/${params.roomId}`;

  try {
    const snap = await getDoc(roomRef);
    if (!snap.exists()) {
      throw new Error('Room no longer exists.');
    }
    const room: GamingRoom = {
      id: snap.id,
      ...(snap.data() as Omit<GamingRoom, 'id'>),
    };

    const check = canUserJoinGamingRoom(room, params.user.uid, params.blockedUids);
    if (!check.allowed) {
      throw new Error(check.reason || 'You are not authorized to join this room.');
    }

    const now = serverTimestamp();
    if (!room.members.includes(params.user.uid)) {
      const nextMembers = [...room.members, params.user.uid];
      const nextInvited = room.invitedUids.filter((id) => id !== params.user.uid);
      await updateDoc(roomRef, {
        members: nextMembers,
        invitedUids: nextInvited,
        expiresAtMs: Date.now() + GAMING_ROOM_TTL_MS,
        updatedAt: now,
      });
      room.members = nextMembers;
      room.invitedUids = nextInvited;
    }

    const playerRef = doc(db, COLLECTIONS.GAMING_ROOMS, params.roomId, COLLECTIONS.PLAYERS, params.user.uid);
    const existingPlayer = await getDoc(playerRef);
    if (existingPlayer.exists()) {
      await updateDoc(playerRef, {
        displayName: params.user.displayName.slice(0, 60),
        photoUrl: (params.user.photoUrl || '').slice(0, 150000),
        connectionStatus: 'connected',
        lastHeartbeatAt: now,
      });
    } else {
      await setDoc(playerRef, {
        uid: params.user.uid,
        displayName: params.user.displayName.slice(0, 60),
        photoUrl: (params.user.photoUrl || '').slice(0, 150000),
        ready: false,
        connectionStatus: 'connected',
        voiceActive: false,
        voiceMuted: false,
        voiceSpeaking: false,
        joinedAt: now,
        lastHeartbeatAt: now,
      });
    }

    saveActiveGamingRoomId(params.roomId);
    void trackAnalyticsEvent('game_session', room.gameId || 'join');
    return room;
  } catch (error) {
    if (error instanceof Error && !error.message.includes('Firestore')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function findOrCreateQuickMatchRoom(params: {
  user: AppUser;
  categoryId: GamingCategoryId;
  gameId: string;
  maxPlayers?: number;
  blockedUids: Set<string>;
}): Promise<{ room: GamingRoom; matchedExisting: boolean }> {
  const q = query(
    collection(db, COLLECTIONS.GAMING_ROOMS),
    where('mode', '==', 'quick_match'),
    where('status', '==', 'lobby'),
    limit(20),
  );

  try {
    const snap = await getDocs(q);
    const nowMs = Date.now();
    const candidates = snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<GamingRoom, 'id'>) }))
      .filter((room) => {
        if (room.categoryId !== params.categoryId) return false;
        if (params.gameId && params.gameId !== 'lobby' && room.gameId !== params.gameId) return false;
        if (isGamingRoomExpired(room, nowMs)) return false;
        if (room.members.includes(params.user.uid)) return true;
        return canUserJoinGamingRoom(room, params.user.uid, params.blockedUids, nowMs).allowed;
      })
      .sort((a, b) => b.members.length - a.members.length);

    if (candidates.length > 0) {
      const joined = await joinGamingRoom({
        roomId: candidates[0].id,
        user: params.user,
        blockedUids: params.blockedUids,
      });
      return { room: joined, matchedExisting: true };
    }

    const created = await createGamingRoom({
      host: params.user,
      name: `${params.user.displayName.split(' ')[0]}'s Quick Match`,
      categoryId: params.categoryId,
      gameId: params.gameId || 'lobby',
      mode: 'quick_match',
      maxPlayers: params.maxPlayers ?? 4,
    });
    return { room: created, matchedExisting: false };
  } catch (error) {
    if (error instanceof Error && !error.message.includes('Firestore')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.LIST, COLLECTIONS.GAMING_ROOMS);
  }
}

export async function leaveGamingRoom(roomId: string, myUid: string): Promise<void> {
  const roomRef = doc(db, COLLECTIONS.GAMING_ROOMS, roomId);
  try {
    // Clean up player doc & own outgoing voice signals first while still a member
    await deleteDoc(doc(db, COLLECTIONS.GAMING_ROOMS, roomId, COLLECTIONS.PLAYERS, myUid)).catch(() => {});
    const oldSignals = await getDocs(
      query(
        collection(db, COLLECTIONS.GAMING_ROOMS, roomId, COLLECTIONS.VOICE_SIGNALS),
        where('fromUid', '==', myUid),
        limit(40),
      ),
    ).catch(() => null);
    if (oldSignals) {
      await Promise.all(oldSignals.docs.map((d) => deleteDoc(d.ref).catch(() => {})));
    }

    const snap = await getDoc(roomRef);
    if (snap.exists()) {
      const room = snap.data() as Omit<GamingRoom, 'id'>;
      if (room.members.includes(myUid) && room.status !== 'closed') {
        const { nextMembers, nextHostUid, nextStatus } = computeNextHostAfterLeave(
          room.members,
          myUid,
          room.hostUid,
        );
        await updateDoc(roomRef, {
          members: nextMembers,
          hostUid: nextHostUid,
          status: nextStatus === 'closed' ? 'closed' : room.status,
          updatedAt: serverTimestamp(),
        });
      }
    }
  } finally {
    if (loadActiveGamingRoomId() === roomId) {
      saveActiveGamingRoomId(null);
    }
  }
}

export async function sendGamingInvite(params: {
  room: GamingRoom;
  fromUid: string;
  toUid: string;
}): Promise<GamingInvite> {
  if (params.room.members.includes(params.toUid)) {
    throw new Error('This friend is already in the room.');
  }
  if (params.room.members.length >= params.room.maxPlayers) {
    throw new Error('Room is full.');
  }

  const roomRef = doc(db, COLLECTIONS.GAMING_ROOMS, params.room.id);
  const inviteRef = doc(collection(db, COLLECTIONS.GAMING_INVITES));
  const now = serverTimestamp();
  const expiresAtMs = Date.now() + GAMING_INVITE_TTL_MS;

  try {
    if (!params.room.invitedUids.includes(params.toUid)) {
      const nextInvited = Array.from(new Set([...params.room.invitedUids, params.toUid])).slice(0, 16);
      await updateDoc(roomRef, {
        invitedUids: nextInvited,
        expiresAtMs: Date.now() + GAMING_ROOM_TTL_MS,
        updatedAt: now,
      });
    }

    await setDoc(inviteRef, {
      roomId: params.room.id,
      roomName: params.room.name.slice(0, 60),
      roomCode: params.room.code,
      categoryId: params.room.categoryId,
      gameId: params.room.gameId,
      fromUid: params.fromUid,
      toUid: params.toUid,
      status: 'pending',
      expiresAtMs,
      createdAt: now,
      updatedAt: now,
    });

    return {
      id: inviteRef.id,
      roomId: params.room.id,
      roomName: params.room.name,
      roomCode: params.room.code,
      categoryId: params.room.categoryId,
      gameId: params.room.gameId,
      fromUid: params.fromUid,
      toUid: params.toUid,
      status: 'pending',
      expiresAtMs,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `${COLLECTIONS.GAMING_INVITES}/${inviteRef.id}`);
  }
}

export async function acceptGamingInvite(params: {
  invite: GamingInvite;
  user: AppUser;
  blockedUids: Set<string>;
}): Promise<GamingRoom> {
  const inviteRef = doc(db, COLLECTIONS.GAMING_INVITES, params.invite.id);
  if (isGamingInviteExpired(params.invite)) {
    await updateDoc(inviteRef, {
      status: 'expired',
      updatedAt: serverTimestamp(),
    }).catch(() => {});
    throw new Error('This invitation has expired.');
  }

  const joinedRoom = await joinGamingRoom({
    roomId: params.invite.roomId,
    user: params.user,
    blockedUids: params.blockedUids,
  });

  await updateDoc(inviteRef, {
    status: 'accepted',
    updatedAt: serverTimestamp(),
  }).catch(() => {});

  return joinedRoom;
}

export async function declineGamingInvite(inviteId: string): Promise<void> {
  const path = `${COLLECTIONS.GAMING_INVITES}/${inviteId}`;
  try {
    await updateDoc(doc(db, COLLECTIONS.GAMING_INVITES, inviteId), {
      status: 'declined',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function cancelGamingInvite(inviteId: string): Promise<void> {
  const path = `${COLLECTIONS.GAMING_INVITES}/${inviteId}`;
  try {
    await updateDoc(doc(db, COLLECTIONS.GAMING_INVITES, inviteId), {
      status: 'cancelled',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateMyGamingPlayerPresence(
  roomId: string,
  uid: string,
  patch: Partial<
    Pick<
      GamingRoomPlayer,
      'ready' | 'connectionStatus' | 'voiceActive' | 'voiceMuted' | 'voiceSpeaking'
    >
  >,
): Promise<void> {
  try {
    await updateDoc(doc(db, COLLECTIONS.GAMING_ROOMS, roomId, COLLECTIONS.PLAYERS, uid), {
      ...patch,
      lastHeartbeatAt: serverTimestamp(),
    });
  } catch {
    // Non-fatal during disconnect/leave races
  }
}

export async function syncGamingRoomState(params: {
  roomId: string;
  gameId: string;
  myUid: string;
  existingState: GamingRoomState | null;
  phase: GamingRoomState['phase'];
  payload: Record<string, unknown>;
}): Promise<void> {
  const ref = doc(db, COLLECTIONS.GAMING_ROOMS, params.roomId, COLLECTIONS.STATE, 'current');
  const payloadJson = JSON.stringify(params.payload || {}).slice(0, 12000);
  const nextRevision = (params.existingState?.revision || 0) + 1;

  try {
    if (!params.existingState) {
      await setDoc(ref, {
        roomId: params.roomId,
        gameId: params.gameId,
        phase: params.phase,
        revision: 1,
        payloadJson,
        updatedByUid: params.myUid,
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        gameId: params.gameId,
        phase: params.phase,
        revision: nextRevision,
        payloadJson,
        updatedByUid: params.myUid,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `${COLLECTIONS.GAMING_ROOMS}/${params.roomId}/${COLLECTIONS.STATE}/current`,
    );
  }
}

export function subscribeMyGamingRooms(
  uid: string,
  onData: (rooms: GamingRoom[]) => void,
): Unsubscribe {
  const q = query(
    collection(db, COLLECTIONS.GAMING_ROOMS),
    where('members', 'array-contains', uid),
    limit(15),
  );
  return onSnapshot(
    q,
    (snap) => {
      const nowMs = Date.now();
      const list = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<GamingRoom, 'id'>) }))
        .filter((r) => !isGamingRoomExpired(r, nowMs));
      list.sort((a, b) => (b.updatedAt?.toMillis?.() || 0) - (a.updatedAt?.toMillis?.() || 0));
      onData(list);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, COLLECTIONS.GAMING_ROOMS),
  );
}

export function subscribeGamingRoom(
  roomId: string,
  onData: (room: GamingRoom | null) => void,
): Unsubscribe {
  return onSnapshot(
    doc(db, COLLECTIONS.GAMING_ROOMS, roomId),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      onData({ id: snap.id, ...(snap.data() as Omit<GamingRoom, 'id'>) });
    },
    () => onData(null),
  );
}

export function subscribeGamingRoomPlayers(
  roomId: string,
  onData: (players: GamingRoomPlayer[]) => void,
): Unsubscribe {
  const q = query(
    collection(db, COLLECTIONS.GAMING_ROOMS, roomId, COLLECTIONS.PLAYERS),
    limit(12),
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => d.data() as GamingRoomPlayer);
      list.sort((a, b) => (a.joinedAt?.toMillis?.() || 0) - (b.joinedAt?.toMillis?.() || 0));
      onData(list);
    },
    () => onData([]),
  );
}

export function subscribeGamingRoomState(
  roomId: string,
  onData: (state: GamingRoomState | null) => void,
): Unsubscribe {
  return onSnapshot(
    doc(db, COLLECTIONS.GAMING_ROOMS, roomId, COLLECTIONS.STATE, 'current'),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      onData({ id: snap.id, ...(snap.data() as Omit<GamingRoomState, 'id'>) });
    },
    () => onData(null),
  );
}

const expiringGamingInviteIds = new Set<string>();

export function subscribeIncomingGamingInvites(
  uid: string,
  onData: (invites: GamingInvite[]) => void,
): Unsubscribe {
  const q = query(
    collection(db, COLLECTIONS.GAMING_INVITES),
    where('toUid', '==', uid),
    where('status', '==', 'pending'),
    limit(20),
  );
  return onSnapshot(
    q,
    (snap) => {
      const nowMs = Date.now();
      const active: GamingInvite[] = [];
      snap.docs.forEach((d) => {
        const inv: GamingInvite = { id: d.id, ...(d.data() as Omit<GamingInvite, 'id'>) };
        if (isGamingInviteExpired(inv, nowMs)) {
          if (!expiringGamingInviteIds.has(d.id)) {
            expiringGamingInviteIds.add(d.id);
            void updateDoc(d.ref, { status: 'expired', updatedAt: serverTimestamp() })
              .catch(() => {
                expiringGamingInviteIds.delete(d.id);
              });
          }
        } else {
          active.push(inv);
        }
      });
      active.sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
      onData(active);
    },
    () => onData([]),
  );
}

export function subscribeOutgoingGamingInvites(
  uid: string,
  onData: (invites: GamingInvite[]) => void,
): Unsubscribe {
  const q = query(
    collection(db, COLLECTIONS.GAMING_INVITES),
    where('fromUid', '==', uid),
    where('status', '==', 'pending'),
    limit(20),
  );
  return onSnapshot(
    q,
    (snap) => {
      const nowMs = Date.now();
      const active = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<GamingInvite, 'id'>) }))
        .filter((inv) => !isGamingInviteExpired(inv, nowMs));
      onData(active);
    },
    () => onData([]),
  );
}

/**
 * Cleans up expired invitations and expired rooms belonging to the signed-in user
 * safely without running background polling loops.
 */
export async function cleanupExpiredGamingData(myUid: string): Promise<void> {
  const nowMs = Date.now();
  try {
    const [outInvSnap, myRoomsSnap] = await Promise.all([
      getDocs(
        query(
          collection(db, COLLECTIONS.GAMING_INVITES),
          where('fromUid', '==', myUid),
          where('status', '==', 'pending'),
          limit(20),
        ),
      ),
      getDocs(
        query(
          collection(db, COLLECTIONS.GAMING_ROOMS),
          where('members', 'array-contains', myUid),
          limit(15),
        ),
      ),
    ]);

    const tasks: Promise<unknown>[] = [];

    outInvSnap.docs.forEach((d) => {
      const inv = d.data() as Omit<GamingInvite, 'id'>;
      if (isGamingInviteExpired(inv, nowMs)) {
        tasks.push(deleteDoc(d.ref).catch(() => {}));
      }
    });

    myRoomsSnap.docs.forEach((d) => {
      const room = d.data() as Omit<GamingRoom, 'id'>;
      if (room.status !== 'closed' && isGamingRoomExpired(room, nowMs)) {
        tasks.push(leaveGamingRoom(d.id, myUid).catch(() => {}));
      }
    });

    await Promise.all(tasks);
  } catch {
    // Non-fatal best-effort cleanup
  }
}
