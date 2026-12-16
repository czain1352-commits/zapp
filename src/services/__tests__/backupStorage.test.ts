import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  finalizeBackupArchive,
  formatBytes,
  parseAndVerifyBackup,
  ZappBackupPayload,
} from '../backupStorageService';

function createSamplePayload(): ZappBackupPayload {
  return {
    app: 'Zapp',
    schemaVersion: 1,
    exportedAt: '2026-12-15T23:45:00.000Z',
    uid: 'user_123',
    username: 'zain_dev',
    summary: {
      friendsCount: 2,
      chatsCount: 1,
      roomsCount: 1,
      messagesCount: 4,
      customThemesCount: 1,
      blockedCount: 1,
      includedMessages: true,
      includedPersonalization: false,
    },
    data: {
      profile: {
        uid: 'user_123',
        displayName: 'Zain',
        username: 'zain_dev',
        bio: 'Testing backup integrity',
      },
      callPrivacy: {
        callPrivacy: 'friends',
        silenceUnknownCallers: true,
        relayOnlyIce: false,
      },
      blockedUsers: [{ blockedUid: 'spam_99', reason: 'Spam calls' }],
      friends: [
        { uid: 'f1', displayName: 'Ali', username: 'ali_k' },
        { uid: 'f2', displayName: 'Sara', username: 'sara_m' },
      ],
      chats: [
        {
          chatId: 'f1_user_123',
          members: ['f1', 'user_123'],
          lastMessage: 'Hello!',
          messages: [
            {
              id: 'm1',
              senderUid: 'f1',
              text: 'Hello!',
              deleted: false,
              timeIso: '2026-12-15T23:40:00.000Z',
            },
          ],
        },
      ],
      rooms: [],
    },
  };
}

describe('Zapp Backup & Storage Service', () => {
  it('1. Formats byte sizes accurately across B, KB, MB, and GB', () => {
    assert.equal(formatBytes(0), '0 B');
    assert.equal(formatBytes(512), '512 B');
    assert.equal(formatBytes(2048), '2.0 KB');
    assert.equal(formatBytes(1024 * 1024 * 3.5), '3.5 MB');
    assert.equal(formatBytes(1024 * 1024 * 1024 * 2), '2.0 GB');
  });

  it('2. Finalizes backup with SHA-256 hash and verifies unmodified JSON', async () => {
    const payload = createSamplePayload();
    const archive = await finalizeBackupArchive(payload);
    assert.match(archive.integrityHash, /^[a-f0-9]{64}$/);

    const verified = await parseAndVerifyBackup(JSON.stringify(archive));
    assert.equal(verified.valid, true);
    if (verified.valid) {
      assert.equal(verified.archive.username, 'zain_dev');
      assert.equal(verified.archive.summary.messagesCount, 4);
      assert.equal(verified.archive.data.callPrivacy?.callPrivacy, 'friends');
    }
  });

  it('3. Rejects tampered backup files whose contents do not match checksum', async () => {
    const archive = await finalizeBackupArchive(createSamplePayload());
    const tampered = {
      ...archive,
      data: {
        ...archive.data,
        callPrivacy: {
          callPrivacy: 'everyone',
          silenceUnknownCallers: false,
          relayOnlyIce: false,
        },
      },
    };
    const res = await parseAndVerifyBackup(JSON.stringify(tampered));
    assert.equal(res.valid, false);
    if (!res.valid) {
      assert.match(res.error, /damaged or changed/i);
    }
  });

  it('4. Rejects malformed JSON or non-Zapp backup files cleanly', async () => {
    const badJson = await parseAndVerifyBackup('{not valid json');
    assert.equal(badJson.valid, false);

    const wrongSchema = await parseAndVerifyBackup(
      JSON.stringify({ app: 'OtherApp', schemaVersion: 99, data: {}, summary: {} }),
    );
    assert.equal(wrongSchema.valid, false);
  });
});
