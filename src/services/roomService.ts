import {
  collection,
  deleteDoc,
  deleteField,
  doc,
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
import { COLLECTIONS, LAUGH_EMOJI } from '../core/constants';
import { db, handleFirestoreError, OperationType } from '../core/firebase';
import { ChatMessage, HangoutRoom } from '../models/types';
import { deletePrivateMedia } from './chatMediaService';
import { buildRichMessagePreview, RichMessagePayload } from './chatService';
import { adjustPlayerStat } from './leaderboardService';
import { trackAnalyticsEvent } from './analyticsService';

export function subscribeAllRoomsAdmin(
  onData: (rooms: HangoutRoom[]) => void,
  maxCount = 100,
): Unsubscribe {
  const path = COLLECTIONS.ROOMS;
  const safeLimit = Math.max(1, Math.min(200, Math.floor(maxCount)));
  const q = query(collection(db, COLLECTIONS.ROOMS), limit(safeLimit));
  return onSnapshot(
    q,
    (snap) => {
      const rooms = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<HangoutRoom, 'id'>),
      }));
      rooms.sort(
        (a, b) =>
          (b.updatedAt?.toMillis?.() || b.createdAt?.toMillis?.() || 0) -
          (a.updatedAt?.toMillis?.() || a.createdAt?.toMillis?.() || 0),
      );
      onData(rooms);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path),
  );
}

export async function fetchAllRoomsAdmin(maxCount = 100): Promise<HangoutRoom[]> {
  const path = COLLECTIONS.ROOMS;
  const safeLimit = Math.max(1, Math.min(200, Math.floor(maxCount)));
  try {
    const q = query(collection(db, COLLECTIONS.ROOMS), limit(safeLimit));
    const snap = await getDocs(q);
    const rooms = snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<HangoutRoom, 'id'>),
    }));
    rooms.sort(
      (a, b) =>
        (b.updatedAt?.toMillis?.() || b.createdAt?.toMillis?.() || 0) -
        (a.updatedAt?.toMillis?.() || a.createdAt?.toMillis?.() || 0),
    );
    return rooms;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export function subscribeUserRooms(
  uid: string,
  onData: (rooms: HangoutRoom[]) => void,
): Unsubscribe {
  const path = COLLECTIONS.ROOMS;
  const q = query(
    collection(db, COLLECTIONS.ROOMS),
    where('members', 'array-contains', uid),
    limit(50),
  );
  return onSnapshot(
    q,
    (snap) => {
      const rooms = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<HangoutRoom, 'id'>),
      }));
      rooms.sort((a, b) => (b.updatedAt?.toMillis?.() || 0) - (a.updatedAt?.toMillis?.() || 0));
      onData(rooms);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path),
  );
}

export function subscribeRoom(
  roomId: string,
  onData: (room: HangoutRoom | null) => void,
): Unsubscribe {
  const path = `${COLLECTIONS.ROOMS}/${roomId}`;
  return onSnapshot(
    doc(db, COLLECTIONS.ROOMS, roomId),
    (snap) => {
      onData(
        snap.exists()
          ? { id: snap.id, ...(snap.data() as Omit<HangoutRoom, 'id'>) }
          : null,
      );
    },
    (error) => handleFirestoreError(error, OperationType.GET, path),
  );
}

export async function createHangoutRoom(params: {
  name: string;
  icon: string;
  adminUid: string;
  memberUids: string[];
}): Promise<string> {
  const name = params.name.trim().slice(0, 60);
  if (!name) throw new Error('Room name is required.');
  const members = Array.from(new Set([params.adminUid, ...params.memberUids])).slice(0, 50);
  const roomRef = doc(collection(db, COLLECTIONS.ROOMS));
  const path = `${COLLECTIONS.ROOMS}/${roomRef.id}`;
  const now = serverTimestamp();

  try {
    await setDoc(roomRef, {
      name,
      icon: params.icon || 'sparkles',
      adminUid: params.adminUid,
      members,
      createdAt: now,
      updatedAt: now,
    });
    return roomRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateRoomMembers(roomId: string, members: string[]): Promise<void> {
  const path = `${COLLECTIONS.ROOMS}/${roomId}`;
  const unique = Array.from(new Set(members)).slice(0, 50);
  try {
    await updateDoc(doc(db, COLLECTIONS.ROOMS, roomId), {
      members: unique,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateRoomDetails(roomId: string, name: string, icon: string): Promise<void> {
  const path = `${COLLECTIONS.ROOMS}/${roomId}`;
  try {
    await updateDoc(doc(db, COLLECTIONS.ROOMS, roomId), {
      name: name.trim().slice(0, 60),
      icon,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteHangoutRoom(roomId: string): Promise<void> {
  const path = `${COLLECTIONS.ROOMS}/${roomId}`;
  try {
    await deleteDoc(doc(db, COLLECTIONS.ROOMS, roomId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeRoomMessages(
  roomId: string,
  onData: (messages: ChatMessage[]) => void,
): Unsubscribe {
  const path = `${COLLECTIONS.ROOMS}/${roomId}/${COLLECTIONS.MESSAGES}`;
  const q = query(
    collection(db, COLLECTIONS.ROOMS, roomId, COLLECTIONS.MESSAGES),
    orderBy('time', 'asc'),
    limit(150),
  );
  return onSnapshot(
    q,
    (snap) => {
      onData(
        snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<ChatMessage, 'id'>),
        })),
      );
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path),
  );
}

export async function sendRoomMessage(
  roomId: string,
  senderUid: string,
  rawText: string,
): Promise<void> {
  const text = rawText.trim().slice(0, 2000);
  if (!text) return;
  const msgRef = doc(collection(db, COLLECTIONS.ROOMS, roomId, COLLECTIONS.MESSAGES));
  const path = `${COLLECTIONS.ROOMS}/${roomId}/${COLLECTIONS.MESSAGES}/${msgRef.id}`;
  try {
    await setDoc(msgRef, {
      text,
      senderUid,
      time: serverTimestamp(),
      seenBy: [senderUid],
      reactions: {},
      deleted: false,
      messageType: 'text',
    });
    await adjustPlayerStat(roomId, senderUid, { messagesSent: 1 });
    void trackAnalyticsEvent('message_sent', 'room');
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function sendRoomRichMessage(
  roomId: string,
  senderUid: string,
  payload: RichMessagePayload,
): Promise<string> {
  const msgRef = doc(collection(db, COLLECTIONS.ROOMS, roomId, COLLECTIONS.MESSAGES));
  const path = `${COLLECTIONS.ROOMS}/${roomId}/${COLLECTIONS.MESSAGES}/${msgRef.id}`;

  const text =
    payload.messageType === 'media' || payload.messageType === 'file'
      ? (payload.caption || '').trim().slice(0, 2000)
      : '';

  const docData: Record<string, unknown> = {
    text,
    senderUid,
    time: serverTimestamp(),
    seenBy: [senderUid],
    reactions: {},
    deleted: false,
    messageType: payload.messageType,
  };

  if (payload.messageType === 'voice') {
    docData.voiceMeta = payload.voiceMeta;
  } else if (payload.messageType === 'sticker') {
    docData.stickerMeta = payload.stickerMeta;
  } else {
    docData.attachments = payload.attachments;
  }

  try {
    await setDoc(msgRef, docData);
    await adjustPlayerStat(roomId, senderUid, { messagesSent: 1 });
    void trackAnalyticsEvent('message_sent', `room_${payload.messageType}`);
    return buildRichMessagePreview(payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function markRoomMessagesSeen(
  roomId: string,
  myUid: string,
  messages: ChatMessage[],
): Promise<void> {
  const unseen = messages.filter((m) => m.senderUid !== myUid && !m.seenBy.includes(myUid));
  if (unseen.length === 0) return;
  const batch = writeBatch(db);
  for (const m of unseen.slice(0, 20)) {
    const nextSeen = Array.from(new Set([...m.seenBy, myUid])).slice(0, 50);
    batch.update(doc(db, COLLECTIONS.ROOMS, roomId, COLLECTIONS.MESSAGES, m.id), {
      seenBy: nextSeen,
    });
  }
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `${COLLECTIONS.ROOMS}/${roomId}/${COLLECTIONS.MESSAGES}`);
  }
}

export async function toggleRoomReaction(
  roomId: string,
  message: ChatMessage,
  myUid: string,
  emoji: string,
): Promise<void> {
  const path = `${COLLECTIONS.ROOMS}/${roomId}/${COLLECTIONS.MESSAGES}/${message.id}`;
  const prevEmoji = message.reactions?.[myUid];
  const nextReactions = { ...(message.reactions || {}) };
  if (prevEmoji === emoji) {
    delete nextReactions[myUid];
  } else {
    nextReactions[myUid] = emoji;
  }

  try {
    await updateDoc(doc(db, COLLECTIONS.ROOMS, roomId, COLLECTIONS.MESSAGES, message.id), {
      reactions: nextReactions,
    });

    if (message.senderUid !== myUid && !message.isSystem) {
      const wasLaugh = prevEmoji === LAUGH_EMOJI;
      const isLaughNow = nextReactions[myUid] === LAUGH_EMOJI;
      if (!wasLaugh && isLaughNow) {
        await adjustPlayerStat(roomId, message.senderUid, { laughReactionsReceived: 1 });
      } else if (wasLaugh && !isLaughNow) {
        await adjustPlayerStat(roomId, message.senderUid, { laughReactionsReceived: -1 });
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteRoomMessage(
  roomId: string,
  messageOrId: ChatMessage | string,
): Promise<void> {
  const messageId = typeof messageOrId === 'string' ? messageOrId : messageOrId.id;
  const messageObj = typeof messageOrId === 'string' ? null : messageOrId;
  const path = `${COLLECTIONS.ROOMS}/${roomId}/${COLLECTIONS.MESSAGES}/${messageId}`;

  const updatePayload: Record<string, unknown> = {
    deleted: true,
    text: '',
    voiceMeta: deleteField(),
    stickerMeta: deleteField(),
    attachments: deleteField(),
  };

  try {
    await updateDoc(doc(db, COLLECTIONS.ROOMS, roomId, COLLECTIONS.MESSAGES, messageId), updatePayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }

  const mediaIds: string[] = [];
  if (messageObj?.voiceMeta?.mediaId) mediaIds.push(messageObj.voiceMeta.mediaId);
  if (messageObj?.attachments) {
    for (const att of messageObj.attachments) {
      if (att.mediaId) mediaIds.push(att.mediaId);
    }
  }
  for (const mediaId of mediaIds) {
    void deletePrivateMedia({ mediaId, scopeType: 'room', scopeId: roomId });
  }
}

export async function deleteRoomMessageForMe(
  roomId: string,
  message: ChatMessage,
  myUid: string,
): Promise<void> {
  const path = `${COLLECTIONS.ROOMS}/${roomId}/${COLLECTIONS.MESSAGES}/${message.id}`;
  const existing = Array.isArray(message.deletedFor) ? message.deletedFor : [];
  if (existing.includes(myUid)) return;
  const nextDeletedFor = Array.from(new Set([...existing, myUid])).slice(0, 50);
  try {
    await updateDoc(doc(db, COLLECTIONS.ROOMS, roomId, COLLECTIONS.MESSAGES, message.id), {
      deletedFor: nextDeletedFor,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
