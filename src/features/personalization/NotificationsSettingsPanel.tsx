import React, { useEffect, useState } from 'react';
import {
  Bell,
  BellRing,
  Check,
  Gamepad2,
  MessageSquare,
  PhoneCall,
  Play,
  Send,
  Smartphone,
  UserPlus,
  UsersRound,
  Vibrate,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { NotificationPreferences, NotificationSoundProfile } from '../../models/types';
import {
  fetchWebPushStatus,
  isIosNonStandalone,
  loadNotificationPrefs,
  saveNotificationPrefs,
  sendTestPushToSelf,
  subscribeNotificationPrefs,
} from '../../services/notificationService';
import { ringtoneService } from '../../services/ringtoneService';

const SOUND_PROFILES: { id: NotificationSoundProfile; label: string }[] = [
  { id: 'zapp_classic', label: 'Zapp Classic' },
  { id: 'crystal', label: 'Crystal' },
  { id: 'soft_bell', label: 'Soft Bell' },
  { id: 'arcade', label: 'Arcade' },
];

export const NotificationsSettingsPanel: React.FC<{
  notifPermission: string;
  onRequestNotifications: () => void;
  onOpenRingtones?: () => void;
}> = ({ notifPermission, onRequestNotifications, onOpenRingtones }) => {
  const [prefs, setPrefs] = useState<NotificationPreferences>(() => loadNotificationPrefs());
  const [pushDevices, setPushDevices] = useState(0);
  const [hasCurrentDevice, setHasCurrentDevice] = useState(false);
  const [testNotice, setTestNotice] = useState('');
  const [testing, setTesting] = useState(false);

  useEffect(() => {
    return subscribeNotificationPrefs(setPrefs);
  }, []);

  useEffect(() => {
    if (notifPermission !== 'granted') {
      setPushDevices(0);
      setHasCurrentDevice(false);
      return;
    }
    void fetchWebPushStatus().then((st) => {
      setPushDevices(st.registeredDevices);
      setHasCurrentDevice(st.hasCurrentDevice);
    });
  }, [notifPermission]);

  const updatePref = (patch: Partial<NotificationPreferences>) => {
    const next = saveNotificationPrefs(patch);
    setPrefs(next);
  };

  const handlePreviewSound = (profile: NotificationSoundProfile) => {
    ringtoneService.unlockAudio();
    updatePref({ soundProfile: profile, soundEnabled: true });
    ringtoneService.playNotificationSound('test', profile, {
      vibrate: prefs.vibrationEnabled,
      bypassThrottle: true,
    });
  };

  const handleSendTest = async () => {
    setTesting(true);
    setTestNotice('');
    try {
      const res = await sendTestPushToSelf();
      setTestNotice(res.message);
      if (notifPermission === 'granted') {
        const st = await fetchWebPushStatus();
        setPushDevices(st.registeredDevices);
        setHasCurrentDevice(st.hasCurrentDevice);
      }
    } finally {
      setTesting(false);
    }
  };

  const iosTip = isIosNonStandalone();

  return (
    <div className="zapp-card rounded-3xl divide-y divide-[var(--zapp-border)]">
      {/* Main Background Push Permission Header */}
      <div className="p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-amber-500 to-orange-600 text-white flex items-center justify-center shrink-0 shadow-sm">
              <BellRing className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold">Mobile & Background Notifications</p>
              <p className="text-xs text-[var(--zapp-muted)]">
                Receive calls, messages, friend requests & game invites with sound even outside the app
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={notifPermission === 'unsupported'}
            onClick={onRequestNotifications}
            className={`h-10 px-4 rounded-xl text-xs font-semibold shrink-0 inline-flex items-center gap-1.5 ${
              notifPermission === 'granted' ? 'zapp-btn-secondary' : 'zapp-btn-primary'
            }`}
          >
            {notifPermission === 'granted' ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-400" />
                {hasCurrentDevice ? 'Active on Phone' : 'Re-sync Device'}
              </>
            ) : notifPermission === 'denied' ? (
              'Blocked in Browser'
            ) : notifPermission === 'unsupported' ? (
              'Not Supported'
            ) : (
              'Enable Alerts'
            )}
          </button>
        </div>

        {notifPermission === 'granted' && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-xs">
            <span className="text-emerald-400 font-medium inline-flex items-center gap-1.5">
              <Smartphone className="w-3.5 h-3.5" />
              {hasCurrentDevice
                ? `Background push ready (${pushDevices} active ${pushDevices === 1 ? 'device' : 'devices'})`
                : 'Notifications enabled — tap Re-sync Device to connect background push'}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  ringtoneService.unlockAudio();
                  ringtoneService.playNotificationSound('message', prefs.soundProfile, {
                    vibrate: prefs.vibrationEnabled,
                    bypassThrottle: true,
                  });
                }}
                className="zapp-btn-secondary h-8 px-2.5 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1"
              >
                <Play className="w-3 h-3" />
                Test Sound
              </button>
              <button
                type="button"
                disabled={testing}
                onClick={() => void handleSendTest()}
                className="zapp-btn-primary h-8 px-3 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 disabled:opacity-60"
              >
                <Send className="w-3 h-3" />
                {testing ? 'Sending...' : 'Test Alert'}
              </button>
            </div>
          </div>
        )}

        {iosTip && (
          <p className="text-[11px] text-amber-300 bg-amber-500/10 border border-amber-500/25 px-3 py-2 rounded-xl">
            iPhone / iPad: Tap Safari&apos;s Share button and choose &quot;Add to Home Screen&quot;, then open Zapp from your Home Screen to receive background notifications with sound.
          </p>
        )}

        {notifPermission === 'denied' && (
          <p className="text-[11px] text-rose-300 bg-rose-500/10 border border-rose-500/25 px-3 py-2 rounded-xl">
            Notifications are blocked in your browser site settings. Allow notifications for this site in Chrome / Safari settings, then reload.
          </p>
        )}

        {testNotice && (
          <p className="text-[11px] text-emerald-400 bg-emerald-500/10 border border-emerald-500/25 px-3 py-2 rounded-xl">
            {testNotice}
          </p>
        )}
      </div>

      {/* Sound, Vibration & Alert Tone */}
      <div className="p-5 space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[var(--zapp-surface)] border border-[var(--zapp-border)] flex items-center justify-center shrink-0">
              {prefs.soundEnabled ? (
                <Volume2 className="w-4 h-4 zapp-icon-accent" />
              ) : (
                <VolumeX className="w-4 h-4 text-[var(--zapp-muted)]" />
              )}
            </div>
            <div>
              <p className="text-sm font-semibold">Notification Sound</p>
              <p className="text-xs text-[var(--zapp-muted)]">
                Play alert chimes & ringtones when messages or calls arrive
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => updatePref({ soundEnabled: !prefs.soundEnabled })}
            className={`h-9 px-3.5 rounded-xl text-xs font-bold shrink-0 ${
              prefs.soundEnabled ? 'zapp-btn-primary' : 'zapp-btn-secondary'
            }`}
          >
            {prefs.soundEnabled ? 'ON' : 'OFF'}
          </button>
        </div>

        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[var(--zapp-surface)] border border-[var(--zapp-border)] flex items-center justify-center shrink-0">
              <Vibrate className="w-4 h-4 zapp-icon-accent" />
            </div>
            <div>
              <p className="text-sm font-semibold">Phone Vibration</p>
              <p className="text-xs text-[var(--zapp-muted)]">
                Vibrate mobile device on incoming alerts and calls
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => updatePref({ vibrationEnabled: !prefs.vibrationEnabled })}
            className={`h-9 px-3.5 rounded-xl text-xs font-bold shrink-0 ${
              prefs.vibrationEnabled ? 'zapp-btn-primary' : 'zapp-btn-secondary'
            }`}
          >
            {prefs.vibrationEnabled ? 'ON' : 'OFF'}
          </button>
        </div>

        <div className="space-y-2 pt-1">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-[var(--zapp-muted)]">
              Alert Sound Style (tap to preview)
            </p>
            {onOpenRingtones && (
              <button
                type="button"
                onClick={onOpenRingtones}
                className="text-xs font-semibold text-[var(--zapp-primary)] hover:underline whitespace-nowrap"
              >
                Open Ringtone Studio
              </button>
            )}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {SOUND_PROFILES.map((item) => {
              const active = prefs.soundProfile === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handlePreviewSound(item.id)}
                  className={`h-10 px-3 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-all ${
                    active ? 'zapp-btn-primary' : 'zapp-btn-secondary'
                  }`}
                >
                  <Bell className="w-3.5 h-3.5" />
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Per-Category Alert Controls */}
      <div className="p-5 space-y-3">
        <div>
          <p className="text-sm font-semibold">System Alert Categories</p>
          <p className="text-xs text-[var(--zapp-muted)]">
            Choose which Zapp events send notifications and sound to your mobile
          </p>
        </div>

        <div className="grid gap-2.5 sm:grid-cols-2">
          {(
            [
              { key: 'messages', label: 'Direct Messages', desc: '1-to-1 friend chats', icon: MessageSquare },
              { key: 'rooms', label: 'Group Rooms', desc: 'Hangout room messages', icon: UsersRound },
              { key: 'calls', label: 'Voice & Video Calls', desc: 'Incoming, missed & group calls', icon: PhoneCall },
              { key: 'friends', label: 'Friend Requests', desc: 'New requests & accepted friends', icon: UserPlus },
              { key: 'gaming', label: 'Gaming World', desc: 'Multiplayer game invitations', icon: Gamepad2 },
            ] as const
          ).map((cat) => {
            const Icon = cat.icon;
            const enabled = prefs[cat.key];
            return (
              <button
                key={cat.key}
                type="button"
                onClick={() => updatePref({ [cat.key]: !enabled })}
                className={`p-3 rounded-2xl border text-left flex items-center justify-between gap-3 transition-all ${
                  enabled
                    ? 'border-[var(--zapp-primary)]/60 bg-[var(--zapp-surface)]'
                    : 'border-[var(--zapp-border)] opacity-70'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Icon className="w-4 h-4 zapp-icon-accent shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs font-bold truncate">{cat.label}</p>
                    <p className="text-[11px] text-[var(--zapp-muted)] truncate">{cat.desc}</p>
                  </div>
                </div>
                <span
                  className={`px-2.5 py-1 rounded-lg text-[10px] font-bold shrink-0 ${
                    enabled ? 'zapp-btn-primary' : 'zapp-btn-secondary'
                  }`}
                >
                  {enabled ? 'ON' : 'OFF'}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
