import { collection, getDocs, limit, orderBy, query } from 'firebase/firestore';
import { COLLECTIONS } from '../core/constants';
import { db } from '../core/firebase';
import {
  AppUser,
  BlockedUserLink,
  CallPrivacySettings,
  ChatMessage,
  ChatThread,
  HangoutRoom,
} from '../models/types';
import { ZappPersonalizationState } from '../theme/themeTypes';
import { blockUser, saveCallPrivacySettings } from './safetyService';

const BACKUP_META_KEY = 'zapp_last_backup_meta_v1';
const STORAGE_PREFS_KEY = 'zapp_storage_prefs_v1';
const SNAPSHOT_DB_NAME = 'zapp_backup_db';
const SNAPSHOT_STORE_NAME = 'snapshots';

export interface StoragePreferences {
  autoCompressUploads: boolean;
  lowBandwidthMedia: boolean;
}

export const DEFAULT_STORAGE_PREFS: StoragePreferences = {
  autoCompressUploads: true,
  lowBandwidthMedia: false,
};

export interface AppStorageReport {
  totalBrowserUsageBytes: number;
  browserQuotaBytes: number;
  localStorageTotalBytes: number;
  personalizationBytes: number;
  wallpaperImagesBytes: number;
  snapshotMetaBytes: number;
  cacheStorageCount: number;
  cacheStorageNames: string[];
  estimatedSnapshotBytes: number;
  hasLocalSnapshot: boolean;
  estimateSupported: boolean;
}

export interface BackupSummary {
  friendsCount: number;
  chatsCount: number;
  roomsCount: number;
  messagesCount: number;
  customThemesCount: number;
  blockedCount: number;
  includedMessages: boolean;
  includedPersonalization: boolean;
}

export interface ExportedMessageRecord {
  id: string;
  senderUid: string;
  text: string;
  deleted: boolean;
  timeIso: string;
  messageType?: string;
}

export interface ExportedChatRecord {
  chatId: string;
  members: string[];
  lastMessage: string;
  messages: ExportedMessageRecord[];
}

export interface ExportedRoomRecord {
  roomId: string;
  name: string;
  adminUid: string;
  members: string[];
  messages: ExportedMessageRecord[];
}

export interface ZappBackupPayload {
  app: 'Zapp';
  schemaVersion: 1;
  exportedAt: string;
  uid: string;
  username: string;
  summary: BackupSummary;
  data: {
    profile: {
      uid: string;
      displayName: string;
      username: string;
      bio: string;
    };
    callPrivacy?: Pick<CallPrivacySettings, 'callPrivacy' | 'silenceUnknownCallers' | 'relayOnlyIce'>;
    blockedUsers?: { blockedUid: string; reason: string }[];
    friends?: { uid: string; displayName: string; username: string }[];
    chats?: ExportedChatRecord[];
    rooms?: ExportedRoomRecord[];
    personalization?: ZappPersonalizationState;
  };
}

export interface ZappBackupArchive extends ZappBackupPayload {
  integrityHash: string;
}

export interface BackupMetaRecord {
  exportedAt: string;
  sizeBytes: number;
  summary: BackupSummary;
  source: 'download' | 'snapshot';
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  let val = bytes;
  let idx = 0;
  while (val >= 1024 && idx < units.length - 1) {
    val /= 1024;
    idx += 1;
  }
  return `${val >= 10 || idx === 0 ? val.toFixed(0) : val.toFixed(1)} ${units[idx]}`;
}

export function loadStoragePreferences(): StoragePreferences {
  if (typeof window === 'undefined') return { ...DEFAULT_STORAGE_PREFS };
  try {
    const raw = localStorage.getItem(STORAGE_PREFS_KEY);
    if (!raw) return { ...DEFAULT_STORAGE_PREFS };
    const parsed = JSON.parse(raw) as Partial<StoragePreferences>;
    return {
      autoCompressUploads:
        typeof parsed.autoCompressUploads === 'boolean' ? parsed.autoCompressUploads : true,
      lowBandwidthMedia:
        typeof parsed.lowBandwidthMedia === 'boolean' ? parsed.lowBandwidthMedia : false,
    };
  } catch {
    return { ...DEFAULT_STORAGE_PREFS };
  }
}

export function saveStoragePreferences(prefs: StoragePreferences): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota errors
  }
}

export function getLastBackupMeta(): BackupMetaRecord | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(BACKUP_META_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as BackupMetaRecord;
  } catch {
    return null;
  }
}

function saveLastBackupMeta(meta: BackupMetaRecord): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(BACKUP_META_KEY, JSON.stringify(meta));
  } catch {
    // Ignore quota errors
  }
}

function utf8ByteLength(value: string): number {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(value).length;
  }
  return value.length * 2;
}

export async function computeBackupIntegrityHash(payload: ZappBackupPayload): Promise<string> {
  const canonical = JSON.stringify(payload);
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const bytes = new TextEncoder().encode(canonical);
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  let acc = 2166136261;
  for (let i = 0; i < canonical.length; i += 1) {
    acc ^= canonical.charCodeAt(i);
    acc = Math.imul(acc, 16777619);
  }
  return `fnv1a_${(acc >>> 0).toString(16)}`;
}

export async function finalizeBackupArchive(payload: ZappBackupPayload): Promise<ZappBackupArchive> {
  const integrityHash = await computeBackupIntegrityHash(payload);
  return {
    ...payload,
    integrityHash,
  };
}

export async function parseAndVerifyBackup(
  rawJson: string,
): Promise<{ valid: true; archive: ZappBackupArchive } | { valid: false; error: string }> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { valid: false, error: 'Please pick a valid backup file.' };
  }

  if (!parsed || typeof parsed !== 'object') {
    return { valid: false, error: 'This backup file is not valid.' };
  }

  const candidate = parsed as Partial<ZappBackupArchive>;
  if (candidate.app !== 'Zapp' || candidate.schemaVersion !== 1 || !candidate.data || !candidate.summary) {
    return { valid: false, error: 'Not a Zapp backup file.' };
  }

  if (!candidate.integrityHash || typeof candidate.integrityHash !== 'string') {
    return { valid: false, error: 'This backup file is incomplete.' };
  }

  const payload: ZappBackupPayload = {
    app: candidate.app,
    schemaVersion: candidate.schemaVersion,
    exportedAt: String(candidate.exportedAt || ''),
    uid: String(candidate.uid || ''),
    username: String(candidate.username || ''),
    summary: candidate.summary,
    data: candidate.data,
  };

  const expected = await computeBackupIntegrityHash(payload);
  if (expected !== candidate.integrityHash) {
    return {
      valid: false,
      error: 'This backup file is damaged or changed.',
    };
  }

  return {
    valid: true,
    archive: {
      ...payload,
      integrityHash: candidate.integrityHash,
    },
  };
}

function openSnapshotDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(SNAPSHOT_DB_NAME, 1);
    req.onupgradeneeded = () => {
      const dbRef = req.result;
      if (!dbRef.objectStoreNames.contains(SNAPSHOT_STORE_NAME)) {
        dbRef.createObjectStore(SNAPSHOT_STORE_NAME, { keyPath: 'uid' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open snapshot storage'));
  });
}

export async function saveLocalSnapshot(archive: ZappBackupArchive): Promise<number> {
  const json = JSON.stringify(archive);
  const sizeBytes = utf8ByteLength(json);
  const dbRef = await openSnapshotDb();
  await new Promise<void>((resolve, reject) => {
    const tx = dbRef.transaction(SNAPSHOT_STORE_NAME, 'readwrite');
    tx.objectStore(SNAPSHOT_STORE_NAME).put({
      uid: archive.uid,
      archive,
      sizeBytes,
      savedAt: Date.now(),
    });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Failed to save snapshot'));
  });
  dbRef.close();
  saveLastBackupMeta({
    exportedAt: archive.exportedAt,
    sizeBytes,
    summary: archive.summary,
    source: 'snapshot',
  });
  return sizeBytes;
}

export async function loadLocalSnapshot(
  uid: string,
): Promise<{ archive: ZappBackupArchive; sizeBytes: number } | null> {
  try {
    const dbRef = await openSnapshotDb();
    const record = await new Promise<{ archive: ZappBackupArchive; sizeBytes: number } | null>(
      (resolve, reject) => {
        const tx = dbRef.transaction(SNAPSHOT_STORE_NAME, 'readonly');
        const req = tx.objectStore(SNAPSHOT_STORE_NAME).get(uid);
        req.onsuccess = () => {
          const val = req.result as { archive: ZappBackupArchive; sizeBytes: number } | undefined;
          resolve(val ? { archive: val.archive, sizeBytes: val.sizeBytes } : null);
        };
        req.onerror = () => reject(req.error);
      },
    );
    dbRef.close();
    return record;
  } catch {
    return null;
  }
}

export async function deleteLocalSnapshot(uid: string): Promise<void> {
  try {
    const dbRef = await openSnapshotDb();
    await new Promise<void>((resolve, reject) => {
      const tx = dbRef.transaction(SNAPSHOT_STORE_NAME, 'readwrite');
      tx.objectStore(SNAPSHOT_STORE_NAME).delete(uid);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    dbRef.close();
  } catch {
    // Ignore if unavailable
  }
}

export async function measureAppStorage(
  uid: string,
  personalization: ZappPersonalizationState,
): Promise<AppStorageReport> {
  let localStorageTotalBytes = 0;
  let personalizationBytes = 0;
  let snapshotMetaBytes = 0;

  if (typeof window !== 'undefined' && window.localStorage) {
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      if (!key) continue;
      const val = localStorage.getItem(key) || '';
      const bytes = utf8ByteLength(key) + utf8ByteLength(val);
      localStorageTotalBytes += bytes;
      if (
        key === 'zapp_simple_theme_v1' ||
        key === 'zapp_personalization_v1' ||
        key === 'zapp_theme'
      ) {
        personalizationBytes += bytes;
      } else if (key === BACKUP_META_KEY) {
        snapshotMetaBytes += bytes;
      }
    }
  }

  let wallpaperImagesBytes = 0;
  if (personalization.appBackground.customImageDataUrl) {
    wallpaperImagesBytes += utf8ByteLength(personalization.appBackground.customImageDataUrl);
  }
  if (personalization.chatAppearance.defaultWallpaper.customImageDataUrl) {
    wallpaperImagesBytes += utf8ByteLength(
      personalization.chatAppearance.defaultWallpaper.customImageDataUrl,
    );
  }
  Object.values(personalization.chatAppearance.perChatWallpapers).forEach((wp) => {
    if (wp.customImageDataUrl) {
      wallpaperImagesBytes += utf8ByteLength(wp.customImageDataUrl);
    }
  });

  let totalBrowserUsageBytes = localStorageTotalBytes;
  let browserQuotaBytes = 0;
  let estimateSupported = false;

  if (typeof navigator !== 'undefined' && navigator.storage?.estimate) {
    try {
      const est = await navigator.storage.estimate();
      estimateSupported = true;
      totalBrowserUsageBytes = est.usage ?? localStorageTotalBytes;
      browserQuotaBytes = est.quota ?? 0;
    } catch {
      // Fallback to localStorage estimate
    }
  }

  let cacheStorageNames: string[] = [];
  if (typeof window !== 'undefined' && 'caches' in window) {
    try {
      cacheStorageNames = await window.caches.keys();
    } catch {
      cacheStorageNames = [];
    }
  }

  const snap = await loadLocalSnapshot(uid);

  return {
    totalBrowserUsageBytes,
    browserQuotaBytes,
    localStorageTotalBytes,
    personalizationBytes,
    wallpaperImagesBytes,
    snapshotMetaBytes,
    cacheStorageCount: cacheStorageNames.length,
    cacheStorageNames,
    estimatedSnapshotBytes: snap?.sizeBytes || 0,
    hasLocalSnapshot: Boolean(snap),
    estimateSupported,
  };
}

export async function clearOfflineCaches(): Promise<number> {
  if (typeof window === 'undefined' || !('caches' in window)) return 0;
  try {
    const keys = await window.caches.keys();
    await Promise.all(keys.map((k) => window.caches.delete(k)));
    return keys.length;
  } catch {
    return 0;
  }
}

function toIsoString(ts?: { toMillis?: () => number }): string {
  const ms = ts?.toMillis?.();
  return ms ? new Date(ms).toISOString() : new Date().toISOString();
}

export async function createZappBackup(params: {
  currentUser: AppUser;
  friends: AppUser[];
  chats: ChatThread[];
  rooms: HangoutRoom[];
  callPrivacy: CallPrivacySettings;
  blockedUsers: BlockedUserLink[];
  personalization: ZappPersonalizationState;
  includeMessages: boolean;
  includePersonalization: boolean;
}): Promise<ZappBackupArchive> {
  const exportedChats: ExportedChatRecord[] = [];
  const exportedRooms: ExportedRoomRecord[] = [];
  let messagesCount = 0;

  for (const chat of params.chats) {
    const exportedMsgs: ExportedMessageRecord[] = [];
    if (params.includeMessages) {
      try {
        const snap = await getDocs(
          query(
            collection(db, COLLECTIONS.CHATS, chat.id, COLLECTIONS.MESSAGES),
            orderBy('time', 'asc'),
            limit(150),
          ),
        );
        snap.docs.forEach((d) => {
          const m = d.data() as Omit<ChatMessage, 'id'>;
          exportedMsgs.push({
            id: d.id,
            senderUid: m.senderUid,
            text: m.deleted ? '' : m.text,
            deleted: Boolean(m.deleted),
            timeIso: toIsoString(m.time),
            messageType: m.messageType,
          });
        });
        messagesCount += exportedMsgs.length;
      } catch {
        // Continue exporting remaining threads if one fails
      }
    }
    exportedChats.push({
      chatId: chat.id,
      members: chat.members,
      lastMessage: chat.lastMessage,
      messages: exportedMsgs,
    });
  }

  for (const room of params.rooms) {
    const exportedMsgs: ExportedMessageRecord[] = [];
    if (params.includeMessages) {
      try {
        const snap = await getDocs(
          query(
            collection(db, COLLECTIONS.ROOMS, room.id, COLLECTIONS.MESSAGES),
            orderBy('time', 'asc'),
            limit(100),
          ),
        );
        snap.docs.forEach((d) => {
          const m = d.data() as Omit<ChatMessage, 'id'>;
          exportedMsgs.push({
            id: d.id,
            senderUid: m.senderUid,
            text: m.deleted ? '' : m.text,
            deleted: Boolean(m.deleted),
            timeIso: toIsoString(m.time),
            messageType: m.messageType,
          });
        });
        messagesCount += exportedMsgs.length;
      } catch {
        // Continue exporting remaining rooms
      }
    }
    exportedRooms.push({
      roomId: room.id,
      name: room.name,
      adminUid: room.adminUid,
      members: room.members,
      messages: exportedMsgs,
    });
  }

  const summary: BackupSummary = {
    friendsCount: params.friends.length,
    chatsCount: exportedChats.length,
    roomsCount: exportedRooms.length,
    messagesCount,
    customThemesCount: params.includePersonalization ? params.personalization.customThemes.length : 0,
    blockedCount: params.blockedUsers.length,
    includedMessages: params.includeMessages,
    includedPersonalization: params.includePersonalization,
  };

  const payload: ZappBackupPayload = {
    app: 'Zapp',
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    uid: params.currentUser.uid,
    username: params.currentUser.username,
    summary,
    data: {
      profile: {
        uid: params.currentUser.uid,
        displayName: params.currentUser.displayName,
        username: params.currentUser.username,
        bio: params.currentUser.bio,
      },
      callPrivacy: {
        callPrivacy: params.callPrivacy.callPrivacy,
        silenceUnknownCallers: params.callPrivacy.silenceUnknownCallers,
        relayOnlyIce: params.callPrivacy.relayOnlyIce,
      },
      blockedUsers: params.blockedUsers.map((b) => ({
        blockedUid: b.blockedUid,
        reason: b.reason || '',
      })),
      friends: params.friends.map((f) => ({
        uid: f.uid,
        displayName: f.displayName,
        username: f.username,
      })),
      chats: exportedChats,
      rooms: exportedRooms,
      ...(params.includePersonalization ? { personalization: params.personalization } : {}),
    },
  };

  return finalizeBackupArchive(payload);
}

export function downloadBackupFile(archive: ZappBackupArchive): number {
  const json = JSON.stringify(archive, null, 2);
  const sizeBytes = utf8ByteLength(json);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const safeUser = (archive.username || 'zapp').replace(/[^a-z0-9_-]/gi, '_');
  const dateStamp = new Date().toISOString().slice(0, 10);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `zapp-backup-${safeUser}-${dateStamp}.json`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);

  saveLastBackupMeta({
    exportedAt: archive.exportedAt,
    sizeBytes,
    summary: archive.summary,
    source: 'download',
  });
  return sizeBytes;
}

export async function restoreZappBackup(params: {
  archive: ZappBackupArchive;
  myUid: string;
  restorePersonalization: boolean;
  restorePrivacyAndBlocks: boolean;
  onImportPersonalization: (state: Partial<ZappPersonalizationState>) => void;
  onPrivacySynced?: (
    next: Pick<CallPrivacySettings, 'callPrivacy' | 'silenceUnknownCallers' | 'relayOnlyIce'>,
  ) => void;
}): Promise<{ restoredItems: string[] }> {
  const restoredItems: string[] = [];

  if (params.restorePersonalization && params.archive.data.personalization) {
    params.onImportPersonalization(params.archive.data.personalization);
    restoredItems.push('Themes, wallpapers & chat styles');
  }

  if (params.restorePrivacyAndBlocks) {
    if (params.archive.data.callPrivacy) {
      const nextPrivacy = {
        callPrivacy: params.archive.data.callPrivacy.callPrivacy,
        silenceUnknownCallers: Boolean(params.archive.data.callPrivacy.silenceUnknownCallers),
        relayOnlyIce: Boolean(params.archive.data.callPrivacy.relayOnlyIce),
      };
      await saveCallPrivacySettings(params.myUid, nextPrivacy);
      params.onPrivacySynced?.(nextPrivacy);
      restoredItems.push('Call privacy settings');
    }

    const blocked = params.archive.data.blockedUsers || [];
    if (blocked.length > 0) {
      let restoredBlockCount = 0;
      for (const entry of blocked) {
        if (entry.blockedUid && entry.blockedUid !== params.myUid) {
          try {
            await blockUser(params.myUid, entry.blockedUid, entry.reason || 'Restored from backup');
            restoredBlockCount += 1;
          } catch {
            // Skip deleted or invalid user records cleanly
          }
        }
      }
      if (restoredBlockCount > 0) {
        restoredItems.push(`${restoredBlockCount} blocked user(s)`);
      }
    }
  }

  return { restoredItems };
}
