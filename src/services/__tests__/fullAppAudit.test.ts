import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createNotificationEventDeduper } from '../notificationService';
import { findRtcSenderByKind } from '../rtcConfig';
import {
  clampMediaDimension,
  clampMediaDurationSec,
  inferAttachmentKind,
  safeThumbnailDataUrl,
} from '../chatMediaService';
import {
  DEFAULT_COMM_SETTINGS,
  loadCommSettings,
  resolveRingtoneAudioMime,
  saveCommSettings,
} from '../commSettingsService';
import { downsampleWaveform } from '../../features/chat/VoiceRecorderBar';

describe('Full App Audit Regression Tests', () => {
  describe('Notification event deduplication', () => {
    it('blocks duplicate delivery within the dedupe window and allows after expiry', () => {
      const shouldProcess = createNotificationEventDeduper(1500);
      assert.equal(shouldProcess('call-1:accept', 10_000), true);
      assert.equal(shouldProcess('call-1:accept', 10_200), false);
      assert.equal(shouldProcess('call-1:decline', 10_300), true);
      assert.equal(shouldProcess('call-1:accept', 11_501), true);
    });
  });

  describe('WebRTC kind-safe sender lookup', () => {
    it('does not confuse a stopped audio sender (track: null) for a video sender', () => {
      const audioSender = { track: null } as unknown as RTCRtpSender;
      const videoSender = { track: null } as unknown as RTCRtpSender;
      const fakePc = {
        getTransceivers: () => [
          { sender: audioSender, receiver: { track: { kind: 'audio' } } },
          { sender: videoSender, receiver: { track: { kind: 'video' } } },
        ],
        getSenders: () => [audioSender, videoSender],
      } as unknown as RTCPeerConnection;

      assert.equal(findRtcSenderByKind(fakePc, 'video'), videoSender);
      assert.equal(findRtcSenderByKind(fakePc, 'audio'), audioSender);
    });

    it('falls back to getSenders when transceivers are unavailable', () => {
      const videoSender = { track: { kind: 'video' } } as unknown as RTCRtpSender;
      const audioSender = { track: { kind: 'audio' } } as unknown as RTCRtpSender;
      const fakePc = {
        getSenders: () => [audioSender, videoSender],
      } as unknown as RTCPeerConnection;

      assert.equal(findRtcSenderByKind(fakePc, 'video'), videoSender);
      assert.equal(findRtcSenderByKind(fakePc, 'audio'), audioSender);
    });
  });

  describe('Chat media helpers & schema safety', () => {
    it('infers attachment kinds safely including filenames without extensions', () => {
      assert.equal(inferAttachmentKind('', 'README'), 'file');
      assert.equal(inferAttachmentKind('image/jpeg', 'photo'), 'image');
      assert.equal(inferAttachmentKind('', 'clip.MP4'), 'video');
      assert.equal(inferAttachmentKind('', 'voice.m4a'), 'audio');
      assert.equal(inferAttachmentKind('application/json', 'export.json'), 'file');
    });

    it('never returns truncated corrupted base64 thumbnails', () => {
      const valid = 'data:image/jpeg;base64,abc123';
      assert.equal(safeThumbnailDataUrl(valid, 100), valid);
      const oversized = `data:image/jpeg;base64,${'A'.repeat(200)}`;
      assert.equal(safeThumbnailDataUrl(oversized, 100), '');
      assert.equal(safeThumbnailDataUrl('not-a-data-url', 100), '');
    });

    it('clamps dimensions and durations within Firestore rule limits', () => {
      assert.equal(clampMediaDimension(0), 640);
      assert.equal(clampMediaDimension(0.2), 1);
      assert.equal(clampMediaDimension(25000), 16384);
      assert.equal(clampMediaDimension(1920.4), 1920);
      assert.equal(clampMediaDurationSec(-5), 0);
      assert.equal(clampMediaDurationSec(99999), 7200);
      assert.equal(clampMediaDurationSec(42.6), 43);
    });
  });

  describe('Ringtone MIME resolution & localStorage quota recovery', () => {
    it('resolves audio MIME from filename extension when browser leaves type empty', () => {
      assert.equal(resolveRingtoneAudioMime({ type: '', name: 'bell.mp3' }), 'audio/mpeg');
      assert.equal(resolveRingtoneAudioMime({ type: '', name: 'tone.M4A' }), 'audio/mp4');
      assert.equal(resolveRingtoneAudioMime({ type: '', name: 'chime.ogg' }), 'audio/ogg');
      assert.equal(resolveRingtoneAudioMime({ type: 'audio/wav', name: 'clip.wav' }), 'audio/wav');
      assert.equal(resolveRingtoneAudioMime({ type: 'application/pdf', name: 'doc.pdf' }), null);
    });

    it('recovers from QuotaExceededError by persisting settings without oversized ringtone data', () => {
      const store = new Map<string, string>();
      const originalStorage = globalThis.localStorage;
      const mockStorage = {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => {
          if (v.length > 1500) {
            throw new Error('QuotaExceededError');
          }
          store.set(k, v);
        },
        removeItem: (k: string) => store.delete(k),
        clear: () => store.clear(),
        key: () => null,
        length: 0,
      } as unknown as Storage;

      Object.defineProperty(globalThis, 'localStorage', {
        value: mockStorage,
        configurable: true,
      });

      try {
        const saved = saveCommSettings({
          ...DEFAULT_COMM_SETTINGS,
          enterToSend: false,
          customRingtoneName: 'huge.mp3',
          customRingtoneDataUrl: `data:audio/mpeg;base64,${'A'.repeat(2000)}`,
        });
        assert.equal(saved.enterToSend, false);
        assert.equal(saved.customRingtoneDataUrl, '');
        const reloaded = loadCommSettings();
        assert.equal(reloaded.enterToSend, false);
        assert.equal(reloaded.customRingtoneDataUrl, '');
      } finally {
        Object.defineProperty(globalThis, 'localStorage', {
          value: originalStorage,
          configurable: true,
        });
      }
    });
  });

  describe('Voice waveform downsampling', () => {
    it('returns exact bar count within 12..100 for both populated and empty samples', () => {
      const emptyWave = downsampleWaveform([], 30);
      assert.equal(emptyWave.length, 30);
      assert.equal(emptyWave.every((n) => n >= 12 && n <= 100), true);

      const sampled = downsampleWaveform([0, 5, 50, 140, 80, 200, 10, 60], 16);
      assert.equal(sampled.length, 16);
      assert.equal(sampled.every((n) => n >= 12 && n <= 100), true);
    });
  });
});
