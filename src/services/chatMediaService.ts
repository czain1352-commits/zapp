import { deleteDoc, doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import {
  deleteObject,
  getBlob,
  ref,
  uploadBytesResumable,
} from 'firebase/storage';
import { resolveApiUrl } from '../core/apiOrigin';
import { COLLECTIONS } from '../core/constants';
import { auth, db, storage } from '../core/firebase';
import { ChatAttachmentKind, ChatMediaBackupDoc } from '../models/types';
import {
  buildChatMediaStoragePath,
  classifyStorageError,
  createMediaId,
  isExpectedStoragePath,
  isStaticHostedApp,
  isStoragePermissionError,
  MAX_CHAT_FILE_BYTES,
  normalizeUploadMimeType,
  sanitizeMediaFileName,
  validateChatUploadFile,
  type FileValidationResult,
  type MediaScopeType,
} from './mediaPolicy';

export {
  MAX_CHAT_FILE_BYTES,
  validateChatUploadFile,
  type FileValidationResult,
  type MediaScopeType,
};

export function inferAttachmentKind(mimeType: string, fileName: string): ChatAttachmentKind {
  const mime = (mimeType || '').toLowerCase();
  if (mime.startsWith('image/')) return 'image';
  if (mime.startsWith('video/')) return 'video';
  if (mime.startsWith('audio/')) return 'audio';
  const dotIdx = fileName.lastIndexOf('.');
  const ext = dotIdx >= 0 ? fileName.slice(dotIdx).toLowerCase() : '';
  if (['.mp3', '.wav', '.m4a', '.ogg', '.aac', '.flac', '.opus'].includes(ext)) return 'audio';
  if (['.mp4', '.webm', '.mov', '.m4v'].includes(ext)) return 'video';
  if (['.jpg', '.jpeg', '.png', '.webp', '.gif', '.avif'].includes(ext)) return 'image';
  return 'file';
}

export function safeThumbnailDataUrl(url: string | undefined | null, maxLen = 75_000): string {
  if (typeof url !== 'string' || !url.startsWith('data:image/')) return '';
  // Never slice base64 strings — truncating produces a corrupted image
  return url.length <= maxLen ? url : '';
}

export function clampMediaDimension(value: number, fallback = 640): number {
  if (!Number.isFinite(value) || value <= 0) return fallback;
  return Math.max(1, Math.min(16384, Math.round(value)));
}

export function clampMediaDurationSec(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  return Math.max(0, Math.min(7200, Math.round(value)));
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatMediaDuration(sec: number): string {
  const safe = Math.max(0, Math.round(Number.isFinite(sec) ? sec : 0));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export interface CompressedImageResult {
  blob: Blob;
  fileName: string;
  mimeType: string;
  width: number;
  height: number;
  thumbnailDataUrl: string;
}

/**
 * Intelligently compresses large photos while preserving crisp visual clarity.
 */
export async function compressImageSmart(file: File): Promise<CompressedImageResult> {
  const srcUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not decode image.'));
      el.src = srcUrl;
    });

    const origW = clampMediaDimension(img.naturalWidth || img.width, 640);
    const origH = clampMediaDimension(img.naturalHeight || img.height, 480);

    // Build lightweight preview thumbnail (<= 240px)
    const thumbScale = Math.min(1, 240 / Math.max(origW, origH));
    const thumbCanvas = document.createElement('canvas');
    thumbCanvas.width = Math.max(1, Math.round(origW * thumbScale));
    thumbCanvas.height = Math.max(1, Math.round(origH * thumbScale));
    const tCtx = thumbCanvas.getContext('2d');
    if (tCtx) {
      tCtx.drawImage(img, 0, 0, thumbCanvas.width, thumbCanvas.height);
    }
    const safeThumb = safeThumbnailDataUrl(thumbCanvas.toDataURL('image/jpeg', 0.65));

    // Preserve animated GIFs or already compact images as-is
    if (file.type === 'image/gif' || (file.size <= 220 * 1024 && Math.max(origW, origH) <= 1600)) {
      return {
        blob: file,
        fileName: file.name,
        mimeType: file.type || 'image/jpeg',
        width: origW,
        height: origH,
        thumbnailDataUrl: safeThumb,
      };
    }

    const maxEdge = 1600;
    const scale = Math.min(1, maxEdge / Math.max(origW, origH));
    const targetW = clampMediaDimension(Math.round(origW * scale), origW);
    const targetH = clampMediaDimension(Math.round(origH * scale), origH);

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return {
        blob: file,
        fileName: file.name,
        mimeType: file.type || 'image/jpeg',
        width: origW,
        height: origH,
        thumbnailDataUrl: safeThumb,
      };
    }

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, targetW, targetH);

    const outMime = file.type === 'image/png' ? 'image/webp' : 'image/jpeg';
    const encode = (q: number) =>
      new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, outMime, q));

    let blob = await encode(0.84);
    if (blob && blob.size > 1_200_000) {
      blob = await encode(0.74);
    }
    if (!blob || blob.size >= file.size) {
      return {
        blob: file,
        fileName: file.name,
        mimeType: file.type || 'image/jpeg',
        width: origW,
        height: origH,
        thumbnailDataUrl: safeThumb,
      };
    }

    const ext = outMime === 'image/webp' ? '.webp' : '.jpg';
    const baseName = file.name.replace(/\.[^.]+$/, '') || 'photo';
    return {
      blob,
      fileName: `${baseName}${ext}`,
      mimeType: blob.type || outMime,
      width: targetW,
      height: targetH,
      thumbnailDataUrl: safeThumb,
    };
  } finally {
    URL.revokeObjectURL(srcUrl);
  }
}

export interface VideoMetadataResult {
  width: number;
  height: number;
  durationSec: number;
  thumbnailDataUrl: string;
}

export async function extractVideoMetadata(file: File): Promise<VideoMetadataResult> {
  const srcUrl = URL.createObjectURL(file);
  try {
    return await new Promise<VideoMetadataResult>((resolve) => {
      const video = document.createElement('video');
      video.preload = 'metadata';
      video.muted = true;
      video.playsInline = true;
      let done = false;

      const finish = (thumb: string) => {
        if (done) return;
        done = true;
        const result: VideoMetadataResult = {
          width: clampMediaDimension(video.videoWidth || 640, 640),
          height: clampMediaDimension(video.videoHeight || 360, 360),
          durationSec: clampMediaDurationSec(video.duration),
          thumbnailDataUrl: safeThumbnailDataUrl(thumb),
        };
        try {
          video.pause();
          video.removeAttribute('src');
          video.load();
        } catch {
          // Ignore video cleanup errors
        }
        resolve(result);
      };

      const timeout = setTimeout(() => finish(''), 5000);
      let seekStarted = false;
      const triggerSeek = () => {
        if (seekStarted || done) return;
        seekStarted = true;
        try {
          video.currentTime = Math.min(0.4, (video.duration || 0) * 0.15);
        } catch {
          clearTimeout(timeout);
          finish('');
        }
      };

      video.onloadeddata = triggerSeek;
      video.onloadedmetadata = triggerSeek;

      video.onseeked = () => {
        clearTimeout(timeout);
        try {
          const w = video.videoWidth || 320;
          const h = video.videoHeight || 180;
          const scale = Math.min(1, 320 / Math.max(w, h));
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(w * scale));
          canvas.height = Math.max(1, Math.round(h * scale));
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
            finish(canvas.toDataURL('image/jpeg', 0.68));
            return;
          }
        } catch {
          // Ignore canvas failure
        }
        finish('');
      };

      video.onerror = () => {
        clearTimeout(timeout);
        finish('');
      };

      video.src = srcUrl;
    });
  } finally {
    URL.revokeObjectURL(srcUrl);
  }
}

async function dataUrlToBlob(dataUrl: string, fallbackMime: string): Promise<Blob> {
  const res = await fetch(dataUrl);
  const blob = await res.blob();
  if (blob.type) return blob;
  return new Blob([blob], { type: fallbackMime });
}

// In-memory LRU Object URL cache (never places auth tokens or download tokens in URLs)
const MAX_CACHE_ENTRIES = 60;
const mediaObjectUrlCache = new Map<string, { url: string; blob: Blob }>();

function putCachedMedia(mediaId: string, blob: Blob): string {
  const existing = mediaObjectUrlCache.get(mediaId);
  if (existing) return existing.url;
  const url = URL.createObjectURL(blob);
  mediaObjectUrlCache.set(mediaId, { url, blob });
  if (mediaObjectUrlCache.size > MAX_CACHE_ENTRIES) {
    const oldestKey = mediaObjectUrlCache.keys().next().value;
    if (oldestKey) {
      const oldest = mediaObjectUrlCache.get(oldestKey);
      if (oldest) URL.revokeObjectURL(oldest.url);
      mediaObjectUrlCache.delete(oldestKey);
    }
  }
  return url;
}

export function getCachedMediaUrl(mediaId: string): string | null {
  return mediaObjectUrlCache.get(mediaId)?.url || null;
}

export function evictCachedMedia(mediaId: string): void {
  const entry = mediaObjectUrlCache.get(mediaId);
  if (entry) {
    URL.revokeObjectURL(entry.url);
    mediaObjectUrlCache.delete(mediaId);
  }
}

function getCurrentUserOrThrow() {
  const user = auth.currentUser;
  if (!user) throw new Error('Please sign in again to continue.');
  return user;
}

async function getIdTokenOrThrow(): Promise<string> {
  const user = getCurrentUserOrThrow();
  return user.getIdToken();
}

function mediaMetadataDocRef(scopeType: MediaScopeType, scopeId: string, mediaId: string) {
  const rootCol = scopeType === 'chat' ? COLLECTIONS.CHATS : COLLECTIONS.ROOMS;
  return doc(db, rootCol, scopeId, COLLECTIONS.MEDIA, mediaId);
}

export interface UploadedPrivateMedia {
  mediaId: string;
  fileName: string;
  mimeType: string;
  size: number;
  storageBackend: 'firebase_storage';
}

export async function uploadPrivateMedia(params: {
  blob: Blob;
  fileName: string;
  mimeType: string;
  scopeType: MediaScopeType;
  scopeId: string;
  ownerUid: string;
  onProgress?: (percent: number) => void;
}): Promise<UploadedPrivateMedia> {
  const user = getCurrentUserOrThrow();
  if (user.uid !== params.ownerUid) {
    throw new Error('Account mismatch. Please refresh and sign in again.');
  }

  const safeFileName = sanitizeMediaFileName(params.fileName);
  const safeMime = normalizeUploadMimeType(
    params.mimeType || params.blob.type,
    safeFileName,
  );
  const validation = validateChatUploadFile({
    name: safeFileName,
    size: params.blob.size,
    type: safeMime,
  });
  if (!validation.valid) {
    throw new Error(validation.error || 'Unsupported file.');
  }

  const mediaId = createMediaId();
  const storagePath = buildChatMediaStoragePath({
    scopeType: params.scopeType,
    scopeId: params.scopeId,
    ownerUid: user.uid,
    mediaId,
  });
  const storageRef = ref(storage, storagePath);

  params.onProgress?.(2);

  try {
    await new Promise<void>((resolve, reject) => {
      const task = uploadBytesResumable(storageRef, params.blob, {
        contentType: safeMime,
        cacheControl: 'private, max-age=3600',
        customMetadata: {
          ownerUid: user.uid,
          scopeType: params.scopeType,
          scopeId: params.scopeId,
          mediaId,
          fileName: safeFileName,
        },
      });

      task.on(
        'state_changed',
        (snapshot) => {
          if (snapshot.totalBytes > 0) {
            const pct = Math.min(94, Math.max(2, Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 94)));
            params.onProgress?.(pct);
          }
        },
        (error) => reject(error),
        () => resolve(),
      );
    });
  } catch (error) {
    throw new Error(classifyStorageError(error, 'upload'));
  }

  // Persist compact member-only metadata pointer in Firestore (never stores raw bucket URLs or tokens in messages)
  try {
    await setDoc(mediaMetadataDocRef(params.scopeType, params.scopeId, mediaId), {
      mediaId,
      ownerUid: user.uid,
      fileName: safeFileName.slice(0, 160),
      mimeType: safeMime.slice(0, 100),
      size: params.blob.size,
      storagePath,
      storageBackend: 'firebase_storage',
      createdAt: serverTimestamp(),
    });
  } catch {
    // Clean up orphaned Storage object so failed metadata writes do not leave dangling files
    void deleteObject(storageRef).catch(() => {});
    throw new Error('Could not save file details. Please verify your chat access and retry.');
  }

  putCachedMedia(mediaId, params.blob);
  params.onProgress?.(100);
  return {
    mediaId,
    fileName: safeFileName,
    mimeType: safeMime,
    size: params.blob.size,
    storageBackend: 'firebase_storage',
  };
}

async function fetchLegacyLocalMediaBlob(
  mediaId: string,
  fallbackMime: string,
  onProgress?: (percent: number) => void,
): Promise<Blob | null> {
  const mediaUrl = resolveApiUrl(`/api/media/${encodeURIComponent(mediaId)}`);
  if (isStaticHostedApp() && !mediaUrl) {
    // Static hosts (e.g., GitHub Pages under /zapp/) have no Express /api/media backend.
    return null;
  }
  if (!mediaUrl) {
    return null;
  }

  const token = await getIdTokenOrThrow();
  const response = await fetch(mediaUrl, {
    method: 'GET',
    headers: { Authorization: `Bearer ${token}` },
  });

  if (response.status === 403 || response.status === 401) {
    throw new Error('You do not have permission to view this private file.');
  }
  if (!response.ok) {
    return null;
  }

  const contentLength = Number(response.headers.get('content-length') || '0');
  if (response.body && contentLength > 0 && onProgress) {
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let received = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        chunks.push(value);
        received += value.byteLength;
        onProgress(Math.min(99, Math.round((received / contentLength) * 100)));
      }
    }
    return new Blob(chunks as BlobPart[], {
      type: response.headers.get('content-type') || fallbackMime,
    });
  }

  return response.blob();
}

export async function fetchPrivateMediaObjectUrl(params: {
  mediaId: string;
  scopeType: MediaScopeType;
  scopeId: string;
  mimeType: string;
  onProgress?: (percent: number) => void;
}): Promise<{ url: string; blob: Blob }> {
  const cached = mediaObjectUrlCache.get(params.mediaId);
  if (cached) {
    params.onProgress?.(100);
    return cached;
  }

  getCurrentUserOrThrow();
  params.onProgress?.(10);

  let meta: ChatMediaBackupDoc | null = null;
  try {
    const snap = await getDoc(mediaMetadataDocRef(params.scopeType, params.scopeId, params.mediaId));
    if (snap.exists()) {
      meta = snap.data() as ChatMediaBackupDoc;
    }
  } catch (err) {
    const code = typeof (err as { code?: unknown })?.code === 'string'
      ? (err as { code: string }).code
      : '';
    if (code === 'permission-denied') {
      throw new Error('You do not have permission to view this private file.');
    }
  }

  // 1) Primary persistent path: Firebase Storage (works on GitHub Pages /zapp/ & Cloud Run)
  if (
    meta?.storagePath &&
    isExpectedStoragePath(meta.storagePath, {
      scopeType: params.scopeType,
      scopeId: params.scopeId,
      ownerUid: meta.ownerUid,
      mediaId: params.mediaId,
    })
  ) {
    params.onProgress?.(30);
    try {
      const rawBlob = await getBlob(ref(storage, meta.storagePath));
      const typedBlob = rawBlob.type
        ? rawBlob
        : new Blob([rawBlob], { type: meta.mimeType || params.mimeType });
      const url = putCachedMedia(params.mediaId, typedBlob);
      params.onProgress?.(100);
      return { url, blob: typedBlob };
    } catch (error) {
      if (isStoragePermissionError(error)) {
        throw new Error(classifyStorageError(error, 'download'));
      }
      // If a legacy inline backup exists on the same doc, fall through to it; otherwise throw classified error
      if (!meta.dataUrl) {
        throw new Error(classifyStorageError(error, 'download'));
      }
    }
  }

  // 2) Backward-compatible legacy Firestore small-file backup
  if (meta?.dataUrl && meta.dataUrl.startsWith('data:')) {
    params.onProgress?.(60);
    const blob = await dataUrlToBlob(meta.dataUrl, meta.mimeType || params.mimeType);
    const url = putCachedMedia(params.mediaId, blob);
    params.onProgress?.(100);
    return { url, blob };
  }

  // 3) Read-only compatibility for pre-Step-3 files still on a same-origin Express backend
  const legacyBlob = await fetchLegacyLocalMediaBlob(
    params.mediaId,
    params.mimeType,
    params.onProgress,
  );
  if (legacyBlob) {
    const url = putCachedMedia(params.mediaId, legacyBlob);
    params.onProgress?.(100);
    return { url, blob: legacyBlob };
  }

  throw new Error('This media file is no longer available.');
}

export async function deletePrivateMedia(params: {
  mediaId: string;
  scopeType: MediaScopeType;
  scopeId: string;
}): Promise<void> {
  evictCachedMedia(params.mediaId);
  const currentUser = auth.currentUser;
  if (!currentUser) return;

  const metaRef = mediaMetadataDocRef(params.scopeType, params.scopeId, params.mediaId);
  let meta: ChatMediaBackupDoc | null = null;
  try {
    const snap = await getDoc(metaRef);
    if (snap.exists()) {
      meta = snap.data() as ChatMediaBackupDoc;
    }
  } catch {
    // Metadata doc may already be removed or inaccessible
  }

  // Only allow the owner to attempt removing their Storage object
  if (
    meta?.storagePath &&
    meta.ownerUid === currentUser.uid &&
    isExpectedStoragePath(meta.storagePath, {
      scopeType: params.scopeType,
      scopeId: params.scopeId,
      ownerUid: currentUser.uid,
      mediaId: params.mediaId,
    })
  ) {
    try {
      await deleteObject(ref(storage, meta.storagePath));
    } catch {
      // Non-fatal if already deleted or rules prevent removal
    }
  }

  // Legacy cleanup ONLY for pre-Step-3 files when a backend origin is reachable
  const legacyDeleteUrl = resolveApiUrl(`/api/media/${encodeURIComponent(params.mediaId)}`);
  if (meta?.storageBackend !== 'firebase_storage' && legacyDeleteUrl && (!isStaticHostedApp() || legacyDeleteUrl.startsWith('https://'))) {
    try {
      const token = await currentUser.getIdToken();
      await fetch(legacyDeleteUrl, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
    } catch {
      // Best-effort legacy vault cleanup
    }
  }

  try {
    await deleteDoc(metaRef);
  } catch {
    // Metadata doc may not exist for legacy files
  }
}
