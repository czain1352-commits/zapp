import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  CALL_RINGTONE_CATALOG,
  DEFAULT_COMM_SETTINGS,
  formatHourLabel,
  getMessageToneDisplayName,
  getRingtoneDisplayName,
  getVibrationPattern,
  isWithinQuietHours,
  MESSAGE_TONE_CATALOG,
  sanitizeCommSettings,
  VIBRATION_PRESETS,
} from '../commSettingsService';

describe('Call Settings, Message Settings & System Ringtone Engine', () => {
  it('provides 10 unique musical call ringtones, 8 message tones, and 5 vibration presets', () => {
    assert.equal(CALL_RINGTONE_CATALOG.length, 10);
    assert.equal(MESSAGE_TONE_CATALOG.length, 8);
    assert.equal(VIBRATION_PRESETS.length, 5);

    const ringIds = new Set(CALL_RINGTONE_CATALOG.map((r) => r.id));
    const msgIds = new Set(MESSAGE_TONE_CATALOG.map((t) => t.id));
    assert.equal(ringIds.size, 10);
    assert.equal(msgIds.size, 8);
  });

  it('sanitizes out-of-range volumes, invalid ringtone IDs, and malformed custom ringtone URLs', () => {
    const clean = sanitizeCommSettings({
      ringtoneVolume: 250,
      messageVolume: -40,
      systemSoundVolume: 72.6,
      callRingtoneId: 'custom',
      customRingtoneDataUrl: 'javascript:alert(1)',
      directMessageToneId: 'not_real' as never,
      ringTimeoutSec: 99 as never,
      chatFontScale: 'giant' as never,
      quietHoursStart: 30,
      quietHoursEnd: -2,
    });

    assert.equal(clean.ringtoneVolume, 100);
    assert.equal(clean.messageVolume, 0);
    assert.equal(clean.systemSoundVolume, 73);
    assert.equal(clean.callRingtoneId, DEFAULT_COMM_SETTINGS.callRingtoneId);
    assert.equal(clean.customRingtoneDataUrl, '');
    assert.equal(clean.directMessageToneId, DEFAULT_COMM_SETTINGS.directMessageToneId);
    assert.equal(clean.ringTimeoutSec, 45);
    assert.equal(clean.chatFontScale, 'standard');
    assert.equal(clean.quietHoursStart, 23);
    assert.equal(clean.quietHoursEnd, 0);
  });

  it('preserves valid custom audio data URLs and resolves display names cleanly', () => {
    const valid = sanitizeCommSettings({
      callRingtoneId: 'custom',
      customRingtoneName: 'My Morning Tune',
      customRingtoneDataUrl: 'data:audio/mpeg;base64,SUQzAw==',
      directMessageToneId: 'dew_drop',
    });
    assert.equal(valid.callRingtoneId, 'custom');
    assert.equal(getRingtoneDisplayName(valid), 'My Morning Tune');
    assert.equal(getMessageToneDisplayName(valid.directMessageToneId), 'Dew Drop');
  });

  it('evaluates Quiet Hours accurately for both overnight and same-day schedules', () => {
    const overnight = sanitizeCommSettings({
      quietHoursEnabled: true,
      quietHoursStart: 23,
      quietHoursEnd: 7,
    });
    assert.equal(isWithinQuietHours(overnight, new Date(2026, 0, 1, 23, 30)), true);
    assert.equal(isWithinQuietHours(overnight, new Date(2026, 0, 1, 3, 0)), true);
    assert.equal(isWithinQuietHours(overnight, new Date(2026, 0, 1, 7, 0)), false);
    assert.equal(isWithinQuietHours(overnight, new Date(2026, 0, 1, 14, 0)), false);

    const daytime = sanitizeCommSettings({
      quietHoursEnabled: true,
      quietHoursStart: 13,
      quietHoursEnd: 15,
    });
    assert.equal(isWithinQuietHours(daytime, new Date(2026, 0, 1, 13, 15)), true);
    assert.equal(isWithinQuietHours(daytime, new Date(2026, 0, 1, 15, 0)), false);

    const disabled = sanitizeCommSettings({ quietHoursEnabled: false, quietHoursStart: 0, quietHoursEnd: 23 });
    assert.equal(isWithinQuietHours(disabled, new Date(2026, 0, 1, 12, 0)), false);
  });

  it('returns distinct call/message vibration patterns and formats 12-hour labels', () => {
    assert.ok(getVibrationPattern('heartbeat', 'call').length > 2);
    assert.ok(getVibrationPattern('gentle', 'message').length > 0);
    assert.deepEqual(getVibrationPattern('off', 'call'), []);
    assert.deepEqual(getVibrationPattern('off', 'message'), []);

    assert.equal(formatHourLabel(0), '12:00 AM');
    assert.equal(formatHourLabel(7), '7:00 AM');
    assert.equal(formatHourLabel(12), '12:00 PM');
    assert.equal(formatHourLabel(23), '11:00 PM');
  });
});
