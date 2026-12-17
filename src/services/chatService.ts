import {
  collection,
  doc,
  getDoc,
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
import { ChatMessage, ChatThread, TypingState } from '../models/types';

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
  });

  batch.update(doc(db, COLLECTIONS.CHATS, chatId), {
    lastMessage: text.slice(0, 1000),
    lastTime: now,
  });

  try {
    await batch.commit();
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
  messageId: string,
  updateLastPreview = false,
): Promise<void> {
  const path = `${COLLECTIONS.CHATS}/${chatId}/${COLLECTIONS.MESSAGES}/${messageId}`;
  try {
    await updateDoc(doc(db, COLLECTIONS.CHATS, chatId, COLLECTIONS.MESSAGES, messageId), {
      deleted: true,
      text: '',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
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
