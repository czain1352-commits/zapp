import {
  collection,
  deleteField,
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
import { sortedPairId } from '../core/utils';
import { formatZappTextPreview } from '../features/chat/zappEmojis';
import {
  ChatAttachment,
  ChatMessage,
  ChatThread,
  StickerMessageMeta,
  TypingState,
  VoiceMessageMeta,
} from '../models/types';
import { deletePrivateMedia, formatMediaDuration } from './chatMediaService';
import { trackAnalyticsEvent } from './analyticsService';

export async function getOrCreateDirectChat(myUid: string, friendUid: string): Promise<string> {
  const chatId = sortedPairId(myUid, friendUid);
  const path = `${COLLECTIONS.CHATS}/${chatId}`;
  try {
    const snap = await getDoc(doc(db, COLLECTIONS.CHATS, chatId));
    if (!snap.exists()) {
      const members = myUid < friendUid ? [myUid, friendUid] : [friendUid, myUid];
      await setDoc(doc(db, COLLECTIONS.CHATS, chatId), {
        members,
        lastMessage: '',
        lastTime: serverTimestamp(),
        createdAt: serverTimestamp(),
      });
    }
    return chatId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeUserChats(
  uid: string,
  onData: (chats: ChatThread[]) => void,
): Unsubscribe {
  const path = COLLECTIONS.CHATS;
  const q = query(
    collection(db, COLLECTIONS.CHATS),
    where('members', 'array-contains', uid),
    limit(50),
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<ChatThread, 'id'>),
      }));
      list.sort((a, b) => {
        const tA = a.lastTime?.toMillis?.() || 0;
        const tB = b.lastTime?.toMillis?.() || 0;
        return tB - tA;
      });
      onData(list);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path),
  );
}

export function subscribeChatMessages(
  chatId: string,
  onData: (messages: ChatMessage[]) => void,
): Unsubscribe {
  const path = `${COLLECTIONS.CHATS}/${chatId}/${COLLECTIONS.MESSAGES}`;
  const q = query(
    collection(db, COLLECTIONS.CHATS, chatId, COLLECTIONS.MESSAGES),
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

export async function sendDirectMessage(chatId: string, senderUid: string, rawText: string): Promise<void> {
  const text = rawText.trim().slice(0, 2000);
  if (!text) return;

  const msgRef = doc(collection(db, COLLECTIONS.CHATS, chatId, COLLECTIONS.MESSAGES));
  const path = `${COLLECTIONS.CHATS}/${chatId}/${COLLECTIONS.MESSAGES}/${msgRef.id}`;
  const batch = writeBatch(db);
  const now = serverTimestamp();

  batch.set(msgRef, {
    text,
    senderUid,
    time: now,
    seenBy: [senderUid],
    reactions: {},
    deleted: false,
    messageType: 'text',
  });

  batch.update(doc(db, COLLECTIONS.CHATS, chatId), {
    lastMessage: formatZappTextPreview(text).slice(0, 1000),
    lastTime: now,
  });

  try {
    await batch.commit();
    void trackAnalyticsEvent('message_sent', 'direct');
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export type RichMessagePayload =
  | { messageType: 'voice'; voiceMeta: VoiceMessageMeta }
  | { messageType: 'sticker'; stickerMeta: StickerMessageMeta }
  | { messageType: 'media' | 'file'; attachments: ChatAttachment[]; caption?: string };

export function buildRichMessagePreview(payload: RichMessagePayload): string {
  if (payload.messageType === 'voice') {
    return `🎤 Voice message (${formatMediaDuration(payload.voiceMeta.durationSec)})`;
  }
  if (payload.messageType === 'sticker') {
    return `✨ Sticker · ${payload.stickerMeta.label}`;
  }
  const atts = payload.attachments;
  const caption = payload.caption ? formatZappTextPreview(payload.caption).trim() : '';
  if (atts.every((a) => a.kind === 'image')) {
    const label = atts.length > 1 ? `📷 ${atts.length} Photos` : '📷 Photo';
    return caption ? `${label} · ${caption}` : label;
  }
  if (atts.some((a) => a.kind === 'video')) {
    return caption ? `🎬 Video · ${caption}` : '🎬 Video';
  }
  if (atts.every((a) => a.kind === 'audio')) {
    return `🎵 Audio · ${atts[0]?.fileName || 'Audio'}`;
  }
  const first = atts[0]?.fileName || 'File';
  const label = atts.length > 1 ? `📎 ${atts.length} Files` : `📎 ${first}`;
  return caption ? `${label} · ${caption}` : label;
}

export async function sendDirectRichMessage(
  chatId: string,
  senderUid: string,
  payload: RichMessagePayload,
): Promise<string> {
  const msgRef = doc(collection(db, COLLECTIONS.CHATS, chatId, COLLECTIONS.MESSAGES));
  const path = `${COLLECTIONS.CHATS}/${chatId}/${COLLECTIONS.MESSAGES}/${msgRef.id}`;
  const batch = writeBatch(db);
  const now = serverTimestamp();

  const text =
    payload.messageType === 'media' || payload.messageType === 'file'
      ? (payload.caption || '').trim().slice(0, 2000)
      : '';

  const docData: Record<string, unknown> = {
    text,
    senderUid,
    time: now,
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

  const preview = buildRichMessagePreview(payload).slice(0, 1000);

  batch.set(msgRef, docData);
  batch.update(doc(db, COLLECTIONS.CHATS, chatId), {
    lastMessage: preview,
    lastTime: now,
  });

  try {
    await batch.commit();
    void trackAnalyticsEvent('message_sent', `direct_${payload.messageType}`);
    return preview;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function markDirectMessagesSeen(
  chatId: string,
  myUid: string,
  messages: ChatMessage[],
): Promise<void> {
  const unseen = messages.filter((m) => m.senderUid !== myUid && !m.seenBy.includes(myUid));
  if (unseen.length === 0) return;

  const batch = writeBatch(db);
  for (const m of unseen.slice(0, 20)) {
    const nextSeen = Array.from(new Set([...m.seenBy, myUid])).slice(0, 2);
    batch.update(doc(db, COLLECTIONS.CHATS, chatId, COLLECTIONS.MESSAGES, m.id), {
      seenBy: nextSeen,
    });
  }
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `${COLLECTIONS.CHATS}/${chatId}/${COLLECTIONS.MESSAGES}`);
  }
}

export async function toggleDirectReaction(
  chatId: string,
  message: ChatMessage,
  myUid: string,
  emoji: string,
): Promise<void> {
  const path = `${COLLECTIONS.CHATS}/${chatId}/${COLLECTIONS.MESSAGES}/${message.id}`;
  const nextReactions = { ...(message.reactions || {}) };
  if (nextReactions[myUid] === emoji) {
    delete nextReactions[myUid];
  } else {
    nextReactions[myUid] = emoji;
  }
  try {
    await updateDoc(doc(db, COLLECTIONS.CHATS, chatId, COLLECTIONS.MESSAGES, message.id), {
      reactions: nextReactions,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteDirectMessage(
  chatId: string,
  messageOrId: ChatMessage | string,
  updateLastPreview = false,
): Promise<void> {
  const messageId = typeof messageOrId === 'string' ? messageOrId : messageOrId.id;
  const messageObj = typeof messageOrId === 'string' ? null : messageOrId;
  const path = `${COLLECTIONS.CHATS}/${chatId}/${COLLECTIONS.MESSAGES}/${messageId}`;

  const updatePayload: Record<string, unknown> = {
    deleted: true,
    text: '',
    voiceMeta: deleteField(),
    stickerMeta: deleteField(),
    attachments: deleteField(),
  };

  try {
    await updateDoc(doc(db, COLLECTIONS.CHATS, chatId, COLLECTIONS.MESSAGES, messageId), updatePayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }

  // Purge private voice/media files from storage when sender deletes message
  const mediaIds: string[] = [];
  if (messageObj?.voiceMeta?.mediaId) mediaIds.push(messageObj.voiceMeta.mediaId);
  if (messageObj?.attachments) {
    for (const att of messageObj.attachments) {
      if (att.mediaId) mediaIds.push(att.mediaId);
    }
  }
  for (const mediaId of mediaIds) {
    void deletePrivateMedia({ mediaId, scopeType: 'chat', scopeId: chatId });
  }

  if (updateLastPreview) {
    try {
      await updateDoc(doc(db, COLLECTIONS.CHATS, chatId), {
        lastMessage: 'Message deleted',
        lastTime: serverTimestamp(),
      });
    } catch {
      // Non-fatal if chat preview cannot be updated (e.g., blocked state)
    }
  }
}

export async function deleteDirectMessageForMe(
  chatId: string,
  message: ChatMessage,
  myUid: string,
): Promise<void> {
  const path = `${COLLECTIONS.CHATS}/${chatId}/${COLLECTIONS.MESSAGES}/${message.id}`;
  const existing = Array.isArray(message.deletedFor) ? message.deletedFor : [];
  if (existing.includes(myUid)) return;
  const nextDeletedFor = Array.from(new Set([...existing, myUid])).slice(0, 2);
  try {
    await updateDoc(doc(db, COLLECTIONS.CHATS, chatId, COLLECTIONS.MESSAGES, message.id), {
      deletedFor: nextDeletedFor,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function setTypingStatus(chatId: string, uid: string, isTyping: boolean): Promise<void> {
  const path = `${COLLECTIONS.CHATS}/${chatId}/${COLLECTIONS.TYPING}/${uid}`;
  try {
    await setDoc(doc(db, COLLECTIONS.CHATS, chatId, COLLECTIONS.TYPING, uid), {
      uid,
      isTyping,
      time: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeTypingStatus(
  chatId: string,
  otherUid: string,
  onData: (isTyping: boolean) => void,
): Unsubscribe {
  const path = `${COLLECTIONS.CHATS}/${chatId}/${COLLECTIONS.TYPING}/${otherUid}`;
  return onSnapshot(
    doc(db, COLLECTIONS.CHATS, chatId, COLLECTIONS.TYPING, otherUid),
    (snap) => {
      if (!snap.exists()) {
        onData(false);
        return;
      }
      const data = snap.data() as TypingState;
      const ms = data.time?.toMillis?.() || 0;
      const recent = Date.now() - ms < 10000;
      onData(Boolean(data.isTyping && recent));
    },
    (error) => handleFirestoreError(error, OperationType.GET, path),
  );
}

const CLEARED_CHATS_KEY_PREFIX = 'zapp_cleared_chats_v1_';

export function loadClearedChatsMap(uid: string): Record<string, number> {
  if (!uid || typeof localStorage === 'undefined') return {};
  try {
    const raw = localStorage.getItem(`${CLEARED_CHATS_KEY_PREFIX}${uid}`);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const clean: Record<string, number> = {};
    for (const [k, v] of Object.entries(parsed || {})) {
      if (typeof v === 'number' && Number.isFinite(v) && v > 0) {
        clean[k] = v;
      }
    }
    return clean;
  } catch {
    return {};
  }
}

export function saveClearedChatsMap(uid: string, map: Record<string, number>): void {
  if (!uid || typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(`${CLEARED_CHATS_KEY_PREFIX}${uid}`, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}

export function isChatPreviewClearedForUser(
  chat: Pick<ChatThread, 'id' | 'lastTime'>,
  clearedMap: Record<string, number>,
): boolean {
  const clearedAt = clearedMap[chat.id];
  if (!clearedAt) return false;
  const lastMs = chat.lastTime?.toMillis?.() ?? 0;
  return lastMs === 0 || lastMs <= clearedAt;
}

/**
 * Hides all direct-chat messages strictly for the current user by appending `myUid` to
 * each message's `deletedFor` array (in compliance with Firestore rules).
 * Never deletes documents globally and never alters another user's messages or shared preview.
 */
export async function clearAllDirectChatsForMe(
  myUid: string,
  chatIds: string[],
): Promise<{ clearedMessages: number; clearedChats: number; clearedAtMs: number }> {
  const uniqueChatIds = Array.from(new Set(chatIds.filter(Boolean)));
  const clearedAtMs = Date.now();
  let clearedMessages = 0;

  for (const chatId of uniqueChatIds) {
    const path = `${COLLECTIONS.CHATS}/${chatId}/${COLLECTIONS.MESSAGES}`;
    try {
      const q = query(
        collection(db, COLLECTIONS.CHATS, chatId, COLLECTIONS.MESSAGES),
        orderBy('time', 'desc'),
        limit(150),
      );
      const snap = await getDocs(q);
      const toHide = snap.docs.filter((d) => {
        const data = d.data() as Partial<ChatMessage>;
        const existing = Array.isArray(data.deletedFor) ? data.deletedFor : [];
        return !existing.includes(myUid);
      });

      // Firestore writeBatch limit is 500; chunk conservatively at 350
      for (let i = 0; i < toHide.length; i += 350) {
        const chunk = toHide.slice(i, i + 350);
        const batch = writeBatch(db);
        for (const msgDoc of chunk) {
          const data = msgDoc.data() as Partial<ChatMessage>;
          const existing = Array.isArray(data.deletedFor) ? data.deletedFor : [];
          const nextDeletedFor = Array.from(new Set([...existing, myUid])).slice(0, 2);
          batch.update(msgDoc.ref, { deletedFor: nextDeletedFor });
        }
        await batch.commit();
        clearedMessages += chunk.length;
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  }

  const nextClearedMap = { ...loadClearedChatsMap(myUid) };
  for (const chatId of uniqueChatIds) {
    nextClearedMap[chatId] = clearedAtMs;
  }
  saveClearedChatsMap(myUid, nextClearedMap);

  return {
    clearedMessages,
    clearedChats: uniqueChatIds.length,
    clearedAtMs,
  };
}

