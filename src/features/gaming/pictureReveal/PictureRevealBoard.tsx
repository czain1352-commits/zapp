import React, { useMemo } from 'react';
import { Eye, Lock } from 'lucide-react';
import { renderPictureRevealItemToDataUrl } from './pictureRevealCatalog';

export function playPictureRevealSfx(
  kind: 'tile' | 'correct' | 'wrong' | 'hint' | 'win',
  muted: boolean,
) {
  if (muted || typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    if (kind === 'correct' || kind === 'win') {
      const notes = kind === 'win' ? [523.25, 659.25, 783.99, 1046.5] : [587.33, 880];
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now + idx * 0.08);
        gain.gain.setValueAtTime(0.001, now + idx * 0.08);
        gain.gain.exponentialRampToValueAtTime(0.13, now + idx * 0.08 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.08 + 0.28);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + idx * 0.08);
        osc.stop(now + idx * 0.08 + 0.3);
      });
      setTimeout(() => void ctx.close(), 650);
      return;
    }

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    if (kind === 'wrong') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(210, now);
      osc.frequency.exponentialRampToValueAtTime(140, now + 0.16);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(0.08, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.2);
    } else {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(kind === 'hint' ? 660 : 480, now);
      osc.frequency.exponentialRampToValueAtTime(kind === 'hint' ? 880 : 620, now + 0.08);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(0.1, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.12);
    }
    setTimeout(() => void ctx.close(), 260);
  } catch {
    // Ignore autoplay blocks gracefully
  }
}

export interface PictureRevealBoardProps {
  itemId: string;
  gridCols: number;
  gridRows: number;
  revealedTiles: readonly number[];
  canReveal: boolean;
  revealBlockedLabel?: string;
  fullyRevealed?: boolean;
  busy?: boolean;
  onRevealTile: (tileIndex: number) => void;
}

/**
 * Hidden Picture Reveal Board with crisp 4:3 artwork beneath an interactive grid of
 * smoothly flipping tiles (compositor-only transform + opacity transitions).
 */
export const PictureRevealBoard: React.FC<PictureRevealBoardProps> = ({
  itemId,
  gridCols,
  gridRows,
  revealedTiles,
  canReveal,
  revealBlockedLabel,
  fullyRevealed = false,
  busy = false,
  onRevealTile,
}) => {
  const imageDataUrl = useMemo(() => renderPictureRevealItemToDataUrl(itemId), [itemId]);
  const revealedSet = useMemo(() => new Set(revealedTiles), [revealedTiles]);
  const totalTiles = gridCols * gridRows;

  return (
    <div className="space-y-2.5">
      <div className="relative w-full aspect-[4/3] rounded-2xl overflow-hidden border border-[var(--zapp-border)] bg-slate-950 shadow-xl select-none">
        {/* Hidden High-Resolution Artwork */}
        {imageDataUrl ? (
          <img
            src={imageDataUrl}
            alt={fullyRevealed ? 'Revealed challenge picture' : 'Hidden picture behind tiles'}
            draggable={false}
            className="absolute inset-0 w-full h-full object-cover pointer-events-none"
          />
        ) : (
          <div className="absolute inset-0 bg-slate-900" />
        )}

        {/* Interactive Tile Mask Grid */}
        <div
          className="absolute inset-0 grid"
          style={{
            gridTemplateColumns: `repeat(${gridCols}, minmax(0, 1fr))`,
            gridTemplateRows: `repeat(${gridRows}, minmax(0, 1fr))`,
          }}
        >
          {Array.from({ length: totalTiles }, (_, idx) => {
            const isRevealed = fullyRevealed || revealedSet.has(idx);
            const interactive = !isRevealed && canReveal && !busy;

            return (
              <button
                key={idx}
                type="button"
                disabled={!interactive}
                onClick={() => interactive && onRevealTile(idx)}
                aria-label={isRevealed ? `Tile ${idx + 1} revealed` : `Reveal tile ${idx + 1}`}
                className={`relative border border-slate-700/60 flex items-center justify-center transition-all duration-300 ease-out focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-sky-400 ${
                  isRevealed
                    ? 'opacity-0 scale-75 pointer-events-none'
                    : interactive
                      ? 'opacity-100 scale-100 bg-slate-900/95 hover:bg-indigo-950/95 hover:scale-[0.97] active:scale-95 cursor-pointer group'
                      : 'opacity-100 scale-100 bg-slate-900/95 cursor-not-allowed'
                }`}
              >
                {!isRevealed && (
                  <span
                    className={`font-mono tabular-nums font-bold transition-colors ${
                      gridCols >= 6
                        ? 'text-xs'
                        : gridCols === 5
                          ? 'text-sm'
                          : 'text-base sm:text-lg'
                    } ${
                      interactive
                        ? 'text-slate-300 group-hover:text-sky-300'
                        : 'text-slate-600'
                    }`}
                  >
                    {idx + 1}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Non-intrusive bottom bar when waiting on another player's turn */}
        {!fullyRevealed && !canReveal && revealBlockedLabel && (
          <div className="pointer-events-none absolute bottom-3 inset-x-3 flex justify-center">
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-950/85 backdrop-blur-sm border border-white/10 text-xs font-semibold text-slate-200 shadow-lg">
              <Lock className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span>{revealBlockedLabel}</span>
            </span>
          </div>
        )}
      </div>

      {/* Unboxed quiet board telemetry */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--zapp-muted)] px-0.5">
        <span className="inline-flex items-center gap-1.5 tabular-nums">
          <Eye className="w-3.5 h-3.5 zapp-icon-accent" />
          {revealedTiles.length} / {totalTiles} tiles revealed ({gridCols}×{gridRows})
        </span>
        <span>Fewer revealed tiles = higher verified points</span>
      </div>
    </div>
  );
};
