import React, { useEffect, useState } from 'react';
import {
  Ban,
  Check,
  ChevronRight,
  Clock,
  Flag,
  Globe,
  Headphones,
  Lock,
  MicOff,
  Music,
  Play,
  ShieldCheck,
  Square,
  Video,
  VideoOff,
  VolumeX,
  Wifi,
} from 'lucide-react';
import {
  AvatarHalo,
  GlassSurface,
  NeonPillButton,
  NeonToggleSwitch,
} from '../../components/ui';
import {
  AbuseReport,
  AppUser,
  BlockedUserLink,
  CallPrivacyMode,
  CallPrivacySettings,
} from '../../models/types';
import {
  CommSettings,
  getRingtoneDisplayName,
  loadCommSettings,
  saveCommSettings,
  subscribeCommSettings,
} from '../../services/commSettingsService';
import { PreviewState, ringtoneService } from '../../services/ringtoneService';
import { hasTurnConfigured } from '../../services/rtcConfig';

export interface CallSecurityProps {
  privacy: CallPrivacySettings;
  blockedUsers: BlockedUserLink[];
  myReports: AbuseReport[];
  usersMap: Record<string, AppUser>;
  onUpdatePrivacy: (
    patch: Partial<Pick<CallPrivacySettings, 'callPrivacy' | 'silenceUnknownCallers' | 'relayOnlyIce'>>,
  ) => void;
  onUnblockUser: (targetUid: string) => void;
}

export const CallSettingsPanel: React.FC<{
  callSecurity?: CallSecurityProps;
  onOpenRingtones: () => void;
}> = ({ callSecurity, onOpenRingtones }) => {
  const [settings, setSettings] = useState<CommSettings>(() => loadCommSettings());
  const [preview, setPreview] = useState<PreviewState>({ active: false, kind: 'none', id: null });

  useEffect(() => {
    const unsub = subscribeCommSettings(setSettings);
    const unsubPrev = ringtoneService.subscribePreviewState(setPreview);
    return () => {
      unsub();
      unsubPrev();
    };
  }, []);

  const update = (patch: Partial<CommSettings>) => {
    setSettings(saveCommSettings(patch));
  };

  const activeRingtoneName = getRingtoneDisplayName(settings);
  const isPlayingRing = preview.active && preview.kind === 'ringtone';

  return (
    <div className="space-y-4 zapp-enter">
      {/* RINGING & SOUND QUICK CARD */}
      <GlassSurface variant="elevated" featured radius="3xl" padding="md" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-11 h-11 rounded-full bg-gradient-to-br from-cyan-400 to-sky-600 text-[#041522] flex items-center justify-center shrink-0 shadow-[0_0_18px_rgba(34,211,238,0.3)]">
              <Music className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-bold truncate">Call Ringtone</h2>
              <p className="text-xs text-[var(--zapp-muted)] truncate tabular-nums">
                {activeRingtoneName} · Volume {settings.ringtoneVolume}%
                {settings.ascendingRingtone ? ' · Ascending' : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <NeonPillButton
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => {
                if (isPlayingRing) {
                  ringtoneService.stopPreview();
                } else {
                  ringtoneService.previewCallRingtone(settings.callRingtoneId);
                }
              }}
              leadingIcon={
                isPlayingRing ? (
                  <Square className="w-3.5 h-3.5 fill-current" />
                ) : (
                  <Play className="w-3.5 h-3.5 fill-current" />
                )
              }
              className="whitespace-nowrap"
            >
              {isPlayingRing ? 'Stop' : 'Preview'}
            </NeonPillButton>
            <NeonPillButton
              type="button"
              variant="primary"
              size="sm"
              onClick={onOpenRingtones}
              trailingIcon={<ChevronRight className="w-4 h-4" />}
              className="whitespace-nowrap"
            >
              Change Tone
            </NeonPillButton>
          </div>
        </div>
      </GlassSurface>

      {/* AUDIO, VIDEO & CONNECTION BEHAVIOR */}
      <GlassSurface variant="elevated" radius="3xl" padding="none" className="divide-y divide-[var(--zapp-border)] overflow-hidden">
        <div className="p-5">
          <h3 className="text-base font-bold">Audio &amp; Video Preferences</h3>
          <p className="text-xs text-[var(--zapp-muted)] mt-0.5">
            Applied automatically whenever you start or answer a voice or video call
          </p>
        </div>

        <div className="p-5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[var(--zapp-surface)] border border-[var(--zapp-border)] flex items-center justify-center shrink-0">
              <Headphones className="w-5 h-5 zapp-icon-accent" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold">HD Voice Clarity</p>
              <p className="text-xs text-[var(--zapp-muted)]">
                Echo cancellation, background noise suppression, and auto voice leveling
              </p>
            </div>
          </div>
          <NeonToggleSwitch
            checked={settings.hdAudioProcessing}
            onChange={(v) => update({ hdAudioProcessing: v })}
            ariaLabel="Toggle HD voice clarity"
          />
        </div>

        <div className="p-5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[var(--zapp-surface)] border border-[var(--zapp-border)] flex items-center justify-center shrink-0">
              <Video className="w-5 h-5 zapp-icon-accent" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold">Camera On for Video Calls</p>
              <p className="text-xs text-[var(--zapp-muted)]">
                Turn off if you prefer to join video calls with camera off until you enable it
              </p>
            </div>
          </div>
          <NeonToggleSwitch
            checked={settings.startVideoWithCameraOn}
            onChange={(v) => update({ startVideoWithCameraOn: v })}
            ariaLabel="Toggle camera on for video calls"
          />
        </div>

        <div className="p-5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[var(--zapp-surface)] border border-[var(--zapp-border)] flex items-center justify-center shrink-0">
              <MicOff className="w-5 h-5 zapp-icon-accent" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold">Join Calls Muted</p>
              <p className="text-xs text-[var(--zapp-muted)]">
                Mute your microphone automatically when answering or starting a call
              </p>
            </div>
          </div>
          <NeonToggleSwitch
            checked={settings.startCallsMuted}
            onChange={(v) => update({ startCallsMuted: v })}
            ariaLabel="Toggle join calls muted"
          />
        </div>

        <div className="p-5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[var(--zapp-surface)] border border-[var(--zapp-border)] flex items-center justify-center shrink-0">
              <Wifi className="w-5 h-5 zapp-icon-accent" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold">Low Data Mode for Calls</p>
              <p className="text-xs text-[var(--zapp-muted)]">
                Use lighter video resolution on slower mobile networks for smoother calls
              </p>
            </div>
          </div>
          <NeonToggleSwitch
            checked={settings.lowDataCallMode}
            onChange={(v) => update({ lowDataCallMode: v })}
            ariaLabel="Toggle low data mode for calls"
          />
        </div>

        <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[var(--zapp-surface)] border border-[var(--zapp-border)] flex items-center justify-center shrink-0">
              <Clock className="w-5 h-5 zapp-icon-accent" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold">Ring Duration Before Missed</p>
              <p className="text-xs text-[var(--zapp-muted)]">
                How long an outgoing call rings before automatically timing out
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {([30, 45, 60] as const).map((sec) => (
              <NeonPillButton
                key={sec}
                type="button"
                variant={settings.ringTimeoutSec === sec ? 'primary' : 'secondary'}
                size="sm"
                onClick={() => update({ ringTimeoutSec: sec })}
                className="tabular-nums"
              >
                {sec}s
              </NeonPillButton>
            ))}
          </div>
        </div>
      </GlassSurface>

      {/* CALL PRIVACY & SECURITY (PRESERVES ALL EXISTING CONTROLS) */}
      {callSecurity && (
        <>
          <GlassSurface variant="elevated" radius="3xl" padding="md" className="space-y-4">
            <div>
              <h3 className="text-base font-bold">Who Can Call Me</h3>
              <p className="text-xs text-[var(--zapp-muted)] mt-0.5">
                Choose who can reach you. Blocked people can never call.
              </p>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              {(
                [
                  { id: 'everyone', label: 'Everyone', desc: 'Anyone except blocked users can call' },
                  { id: 'nobody', label: 'Nobody', desc: 'Pause all incoming calls' },
                ] as { id: CallPrivacyMode; label: string; desc: string }[]
              ).map((opt) => {
                const active =
                  callSecurity.privacy.callPrivacy === opt.id ||
                  (opt.id === 'everyone' && callSecurity.privacy.callPrivacy === 'friends');
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => callSecurity.onUpdatePrivacy({ callPrivacy: opt.id })}
                    className={`min-h-[72px] p-3.5 rounded-2xl border text-left transition-all ${
                      active
                        ? 'border-cyan-300/70 bg-cyan-400/12 shadow-[0_0_20px_rgba(34,211,238,0.16)]'
                        : 'border-[var(--zapp-border)] hover:border-cyan-300/40'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="text-sm font-bold">{opt.label}</span>
                      {active && <Check className="w-4 h-4 text-cyan-300" />}
                    </div>
                    <p className="text-xs text-[var(--zapp-muted)] leading-snug">{opt.desc}</p>
                  </button>
                );
              })}
            </div>
          </GlassSurface>

          <GlassSurface variant="elevated" radius="3xl" padding="none" className="divide-y divide-[var(--zapp-border)] overflow-hidden">
            <div className="p-5 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-[var(--zapp-surface)] border border-[var(--zapp-border)] flex items-center justify-center shrink-0">
                  <VolumeX className="w-5 h-5 zapp-icon-accent" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold">Silence Unknown Callers</p>
                  <p className="text-xs text-[var(--zapp-muted)]">
                    Mute incoming rings from unfamiliar callers
                  </p>
                </div>
              </div>
              <NeonToggleSwitch
                checked={callSecurity.privacy.silenceUnknownCallers}
                onChange={(v) => callSecurity.onUpdatePrivacy({ silenceUnknownCallers: v })}
                ariaLabel="Toggle silence unknown callers"
              />
            </div>

            <div className="p-5 space-y-3">
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-[var(--zapp-surface)] border border-[var(--zapp-border)] flex items-center justify-center shrink-0">
                    <Globe className="w-5 h-5 zapp-icon-accent" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold">Hide Network Address</p>
                    <p className="text-xs text-[var(--zapp-muted)]">
                      Route calls through a private relay server when available
                    </p>
                  </div>
                </div>
                <NeonToggleSwitch
                  checked={callSecurity.privacy.relayOnlyIce}
                  onChange={(v) => callSecurity.onUpdatePrivacy({ relayOnlyIce: v })}
                  ariaLabel="Toggle hide network address"
                />
              </div>
              <p className="text-xs text-[var(--zapp-muted)]">
                {hasTurnConfigured()
                  ? 'Private relay server is active and ready.'
                  : 'Private relay server is not configured yet; calls connect directly.'}
              </p>
            </div>
          </GlassSurface>

          <GlassSurface variant="elevated" radius="3xl" padding="md" className="space-y-3">
            <div className="flex items-center gap-2">
              <Lock className="w-4 h-4 text-cyan-300" />
              <h3 className="text-sm font-bold">Call Protection</h3>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 text-xs">
              <div className="flex items-start gap-2.5">
                <ShieldCheck className="w-4 h-4 text-cyan-300 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold">Encrypted Media</p>
                  <p className="text-[var(--zapp-muted)]">
                    Voice and video calls use encrypted peer connections.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <VideoOff className="w-4 h-4 text-cyan-300 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold">Instant Camera Control</p>
                  <p className="text-[var(--zapp-muted)]">
                    Toggle microphone and camera anytime during a call.
                  </p>
                </div>
              </div>
            </div>
          </GlassSurface>

          <GlassSurface variant="elevated" radius="3xl" padding="md" className="space-y-3">
            <div className="flex items-center gap-2">
              <Ban className="w-4 h-4 text-rose-400" />
              <h3 className="text-sm font-bold">
                Blocked Users ({callSecurity.blockedUsers.length})
              </h3>
            </div>
            {callSecurity.blockedUsers.length === 0 ? (
              <p className="text-xs text-[var(--zapp-muted)]">No blocked people yet.</p>
            ) : (
              <div className="divide-y divide-[var(--zapp-border)]">
                {callSecurity.blockedUsers.map((entry) => {
                  const u = callSecurity.usersMap[entry.blockedUid];
                  return (
                    <div
                      key={entry.blockedUid}
                      className="py-2.5 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <AvatarHalo
                          photoUrl={u?.photoUrl}
                          name={u?.displayName || 'Blocked User'}
                          size="xs"
                          ring="muted"
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-bold truncate">
                            {u?.displayName || 'Zapp User'}
                          </p>
                          <p className="text-[11px] text-[var(--zapp-muted)] truncate">
                            @{u?.username || entry.blockedUid.slice(0, 8)}
                            {entry.reason ? ` · ${entry.reason}` : ''}
                          </p>
                        </div>
                      </div>
                      <NeonPillButton
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => callSecurity.onUnblockUser(entry.blockedUid)}
                        className="shrink-0"
                      >
                        Unblock
                      </NeonPillButton>
                    </div>
                  );
                })}
              </div>
            )}
          </GlassSurface>

          <GlassSurface variant="elevated" radius="3xl" padding="md" className="space-y-3">
            <div className="flex items-center gap-2">
              <Flag className="w-4 h-4 text-cyan-300" />
              <h3 className="text-sm font-bold">
                Safety Reports ({callSecurity.myReports.length})
              </h3>
            </div>
            {callSecurity.myReports.length === 0 ? (
              <p className="text-xs text-[var(--zapp-muted)]">No reports submitted.</p>
            ) : (
              <div className="divide-y divide-[var(--zapp-border)]">
                {callSecurity.myReports.map((rep) => {
                  const target = callSecurity.usersMap[rep.reportedUid];
                  return (
                    <div
                      key={rep.id}
                      className="py-2.5 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold truncate">
                          {target?.displayName || `@${rep.reportedUid.slice(0, 8)}`} ·{' '}
                          <span className="capitalize">{rep.reason.replace('_', ' ')}</span>
                        </p>
                        {rep.details && (
                          <p className="text-[11px] text-[var(--zapp-muted)] truncate">
                            {rep.details}
                          </p>
                        )}
                      </div>
                      <span className="text-[11px] font-semibold text-cyan-300 capitalize shrink-0">
                        {rep.status}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </GlassSurface>
        </>
      )}
    </div>
  );
};
