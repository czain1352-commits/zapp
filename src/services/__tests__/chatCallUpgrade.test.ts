import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  CALL_STALE_THRESHOLDS,
  evaluateCallStartEligibility,
  findFreshIncomingCall,
  findStaleDirectCalls,
  isCallTerminalStatus,
  isDirectCallStale,
  resolveActiveDirectCallState,
} from '../callStateManager';
import {
  formatZappTextPreview,
  isZappEmojiOnlyMessage,
  parseZappEmojiSegments,
  ZAPP_EMOJI_CATEGORIES,
  ZAPP_EMOJIS,
} from '../../features/chat/zappEmojis';
import {
  ZAPP_BUILTIN_STICKERS,
  ZAPP_STICKER_PACKS,
} from '../../features/chat/zappStickers';
import {
  formatFileSize,
  formatMediaDuration,
  inferAttachmentKind,
  MAX_CHAT_FILE_BYTES,
  validateChatUploadFile,
} from '../chatMediaService';
import { buildRichMessagePreview } from '../chatService';
import { DirectCall, DirectCallStatus } from '../../models/types';

function makeDirectCall(
  overrides: Partial<DirectCall> & {
    id: string;
    status: DirectCallStatus;
    createdMs?: number;
    updatedMs?: number;
  },
): DirectCall {
  const { createdMs, updatedMs, ...rest } = overrides;
  return {
    chatId: 'u1_u2',
    callerUid: 'u1',
    calleeUid: 'u2',
    members: ['u1', 'u2'],
    callType: 'voice',
    callerMuted: false,
    calleeMuted: false,
    callerVideo: false,
    calleeVideo: false,
    durationSec: 0,
    endedByUid: '',
    createdAt: createdMs ? ({ toMillis: () => createdMs } as DirectCall['createdAt']) : undefined,
    updatedAt: updatedMs ? ({ toMillis: () => updatedMs } as DirectCall['updatedAt']) : undefined,
    ...rest,
  };
}

describe('Call State Manager (fixes false "You are already on a call." bug)', () => {
  const now = 1_750_000_000_000;

  it('allows starting a call immediately when user is idle', () => {
    const res = evaluateCallStartEligibility({
      isStartingCall: false,
      activeCallId: null,
      activeCallDoc: null,
      directCalls: [],
      hasLiveController: false,
      liveControllerCallId: null,
      nowMs: now,
    });
    assert.equal(res.allowed, true);
    assert.equal(res.shouldResetStale, false);
    assert.equal(res.reason, undefined);
  });

  it('does NOT falsely say "You are already on a call." when activeCallId points to a missing/ghost doc', () => {
    const res = evaluateCallStartEligibility({
      isStartingCall: false,
      activeCallId: 'dc_ghost_123',
      activeCallDoc: null,
      directCalls: [],
      hasLiveController: false,
      liveControllerCallId: null,
      nowMs: now,
    });
    assert.equal(res.allowed, true);
    assert.equal(res.shouldResetStale, true);
  });

  it('allows immediate redial right after any terminal call status', () => {
    const terminalStatuses: DirectCallStatus[] = ['ended', 'declined', 'missed', 'busy', 'failed'];
    for (const status of terminalStatuses) {
      assert.equal(isCallTerminalStatus(status), true);
      const call = makeDirectCall({
        id: `dc_${now - 2000}_a`,
        status,
        createdMs: now - 2000,
        updatedMs: now - 500,
      });
      const res = evaluateCallStartEligibility({
        isStartingCall: false,
        activeCallId: call.id,
        activeCallDoc: call,
        directCalls: [call],
        hasLiveController: false,
        liveControllerCallId: null,
        nowMs: now,
      });
      assert.equal(res.allowed, true);
      assert.equal(res.shouldResetStale, true);
      assert.equal(res.staleCallToClose, null);
    }
  });

  it('clears stale ringing call (>45s) and allows starting a new call', () => {
    const staleRing = makeDirectCall({
      id: `dc_${now - 60_000}_ring`,
      status: 'ringing',
      createdMs: now - 60_000,
      updatedMs: now - 60_000,
    });
    const staleCheck = isDirectCallStale(staleRing, { nowMs: now, hasLiveController: false });
    assert.equal(staleCheck.stale, true);
    assert.equal(staleCheck.reason, 'ring_expired');
    assert.equal(staleCheck.suggestedNextStatus, 'missed');

    const res = evaluateCallStartEligibility({
      isStartingCall: false,
      activeCallId: staleRing.id,
      activeCallDoc: staleRing,
      directCalls: [staleRing],
      hasLiveController: false,
      liveControllerCallId: null,
      nowMs: now,
    });
    assert.equal(res.allowed, true);
    assert.equal(res.shouldResetStale, true);
    assert.equal(res.staleCallToClose?.id, staleRing.id);
  });

  it('clears orphaned connected call without live WebRTC controller (>35s) and allows redial', () => {
    const orphaned = makeDirectCall({
      id: `dc_${now - 90_000}_orphan`,
      status: 'connected',
      createdMs: now - 90_000,
      updatedMs: now - 50_000,
    });
    const staleCheck = isDirectCallStale(orphaned, {
      nowMs: now,
      hasLiveController: false,
      liveControllerCallId: null,
    });
    assert.equal(staleCheck.stale, true);
    assert.equal(staleCheck.reason, 'orphaned_session');
    assert.equal(staleCheck.suggestedNextStatus, 'ended');

    const cleanup = findStaleDirectCalls([orphaned], 'u1', null, false, now);
    assert.equal(cleanup.length, 1);
    assert.equal(cleanup[0].nextStatus, 'ended');

    const res = evaluateCallStartEligibility({
      isStartingCall: false,
      activeCallId: orphaned.id,
      activeCallDoc: orphaned,
      directCalls: [orphaned],
      hasLiveController: false,
      liveControllerCallId: null,
      nowMs: now,
    });
    assert.equal(res.allowed, true);
    assert.equal(res.shouldResetStale, true);
  });

  it('resets when connection state is failed/closed without live controller', () => {
    const call = makeDirectCall({
      id: `dc_${now - 5000}_drop`,
      status: 'connected',
      createdMs: now - 5000,
      updatedMs: now - 5000,
    });
    const resolved = resolveActiveDirectCallState({
      activeCallId: call.id,
      activeCallDoc: call,
      directCalls: [call],
      hasLiveController: false,
      connState: 'failed',
      nowMs: now,
    });
    assert.equal(resolved.isTrulyActive, false);
    assert.equal(resolved.needsReset, true);
    assert.equal(resolved.reason, 'disconnected');
  });

  it('blocks duplicate call initiation while genuinely connected with live controller', () => {
    const active = makeDirectCall({
      id: `dc_${now - 180_000}_live`,
      status: 'connected',
      createdMs: now - 180_000,
      updatedMs: now - 170_000,
    });
    const staleCheck = isDirectCallStale(active, {
      nowMs: now,
      hasLiveController: true,
      liveControllerCallId: active.id,
    });
    assert.equal(staleCheck.stale, false);

    const res = evaluateCallStartEligibility({
      isStartingCall: false,
      activeCallId: active.id,
      activeCallDoc: active,
      directCalls: [active],
      hasLiveController: true,
      liveControllerCallId: active.id,
      connState: 'connected',
      nowMs: now,
    });
    assert.equal(res.allowed, false);
    assert.equal(res.reason, 'You are already on a call.');
  });

  it('blocks duplicate rapid taps while a call start is already in flight', () => {
    const res = evaluateCallStartEligibility({
      isStartingCall: true,
      activeCallId: null,
      activeCallDoc: null,
      directCalls: [],
      hasLiveController: false,
      nowMs: now,
    });
    assert.equal(res.allowed, false);
  });

  it('findFreshIncomingCall ignores expired rings and returns fresh incoming rings', () => {
    const expired = makeDirectCall({
      id: `dc_${now - (CALL_STALE_THRESHOLDS.RINGING_MAX_AGE_MS + 5000)}_old`,
      status: 'ringing',
      calleeUid: 'u2',
      createdMs: now - (CALL_STALE_THRESHOLDS.RINGING_MAX_AGE_MS + 5000),
    });
    const fresh = makeDirectCall({
      id: `dc_${now - 4000}_new`,
      status: 'ringing',
      calleeUid: 'u2',
      createdMs: now - 4000,
    });
    assert.equal(findFreshIncomingCall([expired], 'u2', now), null);
    assert.equal(findFreshIncomingCall([expired, fresh], 'u2', now)?.id, fresh.id);
  });
});

describe('Zapp Custom Emojis & Stickers', () => {
  it('provides original custom emoji catalog with unique IDs and valid categories', () => {
    const catIds = new Set(ZAPP_EMOJI_CATEGORIES.map((c) => c.id));
    const seenIds = new Set<string>();
    assert.ok(ZAPP_EMOJIS.length >= 40);
    for (const emoji of ZAPP_EMOJIS) {
      assert.equal(seenIds.has(emoji.id), false);
      seenIds.add(emoji.id);
      assert.equal(catIds.has(emoji.category), true);
      assert.equal(emoji.token, `:z_${emoji.id}:`);
    }
  });

  it('parses mixed text & custom Zapp emoji tokens and preserves unknown tokens', () => {
    const segments = parseZappEmojiSegments('Hey :z_bolt: welcome :z_unknown: :z_heart:!');
    assert.equal(segments.length, 5);
    assert.deepEqual(segments[0], { type: 'text', value: 'Hey ' });
    assert.equal(segments[1].type, 'emoji');
    if (segments[1].type === 'emoji') assert.equal(segments[1].emoji.id, 'bolt');
    assert.deepEqual(segments[2], { type: 'text', value: ' welcome :z_unknown: ' });
    assert.equal(segments[3].type, 'emoji');
    if (segments[3].type === 'emoji') assert.equal(segments[3].emoji.id, 'heart');
    assert.deepEqual(segments[4], { type: 'text', value: '!' });
  });

  it('detects 1-3 emoji-only messages and formats thread previews', () => {
    assert.equal(isZappEmojiOnlyMessage(':z_bolt:'), true);
    assert.equal(isZappEmojiOnlyMessage(':z_bolt: :z_fire: :z_heart:'), true);
    assert.equal(isZappEmojiOnlyMessage(':z_bolt::z_fire::z_heart::z_laugh:'), false);
    assert.equal(isZappEmojiOnlyMessage('Hi :z_bolt:'), false);
    assert.equal(isZappEmojiOnlyMessage(''), false);

    assert.equal(formatZappTextPreview('Let us go :z_rocket: :z_fire:'), 'Let us go 🚀 🔥');
    assert.equal(formatZappTextPreview('Keep :z_fake_token: untouched'), 'Keep :z_fake_token: untouched');
  });

  it('provides built-in sticker packs with unique sticker IDs', () => {
    const packIds = new Set(ZAPP_STICKER_PACKS.map((p) => p.id));
    const seen = new Set<string>();
    assert.equal(ZAPP_STICKER_PACKS.length, 4);
    assert.equal(ZAPP_BUILTIN_STICKERS.length, 20);
    for (const s of ZAPP_BUILTIN_STICKERS) {
      assert.equal(seen.has(s.id), false);
      seen.add(s.id);
      assert.equal(packIds.has(s.packId), true);
    }
  });
});

describe('Chat Media Validation & Rich Previews', () => {
  it('validates allowed safe files and blocks dangerous or oversized uploads', () => {
    assert.equal(validateChatUploadFile({ name: 'report.pdf', size: 120_000, type: 'application/pdf' }).valid, true);
    assert.equal(validateChatUploadFile({ name: 'photo.png', size: 500_000, type: 'image/png' }).valid, true);
    assert.equal(validateChatUploadFile({ name: 'clip.mp4', size: 4_000_000, type: 'video/mp4' }).valid, true);
    assert.equal(validateChatUploadFile({ name: 'song.mp3', size: 2_500_000, type: 'audio/mpeg' }).valid, true);
    assert.equal(
      validateChatUploadFile({
        name: 'notes.docx',
        size: 48_000,
        type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      }).valid,
      true,
    );

    assert.equal(validateChatUploadFile({ name: 'empty.pdf', size: 0, type: 'application/pdf' }).valid, false);
    assert.equal(validateChatUploadFile({ name: 'huge.mp4', size: MAX_CHAT_FILE_BYTES + 1, type: 'video/mp4' }).valid, false);
    assert.equal(validateChatUploadFile({ name: 'malware.exe', size: 1024, type: 'application/octet-stream' }).valid, false);
    assert.equal(validateChatUploadFile({ name: 'xss.html', size: 512, type: 'text/html' }).valid, false);
    assert.equal(validateChatUploadFile({ name: 'vector.svg', size: 512, type: 'image/svg+xml' }).valid, false);
    assert.equal(validateChatUploadFile({ name: 'script.js', size: 512, type: 'application/javascript' }).valid, false);
  });

  it('infers attachment kinds and formats sizes & durations', () => {
    assert.equal(inferAttachmentKind('image/jpeg', 'a.jpg'), 'image');
    assert.equal(inferAttachmentKind('video/mp4', 'a.mp4'), 'video');
    assert.equal(inferAttachmentKind('audio/webm', 'voice.webm'), 'audio');
    assert.equal(inferAttachmentKind('application/pdf', 'doc.pdf'), 'file');
    assert.equal(inferAttachmentKind('', 'track.mp3'), 'audio');

    assert.equal(formatFileSize(0), '0 B');
    assert.equal(formatFileSize(512), '512 B');
    assert.equal(formatFileSize(2048), '2.0 KB');
    assert.equal(formatFileSize(3 * 1024 * 1024), '3.0 MB');

    assert.equal(formatMediaDuration(0), '0:00');
    assert.equal(formatMediaDuration(7), '0:07');
    assert.equal(formatMediaDuration(125), '2:05');
  });

  it('builds rich message previews for voice, stickers, photos, videos, audio, and files', () => {
    assert.equal(
      buildRichMessagePreview({
        messageType: 'voice',
        voiceMeta: { mediaId: 'zm_1', mimeType: 'audio/webm', size: 12000, durationSec: 14, waveform: [10, 40] },
      }),
      '🎤 Voice message (0:14)',
    );

    assert.equal(
      buildRichMessagePreview({
        messageType: 'sticker',
        stickerMeta: { stickerId: 'zappy_hi', packId: 'zappy', label: 'Hey!', isCustom: false },
      }),
      '✨ Sticker · Hey!',
    );

    assert.equal(
      buildRichMessagePreview({
        messageType: 'media',
        caption: 'Sunset :z_fire:',
        attachments: [
          { mediaId: 'zm_a', kind: 'image', fileName: '1.jpg', mimeType: 'image/jpeg', size: 1000 },
          { mediaId: 'zm_b', kind: 'image', fileName: '2.jpg', mimeType: 'image/jpeg', size: 1000 },
        ],
      }),
      '📷 2 Photos · Sunset 🔥',
    );

    assert.equal(
      buildRichMessagePreview({
        messageType: 'file',
        attachments: [
          { mediaId: 'zm_c', kind: 'file', fileName: 'Invoice.pdf', mimeType: 'application/pdf', size: 5000 },
        ],
      }),
      '📎 Invoice.pdf',
    );
  });
});
