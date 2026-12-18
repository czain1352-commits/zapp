import { collection, getDocs, limit, orderBy, query } from 'firebase/firestore';
import { COLLECTIONS } from '../core/constants';
import { db } from '../core/firebase';
import { formatZappTextPreview } from '../features/chat/zappEmojis';
import { AppUser, ChatMessage, ChatThread } from '../models/types';
import { isChatPreviewClearedForUser } from './chatService';

export interface SearchSnippet {
  before: string;
  match: string;
  after: string;
}

export interface ContactSearchResult {
  user: AppUser;
  existingChatId: string | null;
}

export interface ConversationSearchResult {
  chat: ChatThread;
  partnerUid: string;
  partner?: AppUser;
  previewText: string;
  matchedInPreview: boolean;
}

export interface MessageSearchResult {
  chatId: string;
  messageId: string;
  partnerUid: string;
  partner?: AppUser;
  senderUid: string;
  text: string;
  snippet: SearchSnippet;
  timeMs: number;
}

const MESSAGE_CACHE_TTL_MS = 60_000;
const MAX_CHATS_TO_SCAN = 15;
const MESSAGES_PER_CHAT_LIMIT = 60;

interface CachedChatMessages {
  fetchedAt: number;
  messages: ChatMessage[];
}

const searchMessagesCache = new Map<string, CachedChatMessages>();

export function invalidateChatSearchCache(chatId?: string): void {
  if (chatId) {
    searchMessagesCache.delete(chatId);
  } else {
    searchMessagesCache.clear();
  }
}

export function buildSearchSnippet(rawText: string, rawQuery: string, maxLen = 96): SearchSnippet {
  const text = rawText.replace(/\s+/g, ' ').trim();
  const q = rawQuery.trim();
  if (!q) {
    return { before: text.slice(0, maxLen), match: '', after: text.length > maxLen ? '…' : '' };
  }
  const lower = text.toLowerCase();
  const idx = lower.indexOf(q.toLowerCase());
  if (idx === -1) {
    return {
      before: text.slice(0, maxLen),
      match: '',
      after: text.length > maxLen ? '…' : '',
    };
  }

  const contextRadius = Math.max(18, Math.floor((maxLen - q.length) / 2));
  const start = Math.max(0, idx - contextRadius);
  const end = Math.min(text.length, idx + q.length + contextRadius);
  const prefix = start > 0 ? '…' : '';
  const suffix = end < text.length ? '…' : '';

  return {
    before: prefix + text.slice(start, idx),
    match: text.slice(idx, idx + q.length),
    after: text.slice(idx + q.length, end) + suffix,
  };
}

export function getSearchableMessageText(msg: ChatMessage): string {
  if (msg.deleted) return '';
  const parts: string[] = [];
  if (msg.text && msg.text.trim()) {
    parts.push(formatZappTextPreview(msg.text));
  }
  if (msg.stickerMeta?.label) {
    parts.push(msg.stickerMeta.label);
  }
  if (Array.isArray(msg.attachments)) {
    for (const att of msg.attachments) {
      if (att.fileName) parts.push(att.fileName);
    }
  }
  return parts.join(' · ').trim();
}

export function searchContactsAndConversations(params: {
  query: string;
  currentUid: string;
  chats: ChatThread[];
  friends: AppUser[];
  usersMap: Record<string, AppUser>;
  clearedMap?: Record<string, number>;
}): {
  contacts: ContactSearchResult[];
  conversations: ConversationSearchResult[];
} {
  const q = params.query.trim().toLowerCase();
  if (!q) {
    return { contacts: [], conversations: [] };
  }

  const clearedMap = params.clearedMap || {};
  const chatByPartnerUid = new Map<string, ChatThread>();
  for (const chat of params.chats) {
    const partnerUid = chat.members.find((m) => m !== params.currentUid) || '';
    if (partnerUid) chatByPartnerUid.set(partnerUid, chat);
  }

  // 1. Search friends & known chat partners
  const seenContactUids = new Set<string>();
  const contactPool: AppUser[] = [];
  for (const f of params.friends) {
    if (f.uid && f.uid !== params.currentUid && !seenContactUids.has(f.uid)) {
      seenContactUids.add(f.uid);
      contactPool.push(f);
    }
  }
  for (const [partnerUid] of chatByPartnerUid.entries()) {
    const u = params.usersMap[partnerUid];
    if (u && !seenContactUids.has(u.uid)) {
      seenContactUids.add(u.uid);
      contactPool.push(u);
    }
  }

  const contacts: ContactSearchResult[] = contactPool
    .filter((u) => {
      const name = (u.displayName || '').toLowerCase();
      const uname = (u.username || '').toLowerCase();
      const bio = (u.bio || '').toLowerCase();
      return name.includes(q) || uname.includes(q) || bio.includes(q);
    })
    .slice(0, 12)
    .map((user) => ({
      user,
      existingChatId: chatByPartnerUid.get(user.uid)?.id || null,
    }));

  // 2. Search active conversations by partner name/username or visible lastMessage
  const conversations: ConversationSearchResult[] = [];
  for (const chat of params.chats) {
    const partnerUid = chat.members.find((m) => m !== params.currentUid) || '';
    const partner = params.usersMap[partnerUid];
    const cleared = isChatPreviewClearedForUser(chat, clearedMap);
    const visiblePreview = cleared ? '' : chat.lastMessage || '';
    const nameMatch = (partner?.displayName || '').toLowerCase().includes(q);
    const unameMatch = (partner?.username || '').toLowerCase().includes(q);
    const previewMatch = visiblePreview.toLowerCase().includes(q);

    if (nameMatch || unameMatch || previewMatch) {
      conversations.push({
        chat,
        partnerUid,
        partner,
        previewText: cleared ? 'Chat cleared' : chat.lastMessage || 'Start a conversation',
        matchedInPreview: previewMatch && !nameMatch && !unameMatch,
      });
    }
  }

  return {
    contacts,
    conversations: conversations.slice(0, 15),
  };
}

export function searchMessagesInCollection(params: {
  query: string;
  currentUid: string;
  chats: ChatThread[];
  messagesByChat: Record<string, ChatMessage[]>;
  usersMap: Record<string, AppUser>;
}): MessageSearchResult[] {
  const q = params.query.trim().toLowerCase();
  if (q.length < 2) return [];

  const chatById = new Map(params.chats.map((c) => [c.id, c]));
  const results: MessageSearchResult[] = [];

  for (const [chatId, msgs] of Object.entries(params.messagesByChat)) {
    const chat = chatById.get(chatId);
    if (!chat) continue;
    const partnerUid = chat.members.find((m) => m !== params.currentUid) || '';
    const partner = params.usersMap[partnerUid];

    for (const msg of msgs) {
      if (msg.deleted || msg.isSystem) continue;
      if (Array.isArray(msg.deletedFor) && msg.deletedFor.includes(params.currentUid)) continue;
      const searchable = getSearchableMessageText(msg);
      if (!searchable) continue;
      if (searchable.toLowerCase().includes(q)) {
        results.push({
          chatId,
          messageId: msg.id,
          partnerUid,
          partner,
          senderUid: msg.senderUid,
          text: searchable,
          snippet: buildSearchSnippet(searchable, params.query.trim()),
          timeMs: msg.time?.toMillis?.() || 0,
        });
      }
    }
  }

  results.sort((a, b) => b.timeMs - a.timeMs);
  return results.slice(0, 25);
}

/**
 * Quota-efficient message loader for dashboard search:
 * - Always uses live messages for the currently open chat.
 * - Caches recent messages per chat for 60s so keystrokes trigger 0 extra Firestore reads.
 * - Caps Firestore reads to at most 15 recent chats * 60 messages each.
 */
export async function fetchRecentMessagesForSearch(params: {
  chatIds: string[];
  liveChatId: string | null;
  liveMessages: ChatMessage[];
  forceRefresh?: boolean;
}): Promise<Record<string, ChatMessage[]>> {
  const now = Date.now();
  const targetIds = params.chatIds.slice(0, MAX_CHATS_TO_SCAN);
  const result: Record<string, ChatMessage[]> = {};

  if (params.liveChatId) {
    searchMessagesCache.set(params.liveChatId, {
      fetchedAt: now,
      messages: params.liveMessages,
    });
    result[params.liveChatId] = params.liveMessages;
  }

  const toFetch: string[] = [];
  for (const chatId of targetIds) {
    if (chatId === params.liveChatId) continue;
    const cached = searchMessagesCache.get(chatId);
    if (!params.forceRefresh && cached && now - cached.fetchedAt < MESSAGE_CACHE_TTL_MS) {
      result[chatId] = cached.messages;
    } else {
      toFetch.push(chatId);
    }
  }

  if (toFetch.length > 0) {
    const settled = await Promise.allSettled(
      toFetch.map(async (chatId) => {
        const q = query(
          collection(db, COLLECTIONS.CHATS, chatId, COLLECTIONS.MESSAGES),
          orderBy('time', 'desc'),
          limit(MESSAGES_PER_CHAT_LIMIT),
        );
        const snap = await getDocs(q);
        const msgs = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<ChatMessage, 'id'>),
        }));
        searchMessagesCache.set(chatId, { fetchedAt: Date.now(), messages: msgs });
        return { chatId, msgs };
      }),
    );

    for (const entry of settled) {
      if (entry.status === 'fulfilled') {
        result[entry.value.chatId] = entry.value.msgs;
      }
    }
  }

  return result;
}
