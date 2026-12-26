import React from 'react';
import { Award, Clock, Crown, RotateCcw, Trophy, Users, X } from 'lucide-react';
import { AvatarHalo, NeonPillButton } from '../../../components/ui';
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
      <div className="w-full max-w-xl rounded-3xl zapp-glass-elevated border border-cyan-300/25 text-white shadow-2xl overflow-hidden max-h-[92vh] flex flex-col zapp-enter">
        <div className="px-6 py-4 border-b border-white/10 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-cyan-400/25 to-teal-500/20 border border-cyan-300/35 text-cyan-200 flex items-center justify-center shrink-0 shadow-[0_0_18px_rgba(34,211,238,0.22)]">
              {mode === 'coop' ? <Users className="w-5 h-5" /> : <Trophy className="w-5 h-5" />}
            </div>
            <div className="min-w-0">
              <h2 id="jigsaw-complete-title" className="text-lg font-extrabold truncate zapp-title-glow">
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
            className="zapp-icon-circle w-9 h-9 flex items-center justify-center shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5 overflow-y-auto">
          {/* Completed Nature Photograph Showcase */}
          {completedImageUrl && (
            <div className="rounded-2xl overflow-hidden border border-cyan-300/25 shadow-xl bg-black">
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
            <div className="rounded-2xl bg-white/6 border border-cyan-300/18 p-3.5 text-center">
              <Clock className="w-4 h-4 text-cyan-300 mx-auto mb-1" />
              <p className="text-lg font-black tabular-nums">{formatJigsawTime(elapsedSec)}</p>
              <p className="text-xs text-slate-400">Time</p>
            </div>
            <div className="rounded-2xl bg-white/6 border border-amber-300/20 p-3.5 text-center">
              <Award className="w-4 h-4 text-amber-300 mx-auto mb-1" />
              <p className="text-lg font-black tabular-nums text-cyan-200">
                {displayScore.toLocaleString()}
              </p>
              <p className="text-xs text-slate-400">{mode === 'coop' ? 'Team Score' : 'Score'}</p>
            </div>
          </div>

          {/* Battle Standings */}
          {mode === 'battle' && battleRankings.length > 0 && (
            <div className="divide-y divide-white/10 rounded-2xl border border-white/12 overflow-hidden">
              {battleRankings.map((entry) => {
                const info = playerInfoMap[entry.uid];
                const isMe = entry.uid === currentUid;
                return (
                  <div
                    key={entry.uid}
                    className={`px-4 py-3 flex items-center justify-between gap-3 ${
                      entry.rank === 1 ? 'bg-cyan-400/10' : 'bg-white/5'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-6 text-xs font-black text-slate-400 tabular-nums">
                        #{entry.rank}
                      </span>
                      <AvatarHalo
                        photoUrl={info?.photoUrl}
                        name={info?.displayName || 'Player'}
                        size="xs"
                        ring={entry.rank === 1 ? 'cyan' : 'muted'}
                        glow={entry.rank === 1}
                      />
                      <span className="text-sm font-bold truncate">
                        {info?.displayName || 'Player'}
                        {isMe ? ' (You)' : ''}
                      </span>
                      {entry.rank === 1 && <Crown className="w-4 h-4 text-amber-400 shrink-0" />}
                    </div>
                    <span className="text-sm font-bold text-cyan-300 shrink-0 tabular-nums">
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
                    className="p-3 rounded-2xl border border-white/12 bg-white/5 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <AvatarHalo
                          photoUrl={info?.photoUrl}
                          name={info?.displayName || 'Player'}
                          size="xs"
                          ring="cyan"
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
                        className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-teal-400"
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
            <NeonPillButton type="button" variant="secondary" size="md" onClick={onConfigureNew}>
              Select Picture
            </NeonPillButton>
          )}
          {canPlayAgain && onPlayAgain && (
            <NeonPillButton
              type="button"
              variant="primary"
              size="md"
              onClick={onPlayAgain}
              leadingIcon={<RotateCcw className="w-4 h-4" />}
            >
              Play Again
            </NeonPillButton>
          )}
          {!canPlayAgain && (
            <NeonPillButton type="button" variant="primary" size="md" onClick={onClose}>
              Back to Room
            </NeonPillButton>
          )}
        </div>
      </div>
    </div>
  );
};
