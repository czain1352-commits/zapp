import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import {
  buildChatMediaStoragePath,
  classifyStorageError,
  createMediaId,
  isAllowedMimeType,
  isExpectedStoragePath,
  isStaticHostedApp,
  isStoragePermissionError,
  MAX_CHAT_FILE_BYTES,
  normalizeUploadMimeType,
  sanitizeMediaFileName,
  validateChatUploadFile,
} from '../mediaPolicy';

const ROOT = path.resolve(import.meta.dirname, '../../..');

describe('Step 3: Firebase Storage Media Policy & Security', () => {
  describe('File type, extension, and size validation', () => {
    it('allows images, videos, PDFs, Office docs, text, JSON, archives, and audio up to 25 MB', () => {
      const allowed = [
        { name: 'photo.jpg', size: 120_000, type: 'image/jpeg' },
        { name: 'avatar.webp', size: 64_000, type: 'image/webp' },
        { name: 'anim.gif', size: 300_000, type: 'image/gif' },
        { name: 'clip.mp4', size: 10_000_000, type: 'video/mp4' },
        { name: 'voice.webm', size: 42_000, type: 'audio/webm; codecs=opus' },
        { name: 'song.m4a', size: 2_500_000, type: 'audio/mp4' },
        { name: 'report.pdf', size: 500_000, type: 'application/pdf' },
        { name: 'slides.pptx', size: 3_000_000, type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' },
        { name: 'sheet.xlsx', size: 120_000, type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' },
        { name: 'notes.txt', size: 1024, type: 'text/plain' },
        { name: 'data.csv', size: 4096, type: 'text/csv' },
        { name: 'export.json', size: 8192, type: 'application/json' },
        { name: 'bundle.zip', size: 5_000_000, type: 'application/zip' },
        { name: 'archive.7z', size: 1_000_000, type: '' },
        { name: 'max.bin', size: MAX_CHAT_FILE_BYTES, type: 'application/octet-stream' },
      ];
      for (const file of allowed) {
        assert.equal(validateChatUploadFile(file).valid, true, `Expected ${file.name} to be allowed`);
      }
    });

    it('rejects empty, oversized, executable, script, HTML, and SVG files', () => {
      const blocked = [
        { name: 'empty.pdf', size: 0, type: 'application/pdf' },
        { name: 'neg.jpg', size: -10, type: 'image/jpeg' },
        { name: 'huge.mp4', size: MAX_CHAT_FILE_BYTES + 1, type: 'video/mp4' },
        { name: 'virus.exe', size: 1024, type: 'application/octet-stream' },
        { name: 'shell.sh', size: 512, type: 'text/plain' },
        { name: 'payload.html', size: 512, type: 'text/html' },
        { name: 'renamed.png', size: 512, type: 'text/html' },
        { name: 'xss.svg', size: 512, type: 'image/svg+xml' },
        { name: 'spoof.jpg', size: 512, type: 'image/svg+xml' },
        { name: 'script.js', size: 512, type: 'application/javascript' },
        { name: 'app.apk', size: 10_000, type: 'application/octet-stream' },
        { name: 'page.php', size: 512, type: 'text/plain' },
        { name: 'weird.dat', size: 512, type: 'application/x-custom-unknown' },
      ];
      for (const file of blocked) {
        assert.equal(validateChatUploadFile(file).valid, false, `Expected ${file.name} (${file.type}) to be blocked`);
      }
    });

    it('normalizes MIME types and strips codecs parameters cleanly', () => {
      assert.equal(normalizeUploadMimeType('audio/webm; codecs=opus', 'voice.webm'), 'audio/webm');
      assert.equal(normalizeUploadMimeType('', 'report.PDF'), 'application/pdf');
      assert.equal(normalizeUploadMimeType('application/octet-stream', 'photo.webp'), 'image/webp');
      assert.equal(isAllowedMimeType('image/svg+xml'), false);
      assert.equal(isAllowedMimeType('text/html; charset=utf-8'), false);
      assert.equal(isAllowedMimeType('application/pdf'), true);
    });
  });

  describe('Path confinement, sanitization, and overwrite prevention', () => {
    it('builds owner-scoped immutable Storage paths and rejects traversal or invalid IDs', () => {
      const p1 = buildChatMediaStoragePath({
        scopeType: 'chat',
        scopeId: 'alice_bob',
        ownerUid: 'uid_alice',
        mediaId: 'zm_abc_1234',
      });
      assert.equal(p1, 'zapp-media/chat/alice_bob/uid_alice/zm_abc_1234');

      assert.equal(
        isExpectedStoragePath(p1, {
          scopeType: 'chat',
          scopeId: 'alice_bob',
          ownerUid: 'uid_alice',
          mediaId: 'zm_abc_1234',
        }),
        true,
      );
      // Cross-user or cross-scope path mismatch must be rejected
      assert.equal(
        isExpectedStoragePath(p1, {
          scopeType: 'chat',
          scopeId: 'alice_bob',
          ownerUid: 'uid_mallory',
          mediaId: 'zm_abc_1234',
        }),
        false,
      );
      assert.equal(
        isExpectedStoragePath(p1, {
          scopeType: 'room',
          scopeId: 'alice_bob',
          ownerUid: 'uid_alice',
          mediaId: 'zm_abc_1234',
        }),
        false,
      );

      assert.throws(() =>
        buildChatMediaStoragePath({
          scopeType: 'chat',
          scopeId: '../users',
          ownerUid: 'uid_alice',
          mediaId: 'zm_1',
        }),
      );
      assert.throws(() =>
        buildChatMediaStoragePath({
          scopeType: 'chat',
          scopeId: 'chat_1',
          ownerUid: 'uid/evil',
          mediaId: 'zm_1',
        }),
      );
      assert.throws(() =>
        buildChatMediaStoragePath({
          scopeType: 'chat',
          scopeId: 'chat_1',
          ownerUid: 'uid_alice',
          mediaId: 'zm_1.exe',
        }),
      );
    });

    it('generates unique media IDs preventing accidental overwrites', () => {
      const seen = new Set<string>();
      for (let i = 0; i < 50; i += 1) {
        const id = createMediaId();
        assert.match(id, /^zm_[a-z0-9]+_[a-f0-9]{16}$/);
        assert.equal(seen.has(id), false);
        seen.add(id);
      }
    });

    it('sanitizes filenames without exposing directory traversal segments', () => {
      assert.equal(sanitizeMediaFileName('../../etc/passwd'), '._._etc_passwd');
      assert.equal(sanitizeMediaFileName('my "photo"?.png'), 'my _photo__.png');
      assert.equal(sanitizeMediaFileName('   '), 'zapp-file');
      const longName = `${'a'.repeat(200)}.pdf`;
      const sanitized = sanitizeMediaFileName(longName);
      assert.equal(sanitized.length <= 140, true);
      assert.equal(sanitized.endsWith('.pdf'), true);
    });
  });

  describe('GitHub Pages static-host detection & error classification', () => {
    it('detects GitHub Pages hosts accurately', () => {
      assert.equal(isStaticHostedApp('czain1352-commits.github.io'), true);
      assert.equal(isStaticHostedApp('example.GITHUB.IO'), true);
      assert.equal(isStaticHostedApp('ais-dev-kpzdaphbptlzrch2zgjgve-1004460234987.asia-northeast1.run.app'), false);
      assert.equal(isStaticHostedApp('localhost'), false);
    });

    it('classifies Storage error codes without leaking internal paths or bucket IDs', () => {
      const bucketMissing = classifyStorageError({ code: 'storage/bucket-not-found' }, 'upload');
      assert.match(bucketMissing, /not enabled/i);
      assert.equal(bucketMissing.includes('firebasestorage.app'), false);

      const unauthDl = classifyStorageError({ code: 'storage/unauthorized' }, 'download');
      assert.match(unauthDl, /permission/i);
      assert.equal(unauthDl.includes('zapp-media/'), false);

      const unauthDel = classifyStorageError({ code: 'storage/unauthorized' }, 'delete');
      assert.match(unauthDel, /only the sender/i);

      assert.equal(isStoragePermissionError({ code: 'storage/unauthorized' }), true);
      assert.equal(isStoragePermissionError({ code: 'storage/unauthenticated' }), true);
      assert.equal(isStoragePermissionError({ code: 'storage/quota-exceeded' }), false);

      assert.match(classifyStorageError({ code: 'storage/quota-exceeded' }, 'upload'), /quota/i);
      assert.match(classifyStorageError({ code: 'storage/object-not-found' }, 'download'), /no longer available/i);
      assert.match(classifyStorageError({ code: 'storage/retry-limit-exceeded' }, 'upload'), /network error/i);
      assert.match(classifyStorageError(new Error('Blocked by CORS policy'), 'download'), /cors/i);
    });
  });

  describe('Integration & security rules contract checks', () => {
    it('storage.rules enforces auth, owner-only write/delete, immutability, 25 MB limit, and default deny', () => {
      const rules = fs.readFileSync(path.join(ROOT, 'storage.rules'), 'utf8');
      assert.match(rules, /rules_version = '2';/);
      assert.match(rules, /ai-studio-e0ce7865-b108-4cd0-948a-14006ed3035b/);
      assert.match(rules, /match \/zapp-media\/\{scopeType\}\/\{scopeId\}\/\{ownerUid\}\/\{mediaId\}/);
      assert.match(rules, /allow update: if false;/);
      assert.match(rules, /request\.auth\.uid == ownerUid/);
      assert.match(rules, /request\.resource\.size <= 25 \* 1024 \* 1024/);
      assert.match(rules, /isScopeMember\(scopeType, scopeId\)/);
      assert.match(rules, /allow get:/);
      assert.equal(/\ballow\s+(read|write)\s*:\s*if\s+true\b/.test(rules), false);
      assert.match(rules, /match \/\{allPaths=\*\*\}\s*\{\s*allow read, write: if false;\s*\}/);
    });

    it('firestore.rules binds storagePath strictly to scopeType/scopeId/ownerUid/mediaId without weakening legacy checks', () => {
      const rules = fs.readFileSync(path.join(ROOT, 'firestore.rules'), 'utf8');
      assert.match(rules, /function isValidChatMediaStorageRef\(data, scopeType, scopeId, mediaId\)/);
      assert.match(
        rules,
        /data\.storagePath == \('zapp-media\/' \+ scopeType \+ '\/' \+ scopeId \+ '\/' \+ data\.ownerUid \+ '\/' \+ mediaId\)/,
      );
      assert.match(rules, /isValidChatMediaDoc\(incoming\(\), 'chat', chatId, mediaId\)/);
      assert.match(rules, /isValidChatMediaDoc\(incoming\(\), 'room', roomId, mediaId\)/);
      assert.match(rules, /data\.storageBackend == 'firebase_storage'/);
      // Legacy base64 check preserved
      assert.match(rules, /function isValidChatMediaBackup\(data, mediaId\)/);
    });

    it('chatMediaService uses Firebase Storage directly and does not POST to /api/media/upload', () => {
      const svc = fs.readFileSync(path.join(ROOT, 'src/services/chatMediaService.ts'), 'utf8');
      assert.match(svc, /from 'firebase\/storage'/);
      assert.match(svc, /uploadBytesResumable/);
      assert.match(svc, /getBlob/);
      assert.match(svc, /deleteObject/);
      assert.equal(svc.includes('/api/media/upload'), false);
      assert.match(svc, /isStaticHostedApp\(\)/);
    });

    it('server.ts retires temporary local disk uploads (POST /api/media/upload returns 410)', () => {
      const srv = fs.readFileSync(path.join(ROOT, 'server.ts'), 'utf8');
      assert.match(srv, /res\.status\(410\)\.json/);
      assert.equal(srv.includes('/api/media/legacy-disabled'), false);
    });

    it('firebase.ts exports initialized Firebase Storage instance', () => {
      const fb = fs.readFileSync(path.join(ROOT, 'src/core/firebase.ts'), 'utf8');
      assert.match(fb, /from 'firebase\/storage'/);
      assert.match(fb, /export const storage: FirebaseStorage = getStorage\(app\)/);
    });

    it('MediaComposerModal and ChatComposer surface progress, success, failure, and retry states', () => {
      const modal = fs.readFileSync(path.join(ROOT, 'src/features/chat/MediaComposerModal.tsx'), 'utf8');
      const composer = fs.readFileSync(path.join(ROOT, 'src/features/chat/ChatComposer.tsx'), 'utf8');
      assert.match(modal, /uploadSuccess/);
      assert.match(modal, /uploadError/);
      assert.match(modal, /Retry/);
      assert.match(composer, /voiceUploadError/);
      assert.match(composer, /voiceUploadSuccess/);
    });
  });

  describe('Simulated cross-account storage rules evaluation mirror', () => {
    const evalStorageRule = (ctx: {
      authUid: string | null;
      op: 'get' | 'create' | 'update' | 'delete';
      scopeType: 'chat' | 'room';
      scopeId: string;
      ownerUid: string;
      mediaId: string;
      members: string[];
      size?: number;
      contentType?: string;
      fileName?: string;
    }): boolean => {
      if (!ctx.authUid) return false;
      if (ctx.op === 'update') return false;
      const isMember = ctx.members.includes(ctx.authUid);
      if (ctx.op === 'get') {
        return ctx.authUid === ctx.ownerUid || isMember;
      }
      if (ctx.op === 'delete') {
        return ctx.authUid === ctx.ownerUid && isMember;
      }
      // create
      if (ctx.authUid !== ctx.ownerUid || !isMember) return false;
      if (!ctx.size || ctx.size <= 0 || ctx.size > MAX_CHAT_FILE_BYTES) return false;
      const fileCheck = validateChatUploadFile({
        name: ctx.fileName || '',
        size: ctx.size,
        type: ctx.contentType || '',
      });
      return fileCheck.valid;
    };

    it('allows chat members to upload their own file and download each other’s files', () => {
      assert.equal(
        evalStorageRule({
          authUid: 'alice',
          op: 'create',
          scopeType: 'chat',
          scopeId: 'alice_bob',
          ownerUid: 'alice',
          mediaId: 'zm_1',
          members: ['alice', 'bob'],
          size: 1024,
          contentType: 'image/png',
          fileName: 'pic.png',
        }),
        true,
      );
      assert.equal(
        evalStorageRule({
          authUid: 'bob',
          op: 'get',
          scopeType: 'chat',
          scopeId: 'alice_bob',
          ownerUid: 'alice',
          mediaId: 'zm_1',
          members: ['alice', 'bob'],
        }),
        true,
      );
    });

    it('blocks non-members, cross-user uploads, overwrites, and non-owner deletes', () => {
      // Unauthenticated read
      assert.equal(
        evalStorageRule({
          authUid: null,
          op: 'get',
          scopeType: 'chat',
          scopeId: 'alice_bob',
          ownerUid: 'alice',
          mediaId: 'zm_1',
          members: ['alice', 'bob'],
        }),
        false,
      );
      // Outsider read
      assert.equal(
        evalStorageRule({
          authUid: 'eve',
          op: 'get',
          scopeType: 'chat',
          scopeId: 'alice_bob',
          ownerUid: 'alice',
          mediaId: 'zm_1',
          members: ['alice', 'bob'],
        }),
        false,
      );
      // Bob uploading into Alice's path
      assert.equal(
        evalStorageRule({
          authUid: 'bob',
          op: 'create',
          scopeType: 'chat',
          scopeId: 'alice_bob',
          ownerUid: 'alice',
          mediaId: 'zm_2',
          members: ['alice', 'bob'],
          size: 1024,
          contentType: 'application/pdf',
          fileName: 'doc.pdf',
        }),
        false,
      );
      // Even Alice cannot overwrite an existing object
      assert.equal(
        evalStorageRule({
          authUid: 'alice',
          op: 'update',
          scopeType: 'chat',
          scopeId: 'alice_bob',
          ownerUid: 'alice',
          mediaId: 'zm_1',
          members: ['alice', 'bob'],
          size: 1024,
          contentType: 'image/png',
          fileName: 'pic.png',
        }),
        false,
      );
      // Bob cannot delete Alice's file
      assert.equal(
        evalStorageRule({
          authUid: 'bob',
          op: 'delete',
          scopeType: 'chat',
          scopeId: 'alice_bob',
          ownerUid: 'alice',
          mediaId: 'zm_1',
          members: ['alice', 'bob'],
        }),
        false,
      );
      // Alice CAN delete her own file
      assert.equal(
        evalStorageRule({
          authUid: 'alice',
          op: 'delete',
          scopeType: 'chat',
          scopeId: 'alice_bob',
          ownerUid: 'alice',
          mediaId: 'zm_1',
          members: ['alice', 'bob'],
        }),
        true,
      );
    });
  });
});
