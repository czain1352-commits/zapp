import React from 'react';
import {
  CheckSquare,
  Compass,
  Play,
  Sparkles,
  Swords,
  Type,
  Users,
} from 'lucide-react';
import {
  PictureRevealDifficultyId,
  PictureRevealMultiplayerMode,
} from '../../../models/types';
import { PICTURE_REVEAL_CATEGORIES } from './pictureRevealCatalog';
import { PICTURE_REVEAL_DIFFICULTIES } from './pictureRevealEngine';

export interface PictureRevealSetupSelection {
  mode: PictureRevealMultiplayerMode;
  difficulty: PictureRevealDifficultyId;
  categoryFilter: string;
  multipleChoice: boolean;
}

export const PictureRevealLobbySetup: React.FC<{
  value: PictureRevealSetupSelection;
  onChange: (next: PictureRevealSetupSelection) => void;
  onStart: () => void;
  showMultiplayerMode?: boolean;
  startLabel?: string;
  busy?: boolean;
  memberCount?: number;
}> = ({
  value,
  onChange,
  onStart,
  showMultiplayerMode = true,
  startLabel = 'Start Picture Reveal',
  busy = false,
  memberCount = 1,
}) => {
  return (
    <div className="space-y-6">
      {/* Multiplayer Mode Selector (Friend Battle vs Cooperative Mode) */}
      {showMultiplayerMode && (
        <section className="space-y-2.5">
          <div className="flex items-baseline justify-between gap-2">
            <h3 className="text-sm font-bold tracking-tight">Match Mode</h3>
            <span className="text-xs text-[var(--zapp-muted)] tabular-nums">
              {memberCount} {memberCount === 1 ? 'player' : 'players'} in room
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => onChange({ ...value, mode: 'battle' })}
              className={`rounded-2xl border p-4 text-left transition-all ${
                value.mode === 'battle'
                  ? 'border-[var(--zapp-primary)] bg-[var(--zapp-primary)]/10 shadow-sm'
                  : 'border-[var(--zapp-border)] hover:border-[var(--zapp-accent)]/50'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <Swords className="w-4 h-4 text-amber-400 shrink-0" />
                <span className="text-sm font-bold">Competitive Battle</span>
              </div>
              <p className="text-xs text-[var(--zapp-muted)] mt-1.5 leading-relaxed">
                Take strict turns uncovering tiles and guessing. Guess early for maximum points — highest verified score wins.
              </p>
            </button>

            <button
              type="button"
              onClick={() => onChange({ ...value, mode: 'coop' })}
              className={`rounded-2xl border p-4 text-left transition-all ${
                value.mode === 'coop'
                  ? 'border-[var(--zapp-primary)] bg-[var(--zapp-primary)]/10 shadow-sm'
                  : 'border-[var(--zapp-border)] hover:border-[var(--zapp-accent)]/50'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <Users className="w-4 h-4 text-emerald-400 shrink-0" />
                <span className="text-sm font-bold">Cooperative Mode</span>
              </div>
              <p className="text-xs text-[var(--zapp-muted)] mt-1.5 leading-relaxed">
                Work together on the same hidden picture, discuss clues over live voice chat, and build a shared team score.
              </p>
            </button>
          </div>
        </section>
      )}

      {/* Difficulty Selector (4 Levels affecting real gameplay) */}
      <section className="space-y-2.5">
        <div className="flex items-baseline justify-between gap-2">
          <h3 className="text-sm font-bold tracking-tight">Difficulty Level</h3>
          <span className="text-xs text-[var(--zapp-muted)]">
            Controls grid size, attempts, hints, timer &amp; multiplier
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {PICTURE_REVEAL_DIFFICULTIES.map((diff) => {
            const active = value.difficulty === diff.id;
            return (
              <button
                key={diff.id}
                type="button"
                onClick={() => onChange({ ...value, difficulty: diff.id })}
                className={`rounded-2xl border p-3.5 text-left transition-all ${
                  active
                    ? 'border-[var(--zapp-primary)] bg-[var(--zapp-primary)]/10 shadow-sm'
                    : 'border-[var(--zapp-border)] hover:border-[var(--zapp-accent)]/50'
                }`}
              >
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-sm font-extrabold font-display">{diff.label}</span>
                  <span className="text-xs font-bold text-[var(--zapp-accent)] tabular-nums">
                    {diff.scoreMultiplier.toFixed(2).replace(/\.00$/, '')}×
                  </span>
                </div>
                <p className="text-xs text-[var(--zapp-muted)] mt-1 tabular-nums">
                  {diff.gridCols}×{diff.gridRows} ({diff.totalTiles} tiles) · {diff.roundCount} rounds
                </p>
                <p className="text-[11px] text-[var(--zapp-muted)] mt-0.5 tabular-nums">
                  {diff.maxAttempts} attempts · {diff.maxHints}{' '}
                  {diff.maxHints === 1 ? 'hint' : 'hints'} · {diff.turnSeconds}s
                </p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Answer Input Mode */}
      <section className="space-y-2.5">
        <h3 className="text-sm font-bold tracking-tight">Guessing Style</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => onChange({ ...value, multipleChoice: true })}
            className={`rounded-2xl border p-3.5 text-left transition-all flex items-start gap-3 ${
              value.multipleChoice
                ? 'border-[var(--zapp-primary)] bg-[var(--zapp-primary)]/10'
                : 'border-[var(--zapp-border)] hover:border-[var(--zapp-accent)]/50'
            }`}
          >
            <CheckSquare className="w-4 h-4 zapp-icon-accent shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-bold">Multiple-Choice + Typing</p>
              <p className="text-xs text-[var(--zapp-muted)] mt-0.5">
                Pick from 4 synchronized choices or type freely. Unlocks the 50/50 hint.
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onChange({ ...value, multipleChoice: false })}
            className={`rounded-2xl border p-3.5 text-left transition-all flex items-start gap-3 ${
              !value.multipleChoice
                ? 'border-[var(--zapp-primary)] bg-[var(--zapp-primary)]/10'
                : 'border-[var(--zapp-border)] hover:border-[var(--zapp-accent)]/50'
            }`}
          >
            <Type className="w-4 h-4 zapp-icon-accent shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-bold">Pure Typing Challenge</p>
              <p className="text-xs text-[var(--zapp-muted)] mt-0.5">
                No choice list shown — identify the hidden picture purely from memory and clues.
              </p>
            </div>
          </button>
        </div>
      </section>

      {/* Image Category Selector (All + 11 Categories) */}
      <section className="space-y-2.5">
        <div className="flex items-baseline justify-between gap-2">
          <h3 className="text-sm font-bold tracking-tight inline-flex items-center gap-1.5">
            <Compass className="w-4 h-4 zapp-icon-accent" />
            <span>Picture Category</span>
          </h3>
          <span className="text-xs text-[var(--zapp-muted)]">
            {PICTURE_REVEAL_CATEGORIES.length} curated categories
          </span>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => onChange({ ...value, categoryFilter: 'all' })}
            className={`px-3.5 py-2 rounded-xl border text-xs font-semibold transition-all inline-flex items-center gap-1.5 ${
              value.categoryFilter === 'all'
                ? 'border-[var(--zapp-primary)] bg-[var(--zapp-primary)] text-white shadow-sm'
                : 'border-[var(--zapp-border)] text-[var(--zapp-text)] hover:border-[var(--zapp-accent)]/50'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>All Categories (Mixed)</span>
          </button>

          {PICTURE_REVEAL_CATEGORIES.map((cat) => {
            const active = value.categoryFilter === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => onChange({ ...value, categoryFilter: cat.id })}
                className={`px-3 py-2 rounded-xl border text-xs font-semibold transition-all inline-flex items-center gap-2 ${
                  active
                    ? 'border-[var(--zapp-primary)] bg-[var(--zapp-primary)]/15 text-[var(--zapp-text)] shadow-sm'
                    : 'border-[var(--zapp-border)] text-[var(--zapp-muted)] hover:text-[var(--zapp-text)] hover:border-[var(--zapp-accent)]/50'
                }`}
              >
                <span
                  aria-hidden="true"
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: cat.accent }}
                />
                <span>{cat.label}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Primary Launch Action */}
      <div className="pt-2 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--zapp-border)]">
        <p className="text-xs text-[var(--zapp-muted)]">
          Every participant sees the exact same hidden image, tile grid, and synchronized hints.
        </p>
        <button
          type="button"
          disabled={busy}
          onClick={onStart}
          className="zapp-btn-primary h-11 px-6 rounded-xl text-sm font-bold inline-flex items-center gap-2 shadow-lg disabled:opacity-50"
        >
          <Play className="w-4 h-4" />
          <span>{busy ? 'Starting...' : startLabel}</span>
        </button>
      </div>
    </div>
  );
};
