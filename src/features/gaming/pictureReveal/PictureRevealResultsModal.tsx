import React from 'react';
import { Award, Crown, RotateCcw, SlidersHorizontal, Trophy, Users, X } from 'lucide-react';
import { UserAvatar } from '../../../components/UserAvatar';
import { PictureRevealMultiplayerMode } from '../../../models/types';

export interface PictureRevealResultEntry {
  uid: string;
  displayName: string;
  photoUrl?: string;
  score: number;
  correctCount: number;
  tilesRevealed: number;
  isCurrentUser?: boolean;
}

export const PictureRevealResultsModal: React.FC<{
  mode: PictureRevealMultiplayerMode | 'solo';
  difficultyLabel: string;
  roundCount: number;
  teamScore: number;
  entries: PictureRevealResultEntry[];
  isNewPersonalBest?: boolean;
  canRestart?: boolean;
  restartBusy?: boolean;
  onPlayAgain?: () => void;
  onChangeSettings?: () => void;
  onClose: () => void;
}> = ({
  mode,
  difficultyLabel,
  roundCount,
  teamScore,
  entries,
  isNewPersonalBest = false,
  canRestart = true,
  restartBusy = false,
  onPlayAgain,
  onChangeSettings,
  onClose,
}) => {
  const topEntry = entries[0];
  const isCoop = mode === 'coop';
  const isSolo = mode === 'solo';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="picture-reveal-results-title"
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="zapp-card w-full max-w-lg rounded-2xl border p-6 shadow-2xl space-y-5 relative zapp-enter">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close results"
          className="absolute top-4 right-4 p-2 rounded-xl hover:bg-black/10 dark:hover:bg-white/10 text-[var(--zapp-muted)]"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Celebration Header */}
        <div className="text-center space-y-2 pt-1">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 text-white flex items-center justify-center shadow-lg">
            {isCoop ? <Users className="w-7 h-7" /> : <Trophy className="w-7 h-7" />}
          </div>
          <h2
            id="picture-reveal-results-title"
            className="text-xl sm:text-2xl font-extrabold font-display tracking-tight"
          >
            {isCoop
              ? 'Co-op Challenge Complete!'
              : isSolo
                ? 'Challenge Complete!'
                : topEntry
                  ? `${topEntry.displayName} Wins!`
                  : 'Match Complete!'}
          </h2>
          <p className="text-xs text-[var(--zapp-muted)] tabular-nums">
            {difficultyLabel} Difficulty · {roundCount} {roundCount === 1 ? 'Round' : 'Rounds'}
            {isNewPersonalBest ? ' · New Personal Best!' : ''}
          </p>
        </div>

        {/* Highlight Metric for Co-op / Solo */}
        {(isCoop || isSolo) && (
          <div className="rounded-2xl border border-[var(--zapp-border)] bg-black/5 dark:bg-white/5 p-4 text-center">
            <p className="text-xs font-medium text-[var(--zapp-muted)]">
              {isCoop ? 'Verified Team Score' : 'Final Score'}
            </p>
            <p className="text-3xl font-extrabold font-display tabular-nums text-[var(--zapp-accent)] mt-1">
              {(isCoop ? teamScore : topEntry?.score || 0).toLocaleString()} pts
            </p>
          </div>
        )}

        {/* Verified Standings / Contribution Breakdown */}
        <div className="space-y-2">
          <p className="text-xs font-semibold text-[var(--zapp-muted)]">
            {isCoop ? 'Team Contributions' : isSolo ? 'Run Summary' : 'Final Standings'}
          </p>
          <div className="rounded-2xl border border-[var(--zapp-border)] divide-y divide-[var(--zapp-border)] overflow-hidden">
            {entries.map((entry, idx) => {
              const isWinner = !isCoop && !isSolo && idx === 0;
              return (
                <div
                  key={entry.uid}
                  className={`px-4 py-3 flex items-center justify-between gap-3 ${
                    isWinner ? 'bg-amber-500/10' : ''
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-5 text-center text-xs font-extrabold tabular-nums text-[var(--zapp-muted)]">
                      {isWinner ? (
                        <Crown className="w-4 h-4 text-amber-400 inline" />
                      ) : (
                        `#${idx + 1}`
                      )}
                    </span>
                    <UserAvatar photoUrl={entry.photoUrl} name={entry.displayName} size="sm" />
                    <div className="min-w-0">
                      <p className="text-sm font-bold truncate">
                        {entry.displayName}
                        {entry.isCurrentUser ? ' (You)' : ''}
                      </p>
                      <p className="text-[11px] text-[var(--zapp-muted)] tabular-nums">
                        {entry.correctCount} solved · {entry.tilesRevealed} tiles uncovered
                      </p>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="text-sm font-extrabold tabular-nums inline-flex items-center gap-1">
                      {isWinner && <Award className="w-3.5 h-3.5 text-amber-400" />}
                      {entry.score.toLocaleString()} pts
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Actions */}
        <div className="flex flex-wrap items-center justify-end gap-2.5 pt-1">
          {onChangeSettings && canRestart && (
            <button
              type="button"
              onClick={onChangeSettings}
              className="zapp-btn-secondary h-10 px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Change Settings</span>
            </button>
          )}
          {onPlayAgain && canRestart && (
            <button
              type="button"
              disabled={restartBusy}
              onClick={onPlayAgain}
              className="zapp-btn-primary h-10 px-5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{restartBusy ? 'Starting...' : 'Play Again'}</span>
            </button>
          )}
          {!canRestart && (
            <button
              type="button"
              onClick={onClose}
              className="zapp-btn-primary h-10 px-5 rounded-xl text-xs font-bold"
            >
              Done
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
