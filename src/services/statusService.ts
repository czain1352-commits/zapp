import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { deleteObject, getBlob, ref, uploadBytesResumable } from 'firebase/storage';
import { COLLECTIONS } from '../core/constants';
import { db, storage } from '../core/firebase';
import {
  AppUser,
  StatusCropConfig,
  StatusInteraction,
  StatusItem,
  StatusPrivacyMode,
  StatusPrivacySettings,
  StatusStorageBackend,
  StatusTextStyle,
  StatusType,
  StatusViewRecord,
} from '../models/types';
import { compressImageSmart } from './chatMediaService';
import { getOrCreateDirectChat, sendDirectMessage } from './chatService';
import { createMediaId } from './mediaPolicy';
import { dispatchCrossDeviceNotification } from './notificationService';
import {
  buildStatusStoragePath,
  getStatusCreatedAtMs,
  getStatusTimestampMs,
  isStatusExpired,
  resolveStatusAudienceUids,
  sanitizeCropConfig,
  shouldThrottleStatusNotification,
  STATUS_MAX_INLINE_DATA_URL_LEN,
  STATUS_TTL_MS,
  validateStatusMediaFile,
} from './statusPolicy';

const SEEN_STORAGE_KEY = 'zapp_status_seen_v1';
const reactionNotifThrottle = new Map<string, number>();
const mediaBlobUrlCache = new Map<string, string>();
const MAX_CACHED_MEDIA_URLS = 40;

export function createStatusId(): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 14)
      : Math.random().toString(36).slice(2, 12);
  return `st_${Date.now().toString(36)}_${rand}`;
}

function hydrateStatusDoc(id: string, raw: Record<string, unknown>): StatusItem {
  const createdAt = raw.createdAt as Timestamp | undefined;
  const expiresAt = raw.expiresAt as Timestamp | undefined;
  return {
    id,
    ownerUid: String(raw.ownerUid || ''),
    type: (raw.type as StatusType) || 'text',
    caption: String(raw.caption || ''),
    text: String(raw.text || ''),
    textStyle: (raw.textStyle as StatusTextStyle) || 'bold',
    background: String(raw.background || ''),
    emojiId: String(raw.emojiId || ''),
    stickerId: String(raw.stickerId || ''),
    stickerLabel: String(raw.stickerLabel || ''),
    overlayEmojiIds: Array.isArray(raw.overlayEmojiIds) ? raw.overlayEmojiIds.map(String) : [],
    overlayStickerIds: Array.isArray(raw.overlayStickerIds) ? raw.overlayStickerIds.map(String) : [],
    mediaStoragePath: String(raw.mediaStoragePath || ''),
    mediaMimeType: String(raw.mediaMimeType || ''),
    mediaFileName: String(raw.mediaFileName || ''),
    mediaSizeBytes: Number(raw.mediaSizeBytes || 0),
    mediaDurationSec: Number(raw.mediaDurationSec || 0),
    inlineDataUrl: String(raw.inlineDataUrl || ''),
    storageBackend: (raw.storageBackend as StatusStorageBackend) || 'none',
    cropX: Number.isFinite(Number(raw.cropX)) ? Number(raw.cropX) : 50,
    cropY: Number.isFinite(Number(raw.cropY)) ? Number(raw.cropY) : 50,
    cropScale: Number.isFinite(Number(raw.cropScale)) ? Number(raw.cropScale) : 1,
    privacyMode: (raw.privacyMode as StatusPrivacyMode) || 'contacts',
    audienceUids: Array.isArray(raw.audienceUids) ? raw.audienceUids.map(String) : [],
    createdAt,
    expiresAt,
    createdAtMs: getStatusCreatedAtMs({ createdAt }),
    expiresAtMs: getStatusTimestampMs({ expiresAt }),
  };
}

// -----------------------------------------------------------------------------
// Local Seen Status Cache
// -----------------------------------------------------------------------------
export function loadSeenStatusIds(): Set<string> {
  try {
    if (typeof localStorage === 'undefined') return new Set();
    const raw = localStorage.getItem(SEEN_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.filter((v): v is string => typeof v === 'string').slice(-300));
  } catch {
    return new Set();
  }
}

export function markStatusSeenLocal(statusId: string): Set<string> {
  const current = loadSeenStatusIds();
  if (!statusId || current.has(statusId)) return current;
  current.add(statusId);
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(SEEN_STORAGE_KEY, JSON.stringify(Array.from(current).slice(-300)));
    }
  } catch {
    // Ignore restricted storage
  }
  return current;
}

// -----------------------------------------------------------------------------
// Privacy Settings (users/{uid}/privacy/status)
// -----------------------------------------------------------------------------
export async function loadStatusPrivacy(uid: string): Promise<StatusPrivacySettings> {
  const fallback: StatusPrivacySettings = {
    mode: 'contacts',
    excludedUids: [],
    allowedUids: [],
  };
  if (!uid) return fallback;
  try {
    const snap = await getDoc(doc(db, COLLECTIONS.USERS, uid, COLLECTIONS.PRIVACY, COLLECTIONS.STATUS));
    if (!snap.exists()) return fallback;
    const data = snap.data();
    return {
      mode: (data.mode as StatusPrivacyMode) || 'contacts',
      excludedUids: Array.isArray(data.excludedUids) ? data.excludedUids.map(String) : [],
      allowedUids: Array.isArray(data.allowedUids) ? data.allowedUids.map(String) : [],
      updatedAt: data.updatedAt as Timestamp | undefined,
    };
  } catch {
    return fallback;
  }
}

export async function saveStatusPrivacy(
  uid: string,
  settings: Pick<StatusPrivacySettings, 'mode' | 'excludedUids' | 'allowedUids'>,
): Promise<void> {
  await setDoc(doc(db, COLLECTIONS.USERS, uid, COLLECTIONS.PRIVACY, COLLECTIONS.STATUS), {
    mode: settings.mode,
    excludedUids: settings.excludedUids.slice(0, 100),
    allowedUids: settings.allowedUids.slice(0, 100),
    updatedAt: serverTimestamp(),
  });
}

// -----------------------------------------------------------------------------
// Media Upload & Authenticated Retrieval
// -----------------------------------------------------------------------------
export interface StatusMediaUploadResult {
  mediaStoragePath: string;
  mediaMimeType: string;
  mediaFileName: string;
  mediaSizeBytes: number;
  mediaDurationSec: number;
  inlineDataUrl: string;
  storageBackend: StatusStorageBackend;
}

function readBlobAsDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error || new Error('Failed to encode image.'));
    reader.readAsDataURL(blob);
  });
}

async function createInlineFallbackDataUrl(file: File): Promise<string> {
  const srcUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not decode image.'));
      el.src = srcUrl;
    });
    const maxDim = 960;
    const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    const width = Math.max(1, Math.round((img.naturalWidth || 640) * scale));
    const height = Math.max(1, Math.round((img.naturalHeight || 640) * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return '';
    ctx.drawImage(img, 0, 0, width, height);
    for (const q of [0.78, 0.62, 0.48, 0.35]) {
      const dataUrl = canvas.toDataURL('image/jpeg', q);
      if (dataUrl.length <= STATUS_MAX_INLINE_DATA_URL_LEN) {
        return dataUrl;
      }
    }
    return '';
  } finally {
    URL.revokeObjectURL(srcUrl);
  }
}

function probeVideoDurationSec(file: File): Promise<number> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement('video');
    video.preload = 'metadata';
    const done = (sec: number) => {
      URL.revokeObjectURL(url);
      resolve(Math.max(0, Math.min(180, Math.round(Number.isFinite(sec) ? sec : 0))));
    };
    video.onloadedmetadata = () => done(video.duration || 0);
    video.onerror = () => done(0);
    video.src = url;
  });
}

export async function uploadStatusMedia(params: {
  ownerUid: string;
  statusId: string;
  file: File;
  onProgress?: (pct: number) => void;
}): Promise<StatusMediaUploadResult> {
  const validation = validateStatusMediaFile(params.file);
  if (!validation.valid || !validation.kind || !validation.mimeType || !validation.safeFileName) {
    throw new Error(validation.error || 'Unsupported status media file.');
  }

  let uploadBlob: Blob = params.file;
  let mimeType = validation.mimeType;
  let safeFileName = validation.safeFileName;
  let mediaDurationSec = 0;

  if (validation.kind === 'photo') {
    try {
      const compressed = await compressImageSmart(params.file);
      uploadBlob = compressed.blob;
      mimeType = compressed.mimeType || mimeType;
      safeFileName = compressed.fileName || safeFileName;
    } catch {
      // Keep original photo blob if browser canvas cannot decode (e.g., HEIC)
    }
  } else {
    mediaDurationSec = await probeVideoDurationSec(params.file);
  }

  const mediaId = createMediaId();
  const storagePath = buildStatusStoragePath(params.ownerUid, mediaId);

  try {
    const storageRef = ref(storage, storagePath);
    const task = uploadBytesResumable(storageRef, uploadBlob, {
      contentType: mimeType,
      customMetadata: {
        ownerUid: params.ownerUid,
        statusId: params.statusId,
        mediaId,
        fileName: safeFileName,
      },
    });

    await new Promise<void>((resolve, reject) => {
      task.on(
        'state_changed',
        (snap) => {
          if (snap.totalBytes > 0) {
            params.onProgress?.(Math.round((snap.bytesTransferred / snap.totalBytes) * 100));
          }
        },
        (err) => reject(err),
        () => resolve(),
      );
    });

    params.onProgress?.(100);
    return {
      mediaStoragePath: storagePath,
      mediaMimeType: mimeType,
      mediaFileName: safeFileName,
      mediaSizeBytes: uploadBlob.size,
      mediaDurationSec,
      inlineDataUrl: '',
      storageBackend: 'firebase_storage',
    };
  } catch (err) {
    // Graceful inline fallback for photos if Firebase Storage bucket CORS/plan rejects uploads.
    if (validation.kind === 'photo') {
      const directUrl =
        uploadBlob.size <= 170_000 ? await readBlobAsDataUrl(uploadBlob).catch(() => '') : '';
      const inlineDataUrl =
        directUrl && directUrl.length <= STATUS_MAX_INLINE_DATA_URL_LEN
          ? directUrl
          : await createInlineFallbackDataUrl(params.file).catch(() => '');
      if (inlineDataUrl && /^data:image\/(jpeg|jpg|png|webp|gif|avif);base64,.+/.test(inlineDataUrl)) {
        params.onProgress?.(100);
        return {
          mediaStoragePath: '',
          mediaMimeType: 'image/jpeg',
          mediaFileName: safeFileName,
          mediaSizeBytes: uploadBlob.size,
          mediaDurationSec: 0,
          inlineDataUrl,
          storageBackend: 'firestore_inline',
        };
      }
    }
    throw err instanceof Error ? err : new Error('Could not upload status media.');
  }
}

export async function resolveStatusMediaUrl(status: StatusItem): Promise<string> {
  if (status.storageBackend === 'firestore_inline' && status.inlineDataUrl) {
    return status.inlineDataUrl;
  }
  if (!status.mediaStoragePath) {
    return status.inlineDataUrl || '';
  }
  const cached = mediaBlobUrlCache.get(status.mediaStoragePath);
  if (cached) return cached;

  const blob = await getBlob(ref(storage, status.mediaStoragePath));
  const objectUrl = URL.createObjectURL(blob);
  mediaBlobUrlCache.set(status.mediaStoragePath, objectUrl);
  if (mediaBlobUrlCache.size > MAX_CACHED_MEDIA_URLS) {
    const oldestKey = mediaBlobUrlCache.keys().next().value;
    if (oldestKey) {
      const oldUrl = mediaBlobUrlCache.get(oldestKey);
      if (oldUrl) URL.revokeObjectURL(oldUrl);
      mediaBlobUrlCache.delete(oldestKey);
    }
  }
  return objectUrl;
}

// -----------------------------------------------------------------------------
// Publish, Fetch, Update Privacy, Delete
// -----------------------------------------------------------------------------
export interface PublishStatusInput {
  currentUser: AppUser;
  acceptedFriends: AppUser[];
  blockedUids: Set<string>;
  type: StatusType;
  caption?: string;
  text?: string;
  textStyle?: StatusTextStyle;
  background?: string;
  emojiId?: string;
  stickerId?: string;
  stickerLabel?: string;
  overlayEmojiIds?: string[];
  overlayStickerIds?: string[];
  mediaFile?: File | null;
  crop?: Partial<StatusCropConfig>;
  privacy: Pick<StatusPrivacySettings, 'mode' | 'excludedUids' | 'allowedUids'>;
  onProgress?: (pct: number) => void;
}

export async function publishStatus(input: PublishStatusInput): Promise<StatusItem> {
  const statusId = createStatusId();
  const crop = sanitizeCropConfig(input.crop);
  const audienceUids = resolveStatusAudienceUids({
    ownerUid: input.currentUser.uid,
    acceptedFriendUids: input.acceptedFriends.map((f) => f.uid),
    blockedUids: input.blockedUids,
    mode: input.privacy.mode,
    excludedUids: input.privacy.excludedUids,
    allowedUids: input.privacy.allowedUids,
  });

  let mediaResult: StatusMediaUploadResult = {
    mediaStoragePath: '',
    mediaMimeType: '',
    mediaFileName: '',
    mediaSizeBytes: 0,
    mediaDurationSec: 0,
    inlineDataUrl: '',
    storageBackend: 'none',
  };

  if ((input.type === 'photo' || input.type === 'video') && input.mediaFile) {
    mediaResult = await uploadStatusMedia({
      ownerUid: input.currentUser.uid,
      statusId,
      file: input.mediaFile,
      onProgress: input.onProgress,
    });
  } else if (input.type === 'photo' || input.type === 'video') {
    throw new Error('Please choose a photo or video to share.');
  }

  const nowMs = Date.now();
  const expiresAt = Timestamp.fromMillis(nowMs + STATUS_TTL_MS);
  const docData = {
    id: statusId,
    ownerUid: input.currentUser.uid,
    type: input.type,
    caption: (input.caption || '').trim().slice(0, 240),
    text: (input.text || '').trim().slice(0, 400),
    textStyle: input.textStyle || 'bold',
    background: (input.background || '').slice(0, 180),
    emojiId: (input.emojiId || '').slice(0, 80),
    stickerId: (input.stickerId || '').slice(0, 80),
    stickerLabel: (input.stickerLabel || '').slice(0, 80),
    overlayEmojiIds: (input.overlayEmojiIds || []).slice(0, 8),
    overlayStickerIds: (input.overlayStickerIds || []).slice(0, 4),
    ...mediaResult,
    cropX: crop.x,
    cropY: crop.y,
    cropScale: crop.scale,
    privacyMode: input.privacy.mode,
    audienceUids,
    createdAt: serverTimestamp(),
    expiresAt,
  };

  await setDoc(doc(db, COLLECTIONS.STATUSES, statusId), docData);

  return hydrateStatusDoc(statusId, {
    ...docData,
    createdAt: Timestamp.fromMillis(nowMs),
  });
}

export async function fetchMyStatuses(myUid: string): Promise<StatusItem[]> {
  if (!myUid) return [];
  const q = query(
    collection(db, COLLECTIONS.STATUSES),
    where('ownerUid', '==', myUid),
    orderBy('createdAt', 'desc'),
    limit(25),
  );
  const snap = await getDocs(q);
  const nowMs = Date.now();
  return snap.docs
    .map((d) => hydrateStatusDoc(d.id, d.data() as Record<string, unknown>))
    .filter((item) => !isStatusExpired(item, nowMs));
}

export async function fetchVisibleFriendStatuses(params: {
  myUid: string;
  friends: AppUser[];
  blockedUids: Set<string>;
}): Promise<StatusItem[]> {
  const { myUid, friends, blockedUids } = params;
  if (!myUid || friends.length === 0) return [];
  const eligibleFriends = friends
    .filter((f) => f.uid !== myUid && !blockedUids.has(f.uid))
    .slice(0, 30);
  if (eligibleFriends.length === 0) return [];

  const nowTs = Timestamp.now();
  const nowMs = Date.now();

  const settled = await Promise.allSettled(
    eligibleFriends.map(async (friend) => {
      const q = query(
        collection(db, COLLECTIONS.STATUSES),
        where('ownerUid', '==', friend.uid),
        where('audienceUids', 'array-contains', myUid),
        where('expiresAt', '>', nowTs),
        limit(12),
      );
      const snap = await getDocs(q);
      return snap.docs.map((d) => hydrateStatusDoc(d.id, d.data() as Record<string, unknown>));
    }),
  );

  const items: StatusItem[] = [];
  for (const res of settled) {
    if (res.status === 'fulfilled') {
      for (const item of res.value) {
        if (!isStatusExpired(item, nowMs)) {
          items.push(item);
        }
      }
    }
  }
  return items;
}

export async function updateStatusItemPrivacy(params: {
  status: StatusItem;
  ownerUid: string;
  acceptedFriends: AppUser[];
  blockedUids: Set<string>;
  privacy: Pick<StatusPrivacySettings, 'mode' | 'excludedUids' | 'allowedUids'>;
}): Promise<StatusItem> {
  const audienceUids = resolveStatusAudienceUids({
    ownerUid: params.ownerUid,
    acceptedFriendUids: params.acceptedFriends.map((f) => f.uid),
    blockedUids: params.blockedUids,
    mode: params.privacy.mode,
    excludedUids: params.privacy.excludedUids,
    allowedUids: params.privacy.allowedUids,
  });

  await updateDoc(doc(db, COLLECTIONS.STATUSES, params.status.id), {
    privacyMode: params.privacy.mode,
    audienceUids,
  });

  return {
    ...params.status,
    privacyMode: params.privacy.mode,
    audienceUids,
  };
}

export async function deleteStatusItem(status: StatusItem): Promise<void> {
  // Best-effort cleanup of subcollections first while owner still owns the parent status doc.
  try {
    const viewsSnap = await getDocs(
      query(collection(db, COLLECTIONS.STATUSES, status.id, COLLECTIONS.STATUS_VIEWS), limit(100)),
    );
    await Promise.allSettled(viewsSnap.docs.map((d) => deleteDoc(d.ref)));
  } catch {
    // Ignore if empty or already cleared
  }

  try {
    const interSnap = await getDocs(
      query(
        collection(db, COLLECTIONS.STATUSES, status.id, COLLECTIONS.STATUS_INTERACTIONS),
        limit(100),
      ),
    );
    await Promise.allSettled(interSnap.docs.map((d) => deleteDoc(d.ref)));
  } catch {
    // Ignore if empty or already cleared
  }

  if (status.mediaStoragePath) {
    try {
      await deleteObject(ref(storage, status.mediaStoragePath));
    } catch {
      // Blob may already be removed or inaccessible
    }
    const cached = mediaBlobUrlCache.get(status.mediaStoragePath);
    if (cached) {
      URL.revokeObjectURL(cached);
      mediaBlobUrlCache.delete(status.mediaStoragePath);
    }
  }

  await deleteDoc(doc(db, COLLECTIONS.STATUSES, status.id));
}

// -----------------------------------------------------------------------------
// Views (Owner-only readable)
// -----------------------------------------------------------------------------
export async function recordStatusView(status: StatusItem, viewer: AppUser): Promise<void> {
  if (!status.id || !viewer.uid || status.ownerUid === viewer.uid) return;
  markStatusSeenLocal(status.id);
  try {
    await setDoc(doc(db, COLLECTIONS.STATUSES, status.id, COLLECTIONS.STATUS_VIEWS, viewer.uid), {
      viewerUid: viewer.uid,
      viewerName: (viewer.displayName || 'Zapp User').slice(0, 60),
      viewerPhotoUrl: (viewer.photoUrl || '').slice(0, 150000),
      viewedAt: serverTimestamp(),
    });
  } catch {
    // Non-blocking if status just expired or friend removed mid-view
  }
}

export async function fetchStatusViews(statusId: string): Promise<StatusViewRecord[]> {
  if (!statusId) return [];
  const q = query(
    collection(db, COLLECTIONS.STATUSES, statusId, COLLECTIONS.STATUS_VIEWS),
    orderBy('viewedAt', 'desc'),
    limit(100),
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => {
    const data = d.data();
    const viewedAt = data.viewedAt as Timestamp | undefined;
    return {
      viewerUid: String(data.viewerUid || d.id),
      viewerName: String(data.viewerName || 'Zapp User'),
      viewerPhotoUrl: String(data.viewerPhotoUrl || ''),
      viewedAt,
      viewedAtMs: viewedAt && typeof viewedAt.toMillis === 'function' ? viewedAt.toMillis() : 0,
    };
  });
}

// -----------------------------------------------------------------------------
// Interactions: Reactions & Replies via existing Private DM Chat
// -----------------------------------------------------------------------------
export async function fetchStatusInteractions(
  statusId: string,
  viewerUid?: string,
  isOwner = false,
): Promise<StatusInteraction[]> {
  if (!statusId) return [];
  const colRef = collection(db, COLLECTIONS.STATUSES, statusId, COLLECTIONS.STATUS_INTERACTIONS);
  const q = isOwner
    ? query(colRef, orderBy('createdAt', 'desc'), limit(100))
    : viewerUid
      ? query(colRef, where('actorUid', '==', viewerUid), limit(25))
      : query(colRef, limit(1));

  const snap = await getDocs(q);
  return snap.docs
    .map((d) => {
      const data = d.data();
      const createdAt = data.createdAt as Timestamp | undefined;
      return {
        id: d.id,
        statusId: String(data.statusId || statusId),
        ownerUid: String(data.ownerUid || ''),
        actorUid: String(data.actorUid || ''),
        actorName: String(data.actorName || 'Zapp User'),
        kind: (data.kind as 'reaction' | 'reply') || 'reaction',
        emoji: String(data.emoji || ''),
        text: String(data.text || ''),
        createdAt,
        createdAtMs:
          createdAt && typeof createdAt.toMillis === 'function' ? createdAt.toMillis() : 0,
      };
    })
    .sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
}

export async function sendStatusReaction(params: {
  status: StatusItem;
  actor: AppUser;
  emojiToken: string;
  emojiLabel?: string;
}): Promise<void> {
  const { status, actor, emojiToken, emojiLabel } = params;
  if (!status.id || !actor.uid || status.ownerUid === actor.uid) return;
  const interactionId = `react_${actor.uid}`;
  await setDoc(
    doc(db, COLLECTIONS.STATUSES, status.id, COLLECTIONS.STATUS_INTERACTIONS, interactionId),
    {
      id: interactionId,
      statusId: status.id,
      ownerUid: status.ownerUid,
      actorUid: actor.uid,
      actorName: (actor.displayName || 'Zapp User').slice(0, 60),
      kind: 'reaction',
      emoji: emojiToken.slice(0, 64),
      text: '',
      createdAt: serverTimestamp(),
    },
  );

  // Deduplicate & throttle rapid reaction notifications per (status, actor).
  const key = `sr:${status.id}:${actor.uid}`;
  if (!shouldThrottleStatusNotification(reactionNotifThrottle, key)) {
    const label = emojiLabel || (emojiToken.startsWith(':z_') ? 'a Zapp reaction' : emojiToken);
    void dispatchCrossDeviceNotification({
      recipientUids: [status.ownerUid],
      senderUid: actor.uid,
      senderName: actor.displayName || 'Zapp User',
      kind: 'status_reaction',
      title: 'Status Reaction',
      body: `${actor.displayName || 'Someone'} reacted ${label} to your status`,
      targetType: 'status',
      targetId: '',
      tag: `zapp-sr-${status.id}-${actor.uid}`.slice(0, 80),
    });
  }
}

export async function sendStatusReply(params: {
  status: StatusItem;
  actor: AppUser;
  replyText: string;
}): Promise<string> {
  const { status, actor } = params;
  const trimmed = params.replyText.trim().slice(0, 280);
  if (!trimmed) throw new Error('Reply cannot be empty.');
  if (status.ownerUid === actor.uid) throw new Error('You cannot reply to your own status.');

  const chatId = await getOrCreateDirectChat(actor.uid, status.ownerUid);
  const preview =
    status.caption || status.text
      ? `"${(status.caption || status.text).slice(0, 40)}"`
      : status.type.toUpperCase();
  await sendDirectMessage(chatId, actor.uid, `↪ Story reply (${preview}): ${trimmed}`);

  const interactionId = `rep_${Date.now().toString(36)}_${actor.uid.slice(0, 10)}`;
  try {
    await setDoc(
      doc(db, COLLECTIONS.STATUSES, status.id, COLLECTIONS.STATUS_INTERACTIONS, interactionId),
      {
        id: interactionId,
        statusId: status.id,
        ownerUid: status.ownerUid,
        actorUid: actor.uid,
        actorName: (actor.displayName || 'Zapp User').slice(0, 60),
        kind: 'reply',
        emoji: '',
        text: trimmed,
        createdAt: serverTimestamp(),
      },
    );
  } catch {
    // Private DM already succeeded; interaction receipt is non-fatal
  }

  // Send a single status_reply notification (never double-notify as 'message').
  void dispatchCrossDeviceNotification({
    recipientUids: [status.ownerUid],
    senderUid: actor.uid,
    senderName: actor.displayName || 'Zapp User',
    kind: 'status_reply',
    title: 'Reply to your status',
    body: `${actor.displayName || 'Someone'}: ${trimmed.slice(0, 120)}`,
    targetType: 'status',
    targetId: chatId,
    tag: `zapp-srep-${status.id}-${actor.uid}`.slice(0, 80),
  });

  return chatId;
}
