import { deleteDoc, doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { COLLECTIONS } from '../core/constants';
import { auth, db } from '../core/firebase';
import { ChatAttachmentKind, ChatMediaBackupDoc } from '../models/types';

export type MediaScopeType = 'chat' | 'room';

export const MAX_CHAT_FILE_BYTES = 25 * 1024 * 1024; // 25 MB
const FIRESTORE_BACKUP_LIMIT_BYTES = 520 * 1024; // 520 KB binary -> ~693 KB dataUrl

const BLOCKED_EXTENSIONS = new Set([
  '.exe', '.bat', '.cmd', '.sh', '.bash', '.ps1', '.msi', '.dll', '.scr',
  '.com', '.pif', '.vbs', '.vbe', '.js', '.mjs', '.cjs', '.jsx', '.html',
  '.htm', '.xhtml', '.svg', '.svgz', '.php', '.asp', '.aspx', '.jsp', '.jar',
]);

const BLOCKED_MIME_PREFIXES = [
  'text/html',
  'application/xhtml',
  'image/svg',
  'application/javascript',
  'text/javascript',
  'application/x-msdownload',
  'application/x-sh',
  'application/x-executable',
];

export interface FileValidationResult {
  valid: boolean;
  error?: string;
}

export function validateChatUploadFile(file: {
  name: string;
  size: number;
  type: string;
}): FileValidationResult {
  if (!file || file.size <= 0) {
    return { valid: false, error: 'Selected file is empty.' };
  }
  if (file.size > MAX_CHAT_FILE_BYTES) {
    return { valid: false, error: 'File exceeds the 25 MB limit.' };
  }
  const dotIdx = file.name.lastIndexOf('.');
  const ext = dotIdx >= 0 ? file.name.slice(dotIdx).toLowerCase() : '';
  if (ext && BLOCKED_EXTENSIONS.has(ext)) {
    return { valid: false, error: `File type ${ext} is not allowed for security reasons.` };
  }
  const mime = (file.type || '').toLowerCase();
  if (BLOCKED_MIME_PREFIXES.some((p) => mime.startsWith(p))) {
    return { valid: false, error: 'This file type is not allowed for security reasons.' };
  }
  return { valid: true };
}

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

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(new Error('Could not encode media backup.'));
    reader.readAsDataURL(blob);
  });
}

async function dataUrlToBlob(dataUrl: string, fallbackMime: string): Promise<Blob> {
  const res = await fetch(dataUrl);
  const blob = await res.blob();
  if (blob.type) return blob;
  return new Blob([blob], { type: fallbackMime });
}

// In-memory LRU Object URL cache (never places auth tokens in URLs)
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

async function getIdTokenOrThrow(): Promise<string> {
  const user = auth.currentUser;
  if (!user) throw new Error('You must be signed in to transfer private media.');
  return user.getIdToken();
}

export interface UploadedPrivateMedia {
  mediaId: string;
  fileName: string;
  mimeType: string;
  size: number;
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
  const token = await getIdTokenOrThrow();
  const safeMime = (params.mimeType || params.blob.type || 'application/octet-stream')
    .split(';')[0]
    .trim();

  const uploaded = await new Promise<UploadedPrivateMedia>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/media/upload', true);
    xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    xhr.setRequestHeader('Content-Type', safeMime);
    xhr.setRequestHeader('x-zapp-scope-type', params.scopeType);
    xhr.setRequestHeader('x-zapp-scope-id', params.scopeId);
    xhr.setRequestHeader('x-zapp-filename', encodeURIComponent(params.fileName));
    xhr.setRequestHeader('x-zapp-mime', safeMime);

    xhr.upload.onprogress = (evt) => {
      if (evt.lengthComputable && evt.total > 0) {
        const pct = Math.min(95, Math.round((evt.loaded / evt.total) * 95));
        params.onProgress?.(pct);
      }
    };

    xhr.onload = () => {
      try {
        const json = JSON.parse(xhr.responseText || '{}') as {
          ok?: boolean;
          mediaId?: string;
          fileName?: string;
          mimeType?: string;
          size?: number;
          error?: string;
        };
        if (xhr.status >= 200 && xhr.status < 300 && json.ok && json.mediaId) {
          resolve({
            mediaId: json.mediaId,
            fileName: json.fileName || params.fileName,
            mimeType: json.mimeType || safeMime,
            size: json.size || params.blob.size,
          });
        } else {
          reject(new Error(json.error || `Upload failed (${xhr.status})`));
        }
      } catch {
        reject(new Error(`Upload failed (${xhr.status})`));
      }
    };

    xhr.onerror = () => reject(new Error('Network error while uploading file.'));
    xhr.send(params.blob);
  });

  // Persist a private member-only Firestore backup for small media (voice notes, compressed photos, docs <= 520 KB)
  if (params.blob.size <= FIRESTORE_BACKUP_LIMIT_BYTES) {
    try {
      const dataUrl = await blobToDataUrl(params.blob);
      if (dataUrl.length <= 770_000) {
        const rootCol = params.scopeType === 'chat' ? COLLECTIONS.CHATS : COLLECTIONS.ROOMS;
        const backupRef = doc(db, rootCol, params.scopeId, COLLECTIONS.MEDIA, uploaded.mediaId);
        await setDoc(backupRef, {
          mediaId: uploaded.mediaId,
          ownerUid: params.ownerUid,
          fileName: uploaded.fileName.slice(0, 160),
          mimeType: uploaded.mimeType.slice(0, 100),
          size: uploaded.size,
          dataUrl,
          createdAt: serverTimestamp(),
        });
      }
    } catch {
      // Server vault upload already succeeded; backup is best-effort
    }
  }

  putCachedMedia(uploaded.mediaId, params.blob);
  params.onProgress?.(100);
  return uploaded;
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

  const token = await getIdTokenOrThrow();
  const response = await fetch(`/api/media/${encodeURIComponent(params.mediaId)}`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  if (response.ok) {
    const contentLength = Number(response.headers.get('content-length') || '0');
    let blob: Blob;
    if (response.body && contentLength > 0 && params.onProgress) {
      const reader = response.body.getReader();
      const chunks: Uint8Array[] = [];
      let received = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          chunks.push(value);
          received += value.byteLength;
          params.onProgress(Math.min(99, Math.round((received / contentLength) * 100)));
        }
      }
      blob = new Blob(chunks as BlobPart[], {
        type: response.headers.get('content-type') || params.mimeType,
      });
    } else {
      blob = await response.blob();
    }
    const url = putCachedMedia(params.mediaId, blob);
    params.onProgress?.(100);
    return { url, blob };
  }

  if (response.status === 403 || response.status === 401) {
    throw new Error('You do not have permission to access this private file.');
  }

  // Fallback to private Firestore member-only backup if server restarted
  const rootCol = params.scopeType === 'chat' ? COLLECTIONS.CHATS : COLLECTIONS.ROOMS;
  const snap = await getDoc(doc(db, rootCol, params.scopeId, COLLECTIONS.MEDIA, params.mediaId));
  if (snap.exists()) {
    const backup = snap.data() as ChatMediaBackupDoc;
    const blob = await dataUrlToBlob(backup.dataUrl, backup.mimeType || params.mimeType);
    const url = putCachedMedia(params.mediaId, blob);
    params.onProgress?.(100);
    return { url, blob };
  }

  throw new Error('Media file is no longer available.');
}

export async function deletePrivateMedia(params: {
  mediaId: string;
  scopeType: MediaScopeType;
  scopeId: string;
}): Promise<void> {
  evictCachedMedia(params.mediaId);
  try {
    const token = await getIdTokenOrThrow();
    await fetch(`/api/media/${encodeURIComponent(params.mediaId)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
  } catch {
    // Best-effort server vault cleanup
  }
  try {
    const rootCol = params.scopeType === 'chat' ? COLLECTIONS.CHATS : COLLECTIONS.ROOMS;
    await deleteDoc(doc(db, rootCol, params.scopeId, COLLECTIONS.MEDIA, params.mediaId));
  } catch {
    // Backup doc may not exist for large files
  }
}
