import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Mic, Send, Trash2 } from 'lucide-react';
import { formatMediaDuration } from '../../services/chatMediaService';
import {
  acquireAudioStreamWithFallback,
  classifyMediaError,
} from '../../services/mediaPermissions';

export interface RecordedVoicePayload {
  blob: Blob;
  mimeType: string;
  durationSec: number;
  waveform: number[];
}

interface VoiceRecorderButtonProps {
  disabled?: boolean;
  onRecordingStateChange?: (recording: boolean) => void;
  onSendVoice: (payload: RecordedVoicePayload) => Promise<void> | void;
  onError?: (msg: string) => void;
}

const TARGET_WAVEFORM_BARS = 30;

function chooseSupportedAudioMime(): string {
  if (typeof MediaRecorder === 'undefined') return 'audio/webm';
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
  ];
  for (const mime of candidates) {
    if (MediaRecorder.isTypeSupported(mime)) return mime;
  }
  return '';
}

export function downsampleWaveform(samples: number[], targetCount: number): number[] {
  if (samples.length === 0) {
    return Array.from({ length: targetCount }, (_, i) =>
      Math.round(25 + Math.sin(i * 0.7) * 18 + 12),
    );
  }
  const out: number[] = [];
  const step = samples.length / targetCount;
  for (let i = 0; i < targetCount; i += 1) {
    const start = Math.floor(i * step);
    const end = Math.max(start + 1, Math.floor((i + 1) * step));
    let sum = 0;
    for (let j = start; j < end && j < samples.length; j += 1) {
      sum += samples[j];
    }
    const avg = sum / Math.max(1, end - start);
    out.push(Math.max(12, Math.min(100, Math.round(avg))));
  }
  return out;
}

export const VoiceRecorderControl: React.FC<VoiceRecorderButtonProps> = ({
  disabled,
  onRecordingStateChange,
  onSendVoice,
  onError,
}) => {
  const [isRecording, setIsRecording] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [liveBars, setLiveBars] = useState<number[]>(() => Array(18).fill(18));
  const [slideCancelProgress, setSlideCancelProgress] = useState(0);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const samplesRef = useRef<number[]>([]);
  const startMsRef = useRef<number>(0);
  const pointerStartXRef = useRef<number>(0);
  const cancelledRef = useRef<boolean>(false);
  const pointerActiveRef = useRef<boolean>(false);
  const activePointerIdRef = useRef<number | null>(null);
  const isRecordingRef = useRef<boolean>(false);
  const awaitingPermissionRef = useRef<boolean>(false);
  const slideCancelProgressRef = useRef<number>(0);
  const detachWindowPointerRef = useRef<(() => void) | null>(null);

  const stopResources = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      detachWindowPointerRef.current?.();
      detachWindowPointerRef.current = null;
      cancelledRef.current = true;
      try {
        if (recorderRef.current && recorderRef.current.state !== 'inactive') {
          recorderRef.current.stop();
        }
      } catch {
        // Ignore
      }
      stopResources();
    };
  }, [stopResources]);

  const finishRecording = useCallback(
    (cancel: boolean) => {
      detachWindowPointerRef.current?.();
      detachWindowPointerRef.current = null;
      cancelledRef.current = cancel;
      pointerActiveRef.current = false;
      activePointerIdRef.current = null;
      isRecordingRef.current = false;
      slideCancelProgressRef.current = 0;
      setSlideCancelProgress(0);
      setIsRecording(false);
      onRecordingStateChange?.(false);

      const rec = recorderRef.current;
      if (rec && rec.state !== 'inactive') {
        try {
          rec.stop();
        } catch {
          stopResources();
        }
      } else {
        stopResources();
      }
    },
    [onRecordingStateChange, stopResources],
  );

  const startRecording = useCallback(
    async (startClientX: number) => {
      if (disabled || isRecording) return;
      if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
        onError?.('Voice recording is not supported in this browser.');
        return;
      }

      pointerActiveRef.current = true;
      pointerStartXRef.current = startClientX;
      cancelledRef.current = false;
      awaitingPermissionRef.current = true;

      try {
        const stream = await acquireAudioStreamWithFallback(true);
        awaitingPermissionRef.current = false;

        // If user intentionally cancelled while mic permission prompt was open, stop cleanly
        if (cancelledRef.current) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        // If user released before prompt resolved, stop only if this wasn't a system prompt interruption
        if (!pointerActiveRef.current) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        const audioTracks = stream.getAudioTracks();
        if (audioTracks.length === 0 || audioTracks.every((t) => t.readyState !== 'live')) {
          stream.getTracks().forEach((t) => t.stop());
          throw Object.assign(new Error('No live microphone track.'), { name: 'NotFoundError' });
        }

        streamRef.current = stream;
        chunksRef.current = [];
        samplesRef.current = [];
        startMsRef.current = Date.now();
        isRecordingRef.current = true;
        slideCancelProgressRef.current = 0;
        setElapsedSec(0);
        setSlideCancelProgress(0);
        setIsRecording(true);
        onRecordingStateChange?.(true);

        // Live audio level meter (isolated so AudioContext restrictions never abort recording)
        try {
          const AudioCtx =
            window.AudioContext ||
            (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
          if (AudioCtx) {
            const ctx = new AudioCtx();
            audioCtxRef.current = ctx;
            if (ctx.state === 'suspended') {
              void ctx.resume().catch(() => {});
            }
            const src = ctx.createMediaStreamSource(stream);
            const analyser = ctx.createAnalyser();
            analyser.fftSize = 256;
            src.connect(analyser);
            const data = new Uint8Array(analyser.frequencyBinCount);

            const sampleLoop = () => {
              analyser.getByteTimeDomainData(data);
              let sumSq = 0;
              for (let i = 0; i < data.length; i += 1) {
                const v = (data[i] - 128) / 128;
                sumSq += v * v;
              }
              const rms = Math.sqrt(sumSq / data.length);
              const level = Math.max(12, Math.min(100, Math.round(rms * 380)));
              samplesRef.current.push(level);
              setLiveBars((prev) => [...prev.slice(1), level]);
              rafRef.current = requestAnimationFrame(sampleLoop);
            };
            rafRef.current = requestAnimationFrame(sampleLoop);
          }
        } catch {
          // Proceed with recording even if live waveform visualization is unavailable
        }

        const preferredMime = chooseSupportedAudioMime();
        let recorder: MediaRecorder;
        try {
          recorder = preferredMime
            ? new MediaRecorder(stream, { mimeType: preferredMime, audioBitsPerSecond: 32000 })
            : new MediaRecorder(stream);
        } catch {
          try {
            recorder = preferredMime
              ? new MediaRecorder(stream, { mimeType: preferredMime })
              : new MediaRecorder(stream);
          } catch {
            recorder = new MediaRecorder(stream);
          }
        }
        recorderRef.current = recorder;

        recorder.ondataavailable = (evt) => {
          if (evt.data && evt.data.size > 0) {
            chunksRef.current.push(evt.data);
          }
        };

        recorder.onerror = () => {
          finishRecording(true);
          onError?.('Voice recording stopped unexpectedly. Please try again.');
        };

        recorder.onstop = () => {
          const durationSec = Math.max(
            0.5,
            Math.round(((Date.now() - startMsRef.current) / 1000) * 10) / 10,
          );
          const wasCancelled = cancelledRef.current;
          const rawMime = (recorder.mimeType || preferredMime || 'audio/webm').split(';')[0];
          const chunks = chunksRef.current;
          const waveform = downsampleWaveform(samplesRef.current, TARGET_WAVEFORM_BARS);

          recorderRef.current = null;
          stopResources();

          if (wasCancelled || chunks.length === 0) return;
          if (durationSec < 0.6) {
            onError?.('Hold the mic button a little longer to send a voice message.');
            return;
          }

          const blob = new Blob(chunks, { type: rawMime });
          if (blob.size > 0) {
            void onSendVoice({
              blob,
              mimeType: rawMime,
              durationSec: Math.round(durationSec),
              waveform,
            });
          }
        };

        recorder.start(120);
        timerRef.current = setInterval(() => {
          const secs = Math.floor((Date.now() - startMsRef.current) / 1000);
          setElapsedSec(secs);
          if (secs >= 300) {
            finishRecording(false);
          }
        }, 250);
      } catch (err) {
        awaitingPermissionRef.current = false;
        detachWindowPointerRef.current?.();
        detachWindowPointerRef.current = null;
        pointerActiveRef.current = false;
        activePointerIdRef.current = null;
        isRecordingRef.current = false;
        slideCancelProgressRef.current = 0;
        setIsRecording(false);
        onRecordingStateChange?.(false);
        stopResources();
        const classified = classifyMediaError(err, 'microphone');
        onError?.(classified.message);
      }
    },
    [disabled, isRecording, onError, onRecordingStateChange, onSendVoice, stopResources, finishRecording],
  );

  const attachWindowPointerListeners = useCallback(
    (pointerId: number) => {
      detachWindowPointerRef.current?.();

      const onWindowMove = (evt: PointerEvent) => {
        if (activePointerIdRef.current !== null && evt.pointerId !== activePointerIdRef.current) {
          return;
        }
        if (!isRecordingRef.current || !pointerActiveRef.current) return;
        const dx = pointerStartXRef.current - evt.clientX;
        const progress = Math.max(0, Math.min(1, dx / 110));
        slideCancelProgressRef.current = progress;
        setSlideCancelProgress(progress);
        if (progress >= 1) {
          finishRecording(true);
        }
      };

      const onWindowUp = (evt: PointerEvent) => {
        if (activePointerIdRef.current !== null && evt.pointerId !== activePointerIdRef.current) {
          return;
        }
        if (!pointerActiveRef.current) return;
        if (isRecordingRef.current) {
          finishRecording(slideCancelProgressRef.current >= 0.85);
        } else {
          detachWindowPointerRef.current?.();
          detachWindowPointerRef.current = null;
          pointerActiveRef.current = false;
          activePointerIdRef.current = null;
        }
      };

      const onWindowCancel = (evt: PointerEvent) => {
        if (activePointerIdRef.current !== null && evt.pointerId !== activePointerIdRef.current) {
          return;
        }
        // Android/mobile permission dialogs trigger pointercancel while prompting —
        // keep awaitingPermissionRef active so recording starts once the user taps Allow.
        if (awaitingPermissionRef.current && !isRecordingRef.current) {
          return;
        }
        if (isRecordingRef.current) {
          finishRecording(true);
        } else {
          detachWindowPointerRef.current?.();
          detachWindowPointerRef.current = null;
          pointerActiveRef.current = false;
          activePointerIdRef.current = null;
        }
      };

      activePointerIdRef.current = pointerId;
      window.addEventListener('pointermove', onWindowMove);
      window.addEventListener('pointerup', onWindowUp);
      window.addEventListener('pointercancel', onWindowCancel);

      detachWindowPointerRef.current = () => {
        window.removeEventListener('pointermove', onWindowMove);
        window.removeEventListener('pointerup', onWindowUp);
        window.removeEventListener('pointercancel', onWindowCancel);
      };
    },
    [finishRecording],
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (disabled || e.button !== 0) return;
    attachWindowPointerListeners(e.pointerId);
    void startRecording(e.clientX);
  };

  if (isRecording) {
    return (
      <div className="flex-1 flex items-center gap-2.5 bg-rose-500/10 border border-rose-500/35 rounded-2xl px-3 py-1.5 select-none touch-none">
        <button
          type="button"
          onClick={() => finishRecording(true)}
          aria-label="Cancel voice recording"
          className="w-9 h-9 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-500 flex items-center justify-center shrink-0 transition"
        >
          <Trash2 className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-2 min-w-0 flex-1">
          <span className="w-2.5 h-2.5 rounded-full bg-rose-500 animate-pulse shrink-0" />
          <span className="text-xs font-bold tabular-nums text-rose-500 shrink-0">
            {formatMediaDuration(elapsedSec)}
          </span>

          {/* Live animated waveform */}
          <div className="flex items-center gap-0.5 h-6 flex-1 min-w-0 overflow-hidden">
            {liveBars.map((val, idx) => (
              <span
                key={idx}
                className="flex-1 rounded-full bg-rose-500/80 transition-all duration-75"
                style={{ height: `${Math.max(18, val)}%` }}
              />
            ))}
          </div>

          <span className="hidden sm:inline text-[11px] text-[var(--zapp-text-muted)] shrink-0">
            {slideCancelProgress > 0.25 ? 'Release to cancel' : 'Slide left to cancel'}
          </span>
        </div>

        <button
          type="button"
          onClick={() => finishRecording(false)}
          aria-label="Send voice message"
          className="w-11 h-11 rounded-2xl zapp-accent-bg text-white flex items-center justify-center shrink-0 shadow-md scale-105 transition"
        >
          <Send className="w-4 h-4" />
        </button>
      </div>
    );
  }

  return (
    <button
      type="button"
      disabled={disabled}
      onPointerDown={handlePointerDown}
      title="Hold to record voice message"
      aria-label="Hold to record voice message"
      className="w-11 h-11 rounded-2xl zapp-accent-bg text-white flex items-center justify-center shrink-0 shadow-sm hover:opacity-95 active:scale-95 disabled:opacity-40 transition select-none touch-none"
    >
      <Mic className="w-5 h-5" />
    </button>
  );
};
