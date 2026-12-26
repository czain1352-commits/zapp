import React, { useEffect, useRef, useState } from 'react';
import { Loader2, Pause, Play, RotateCcw } from 'lucide-react';
import { VoiceMessageMeta } from '../../models/types';
import {
  fetchPrivateMediaObjectUrl,
  formatMediaDuration,
  MediaScopeType,
} from '../../services/chatMediaService';
import { useZappTheme } from '../../theme/ThemeProvider';

// Coordinate playback so only one voice message plays at a time
let activeAudioEl: HTMLAudioElement | null = null;

interface VoiceMessagePlayerProps {
  meta: VoiceMessageMeta;
  scopeType: MediaScopeType;
  scopeId: string;
  isMine: boolean;
}

export const VoiceMessagePlayer: React.FC<VoiceMessagePlayerProps> = ({
  meta,
  scopeType,
  scopeId,
  isMine,
}) => {
  const { isWoodenNature, isMaterialSkin } = useZappTheme();
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [isPlaying, setIsPlaying] = useState(false);
  const [hasEnded, setHasEnded] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(meta.durationSec || 1);
  const [speed, setSpeed] = useState<1 | 1.5 | 2>(1);

  const waveform =
    meta.waveform && meta.waveform.length > 0
      ? meta.waveform
      : [24, 42, 58, 35, 76, 88, 52, 30, 66, 82, 48, 36, 62, 74, 40, 28, 55, 70, 44, 32, 50, 38];

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.playbackRate = speed;
  }, [speed]);

  useEffect(() => {
    const audio = audioRef.current;
    if (audio) {
      audio.pause();
      if (activeAudioEl === audio) activeAudioEl = null;
      audio.removeAttribute('src');
      audio.load();
    }
    setObjectUrl(null);
    setError('');
    setIsPlaying(false);
    setHasEnded(false);
    setCurrentTime(0);
    setDuration(meta.durationSec || 1);
  }, [meta.mediaId, meta.durationSec]);

  useEffect(() => {
    return () => {
      if (audioRef.current && activeAudioEl === audioRef.current) {
        audioRef.current.pause();
        activeAudioEl = null;
      }
    };
  }, []);

  const ensureLoaded = async (): Promise<string | null> => {
    if (objectUrl) return objectUrl;
    setLoading(true);
    setError('');
    try {
      const { url } = await fetchPrivateMediaObjectUrl({
        mediaId: meta.mediaId,
        scopeType,
        scopeId,
        mimeType: meta.mimeType,
      });
      setObjectUrl(url);
      return url;
    } catch (err) {
      setError((err as Error)?.message || 'Audio unavailable');
      return null;
    } finally {
      setLoading(false);
    }
  };

  const handleTogglePlay = async () => {
    if (loading) return;
    const url = await ensureLoaded();
    if (!url) return;

    const audio = audioRef.current;
    if (!audio) return;

    if (audio.src !== url) {
      audio.src = url;
      audio.playbackRate = speed;
    }

    if (isPlaying) {
      audio.pause();
      setIsPlaying(false);
      return;
    }

    if (activeAudioEl && activeAudioEl !== audio) {
      activeAudioEl.pause();
    }
    activeAudioEl = audio;

    if (hasEnded || (audio.duration && audio.currentTime >= audio.duration - 0.1)) {
      audio.currentTime = 0;
      setHasEnded(false);
    }

    try {
      await audio.play();
      setIsPlaying(true);
    } catch {
      setError('Tap again to play audio.');
    }
  };

  const handleSeekBar = async (barIdx: number) => {
    const url = await ensureLoaded();
    if (!url || !audioRef.current) return;
    const audio = audioRef.current;
    if (audio.src !== url) {
      audio.src = url;
      audio.playbackRate = speed;
    }
    const ratio = barIdx / Math.max(1, waveform.length);
    const total = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : duration;
    audio.currentTime = ratio * total;
    setCurrentTime(audio.currentTime);
    setHasEnded(false);
  };

  const cycleSpeed = () => {
    setSpeed((prev) => (prev === 1 ? 1.5 : prev === 1.5 ? 2 : 1));
  };

  const progress = Math.min(1, Math.max(0, duration > 0 ? currentTime / duration : 0));

  return (
    <div className="w-[238px] sm:w-[265px] py-0.5 select-none">
      <audio
        ref={audioRef}
        preload="none"
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d) && d > 0) setDuration(d);
        }}
        onTimeUpdate={(e) => {
          setCurrentTime(e.currentTarget.currentTime);
        }}
        onPause={() => setIsPlaying(false)}
        onPlay={() => {
          setIsPlaying(true);
          setHasEnded(false);
        }}
        onEnded={() => {
          setIsPlaying(false);
          setHasEnded(true);
          setCurrentTime(0);
        }}
      />

      <div className="flex items-center gap-2.5">
        <button
          type="button"
          onClick={() => void handleTogglePlay()}
          aria-label={isPlaying ? 'Pause voice message' : hasEnded ? 'Replay voice message' : 'Play voice message'}
          className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 transition active:scale-95 ${
            isMine
              ? isWoodenNature || isMaterialSkin
                ? 'wn-gold-btn'
                : 'bg-white/25 hover:bg-white/35 text-white'
              : 'zapp-pill-primary'
          }`}
        >
          {loading ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : isPlaying ? (
            <Pause className="w-4 h-4 fill-current" />
          ) : hasEnded ? (
            <RotateCcw className="w-4 h-4" />
          ) : (
            <Play className="w-4 h-4 fill-current ml-0.5" />
          )}
        </button>

        <div className="flex-1 min-w-0">
          {/* Interactive luminous waveform */}
          <div className="flex items-center gap-[2.5px] h-7 cursor-pointer">
            {waveform.map((val, idx) => {
              const barRatio = (idx + 0.5) / waveform.length;
              const active = barRatio <= progress;
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => void handleSeekBar(idx)}
                  aria-label={`Seek to ${Math.round(barRatio * 100)}%`}
                  className="flex-1 h-full flex items-center justify-center p-0 border-0 bg-transparent"
                >
                  <span
                    className={`w-full rounded-full transition-colors ${
                      active
                        ? isMine
                          ? 'bg-white'
                          : 'bg-[var(--zapp-primary)]'
                        : isMine
                          ? 'bg-white/35'
                          : 'bg-[var(--zapp-muted)]/35'
                    }`}
                    style={{ height: `${Math.max(22, Math.min(100, val))}%` }}
                  />
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-between mt-1">
            <span
              className={`text-[10px] font-medium tabular-nums ${
                isMine
                  ? isWoodenNature
                    ? 'text-[#ffe8ad]'
                    : 'text-white/85'
                  : 'text-[var(--zapp-text-muted)]'
              }`}
            >
              {isPlaying || currentTime > 0
                ? `${formatMediaDuration(currentTime)} / ${formatMediaDuration(duration)}`
                : formatMediaDuration(duration)}
            </span>

            <button
              type="button"
              onClick={cycleSpeed}
              className={`px-2 py-0.5 rounded-full text-[10px] font-bold transition ${
                isMine
                  ? isWoodenNature
                    ? 'bg-[#ffca45]/25 hover:bg-[#ffca45]/35 text-[#fff4df]'
                    : 'bg-white/20 hover:bg-white/30 text-white'
                  : 'bg-[var(--zapp-accent-soft)] text-[var(--zapp-accent)]'
              }`}
            >
              {speed}x
            </button>
          </div>
        </div>
      </div>

      {error && (
        <p className={`mt-1 text-[11px] ${isMine ? 'text-amber-200' : 'text-rose-500'}`}>{error}</p>
      )}
    </div>
  );
};
