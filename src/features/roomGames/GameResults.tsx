import React from 'react';
import { Award, RotateCcw, ShieldCheck, X } from 'lucide-react';
import { AvatarHalo, GlassSurface, NeonPillButton } from '../../components/ui';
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
    <GlassSurface radius="2xl" padding="lg" className="space-y-5 border-[var(--zapp-accent)]/35">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-full zapp-pill-primary flex items-center justify-center shrink-0">
            <Award className="w-6 h-6" />
          </div>
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--zapp-text-muted)]">
              {game?.title || 'Brain Game'} · Results
            </p>
            <h3 className="text-lg font-extrabold tracking-tight text-[var(--zapp-text)]">
              {winnerLabel}
            </h3>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close results"
          className="w-9 h-9 rounded-full zapp-icon-circle flex items-center justify-center shrink-0 transition"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {isTeamMode && teams.length === 2 && (
        <div className="grid grid-cols-2 gap-3">
          {teams.map((t) => (
            <div
              key={t.team}
              className={`p-3.5 rounded-2xl border ${
                t.isWinner
                  ? 'border-[var(--zapp-accent)]/60 bg-[var(--zapp-accent-soft)] shadow-[0_0_16px_rgba(34,211,238,0.16)]'
                  : 'border-[var(--zapp-border)] bg-[var(--zapp-surface)]/50'
              }`}
            >
              <p className="text-xs font-bold uppercase tracking-wider text-[var(--zapp-text-muted)]">
                Team {t.team}
              </p>
              <p className="font-mono text-2xl font-extrabold tabular-nums mt-1 text-[var(--zapp-text)]">
                {t.score}
              </p>
            </div>
          ))}
        </div>
      )}

      <div className="zapp-glass rounded-2xl border border-[var(--zapp-border)] divide-y divide-[var(--zapp-border)]/70 overflow-hidden">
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
                    row.isWinner ? 'zapp-icon-accent' : 'text-[var(--zapp-text-muted)]'
                  }`}
                >
                  #{row.rank}
                </span>
                <AvatarHalo
                  photoUrl={user?.photoUrl || undefined}
                  name={user?.displayName || 'Player'}
                  size="sm"
                  ring={row.isWinner ? 'cyan' : 'muted'}
                  glow={row.isWinner}
                />
                <div className="min-w-0">
                  <p className="text-sm font-semibold truncate text-[var(--zapp-text)]">
                    {user?.displayName || 'Player'}
                  </p>
                  <p className="text-[11px] text-[var(--zapp-text-muted)]">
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

      <div className="flex items-center gap-2 text-[11px] text-[var(--zapp-text-muted)] bg-[var(--zapp-surface)]/65 px-3.5 py-2.5 rounded-2xl border border-[var(--zapp-border)]">
        <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
        <span>
          Match locked at revision {session.revision}.{' '}
          {session.pointsAwarded
            ? 'Leaderboard points recorded once.'
            : 'Leaderboard awarding requires verified settlement rules before live play.'}
        </span>
      </div>

      <div className="flex flex-wrap items-center justify-end gap-2">
        <NeonPillButton variant="secondary" size="sm" onClick={onClose}>
          Back to Hub
        </NeonPillButton>
        {onRematch && (
          <NeonPillButton
            variant="primary"
            size="sm"
            leadingIcon={<RotateCcw className="w-4 h-4" />}
            onClick={onRematch}
          >
            Rematch
          </NeonPillButton>
        )}
      </div>
    </GlassSurface>
  );
};
