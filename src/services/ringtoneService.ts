import { NotificationSoundProfile, UserNotificationKind } from '../models/types';
import {
  CallRingtoneId,
  getVibrationPattern,
  isWithinQuietHours,
  loadCommSettings,
  MessageToneId,
} from './commSettingsService';

export interface PreviewState {
  active: boolean;
  kind: 'none' | 'ringtone' | 'message' | 'system';
  id: string | null;
}

interface SynthNote {
  freqs: number[];
  delay: number;
  duration: number;
  gain: number;
  wave?: OscillatorType;
  attack?: number;
  filterHz?: number;
  detuneCents?: number;
}

/**
 * Polyphonic Web Audio synthesizer for Zapp call ringtones, message chimes,
 * outgoing ringback, status tones, and custom uploaded ringtone playback.
 * Uses warm envelopes, harmonic overtones, and low-pass filtering so every
 * sound feels crisp, musical, and pleasant on mobile & desktop speakers.
 */
class RingtoneService {
  private ctx: AudioContext | null = null;
  private loopTimer: ReturnType<typeof setInterval> | null = null;
  private previewStopTimer: ReturnType<typeof setTimeout> | null = null;
  private customAudioEl: HTMLAudioElement | null = null;
  private mode: 'none' | 'incoming' | 'outgoing' | 'preview' = 'none';
  private unlockBound = false;
  private lastSoundAtMs = 0;
  private incomingCycleCount = 0;
  private previewState: PreviewState = { active: false, kind: 'none', id: null };
  private previewListeners = new Set<(state: PreviewState) => void>();

  constructor() {
    this.bindAutoUnlock();
  }

  private bindAutoUnlock(): void {
    if (this.unlockBound || typeof window === 'undefined' || typeof window.addEventListener !== 'function') {
      return;
    }
    this.unlockBound = true;
    const unlock = () => {
      this.unlockAudio();
    };
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('touchstart', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
  }

  unlockAudio(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    try {
      if (!this.ctx || this.ctx.state === 'closed') {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  subscribePreviewState(listener: (state: PreviewState) => void): () => void {
    this.previewListeners.add(listener);
    listener(this.previewState);
    return () => {
      this.previewListeners.delete(listener);
    };
  }

  private emitPreviewState(next: PreviewState): void {
    this.previewState = next;
    this.previewListeners.forEach((fn) => fn(next));
  }

  private playAcousticNote(note: SynthNote, volumeScale: number): void {
    const ctx = this.ensureContext();
    if (!ctx || volumeScale <= 0.005) return;
    try {
      const start = ctx.currentTime + note.delay;
      const peak = Math.min(0.32, Math.max(0.001, note.gain * volumeScale));
      const safeDuration = Math.max(0.02, note.duration);
      const attack = Math.min(note.attack ?? 0.018, safeDuration * 0.45);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(peak, start + attack);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + safeDuration);

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(note.filterHz ?? 4200, start);
      filter.Q.setValueAtTime(0.8, start);

      filter.connect(gain);
      gain.connect(ctx.destination);

      note.freqs.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        osc.type = note.wave ?? 'sine';
        osc.frequency.setValueAtTime(f, start);
        if (note.detuneCents && idx > 0) {
          osc.detune.setValueAtTime(note.detuneCents, start);
        }
        osc.connect(filter);
        osc.start(start);
        osc.stop(start + note.duration + 0.04);
      });
    } catch {
      // Ignore browser autoplay lock before first gesture
    }
  }

  private playSequence(notes: SynthNote[], volumeScale: number): void {
    for (const n of notes) {
      this.playAcousticNote(n, volumeScale);
    }
  }

  vibratePattern(pattern: number | number[]): void {
    if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
    try {
      navigator.vibrate(pattern);
    } catch {
      // Ignore vibration restriction
    }
  }

  private getCallRingtoneNotes(ringtoneId: Exclude<CallRingtoneId, 'custom'>): {
    notes: SynthNote[];
    cadenceMs: number;
  } {
    switch (ringtoneId) {
      case 'velvet_harp':
        // Flowing Dmaj9 harp arpeggio
        return {
          cadenceMs: 2800,
          notes: [
            { freqs: [587.33], delay: 0, duration: 0.55, gain: 0.13, wave: 'triangle', filterHz: 2800 },
            { freqs: [739.99], delay: 0.13, duration: 0.55, gain: 0.12, wave: 'triangle', filterHz: 3000 },
            { freqs: [880.0], delay: 0.26, duration: 0.6, gain: 0.12, wave: 'sine', filterHz: 3400 },
            { freqs: [1108.73], delay: 0.39, duration: 0.65, gain: 0.11, wave: 'sine', filterHz: 3600 },
            { freqs: [1318.51, 659.25], delay: 0.54, duration: 0.85, gain: 0.12, wave: 'sine', filterHz: 3200 },
            { freqs: [1174.66, 880.0], delay: 0.92, duration: 0.95, gain: 0.11, wave: 'sine', filterHz: 3000 },
          ],
        };
      case 'crystal_rain':
        // Sparkling celesta high droplets
        return {
          cadenceMs: 2500,
          notes: [
            { freqs: [1046.5, 2093.0], delay: 0, duration: 0.32, gain: 0.095, wave: 'sine', filterHz: 4800 },
            { freqs: [1318.51, 2637.02], delay: 0.16, duration: 0.32, gain: 0.09, wave: 'sine', filterHz: 4800 },
            { freqs: [1567.98], delay: 0.32, duration: 0.4, gain: 0.1, wave: 'sine', filterHz: 4600 },
            { freqs: [1174.66, 1760.0], delay: 0.56, duration: 0.45, gain: 0.095, wave: 'sine', filterHz: 4500 },
            { freqs: [1318.51, 1975.53], delay: 0.82, duration: 0.65, gain: 0.095, wave: 'sine', filterHz: 4200 },
          ],
        };
      case 'midnight_piano':
        // Lush electric-piano Maj7 chord progression
        return {
          cadenceMs: 3000,
          notes: [
            { freqs: [349.23, 440.0, 523.25, 659.25], delay: 0, duration: 0.85, gain: 0.075, wave: 'triangle', attack: 0.03, filterHz: 2200, detuneCents: 4 },
            { freqs: [392.0, 493.88, 587.33, 739.99], delay: 0.55, duration: 0.95, gain: 0.078, wave: 'triangle', attack: 0.03, filterHz: 2400, detuneCents: 4 },
            { freqs: [523.25, 659.25, 783.99, 987.77], delay: 1.15, duration: 1.05, gain: 0.08, wave: 'sine', attack: 0.035, filterHz: 2600 },
          ],
        };
      case 'solar_pulse':
        // Bright marimba rhythmic hook
        return {
          cadenceMs: 2400,
          notes: [
            { freqs: [659.25], delay: 0, duration: 0.16, gain: 0.14, wave: 'triangle', attack: 0.008, filterHz: 3200 },
            { freqs: [783.99], delay: 0.14, duration: 0.16, gain: 0.14, wave: 'triangle', attack: 0.008, filterHz: 3200 },
            { freqs: [987.77], delay: 0.28, duration: 0.22, gain: 0.15, wave: 'triangle', attack: 0.008, filterHz: 3400 },
            { freqs: [783.99], delay: 0.5, duration: 0.16, gain: 0.13, wave: 'triangle', attack: 0.008, filterHz: 3200 },
            { freqs: [1318.51, 659.25], delay: 0.66, duration: 0.48, gain: 0.14, wave: 'sine', attack: 0.01, filterHz: 3600 },
            { freqs: [1174.66], delay: 1.08, duration: 0.36, gain: 0.12, wave: 'sine', attack: 0.01, filterHz: 3400 },
          ],
        };
      case 'zen_bamboo':
        // Serene Eastern pentatonic bowl resonance
        return {
          cadenceMs: 3000,
          notes: [
            { freqs: [440.0, 880.0], delay: 0, duration: 1.1, gain: 0.11, wave: 'sine', attack: 0.04, filterHz: 2200 },
            { freqs: [523.25], delay: 0.38, duration: 0.9, gain: 0.1, wave: 'sine', attack: 0.03, filterHz: 2400 },
            { freqs: [659.25, 1318.51], delay: 0.78, duration: 1.25, gain: 0.105, wave: 'sine', attack: 0.045, filterHz: 2600 },
          ],
        };
      case 'golden_hour':
        // Warm kalimba lullaby
        return {
          cadenceMs: 2800,
          notes: [
            { freqs: [523.25], delay: 0, duration: 0.35, gain: 0.13, wave: 'sine', attack: 0.01, filterHz: 2800 },
            { freqs: [659.25], delay: 0.2, duration: 0.35, gain: 0.13, wave: 'sine', attack: 0.01, filterHz: 2800 },
            { freqs: [783.99], delay: 0.4, duration: 0.42, gain: 0.13, wave: 'sine', attack: 0.01, filterHz: 3000 },
            { freqs: [1046.5], delay: 0.62, duration: 0.55, gain: 0.12, wave: 'triangle', attack: 0.015, filterHz: 2600 },
            { freqs: [880.0, 523.25], delay: 0.96, duration: 0.75, gain: 0.12, wave: 'sine', attack: 0.02, filterHz: 2800 },
          ],
        };
      case 'emerald_wave':
        // Dreamy ambient shimmer swell
        return {
          cadenceMs: 3000,
          notes: [
            { freqs: [392.0, 587.33, 783.99], delay: 0, duration: 1.05, gain: 0.085, wave: 'sine', attack: 0.12, filterHz: 2500, detuneCents: 6 },
            { freqs: [493.88, 739.99, 987.77], delay: 0.72, duration: 1.2, gain: 0.09, wave: 'sine', attack: 0.14, filterHz: 2800, detuneCents: 6 },
          ],
        };
      case 'classic_bell':
        // Refined dual-tone modern telephone bell
        return {
          cadenceMs: 2600,
          notes: [
            { freqs: [783.99, 987.77], delay: 0, duration: 0.12, gain: 0.12, wave: 'sine', attack: 0.008 },
            { freqs: [783.99, 987.77], delay: 0.14, duration: 0.12, gain: 0.12, wave: 'sine', attack: 0.008 },
            { freqs: [783.99, 987.77], delay: 0.28, duration: 0.14, gain: 0.12, wave: 'sine', attack: 0.008 },
            { freqs: [880.0, 1174.66], delay: 0.62, duration: 0.12, gain: 0.12, wave: 'sine', attack: 0.008 },
            { freqs: [880.0, 1174.66], delay: 0.76, duration: 0.12, gain: 0.12, wave: 'sine', attack: 0.008 },
            { freqs: [880.0, 1174.66], delay: 0.9, duration: 0.18, gain: 0.12, wave: 'sine', attack: 0.008 },
          ],
        };
      case 'cosmic_drift':
        // Ethereal floating fifths
        return {
          cadenceMs: 3000,
          notes: [
            { freqs: [440.0, 659.25], delay: 0, duration: 0.85, gain: 0.095, wave: 'sine', attack: 0.06, filterHz: 3200 },
            { freqs: [587.33, 880.0], delay: 0.52, duration: 0.95, gain: 0.1, wave: 'sine', attack: 0.06, filterHz: 3600 },
            { freqs: [659.25, 987.77, 1318.51], delay: 1.1, duration: 1.15, gain: 0.09, wave: 'sine', attack: 0.08, filterHz: 3800 },
          ],
        };
      case 'aurora_chimes':
      default:
        // Signature lush Zapp Aurora Chimes
        return {
          cadenceMs: 2600,
          notes: [
            { freqs: [587.33, 880.0], delay: 0, duration: 0.34, gain: 0.125, wave: 'sine', attack: 0.015, filterHz: 3800 },
            { freqs: [783.99, 1046.5], delay: 0.24, duration: 0.42, gain: 0.13, wave: 'sine', attack: 0.015, filterHz: 4000 },
            { freqs: [880.0, 1174.66], delay: 0.52, duration: 0.54, gain: 0.125, wave: 'sine', attack: 0.018, filterHz: 4000 },
            { freqs: [1318.51, 1567.98], delay: 0.86, duration: 0.65, gain: 0.095, wave: 'sine', attack: 0.02, filterHz: 4200 },
          ],
        };
    }
  }

  private getMessageToneNotes(toneId: MessageToneId): SynthNote[] {
    switch (toneId) {
      case 'silent':
        return [];
      case 'dew_drop':
        return [
          { freqs: [880.0], delay: 0, duration: 0.12, gain: 0.12, wave: 'sine', attack: 0.008, filterHz: 3800 },
          { freqs: [1318.51], delay: 0.08, duration: 0.24, gain: 0.11, wave: 'sine', attack: 0.01, filterHz: 4200 },
        ];
      case 'glass_note':
        return [
          { freqs: [1174.66, 2349.32], delay: 0, duration: 0.16, gain: 0.09, wave: 'sine', attack: 0.006, filterHz: 5000 },
          { freqs: [1567.98], delay: 0.1, duration: 0.3, gain: 0.1, wave: 'sine', attack: 0.01, filterHz: 4800 },
        ];
      case 'warm_wood':
        return [
          { freqs: [523.25], delay: 0, duration: 0.11, gain: 0.15, wave: 'triangle', attack: 0.006, filterHz: 2200 },
          { freqs: [783.99], delay: 0.085, duration: 0.18, gain: 0.13, wave: 'triangle', attack: 0.008, filterHz: 2400 },
        ];
      case 'velvet_chime':
        return [
          { freqs: [659.25], delay: 0, duration: 0.16, gain: 0.11, wave: 'sine', attack: 0.014, filterHz: 3200 },
          { freqs: [880.0, 1046.5], delay: 0.11, duration: 0.28, gain: 0.1, wave: 'sine', attack: 0.016, filterHz: 3400 },
        ];
      case 'spark_ping':
        return [
          { freqs: [739.99], delay: 0, duration: 0.08, gain: 0.12, wave: 'triangle', attack: 0.005, filterHz: 4000 },
          { freqs: [1108.73], delay: 0.07, duration: 0.1, gain: 0.12, wave: 'triangle', attack: 0.005, filterHz: 4200 },
          { freqs: [1479.98], delay: 0.14, duration: 0.24, gain: 0.11, wave: 'sine', attack: 0.008, filterHz: 4500 },
        ];
      case 'breeze_bell':
        return [
          { freqs: [1046.5, 1318.51], delay: 0, duration: 0.28, gain: 0.085, wave: 'sine', attack: 0.025, filterHz: 4200 },
          { freqs: [1567.98], delay: 0.14, duration: 0.38, gain: 0.08, wave: 'sine', attack: 0.03, filterHz: 4400 },
        ];
      case 'silk_pop':
      default:
        return [
          { freqs: [783.99], delay: 0, duration: 0.11, gain: 0.12, wave: 'sine', attack: 0.008, filterHz: 3800 },
          { freqs: [1046.5, 1567.98], delay: 0.08, duration: 0.22, gain: 0.105, wave: 'sine', attack: 0.01, filterHz: 4200 },
        ];
    }
  }

  private stopCustomAudio(): void {
    if (this.customAudioEl) {
      try {
        this.customAudioEl.pause();
        this.customAudioEl.currentTime = 0;
      } catch {
        // Ignore
      }
      this.customAudioEl = null;
    }
  }

  private playCustomAudio(dataUrl: string, volume: number, loop: boolean): boolean {
    if (typeof Audio === 'undefined' || !dataUrl.startsWith('data:audio/')) return false;
    try {
      this.stopCustomAudio();
      const audio = new Audio(dataUrl);
      audio.loop = loop;
      audio.volume = Math.max(0, Math.min(1, volume));
      this.customAudioEl = audio;
      void audio.play().catch(() => {});
      return true;
    } catch {
      return false;
    }
  }

  playMessageTone(
    toneId: MessageToneId,
    options?: { volume?: number; vibrate?: boolean; isPreview?: boolean },
  ): void {
    const settings = loadCommSettings();
    if (!options?.isPreview && isWithinQuietHours(settings)) return;
    if (toneId === 'silent') return;

    const vol = (options?.volume ?? settings.messageVolume) / 100;
    const notes = this.getMessageToneNotes(toneId);
    this.playSequence(notes, vol);

    if (options?.vibrate) {
      const pattern = getVibrationPattern(settings.messageVibration, 'message');
      if (pattern.length > 0) this.vibratePattern(pattern);
    }
  }

  playChatSendPop(): void {
    const settings = loadCommSettings();
    if (!settings.inChatSendSound || isWithinQuietHours(settings)) return;
    const vol = (settings.systemSoundVolume / 100) * 0.65;
    if (vol <= 0.01) return;
    this.playSequence(
      [
        { freqs: [660], delay: 0, duration: 0.055, gain: 0.08, wave: 'sine', attack: 0.005, filterHz: 2600 },
        { freqs: [990], delay: 0.035, duration: 0.075, gain: 0.065, wave: 'sine', attack: 0.005, filterHz: 3000 },
      ],
      vol,
    );
  }

  playNotificationSound(
    kind: UserNotificationKind | 'test',
    profile: NotificationSoundProfile = 'zapp_classic',
    options?: { vibrate?: boolean; bypassThrottle?: boolean },
  ): void {
    const now = Date.now();
    if (!options?.bypassThrottle && now - this.lastSoundAtMs < 350) {
      return;
    }
    this.lastSoundAtMs = now;

    if (this.mode === 'incoming') {
      return;
    }

    const settings = loadCommSettings();
    if (!options?.bypassThrottle && isWithinQuietHours(settings)) {
      return;
    }

    const msgVol = settings.messageVolume / 100;
    const sysVol = settings.systemSoundVolume / 100;

    if (kind === 'message') {
      this.playMessageTone(settings.directMessageToneId, {
        volume: settings.messageVolume,
        vibrate: options?.vibrate,
        isPreview: options?.bypassThrottle,
      });
      return;
    }

    if (kind === 'room_message') {
      this.playMessageTone(settings.groupMessageToneId, {
        volume: settings.messageVolume,
        vibrate: options?.vibrate,
        isPreview: options?.bypassThrottle,
      });
      return;
    }

    const wave: OscillatorType = profile === 'arcade' ? 'triangle' : 'sine';
    const shift =
      profile === 'crystal' ? 1.15 : profile === 'soft_bell' ? 0.9 : profile === 'arcade' ? 1.05 : 1;
    const note = (hz: number) => Math.round(hz * shift * 100) / 100;

    switch (kind) {
      case 'friend_request':
      case 'friend_accepted':
        this.playSequence(
          [
            { freqs: [note(523.25)], delay: 0, duration: 0.14, gain: 0.11, wave },
            { freqs: [note(659.25)], delay: 0.095, duration: 0.15, gain: 0.115, wave },
            { freqs: [note(783.99), note(1046.5)], delay: 0.19, duration: 0.28, gain: 0.115, wave },
          ],
          sysVol,
        );
        if (options?.vibrate) {
          const pat = getVibrationPattern(settings.messageVibration, 'message');
          if (pat.length > 0) this.vibratePattern(pat);
        }
        break;
      case 'game_invite':
        this.playSequence(
          [
            { freqs: [note(587.33)], delay: 0, duration: 0.1, gain: 0.11, wave: 'triangle' },
            { freqs: [note(739.99)], delay: 0.08, duration: 0.1, gain: 0.11, wave: 'triangle' },
            { freqs: [note(880)], delay: 0.16, duration: 0.12, gain: 0.12, wave: 'triangle' },
            { freqs: [note(1174.66)], delay: 0.25, duration: 0.28, gain: 0.12, wave: 'sine' },
          ],
          sysVol,
        );
        if (options?.vibrate) this.vibratePattern([140, 60, 100, 60, 160]);
        break;
      case 'group_call':
      case 'call':
        this.playSequence(
          [
            { freqs: [note(783.99), note(1046.5)], delay: 0, duration: 0.22, gain: 0.12, wave },
            { freqs: [note(987.77), note(1318.5)], delay: 0.18, duration: 0.28, gain: 0.12, wave },
          ],
          Math.max(msgVol, settings.ringtoneVolume / 100),
        );
        if (options?.vibrate) {
          const pat = getVibrationPattern(settings.callVibration, 'call');
          if (pat.length > 0) this.vibratePattern(pat);
        }
        break;
      case 'missed_call':
        this.playSequence(
          [
            { freqs: [note(659.25)], delay: 0, duration: 0.16, gain: 0.1, wave },
            { freqs: [note(493.88)], delay: 0.14, duration: 0.24, gain: 0.095, wave },
          ],
          sysVol,
        );
        if (options?.vibrate) this.vibratePattern([140, 80, 140]);
        break;
      case 'shared_world':
        this.playSequence(
          [
            { freqs: [note(523.25), note(783.99)], delay: 0, duration: 0.2, gain: 0.1, wave: 'sine' },
            { freqs: [note(659.25), note(987.77)], delay: 0.14, duration: 0.28, gain: 0.105, wave: 'sine' },
          ],
          sysVol,
        );
        if (options?.vibrate) this.vibratePattern([110, 60, 110]);
        break;
      case 'test':
      default:
        this.playSequence(
          [
            { freqs: [note(659.25)], delay: 0, duration: 0.13, gain: 0.115, wave },
            { freqs: [note(880)], delay: 0.1, duration: 0.15, gain: 0.12, wave },
            { freqs: [note(1174.66), note(1318.51)], delay: 0.2, duration: 0.3, gain: 0.115, wave },
          ],
          Math.max(0.5, sysVol),
        );
        if (options?.vibrate) {
          const pat = getVibrationPattern(settings.messageVibration, 'message');
          if (pat.length > 0) this.vibratePattern(pat);
        }
        break;
    }
  }

  startIncomingRingtone(vibrate = true): void {
    if (this.mode === 'incoming') return;
    this.stopAll();
    const settings = loadCommSettings();
    if (isWithinQuietHours(settings)) return;

    this.mode = 'incoming';
    this.incomingCycleCount = 0;

    const baseVol = settings.ringtoneVolume / 100;
    const vibPattern = vibrate ? getVibrationPattern(settings.callVibration, 'call') : [];

    if (settings.callRingtoneId === 'custom' && settings.customRingtoneDataUrl) {
      const startVol = settings.ascendingRingtone ? Math.max(0.25, baseVol * 0.45) : baseVol;
      const played = this.playCustomAudio(settings.customRingtoneDataUrl, startVol, true);
      if (played) {
        if (vibPattern.length > 0) this.vibratePattern(vibPattern);
        this.loopTimer = setInterval(() => {
          if (this.mode !== 'incoming') return;
          this.incomingCycleCount += 1;
          if (this.customAudioEl && settings.ascendingRingtone) {
            const ramp = Math.min(1, 0.45 + this.incomingCycleCount * 0.22);
            this.customAudioEl.volume = Math.max(0, Math.min(1, baseVol * ramp));
          }
          if (vibPattern.length > 0) this.vibratePattern(vibPattern);
        }, 2600);
        return;
      }
    }

    const ringtoneKey: Exclude<CallRingtoneId, 'custom'> =
      settings.callRingtoneId === 'custom' ? 'aurora_chimes' : settings.callRingtoneId;
    const { notes, cadenceMs } = this.getCallRingtoneNotes(ringtoneKey);

    const playCadence = () => {
      if (this.mode !== 'incoming') return;
      const ramp = settings.ascendingRingtone
        ? Math.min(1, 0.42 + this.incomingCycleCount * 0.24)
        : 1;
      this.incomingCycleCount += 1;
      this.playSequence(notes, baseVol * ramp);
      if (vibPattern.length > 0) {
        this.vibratePattern(vibPattern);
      }
    };

    playCadence();
    this.loopTimer = setInterval(playCadence, cadenceMs);
  }

  /**
   * Auditions a call ringtone inside the Ringtone Studio (plays 1–2 cycles and auto-stops).
   */
  previewCallRingtone(ringtoneId: CallRingtoneId, customDataUrl?: string): void {
    this.unlockAudio();
    this.stopPreview();
    if (this.mode === 'incoming' || this.mode === 'outgoing') return;

    const settings = loadCommSettings();
    const vol = Math.max(0.25, settings.ringtoneVolume / 100);
    this.mode = 'preview';
    this.emitPreviewState({ active: true, kind: 'ringtone', id: ringtoneId });

    if (ringtoneId === 'custom') {
      const url = customDataUrl || settings.customRingtoneDataUrl;
      if (url && this.playCustomAudio(url, vol, false)) {
        this.previewStopTimer = setTimeout(() => this.stopPreview(), 5200);
        return;
      }
    }

    const safeId: Exclude<CallRingtoneId, 'custom'> =
      ringtoneId === 'custom' ? 'aurora_chimes' : ringtoneId;
    const { notes, cadenceMs } = this.getCallRingtoneNotes(safeId);
    this.playSequence(notes, vol);
    this.loopTimer = setInterval(() => {
      if (this.mode !== 'preview') return;
      this.playSequence(notes, vol);
    }, cadenceMs);

    this.previewStopTimer = setTimeout(() => this.stopPreview(), cadenceMs * 2 - 100);
  }

  previewMessageTone(toneId: MessageToneId): void {
    this.unlockAudio();
    this.stopPreview();
    if (this.mode === 'incoming' || this.mode === 'outgoing') return;

    if (toneId === 'silent') {
      this.emitPreviewState({ active: false, kind: 'none', id: null });
      return;
    }

    const settings = loadCommSettings();
    const vol = Math.max(0.25, settings.messageVolume / 100);
    this.mode = 'preview';
    this.emitPreviewState({ active: true, kind: 'message', id: toneId });
    this.playSequence(this.getMessageToneNotes(toneId), vol);

    this.previewStopTimer = setTimeout(() => this.stopPreview(), 950);
  }

  previewSystemCue(cue: 'connected' | 'ended' | 'friend' | 'game' | 'send'): void {
    this.unlockAudio();
    this.stopPreview();
    if (this.mode === 'incoming' || this.mode === 'outgoing') return;

    const settings = loadCommSettings();
    const vol = Math.max(0.3, settings.systemSoundVolume / 100);
    this.mode = 'preview';
    this.emitPreviewState({ active: true, kind: 'system', id: cue });

    if (cue === 'connected') {
      this.playSequence(
        [
          { freqs: [523.25], delay: 0, duration: 0.14, gain: 0.1, wave: 'sine' },
          { freqs: [783.99, 1046.5], delay: 0.1, duration: 0.24, gain: 0.11, wave: 'sine' },
        ],
        vol,
      );
    } else if (cue === 'ended') {
      this.playSequence(
        [
          { freqs: [440], delay: 0, duration: 0.14, gain: 0.095, wave: 'sine' },
          { freqs: [329.63], delay: 0.12, duration: 0.24, gain: 0.09, wave: 'sine' },
        ],
        vol,
      );
    } else if (cue === 'send') {
      this.playSequence(
        [
          { freqs: [660], delay: 0, duration: 0.06, gain: 0.1, wave: 'sine' },
          { freqs: [990], delay: 0.04, duration: 0.09, gain: 0.085, wave: 'sine' },
        ],
        vol,
      );
    } else if (cue === 'friend') {
      this.playNotificationSound('friend_request', 'zapp_classic', { bypassThrottle: true });
    } else {
      this.playNotificationSound('game_invite', 'zapp_classic', { bypassThrottle: true });
    }

    this.previewStopTimer = setTimeout(() => this.stopPreview(), 900);
  }

  stopPreview(): void {
    if (this.previewStopTimer) {
      clearTimeout(this.previewStopTimer);
      this.previewStopTimer = null;
    }
    if (this.mode === 'preview') {
      this.mode = 'none';
      if (this.loopTimer) {
        clearInterval(this.loopTimer);
        this.loopTimer = null;
      }
      this.stopCustomAudio();
    }
    if (this.previewState.active) {
      this.emitPreviewState({ active: false, kind: 'none', id: null });
    }
  }

  startOutgoingRingback(): void {
    const settings = loadCommSettings();
    if (!settings.outgoingRingbackEnabled) return;
    if (this.mode === 'outgoing') return;
    this.stopAll();
    this.mode = 'outgoing';
    const vol = Math.max(0.15, settings.systemSoundVolume / 100);

    const playRingback = () => {
      if (this.mode !== 'outgoing') return;
      this.playSequence(
        [{ freqs: [440, 480], delay: 0, duration: 0.95, gain: 0.065, wave: 'sine', filterHz: 1800 }],
        vol,
      );
    };

    playRingback();
    this.loopTimer = setInterval(playRingback, 3200);
  }

  stopOutgoingRingback(): void {
    if (this.mode !== 'outgoing') return;
    this.stopAll();
  }

  playConnectedChime(): void {
    this.stopAll();
    const settings = loadCommSettings();
    if (!settings.callStatusChimes) return;
    const vol = settings.systemSoundVolume / 100;
    this.playSequence(
      [
        { freqs: [523.25], delay: 0, duration: 0.14, gain: 0.09, wave: 'sine' },
        { freqs: [783.99, 1046.5], delay: 0.1, duration: 0.22, gain: 0.1, wave: 'sine' },
      ],
      vol,
    );
  }

  playEndedChime(): void {
    this.stopAll();
    const settings = loadCommSettings();
    if (!settings.callStatusChimes) return;
    const vol = settings.systemSoundVolume / 100;
    this.playSequence(
      [
        { freqs: [440], delay: 0, duration: 0.14, gain: 0.085, wave: 'sine' },
        { freqs: [329.63], delay: 0.12, duration: 0.22, gain: 0.08, wave: 'sine' },
      ],
      vol,
    );
  }

  playBusyTone(): void {
    this.stopAll();
    const settings = loadCommSettings();
    if (!settings.callStatusChimes) return;
    const vol = settings.systemSoundVolume / 100;
    this.playSequence(
      [
        { freqs: [480, 620], delay: 0, duration: 0.22, gain: 0.075, wave: 'sine' },
        { freqs: [480, 620], delay: 0.32, duration: 0.22, gain: 0.075, wave: 'sine' },
        { freqs: [480, 620], delay: 0.64, duration: 0.22, gain: 0.075, wave: 'sine' },
      ],
      vol,
    );
  }

  stopAll(): void {
    this.mode = 'none';
    if (this.loopTimer) {
      clearInterval(this.loopTimer);
      this.loopTimer = null;
    }
    if (this.previewStopTimer) {
      clearTimeout(this.previewStopTimer);
      this.previewStopTimer = null;
    }
    this.stopCustomAudio();
    this.vibratePattern(0);
    if (this.previewState.active) {
      this.emitPreviewState({ active: false, kind: 'none', id: null });
    }
  }
}

export const ringtoneService = new RingtoneService();
