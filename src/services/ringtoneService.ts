/**
 * Lightweight Web Audio synthesizer for incoming ringtones, outgoing ringback,
 * and call status chimes — works 100% offline with zero external audio files.
 */
class RingtoneService {
  private ctx: AudioContext | null = null;
  private loopTimer: ReturnType<typeof setInterval> | null = null;
  private mode: 'none' | 'incoming' | 'outgoing' = 'none';

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    try {
      if (!this.ctx || this.ctx.state === 'closed') {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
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

  private playToneBurst(freqs: number[], durationSec: number, gainPeak: number, delaySec = 0): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      const start = ctx.currentTime + delaySec;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(gainPeak, start + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + durationSec);
      gain.connect(ctx.destination);

      freqs.forEach((f) => {
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f, start);
        osc.connect(gain);
        osc.start(start);
        osc.stop(start + durationSec + 0.02);
      });
    } catch {
      // Ignore autoplay lock before first gesture
    }
  }

  startIncomingRingtone(): void {
    if (this.mode === 'incoming') return;
    this.stopAll();
    this.mode = 'incoming';

    const playCadence = () => {
      if (this.mode !== 'incoming') return;
      // Soft modern harmonic double chime
      this.playToneBurst([587.33, 880], 0.28, 0.09, 0);
      this.playToneBurst([783.99, 1046.5], 0.36, 0.09, 0.24);
      this.playToneBurst([880, 1174.66], 0.42, 0.08, 0.54);
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        try {
          navigator.vibrate([280, 140, 280]);
        } catch {
          // Ignore vibration restriction
        }
      }
    };

    playCadence();
    this.loopTimer = setInterval(playCadence, 2400);
  }

  startOutgoingRingback(): void {
    if (this.mode === 'outgoing') return;
    this.stopAll();
    this.mode = 'outgoing';

    const playRingback = () => {
      if (this.mode !== 'outgoing') return;
      this.playToneBurst([440, 480], 0.95, 0.045, 0);
    };

    playRingback();
    this.loopTimer = setInterval(playRingback, 3200);
  }

  playConnectedChime(): void {
    this.stopAll();
    this.playToneBurst([523.25], 0.14, 0.06, 0);
    this.playToneBurst([783.99], 0.2, 0.07, 0.1);
  }

  playEndedChime(): void {
    this.stopAll();
    this.playToneBurst([440], 0.14, 0.055, 0);
    this.playToneBurst([329.63], 0.22, 0.05, 0.12);
  }

  playBusyTone(): void {
    this.stopAll();
    this.playToneBurst([480, 620], 0.22, 0.05, 0);
    this.playToneBurst([480, 620], 0.22, 0.05, 0.32);
    this.playToneBurst([480, 620], 0.22, 0.05, 0.64);
  }

  stopAll(): void {
    this.mode = 'none';
    if (this.loopTimer) {
      clearInterval(this.loopTimer);
      this.loopTimer = null;
    }
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate(0);
      } catch {
        // Ignore
      }
    }
  }
}

export const ringtoneService = new RingtoneService();
