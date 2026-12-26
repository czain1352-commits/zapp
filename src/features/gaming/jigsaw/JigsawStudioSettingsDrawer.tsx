import React, { useEffect, useState } from 'react';
import {
  Clock,
  Eye,
  Headphones,
  Music,
  SlidersHorizontal,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { jigsawAudio, JigsawStudioPreferences } from './jigsawAudio';
import { NeonPillButton, NeonToggleSwitch, SheetModalFrame } from '../../../components/ui';

export interface JigsawStudioSettingsDrawerProps {
  open: boolean;
  onClose: () => void;
  hasVoiceChat?: boolean;
  onVoiceVolumeChange?: (volume01: number) => void;
}

export const JigsawStudioSettingsDrawer: React.FC<JigsawStudioSettingsDrawerProps> = ({
  open,
  onClose,
  hasVoiceChat = false,
  onVoiceVolumeChange,
}) => {
  const [prefs, setPrefs] = useState<JigsawStudioPreferences>(() => jigsawAudio.getPreferences());

  useEffect(() => jigsawAudio.subscribePreferences(setPrefs), []);

  const updatePref = (patch: Partial<JigsawStudioPreferences>) => {
    const next = jigsawAudio.updatePreferences(patch);
    if (onVoiceVolumeChange && (patch.voiceVolume !== undefined || patch.voiceMuted !== undefined)) {
      onVoiceVolumeChange(next.voiceMuted ? 0 : next.voiceVolume / 100);
    }
  };

  return (
    <SheetModalFrame
      open={open}
      onClose={onClose}
      ariaLabel="Jigsaw Studio settings"
      title="Settings"
      leading={<SlidersHorizontal className="w-4 h-4 zapp-icon-accent" />}
      maxWidthClass="sm:max-w-md"
      bodyClassName="p-5 space-y-5"
      footer={
        <div className="flex justify-end">
          <NeonPillButton variant="primary" size="md" onClick={onClose}>
            Done
          </NeonPillButton>
        </div>
      }
    >
      {/* Sound Effects */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-3">
          <span className="text-sm font-semibold inline-flex items-center gap-2">
            {prefs.sfxMuted ? (
              <VolumeX className="w-4 h-4 text-rose-400" />
            ) : (
              <Volume2 className="w-4 h-4 zapp-icon-accent" />
            )}
            Sound Effects
          </span>
          <NeonToggleSwitch
            checked={!prefs.sfxMuted}
            onChange={(enabled) => updatePref({ sfxMuted: !enabled })}
            ariaLabel="Toggle sound effects"
          />
        </div>
        <div className="flex items-center gap-3">
          <input
            type="range"
            min={0}
            max={100}
            value={prefs.sfxVolume}
            disabled={prefs.sfxMuted}
            onChange={(e) => updatePref({ sfxVolume: Number(e.target.value) })}
            onPointerUp={() => jigsawAudio.play('snap_lock')}
            aria-label="Sound effects volume"
            className="flex-1 accent-[var(--zapp-primary)] cursor-pointer disabled:opacity-40"
          />
          <span className="w-10 text-right text-xs font-semibold tabular-nums text-[var(--zapp-muted)]">
            {prefs.sfxVolume}%
          </span>
        </div>
      </div>

      {/* Ambient Music (Off by default) */}
      <div className="space-y-2 pt-4 border-t border-[var(--zapp-border)]">
        <div className="flex items-center justify-between gap-3">
          <span className="text-sm font-semibold inline-flex items-center gap-2">
            <Music className="w-4 h-4 zapp-icon-accent" />
            Ambient Music
          </span>
          <NeonToggleSwitch
            checked={prefs.musicEnabled}
            onChange={(enabled) => updatePref({ musicEnabled: enabled })}
            ariaLabel="Toggle ambient music"
          />
        </div>
        <div className="flex items-center gap-3">
          <input
            type="range"
            min={0}
            max={100}
            value={prefs.musicVolume}
            disabled={!prefs.musicEnabled}
            onChange={(e) => updatePref({ musicVolume: Number(e.target.value) })}
            aria-label="Ambient music volume"
            className="flex-1 accent-[var(--zapp-primary)] cursor-pointer disabled:opacity-40"
          />
          <span className="w-10 text-right text-xs font-semibold tabular-nums text-[var(--zapp-muted)]">
            {prefs.musicVolume}%
          </span>
        </div>
      </div>

      {/* Voice Chat Output Volume (Multiplayer) */}
      {hasVoiceChat && (
        <div className="space-y-2 pt-4 border-t border-[var(--zapp-border)]">
          <div className="flex items-center justify-between gap-3">
            <span className="text-sm font-semibold inline-flex items-center gap-2">
              <Headphones className="w-4 h-4 zapp-icon-accent" />
              Voice Chat
            </span>
            <NeonToggleSwitch
              checked={!prefs.voiceMuted}
              onChange={(enabled) => updatePref({ voiceMuted: !enabled })}
              ariaLabel="Toggle voice chat audio"
            />
          </div>
          <div className="flex items-center gap-3">
            <input
              type="range"
              min={0}
              max={100}
              value={prefs.voiceVolume}
              disabled={prefs.voiceMuted}
              onChange={(e) => updatePref({ voiceVolume: Number(e.target.value) })}
              aria-label="Voice chat volume"
              className="flex-1 accent-[var(--zapp-primary)] cursor-pointer disabled:opacity-40"
            />
            <span className="w-10 text-right text-xs font-semibold tabular-nums text-[var(--zapp-muted)]">
              {prefs.voiceVolume}%
            </span>
          </div>
        </div>
      )}

      {/* Board Assists */}
      <div className="pt-4 border-t border-[var(--zapp-border)] grid grid-cols-2 gap-2.5">
        <button
          type="button"
          onClick={() => updatePref({ showGhostGuide: !prefs.showGhostGuide })}
          className={`h-11 px-3 rounded-2xl border text-xs font-semibold flex items-center justify-between transition-colors ${
            prefs.showGhostGuide
              ? 'border-[var(--zapp-accent)]/60 bg-[var(--zapp-accent)]/12 text-[var(--zapp-text)]'
              : 'border-[var(--zapp-border)] bg-[var(--zapp-surface)] text-[var(--zapp-muted)]'
          }`}
        >
          <span className="inline-flex items-center gap-1.5">
            <Eye className="w-3.5 h-3.5" />
            Guide
          </span>
          <span>{prefs.showGhostGuide ? 'On' : 'Off'}</span>
        </button>

        <button
          type="button"
          onClick={() => updatePref({ showTimer: !prefs.showTimer })}
          className={`h-11 px-3 rounded-2xl border text-xs font-semibold flex items-center justify-between transition-colors ${
            prefs.showTimer
              ? 'border-[var(--zapp-accent)]/60 bg-[var(--zapp-accent)]/12 text-[var(--zapp-text)]'
              : 'border-[var(--zapp-border)] bg-[var(--zapp-surface)] text-[var(--zapp-muted)]'
          }`}
        >
          <span className="inline-flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5" />
            Timer
          </span>
          <span>{prefs.showTimer ? 'On' : 'Off'}</span>
        </button>
      </div>
    </SheetModalFrame>
  );
};
