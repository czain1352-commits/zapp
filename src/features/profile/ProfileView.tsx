import React, { useEffect, useState } from 'react';
import { Camera, Check } from 'lucide-react';
import { UserAvatar } from '../../components/UserAvatar';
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
import { getUserEmail, updateUserProfile } from '../../services/userService';
import { BackupStorageContext } from '../personalization/BackupStoragePanel';
import { PersonalizationHub, StudioSection } from '../personalization/PersonalizationHub';

export const ProfileView: React.FC<{
  currentUser: AppUser;
  darkMode: boolean;
  onToggleTheme: () => void;
  initialSection?: StudioSection;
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
  onNotificationPermissionChanged,
  callSecurity,
  backupContext,
}) => {
  const [displayName, setDisplayName] = useState(currentUser.displayName);
  const [username, setUsername] = useState(currentUser.username);
  const [bio, setBio] = useState(currentUser.bio);
  const [photoUrl, setPhotoUrl] = useState(currentUser.photoUrl);
  const [email, setEmail] = useState('');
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

  const renderProfileEditor = () => (
    <form
      onSubmit={handleSave}
      className="zapp-card zapp-card-featured rounded-3xl overflow-hidden"
    >
      <div
        className="relative px-6 pt-6 pb-5 text-white overflow-hidden"
        style={{
          background: 'linear-gradient(135deg, var(--zapp-primary) 0%, var(--zapp-secondary) 100%)',
        }}
      >
        <div className="relative z-10 flex flex-col sm:flex-row sm:items-center gap-5">
          <div className="relative self-start">
            <div className="p-1 rounded-2xl bg-white/20 backdrop-blur-sm">
              <UserAvatar photoUrl={photoUrl} name={displayName} size="xl" />
            </div>
            <label className="zapp-btn-primary absolute -bottom-1.5 -right-1.5 w-8 h-8 rounded-full flex items-center justify-center cursor-pointer shadow-lg ring-2 ring-white/40">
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
            <h2 className="text-xl font-bold truncate">{displayName || currentUser.displayName}</h2>
            <p className="text-xs opacity-90 font-medium truncate">
              @{username || currentUser.username}
              {email ? ` · ${email}` : ''}
            </p>
            {bio && <p className="text-xs opacity-80 line-clamp-2">{bio}</p>}
          </div>
        </div>
      </div>

      <div className="p-5 sm:p-6 space-y-5">
        <div className="space-y-2">
          <p className="text-xs font-semibold text-[var(--zapp-muted)]">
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
                    ? 'border-[var(--zapp-primary)] scale-105'
                    : 'border-transparent hover:border-[var(--zapp-accent)]'
                }`}
              >
                <UserAvatar photoUrl={preset} name={displayName} size="xs" />
              </button>
            ))}
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label className="block text-sm font-medium">Display name</label>
            <input
              type="text"
              required
              maxLength={60}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="zapp-input w-full h-11 px-3.5 rounded-xl text-sm"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-sm font-medium">Username</label>
            <input
              type="text"
              required
              value={username}
              onChange={(e) => setUsername(normalizeUsername(e.target.value))}
              className="zapp-input w-full h-11 px-3.5 rounded-xl text-sm"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="block text-sm font-medium">Bio</label>
          <textarea
            rows={2}
            maxLength={200}
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            placeholder="Tell your friends what you're up to..."
            className="zapp-input w-full p-3.5 rounded-xl text-sm resize-none"
          />
        </div>

        {error && (
          <p className="text-xs text-rose-600 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 px-3.5 py-2.5 rounded-xl">
            {error}
          </p>
        )}

        {savedNotice && (
          <p className="text-xs text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 px-3.5 py-2.5 rounded-xl inline-flex items-center gap-1.5">
            <Check className="w-4 h-4" />
            {savedNotice}
          </p>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="zapp-btn-primary h-11 px-6 rounded-xl disabled:opacity-50 text-sm font-semibold"
          >
            {saving ? 'Saving...' : 'Save Changes'}
          </button>
        </div>
      </div>
    </form>
  );

  return (
    <div className="max-w-6xl mx-auto p-4 sm:p-6 pb-24 lg:pb-8 zapp-enter">
      <PersonalizationHub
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
      />
    </div>
  );
};
