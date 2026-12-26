import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { AppUser, StatusItem } from '../../models/types';
import { isCategoryEnabledForKind, loadNotificationPrefs } from '../notificationService';
import {
  buildStatusStoragePath,
  canActorViewStatus,
  formatStatusAge,
  groupStatusesByAuthor,
  isStatusExpired,
  isValidStatusStoragePathFormat,
  resolveStatusAudienceUids,
  sanitizeCropConfig,
  shouldThrottleStatusNotification,
  STATUS_MAX_MEDIA_BYTES,
  STATUS_TTL_MS,
  validateStatusMediaFile,
} from '../statusPolicy';

const rootDir = process.cwd();

function makeUser(uid: string, name: string): AppUser {
  return {
    uid,
    displayName: name,
    username: name.toLowerCase().replace(/\s+/g, ''),
    bio: '',
    photoUrl: '',
  };
}

function makeStatus(overrides: Partial<StatusItem> = {}): StatusItem {
  const now = Date.now();
  return {
    id: overrides.id || 'st_test_1',
    ownerUid: overrides.ownerUid || 'alice',
    type: overrides.type || 'text',
    caption: '',
    text: 'Hello Zapp!',
    textStyle: 'bold',
    background: 'royal_violet',
    emojiId: '',
    stickerId: '',
    stickerLabel: '',
    overlayEmojiIds: [],
    overlayStickerIds: [],
    mediaStoragePath: '',
    mediaMimeType: '',
    mediaFileName: '',
    mediaSizeBytes: 0,
    mediaDurationSec: 0,
    inlineDataUrl: '',
    storageBackend: 'none',
    cropX: 50,
    cropY: 50,
    cropScale: 1,
    privacyMode: 'contacts',
    audienceUids: ['bob', 'carol'],
    createdAtMs: now - 5 * 60 * 1000,
    expiresAtMs: now + STATUS_TTL_MS - 5 * 60 * 1000,
    ...overrides,
  };
}

describe('Stage 4 Status & Stories — privacy, blocks & audience resolution', () => {
  it('resolves contacts, except, and only privacy modes while always stripping blocked users & owner', () => {
    const friends = ['alice', 'bob', 'carol', 'dave', 'eve'];
    const blocked = new Set(['dave']);

    assert.deepEqual(
      resolveStatusAudienceUids({
        ownerUid: 'alice',
        acceptedFriendUids: friends,
        blockedUids: blocked,
        mode: 'contacts',
      }).sort(),
      ['bob', 'carol', 'eve'],
    );

    assert.deepEqual(
      resolveStatusAudienceUids({
        ownerUid: 'alice',
        acceptedFriendUids: friends,
        blockedUids: blocked,
        mode: 'except',
        excludedUids: ['carol'],
      }).sort(),
      ['bob', 'eve'],
    );

    assert.deepEqual(
      resolveStatusAudienceUids({
        ownerUid: 'alice',
        acceptedFriendUids: friends,
        blockedUids: blocked,
        mode: 'only',
        allowedUids: ['carol', 'dave', 'stranger'],
      }),
      ['carol'],
    );
  });

  it('denies non-friends, blocked users, excluded users, and expired statuses', () => {
    const now = Date.now();
    const status = makeStatus({
      ownerUid: 'alice',
      audienceUids: ['bob', 'carol'],
      expiresAtMs: now + 60_000,
    });

    assert.equal(
      canActorViewStatus({
        status,
        viewerUid: 'alice',
        acceptedFriendUids: new Set(),
        blockedUids: new Set(),
        nowMs: now,
      }),
      true,
    );

    assert.equal(
      canActorViewStatus({
        status,
        viewerUid: 'bob',
        acceptedFriendUids: new Set(['alice']),
        blockedUids: new Set(),
        nowMs: now,
      }),
      true,
    );

    assert.equal(
      canActorViewStatus({
        status,
        viewerUid: 'bob',
        acceptedFriendUids: new Set(['alice']),
        blockedUids: new Set(['alice']),
        nowMs: now,
      }),
      false,
    );

    assert.equal(
      canActorViewStatus({
        status,
        viewerUid: 'bob',
        acceptedFriendUids: new Set(),
        blockedUids: new Set(),
        nowMs: now,
      }),
      false,
    );

    assert.equal(
      canActorViewStatus({
        status,
        viewerUid: 'dave',
        acceptedFriendUids: new Set(['alice']),
        blockedUids: new Set(),
        nowMs: now,
      }),
      false,
    );

    assert.equal(isStatusExpired(status, now + 60_000), true);
    assert.equal(
      canActorViewStatus({
        status,
        viewerUid: 'bob',
        acceptedFriendUids: new Set(['alice']),
        blockedUids: new Set(),
        nowMs: now + 60_000,
      }),
      false,
    );
  });
});

describe('Stage 4 Status & Stories — media policy, crop, grouping & notifications', () => {
  it('enforces safe zapp-status storage paths and rejects invalid IDs', () => {
    const path = buildStatusStoragePath('owner_123', 'media_abc');
    assert.equal(path, 'zapp-status/owner_123/media_abc');
    assert.equal(isValidStatusStoragePathFormat(path, 'owner_123'), true);
    assert.equal(isValidStatusStoragePathFormat('zapp-status/other/media_abc', 'owner_123'), false);
    assert.equal(isValidStatusStoragePathFormat('', 'owner_123'), true);
    assert.throws(() => buildStatusStoragePath('../evil', 'media_1'));
  });

  it('allows safe photo/video uploads and blocks SVG, HTML, executables, and >20MB files', () => {
    assert.equal(
      validateStatusMediaFile({ name: 'sunset.jpg', type: 'image/jpeg', size: 120_000 }).valid,
      true,
    );
    assert.equal(
      validateStatusMediaFile({ name: 'clip.mp4', type: 'video/mp4', size: 2_000_000 }).kind,
      'video',
    );
    assert.equal(
      validateStatusMediaFile({ name: 'xss.svg', type: 'image/svg+xml', size: 500 }).valid,
      false,
    );
    assert.equal(
      validateStatusMediaFile({ name: 'page.html', type: 'text/html', size: 500 }).valid,
      false,
    );
    assert.equal(
      validateStatusMediaFile({ name: 'run.exe', type: 'application/octet-stream', size: 500 }).valid,
      false,
    );
    assert.equal(
      validateStatusMediaFile({
        name: 'huge.mp4',
        type: 'video/mp4',
        size: STATUS_MAX_MEDIA_BYTES + 1,
      }).valid,
      false,
    );
  });

  it('clamps crop focal coordinates and zoom safely', () => {
    assert.deepEqual(sanitizeCropConfig({ x: -10, y: 150, scale: 9 }), {
      x: 0,
      y: 100,
      scale: 3,
    });
    assert.deepEqual(sanitizeCropConfig({ x: Number.NaN, y: 25.555, scale: 0.1 }), {
      x: 50,
      y: 25.56,
      scale: 0.5,
    });
  });

  it('groups statuses by author, separates own group, orders unseen friends first, and drops expired items', () => {
    const now = Date.now();
    const me = makeUser('me', 'Me User');
    const bob = makeUser('bob', 'Bob');
    const carol = makeUser('carol', 'Carol');
    const usersMap = { [me.uid]: me, [bob.uid]: bob, [carol.uid]: carol };

    const result = groupStatusesByAuthor({
      currentUser: me,
      usersMap,
      seenStatusIds: new Set(['s_bob']),
      nowMs: now,
      statuses: [
        makeStatus({ id: 's_me', ownerUid: 'me', createdAtMs: now - 10_000, expiresAtMs: now + 10_000 }),
        makeStatus({ id: 's_bob', ownerUid: 'bob', createdAtMs: now - 1_000, expiresAtMs: now + 10_000 }),
        makeStatus({ id: 's_carol', ownerUid: 'carol', createdAtMs: now - 60_000, expiresAtMs: now + 10_000 }),
        makeStatus({ id: 's_expired', ownerUid: 'bob', createdAtMs: now - 90_000, expiresAtMs: now - 1 }),
      ],
    });

    assert.deepEqual(
      result.myGroup?.items.map((i) => i.id),
      ['s_me'],
    );
    assert.deepEqual(
      result.friendGroups.map((g) => g.ownerUid),
      ['carol', 'bob'],
    );
    assert.equal(result.friendGroups[0].hasUnseen, true);
    assert.equal(result.friendGroups[1].hasUnseen, false);
    assert.deepEqual(
      result.friendGroups[1].items.map((i) => i.id),
      ['s_bob'],
    );
  });

  it('throttles rapid duplicate status reaction notifications and respects message notification preference', () => {
    const map = new Map<string, number>();
    assert.equal(shouldThrottleStatusNotification(map, 'sr:st1:bob', 1000, 60_000), false);
    assert.equal(shouldThrottleStatusNotification(map, 'sr:st1:bob', 5000, 60_000), true);
    assert.equal(shouldThrottleStatusNotification(map, 'sr:st1:bob', 62_000, 60_000), false);

    const prefs = loadNotificationPrefs();
    assert.equal(
      isCategoryEnabledForKind({ ...prefs, enabled: true, messages: true }, 'status_reply'),
      true,
    );
    assert.equal(
      isCategoryEnabledForKind({ ...prefs, enabled: true, messages: false }, 'status_reaction'),
      false,
    );
    assert.equal(formatStatusAge(Date.now() - 125_000), '2m ago');
  });
});

describe('Stage 4 Status & Stories — static security rules & preservation checks', () => {
  it('enforces strict privacy, expiry, friend, block, and owner-only views in firestore.rules', () => {
    const rules = readFileSync(join(rootDir, 'firestore.rules'), 'utf8');
    assert.ok(rules.includes('match /statuses/{statusId}'));
    assert.ok(rules.includes('request.time < data.expiresAt'));
    assert.ok(rules.includes('!isBlockedEither(data.ownerUid, request.auth.uid)'));
    assert.ok(rules.includes('isAcceptedFriend(data.ownerUid, request.auth.uid)'));
    assert.ok(rules.includes("docId in ['call', 'status']"));
    assert.ok(rules.includes('isValidStatusPrivacy'));
    assert.ok(rules.includes("'status_reply', 'status_reaction'"));
    assert.ok(rules.includes("'status'"));
    assert.match(
      rules,
      /match \/views\/\{viewerUid\}\s*\{\s*allow get, list: if isStatusOwner\(statusId\);/,
    );
    assert.ok(rules.includes('isStatusOwner(statusId) || existing().actorUid == request.auth.uid'));
    assert.ok(rules.includes("affectedKeys().hasOnly(['privacyMode', 'audienceUids'])"));
  });

  it('enforces zapp-status/{ownerUid}/{statusMediaId} immutability and MIME restrictions in storage.rules', () => {
    const storageRules = readFileSync(join(rootDir, 'storage.rules'), 'utf8');
    assert.ok(storageRules.includes('match /zapp-status/{ownerUid}/{statusMediaId}'));
    assert.ok(storageRules.includes('20 * 1024 * 1024'));
    assert.ok(storageRules.includes('isStatusMediaContentType'));
    assert.ok(storageRules.includes('image/svg'));
    assert.ok(storageRules.includes('text/html'));
    assert.ok(storageRules.includes('allow update: if false;'));
    assert.ok(storageRules.includes('canReadStatusMedia'));
  });

  it('keeps Stories inside Chats and Friends without adding a new main navigation tab or duplicating EmojiStickerPicker', () => {
    const chatView = readFileSync(join(rootDir, 'src/features/chat/ChatView.tsx'), 'utf8');
    const friendsView = readFileSync(join(rootDir, 'src/features/friends/FriendsView.tsx'), 'utf8');
    const appTsx = readFileSync(join(rootDir, 'src/App.tsx'), 'utf8');

    assert.ok(chatView.includes('<StoriesStrip'));
    assert.ok(friendsView.includes('<StoriesStrip'));
    assert.ok(!appTsx.includes('EmojiStickerPicker'));
    assert.ok(!appTsx.includes("id: 'stories'"));
    assert.ok(!appTsx.includes("id: 'status'"));
  });
});
