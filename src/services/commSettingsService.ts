export type CallRingtoneId =
  | 'aurora_chimes'
  | 'velvet_harp'
  | 'crystal_rain'
  | 'midnight_piano'
  | 'solar_pulse'
  | 'zen_bamboo'
  | 'golden_hour'
  | 'emerald_wave'
  | 'classic_bell'
  | 'cosmic_drift'
  | 'custom';

export type MessageToneId =
  | 'silk_pop'
  | 'dew_drop'
  | 'glass_note'
  | 'warm_wood'
  | 'velvet_chime'
  | 'spark_ping'
  | 'breeze_bell'
  | 'silent';

export type VibrationPresetId = 'standard' | 'gentle' | 'heartbeat' | 'pulse' | 'off';

export type ChatFontScale = 'compact' | 'standard' | 'comfortable';

export interface CallRingtoneOption {
  id: Exclude<CallRingtoneId, 'custom'>;
  name: string;
  mood: string;
  durationLabel: string;
  accentHex: string;
}

export interface MessageToneOption {
  id: MessageToneId;
  name: string;
  mood: string;
  accentHex: string;
}

export interface VibrationPresetOption {
  id: VibrationPresetId;
  name: string;
  detail: string;
  callPattern: number[];
  messagePattern: number[];
}

export interface CommSettings {
  // Ringtone & System Sound Settings
  callRingtoneId: CallRingtoneId;
  customRingtoneName: string;
  customRingtoneDataUrl: string;
  directMessageToneId: MessageToneId;
  groupMessageToneId: MessageToneId;
  ringtoneVolume: number; // 0..100
  messageVolume: number; // 0..100
  systemSoundVolume: number; // 0..100
  ascendingRingtone: boolean;
  callStatusChimes: boolean;
  outgoingRingbackEnabled: boolean;
  inChatSendSound: boolean;
  callVibration: VibrationPresetId;
  messageVibration: VibrationPresetId;
  quietHoursEnabled: boolean;
  quietHoursStart: number; // 0..23
  quietHoursEnd: number; // 0..23

  // Call Settings
  ringTimeoutSec: 30 | 45 | 60;
  startVideoWithCameraOn: boolean;
  startCallsMuted: boolean;
  hdAudioProcessing: boolean; // Echo cancellation + noise suppression + auto gain
  lowDataCallMode: boolean;

  // Message Settings
  readReceiptsEnabled: boolean;
  typingIndicatorsEnabled: boolean;
  enterToSend: boolean;
  showMessagePreviewInAlerts: boolean;
  autoCompressPhotos: boolean;
  chatFontScale: ChatFontScale;
}

export const CALL_RINGTONE_CATALOG: CallRingtoneOption[] = [
  { id: 'aurora_chimes', name: 'Aurora Chimes', mood: 'Warm Pentatonic Bells', durationLabel: '2.6s', accentHex: '#6366F1' },
  { id: 'velvet_harp', name: 'Velvet Harp', mood: 'Flowing Acoustic Arpeggio', durationLabel: '2.8s', accentHex: '#8B5CF6' },
  { id: 'crystal_rain', name: 'Crystal Rain', mood: 'Sparkling Celesta Drops', durationLabel: '2.4s', accentHex: '#0EA5E9' },
  { id: 'midnight_piano', name: 'Midnight Piano', mood: 'Smooth Electric Chord', durationLabel: '3.0s', accentHex: '#EC4899' },
  { id: 'solar_pulse', name: 'Solar Pulse', mood: 'Upbeat Marimba Rhythm', durationLabel: '2.4s', accentHex: '#F59E0B' },
  { id: 'zen_bamboo', name: 'Zen Garden', mood: 'Calm Singing Bowl', durationLabel: '3.0s', accentHex: '#10B981' },
  { id: 'golden_hour', name: 'Golden Hour', mood: 'Soft Kalimba Melody', durationLabel: '2.8s', accentHex: '#F97316' },
  { id: 'emerald_wave', name: 'Emerald Wave', mood: 'Ambient Shimmer Swell', durationLabel: '3.0s', accentHex: '#14B8A6' },
  { id: 'classic_bell', name: 'Classic Ring', mood: 'Refined Modern Bell', durationLabel: '2.6s', accentHex: '#3B82F6' },
  { id: 'cosmic_drift', name: 'Cosmic Drift', mood: 'Ethereal Floating Fifths', durationLabel: '3.0s', accentHex: '#A855F7' },
];

export const MESSAGE_TONE_CATALOG: MessageToneOption[] = [
  { id: 'silk_pop', name: 'Silk Pop', mood: 'Crisp Organic Bubble', accentHex: '#6366F1' },
  { id: 'dew_drop', name: 'Dew Drop', mood: 'Pure Water Chime', accentHex: '#0EA5E9' },
  { id: 'glass_note', name: 'Glass Note', mood: 'Bright Crystal Sparkle', accentHex: '#8B5CF6' },
  { id: 'warm_wood', name: 'Warm Wood', mood: 'Soft Marimba Tap', accentHex: '#F59E0B' },
  { id: 'velvet_chime', name: 'Velvet Chime', mood: 'Gentle Piano Interval', accentHex: '#EC4899' },
  { id: 'spark_ping', name: 'Spark Ping', mood: 'Energetic Zapp Chime', accentHex: '#10B981' },
  { id: 'breeze_bell', name: 'Breeze Bell', mood: 'Airy Wind Chime', accentHex: '#14B8A6' },
  { id: 'silent', name: 'Silent', mood: 'Visual Alert Only', accentHex: '#64748B' },
];

export const VIBRATION_PRESETS: VibrationPresetOption[] = [
  {
    id: 'standard',
    name: 'Standard',
    detail: 'Balanced double tap',
    callPattern: [280, 140, 280],
    messagePattern: [110, 60, 110],
  },
  {
    id: 'gentle',
    name: 'Gentle',
    detail: 'Soft light pulse',
    callPattern: [140, 180, 140],
    messagePattern: [65],
  },
  {
    id: 'heartbeat',
    name: 'Heartbeat',
    detail: 'Rhythmic double beat',
    callPattern: [110, 80, 220, 320, 110, 80, 220],
    messagePattern: [75, 55, 130],
  },
  {
    id: 'pulse',
    name: 'Alert Pulse',
    detail: 'Crisp triple cadence',
    callPattern: [160, 90, 160, 90, 240],
    messagePattern: [80, 45, 80, 45, 90],
  },
  {
    id: 'off',
    name: 'Off',
    detail: 'No vibration',
    callPattern: [],
    messagePattern: [],
  },
];

export const DEFAULT_COMM_SETTINGS: CommSettings = {
  callRingtoneId: 'aurora_chimes',
  customRingtoneName: '',
  customRingtoneDataUrl: '',
  directMessageToneId: 'silk_pop',
  groupMessageToneId: 'velvet_chime',
  ringtoneVolume: 85,
  messageVolume: 75,
  systemSoundVolume: 70,
  ascendingRingtone: true,
  callStatusChimes: true,
  outgoingRingbackEnabled: true,
  inChatSendSound: true,
  callVibration: 'standard',
  messageVibration: 'gentle',
  quietHoursEnabled: false,
  quietHoursStart: 23,
  quietHoursEnd: 7,

  ringTimeoutSec: 45,
  startVideoWithCameraOn: true,
  startCallsMuted: false,
  hdAudioProcessing: true,
  lowDataCallMode: false,

  readReceiptsEnabled: true,
  typingIndicatorsEnabled: true,
  enterToSend: true,
  showMessagePreviewInAlerts: true,
  autoCompressPhotos: true,
  chatFontScale: 'standard',
};

const STORAGE_KEY = 'zapp_comm_settings_v1';
const SETTINGS_EVENT = 'zapp-comm-settings-changed';
export const MAX_CUSTOM_RINGTONE_BYTES = 1_500_000; // 1.5 MB for reliable local persistence

function clampInt(val: unknown, min: number, max: number, fallback: number): number {
  const num = Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, Math.round(num)));
}

export function sanitizeCommSettings(raw: Partial<CommSettings> | null | undefined): CommSettings {
  const src = raw || {};
  const validRingtoneIds = new Set<string>([
    ...CALL_RINGTONE_CATALOG.map((r) => r.id),
    'custom',
  ]);
  const validToneIds = new Set<string>(MESSAGE_TONE_CATALOG.map((t) => t.id));
  const validVibIds = new Set<string>(VIBRATION_PRESETS.map((v) => v.id));

  const callRingtoneId: CallRingtoneId =
    typeof src.callRingtoneId === 'string' && validRingtoneIds.has(src.callRingtoneId)
      ? (src.callRingtoneId as CallRingtoneId)
      : DEFAULT_COMM_SETTINGS.callRingtoneId;

  const customRingtoneDataUrl =
    typeof src.customRingtoneDataUrl === 'string' &&
    src.customRingtoneDataUrl.startsWith('data:audio/') &&
    src.customRingtoneDataUrl.length <= 2_200_000
      ? src.customRingtoneDataUrl
      : '';

  const effectiveRingtoneId: CallRingtoneId =
    callRingtoneId === 'custom' && !customRingtoneDataUrl
      ? DEFAULT_COMM_SETTINGS.callRingtoneId
      : callRingtoneId;

  const ringTimeoutRaw = Number(src.ringTimeoutSec);
  const ringTimeoutSec: 30 | 45 | 60 =
    ringTimeoutRaw === 30 || ringTimeoutRaw === 45 || ringTimeoutRaw === 60
      ? ringTimeoutRaw
      : DEFAULT_COMM_SETTINGS.ringTimeoutSec;

  const chatFontScale: ChatFontScale =
    src.chatFontScale === 'compact' ||
    src.chatFontScale === 'standard' ||
    src.chatFontScale === 'comfortable'
      ? src.chatFontScale
      : DEFAULT_COMM_SETTINGS.chatFontScale;

  return {
    callRingtoneId: effectiveRingtoneId,
    customRingtoneName:
      typeof src.customRingtoneName === 'string' ? src.customRingtoneName.slice(0, 80) : '',
    customRingtoneDataUrl,
    directMessageToneId:
      typeof src.directMessageToneId === 'string' && validToneIds.has(src.directMessageToneId)
        ? (src.directMessageToneId as MessageToneId)
        : DEFAULT_COMM_SETTINGS.directMessageToneId,
    groupMessageToneId:
      typeof src.groupMessageToneId === 'string' && validToneIds.has(src.groupMessageToneId)
        ? (src.groupMessageToneId as MessageToneId)
        : DEFAULT_COMM_SETTINGS.groupMessageToneId,
    ringtoneVolume: clampInt(src.ringtoneVolume, 0, 100, DEFAULT_COMM_SETTINGS.ringtoneVolume),
    messageVolume: clampInt(src.messageVolume, 0, 100, DEFAULT_COMM_SETTINGS.messageVolume),
    systemSoundVolume: clampInt(
      src.systemSoundVolume,
      0,
      100,
      DEFAULT_COMM_SETTINGS.systemSoundVolume,
    ),
    ascendingRingtone:
      typeof src.ascendingRingtone === 'boolean'
        ? src.ascendingRingtone
        : DEFAULT_COMM_SETTINGS.ascendingRingtone,
    callStatusChimes:
      typeof src.callStatusChimes === 'boolean'
        ? src.callStatusChimes
        : DEFAULT_COMM_SETTINGS.callStatusChimes,
    outgoingRingbackEnabled:
      typeof src.outgoingRingbackEnabled === 'boolean'
        ? src.outgoingRingbackEnabled
        : DEFAULT_COMM_SETTINGS.outgoingRingbackEnabled,
    inChatSendSound:
      typeof src.inChatSendSound === 'boolean'
        ? src.inChatSendSound
        : DEFAULT_COMM_SETTINGS.inChatSendSound,
    callVibration:
      typeof src.callVibration === 'string' && validVibIds.has(src.callVibration)
        ? (src.callVibration as VibrationPresetId)
        : DEFAULT_COMM_SETTINGS.callVibration,
    messageVibration:
      typeof src.messageVibration === 'string' && validVibIds.has(src.messageVibration)
        ? (src.messageVibration as VibrationPresetId)
        : DEFAULT_COMM_SETTINGS.messageVibration,
    quietHoursEnabled:
      typeof src.quietHoursEnabled === 'boolean'
        ? src.quietHoursEnabled
        : DEFAULT_COMM_SETTINGS.quietHoursEnabled,
    quietHoursStart: clampInt(src.quietHoursStart, 0, 23, DEFAULT_COMM_SETTINGS.quietHoursStart),
    quietHoursEnd: clampInt(src.quietHoursEnd, 0, 23, DEFAULT_COMM_SETTINGS.quietHoursEnd),

    ringTimeoutSec,
    startVideoWithCameraOn:
      typeof src.startVideoWithCameraOn === 'boolean'
        ? src.startVideoWithCameraOn
        : DEFAULT_COMM_SETTINGS.startVideoWithCameraOn,
    startCallsMuted:
      typeof src.startCallsMuted === 'boolean'
        ? src.startCallsMuted
        : DEFAULT_COMM_SETTINGS.startCallsMuted,
    hdAudioProcessing:
      typeof src.hdAudioProcessing === 'boolean'
        ? src.hdAudioProcessing
        : DEFAULT_COMM_SETTINGS.hdAudioProcessing,
    lowDataCallMode:
      typeof src.lowDataCallMode === 'boolean'
        ? src.lowDataCallMode
        : DEFAULT_COMM_SETTINGS.lowDataCallMode,

    readReceiptsEnabled:
      typeof src.readReceiptsEnabled === 'boolean'
        ? src.readReceiptsEnabled
        : DEFAULT_COMM_SETTINGS.readReceiptsEnabled,
    typingIndicatorsEnabled:
      typeof src.typingIndicatorsEnabled === 'boolean'
        ? src.typingIndicatorsEnabled
        : DEFAULT_COMM_SETTINGS.typingIndicatorsEnabled,
    enterToSend:
      typeof src.enterToSend === 'boolean'
        ? src.enterToSend
        : DEFAULT_COMM_SETTINGS.enterToSend,
    showMessagePreviewInAlerts:
      typeof src.showMessagePreviewInAlerts === 'boolean'
        ? src.showMessagePreviewInAlerts
        : DEFAULT_COMM_SETTINGS.showMessagePreviewInAlerts,
    autoCompressPhotos:
      typeof src.autoCompressPhotos === 'boolean'
        ? src.autoCompressPhotos
        : DEFAULT_COMM_SETTINGS.autoCompressPhotos,
    chatFontScale,
  };
}

export function loadCommSettings(): CommSettings {
  try {
    if (typeof localStorage === 'undefined') return DEFAULT_COMM_SETTINGS;
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_COMM_SETTINGS;
    return sanitizeCommSettings(JSON.parse(raw) as Partial<CommSettings>);
  } catch {
    return DEFAULT_COMM_SETTINGS;
  }
}

export function applyChatFontScaleToDom(scale: ChatFontScale): void {
  if (typeof document === 'undefined') return;
  const px = scale === 'compact' ? '13px' : scale === 'comfortable' ? '16px' : '14px';
  document.documentElement.style.setProperty('--zapp-chat-font-size', px);
}

export function saveCommSettings(patch: Partial<CommSettings>): CommSettings {
  let next = sanitizeCommSettings({ ...loadCommSettings(), ...patch });
  applyChatFontScaleToDom(next.chatFontScale);
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    }
  } catch {
    // If localStorage quota is tight due to a large custom ringtone, retry without it so other settings still persist
    if (next.customRingtoneDataUrl) {
      next = sanitizeCommSettings({
        ...next,
        callRingtoneId:
          next.callRingtoneId === 'custom'
            ? DEFAULT_COMM_SETTINGS.callRingtoneId
            : next.callRingtoneId,
        customRingtoneName: '',
        customRingtoneDataUrl: '',
      });
      try {
        if (typeof localStorage !== 'undefined') {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
        }
      } catch {
        // Storage unavailable
      }
    }
  }
  try {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(SETTINGS_EVENT, { detail: next }));
    }
  } catch {
    // Ignore restricted event dispatch
  }
  return next;
}

export function resetCommSettings(): CommSettings {
  return saveCommSettings({ ...DEFAULT_COMM_SETTINGS });
}

export function subscribeCommSettings(onChange: (settings: CommSettings) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = () => onChange(loadCommSettings());
  window.addEventListener(SETTINGS_EVENT, handler);
  window.addEventListener('storage', handler);
  return () => {
    window.removeEventListener(SETTINGS_EVENT, handler);
    window.removeEventListener('storage', handler);
  };
}

/**
 * Checks whether the current hour falls inside the user's Quiet Hours window.
 * Supports overnight windows (e.g. 23:00 -> 07:00) and same-day windows (e.g. 13:00 -> 15:00).
 */
export function isWithinQuietHours(settings: CommSettings, now: Date = new Date()): boolean {
  if (!settings.quietHoursEnabled) return false;
  const hour = now.getHours();
  const start = settings.quietHoursStart;
  const end = settings.quietHoursEnd;
  if (start === end) return false;
  if (start < end) {
    return hour >= start && hour < end;
  }
  // Overnight wrap (e.g. 23 -> 7)
  return hour >= start || hour < end;
}

export function getVibrationPattern(
  presetId: VibrationPresetId,
  channel: 'call' | 'message',
): number[] {
  const preset = VIBRATION_PRESETS.find((p) => p.id === presetId) || VIBRATION_PRESETS[0];
  return channel === 'call' ? preset.callPattern : preset.messagePattern;
}

export function getRingtoneDisplayName(settings: CommSettings): string {
  if (settings.callRingtoneId === 'custom' && settings.customRingtoneName) {
    return settings.customRingtoneName;
  }
  return (
    CALL_RINGTONE_CATALOG.find((r) => r.id === settings.callRingtoneId)?.name || 'Aurora Chimes'
  );
}

export function getMessageToneDisplayName(toneId: MessageToneId): string {
  return MESSAGE_TONE_CATALOG.find((t) => t.id === toneId)?.name || 'Silk Pop';
}

export function formatHourLabel(hour: number): string {
  const h = ((hour % 24) + 24) % 24;
  const suffix = h >= 12 ? 'PM' : 'AM';
  const display = h % 12 === 0 ? 12 : h % 12;
  return `${display}:00 ${suffix}`;
}

const AUDIO_EXT_TO_MIME: Record<string, string> = {
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.m4a': 'audio/mp4',
  '.ogg': 'audio/ogg',
  '.aac': 'audio/aac',
  '.flac': 'audio/flac',
  '.opus': 'audio/opus',
  '.webm': 'audio/webm',
};

export function resolveRingtoneAudioMime(file: { name: string; type: string }): string | null {
  const mime = (file.type || '').split(';')[0].trim().toLowerCase();
  if (mime.startsWith('audio/')) return mime;
  const dotIdx = file.name.lastIndexOf('.');
  const ext = dotIdx >= 0 ? file.name.slice(dotIdx).toLowerCase() : '';
  return AUDIO_EXT_TO_MIME[ext] || null;
}

export async function readCustomRingtoneFile(
  file: File,
): Promise<{ name: string; dataUrl: string }> {
  const resolvedMime = resolveRingtoneAudioMime(file);
  if (!resolvedMime) {
    throw new Error('Please choose an audio file (MP3, WAV, M4A, or OGG).');
  }
  if (file.size <= 0) {
    throw new Error('Selected audio file is empty.');
  }
  if (file.size > MAX_CUSTOM_RINGTONE_BYTES) {
    throw new Error('Custom ringtones must be 1.5 MB or smaller.');
  }
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result !== 'string') {
        reject(new Error('Could not read audio file.'));
        return;
      }
      if (reader.result.startsWith('data:audio/')) {
        resolve(reader.result);
        return;
      }
      const b64Idx = reader.result.indexOf(';base64,');
      if (b64Idx !== -1) {
        resolve(`data:${resolvedMime}${reader.result.slice(b64Idx)}`);
        return;
      }
      reject(new Error('Could not read audio file.'));
    };
    reader.onerror = () => reject(new Error('Could not read audio file.'));
    reader.readAsDataURL(file);
  });
  const cleanName = file.name.replace(/\.[^.]+$/, '').slice(0, 60) || 'Custom Ringtone';
  return { name: cleanName, dataUrl };
}
