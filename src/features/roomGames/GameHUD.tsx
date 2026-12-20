import React, { useEffect, useState } from 'react';
import { Clock, LogOut, Pause, Play, Volume2, VolumeX, WifiOff } from 'lucide-react';
import type { AppUser } from '../../models/types';
import type {
  RoomBrainPlayerStateDoc,
  RoomBrainSessionDoc,
} from './GameSessionTypes';
import { calculateTeamScores } from './core/gameUtils';

export interface GameHUDProps {
  title: string;
  session: RoomBrainSessionDoc;
  playerStates: RoomBrainPlayerStateDoc[];
  usersMap: Record<string, AppUser>;
  myUid: string;
  soundMuted?: boolean;
  onToggleSound?: () => void;
  onPauseToggle?: () => void;
  onLeave: () => void;
}

export const GameHUD: React.FC<GameHUDProps> = ({
  title,
  session,
  playerStates,
  usersMap,
  myUid,
  soundMuted = false,
  onToggleSound,
  onPauseToggle,
  onLeave,
}) => {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const isHost = session.hostUid === myUid;
  const isTeamMode = session.config.mode === '2v2';
  const myState = playerStates.find((p) => p.playerId === myUid);

  useEffect(() => {
    if (session.status !== 'active' || session.turnEndsAtMs <= 0) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 500);
    return () => window.clearInterval(id);
  }, [session.status, session.turnEndsAtMs]);

  const secondsLeft =
    session.turnEndsAtMs > 0
      ? Math.max(0, Math.ceil((session.turnEndsAtMs - nowMs) / 1000))
      : 0;
  const isLowTime = session.status === 'active' && session.turnEndsAtMs > 0 && secondsLeft <= 5;
  const turnUser = session.currentTurnUid
    ? usersMap[session.currentTurnUid]?.displayName || 'Player'
    : '';
  const hasDisconnectedPlayer = playerStates.some((p) => !p.connected);
  const teamScores = isTeamMode ? calculateTeamScores(playerStates) : [];

  return (
    <div className="zapp-card rounded-2xl px-3.5 py-2.5 sm:px-4 sm:py-3 border border-[var(--zapp-border)] space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h4 className="text-sm font-bold truncate">{title}</h4>
            <span className="font-mono text-[11px] font-semibold text-[var(--zapp-muted)] shrink-0">
              R{Math.max(1, session.roundIndex)}/{session.config.roundCount}
            </span>
          </div>
          {turnUser && session.turnOrder.length > 0 && (
            <p className="text-[11px] text-[var(--zapp-muted)] truncate">
              Turn:{' '}
              <strong className="text-[var(--zapp-text)]">
                {session.currentTurnUid === myUid ? 'You' : turnUser}
              </strong>
            </p>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {session.turnEndsAtMs > 0 && (
            <div
              className={`min-h-[40px] px-3 rounded-xl font-mono text-xs font-bold tabular-nums inline-flex items-center gap-1.5 border ${
                isLowTime
                  ? 'border-rose-400/50 bg-rose-500/12 text-rose-500 dark:text-rose-300'
                  : 'border-[var(--zapp-border)] bg-[var(--zapp-surface)] text-[var(--zapp-text)]'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              {secondsLeft}s
            </div>
          )}

          {isTeamMode ? (
            <div className="hidden sm:inline-flex items-center gap-2 px-3 min-h-[40px] rounded-xl bg-[var(--zapp-surface)] border border-[var(--zapp-border)] font-mono text-xs font-bold tabular-nums">
              <span className="text-indigo-400">
                A {teamScores[0]?.score ?? 0}
              </span>
              <span className="text-[var(--zapp-muted)]">:</span>
              <span className="text-fuchsia-400">
                B {teamScores[1]?.score ?? 0}
              </span>
            </div>
          ) : (
            <div className="px-3 min-h-[40px] rounded-xl bg-[var(--zapp-surface)] border border-[var(--zapp-border)] font-mono text-xs font-bold tabular-nums inline-flex items-center">
              {myState?.score ?? 0} pts
            </div>
          )}

          {onToggleSound && (
            <button
              type="button"
              onClick={onToggleSound}
              aria-label={soundMuted ? 'Unmute game sounds' : 'Mute game sounds'}
              className="zapp-btn-secondary min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center"
            >
              {soundMuted ? (
                <VolumeX className="w-4 h-4 text-[var(--zapp-muted)]" />
              ) : (
                <Volume2 className="w-4 h-4 zapp-icon-accent" />
              )}
            </button>
          )}

          {isHost && onPauseToggle && (
            <button
              type="button"
              onClick={onPauseToggle}
              aria-label={session.status === 'paused' ? 'Resume match' : 'Pause match'}
              className="zapp-btn-secondary min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center"
            >
              {session.status === 'paused' ? (
                <Play className="w-4 h-4" />
              ) : (
                <Pause className="w-4 h-4" />
              )}
            </button>
          )}

          <button
            type="button"
            onClick={onLeave}
            aria-label="Leave match"
            className="min-h-[44px] min-w-[44px] rounded-xl border border-rose-400/40 text-rose-500 dark:text-rose-400 hover:bg-rose-500/10 flex items-center justify-center transition-colors"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>

      {hasDisconnectedPlayer && (
        <div className="flex items-center gap-1.5 text-[11px] text-amber-600 dark:text-amber-300">
          <WifiOff className="w-3.5 h-3.5 shrink-0" />
          <span>A player is reconnecting — match state remains safely synced.</span>
        </div>
      )}
    </div>
  );
};
