import React, { useEffect, useRef, useState } from 'react';
import {
  Bell,
  Check,
  MessageSquare,
  MoonStar,
  Music,
  PhoneCall,
  Play,
  RotateCcw,
  SlidersHorizontal,
  Square,
  Trash2,
  Upload,
  UsersRound,
  Vibrate,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  CALL_RINGTONE_CATALOG,
  CallRingtoneId,
  CommSettings,
  formatHourLabel,
  getMessageToneDisplayName,
  getRingtoneDisplayName,
  getVibrationPattern,
  isWithinQuietHours,
  loadCommSettings,
  MESSAGE_TONE_CATALOG,
  MessageToneId,
  readCustomRingtoneFile,
  resetCommSettings,
  saveCommSettings,
  subscribeCommSettings,
  VIBRATION_PRESETS,
  VibrationPresetId,
} from '../../services/commSettingsService';
import { PreviewState, ringtoneService } from '../../services/ringtoneService';

type StudioTab = 'ringtones' | 'messages' | 'mixer';

const EQ_HEIGHTS = [0.42, 0.78, 0.56, 0.96, 0.68, 0.88, 0.5, 0.92, 0.64, 0.82, 0.46, 0.72];

const ToggleSwitch: React.FC<{
  checked: boolean;
  onChange: (next: boolean) => void;
  ariaLabel: string;
}> = ({ checked, onChange, ariaLabel }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={ariaLabel}
    onClick={() => onChange(!checked)}
    className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--zapp-primary)] ${
      checked ? 'bg-[var(--zapp-primary)]' : 'bg-[var(--zapp-border)]'
    }`}
  >
    <span
      className={`inline-block h-5 w-5 rounded-full bg-white shadow-sm transition-transform duration-200 ${
        checked ? 'translate-x-6' : 'translate-x-1'
      }`}
    />
  </button>
);

const AcousticBars: React.FC<{ active: boolean; color?: string }> = ({
  active,
  color = 'var(--zapp-primary)',
}) => (
  <div className="flex items-end gap-1 h-7 shrink-0" aria-hidden="true">
    {EQ_HEIGHTS.map((h, i) => (
      <span
        key={i}
        className="w-1 rounded-full transition-transform duration-300 origin-bottom"
        style={{
          height: '100%',
          backgroundColor: color,
          opacity: active ? 0.95 : 0.28,
          transform: active ? `scaleY(${h})` : `scaleY(${Math.max(0.18, h * 0.35)})`,
          animation: active
            ? `zappEqPulse ${0.55 + (i % 4) * 0.14}s ease-in-out ${i * 0.06}s infinite alternate`
            : 'none',
        }}
      />
    ))}
  </div>
);

export const RingtoneStudioPanel: React.FC = () => {
  const [settings, setSettings] = useState<CommSettings>(() => loadCommSettings());
  const [tab, setTab] = useState<StudioTab>('ringtones');
  const [messageTarget, setMessageTarget] = useState<'direct' | 'group'>('direct');
  const [preview, setPreview] = useState<PreviewState>({ active: false, kind: 'none', id: null });
  const [uploadError, setUploadError] = useState('');
  const [uploading, setUploading] = useState(false);
  const audioInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const unsubSettings = subscribeCommSettings(setSettings);
    const unsubPreview = ringtoneService.subscribePreviewState(setPreview);
    return () => {
      unsubSettings();
      unsubPreview();
      ringtoneService.stopPreview();
    };
  }, []);

  const update = (patch: Partial<CommSettings>) => {
    setSettings(saveCommSettings(patch));
  };

  const handleSelectRingtone = (id: CallRingtoneId) => {
    update({ callRingtoneId: id });
    if (preview.active && preview.kind === 'ringtone' && preview.id === id) {
      ringtoneService.stopPreview();
    } else {
      ringtoneService.previewCallRingtone(id);
    }
  };

  const handleToggleRingtonePreview = (e: React.MouseEvent, id: CallRingtoneId) => {
    e.stopPropagation();
    if (preview.active && preview.kind === 'ringtone' && preview.id === id) {
      ringtoneService.stopPreview();
    } else {
      ringtoneService.previewCallRingtone(id);
    }
  };

  const handleSelectMessageTone = (id: MessageToneId) => {
    if (messageTarget === 'direct') {
      update({ directMessageToneId: id });
    } else {
      update({ groupMessageToneId: id });
    }
    ringtoneService.previewMessageTone(id);
  };

  const handleCustomAudioUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadError('');
    setUploading(true);
    try {
      const { name, dataUrl } = await readCustomRingtoneFile(file);
      update({
        callRingtoneId: 'custom',
        customRingtoneName: name,
        customRingtoneDataUrl: dataUrl,
      });
      ringtoneService.previewCallRingtone('custom', dataUrl);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Could not load audio file.');
    } finally {
      setUploading(false);
    }
  };

  const activeRingtoneName = getRingtoneDisplayName(settings);
  const activeDirectName = getMessageToneDisplayName(settings.directMessageToneId);
  const activeGroupName = getMessageToneDisplayName(settings.groupMessageToneId);
  const quietActiveNow = isWithinQuietHours(settings);
  const currentMessageToneId =
    messageTarget === 'direct' ? settings.directMessageToneId : settings.groupMessageToneId;

  return (
    <div className="space-y-4 zapp-enter">
      {/* HERO SOUND STAGE */}
      <div className="zapp-card zapp-card-featured rounded-3xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <h2 className="text-xl font-bold tracking-tight">System Ringtones &amp; Sounds</h2>
            <p className="text-xs text-[var(--zapp-muted)]">
              Call: {activeRingtoneName} · Direct: {activeDirectName} · Group: {activeGroupName}
              {quietActiveNow ? ' · Quiet Hours Active' : ''}
            </p>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <AcousticBars active={preview.active} />
            <button
              type="button"
              onClick={() => {
                if (preview.active) {
                  ringtoneService.stopPreview();
                } else {
                  ringtoneService.previewCallRingtone(settings.callRingtoneId);
                }
              }}
              className={`min-h-[44px] px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-transform active:scale-[0.98] ${
                preview.active ? 'zapp-btn-secondary' : 'zapp-btn-primary'
              }`}
            >
              {preview.active ? (
                <>
                  <Square className="w-3.5 h-3.5 fill-current" />
                  Stop Preview
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5 fill-current" />
                  Play Active Ringtone
                </>
              )}
            </button>
          </div>
        </div>

        {/* Interactive Segmented Control */}
        <div className="grid grid-cols-3 gap-1.5 p-1 rounded-2xl bg-[var(--zapp-surface)] border border-[var(--zapp-border)]">
          {(
            [
              { id: 'ringtones', label: 'Call Ringtones', icon: PhoneCall },
              { id: 'messages', label: 'Message Tones', icon: MessageSquare },
              { id: 'mixer', label: 'Volume & System', icon: SlidersHorizontal },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`min-h-[44px] px-3 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-all ${
                  active
                    ? 'zapp-btn-primary shadow-sm'
                    : 'text-[var(--zapp-muted)] hover:text-[var(--zapp-text)]'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 1: CALL RINGTONES */}
      {tab === 'ringtones' && (
        <div className="space-y-4">
          <div className="zapp-card rounded-3xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-bold">Signature Zapp Ringtones</h3>
                <p className="text-xs text-[var(--zapp-muted)]">
                  Tap any melody to audition and set it as your incoming call ringtone
                </p>
              </div>
              <span className="text-xs font-medium text-[var(--zapp-muted)] tabular-nums">
                Volume {settings.ringtoneVolume}%
              </span>
            </div>

            <div className="grid gap-2.5 sm:grid-cols-2">
              {CALL_RINGTONE_CATALOG.map((tone) => {
                const selected = settings.callRingtoneId === tone.id;
                const playing =
                  preview.active && preview.kind === 'ringtone' && preview.id === tone.id;
                return (
                  <div
                    key={tone.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => handleSelectRingtone(tone.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleSelectRingtone(tone.id);
                      }
                    }}
                    className={`min-h-[68px] p-3.5 rounded-2xl border flex items-center gap-3.5 cursor-pointer transition-all active:scale-[0.99] ${
                      selected
                        ? 'border-[var(--zapp-primary)] bg-[var(--zapp-surface)] ring-1 ring-[var(--zapp-primary)]/40'
                        : 'border-[var(--zapp-border)] hover:border-[var(--zapp-primary)]/45 hover:bg-[var(--zapp-surface)]/50'
                    }`}
                  >
                    <button
                      type="button"
                      aria-label={playing ? `Stop ${tone.name}` : `Play ${tone.name}`}
                      onClick={(e) => handleToggleRingtonePreview(e, tone.id)}
                      className="w-11 h-11 rounded-xl flex items-center justify-center text-white shrink-0 shadow-sm transition-transform active:scale-95"
                      style={{
                        background: `linear-gradient(135deg, ${tone.accentHex}, ${tone.accentHex}bb)`,
                      }}
                    >
                      {playing ? (
                        <Square className="w-4 h-4 fill-current" />
                      ) : (
                        <Play className="w-4 h-4 fill-current ml-0.5" />
                      )}
                    </button>

                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold truncate">{tone.name}</p>
                      <p className="text-xs text-[var(--zapp-muted)] truncate tabular-nums">
                        {tone.mood} · {tone.durationLabel}
                      </p>
                    </div>

                    {selected && (
                      <span
                        className="w-7 h-7 rounded-full flex items-center justify-center shrink-0 text-white"
                        style={{ backgroundColor: 'var(--zapp-primary)' }}
                        aria-label="Selected ringtone"
                      >
                        <Check className="w-4 h-4" />
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Custom Uploaded Ringtone */}
          <div className="zapp-card rounded-3xl p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-[var(--zapp-surface)] border border-[var(--zapp-border)] flex items-center justify-center shrink-0">
                  <Music className="w-5 h-5 zapp-icon-accent" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold">Custom Audio Ringtone</p>
                  <p className="text-xs text-[var(--zapp-muted)] truncate">
                    {settings.customRingtoneDataUrl
                      ? `Loaded: ${settings.customRingtoneName || 'Custom Audio'}`
                      : 'Upload your own MP3, WAV, M4A, or OGG tone (up to 1.5 MB)'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <input
                  ref={audioInputRef}
                  type="file"
                  accept="audio/*"
                  onChange={(e) => void handleCustomAudioUpload(e)}
                  className="sr-only"
                />
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => audioInputRef.current?.click()}
                  className="zapp-btn-secondary min-h-[44px] px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Upload className="w-3.5 h-3.5" />
                  {uploading ? 'Loading...' : settings.customRingtoneDataUrl ? 'Replace Audio' : 'Upload Audio'}
                </button>
              </div>
            </div>

            {settings.customRingtoneDataUrl && (
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[var(--zapp-border)]">
                <button
                  type="button"
                  onClick={() => handleSelectRingtone('custom')}
                  className={`min-h-[44px] px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-2 ${
                    settings.callRingtoneId === 'custom'
                      ? 'zapp-btn-primary'
                      : 'zapp-btn-secondary'
                  }`}
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  {settings.callRingtoneId === 'custom'
                    ? `Active: ${settings.customRingtoneName}`
                    : `Use "${settings.customRingtoneName}"`}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    ringtoneService.stopPreview();
                    update({
                      callRingtoneId:
                        settings.callRingtoneId === 'custom'
                          ? 'aurora_chimes'
                          : settings.callRingtoneId,
                      customRingtoneName: '',
                      customRingtoneDataUrl: '',
                    });
                  }}
                  className="min-h-[44px] px-3.5 rounded-xl text-xs font-semibold text-rose-400 hover:bg-rose-500/10 inline-flex items-center gap-1.5"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Remove
                </button>
              </div>
            )}

            {uploadError && (
              <p className="text-xs text-rose-400 pt-1">{uploadError}</p>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: MESSAGE TONES */}
      {tab === 'messages' && (
        <div className="zapp-card rounded-3xl p-5 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold">Message Notification Tones</h3>
              <p className="text-xs text-[var(--zapp-muted)]">
                Assign distinct chimes for 1-to-1 chats and group hangout rooms
              </p>
            </div>
            <div className="flex items-center gap-1 p-1 rounded-xl bg-[var(--zapp-surface)] border border-[var(--zapp-border)] shrink-0">
              <button
                type="button"
                onClick={() => setMessageTarget('direct')}
                className={`min-h-[40px] px-3.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-all ${
                  messageTarget === 'direct'
                    ? 'zapp-btn-primary'
                    : 'text-[var(--zapp-muted)] hover:text-[var(--zapp-text)]'
                }`}
              >
                <MessageSquare className="w-3.5 h-3.5" />
                Direct Chats
              </button>
              <button
                type="button"
                onClick={() => setMessageTarget('group')}
                className={`min-h-[40px] px-3.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-all ${
                  messageTarget === 'group'
                    ? 'zapp-btn-primary'
                    : 'text-[var(--zapp-muted)] hover:text-[var(--zapp-text)]'
                }`}
              >
                <UsersRound className="w-3.5 h-3.5" />
                Group Rooms
              </button>
            </div>
          </div>

          <div className="grid gap-2.5 sm:grid-cols-2">
            {MESSAGE_TONE_CATALOG.map((tone) => {
              const selected = currentMessageToneId === tone.id;
              const playing =
                preview.active && preview.kind === 'message' && preview.id === tone.id;
              return (
                <button
                  key={tone.id}
                  type="button"
                  onClick={() => handleSelectMessageTone(tone.id)}
                  className={`min-h-[64px] p-3.5 rounded-2xl border flex items-center gap-3.5 text-left transition-all active:scale-[0.99] ${
                    selected
                      ? 'border-[var(--zapp-primary)] bg-[var(--zapp-surface)] ring-1 ring-[var(--zapp-primary)]/40'
                      : 'border-[var(--zapp-border)] hover:border-[var(--zapp-primary)]/45 hover:bg-[var(--zapp-surface)]/50'
                  }`}
                >
                  <span
                    className="w-10 h-10 rounded-xl flex items-center justify-center text-white shrink-0"
                    style={{
                      background: `linear-gradient(135deg, ${tone.accentHex}, ${tone.accentHex}b5)`,
                    }}
                  >
                    {tone.id === 'silent' ? (
                      <VolumeX className="w-4 h-4" />
                    ) : playing ? (
                      <Volume2 className="w-4 h-4" />
                    ) : (
                      <Bell className="w-4 h-4" />
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold truncate">{tone.name}</p>
                    <p className="text-xs text-[var(--zapp-muted)] truncate">{tone.mood}</p>
                  </div>
                  {selected && (
                    <span
                      className="w-7 h-7 rounded-full flex items-center justify-center shrink-0 text-white"
                      style={{ backgroundColor: 'var(--zapp-primary)' }}
                    >
                      <Check className="w-4 h-4" />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 3: VOLUME MIXER, SYSTEM CUES, VIBRATION & QUIET HOURS */}
      {tab === 'mixer' && (
        <div className="space-y-4">
          {/* Volume Mixer */}
          <div className="zapp-card rounded-3xl p-5 space-y-5">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold">Audio Volume Mixer</h3>
                <p className="text-xs text-[var(--zapp-muted)]">
                  Fine-tune loudness independently for calls, messages, and interface cues
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSettings(resetCommSettings())}
                className="zapp-btn-secondary min-h-[40px] px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset Defaults
              </button>
            </div>

            <div className="space-y-4">
              {(
                [
                  {
                    key: 'ringtoneVolume',
                    label: 'Call Ringtone Volume',
                    value: settings.ringtoneVolume,
                    onRelease: () => ringtoneService.previewCallRingtone(settings.callRingtoneId),
                  },
                  {
                    key: 'messageVolume',
                    label: 'Message & Group Alert Volume',
                    value: settings.messageVolume,
                    onRelease: () => ringtoneService.previewMessageTone(settings.directMessageToneId),
                  },
                  {
                    key: 'systemSoundVolume',
                    label: 'System & Call Chime Volume',
                    value: settings.systemSoundVolume,
                    onRelease: () => ringtoneService.previewSystemCue('connected'),
                  },
                ] as const
              ).map((slider) => (
                <div key={slider.key} className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold">{slider.label}</span>
                    <span className="font-mono tabular-nums text-[var(--zapp-muted)]">
                      {slider.value}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={slider.value}
                    onChange={(e) => update({ [slider.key]: Number(e.target.value) })}
                    onPointerUp={slider.onRelease}
                    className="w-full accent-[var(--zapp-primary)] cursor-pointer h-2 rounded-lg"
                  />
                </div>
              ))}
            </div>

            {/* Behavior Toggles */}
            <div className="pt-2 border-t border-[var(--zapp-border)] divide-y divide-[var(--zapp-border)]">
              <div className="py-3.5 flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-semibold">Ascending Ringtone</p>
                  <p className="text-xs text-[var(--zapp-muted)]">
                    Start incoming ringtone softly and gradually raise to full volume
                  </p>
                </div>
                <ToggleSwitch
                  checked={settings.ascendingRingtone}
                  onChange={(v) => update({ ascendingRingtone: v })}
                  ariaLabel="Toggle ascending ringtone"
                />
              </div>

              <div className="py-3.5 flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-semibold">Outgoing Ringback Tone</p>
                  <p className="text-xs text-[var(--zapp-muted)]">
                    Play classic soft ringing tone while waiting for your friend to answer
                  </p>
                </div>
                <ToggleSwitch
                  checked={settings.outgoingRingbackEnabled}
                  onChange={(v) => update({ outgoingRingbackEnabled: v })}
                  ariaLabel="Toggle outgoing ringback tone"
                />
              </div>

              <div className="py-3.5 flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-semibold">Call Connected &amp; Ended Chimes</p>
                  <p className="text-xs text-[var(--zapp-muted)]">
                    Play subtle harmonic cues when a call connects, ends, or is busy
                  </p>
                </div>
                <ToggleSwitch
                  checked={settings.callStatusChimes}
                  onChange={(v) => update({ callStatusChimes: v })}
                  ariaLabel="Toggle call status chimes"
                />
              </div>

              <div className="pt-3.5 flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-semibold">In-Chat Send Sound</p>
                  <p className="text-xs text-[var(--zapp-muted)]">
                    Play a soft tactile pop whenever you send a chat message
                  </p>
                </div>
                <ToggleSwitch
                  checked={settings.inChatSendSound}
                  onChange={(v) => {
                    update({ inChatSendSound: v });
                    if (v) ringtoneService.previewSystemCue('send');
                  }}
                  ariaLabel="Toggle in-chat send sound"
                />
              </div>
            </div>
          </div>

          {/* System Cues Preview Strip */}
          <div className="zapp-card rounded-3xl p-5 space-y-3">
            <div>
              <h3 className="text-sm font-bold">Preview System Cues</h3>
              <p className="text-xs text-[var(--zapp-muted)]">
                Audition Zapp&apos;s built-in acoustic alerts
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {(
                [
                  { id: 'connected', label: 'Call Connected' },
                  { id: 'ended', label: 'Call Ended' },
                  { id: 'send', label: 'Message Sent' },
                  { id: 'friend', label: 'Friend Request' },
                  { id: 'game', label: 'Game Invite' },
                ] as const
              ).map((cue) => (
                <button
                  key={cue.id}
                  type="button"
                  onClick={() => ringtoneService.previewSystemCue(cue.id)}
                  className="zapp-btn-secondary min-h-[40px] px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Play className="w-3 h-3 fill-current" />
                  {cue.label}
                </button>
              ))}
            </div>
          </div>

          {/* Vibration Patterns */}
          <div className="zapp-card rounded-3xl p-5 space-y-4">
            <div className="flex items-center gap-2.5">
              <Vibrate className="w-4 h-4 zapp-icon-accent" />
              <div>
                <h3 className="text-sm font-bold">Mobile Vibration Patterns</h3>
                <p className="text-xs text-[var(--zapp-muted)]">
                  Tap a rhythm to select and feel it on supported phones
                </p>
              </div>
            </div>

            <div className="space-y-3">
              {(
                [
                  { key: 'callVibration', label: 'Incoming Calls', channel: 'call' },
                  { key: 'messageVibration', label: 'Messages & Alerts', channel: 'message' },
                ] as const
              ).map((group) => (
                <div key={group.key} className="space-y-2">
                  <p className="text-xs font-semibold text-[var(--zapp-muted)]">{group.label}</p>
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                    {VIBRATION_PRESETS.map((preset) => {
                      const active = settings[group.key] === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => {
                            update({ [group.key]: preset.id as VibrationPresetId });
                            const pat = getVibrationPattern(preset.id, group.channel);
                            if (pat.length > 0) ringtoneService.vibratePattern(pat);
                          }}
                          className={`min-h-[44px] px-3 rounded-xl text-xs font-semibold transition-all whitespace-nowrap ${
                            active ? 'zapp-btn-primary' : 'zapp-btn-secondary'
                          }`}
                        >
                          {preset.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Quiet Hours / Do Not Disturb */}
          <div className="zapp-card rounded-3xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[var(--zapp-surface)] border border-[var(--zapp-border)] flex items-center justify-center shrink-0">
                  <MoonStar className="w-5 h-5 zapp-icon-accent" />
                </div>
                <div>
                  <p className="text-sm font-semibold">Quiet Hours</p>
                  <p className="text-xs text-[var(--zapp-muted)]">
                    Automatically mute ringtones and chimes during your rest hours
                  </p>
                </div>
              </div>
              <ToggleSwitch
                checked={settings.quietHoursEnabled}
                onChange={(v) => update({ quietHoursEnabled: v })}
                ariaLabel="Toggle quiet hours"
              />
            </div>

            {settings.quietHoursEnabled && (
              <div className="grid grid-cols-2 gap-3 pt-2 border-t border-[var(--zapp-border)]">
                <label className="space-y-1.5">
                  <span className="text-xs font-medium text-[var(--zapp-muted)]">Starts at</span>
                  <select
                    value={settings.quietHoursStart}
                    onChange={(e) => update({ quietHoursStart: Number(e.target.value) })}
                    className="zapp-input w-full h-11 px-3 rounded-xl text-xs font-semibold"
                  >
                    {Array.from({ length: 24 }, (_, h) => (
                      <option key={h} value={h}>
                        {formatHourLabel(h)}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1.5">
                  <span className="text-xs font-medium text-[var(--zapp-muted)]">Ends at</span>
                  <select
                    value={settings.quietHoursEnd}
                    onChange={(e) => update({ quietHoursEnd: Number(e.target.value) })}
                    className="zapp-input w-full h-11 px-3 rounded-xl text-xs font-semibold"
                  >
                    {Array.from({ length: 24 }, (_, h) => (
                      <option key={h} value={h}>
                        {formatHourLabel(h)}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
