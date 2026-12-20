export type MediaScopeType = 'chat' | 'room';

export const MAX_CHAT_FILE_BYTES = 25 * 1024 * 1024; // 25 MB
export const MEDIA_STORAGE_ROOT = 'zapp-media';
export const SAFE_ID_PATTERN = /^[a-zA-Z0-9_-]{1,128}$/;
export const SAFE_MEDIA_ID_PATTERN = /^[a-zA-Z0-9_-]{1,64}$/;

export const BLOCKED_EXTENSIONS = new Set([
  '.exe', '.bat', '.cmd', '.sh', '.bash', '.ps1', '.msi', '.dll', '.scr',
  '.com', '.pif', '.vbs', '.vbe', '.js', '.mjs', '.cjs', '.jsx', '.ts',
  '.tsx', '.html', '.htm', '.xhtml', '.svg', '.svgz', '.php', '.asp',
  '.aspx', '.jsp', '.jar', '.apk', '.reg', '.lnk', '.hta',
]);

export const BLOCKED_MIME_PREFIXES = [
  'text/html',
  'application/xhtml',
  'image/svg',
  'application/javascript',
  'text/javascript',
  'application/x-javascript',
  'application/x-msdownload',
  'application/x-msdos-program',
  'application/x-sh',
  'application/x-csh',
  'application/x-executable',
  'application/x-dosexec',
  'application/java-archive',
  'application/x-php',
  'text/x-php',
];

const EXTENSION_MIME_MAP: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.avif': 'image/avif',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mov': 'video/quicktime',
  '.m4v': 'video/mp4',
  '.ogv': 'video/ogg',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.m4a': 'audio/mp4',
  '.ogg': 'audio/ogg',
  '.opus': 'audio/ogg',
  '.aac': 'audio/aac',
  '.flac': 'audio/flac',
  '.pdf': 'application/pdf',
  '.doc': 'application/msword',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.xls': 'application/vnd.ms-excel',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.ppt': 'application/vnd.ms-powerpoint',
  '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  '.txt': 'text/plain',
  '.md': 'text/markdown',
  '.csv': 'text/csv',
  '.rtf': 'application/rtf',
  '.json': 'application/json',
  '.zip': 'application/zip',
  '.rar': 'application/vnd.rar',
  '.7z': 'application/x-7z-compressed',
  '.tar': 'application/x-tar',
  '.gz': 'application/gzip',
};

export const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/rtf',
  'application/json',
  'application/zip',
  'application/x-zip-compressed',
  'application/vnd.rar',
  'application/x-rar-compressed',
  'application/x-7z-compressed',
  'application/x-tar',
  'application/gzip',
  'application/octet-stream',
  'text/plain',
  'text/markdown',
  'text/csv',
  'text/rtf',
]);

export interface FileValidationResult {
  valid: boolean;
  error?: string;
}

export function getFileExtension(fileName: string): string {
  const safe = typeof fileName === 'string' ? fileName.trim() : '';
  const dotIdx = safe.lastIndexOf('.');
  if (dotIdx <= 0 || dotIdx === safe.length - 1) return '';
  return safe.slice(dotIdx).toLowerCase();
}

export function sanitizeMediaFileName(rawName: string, fallback = 'zapp-file'): string {
  const input = typeof rawName === 'string' ? rawName : '';
  // Drop any directory separators, traversal segments, and control characters
  const stripped = input
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .replace(/[\\/]+/g, '_')
    .replace(/\.\.+/g, '.')
    .replace(/["<>:|?*]/g, '_')
    .trim();

  if (!stripped || stripped === '.' || stripped === '_') {
    return fallback;
  }
  if (stripped.length <= 140) return stripped;

  const ext = getFileExtension(stripped);
  const safeExt = ext.length <= 12 ? ext : '';
  const base = stripped.slice(0, Math.max(1, 140 - safeExt.length));
  return `${base}${safeExt}`;
}

export function normalizeUploadMimeType(mimeType: string, fileName: string): string {
  const raw = (mimeType || '').split(';')[0].trim().toLowerCase();
  if (raw && raw !== 'application/octet-stream') {
    return raw;
  }
  const ext = getFileExtension(fileName);
  if (ext && EXTENSION_MIME_MAP[ext]) {
    return EXTENSION_MIME_MAP[ext];
  }
  return raw || 'application/octet-stream';
}

export function isAllowedMimeType(mimeType: string): boolean {
  const mime = (mimeType || '').split(';')[0].trim().toLowerCase();
  if (!mime) return false;
  if (BLOCKED_MIME_PREFIXES.some((prefix) => mime.startsWith(prefix))) {
    return false;
  }
  if (mime.startsWith('image/') && mime !== 'image/svg+xml' && !mime.startsWith('image/svg')) {
    return true;
  }
  if (mime.startsWith('video/') || mime.startsWith('audio/')) {
    return true;
  }
  return ALLOWED_MIME_TYPES.has(mime);
}

export function validateChatUploadFile(file: {
  name: string;
  size: number;
  type: string;
}): FileValidationResult {
  if (!file || !Number.isFinite(file.size) || file.size <= 0) {
    return { valid: false, error: 'Selected file is empty.' };
  }
  if (file.size > MAX_CHAT_FILE_BYTES) {
    return { valid: false, error: 'File exceeds the 25 MB limit.' };
  }
  const ext = getFileExtension(file.name);
  if (ext && BLOCKED_EXTENSIONS.has(ext)) {
    return { valid: false, error: `File type ${ext} is not allowed for security reasons.` };
  }
  const rawMime = (file.type || '').split(';')[0].trim().toLowerCase();
  if (rawMime && BLOCKED_MIME_PREFIXES.some((p) => rawMime.startsWith(p))) {
    return { valid: false, error: 'This file type is not allowed for security reasons.' };
  }
  const normalizedMime = normalizeUploadMimeType(rawMime, file.name);
  if (!isAllowedMimeType(normalizedMime)) {
    return { valid: false, error: 'This file format is not supported for upload.' };
  }
  return { valid: true };
}

export function isSafeScopeId(id: string): boolean {
  return typeof id === 'string' && SAFE_ID_PATTERN.test(id);
}

export function isSafeMediaId(id: string): boolean {
  return typeof id === 'string' && SAFE_MEDIA_ID_PATTERN.test(id);
}

export function createMediaId(): string {
  const bytes = new Uint8Array(8);
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `zm_${Date.now().toString(36)}_${hex}`;
}

export function buildChatMediaStoragePath(params: {
  scopeType: MediaScopeType;
  scopeId: string;
  ownerUid: string;
  mediaId: string;
}): string {
  if (params.scopeType !== 'chat' && params.scopeType !== 'room') {
    throw new Error('Invalid media target.');
  }
  if (!isSafeScopeId(params.scopeId)) {
    throw new Error('Invalid chat or room identifier.');
  }
  if (!isSafeScopeId(params.ownerUid)) {
    throw new Error('Invalid account identifier.');
  }
  if (!isSafeMediaId(params.mediaId)) {
    throw new Error('Invalid media identifier.');
  }
  return `${MEDIA_STORAGE_ROOT}/${params.scopeType}/${params.scopeId}/${params.ownerUid}/${params.mediaId}`;
}

export function isExpectedStoragePath(
  candidate: string | undefined | null,
  params: {
    scopeType: MediaScopeType;
    scopeId: string;
    ownerUid: string;
    mediaId: string;
  },
): boolean {
  if (typeof candidate !== 'string' || candidate.length === 0) return false;
  try {
    return candidate === buildChatMediaStoragePath(params);
  } catch {
    return false;
  }
}

export function isStaticHostedApp(hostname?: string): boolean {
  const host =
    typeof hostname === 'string'
      ? hostname.toLowerCase()
      : typeof window !== 'undefined' && window.location
        ? window.location.hostname.toLowerCase()
        : '';
  if (!host) return false;
  return host.endsWith('.github.io') || host === 'github.io';
}

export function isStoragePermissionError(error: unknown): boolean {
  const code = typeof (error as { code?: unknown })?.code === 'string'
    ? (error as { code: string }).code
    : '';
  return code === 'storage/unauthorized' || code === 'storage/unauthenticated';
}

export function classifyStorageError(error: unknown, action: 'upload' | 'download' | 'delete' = 'upload'): string {
  const code = typeof (error as { code?: unknown })?.code === 'string'
    ? (error as { code: string }).code
    : '';
  const msg = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();

  if (code === 'storage/unauthenticated' || msg.includes('not signed in') || msg.includes('must be signed in')) {
    return 'Please sign in again to continue.';
  }
  if (code === 'storage/unauthorized') {
    if (action === 'download') {
      return 'You do not have permission to view this private file.';
    }
    if (action === 'delete') {
      return 'Only the sender can delete this file.';
    }
    return 'Upload blocked by Storage permissions. Ensure Firebase Storage rules are published and you belong to this chat.';
  }
  if (code === 'storage/bucket-not-found' || code === 'storage/project-not-found' || msg.includes('bucket')) {
    return 'Firebase Storage is not enabled yet for this project. Enable it in the Firebase Console to upload files.';
  }
  if (code === 'storage/quota-exceeded') {
    return 'Storage quota has been reached. Please try again later.';
  }
  if (code === 'storage/object-not-found') {
    return 'This media file is no longer available.';
  }
  if (code === 'storage/canceled') {
    return 'File transfer was canceled.';
  }
  if (code === 'storage/retry-limit-exceeded' || msg.includes('network') || msg.includes('offline') || msg.includes('failed to fetch')) {
    return action === 'upload'
      ? 'Network error during upload. Check your connection and retry.'
      : 'Network error while loading file. Check your connection and retry.';
  }
  if (msg.includes('cors')) {
    return 'Cross-origin Storage access is blocked. Configure CORS on the Firebase Storage bucket for this site.';
  }
  if (code === 'storage/invalid-argument' || code === 'storage/invalid-format') {
    return 'Invalid file format or size for upload.';
  }
  if (action === 'download') {
    return 'Could not load this file right now. Please retry.';
  }
  if (action === 'delete') {
    return 'Could not remove this file right now.';
  }
  return 'Upload failed. If this continues, verify Firebase Storage is enabled and rules are published.';
}
