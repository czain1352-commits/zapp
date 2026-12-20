import React from 'react';
import { Award, RotateCcw, ShieldCheck, X } from 'lucide-react';
import { UserAvatar } from '../../components/UserAvatar';
import type { AppUser } from '../../models/types';
import { getBrainGameById } from './GameRegistry';
import type {
  RoomBrainPlayerStateDoc,
  RoomBrainSessionDoc,
} from './GameSessionTypes';
import { calculateMatchStandings, calculateTeamScores } from './core/gameUtils';

export interface GameResultsProps {
  session: RoomBrainSessionDoc;
  playerStates: RoomBrainPlayerStateDoc[];
  usersMap: Record<string, AppUser>;
  onRematch?: () => void;
  onClose: () => void;
}

export const GameResults: React.FC<GameResultsProps> = ({
  session,
  playerStates,
  usersMap,
  onRematch,
  onClose,
}) => {
  const game = getBrainGameById(session.gameId);
  const standings = calculateMatchStandings(playerStates);
  const isTeamMode = session.config.mode === '2v2';
  const teams = isTeamMode ? calculateTeamScores(playerStates) : [];
  const resultRef = session.finalResultRef;
  const winnerLabel = resultRef?.isDraw
    ? 'Draw Match'
    : isTeamMode && resultRef?.winnerTeam
      ? `Team ${resultRef.winnerTeam.toUpperCase()} Wins`
      : resultRef?.winnerUids[0]
        ? `${usersMap[resultRef.winnerUids[0]]?.displayName || 'Player'} Wins`
        : 'Match Complete';

  return (
    <div className="zapp-card rounded-2xl p-5 border border-[var(--zapp-border)] space-y-5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <div
            className="w-12 h-12 rounded-2xl flex items-center justify-center text-white shrink-0"
            style={{
              background:
                'linear-gradient(135deg, var(--zapp-primary), var(--zapp-secondary))',
            }}
          >
            <Award className="w-6 h-6" />
          </div>
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--zapp-muted)]">
              {game?.title || 'Brain Game'} · Results
            </p>
            <h3 className="text-lg font-bold tracking-tight">{winnerLabel}</h3>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close results"
          className="zapp-btn-secondary min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {isTeamMode && teams.length === 2 && (
        <div className="grid grid-cols-2 gap-3">
          {teams.map((t) => (
            <div
              key={t.team}
              className={`p-3.5 rounded-xl border ${
                t.isWinner
                  ? 'border-[var(--zapp-primary)] bg-[var(--zapp-surface)]'
                  : 'border-[var(--zapp-border)] bg-[var(--zapp-surface)]/50'
              }`}
            >
              <p className="text-xs font-bold uppercase tracking-wider text-[var(--zapp-muted)]">
                Team {t.team}
              </p>
              <p className="font-mono text-2xl font-extrabold tabular-nums mt-1">
                {t.score}
              </p>
            </div>
          ))}
        </div>
      )}

      <div className="zapp-surface rounded-2xl border border-[var(--zapp-border)] divide-y divide-[var(--zapp-border)] overflow-hidden">
        {standings.map((row) => {
          const user = usersMap[row.uid];
          return (
            <div
              key={row.uid}
              className="px-4 py-3 flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span
                  className={`font-mono text-xs font-bold w-6 shrink-0 ${
                    row.isWinner ? 'zapp-icon-accent' : 'text-[var(--zapp-muted)]'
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
                  <p className="text-[11px] text-[var(--zapp-muted)]">
                    {isTeamMode ? `Team ${row.team.toUpperCase()} · ` : ''}
                    {row.progressPct}% complete
                  </p>
                </div>
              </div>
              <span className="font-mono text-sm font-bold tabular-nums zapp-icon-accent shrink-0">
                {row.score} pts
              </span>
            </div>
          );
        })}
      </div>

      <div className="flex items-center gap-2 text-[11px] text-[var(--zapp-muted)] bg-[var(--zapp-surface)] px-3.5 py-2.5 rounded-xl border border-[var(--zapp-border)]">
        <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
        <span>
          Match locked at revision {session.revision}.{' '}
          {session.pointsAwarded
            ? 'Leaderboard points recorded once.'
            : 'Leaderboard awarding requires verified settlement rules before live play.'}
        </span>
      </div>

      <div className="flex flex-wrap items-center justify-end gap-2">
        <button
          type="button"
          onClick={onClose}
          className="zapp-btn-secondary min-h-[44px] px-4 rounded-xl text-xs font-semibold"
        >
          Back to Hub
        </button>
        {onRematch && (
          <button
            type="button"
            onClick={onRematch}
            className="zapp-btn-primary min-h-[44px] px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <RotateCcw className="w-4 h-4" />
            Rematch
          </button>
        )}
      </div>
    </div>
  );
};
