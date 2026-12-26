import React, { useEffect, useState } from 'react';
import { Camera, Check, Edit3, X } from 'lucide-react';
import { UserAvatar } from '../../components/UserAvatar';
import { AuroraHeroBanner, AvatarHalo, GlassSurface, NeonPillButton } from '../../components/ui';
import { AVATAR_PRESETS } from '../../core/constants';
import { compressAvatarImage, normalizeUsername } from '../../core/utils';
import {
  AbuseReport,
  AppUser,
  BlockedUserLink,
  CallPrivacySettings,
} from '../../models/types';
import { logoutUser } from '../../services/authService';
import {
  registerWebPushSubscription,
  requestCallNotificationPermission,
  syncFcmPushToken,
} from '../../services/notificationService';
import { fetchMyStatuses } from '../../services/statusService';
import { getUserEmail, updateUserProfile } from '../../services/userService';
import { BackupStorageContext } from '../personalization/BackupStoragePanel';
import { PersonalizationHub, StudioSection } from '../personalization/PersonalizationHub';
import { WoodenLeafCorner } from '../../components/WoodenNatureDecor';
import { MaterialDecorCorner } from '../../components/MaterialDecor';
import { useZappTheme } from '../../theme/ThemeProvider';

export const ProfileView: React.FC<{
  currentUser: AppUser;
  darkMode: boolean;
  onToggleTheme: () => void;
  initialSection?: StudioSection;
  initialSectionKey?: number;
  friendsCount?: number;
  chatsCount?: number;
  groupsCount?: number;
  statusCount?: number;
  onNotificationPermissionChanged?: (perm: string) => void;
  callSecurity?: {
    privacy: CallPrivacySettings;
    blockedUsers: BlockedUserLink[];
    myReports: AbuseReport[];
    usersMap: Record<string, AppUser>;
    onUpdatePrivacy: (
      patch: Partial<Pick<CallPrivacySettings, 'callPrivacy' | 'silenceUnknownCallers' | 'relayOnlyIce'>>,
    ) => void;
    onUnblockUser: (targetUid: string) => void;
  };
  backupContext?: BackupStorageContext;
}> = ({
  currentUser,
  initialSection,
  initialSectionKey,
  friendsCount,
  chatsCount,
  groupsCount,
  statusCount,
  onNotificationPermissionChanged,
  callSecurity,
  backupContext,
}) => {
  const { isWoodenNature, visualSkin } = useZappTheme();
  const [displayName, setDisplayName] = useState(currentUser.displayName);
  const [username, setUsername] = useState(currentUser.username);
  const [bio, setBio] = useState(currentUser.bio);
  const [photoUrl, setPhotoUrl] = useState(currentUser.photoUrl);
  const [email, setEmail] = useState('');
  const [liveStatusCount, setLiveStatusCount] = useState<number>(statusCount ?? 0);
  const [heroEditing, setHeroEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState('');
  const [error, setError] = useState('');
  const [notifPermission, setNotifPermission] = useState<string>(
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported',
  );

  useEffect(() => {
    setDisplayName(currentUser.displayName);
    setUsername(currentUser.username);
    setBio(currentUser.bio);
    setPhotoUrl(currentUser.photoUrl);
  }, [currentUser]);

  useEffect(() => {
    void getUserEmail(currentUser.uid).then(setEmail).catch(() => {});
  }, [currentUser.uid]);

  useEffect(() => {
    if (typeof statusCount === 'number') {
      setLiveStatusCount(statusCount);
      return;
    }
    let cancelled = false;
    void fetchMyStatuses(currentUser.uid)
      .then((items) => {
        if (!cancelled) setLiveStatusCount(items.length);
      })
      .catch(() => {});
    const onUpdated = () => {
      void fetchMyStatuses(currentUser.uid)
        .then((items) => {
          if (!cancelled) setLiveStatusCount(items.length);
        })
        .catch(() => {});
    };
    window.addEventListener('zapp:status-updated', onUpdated);
    return () => {
      cancelled = true;
      window.removeEventListener('zapp:status-updated', onUpdated);
    };
  }, [currentUser.uid, statusCount]);

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    try {
      const compressed = await compressAvatarImage(file);
      setPhotoUrl(compressed);
    } catch {
      setError('Could not process that image file.');
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    setSavedNotice('');
    try {
      await updateUserProfile({
        uid: currentUser.uid,
        currentUsername: currentUser.username,
        displayName,
        username,
        bio,
        photoUrl,
      });
      setSavedNotice('Profile saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update profile.');
    } finally {
      setSaving(false);
    }
  };

  const requestNotifications = async () => {
    const perm = await requestCallNotificationPermission();
    setNotifPermission(perm);
    onNotificationPermissionChanged?.(perm);
    if (perm === 'granted') {
      await registerWebPushSubscription(currentUser.uid);
      void syncFcmPushToken(currentUser.uid);
    }
  };

  const resolvedFriendsCount =
    typeof friendsCount === 'number'
      ? friendsCount
      : backupContext?.chats
        ? backupContext.chats.length
        : 0;
  const resolvedGroupsCount =
    typeof groupsCount === 'number'
      ? groupsCount
      : backupContext?.rooms
        ? backupContext.rooms.length
        : 0;

  const renderProfileFields = (compact = false) => (
    <div className={compact ? 'space-y-4' : 'p-5 sm:p-6 space-y-5'}>
      <div className="space-y-2">
        <p className="text-xs font-semibold text-[var(--zapp-text-muted)]">
          Upload a photo or choose a Zapp avatar
        </p>
        <div className="flex flex-wrap gap-2">
          {AVATAR_PRESETS.map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => setPhotoUrl(preset)}
              className={`p-0.5 rounded-full border-2 transition-all active:scale-95 ${
                photoUrl === preset
                  ? 'border-[var(--zapp-accent)] scale-105 shadow-[0_0_12px_rgba(34,211,238,0.4)]'
                  : 'border-transparent hover:border-[var(--zapp-accent)]/60'
              }`}
            >
              <UserAvatar photoUrl={preset} name={displayName} size="xs" />
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <label className="block text-xs font-semibold text-[var(--zapp-text-muted)]">
            Display name
          </label>
          <input
            type="text"
            required
            maxLength={60}
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            className="zapp-input w-full h-11 px-4 rounded-full text-sm"
          />
        </div>

        <div className="space-y-1.5">
          <label className="block text-xs font-semibold text-[var(--zapp-text-muted)]">
            Username
          </label>
          <input
            type="text"
            required
            value={username}
            onChange={(e) => setUsername(normalizeUsername(e.target.value))}
            className="zapp-input w-full h-11 px-4 rounded-full text-sm"
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <label className="block text-xs font-semibold text-[var(--zapp-text-muted)]">
          Bio
        </label>
        <textarea
          rows={2}
          maxLength={200}
          value={bio}
          onChange={(e) => setBio(e.target.value)}
          placeholder="Tell your friends what you're up to..."
          className="zapp-input w-full p-3.5 rounded-2xl text-sm resize-none"
        />
      </div>

      {error && (
        <p className="text-xs text-rose-700 dark:text-rose-400 bg-rose-500/12 border border-rose-500/35 px-3.5 py-2.5 rounded-2xl">
          {error}
        </p>
      )}

      {savedNotice && (
        <p className="text-xs text-emerald-800 dark:text-emerald-400 bg-emerald-500/12 border border-emerald-500/35 px-3.5 py-2.5 rounded-2xl inline-flex items-center gap-1.5">
          <Check className="w-4 h-4" />
          {savedNotice}
        </p>
      )}

      <div className="flex justify-end gap-2">
        {compact && (
          <NeonPillButton
            type="button"
            variant="secondary"
            onClick={() => setHeroEditing(false)}
          >
            Close
          </NeonPillButton>
        )}
        <NeonPillButton type="submit" variant="primary" loading={saving}>
          Save Changes
        </NeonPillButton>
      </div>
    </div>
  );

  const renderProfileEditor = () => (
    <form
      onSubmit={handleSave}
      className="zapp-glass rounded-3xl overflow-hidden border border-[var(--zapp-border)]"
    >
      <div className="relative zapp-aurora-banner px-6 pt-6 pb-5 text-white overflow-hidden border-b border-cyan-400/20">
        {isWoodenNature ? (
          <>
            <WoodenLeafCorner position="tl" size="sm" />
            <WoodenLeafCorner position="tr" size="sm" />
          </>
        ) : visualSkin !== 'original' ? (
          <>
            <MaterialDecorCorner skin={visualSkin} position="tl" size="sm" />
            <MaterialDecorCorner skin={visualSkin} position="tr" size="sm" />
          </>
        ) : null}
        <div className="relative z-10 flex flex-col sm:flex-row sm:items-center gap-5">
          <div className="relative self-start">
            <AvatarHalo
              photoUrl={photoUrl || undefined}
              name={displayName}
              size="xl"
              ring="cyan"
              glow
            />
            <label className="zapp-pill-primary absolute -bottom-1 -right-1 w-8 h-8 rounded-full flex items-center justify-center cursor-pointer shadow-lg ring-2 ring-[#061826]">
              <Camera className="w-4 h-4" />
              <input
                type="file"
                accept="image/*"
                onChange={(e) => void handlePhotoUpload(e)}
                className="sr-only"
              />
            </label>
          </div>

          <div className="space-y-1.5 min-w-0">
            <h2 className="text-xl font-bold truncate">
              {displayName || currentUser.displayName}
            </h2>
            <p className="text-xs opacity-90 font-medium truncate">
              @{username || currentUser.username}
              {email ? ` · ${email}` : ''}
            </p>
            {bio && <p className="text-xs opacity-80 line-clamp-2">{bio}</p>}
          </div>
        </div>
      </div>

      {renderProfileFields(false)}
    </form>
  );

  return (
    <div className="max-w-6xl mx-auto p-4 sm:p-6 pb-24 lg:pb-8 space-y-5 zapp-enter">
      {/* Full-width Aurora Profile Hero */}
      <AuroraHeroBanner className="space-y-4">
        <div className="flex flex-col items-center text-center gap-3">
          <div className="relative">
            <AvatarHalo
              photoUrl={photoUrl || undefined}
              name={displayName || currentUser.displayName}
              size="xl"
              ring="cyan"
              glow
            />
            <label
              title="Upload profile photo"
              className="zapp-pill-primary absolute bottom-0 right-0 w-9 h-9 rounded-full flex items-center justify-center cursor-pointer ring-2 ring-white/40"
            >
              <Camera className="w-4 h-4" />
              <input
                type="file"
                accept="image/*"
                onChange={(e) => void handlePhotoUpload(e)}
                className="sr-only"
              />
            </label>
          </div>

          <div className="space-y-1 max-w-md">
            <h1 className="text-2xl font-bold tracking-tight text-white">
              {displayName || currentUser.displayName}
            </h1>
            <p className="text-xs font-medium text-white/85">
              @{username || currentUser.username}
              {email ? ` · ${email}` : ''}
            </p>
            {bio && <p className="text-xs text-white/80 leading-relaxed pt-0.5">{bio}</p>}
          </div>

          {/* Real 3-column stats */}
          <div className="w-full max-w-sm grid grid-cols-3 gap-2 pt-1">
            {[
              { label: 'Chats', value: typeof chatsCount === 'number' ? chatsCount : resolvedFriendsCount },
              { label: 'Groups', value: resolvedGroupsCount },
              { label: 'Status', value: liveStatusCount },
            ].map((stat) => (
              <div
                key={stat.label}
                className="rounded-xl bg-black/20 border border-white/15 py-2.5 px-2"
              >
                <p className="text-lg font-bold text-white tabular-nums leading-tight">
                  {stat.value}
                </p>
                <p className="text-[11px] font-medium text-white/80">{stat.label}</p>
              </div>
            ))}
          </div>

          <NeonPillButton
            variant={heroEditing ? 'secondary' : 'primary'}
            size="sm"
            leadingIcon={heroEditing ? <X className="w-3.5 h-3.5" /> : <Edit3 className="w-3.5 h-3.5" />}
            onClick={() => {
              setHeroEditing((v) => !v);
              setSavedNotice('');
              setError('');
            }}
          >
            {heroEditing ? 'Close Editor' : 'Edit Profile'}
          </NeonPillButton>
        </div>
      </AuroraHeroBanner>

      {heroEditing && (
        <GlassSurface radius="3xl" padding="lg" className="zapp-enter">
          <form onSubmit={handleSave}>{renderProfileFields(true)}</form>
        </GlassSurface>
      )}

      <PersonalizationHub
        hideProfileSummaryCard
        profileCard={{
          displayName: displayName || currentUser.displayName,
          username: username || currentUser.username,
          email,
          bio,
          photoUrl,
        }}
        renderProfileEditor={renderProfileEditor}
        onSignOut={() => void logoutUser()}
        notifPermission={notifPermission}
        onRequestNotifications={() => void requestNotifications()}
        callSecurity={callSecurity}
        backupContext={backupContext}
        initialSection={initialSection}
        initialSectionKey={initialSectionKey}
      />
    </div>
  );
};
