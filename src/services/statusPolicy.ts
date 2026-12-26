import {
  AppUser,
  StatusAuthorGroup,
  StatusCropConfig,
  StatusItem,
  StatusPrivacyMode,
  StatusTextStyle,
} from '../models/types';
import {
  BLOCKED_EXTENSIONS,
  BLOCKED_MIME_PREFIXES,
  getFileExtension,
  SAFE_ID_PATTERN,
  SAFE_MEDIA_ID_PATTERN,
  sanitizeMediaFileName,
} from './mediaPolicy';

export const STATUS_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
export const STATUS_MAX_MEDIA_BYTES = 20 * 1024 * 1024; // 20 MB
export const STATUS_MAX_AUDIENCE = 100;
export const STATUS_MAX_INLINE_DATA_URL_LEN = 260_000;
export const STATUS_STORAGE_ROOT = 'zapp-status';
export const STATUS_NOTIFICATION_THROTTLE_MS = 60_000;

export interface StatusGradientPreset {
  id: string;
  label: string;
  css: string;
  textColor: string;
}

export const STATUS_GRADIENTS: StatusGradientPreset[] = [
  {
    id: 'midnight_sapphire',
    label: 'Sapphire',
    css: 'linear-gradient(145deg, #0b132b 0%, #1d3a8a 48%, #38bdf8 100%)',
    textColor: '#ffffff',
  },
  {
    id: 'royal_violet',
    label: 'Royal Violet',
    css: 'linear-gradient(145deg, #1e1038 0%, #6d28d9 52%, #ec4899 100%)',
    textColor: '#ffffff',
  },
  {
    id: 'emerald_aurora',
    label: 'Aurora',
    css: 'linear-gradient(145deg, #052e2b 0%, #0f766e 48%, #34d399 100%)',
    textColor: '#ffffff',
  },
  {
    id: 'sunset_ember',
    label: 'Sunset',
    css: 'linear-gradient(145deg, #450a0a 0%, #ea580c 52%, #facc15 100%)',
    textColor: '#ffffff',
  },
  {
    id: 'ocean_depth',
    label: 'Ocean',
    css: 'linear-gradient(145deg, #082f49 0%, #0284c7 55%, #22d3ee 100%)',
    textColor: '#ffffff',
  },
  {
    id: 'berry_neon',
    label: 'Berry Neon',
    css: 'linear-gradient(145deg, #2e1065 0%, #be185d 52%, #fb7185 100%)',
    textColor: '#ffffff',
  },
  {
    id: 'obsidian_gold',
    label: 'Obsidian Gold',
    css: 'linear-gradient(145deg, #0f172a 0%, #1f2937 52%, #b45309 100%)',
    textColor: '#fef3c7',
  },
  {
    id: 'pearl_sky',
    label: 'Pearl Sky',
    css: 'linear-gradient(145deg, #e0f2fe 0%, #c7d2fe 52%, #fae8ff 100%)',
    textColor: '#0f172a',
  },
];

export const STATUS_TEXT_STYLES: Array<{
  id: StatusTextStyle;
  label: string;
  className: string;
}> = [
  { id: 'bold', label: 'Bold', className: 'font-extrabold tracking-tight' },
  { id: 'italic', label: 'Italic', className: 'font-semibold italic tracking-wide' },
  {
    id: 'neon',
    label: 'Glow',
    className: 'font-extrabold tracking-wide drop-shadow-[0_0_16px_rgba(255,255,255,0.75)]',
  },
  { id: 'serif', label: 'Serif', className: 'font-serif font-bold tracking-normal' },
  { id: 'minimal', label: 'Clean', className: 'font-medium tracking-wide' },
];

export function getStatusGradient(cssOrId?: string): StatusGradientPreset {
  if (!cssOrId) return STATUS_GRADIENTS[0];
  const byId = STATUS_GRADIENTS.find((g) => g.id === cssOrId);
  if (byId) return byId;
  const byCss = STATUS_GRADIENTS.find((g) => g.css === cssOrId);
  if (byCss) return byCss;
  return STATUS_GRADIENTS[0];
}

export function getStatusTextStyleClass(style?: StatusTextStyle): string {
  const match = STATUS_TEXT_STYLES.find((s) => s.id === style);
  return match?.className || STATUS_TEXT_STYLES[0].className;
}

export function buildStatusStoragePath(ownerUid: string, mediaId: string): string {
  if (!SAFE_ID_PATTERN.test(ownerUid)) {
    throw new Error('Invalid owner ID for status media path.');
  }
  if (!SAFE_MEDIA_ID_PATTERN.test(mediaId)) {
    throw new Error('Invalid media ID for status media path.');
  }
  return `${STATUS_STORAGE_ROOT}/${ownerUid}/${mediaId}`;
}

export function isValidStatusStoragePathFormat(pathValue: string, ownerUid: string): boolean {
  if (!pathValue) return true;
  if (!SAFE_ID_PATTERN.test(ownerUid) || pathValue.length > 260) return false;
  const re = new RegExp(`^${STATUS_STORAGE_ROOT}/${ownerUid}/[a-zA-Z0-9_-]{1,64}$`);
  return re.test(pathValue);
}

const ALLOWED_STATUS_IMAGE_MIMES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/avif',
  'image/heic',
  'image/heif',
]);

const ALLOWED_STATUS_VIDEO_MIMES = new Set([
  'video/mp4',
  'video/webm',
  'video/quicktime',
  'video/ogg',
  'video/x-m4v',
]);

const STATUS_EXT_MIME: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.avif': 'image/avif',
  '.heic': 'image/heic',
  '.heif': 'image/heif',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mov': 'video/quicktime',
  '.m4v': 'video/mp4',
  '.ogv': 'video/ogg',
  '.ogg': 'video/ogg',
};

export interface StatusMediaValidationResult {
  valid: boolean;
  kind?: 'photo' | 'video';
  mimeType?: string;
  safeFileName?: string;
  error?: string;
}

export function validateStatusMediaFile(file: {
  name: string;
  type: string;
  size: number;
}): StatusMediaValidationResult {
  if (!file || typeof file.name !== 'string') {
    return { valid: false, error: 'Please select a valid photo or video file.' };
  }
  const safeFileName = sanitizeMediaFileName(file.name, 'status-media');
  const ext = getFileExtension(safeFileName);
  if (ext && BLOCKED_EXTENSIONS.has(ext)) {
    return { valid: false, error: `File type ${ext} is blocked for security.` };
  }
  if (!Number.isFinite(file.size) || file.size <= 0) {
    return { valid: false, error: 'Selected media file is empty.' };
  }
  if (file.size > STATUS_MAX_MEDIA_BYTES) {
    return { valid: false, error: 'Status media must be 20 MB or smaller.' };
  }
  const rawMime = (file.type || '').trim().toLowerCase().split(';')[0];
  if (rawMime && BLOCKED_MIME_PREFIXES.some((prefix) => rawMime.startsWith(prefix))) {
    return { valid: false, error: 'SVG, HTML, script, and executable files are not allowed.' };
  }
  const resolvedMime = rawMime || (ext ? STATUS_EXT_MIME[ext] || '' : '');
  if (ALLOWED_STATUS_IMAGE_MIMES.has(resolvedMime)) {
    return { valid: true, kind: 'photo', mimeType: resolvedMime, safeFileName };
  }
  if (ALLOWED_STATUS_VIDEO_MIMES.has(resolvedMime)) {
    return { valid: true, kind: 'video', mimeType: resolvedMime, safeFileName };
  }
  return {
    valid: false,
    error: 'Only JPG, PNG, WebP, GIF, AVIF, HEIC photos and MP4, WebM, MOV videos are supported.',
  };
}

export function sanitizeCropConfig(crop?: Partial<StatusCropConfig>): StatusCropConfig {
  const clamp = (val: number | undefined, min: number, max: number, fallback: number) => {
    if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
    return Math.round(Math.max(min, Math.min(max, val)) * 100) / 100;
  };
  return {
    x: clamp(crop?.x, 0, 100, 50),
    y: clamp(crop?.y, 0, 100, 50),
    scale: clamp(crop?.scale, 0.5, 3, 1),
  };
}

export function resolveStatusAudienceUids(params: {
  ownerUid: string;
  acceptedFriendUids: string[];
  blockedUids?: Set<string> | string[];
  mode: StatusPrivacyMode;
  excludedUids?: string[];
  allowedUids?: string[];
}): string[] {
  const blocked =
    params.blockedUids instanceof Set
      ? params.blockedUids
      : new Set(params.blockedUids || []);
  const eligible = new Set<string>();
  for (const uid of params.acceptedFriendUids) {
    if (!uid || uid === params.ownerUid || !SAFE_ID_PATTERN.test(uid)) continue;
    if (blocked.has(uid)) continue;
    eligible.add(uid);
  }

  let result: string[] = [];
  if (params.mode === 'contacts') {
    result = Array.from(eligible);
  } else if (params.mode === 'except') {
    const excluded = new Set(params.excludedUids || []);
    result = Array.from(eligible).filter((uid) => !excluded.has(uid));
  } else {
    const allowed = new Set(params.allowedUids || []);
    result = Array.from(eligible).filter((uid) => allowed.has(uid));
  }
  return result.slice(0, STATUS_MAX_AUDIENCE);
}

export function getStatusTimestampMs(status: {
  expiresAtMs?: number;
  expiresAt?: { toMillis?: () => number };
}): number {
  if (typeof status.expiresAtMs === 'number' && Number.isFinite(status.expiresAtMs)) {
    return status.expiresAtMs;
  }
  if (status.expiresAt && typeof status.expiresAt.toMillis === 'function') {
    return status.expiresAt.toMillis();
  }
  return 0;
}

export function getStatusCreatedAtMs(status: {
  createdAtMs?: number;
  createdAt?: { toMillis?: () => number };
}): number {
  if (typeof status.createdAtMs === 'number' && Number.isFinite(status.createdAtMs)) {
    return status.createdAtMs;
  }
  if (status.createdAt && typeof status.createdAt.toMillis === 'function') {
    return status.createdAt.toMillis();
  }
  return 0;
}

export function isStatusExpired(
  status: Pick<StatusItem, 'expiresAt' | 'expiresAtMs'>,
  nowMs = Date.now(),
): boolean {
  const expiresMs = getStatusTimestampMs(status);
  if (expiresMs <= 0) return true;
  return nowMs >= expiresMs;
}

export function canActorViewStatus(params: {
  status: Pick<StatusItem, 'ownerUid' | 'audienceUids' | 'expiresAt' | 'expiresAtMs'>;
  viewerUid: string;
  acceptedFriendUids: Set<string>;
  blockedUids: Set<string>;
  nowMs?: number;
}): boolean {
  const { status, viewerUid, acceptedFriendUids, blockedUids, nowMs = Date.now() } = params;
  if (!viewerUid) return false;
  if (status.ownerUid === viewerUid) return true;
  if (isStatusExpired(status, nowMs)) return false;
  if (blockedUids.has(status.ownerUid)) return false;
  if (!acceptedFriendUids.has(status.ownerUid)) return false;
  return Array.isArray(status.audienceUids) && status.audienceUids.includes(viewerUid);
}

export function groupStatusesByAuthor(params: {
  statuses: StatusItem[];
  currentUser: AppUser;
  usersMap: Record<string, AppUser>;
  seenStatusIds: Set<string>;
  nowMs?: number;
}): { myGroup: StatusAuthorGroup | null; friendGroups: StatusAuthorGroup[] } {
  const { statuses, currentUser, usersMap, seenStatusIds, nowMs = Date.now() } = params;
  const active = statuses.filter((s) => !isStatusExpired(s, nowMs));
  const byOwner = new Map<string, StatusItem[]>();

  for (const item of active) {
    const list = byOwner.get(item.ownerUid) || [];
    list.push(item);
    byOwner.set(item.ownerUid, list);
  }

  let myGroup: StatusAuthorGroup | null = null;
  const friendGroups: StatusAuthorGroup[] = [];

  for (const [ownerUid, items] of byOwner.entries()) {
    const sortedItems = [...items].sort((a, b) => getStatusCreatedAtMs(a) - getStatusCreatedAtMs(b));
    const latestCreatedAtMs = Math.max(...sortedItems.map((s) => getStatusCreatedAtMs(s)), 0);
    const isOwn = ownerUid === currentUser.uid;
    const unseenCount = isOwn
      ? 0
      : sortedItems.filter((item) => !seenStatusIds.has(item.id)).length;
    const author = isOwn
      ? currentUser
      : usersMap[ownerUid] || {
          uid: ownerUid,
          displayName: 'Zapp User',
          username: 'user',
          bio: '',
          photoUrl: '',
        };

    const group: StatusAuthorGroup = {
      ownerUid,
      author,
      items: sortedItems,
      isOwn,
      hasUnseen: unseenCount > 0,
      unseenCount,
      latestCreatedAtMs,
    };

    if (isOwn) {
      myGroup = group;
    } else {
      friendGroups.push(group);
    }
  }

  friendGroups.sort((a, b) => {
    if (a.hasUnseen !== b.hasUnseen) return a.hasUnseen ? -1 : 1;
    return b.latestCreatedAtMs - a.latestCreatedAtMs;
  });

  return { myGroup, friendGroups };
}

export function shouldThrottleStatusNotification(
  throttleMap: Map<string, number>,
  key: string,
  nowMs = Date.now(),
  windowMs = STATUS_NOTIFICATION_THROTTLE_MS,
): boolean {
  const prev = throttleMap.get(key);
  if (prev !== undefined && nowMs - prev < windowMs) {
    return true;
  }
  throttleMap.set(key, nowMs);
  if (throttleMap.size > 200) {
    const cutoff = nowMs - windowMs;
    for (const [k, ts] of throttleMap.entries()) {
      if (ts < cutoff) throttleMap.delete(k);
    }
  }
  return false;
}

export function formatStatusAge(createdAtMs?: number, nowMs = Date.now()): string {
  if (!createdAtMs || !Number.isFinite(createdAtMs)) return 'Just now';
  const diffSec = Math.max(0, Math.floor((nowMs - createdAtMs) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  return `${diffHr}h ago`;
}
