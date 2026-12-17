import React, { useEffect, useState } from 'react';
import {
  Clock,
  Eye,
  Headphones,
  Music,
  SlidersHorizontal,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { jigsawAudio, JigsawStudioPreferences } from './jigsawAudio';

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

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const updatePref = (patch: Partial<JigsawStudioPreferences>) => {
    const next = jigsawAudio.updatePreferences(patch);
    if (onVoiceVolumeChange && (patch.voiceVolume !== undefined || patch.voiceMuted !== undefined)) {
      onVoiceVolumeChange(next.voiceMuted ? 0 : next.voiceVolume / 100);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="nature-studio-settings-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl border border-white/15 bg-slate-950/95 text-white shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <SlidersHorizontal className="w-4 h-4 text-emerald-400" />
            <h2 id="nature-studio-settings-title" className="text-base font-bold tracking-tight">
              Settings
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/15 flex items-center justify-center transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          {/* Sound Effects */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm font-semibold inline-flex items-center gap-2">
                {prefs.sfxMuted ? (
                  <VolumeX className="w-4 h-4 text-rose-400" />
                ) : (
                  <Volume2 className="w-4 h-4 text-emerald-400" />
                )}
                Sound Effects
              </span>
              <button
                type="button"
                onClick={() => updatePref({ sfxMuted: !prefs.sfxMuted })}
                className={`h-8 px-3 rounded-lg text-xs font-semibold transition-colors ${
                  !prefs.sfxMuted
                    ? 'bg-emerald-500 text-slate-950'
                    : 'bg-white/10 text-slate-300 hover:bg-white/15'
                }`}
              >
                {prefs.sfxMuted ? 'Off' : 'On'}
              </button>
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
                className="flex-1 accent-emerald-400 cursor-pointer disabled:opacity-40"
              />
              <span className="w-10 text-right text-xs font-semibold tabular-nums text-slate-300">
                {prefs.sfxVolume}%
              </span>
            </div>
          </div>

          {/* Ambient Music (Off by default) */}
          <div className="space-y-2 pt-4 border-t border-white/10">
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm font-semibold inline-flex items-center gap-2">
                <Music className="w-4 h-4 text-emerald-400" />
                Ambient Music
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={prefs.musicEnabled}
                onClick={() => updatePref({ musicEnabled: !prefs.musicEnabled })}
                className={`h-8 px-3 rounded-lg text-xs font-semibold transition-colors ${
                  prefs.musicEnabled
                    ? 'bg-emerald-500 text-slate-950'
                    : 'bg-white/10 text-slate-300 hover:bg-white/15'
                }`}
              >
                {prefs.musicEnabled ? 'On' : 'Off'}
              </button>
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
                className="flex-1 accent-emerald-400 cursor-pointer disabled:opacity-40"
              />
              <span className="w-10 text-right text-xs font-semibold tabular-nums text-slate-300">
                {prefs.musicVolume}%
              </span>
            </div>
          </div>

          {/* Voice Chat Output Volume (Multiplayer) */}
          {hasVoiceChat && (
            <div className="space-y-2 pt-4 border-t border-white/10">
              <div className="flex items-center justify-between gap-3">
                <span className="text-sm font-semibold inline-flex items-center gap-2">
                  <Headphones className="w-4 h-4 text-emerald-400" />
                  Voice Chat
                </span>
                <button
                  type="button"
                  onClick={() => updatePref({ voiceMuted: !prefs.voiceMuted })}
                  className={`h-8 px-3 rounded-lg text-xs font-semibold transition-colors ${
                    !prefs.voiceMuted
                      ? 'bg-emerald-500 text-slate-950'
                      : 'bg-white/10 text-slate-300 hover:bg-white/15'
                  }`}
                >
                  {prefs.voiceMuted ? 'Muted' : 'On'}
                </button>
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
                  className="flex-1 accent-emerald-400 cursor-pointer disabled:opacity-40"
                />
                <span className="w-10 text-right text-xs font-semibold tabular-nums text-slate-300">
                  {prefs.voiceVolume}%
                </span>
              </div>
            </div>
          )}

          {/* Board Assists */}
          <div className="pt-4 border-t border-white/10 grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => updatePref({ showGhostGuide: !prefs.showGhostGuide })}
              className={`h-11 px-3 rounded-xl border text-xs font-semibold flex items-center justify-between transition-colors ${
                prefs.showGhostGuide
                  ? 'border-emerald-400/60 bg-emerald-500/15 text-white'
                  : 'border-white/10 bg-white/5 text-slate-300'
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
              className={`h-11 px-3 rounded-xl border text-xs font-semibold flex items-center justify-between transition-colors ${
                prefs.showTimer
                  ? 'border-emerald-400/60 bg-emerald-500/15 text-white'
                  : 'border-white/10 bg-white/5 text-slate-300'
              }`}
            >
              <span className="inline-flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5" />
                Timer
              </span>
              <span>{prefs.showTimer ? 'On' : 'Off'}</span>
            </button>
          </div>
        </div>

        <div className="px-5 py-3.5 border-t border-white/10 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="h-10 px-6 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-sm font-bold transition-colors"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
