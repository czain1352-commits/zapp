import { JigsawEnvironmentId } from './jigsawEnvironments';

export type JigsawSfxKind =
  | 'opening'
  | 'pickup'
  | 'move'
  | 'snap_lock'
  | 'merge'
  | 'rotate'
  | 'hint'
  | 'complete'
  | 'victory'
  | 'invite'
  | 'match_start'
  | 'ui_click';

export interface JigsawStudioPreferences {
  environmentId: JigsawEnvironmentId;
  musicEnabled: boolean;
  musicVolume: number; // 0..100
  sfxMuted: boolean;
  sfxVolume: number; // 0..100
  voiceMuted: boolean;
  voiceVolume: number; // 0..100
  showGhostGuide: boolean;
  showTimer: boolean;
  tapToRotate: boolean;
  edgeHighlight: boolean;
}

export const JIGSAW_PREFS_STORAGE_KEY = 'zapp_jigsaw_studio_prefs_v2';

/**
 * Sensible studio defaults.
 * IMPORTANT: `musicEnabled` defaults to `false` so background music never starts
 * unexpectedly against user preferences until explicitly enabled.
 */
export const DEFAULT_JIGSAW_STUDIO_PREFS: JigsawStudioPreferences = {
  environmentId: 'luxury_wood',
  musicEnabled: false,
  musicVolume: 38,
  sfxMuted: false,
  sfxVolume: 78,
  voiceMuted: false,
  voiceVolume: 90,
  showGhostGuide: true,
  showTimer: true,
  tapToRotate: true,
  edgeHighlight: false,
};

function clampPct(value: unknown, fallback: number): number {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(0, Math.min(100, Math.round(num)));
}

export function loadJigsawStudioPreferences(): JigsawStudioPreferences {
  if (typeof window === 'undefined') return { ...DEFAULT_JIGSAW_STUDIO_PREFS };
  try {
    const raw = window.localStorage.getItem(JIGSAW_PREFS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_JIGSAW_STUDIO_PREFS };
    const parsed = JSON.parse(raw) as Partial<JigsawStudioPreferences>;
    const validEnvs: JigsawEnvironmentId[] = [
      'modern_studio',
      'luxury_wood',
      'dark_studio',
      'nature_retreat',
      'minimal_studio',
    ];
    return {
      environmentId: validEnvs.includes(parsed.environmentId as JigsawEnvironmentId)
        ? (parsed.environmentId as JigsawEnvironmentId)
        : DEFAULT_JIGSAW_STUDIO_PREFS.environmentId,
      musicEnabled: Boolean(parsed.musicEnabled),
      musicVolume: clampPct(parsed.musicVolume, DEFAULT_JIGSAW_STUDIO_PREFS.musicVolume),
      sfxMuted: Boolean(parsed.sfxMuted),
      sfxVolume: clampPct(parsed.sfxVolume, DEFAULT_JIGSAW_STUDIO_PREFS.sfxVolume),
      voiceMuted: Boolean(parsed.voiceMuted),
      voiceVolume: clampPct(parsed.voiceVolume, DEFAULT_JIGSAW_STUDIO_PREFS.voiceVolume),
      showGhostGuide:
        typeof parsed.showGhostGuide === 'boolean'
          ? parsed.showGhostGuide
          : DEFAULT_JIGSAW_STUDIO_PREFS.showGhostGuide,
      showTimer:
        typeof parsed.showTimer === 'boolean'
          ? parsed.showTimer
          : DEFAULT_JIGSAW_STUDIO_PREFS.showTimer,
      tapToRotate:
        typeof parsed.tapToRotate === 'boolean'
          ? parsed.tapToRotate
          : DEFAULT_JIGSAW_STUDIO_PREFS.tapToRotate,
      edgeHighlight: Boolean(parsed.edgeHighlight),
    };
  } catch {
    return { ...DEFAULT_JIGSAW_STUDIO_PREFS };
  }
}

export function saveJigsawStudioPreferences(prefs: JigsawStudioPreferences): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(JIGSAW_PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota issues
  }
}

// ---------------------------------------------------------------------------
// Studio Web Audio Synthesizer & Ambient Background Music Engine
// ---------------------------------------------------------------------------

class JigsawStudioAudioEngine {
  private ctx: AudioContext | null = null;
  private musicMasterGain: GainNode | null = null;
  private musicTimerId: number | null = null;
  private musicStep = 0;
  private lastMoveSfxAt = 0;
  private prefs: JigsawStudioPreferences = loadJigsawStudioPreferences();
  private listeners = new Set<(prefs: JigsawStudioPreferences) => void>();

  getPreferences(): JigsawStudioPreferences {
    return { ...this.prefs };
  }

  subscribePreferences(cb: (prefs: JigsawStudioPreferences) => void): () => void {
    this.listeners.add(cb);
    cb({ ...this.prefs });
    return () => {
      this.listeners.delete(cb);
    };
  }

  updatePreferences(patch: Partial<JigsawStudioPreferences>): JigsawStudioPreferences {
    this.prefs = {
      ...this.prefs,
      ...patch,
      musicVolume:
        patch.musicVolume !== undefined
          ? clampPct(patch.musicVolume, this.prefs.musicVolume)
          : this.prefs.musicVolume,
      sfxVolume:
        patch.sfxVolume !== undefined
          ? clampPct(patch.sfxVolume, this.prefs.sfxVolume)
          : this.prefs.sfxVolume,
      voiceVolume:
        patch.voiceVolume !== undefined
          ? clampPct(patch.voiceVolume, this.prefs.voiceVolume)
          : this.prefs.voiceVolume,
    };
    saveJigsawStudioPreferences(this.prefs);
    this.syncMusicState();
    for (const cb of this.listeners) {
      cb({ ...this.prefs });
    }
    return { ...this.prefs };
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    try {
      if (!this.ctx) {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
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

  /**
   * Starts or updates gentle generative ambient puzzle studio music.
   * Respects user preferences strictly: never plays unless `musicEnabled === true`
   * and `musicVolume > 0`.
   */
  syncMusicState(): void {
    const shouldPlay = this.prefs.musicEnabled && this.prefs.musicVolume > 0;
    if (!shouldPlay) {
      this.stopMusic();
      return;
    }

    const ctx = this.ensureContext();
    if (!ctx) return;

    if (!this.musicMasterGain) {
      const gain = ctx.createGain();
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 1450;
      gain.gain.value = 0.0001;
      gain.connect(filter);
      filter.connect(ctx.destination);
      this.musicMasterGain = gain;
    }

    const targetGain = (this.prefs.musicVolume / 100) * 0.095;
    this.musicMasterGain.gain.setTargetAtTime(targetGain, ctx.currentTime, 0.25);

    if (this.musicTimerId === null && typeof window !== 'undefined') {
      this.scheduleAmbientChord();
      this.musicTimerId = window.setInterval(() => {
        if (!this.prefs.musicEnabled || this.prefs.musicVolume <= 0) {
          this.stopMusic();
          return;
        }
        this.scheduleAmbientChord();
      }, 3600);
    }
  }

  stopMusic(): void {
    if (this.musicTimerId !== null && typeof window !== 'undefined') {
      window.clearInterval(this.musicTimerId);
      this.musicTimerId = null;
    }
    if (this.musicMasterGain && this.ctx) {
      try {
        this.musicMasterGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.2);
      } catch {
        // Ignore
      }
    }
  }

  private scheduleAmbientChord(): void {
    const ctx = this.ctx;
    const bus = this.musicMasterGain;
    if (!ctx || !bus || ctx.state !== 'running') return;

    // Warm cinematic ambient progression: Cmaj9 -> Am9 -> Fmaj7 -> G6sus4
    const chords: number[][] = [
      [261.63, 329.63, 392.0, 493.88, 587.33],
      [220.0, 261.63, 329.63, 392.0, 493.88],
      [174.61, 261.63, 329.63, 392.0, 440.0],
      [196.0, 293.66, 329.63, 392.0, 523.25],
    ];
    const chord = chords[this.musicStep % chords.length];
    this.musicStep++;

    const now = ctx.currentTime;
    // Soft sustained warm pad
    chord.slice(0, 3).forEach((freq) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq * 0.5, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.18, now + 0.9);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 3.5);
      osc.connect(gain);
      gain.connect(bus);
      osc.start(now);
      osc.stop(now + 3.55);
    });

    // Gentle felt-piano arpeggio droplets
    const melodyIndices = [2, 4, 3, 1];
    melodyIndices.forEach((idx, i) => {
      const freq = chord[idx % chord.length];
      const t = now + i * 0.82 + 0.15;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.16, t + 0.035);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 1.45);
      osc.connect(gain);
      gain.connect(bus);
      osc.start(t);
      osc.stop(t + 1.5);
    });
  }

  /**
   * Plays a warm, studio-sculpted acoustic/harmonic sound effect.
   */
  play(kind: JigsawSfxKind, options?: { combo?: number }): void {
    if (this.prefs.sfxMuted || this.prefs.sfxVolume <= 0) return;

    // Rate-limit subtle piece slide audio so continuous dragging stays silky quiet
    if (kind === 'move') {
      const nowMs = performance.now();
      if (nowMs - this.lastMoveSfxAt < 140) return;
      this.lastMoveSfxAt = nowMs;
    }

    const ctx = this.ensureContext();
    if (!ctx) return;

    const vol = (this.prefs.sfxVolume / 100) * 0.28;
    const now = ctx.currentTime;

    const playTone = (
      freqStart: number,
      freqEnd: number,
      startOffset: number,
      duration: number,
      type: OscillatorType,
      amp: number,
      lpFreq = 3200,
    ) => {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(lpFreq, now + startOffset);
      osc.type = type;
      osc.frequency.setValueAtTime(freqStart, now + startOffset);
      if (freqEnd !== freqStart) {
        osc.frequency.exponentialRampToValueAtTime(
          Math.max(40, freqEnd),
          now + startOffset + duration * 0.75,
        );
      }
      gain.gain.setValueAtTime(0.0001, now + startOffset);
      gain.gain.linearRampToValueAtTime(Math.max(0.0002, amp * vol), now + startOffset + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + duration);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + startOffset);
      osc.stop(now + startOffset + duration + 0.02);
    };

    const playFilteredNoise = (startOffset: number, duration: number, freq: number, amp: number) => {
      const bufferSize = Math.max(256, Math.floor(ctx.sampleRate * duration));
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.35));
      }
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = freq;
      filter.Q.value = 1.6;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(Math.max(0.0001, amp * vol), now + startOffset);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + duration);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      src.start(now + startOffset);
    };

    switch (kind) {
      case 'pickup':
        // Tactile wooden lift tap
        playTone(210, 320, 0, 0.065, 'triangle', 0.42, 1600);
        playFilteredNoise(0, 0.035, 1100, 0.16);
        break;

      case 'move':
        // Ultra-subtle linen table brush
        playFilteredNoise(0, 0.045, 780, 0.065);
        break;

      case 'rotate':
        // Crisp precision wooden dial click
        playTone(340, 470, 0, 0.06, 'triangle', 0.35, 2200);
        playTone(680, 740, 0.012, 0.045, 'sine', 0.2, 2600);
        break;

      case 'merge':
        // Double wooden interlock click + soft marimba third
        playTone(280, 410, 0, 0.08, 'triangle', 0.5, 1800);
        playTone(523.25, 659.25, 0.04, 0.16, 'sine', 0.45, 2600);
        playFilteredNoise(0, 0.04, 1500, 0.22);
        break;

      case 'snap_lock': {
        // Satisfying tactile wood thud + ascending harmonic chime scaled by combo streak
        const streak = Math.min(8, Math.max(0, (options?.combo || 1) - 1));
        const semitoneFactor = Math.pow(2, streak / 12);
        playFilteredNoise(0, 0.045, 950, 0.28);
        playTone(170, 115, 0, 0.075, 'triangle', 0.45, 900);
        playTone(523.25 * semitoneFactor, 523.25 * semitoneFactor, 0.015, 0.22, 'sine', 0.52, 3400);
        playTone(783.99 * semitoneFactor, 783.99 * semitoneFactor, 0.055, 0.26, 'triangle', 0.38, 3600);
        break;
      }

      case 'hint':
        // Gentle crystalline shimmer
        playTone(659.25, 659.25, 0, 0.22, 'sine', 0.36, 3800);
        playTone(987.77, 987.77, 0.06, 0.28, 'sine', 0.34, 4200);
        playTone(1318.5, 1318.5, 0.12, 0.32, 'sine', 0.24, 4600);
        break;

      case 'ui_click':
        playTone(460, 540, 0, 0.04, 'sine', 0.22, 1800);
        break;

      case 'opening': {
        // Warm cinematic studio entrance chord swell
        const notes = [261.63, 329.63, 392.0, 523.25, 659.25];
        notes.forEach((f, idx) => {
          playTone(f, f, idx * 0.065, 0.65, 'triangle', 0.3, 2400);
        });
        break;
      }

      case 'invite':
        // Pleasant melodic two-note room chime
        playTone(587.33, 587.33, 0, 0.18, 'sine', 0.42, 3200);
        playTone(880.0, 880.0, 0.11, 0.34, 'triangle', 0.45, 3600);
        break;

      case 'match_start':
        // Rhythmic 3-pulse launch chord
        playTone(440, 440, 0, 0.14, 'triangle', 0.4, 2400);
        playTone(554.37, 554.37, 0.14, 0.14, 'triangle', 0.42, 2600);
        playTone(659.25, 659.25, 0.28, 0.24, 'triangle', 0.48, 3000);
        playTone(880, 880, 0.32, 0.48, 'sine', 0.45, 3600);
        break;

      case 'complete': {
        // Lush ascending arpeggio
        const arp = [523.25, 659.25, 783.99, 1046.5, 1318.5];
        arp.forEach((f, idx) => {
          playTone(f, f, idx * 0.085, 0.42, 'triangle', 0.48, 3800);
        });
        break;
      }

      case 'victory': {
        // Grand celebratory fanfare
        const fanfare: Array<[number, number, number]> = [
          [523.25, 0.0, 0.22],
          [659.25, 0.11, 0.22],
          [783.99, 0.22, 0.25],
          [1046.5, 0.34, 0.65],
          [783.99, 0.34, 0.58],
          [659.25, 0.34, 0.52],
          [1318.5, 0.48, 0.72],
        ];
        for (const [f, t, d] of fanfare) {
          playTone(f, f, t, d, 'triangle', 0.45, 4200);
        }
        break;
      }
    }
  }
}

export const jigsawAudio = new JigsawStudioAudioEngine();
