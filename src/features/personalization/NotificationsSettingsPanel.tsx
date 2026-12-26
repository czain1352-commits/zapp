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
import {
  GlassSurface,
  NeonPillButton,
  NeonToggleSwitch,
} from '../../components/ui';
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
    <GlassSurface variant="elevated" radius="3xl" padding="none" className="divide-y divide-[var(--zapp-border)] overflow-hidden">
      {/* Main Background Push Permission Header */}
      <div className="p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-10 h-10 rounded-full bg-gradient-to-br from-cyan-400 to-sky-600 text-[#041522] flex items-center justify-center shrink-0 shadow-[0_0_16px_rgba(34,211,238,0.28)]">
              <BellRing className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold">Mobile &amp; Background Notifications</p>
              <p className="text-xs text-[var(--zapp-muted)]">
                Receive calls, messages, friend requests &amp; game invites with sound even outside the app
              </p>
            </div>
          </div>
          <NeonPillButton
            type="button"
            variant={notifPermission === 'granted' ? 'secondary' : 'primary'}
            size="sm"
            disabled={notifPermission === 'unsupported'}
            onClick={onRequestNotifications}
            leadingIcon={notifPermission === 'granted' ? <Check className="w-3.5 h-3.5 text-cyan-300" /> : undefined}
            className="shrink-0"
          >
            {notifPermission === 'granted'
              ? hasCurrentDevice
                ? 'Active on Phone'
                : 'Re-sync Device'
              : notifPermission === 'denied'
                ? 'Blocked in Browser'
                : notifPermission === 'unsupported'
                  ? 'Not Supported'
                  : 'Enable Alerts'}
          </NeonPillButton>
        </div>

        {notifPermission === 'granted' && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-2xl bg-cyan-400/10 border border-cyan-300/30 text-xs">
            <span className="text-cyan-200 font-medium inline-flex items-center gap-1.5">
              <Smartphone className="w-3.5 h-3.5" />
              {hasCurrentDevice
                ? `Background push ready (${pushDevices} active ${pushDevices === 1 ? 'device' : 'devices'})`
                : 'Notifications enabled — tap Re-sync Device to connect background push'}
            </span>
            <div className="flex items-center gap-2">
              <NeonPillButton
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => {
                  ringtoneService.unlockAudio();
                  ringtoneService.playNotificationSound('message', prefs.soundProfile, {
                    vibrate: prefs.vibrationEnabled,
                    bypassThrottle: true,
                  });
                }}
                leadingIcon={<Play className="w-3 h-3" />}
              >
                Test Sound
              </NeonPillButton>
              <NeonPillButton
                type="button"
                variant="primary"
                size="sm"
                loading={testing}
                onClick={() => void handleSendTest()}
                leadingIcon={<Send className="w-3 h-3" />}
              >
                {testing ? 'Sending...' : 'Test Alert'}
              </NeonPillButton>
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
            <div className="w-9 h-9 rounded-full bg-cyan-400/12 border border-cyan-300/25 flex items-center justify-center shrink-0">
              {prefs.soundEnabled ? (
                <Volume2 className="w-4 h-4 text-cyan-300" />
              ) : (
                <VolumeX className="w-4 h-4 text-[var(--zapp-muted)]" />
              )}
            </div>
            <div>
              <p className="text-sm font-semibold">Notification Sound</p>
              <p className="text-xs text-[var(--zapp-muted)]">
                Play alert chimes &amp; ringtones when messages or calls arrive
              </p>
            </div>
          </div>
          <NeonToggleSwitch
            checked={prefs.soundEnabled}
            onChange={(next) => updatePref({ soundEnabled: next })}
            ariaLabel="Toggle notification sound"
          />
        </div>

        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-cyan-400/12 border border-cyan-300/25 flex items-center justify-center shrink-0">
              <Vibrate className="w-4 h-4 text-cyan-300" />
            </div>
            <div>
              <p className="text-sm font-semibold">Phone Vibration</p>
              <p className="text-xs text-[var(--zapp-muted)]">
                Vibrate mobile device on incoming alerts and calls
              </p>
            </div>
          </div>
          <NeonToggleSwitch
            checked={prefs.vibrationEnabled}
            onChange={(next) => updatePref({ vibrationEnabled: next })}
            ariaLabel="Toggle phone vibration"
          />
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
                className="text-xs font-semibold text-cyan-300 hover:underline whitespace-nowrap"
              >
                Open Ringtone Studio
              </button>
            )}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {SOUND_PROFILES.map((item) => {
              const active = prefs.soundProfile === item.id;
              return (
                <NeonPillButton
                  key={item.id}
                  type="button"
                  variant={active ? 'primary' : 'secondary'}
                  size="sm"
                  onClick={() => handlePreviewSound(item.id)}
                  leadingIcon={<Bell className="w-3.5 h-3.5" />}
                >
                  {item.label}
                </NeonPillButton>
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
              <div
                key={cat.key}
                className={`p-3 rounded-2xl border flex items-center justify-between gap-3 transition-all ${
                  enabled
                    ? 'border-cyan-300/40 bg-cyan-400/8'
                    : 'border-[var(--zapp-border)] opacity-75'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-8 h-8 rounded-full bg-cyan-400/12 flex items-center justify-center shrink-0">
                    <Icon className="w-4 h-4 text-cyan-300" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-bold truncate">{cat.label}</p>
                    <p className="text-[11px] text-[var(--zapp-muted)] truncate">{cat.desc}</p>
                  </div>
                </div>
                <NeonToggleSwitch
                  checked={enabled}
                  onChange={(next) => updatePref({ [cat.key]: next })}
                  ariaLabel={`Toggle ${cat.label} notifications`}
                />
              </div>
            );
          })}
        </div>
      </div>
    </GlassSurface>
  );
};
