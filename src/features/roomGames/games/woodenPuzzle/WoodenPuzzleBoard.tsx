import React, { useEffect, useRef, useState } from 'react';
import { Check, Eye, EyeOff, Lock } from 'lucide-react';
import {
  getWoodenPictureAsset,
  WOODEN_FRAME_TEXTURE,
  WOODEN_TILE_TEXTURE,
} from './woodenPuzzleAssets';
import {
  ALPHABET_TILE_TOKENS,
  SHAPE_TILE_SPECS,
} from './woodenPuzzleCatalog';
import {
  EducationalDiagramSvg,
  WoodenTileGraphicContent,
} from './WoodenPuzzleSvgArt';
import type { WoodenPuzzleBoardDoc } from './woodenPuzzleTypes';

export interface WoodenPuzzleBoardProps {
  board: WoodenPuzzleBoardDoc;
  myUid: string;
  myTeam: string;
  playerNames: Record<string, string>;
  disabled?: boolean;
  onSwapSlots: (fromSlot: number, toSlot: number) => void;
  onSelectFeedback?: () => void;
}

export const WoodenPuzzleBoard: React.FC<WoodenPuzzleBoardProps> = ({
  board,
  myUid,
  playerNames,
  disabled = false,
  onSwapSlots,
  onSelectFeedback,
}) => {
  const [selectedSlot, setSelectedSlot] = useState<number | null>(null);
  const [dragOverSlot, setDragOverSlot] = useState<number | null>(null);
  const [showRefPreview, setShowRefPreview] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const dragSourceRef = useRef<number | null>(null);

  const pictureSrc =
    board.categoryId === 'pictures' ? getWoodenPictureAsset(board.itemId) : null;

  const isPreview = nowMs < board.previewEndsAtMs && board.status === 'preview';
  const previewSecsLeft = isPreview
    ? Math.max(1, Math.ceil((board.previewEndsAtMs - nowMs) / 1000))
    : 0;
  const isTurnBlocked =
    board.playStyle === 'turn_based' && board.activeTurnUid !== myUid;
  const interactive =
    !disabled &&
    !isPreview &&
    board.status !== 'solved' &&
    board.status !== 'expired' &&
    !isTurnBlocked;

  useEffect(() => {
    if (!isPreview) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 250);
    return () => window.clearInterval(id);
  }, [isPreview]);

  useEffect(() => {
    if (board.status === 'solved' || board.status === 'expired' || isTurnBlocked) {
      setSelectedSlot(null);
    }
  }, [board.status, isTurnBlocked]);

  const handleTileTap = (slotIdx: number) => {
    if (!interactive) return;
    if (board.lockedBySlot[String(slotIdx)]) return;

    if (selectedSlot === null) {
      setSelectedSlot(slotIdx);
      onSelectFeedback?.();
      return;
    }
    if (selectedSlot === slotIdx) {
      setSelectedSlot(null);
      return;
    }
    const from = selectedSlot;
    setSelectedSlot(null);
    onSwapSlots(from, slotIdx);
  };

  const handleDragStart = (slotIdx: number, e: React.DragEvent) => {
    if (!interactive || board.lockedBySlot[String(slotIdx)]) {
      e.preventDefault();
      return;
    }
    dragSourceRef.current = slotIdx;
    setSelectedSlot(slotIdx);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', String(slotIdx));
  };

  const handleDrop = (targetSlot: number, e: React.DragEvent) => {
    e.preventDefault();
    setDragOverSlot(null);
    const sourceRaw = dragSourceRef.current ?? Number(e.dataTransfer.getData('text/plain'));
    dragSourceRef.current = null;
    if (!interactive) return;
    if (!Number.isInteger(sourceRaw) || sourceRaw < 0 || sourceRaw >= board.puzzleSize) return;
    if (sourceRaw === targetSlot) {
      setSelectedSlot(null);
      return;
    }
    if (board.lockedBySlot[String(sourceRaw)] || board.lockedBySlot[String(targetSlot)]) return;
    setSelectedSlot(null);
    onSwapSlots(sourceRaw, targetSlot);
  };

  const displayedSlots = isPreview
    ? Array.from({ length: board.puzzleSize }, (_, i) => i)
    : board.slots;

  const canShowReferenceToggle =
    board.categoryId === 'pictures' || board.categoryId === 'diagrams';

  return (
    <div className="space-y-3">
      {/* Subtle Wooden Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--zapp-muted)]">
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-semibold text-[var(--zapp-text)] tabular-nums">
            {board.placedCount}/{board.puzzleSize} locked
          </span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">{board.movesCount} moves</span>
          {board.playStyle === 'turn_based' && (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-semibold text-[var(--zapp-text)] truncate">
                {board.activeTurnUid === myUid
                  ? 'Your turn'
                  : `${playerNames[board.activeTurnUid] || 'Opponent'}'s turn`}
              </span>
            </>
          )}
        </div>

        {canShowReferenceToggle && (
          <button
            type="button"
            onClick={() => setShowRefPreview((v) => !v)}
            className="zapp-btn-secondary min-h-[40px] px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5"
          >
            {showRefPreview ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            {showRefPreview ? 'Hide Reference' : 'Reference Preview'}
          </button>
        )}
      </div>

      {/* Optional Reference Thumbnail */}
      {showRefPreview && canShowReferenceToggle && (
        <div className="flex justify-center">
          <div
            className="rounded-xl p-1.5 shadow-lg max-w-[200px] w-full"
            style={{
              backgroundImage: `url("${WOODEN_FRAME_TEXTURE}")`,
              backgroundSize: 'cover',
            }}
          >
            <div className="rounded-lg overflow-hidden aspect-[5/4] bg-[#2a1a10]">
              {board.categoryId === 'pictures' && pictureSrc ? (
                <img
                  src={pictureSrc}
                  alt="Original reference puzzle"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                <EducationalDiagramSvg itemId={board.itemId} />
              )}
            </div>
          </div>
        </div>
      )}

      {/* Handcrafted American Walnut Board Frame */}
      <div className="relative mx-auto w-full max-w-[660px] select-none">
        <div
          className="relative rounded-[22px] p-3 sm:p-4 shadow-[0_24px_56px_-18px_rgba(20,10,4,0.72),inset_0_2px_1px_rgba(255,228,190,0.34),inset_0_-3px_6px_rgba(0,0,0,0.55)]"
          style={{
            backgroundImage: `linear-gradient(155deg, rgba(255,225,185,0.14) 0%, rgba(28,14,6,0.28) 100%), url("${WOODEN_FRAME_TEXTURE}")`,
            backgroundSize: 'cover',
            backgroundPosition: 'center',
          }}
        >
          {/* Brass Corner Pins */}
          <span
            aria-hidden="true"
            className="absolute top-2 left-2 w-2.5 h-2.5 rounded-full bg-gradient-to-br from-[#f3d997] via-[#c69546] to-[#6e4a19] shadow-[inset_0_1px_1px_rgba(255,255,255,0.7),0_1px_2px_rgba(0,0,0,0.6)]"
          />
          <span
            aria-hidden="true"
            className="absolute top-2 right-2 w-2.5 h-2.5 rounded-full bg-gradient-to-br from-[#f3d997] via-[#c69546] to-[#6e4a19] shadow-[inset_0_1px_1px_rgba(255,255,255,0.7),0_1px_2px_rgba(0,0,0,0.6)]"
          />
          <span
            aria-hidden="true"
            className="absolute bottom-2 left-2 w-2.5 h-2.5 rounded-full bg-gradient-to-br from-[#f3d997] via-[#c69546] to-[#6e4a19] shadow-[inset_0_1px_1px_rgba(255,255,255,0.7),0_1px_2px_rgba(0,0,0,0.6)]"
          />
          <span
            aria-hidden="true"
            className="absolute bottom-2 right-2 w-2.5 h-2.5 rounded-full bg-gradient-to-br from-[#f3d997] via-[#c69546] to-[#6e4a19] shadow-[inset_0_1px_1px_rgba(255,255,255,0.7),0_1px_2px_rgba(0,0,0,0.6)]"
          />

          {/* Recessed Dark Felt/Walnut Well */}
          <div
            className="relative rounded-[14px] p-1.5 sm:p-2 shadow-[inset_0_5px_14px_rgba(0,0,0,0.72),0_1px_0_rgba(255,220,175,0.2)]"
            style={{ backgroundColor: '#23140b' }}
          >
            <div
              className="grid w-full"
              style={{
                gridTemplateColumns: `repeat(${board.cols}, minmax(0, 1fr))`,
                gridTemplateRows: `repeat(${board.rows}, minmax(0, 1fr))`,
                gap: isPreview ? '2px' : '5px',
                aspectRatio:
                  board.puzzleSize === 24
                    ? '3 / 2'
                    : board.puzzleSize === 30
                      ? '6 / 5'
                      : '1 / 1',
              }}
              role="grid"
              aria-label={`Wooden Puzzle board with ${board.puzzleSize} pieces`}
            >
              {displayedSlots.map((tileId, slotIdx) => {
                const lockedOwnerUid = isPreview ? '' : board.lockedBySlot[String(slotIdx)] || '';
                const isLocked = Boolean(lockedOwnerUid);
                const isSelected = selectedSlot === slotIdx;
                const isDragOver = dragOverSlot === slotIdx;
                const isRecentlyMoved =
                  !isPreview &&
                  (board.lastMoveFromSlot === slotIdx || board.lastMoveToSlot === slotIdx);

                const tileLabel =
                  board.categoryId === 'numbers'
                    ? `Tile ${tileId + 1}`
                    : board.categoryId === 'alphabet'
                      ? `Letter ${ALPHABET_TILE_TOKENS[tileId] || tileId + 1}`
                      : board.categoryId === 'shapes'
                        ? `Shape ${SHAPE_TILE_SPECS[tileId % SHAPE_TILE_SPECS.length].label}`
                        : `Piece ${tileId + 1}`;

                return (
                  <button
                    key={slotIdx}
                    type="button"
                    role="gridcell"
                    draggable={interactive && !isLocked}
                    onClick={() => handleTileTap(slotIdx)}
                    onDragStart={(e) => handleDragStart(slotIdx, e)}
                    onDragOver={(e) => {
                      if (!interactive || isLocked) return;
                      e.preventDefault();
                      setDragOverSlot(slotIdx);
                    }}
                    onDragLeave={() => setDragOverSlot(null)}
                    onDrop={(e) => handleDrop(slotIdx, e)}
                    onDragEnd={() => {
                      dragSourceRef.current = null;
                      setDragOverSlot(null);
                    }}
                    disabled={!interactive && !isPreview}
                    aria-label={`${tileLabel}, slot ${slotIdx + 1}${isLocked ? ', locked in correct position' : ''}`}
                    className={`relative min-h-[44px] w-full h-full overflow-hidden rounded-[8px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f4c96b] motion-reduce:transition-none transition-transform duration-150 ${
                      isSelected
                        ? 'scale-[0.95] ring-[3px] ring-[#f6c453] z-20'
                        : isDragOver
                          ? 'scale-[1.03] ring-[3px] ring-[#6ee7b7] z-20'
                          : interactive && !isLocked
                            ? 'hover:scale-[1.015] active:scale-[0.96] cursor-pointer'
                            : isLocked
                              ? 'cursor-default'
                              : 'cursor-not-allowed'
                    }`}
                    style={{
                      backgroundImage:
                        board.categoryId === 'pictures' || board.categoryId === 'diagrams'
                          ? undefined
                          : `linear-gradient(155deg, rgba(255,244,220,0.42) 0%, rgba(160,112,62,0.12) 100%), url("${WOODEN_TILE_TEXTURE}")`,
                      backgroundSize: 'cover',
                      backgroundPosition: `${(tileId * 23) % 100}% ${(tileId * 37) % 100}%`,
                      boxShadow: isLocked
                        ? 'inset 0 0 0 2px rgba(232,188,88,0.88), inset 0 2px 3px rgba(255,248,210,0.45), 0 1px 2px rgba(0,0,0,0.45)'
                        : isSelected
                          ? '0 10px 18px -6px rgba(0,0,0,0.72), inset 0 1px 1px rgba(255,245,220,0.7)'
                          : '0 4px 7px -2px rgba(0,0,0,0.62), inset 0 1px 1px rgba(255,245,220,0.62), inset 0 -2px 3px rgba(60,32,12,0.34)',
                    }}
                  >
                    <WoodenTileGraphicContent
                      categoryId={board.categoryId}
                      itemId={board.itemId}
                      tileId={tileId}
                      cols={board.cols}
                      rows={board.rows}
                      puzzleSize={board.puzzleSize}
                      pictureSrc={pictureSrc}
                    />

                    {/* Subtle warm bevel highlight when locked */}
                    {isLocked && (
                      <span
                        aria-hidden="true"
                        className="absolute top-1 right-1 w-4 h-4 rounded-full bg-[#2e1c0e]/75 text-[#f4cf73] flex items-center justify-center shadow-sm"
                      >
                        <Check className="w-2.5 h-2.5 stroke-[3]" />
                      </span>
                    )}

                    {/* Brief outline on last moved tile pair */}
                    {isRecentlyMoved && !isLocked && (
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 rounded-[8px] ring-1 ring-[#f6d58b]/60"
                      />
                    )}
                  </button>
                );
              })}
            </div>

            {/* Memorize Original Image Overlay */}
            {isPreview && (
              <div className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center px-3">
                <div className="rounded-xl bg-[#1f1209]/88 border border-[#d6ab60]/50 px-4 py-2 text-center shadow-xl">
                  <p className="text-xs font-semibold text-[#f8e7c2] tabular-nums">
                    Memorize the complete board · Shuffling in {previewSecsLeft}s
                  </p>
                </div>
              </div>
            )}

            {/* Turn Wait Notice */}
            {!isPreview && isTurnBlocked && board.status === 'active' && (
              <div className="pointer-events-none absolute top-3 right-3 rounded-xl bg-[#1f1209]/85 border border-[#c69546]/40 px-2.5 py-1.5 inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#f5e3be]">
                <Lock className="w-3 h-3" />
                Waiting turn
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Clear Interaction Hint */}
      <p className="text-center text-xs text-[var(--zapp-muted)]">
        {isPreview
          ? 'Study the layout before the pieces shuffle.'
          : board.status === 'solved'
            ? 'Puzzle complete — every wooden tile is locked in place.'
            : board.status === 'expired'
              ? 'Time expired — final progress locked.'
              : isTurnBlocked
                ? `Waiting for ${playerNames[board.activeTurnUid] || 'opponent'} to place a tile.`
                : selectedSlot !== null
                  ? 'Tap another unlocked tile to swap positions.'
                  : 'Tap two tiles or drag one onto another to swap. Correct tiles lock automatically.'}
      </p>
    </div>
  );
};
