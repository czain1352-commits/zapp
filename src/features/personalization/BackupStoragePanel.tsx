import React, { useCallback, useEffect, useState } from 'react';
import {
  Check,
  Database,
  Download,
  FileCheck2,
  HardDrive,
  ImageOff,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  AppUser,
  BlockedUserLink,
  CallPrivacySettings,
  ChatThread,
  HangoutRoom,
} from '../../models/types';
import {
  AppStorageReport,
  BackupMetaRecord,
  clearOfflineCaches,
  createZappBackup,
  deleteLocalSnapshot,
  downloadBackupFile,
  formatBytes,
  getLastBackupMeta,
  loadLocalSnapshot,
  loadStoragePreferences,
  measureAppStorage,
  parseAndVerifyBackup,
  restoreZappBackup,
  saveLocalSnapshot,
  saveStoragePreferences,
  StoragePreferences,
  ZappBackupArchive,
} from '../../services/backupStorageService';
import { useZappTheme } from '../../theme/ThemeProvider';

export interface BackupStorageContext {
  currentUser: AppUser;
  friends: AppUser[];
  chats: ChatThread[];
  rooms: HangoutRoom[];
  callPrivacy: CallPrivacySettings;
  blockedUsers: BlockedUserLink[];
  onPrivacySynced?: (
    next: Pick<CallPrivacySettings, 'callPrivacy' | 'silenceUnknownCallers' | 'relayOnlyIce'>,
  ) => void;
}

export const BackupStoragePanel: React.FC<{ context: BackupStorageContext }> = ({ context }) => {
  const { state, clearWallpaperImages, importPersonalizationState } = useZappTheme();

  const [report, setReport] = useState<AppStorageReport | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [lastBackup, setLastBackup] = useState<BackupMetaRecord | null>(() => getLastBackupMeta());
  const [prefs, setPrefs] = useState<StoragePreferences>(() => loadStoragePreferences());

  const [includeMessages, setIncludeMessages] = useState(true);
  const [includePersonalization, setIncludePersonalization] = useState(true);
  const [busyAction, setBusyAction] = useState<'download' | 'snapshot' | 'restore' | 'clean' | null>(null);
  const [notice, setNotice] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  const [pendingArchive, setPendingArchive] = useState<ZappBackupArchive | null>(null);
  const [restoreThemes, setRestoreThemes] = useState(true);
  const [restorePrivacy, setRestorePrivacy] = useState(true);

  const refreshStorage = useCallback(async () => {
    setRefreshing(true);
    try {
      const next = await measureAppStorage(context.currentUser.uid, state);
      setReport(next);
      setLastBackup(getLastBackupMeta());
    } finally {
      setRefreshing(false);
    }
  }, [context.currentUser.uid, state]);

  useEffect(() => {
    void refreshStorage();
  }, [refreshStorage]);

  const togglePref = (key: keyof StoragePreferences) => {
    const next = { ...prefs, [key]: !prefs[key] };
    setPrefs(next);
    saveStoragePreferences(next);
  };

  const handleExportDownload = async () => {
    setBusyAction('download');
    setNotice(null);
    try {
      const archive = await createZappBackup({
        currentUser: context.currentUser,
        friends: context.friends,
        chats: context.chats,
        rooms: context.rooms,
        callPrivacy: context.callPrivacy,
        blockedUsers: context.blockedUsers,
        personalization: state,
        includeMessages,
        includePersonalization,
      });
      const bytes = downloadBackupFile(archive);
      await refreshStorage();
      setNotice({
        tone: 'success',
        text: `Backup downloaded (${formatBytes(bytes)}).`,
      });
    } catch (err) {
      setNotice({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Could not create backup.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleSaveSnapshot = async () => {
    setBusyAction('snapshot');
    setNotice(null);
    try {
      const archive = await createZappBackup({
        currentUser: context.currentUser,
        friends: context.friends,
        chats: context.chats,
        rooms: context.rooms,
        callPrivacy: context.callPrivacy,
        blockedUsers: context.blockedUsers,
        personalization: state,
        includeMessages,
        includePersonalization,
      });
      const bytes = await saveLocalSnapshot(archive);
      await refreshStorage();
      setNotice({
        tone: 'success',
        text: `Saved on this device (${formatBytes(bytes)}).`,
      });
    } catch {
      setNotice({
        tone: 'error',
        text: 'Could not save on device. Try Download Backup.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleDownloadSnapshot = async () => {
    setNotice(null);
    const snap = await loadLocalSnapshot(context.currentUser.uid);
    if (!snap) {
      setNotice({ tone: 'error', text: 'No saved device backup found.' });
      return;
    }
    const bytes = downloadBackupFile(snap.archive);
    setNotice({ tone: 'success', text: `Downloaded (${formatBytes(bytes)}).` });
  };

  const handleLoadSnapshotForRestore = async () => {
    setNotice(null);
    const snap = await loadLocalSnapshot(context.currentUser.uid);
    if (!snap) {
      setNotice({ tone: 'error', text: 'No saved device backup found.' });
      return;
    }
    setPendingArchive(snap.archive);
    setRestoreThemes(Boolean(snap.archive.data.personalization));
    setRestorePrivacy(Boolean(snap.archive.data.callPrivacy || snap.archive.data.blockedUsers?.length));
  };

  const handleSelectBackupFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setNotice(null);
    try {
      const raw = await file.text();
      const verified = await parseAndVerifyBackup(raw);
      if (!verified.valid) {
        setNotice({ tone: 'error', text: verified.error });
        setPendingArchive(null);
        return;
      }
      setPendingArchive(verified.archive);
      setRestoreThemes(Boolean(verified.archive.data.personalization));
      setRestorePrivacy(
        Boolean(verified.archive.data.callPrivacy || verified.archive.data.blockedUsers?.length),
      );
      setNotice({
        tone: 'success',
        text: 'Backup ready. Tap Restore Now below.',
      });
    } catch {
      setNotice({ tone: 'error', text: 'Could not open this file.' });
    }
  };

  const handleConfirmRestore = async () => {
    if (!pendingArchive) return;
    setBusyAction('restore');
    setNotice(null);
    try {
      const res = await restoreZappBackup({
        archive: pendingArchive,
        myUid: context.currentUser.uid,
        restorePersonalization: restoreThemes,
        restorePrivacyAndBlocks: restorePrivacy,
        onImportPersonalization: importPersonalizationState,
        onPrivacySynced: context.onPrivacySynced,
      });
      setPendingArchive(null);
      await refreshStorage();
      setNotice({
        tone: 'success',
        text:
          res.restoredItems.length > 0
            ? `Restored: ${res.restoredItems.join(' & ')}.`
            : 'Nothing selected.',
      });
    } catch (err) {
      setNotice({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Could not restore.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleClearWallpapers = async () => {
    setBusyAction('clean');
    setNotice(null);
    try {
      const saved = report?.wallpaperImagesBytes || 0;
      clearWallpaperImages();
      setTimeout(() => {
        void refreshStorage();
      }, 100);
      setNotice({
        tone: 'success',
        text: `Wallpapers cleared (${formatBytes(saved)} freed).`,
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleClearOfflineCache = async () => {
    setBusyAction('clean');
    setNotice(null);
    try {
      const clearedCount = await clearOfflineCaches();
      await refreshStorage();
      setNotice({
        tone: 'success',
        text: clearedCount > 0 ? 'App cache cleared.' : 'Cache is already empty.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleDeleteSnapshot = async () => {
    setBusyAction('clean');
    setNotice(null);
    try {
      await deleteLocalSnapshot(context.currentUser.uid);
      await refreshStorage();
      setNotice({ tone: 'success', text: 'Device backup deleted.' });
    } finally {
      setBusyAction(null);
    }
  };

  const usedPercent =
    report && report.browserQuotaBytes > 0
      ? Math.min(100, Math.max(2, Math.round((report.totalBrowserUsageBytes / report.browserQuotaBytes) * 100)))
      : 0;

  return (
    <div className="space-y-4 zapp-enter">
      {notice && (
        <div
          className={`rounded-2xl px-4 py-3 text-xs font-semibold border flex items-center gap-2 zapp-enter ${
            notice.tone === 'success'
              ? 'bg-emerald-500/12 border-emerald-500/30 text-emerald-300'
              : 'bg-rose-500/12 border-rose-500/30 text-rose-300'
          }`}
        >
          {notice.tone === 'success' ? (
            <Check className="w-4 h-4 shrink-0" />
          ) : (
            <RotateCcw className="w-4 h-4 shrink-0" />
          )}
          <span>{notice.text}</span>
        </div>
      )}

      {/* 1. Storage Usage & Cleanup */}
      <div className="zapp-card rounded-3xl p-5 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[var(--zapp-surface)] border border-[var(--zapp-border)] flex items-center justify-center shrink-0">
              <HardDrive className="w-5 h-5 zapp-icon-accent" />
            </div>
            <div>
              <h2 className="text-lg font-bold tracking-tight">Storage</h2>
              <p className="text-xs text-[var(--zapp-muted)]">
                Space used on this device
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void refreshStorage()}
            disabled={refreshing}
            aria-label="Refresh storage"
            className="zapp-btn-secondary h-9 px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>

        {/* Quota Bar */}
        <div className="p-4 rounded-2xl bg-[var(--zapp-surface)] border border-[var(--zapp-border)] space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold">
              Used:{' '}
              <span className="text-[var(--zapp-primary)]">
                {report ? formatBytes(report.totalBrowserUsageBytes) : 'Checking...'}
              </span>
            </span>
            {report && report.browserQuotaBytes > 0 && (
              <span className="text-[var(--zapp-muted)]">
                of {formatBytes(report.browserQuotaBytes)}
              </span>
            )}
          </div>
          <div className="h-2.5 rounded-full bg-black/20 overflow-hidden">
            <div
              className="h-full rounded-full transition-all duration-500"
              style={{
                width: `${report ? usedPercent : 8}%`,
                background: 'linear-gradient(90deg, var(--zapp-primary), var(--zapp-secondary))',
              }}
            />
          </div>
        </div>

        {/* Breakdown Rows */}
        <div className="divide-y divide-[var(--zapp-border)] rounded-2xl border border-[var(--zapp-border)] bg-[var(--zapp-surface)]/60">
          <div className="p-3.5 flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold">Themes &amp; Settings</p>
              <p className="text-[11px] text-[var(--zapp-muted)]">
                Your saved colors and chat style
              </p>
            </div>
            <span className="text-xs font-mono font-bold">
              {report ? formatBytes(report.personalizationBytes) : '—'}
            </span>
          </div>

          <div className="p-3.5 flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold">Wallpapers</p>
              <p className="text-[11px] text-[var(--zapp-muted)]">
                Saved background photos
              </p>
            </div>
            <div className="flex items-center gap-2.5 shrink-0">
              <span className="text-xs font-mono font-bold">
                {report ? formatBytes(report.wallpaperImagesBytes) : '—'}
              </span>
              <button
                type="button"
                disabled={!report || report.wallpaperImagesBytes === 0 || busyAction === 'clean'}
                onClick={() => void handleClearWallpapers()}
                className="zapp-btn-secondary h-8 px-2.5 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 disabled:opacity-40"
              >
                <ImageOff className="w-3 h-3" />
                Clear
              </button>
            </div>
          </div>

          <div className="p-3.5 flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold">App Cache</p>
              <p className="text-[11px] text-[var(--zapp-muted)]">
                {report
                  ? `${report.cacheStorageCount} saved items`
                  : 'Checking...'}
              </p>
            </div>
            <button
              type="button"
              disabled={!report || report.cacheStorageCount === 0 || busyAction === 'clean'}
              onClick={() => void handleClearOfflineCache()}
              className="zapp-btn-secondary h-8 px-3 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 disabled:opacity-40 shrink-0"
            >
              <Trash2 className="w-3 h-3" />
              Clear
            </button>
          </div>

          <div className="p-3.5 flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold">Device Backup</p>
              <p className="text-[11px] text-[var(--zapp-muted)]">
                {report?.hasLocalSnapshot ? 'Saved on this device' : 'Not saved yet'}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span className="text-xs font-mono font-bold">
                {report ? formatBytes(report.estimatedSnapshotBytes) : '—'}
              </span>
              {report?.hasLocalSnapshot && (
                <button
                  type="button"
                  disabled={busyAction === 'clean'}
                  onClick={() => void handleDeleteSnapshot()}
                  aria-label="Delete device backup"
                  className="zapp-btn-secondary w-8 h-8 rounded-lg flex items-center justify-center text-rose-400"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Media & Network Storage Preferences */}
        <div className="grid gap-2.5 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => togglePref('autoCompressUploads')}
            className="p-3.5 rounded-2xl border border-[var(--zapp-border)] bg-[var(--zapp-surface)] flex items-center justify-between gap-3 text-left"
          >
            <div>
              <p className="text-xs font-semibold">Save Photo Space</p>
              <p className="text-[11px] text-[var(--zapp-muted)]">
                Shrink photos before saving
              </p>
            </div>
            <span
              className={`px-2.5 py-0.5 rounded-lg text-[11px] font-bold shrink-0 ${
                prefs.autoCompressUploads ? 'zapp-btn-primary' : 'zapp-btn-secondary'
              }`}
            >
              {prefs.autoCompressUploads ? 'ON' : 'OFF'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => togglePref('lowBandwidthMedia')}
            className="p-3.5 rounded-2xl border border-[var(--zapp-border)] bg-[var(--zapp-surface)] flex items-center justify-between gap-3 text-left"
          >
            <div>
              <p className="text-xs font-semibold">Data Saver</p>
              <p className="text-[11px] text-[var(--zapp-muted)]">
                Use less mobile data
              </p>
            </div>
            <span
              className={`px-2.5 py-0.5 rounded-lg text-[11px] font-bold shrink-0 ${
                prefs.lowBandwidthMedia ? 'zapp-btn-primary' : 'zapp-btn-secondary'
              }`}
            >
              {prefs.lowBandwidthMedia ? 'ON' : 'OFF'}
            </span>
          </button>
        </div>
      </div>

      {/* 2. Backup Account & Chat Data */}
      <div className="zapp-card rounded-3xl p-5 space-y-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-[var(--zapp-surface)] border border-[var(--zapp-border)] flex items-center justify-center shrink-0">
            <Database className="w-5 h-5 zapp-icon-accent" />
          </div>
          <div>
            <h3 className="text-base font-bold">Backup</h3>
            <p className="text-xs text-[var(--zapp-muted)]">
              Save a copy of your chats, friends, and settings.
            </p>
          </div>
        </div>

        {lastBackup && (
          <div className="p-3.5 rounded-2xl bg-[var(--zapp-surface)] border border-[var(--zapp-border)] flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 min-w-0">
              <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
              <span className="truncate">
                Last backup ({lastBackup.source === 'snapshot' ? 'Device' : 'File'}):{' '}
                <strong>{new Date(lastBackup.exportedAt).toLocaleString()}</strong>
              </span>
            </div>
            <span className="text-[11px] text-[var(--zapp-muted)] font-mono">
              {formatBytes(lastBackup.sizeBytes)} · {lastBackup.summary.messagesCount} msgs
            </span>
          </div>
        )}

        <div className="grid gap-2.5 sm:grid-cols-2">
          <label className="p-3 rounded-2xl border border-[var(--zapp-border)] bg-[var(--zapp-surface)] flex items-center gap-2.5 text-xs font-medium cursor-pointer">
            <input
              type="checkbox"
              checked={includeMessages}
              onChange={(e) => setIncludeMessages(e.target.checked)}
              className="w-4 h-4 accent-[var(--zapp-primary)]"
            />
            <span>Chats &amp; Rooms</span>
          </label>

          <label className="p-3 rounded-2xl border border-[var(--zapp-border)] bg-[var(--zapp-surface)] flex items-center gap-2.5 text-xs font-medium cursor-pointer">
            <input
              type="checkbox"
              checked={includePersonalization}
              onChange={(e) => setIncludePersonalization(e.target.checked)}
              className="w-4 h-4 accent-[var(--zapp-primary)]"
            />
            <span>Themes &amp; Wallpapers</span>
          </label>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            disabled={busyAction !== null}
            onClick={() => void handleExportDownload()}
            className="zapp-btn-primary h-10 px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            <Download className="w-4 h-4" />
            {busyAction === 'download' ? 'Saving...' : 'Download Backup'}
          </button>

          <button
            type="button"
            disabled={busyAction !== null}
            onClick={() => void handleSaveSnapshot()}
            className="zapp-btn-secondary h-10 px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            <Database className="w-4 h-4 zapp-icon-accent" />
            {busyAction === 'snapshot' ? 'Saving...' : 'Save on Device'}
          </button>

          {report?.hasLocalSnapshot && (
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => void handleDownloadSnapshot()}
              className="zapp-btn-secondary h-10 px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              Download Saved Copy
            </button>
          )}
        </div>
      </div>

      {/* 3. Restore from Backup */}
      <div className="zapp-card rounded-3xl p-5 space-y-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-[var(--zapp-surface)] border border-[var(--zapp-border)] flex items-center justify-center shrink-0">
            <Upload className="w-5 h-5 zapp-icon-accent" />
          </div>
          <div>
            <h3 className="text-base font-bold">Restore</h3>
            <p className="text-xs text-[var(--zapp-muted)]">
              Bring back your themes, privacy settings, and blocked list from a backup.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <label className="zapp-btn-secondary h-10 px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer">
            <Upload className="w-4 h-4 zapp-icon-accent" />
            Choose Backup File
            <input
              type="file"
              accept=".json,application/json"
              onChange={(e) => void handleSelectBackupFile(e)}
              className="sr-only"
            />
          </label>

          {report?.hasLocalSnapshot && (
            <button
              type="button"
              onClick={() => void handleLoadSnapshotForRestore()}
              className="zapp-btn-secondary h-10 px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <FileCheck2 className="w-4 h-4 zapp-icon-accent" />
              Load Device Backup
            </button>
          )}
        </div>

        {pendingArchive && (
          <div className="p-4 rounded-2xl border border-[var(--zapp-primary)] bg-[var(--zapp-surface)] space-y-3 zapp-enter">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <FileCheck2 className="w-4 h-4 text-emerald-400" />
                <span className="text-xs font-bold">
                  Backup · @{pendingArchive.username}
                </span>
              </div>
              <span className="text-[11px] text-[var(--zapp-muted)]">
                {new Date(pendingArchive.exportedAt).toLocaleString()}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
              <div className="p-2 rounded-xl bg-[var(--zapp-card)] border border-[var(--zapp-border)]">
                <span className="text-[var(--zapp-muted)]">Chats:</span>{' '}
                <strong>{pendingArchive.summary.chatsCount}</strong>
              </div>
              <div className="p-2 rounded-xl bg-[var(--zapp-card)] border border-[var(--zapp-border)]">
                <span className="text-[var(--zapp-muted)]">Messages:</span>{' '}
                <strong>{pendingArchive.summary.messagesCount}</strong>
              </div>
              <div className="p-2 rounded-xl bg-[var(--zapp-card)] border border-[var(--zapp-border)]">
                <span className="text-[var(--zapp-muted)]">Rooms:</span>{' '}
                <strong>{pendingArchive.summary.roomsCount}</strong>
              </div>
              <div className="p-2 rounded-xl bg-[var(--zapp-card)] border border-[var(--zapp-border)]">
                <span className="text-[var(--zapp-muted)]">Themes:</span>{' '}
                <strong>{pendingArchive.summary.customThemesCount}</strong>
              </div>
            </div>

            <div className="space-y-2 text-xs">
              {pendingArchive.data.personalization && (
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={restoreThemes}
                    onChange={(e) => setRestoreThemes(e.target.checked)}
                    className="w-4 h-4 accent-[var(--zapp-primary)]"
                  />
                  <span>Themes &amp; Wallpapers</span>
                </label>
              )}
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={restorePrivacy}
                  onChange={(e) => setRestorePrivacy(e.target.checked)}
                  className="w-4 h-4 accent-[var(--zapp-primary)]"
                />
                <span>
                  Call Privacy &amp; Blocked ({pendingArchive.summary.blockedCount})
                </span>
              </label>
            </div>

            <div className="flex items-center gap-2 justify-end">
              <button
                type="button"
                onClick={() => setPendingArchive(null)}
                className="zapp-btn-secondary h-9 px-3.5 rounded-xl text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyAction === 'restore' || (!restoreThemes && !restorePrivacy)}
                onClick={() => void handleConfirmRestore()}
                className="zapp-btn-primary h-9 px-4 rounded-xl text-xs font-semibold disabled:opacity-50"
              >
                {busyAction === 'restore' ? 'Restoring...' : 'Restore Now'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
