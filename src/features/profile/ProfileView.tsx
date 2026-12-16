import React, { useEffect, useState } from 'react';
import { Bell, Camera, Check, LogOut, Moon, Sun } from 'lucide-react';
import { UserAvatar } from '../../components/UserAvatar';
import { AVATAR_PRESETS } from '../../core/constants';
import { compressAvatarImage, normalizeUsername } from '../../core/utils';
import { AppUser } from '../../models/types';
import { logoutUser } from '../../services/authService';
import { getUserEmail, updateUserProfile } from '../../services/userService';

export const ProfileView: React.FC<{
  currentUser: AppUser;
  darkMode: boolean;
  onToggleTheme: () => void;
}> = ({ currentUser, darkMode, onToggleTheme }) => {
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
    if (typeof Notification === 'undefined') return;
    const perm = await Notification.requestPermission();
    setNotifPermission(perm);
  };

  return (
    <div className="max-w-3xl mx-auto p-4 sm:p-6 pb-24 md:pb-8 space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Profile & Settings</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            @{currentUser.username}{email ? ` · ${email}` : ''}
          </p>
        </div>

        <button
          type="button"
          onClick={() => void logoutUser()}
          className="min-h-[42px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold inline-flex items-center gap-2 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
        >
          <LogOut className="w-4 h-4" />
          Sign out
        </button>
      </div>

      <form
        onSubmit={handleSave}
        className="bg-white dark:bg-[#14121D] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-5"
      >
        <div className="flex flex-col sm:flex-row sm:items-center gap-5">
          <div className="relative self-start">
            <UserAvatar photoUrl={photoUrl} name={displayName} size="xl" />
            <label className="absolute -bottom-1 -right-1 w-8 h-8 rounded-full bg-violet-600 hover:bg-violet-700 text-white flex items-center justify-center cursor-pointer shadow-sm">
              <Camera className="w-4 h-4" />
              <input
                type="file"
                accept="image/*"
                onChange={(e) => void handlePhotoUpload(e)}
                className="sr-only"
              />
            </label>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Upload a photo or choose a Zapp avatar
            </p>
            <div className="flex flex-wrap gap-2">
              {AVATAR_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setPhotoUrl(preset)}
                  className={`p-0.5 rounded-full border-2 ${
                    photoUrl === preset ? 'border-violet-600' : 'border-transparent'
                  }`}
                >
                  <UserAvatar photoUrl={preset} name={displayName} size="xs" />
                </button>
              ))}
            </div>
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
              className="w-full h-11 px-3.5 rounded-xl bg-[#F8F7FB] dark:bg-[#0B0A10] border border-slate-200 dark:border-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-violet-600"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-sm font-medium">Username</label>
            <input
              type="text"
              required
              value={username}
              onChange={(e) => setUsername(normalizeUsername(e.target.value))}
              className="w-full h-11 px-3.5 rounded-xl bg-[#F8F7FB] dark:bg-[#0B0A10] border border-slate-200 dark:border-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-violet-600"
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
            className="w-full p-3.5 rounded-xl bg-[#F8F7FB] dark:bg-[#0B0A10] border border-slate-200 dark:border-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-violet-600 resize-none"
          />
        </div>

        {error && (
          <p className="text-xs text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 px-3.5 py-2.5 rounded-xl">
            {error}
          </p>
        )}

        {savedNotice && (
          <p className="text-xs text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 px-3.5 py-2.5 rounded-xl inline-flex items-center gap-1.5">
            <Check className="w-4 h-4" />
            {savedNotice}
          </p>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="h-11 px-6 rounded-xl bg-violet-600 hover:bg-violet-700 disabled:opacity-50 text-white text-sm font-semibold transition-colors"
          >
            {saving ? 'Saving...' : 'Save Changes'}
          </button>
        </div>
      </form>

      <div className="bg-white dark:bg-[#14121D] border border-slate-200 dark:border-slate-800 rounded-2xl divide-y divide-slate-100 dark:divide-slate-800">
        <div className="p-5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            {darkMode ? <Moon className="w-5 h-5 text-violet-400" /> : <Sun className="w-5 h-5 text-violet-600" />}
            <div>
              <p className="text-sm font-semibold">Appearance</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Currently using {darkMode ? 'Dark mode' : 'Light mode'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onToggleTheme}
            className="h-10 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            Switch to {darkMode ? 'Light' : 'Dark'}
          </button>
        </div>

        <div className="p-5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Bell className="w-5 h-5 text-violet-600 dark:text-violet-400" />
            <div>
              <p className="text-sm font-semibold">Desktop Notifications</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Alerts for new messages, friend requests, and game invites
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={notifPermission === 'granted' || notifPermission === 'unsupported'}
            onClick={() => void requestNotifications()}
            className="h-10 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold disabled:opacity-60 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            {notifPermission === 'granted'
              ? 'Enabled'
              : notifPermission === 'denied'
                ? 'Blocked in Browser'
                : notifPermission === 'unsupported'
                  ? 'Not Supported'
                  : 'Enable Alerts'}
          </button>
        </div>
      </div>
    </div>
  );
};
