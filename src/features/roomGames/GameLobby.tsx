import React from 'react';
import {
  CheckCircle2,
  Crown,
  Lock,
  LogOut,
  Play,
  Shield,
  UserPlus,
  Users,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { UserAvatar } from '../../components/UserAvatar';
import type { AppUser } from '../../models/types';
import { getBrainGameById } from './GameRegistry';
import type {
  BrainTeamId,
  RoomBrainPlayerStateDoc,
  RoomBrainSessionDoc,
} from './GameSessionTypes';
import {
  canStartBrainSession,
  resolveBrainConnectionState,
} from './core/gameUtils';
import { BrainGameIcon } from './GameCard';

export interface GameLobbyProps {
  session: RoomBrainSessionDoc;
  playerStates: RoomBrainPlayerStateDoc[];
  usersMap: Record<string, AppUser>;
  myUid: string;
  onToggleReady: (nextReady: boolean) => void;
  onChangeTeam?: (targetUid: string, nextTeam: BrainTeamId) => void;
  onInviteFriends?: () => void;
  onStartMatch: () => void;
  onLeave: () => void;
  busy?: boolean;
  notice?: string;
}

export const GameLobby: React.FC<GameLobbyProps> = ({
  session,
  playerStates,
  usersMap,
  myUid,
  onToggleReady,
  onChangeTeam,
  onInviteFriends,
  onStartMatch,
  onLeave,
  busy = false,
  notice = '',
}) => {
  const game = getBrainGameById(session.gameId);
  const isHost = session.hostUid === myUid;
  const myState = playerStates.find((p) => p.playerId === myUid);
  const readyCount = playerStates.filter((p) => p.ready).length;
  const startCheck = canStartBrainSession({
    session,
    actorUid: myUid,
    playerStates,
  });

  const isTeamMode = session.config.mode === '2v2';

  const renderPlayerRow = (uid: string) => {
    const user = usersMap[uid];
    const pState = playerStates.find((p) => p.playerId === uid);
    const connState = pState
      ? resolveBrainConnectionState(pState)
      : 'connected';
    const isSessionHost = uid === session.hostUid;
    const team = session.teamAssignments[uid] || 'solo';

    return (
      <div
        key={uid}
        className="zapp-surface px-3.5 py-3 rounded-xl border border-[var(--zapp-border)] flex items-center justify-between gap-3"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <UserAvatar
            photoUrl={user?.photoUrl}
            name={user?.displayName || 'Player'}
            size="sm"
          />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="text-sm font-semibold truncate">
                {user?.displayName || 'Player'}
                {uid === myUid ? ' (You)' : ''}
              </span>
              {isSessionHost && (
                <Crown
                  className="w-3.5 h-3.5 text-amber-400 shrink-0"
                  aria-label="Session host"
                />
              )}
            </div>
            <div className="flex items-center gap-2 text-[11px] text-[var(--zapp-muted)]">
              <span className="inline-flex items-center gap-1">
                {connState === 'connected' ? (
                  <Wifi className="w-3 h-3 text-emerald-400" />
                ) : (
                  <WifiOff className="w-3 h-3 text-amber-400" />
                )}
                {connState === 'connected'
                  ? 'Connected'
                  : connState === 'reconnecting'
                    ? 'Reconnecting'
                    : 'Offline'}
              </span>
              {isTeamMode && (
                <span className="font-semibold uppercase text-[10px]">
                  · Team {team}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {isTeamMode && isHost && onChangeTeam && (
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                onChangeTeam(uid, team === 'alpha' ? 'beta' : 'alpha')
              }
              className="zapp-btn-secondary min-h-[44px] px-3 rounded-xl text-xs font-semibold"
            >
              Swap
            </button>
          )}
          <span
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border ${
              pState?.ready
                ? 'border-emerald-400/40 bg-emerald-500/12 text-emerald-500 dark:text-emerald-300'
                : 'border-[var(--zapp-border)] bg-[var(--zapp-card)] text-[var(--zapp-muted)]'
            }`}
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            {pState?.ready ? 'Ready' : 'Waiting'}
          </span>
        </div>
      </div>
    );
  };

  return (
    <div className="zapp-card rounded-2xl p-4 sm:p-5 space-y-5 border border-[var(--zapp-border)]">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div
            className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0 text-white"
            style={{
              background:
                'linear-gradient(135deg, var(--zapp-primary), var(--zapp-secondary))',
            }}
          >
            {game ? (
              <BrainGameIcon iconKey={game.iconKey} className="w-5 h-5" />
            ) : (
              <Users className="w-5 h-5" />
            )}
          </div>
          <div className="min-w-0">
            <h3 className="text-base font-bold truncate">
              {game?.title || 'Brain Game'} · Lobby
            </h3>
            <p className="text-xs text-[var(--zapp-muted)]">
              {session.config.mode.toUpperCase()} · {session.config.difficulty} ·{' '}
              {session.playerUids.length}/{session.config.maxPlayers} players ·{' '}
              {readyCount} ready
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 text-[11px] text-[var(--zapp-muted)]">
          {session.config.privateOnly && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[var(--zapp-surface)] border border-[var(--zapp-border)]">
              <Lock className="w-3 h-3" />
              Private
            </span>
          )}
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[var(--zapp-surface)] border border-[var(--zapp-border)] font-mono">
            <Shield className="w-3 h-3 text-[var(--zapp-accent)]" />
            Rev {session.revision}
          </span>
        </div>
      </div>

      {!game?.implemented && (
        <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-400/30 text-xs text-amber-700 dark:text-amber-300 leading-relaxed">
          Stage 0 foundation preview: gameplay logic for{' '}
          <strong>{game?.title || 'this module'}</strong> will be implemented in
          a later stage.
        </div>
      )}

      {notice && (
        <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-400/30 text-xs text-rose-600 dark:text-rose-300">
          {notice}
        </div>
      )}

      {isTeamMode ? (
        <div className="grid gap-3 sm:grid-cols-2">
          {(['alpha', 'beta'] as const).map((teamKey) => {
            const members = session.playerUids.filter(
              (uid) => (session.teamAssignments[uid] || 'solo') === teamKey,
            );
            return (
              <div
                key={teamKey}
                className="space-y-2 p-3 rounded-2xl bg-[var(--zapp-surface)]/40 border border-[var(--zapp-border)]"
              >
                <p className="text-xs font-bold uppercase tracking-wider text-[var(--zapp-muted)]">
                  Team {teamKey} ({members.length}/2)
                </p>
                {members.length === 0 ? (
                  <p className="text-xs text-[var(--zapp-muted)] py-3">
                    Waiting for players...
                  </p>
                ) : (
                  members.map(renderPlayerRow)
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="space-y-2">
          {session.playerUids.map(renderPlayerRow)}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--zapp-border)]">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={busy || !myState}
            onClick={() => onToggleReady(!myState?.ready)}
            className={`min-h-[44px] px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-all active:scale-[0.98] disabled:opacity-50 ${
              myState?.ready ? 'zapp-btn-secondary' : 'zapp-btn-primary'
            }`}
          >
            <CheckCircle2 className="w-4 h-4" />
            {myState?.ready ? 'Cancel Ready' : 'I am Ready'}
          </button>

          {isHost && onInviteFriends && (
            <button
              type="button"
              disabled={busy}
              onClick={onInviteFriends}
              className="zapp-btn-secondary min-h-[44px] px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              <UserPlus className="w-4 h-4" />
              Invite Friends
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          {isHost && (
            <button
              type="button"
              disabled={busy || !game?.implemented || !startCheck.allowed}
              title={
                !game?.implemented
                  ? 'Gameplay module not implemented yet'
                  : startCheck.reason
              }
              onClick={onStartMatch}
              className="zapp-btn-primary min-h-[44px] px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-45"
            >
              <Play className="w-4 h-4" />
              Start Match
            </button>
          )}

          <button
            type="button"
            disabled={busy}
            onClick={onLeave}
            className="min-h-[44px] px-3.5 rounded-xl border border-rose-400/40 text-rose-500 dark:text-rose-400 hover:bg-rose-500/10 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors disabled:opacity-50"
          >
            <LogOut className="w-4 h-4" />
            Leave
          </button>
        </div>
      </div>
    </div>
  );
};
