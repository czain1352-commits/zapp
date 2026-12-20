import React from 'react';
import { Award, Clock, RotateCcw, ShieldAlert, ArrowLeft } from 'lucide-react';
import { UserAvatar } from '../../../../components/UserAvatar';
import type { AppUser } from '../../../../models/types';
import type { RoomBrainSessionDoc } from '../../GameSessionTypes';
import {
  calculateWoodenPuzzleSummaries,
  calculateWoodenPuzzleTeamSummaries,
} from './woodenPuzzleEngine';
import { getWoodenPuzzleItemById } from './woodenPuzzleCatalog';
import type { WoodenPuzzleBoardDoc } from './woodenPuzzleTypes';

function formatElapsed(ms: number): string {
  const safeSec = Math.max(0, Math.round(ms / 1000));
  const mins = Math.floor(safeSec / 60);
  const secs = safeSec % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export interface WoodenPuzzleResultsProps {
  session: RoomBrainSessionDoc;
  board: WoodenPuzzleBoardDoc;
  usersMap: Record<string, AppUser>;
  onPlayAgain: () => void;
  onReturnToRoom: () => void;
}

export const WoodenPuzzleResults: React.FC<WoodenPuzzleResultsProps> = ({
  session,
  board,
  usersMap,
  onPlayAgain,
  onReturnToRoom,
}) => {
  const isTeamMode = session.config.mode === '2v2';
  const summaries = calculateWoodenPuzzleSummaries({
    board,
    playerUids: session.playerUids,
    teamAssignments: session.teamAssignments,
  });
  const teams = isTeamMode ? calculateWoodenPuzzleTeamSummaries(summaries) : [];
  const item = getWoodenPuzzleItemById(board.itemId);

  const elapsedMs =
    board.completedAtMs > 0
      ? Math.max(0, board.completedAtMs - Math.max(board.startedAtMs, board.previewEndsAtMs))
      : Math.max(0, board.matchEndsAtMs - board.previewEndsAtMs);

  const winnerTitle = board.isDraw
    ? 'Friendly Draw'
    : isTeamMode && board.winnerTeam
      ? `Team ${board.winnerTeam === 'alpha' ? 'Alpha' : 'Beta'} Wins`
      : board.winnerUid
        ? `${usersMap[board.winnerUid]?.displayName || 'Player'} Wins`
        : board.status === 'expired'
          ? 'Time Expired'
          : 'Puzzle Complete';

  return (
    <div className="relative overflow-hidden zapp-card rounded-2xl p-5 sm:p-6 border border-[var(--zapp-border)] space-y-5">
      {board.status === 'solved' && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-1"
          style={{
            background: 'linear-gradient(90deg, #8b5a2b 0%, #e5b869 50%, #6ee7b7 100%)',
          }}
        />
      )}

      <div className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div
            className="w-12 h-12 rounded-2xl flex items-center justify-center text-[#fff7e1] shadow-lg shrink-0"
            style={{
              background: 'linear-gradient(135deg, #8b5a2b 0%, #c69546 100%)',
            }}
          >
            <Award className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs text-[var(--zapp-muted)]">
              Wooden Puzzle · {board.puzzleSize} pieces
              {item ? ` · ${item.title}` : ''}
            </p>
            <h3 className="text-xl font-bold tracking-tight">{winnerTitle}</h3>
          </div>
        </div>

        <div className="inline-flex items-center gap-2 text-xs font-semibold px-3.5 py-2 rounded-xl bg-[var(--zapp-surface)] border border-[var(--zapp-border)] tabular-nums shrink-0 self-start sm:self-center">
          <Clock className="w-4 h-4 zapp-icon-accent" />
          <span>{formatElapsed(elapsedMs)}</span>
          <span aria-hidden="true" className="text-[var(--zapp-muted)]">·</span>
          <span className="text-[var(--zapp-muted)]">
            {board.placedCount}/{board.puzzleSize} locked
          </span>
        </div>
      </div>

      {/* 2v2 Team Standings */}
      {isTeamMode && teams.length === 2 && (
        <div className="grid grid-cols-2 gap-3">
          {teams.map((team) => (
            <div
              key={team.team}
              className={`rounded-2xl p-4 border transition-colors ${
                team.isWinner
                  ? 'border-[#c69546] bg-[#c69546]/10'
                  : 'border-[var(--zapp-border)] bg-[var(--zapp-surface)]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-[var(--zapp-muted)]">
                  Team {team.team === 'alpha' ? 'Alpha' : 'Beta'}
                </span>
                {team.isWinner && (
                  <span className="text-[11px] font-bold text-[#c69546]">
                    Winner
                  </span>
                )}
              </div>
              <p className="font-mono text-2xl font-bold tabular-nums mt-1">
                {team.lockedPieces}{' '}
                <span className="text-xs font-normal text-[var(--zapp-muted)]">
                  pieces
                </span>
              </p>
              <p className="text-xs text-[var(--zapp-muted)] tabular-nums mt-0.5">
                {team.provisionalPoints} provisional pts
              </p>
            </div>
          ))}
        </div>
      )}

      {/* Player Breakdown */}
      <div className="zapp-surface rounded-2xl border border-[var(--zapp-border)] divide-y divide-[var(--zapp-border)] overflow-hidden">
        {summaries.map((row) => {
          const user = usersMap[row.uid];
          return (
            <div
              key={row.uid}
              className={`px-4 py-3 flex items-center justify-between gap-3 ${
                row.isWinner ? 'bg-[#c69546]/8' : ''
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <span
                  className={`font-mono text-xs font-bold w-6 shrink-0 tabular-nums ${
                    row.isWinner ? 'text-[#c69546]' : 'text-[var(--zapp-muted)]'
                  }`}
                >
                  #{row.rank}
                </span>
                <UserAvatar
                  photoUrl={user?.photoUrl}
                  name={user?.displayName || 'Player'}
                  size="sm"
                />
                <div className="min-w-0">
                  <p className="text-sm font-semibold truncate">
                    {user?.displayName || 'Player'}
                  </p>
                  <p className="text-xs text-[var(--zapp-muted)] tabular-nums">
                    {isTeamMode
                      ? `Team ${row.team === 'alpha' ? 'Alpha' : 'Beta'} · `
                      : ''}
                    {row.lockedPieces} locked · {row.progressPct}% share
                  </p>
                </div>
              </div>
              <span className="font-mono text-sm font-bold tabular-nums shrink-0">
                {row.provisionalPoints} pts
              </span>
            </div>
          );
        })}
      </div>

      {/* Honest Provisional Result Notice */}
      <div className="flex items-start gap-2.5 text-xs text-[var(--zapp-muted)] bg-[var(--zapp-surface)] px-3.5 py-2.5 rounded-xl border border-[var(--zapp-border)]">
        <ShieldAlert className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
        <span>
          <strong>Provisional results:</strong> these match scores are synced via client
          transactions for friendly play and do not grant permanent wallet points or rewards
          until server-side scoring is deployed.
        </span>
      </div>

      <div className="flex flex-wrap items-center justify-end gap-2.5 pt-1">
        <button
          type="button"
          onClick={onReturnToRoom}
          className="zapp-btn-secondary min-h-[44px] px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5"
        >
          <ArrowLeft className="w-4 h-4" />
          Return to Room
        </button>
        <button
          type="button"
          onClick={onPlayAgain}
          className="zapp-btn-primary min-h-[44px] px-5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5"
        >
          <RotateCcw className="w-4 h-4" />
          Play Again
        </button>
      </div>
    </div>
  );
};
