import React from 'react';
import { Award, Clock, Crown, RotateCcw, Trophy, Users, X } from 'lucide-react';
import { UserAvatar } from '../../../components/UserAvatar';
import {
  BattleRankingEntry,
  CoopContributionEntry,
  formatJigsawTime,
} from './jigsawEngine';

export interface JigsawCompletionPlayerInfo {
  displayName: string;
  photoUrl?: string;
}

export const JigsawCompletionModal: React.FC<{
  mode: 'single' | 'battle' | 'coop';
  imageTitle: string;
  completedImageUrl: string;
  totalPieces: number;
  elapsedSec: number;
  hintsUsed: number;
  soloScore?: number;
  currentUid: string;
  winnerUid?: string;
  battleRankings?: BattleRankingEntry[];
  coopContributions?: CoopContributionEntry[];
  playerInfoMap?: Record<string, JigsawCompletionPlayerInfo>;
  canPlayAgain: boolean;
  onPlayAgain?: () => void;
  onConfigureNew?: () => void;
  onClose: () => void;
}> = ({
  mode,
  imageTitle,
  completedImageUrl,
  totalPieces,
  elapsedSec,
  soloScore = 0,
  currentUid,
  winnerUid = '',
  battleRankings = [],
  coopContributions = [],
  playerInfoMap = {},
  canPlayAgain,
  onPlayAgain,
  onConfigureNew,
  onClose,
}) => {
  const isWinner = mode === 'battle' && winnerUid === currentUid;
  const winnerName =
    winnerUid && playerInfoMap[winnerUid] ? playerInfoMap[winnerUid].displayName : 'Winner';

  const displayScore =
    mode === 'single'
      ? soloScore
      : mode === 'battle'
        ? battleRankings.find((r) => r.uid === currentUid)?.score || 0
        : coopContributions.reduce((sum, c) => sum + c.score, 0);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="jigsaw-complete-title"
    >
      <div className="w-full max-w-xl rounded-3xl border border-white/15 bg-slate-950/95 text-white shadow-2xl overflow-hidden max-h-[92vh] flex flex-col zapp-enter">
        <div className="px-6 py-4 border-b border-white/10 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0">
              {mode === 'coop' ? <Users className="w-5 h-5" /> : <Trophy className="w-5 h-5" />}
            </div>
            <div className="min-w-0">
              <h2 id="jigsaw-complete-title" className="text-lg font-extrabold truncate">
                {mode === 'single'
                  ? 'Puzzle Completed'
                  : mode === 'coop'
                    ? 'Team Puzzle Completed'
                    : isWinner
                      ? 'You Won'
                      : `${winnerName} Won`}
              </h2>
              <p className="text-xs text-slate-300 truncate">
                {imageTitle} · {totalPieces} pieces
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close results"
            className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/15 flex items-center justify-center shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5 overflow-y-auto">
          {/* Completed Nature Photograph Showcase */}
          {completedImageUrl && (
            <div className="rounded-2xl overflow-hidden border border-white/15 shadow-xl bg-black">
              <img
                src={completedImageUrl}
                alt={imageTitle}
                referrerPolicy="no-referrer"
                className="w-full h-52 sm:h-60 object-cover"
              />
            </div>
          )}

          {/* Clean Summary Metrics */}
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-xl bg-white/6 border border-white/10 p-3.5 text-center">
              <Clock className="w-4 h-4 text-emerald-400 mx-auto mb-1" />
              <p className="text-lg font-black tabular-nums">{formatJigsawTime(elapsedSec)}</p>
              <p className="text-xs text-slate-400">Time</p>
            </div>
            <div className="rounded-xl bg-white/6 border border-white/10 p-3.5 text-center">
              <Award className="w-4 h-4 text-amber-400 mx-auto mb-1" />
              <p className="text-lg font-black tabular-nums">{displayScore.toLocaleString()}</p>
              <p className="text-xs text-slate-400">{mode === 'coop' ? 'Team Score' : 'Score'}</p>
            </div>
          </div>

          {/* Battle Standings */}
          {mode === 'battle' && battleRankings.length > 0 && (
            <div className="divide-y divide-white/10 rounded-xl border border-white/10 overflow-hidden">
              {battleRankings.map((entry) => {
                const info = playerInfoMap[entry.uid];
                const isMe = entry.uid === currentUid;
                return (
                  <div
                    key={entry.uid}
                    className="px-4 py-3 flex items-center justify-between gap-3 bg-white/5"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-6 text-xs font-black text-slate-400 tabular-nums">
                        #{entry.rank}
                      </span>
                      <UserAvatar
                        photoUrl={info?.photoUrl}
                        name={info?.displayName || 'Player'}
                        size="xs"
                      />
                      <span className="text-sm font-bold truncate">
                        {info?.displayName || 'Player'}
                        {isMe ? ' (You)' : ''}
                      </span>
                      {entry.rank === 1 && <Crown className="w-4 h-4 text-amber-400 shrink-0" />}
                    </div>
                    <span className="text-sm font-bold text-emerald-400 shrink-0 tabular-nums">
                      {entry.score.toLocaleString()}
                    </span>
                  </div>
                );
              })}
            </div>
          )}

          {/* Co-op Contributions */}
          {mode === 'coop' && coopContributions.length > 0 && (
            <div className="space-y-2">
              {coopContributions.map((c) => {
                const info = playerInfoMap[c.uid];
                return (
                  <div
                    key={c.uid}
                    className="p-3 rounded-xl border border-white/10 bg-white/5 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <UserAvatar
                          photoUrl={info?.photoUrl}
                          name={info?.displayName || 'Player'}
                          size="xs"
                        />
                        <span className="font-bold truncate">
                          {info?.displayName || 'Player'}
                          {c.uid === currentUid ? ' (You)' : ''}
                        </span>
                      </div>
                      <span className="text-slate-300 tabular-nums">
                        {c.placedCount} pcs ({c.percent}%)
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-emerald-400"
                        style={{ width: `${Math.max(4, c.percent)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="px-6 py-4 border-t border-white/10 flex flex-wrap items-center justify-end gap-2.5">
          {canPlayAgain && onConfigureNew && (
            <button
              type="button"
              onClick={onConfigureNew}
              className="h-11 px-5 rounded-xl bg-white/10 hover:bg-white/15 text-sm font-semibold transition-colors"
            >
              Select Picture
            </button>
          )}
          {canPlayAgain && onPlayAgain && (
            <button
              type="button"
              onClick={onPlayAgain}
              className="h-11 px-6 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-sm font-extrabold inline-flex items-center gap-2 transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Play Again</span>
            </button>
          )}
          {!canPlayAgain && (
            <button
              type="button"
              onClick={onClose}
              className="h-11 px-6 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-sm font-extrabold transition-colors"
            >
              Back to Room
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
