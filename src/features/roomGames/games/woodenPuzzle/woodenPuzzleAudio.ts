/**
 * Lightweight synthesized Web Audio hardwood foley for Wooden Puzzle.
 * Never loads external audio files; gracefully no-ops when muted or unavailable.
 */

let sharedCtx: AudioContext | null = null;

function getAudioCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtor) return null;
  if (!sharedCtx) {
    sharedCtx = new AudioCtor();
  }
  if (sharedCtx.state === 'suspended') {
    void sharedCtx.resume().catch(() => {});
  }
  return sharedCtx;
}

function playTone(params: {
  freqStart: number;
  freqEnd: number;
  durationSec: number;
  gainPeak: number;
  type?: OscillatorType;
  delaySec?: number;
}) {
  const ctx = getAudioCtx();
  if (!ctx) return;
  try {
    const start = ctx.currentTime + (params.delaySec ?? 0);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = params.type ?? 'triangle';
    osc.frequency.setValueAtTime(params.freqStart, start);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, params.freqEnd), start + params.durationSec);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(params.gainPeak, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + params.durationSec);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + params.durationSec + 0.02);
  } catch {
    // Ignore autoplay restriction errors silently
  }
}

export function playWoodTap(muted: boolean) {
  if (muted) return;
  playTone({ freqStart: 320, freqEnd: 150, durationSec: 0.065, gainPeak: 0.08, type: 'triangle' });
}

export function playWoodSwap(muted: boolean) {
  if (muted) return;
  playTone({ freqStart: 240, freqEnd: 110, durationSec: 0.08, gainPeak: 0.1, type: 'triangle' });
  playTone({ freqStart: 360, freqEnd: 190, durationSec: 0.06, gainPeak: 0.06, type: 'sine', delaySec: 0.045 });
}

export function playWoodLock(muted: boolean) {
  if (muted) return;
  playTone({ freqStart: 523.25, freqEnd: 523.25, durationSec: 0.16, gainPeak: 0.09, type: 'sine' });
  playTone({ freqStart: 659.25, freqEnd: 659.25, durationSec: 0.22, gainPeak: 0.08, type: 'sine', delaySec: 0.07 });
}

export function playWoodInvalid(muted: boolean) {
  if (muted) return;
  playTone({ freqStart: 150, freqEnd: 95, durationSec: 0.12, gainPeak: 0.08, type: 'sawtooth' });
}

export function playWoodVictory(muted: boolean) {
  if (muted) return;
  const notes = [392.0, 523.25, 659.25, 783.99];
  notes.forEach((n, idx) => {
    playTone({
      freqStart: n,
      freqEnd: n,
      durationSec: idx === notes.length - 1 ? 0.55 : 0.22,
      gainPeak: 0.09,
      type: 'sine',
      delaySec: idx * 0.095,
    });
  });
}
