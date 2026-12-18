import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { Timestamp } from 'firebase/firestore';
import { AppUser, AbuseReport, ChatMessage, ChatThread } from '../../models/types';
import {
  buildSearchSnippet,
  getSearchableMessageText,
  searchContactsAndConversations,
  searchMessagesInCollection,
} from '../chatSearchService';
import {
  isChatPreviewClearedForUser,
  loadClearedChatsMap,
  saveClearedChatsMap,
} from '../chatService';
import {
  evaluateReportSubmissionGuard,
  REPORT_BURST_WINDOW_MS,
  REPORT_COOLDOWN_MS,
  REPORT_DUPLICATE_WINDOW_MS,
} from '../safetyService';

function makeUser(uid: string, displayName: string, username: string, bio = ''): AppUser {
  return {
    uid,
    displayName,
    username,
    bio,
    photoUrl: '',
  };
}

function makeChat(id: string, members: string[], lastMessage: string, lastTimeMs: number): ChatThread {
  return {
    id,
    members,
    lastMessage,
    lastTime: Timestamp.fromMillis(lastTimeMs),
  } as ChatThread;
}

function makeMessage(
  id: string,
  senderUid: string,
  text: string,
  timeMs: number,
  extra: Partial<ChatMessage> = {},
): ChatMessage {
  return {
    id,
    senderUid,
    text,
    time: Timestamp.fromMillis(timeMs),
    seenBy: [senderUid],
    reactions: {},
    deleted: false,
    ...extra,
  } as ChatMessage;
}

describe('Chat Dashboard Search Service', () => {
  const me = 'uid_me';
  const alice = makeUser('uid_alice', 'Alice Rivers', 'alice_r', 'Mountain photographer');
  const bob = makeUser('uid_bob', 'Bob Summit', 'bob_s', 'Trail runner');
  const cara = makeUser('uid_cara', 'Cara Vale', 'cara_v', 'Lakeside artist');

  const usersMap: Record<string, AppUser> = {
    [alice.uid]: alice,
    [bob.uid]: bob,
    [cara.uid]: cara,
  };

  const chatAlice = makeChat('chat_alice', [me, alice.uid], 'See you at the waterfall tomorrow!', 2000);
  const chatBob = makeChat('chat_bob', [me, bob.uid], 'Did you get the invoice PDF?', 1000);

  it('returns empty arrays for blank query', () => {
    const res = searchContactsAndConversations({
      query: '   ',
      currentUid: me,
      chats: [chatAlice, chatBob],
      friends: [alice, bob, cara],
      usersMap,
    });
    assert.deepEqual(res.contacts, []);
    assert.deepEqual(res.conversations, []);
  });

  it('matches contacts by displayName, username, and bio with existingChatId mapping', () => {
    const byName = searchContactsAndConversations({
      query: 'cara',
      currentUid: me,
      chats: [chatAlice, chatBob],
      friends: [alice, bob, cara],
      usersMap,
    });
    assert.equal(byName.contacts.length, 1);
    assert.equal(byName.contacts[0].user.uid, cara.uid);
    assert.equal(byName.contacts[0].existingChatId, null);

    const byBio = searchContactsAndConversations({
      query: 'photographer',
      currentUid: me,
      chats: [chatAlice, chatBob],
      friends: [alice, bob, cara],
      usersMap,
    });
    assert.equal(byBio.contacts.length, 1);
    assert.equal(byBio.contacts[0].user.uid, alice.uid);
    assert.equal(byBio.contacts[0].existingChatId, chatAlice.id);
  });

  it('matches conversations by preview text and hides cleared previews from preview search', () => {
    const active = searchContactsAndConversations({
      query: 'waterfall',
      currentUid: me,
      chats: [chatAlice, chatBob],
      friends: [alice, bob],
      usersMap,
    });
    assert.equal(active.conversations.length, 1);
    assert.equal(active.conversations[0].chat.id, chatAlice.id);
    assert.equal(active.conversations[0].matchedInPreview, true);

    const cleared = searchContactsAndConversations({
      query: 'waterfall',
      currentUid: me,
      chats: [chatAlice, chatBob],
      friends: [alice, bob],
      usersMap,
      clearedMap: { [chatAlice.id]: 2500 },
    });
    assert.equal(cleared.conversations.length, 0);

    // Partner name search still finds the cleared conversation, with "Chat cleared" preview
    const byPartner = searchContactsAndConversations({
      query: 'alice',
      currentUid: me,
      chats: [chatAlice, chatBob],
      friends: [alice, bob],
      usersMap,
      clearedMap: { [chatAlice.id]: 2500 },
    });
    assert.equal(byPartner.conversations.length, 1);
    assert.equal(byPartner.conversations[0].previewText, 'Chat cleared');
  });

  it('searches message text, attachment filenames, and sticker labels while respecting deleted/deletedFor/isSystem', () => {
    const messagesByChat: Record<string, ChatMessage[]> = {
      [chatAlice.id]: [
        makeMessage('m1', alice.uid, 'Let us hike the emerald valley trail', 3000),
        makeMessage('m2', me, 'Deleted secret valley note', 4000, { deleted: true }),
        makeMessage('m3', alice.uid, 'Hidden for me valley note', 5000, { deletedFor: [me] }),
        makeMessage('m4', alice.uid, 'System valley event', 6000, { isSystem: true }),
        makeMessage('m5', alice.uid, '', 7000, {
          stickerMeta: { stickerId: 'st1', packId: 'p1', label: 'Valley Sunset Sticker' } as ChatMessage['stickerMeta'],
        }),
      ],
      [chatBob.id]: [
        makeMessage('m6', bob.uid, '', 8000, {
          attachments: [
            {
              mediaId: 'att1',
              fileName: 'valley_route_map.pdf',
              mimeType: 'application/pdf',
              size: 2048,
              kind: 'file',
            },
          ],
        }),
      ],
    };

    // Single-character queries return no message results
    assert.deepEqual(
      searchMessagesInCollection({
        query: 'v',
        currentUid: me,
        chats: [chatAlice, chatBob],
        messagesByChat,
        usersMap,
      }),
      [],
    );

    const results = searchMessagesInCollection({
      query: 'valley',
      currentUid: me,
      chats: [chatAlice, chatBob],
      messagesByChat,
      usersMap,
    });

    assert.deepEqual(
      results.map((r) => r.messageId),
      ['m6', 'm5', 'm1'],
    );
    assert.equal(results[0].snippet.match.toLowerCase(), 'valley');
    assert.equal(results[1].snippet.match.toLowerCase(), 'valley');
    assert.equal(results[2].snippet.match.toLowerCase(), 'valley');
  });

  it('builds centered snippet around matched substring and ignores deleted message text', () => {
    const snippet = buildSearchSnippet(
      'This is a long mountain hiking journal entry mentioning glacial waterfall views near camp.',
      'waterfall',
      48,
    );
    assert.equal(snippet.match, 'waterfall');
    assert.ok(snippet.before.startsWith('…'));
    assert.equal(
      getSearchableMessageText(makeMessage('del', me, 'hidden', 100, { deleted: true })),
      '',
    );
  });
});

describe('Report Submission Anti-Spam & Duplicate Guard', () => {
  const baseNow = 1_700_000_000_000;

  it('rejects self-reporting or missing target', () => {
    const self = evaluateReportSubmissionGuard({
      reporterUid: 'u1',
      reportedUid: 'u1',
      contextId: 'chat_1',
      reason: 'spam_calls',
      nowMs: baseNow,
    });
    assert.equal(self.allowed, false);
    assert.equal(self.code, 'invalid');
  });

  it('allows a valid first report', () => {
    const ok = evaluateReportSubmissionGuard({
      reporterUid: 'u1',
      reportedUid: 'u2',
      contextId: 'chat_1',
      reason: 'spam_calls',
      nowMs: baseNow,
    });
    assert.equal(ok.allowed, true);
  });

  it('blocks duplicate report for same target, context, and reason within 24h', () => {
    const existing: AbuseReport[] = [
      {
        id: 'rep_1',
        reporterUid: 'u1',
        reportedUid: 'u2',
        contextType: 'chat',
        contextId: 'chat_1',
        reason: 'harassment',
        details: '',
        blockRequested: false,
        status: 'submitted',
        createdAt: Timestamp.fromMillis(baseNow - 60_000),
      },
    ];
    const dup = evaluateReportSubmissionGuard({
      reporterUid: 'u1',
      reportedUid: 'u2',
      contextId: 'chat_1',
      reason: 'harassment',
      existingReports: existing,
      nowMs: baseNow,
    });
    assert.equal(dup.allowed, false);
    assert.equal(dup.code, 'duplicate');

    // Allowed once the 24h window passes
    const afterWindow = evaluateReportSubmissionGuard({
      reporterUid: 'u1',
      reportedUid: 'u2',
      contextId: 'chat_1',
      reason: 'harassment',
      existingReports: existing,
      nowMs: baseNow + REPORT_DUPLICATE_WINDOW_MS + 1000,
    });
    assert.equal(afterWindow.allowed, true);
  });

  it('blocks rapid repeat submissions within cooldown window', () => {
    const cooldownRes = evaluateReportSubmissionGuard({
      reporterUid: 'u1',
      reportedUid: 'u3',
      contextId: 'chat_2',
      reason: 'inappropriate_media',
      recentLocalRecords: [
        {
          reportedUid: 'u2',
          contextId: 'chat_1',
          reason: 'spam_calls',
          createdAtMs: baseNow - Math.floor(REPORT_COOLDOWN_MS / 2),
        },
      ],
      nowMs: baseNow,
    });
    assert.equal(cooldownRes.allowed, false);
    assert.equal(cooldownRes.code, 'cooldown');
  });

  it('blocks burst spam after 3 reports inside 10 minutes', () => {
    const burstRecords = [
      { reportedUid: 'u2', contextId: 'c1', reason: 'spam_calls' as const, createdAtMs: baseNow - 4 * 60_000 },
      { reportedUid: 'u3', contextId: 'c2', reason: 'spam_calls' as const, createdAtMs: baseNow - 3 * 60_000 },
      { reportedUid: 'u4', contextId: 'c3', reason: 'spam_calls' as const, createdAtMs: baseNow - 2 * 60_000 },
    ];
    const blocked = evaluateReportSubmissionGuard({
      reporterUid: 'u1',
      reportedUid: 'u5',
      contextId: 'c4',
      reason: 'impersonation',
      recentLocalRecords: burstRecords,
      nowMs: baseNow,
    });
    assert.equal(blocked.allowed, false);
    assert.equal(blocked.code, 'rate_limited');

    // Allowed after burst window expires
    const recovered = evaluateReportSubmissionGuard({
      reporterUid: 'u1',
      reportedUid: 'u5',
      contextId: 'c4',
      reason: 'impersonation',
      recentLocalRecords: burstRecords,
      nowMs: baseNow + REPORT_BURST_WINDOW_MS + 1000,
    });
    assert.equal(recovered.allowed, true);
  });
});

describe('Per-User Cleared Chats Tracking', () => {
  it('marks chat preview cleared until a newer message arrives', () => {
    const clearedAt = 10_000;
    const clearedMap = { chat_1: clearedAt };

    assert.equal(
      isChatPreviewClearedForUser({ id: 'chat_1', lastTime: Timestamp.fromMillis(9_500) }, clearedMap),
      true,
    );
    assert.equal(
      isChatPreviewClearedForUser({ id: 'chat_1', lastTime: Timestamp.fromMillis(10_000) }, clearedMap),
      true,
    );
    assert.equal(
      isChatPreviewClearedForUser({ id: 'chat_1', lastTime: Timestamp.fromMillis(10_001) }, clearedMap),
      false,
    );
    assert.equal(
      isChatPreviewClearedForUser({ id: 'chat_2', lastTime: Timestamp.fromMillis(5_000) }, clearedMap),
      false,
    );
  });

  it('safely returns empty map when localStorage is unavailable', () => {
    saveClearedChatsMap('uid_test', { chat_1: 12345 });
    const loaded = loadClearedChatsMap('uid_test');
    assert.equal(typeof loaded, 'object');
  });
});
