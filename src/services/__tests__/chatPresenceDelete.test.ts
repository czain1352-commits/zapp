import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { Timestamp } from 'firebase/firestore';
import { isPresenceOnline, PRESENCE_STALE_MS } from '../userService';

const makeTimestamp = (ms: number): Timestamp =>
  ({
    toMillis: () => ms,
    seconds: Math.floor(ms / 1000),
    nanoseconds: 0,
  }) as unknown as Timestamp;

describe('Chat Online Presence & Message Delete System', () => {
  it('1. Evaluates real-time online presence accurately with staleness protection', () => {
    const now = 1_750_000_000_000;

    assert.equal(isPresenceOnline(null, now), false);
    assert.equal(isPresenceOnline(undefined, now), false);
    assert.equal(isPresenceOnline({ online: false, lastSeen: makeTimestamp(now) }, now), false);

    // Fresh online heartbeat
    assert.equal(
      isPresenceOnline({ online: true, lastSeen: makeTimestamp(now - 30_000) }, now),
      true,
    );

    // Pending local serverTimestamp write when online === true
    assert.equal(isPresenceOnline({ online: true }, now), true);

    // Stale heartbeat (peer closed browser/lost network without clean disconnect)
    assert.equal(
      isPresenceOnline(
        { online: true, lastSeen: makeTimestamp(now - PRESENCE_STALE_MS - 1_000) },
        now,
      ),
      false,
    );
  });

  it('2. Enforces strict Firestore rules and blueprint entries for presence and deletedFor', () => {
    const root = process.cwd();
    const rules = readFileSync(join(root, 'firestore.rules'), 'utf8');
    const blueprint = JSON.parse(readFileSync(join(root, 'firebase-blueprint.json'), 'utf8'));

    assert.ok(rules.includes('function isValidUserPresence(data)'));
    assert.ok(rules.includes('match /presence/{docId}'));
    assert.ok(rules.includes("docId == 'status'"));
    assert.ok(rules.includes("affectedKeys().hasOnly(['deletedFor'])"));
    assert.ok(rules.includes('request.auth.uid in incoming().deletedFor'));

    assert.ok(blueprint.entities.UserPresence, 'UserPresence entity missing in blueprint');
    assert.ok(
      blueprint.firestore['/users/{userId}/presence/{docId}'],
      'Presence subcollection mapping missing in blueprint',
    );
    assert.ok(
      blueprint.entities.Message.properties.deletedFor,
      'Message.deletedFor missing in blueprint',
    );
  });

  it('3. Displays Online-only status under chat header name (no @username ID) and exposes delete actions', () => {
    const chatView = readFileSync(join(process.cwd(), 'src/features/chat/ChatView.tsx'), 'utf8');

    assert.equal(chatView.includes('`@${otherUser?.username'), false);
    assert.equal(chatView.includes('Say hello to @{friend.username}'), false);
    assert.ok(chatView.includes('subscribeUserPresence'));
    assert.ok(chatView.includes('Delete for everyone'));
    assert.ok(chatView.includes('Delete for me'));
  });
});
