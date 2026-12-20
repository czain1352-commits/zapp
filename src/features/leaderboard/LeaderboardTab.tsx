import React, { useEffect, useState } from 'react';
import { Crown, Laugh, MessageSquare, Trophy } from 'lucide-react';
import { UserAvatar } from '../../components/UserAvatar';
import { getIsoWeekId } from '../../core/utils';
import { AppUser, PlayerWeeklyScore, WeeklySummary } from '../../models/types';
import {
  subscribeWeeklyScores,
  subscribeWeeklySummaries,
} from '../../services/leaderboardService';

export const LeaderboardTab: React.FC<{
  roomId: string;
  usersMap: Record<string, AppUser>;
}> = ({ roomId, usersMap }) => {
  const currentWeekId = getIsoWeekId();
  const [scores, setScores] = useState<PlayerWeeklyScore[]>([]);
  const [summaries, setSummaries] = useState<WeeklySummary[]>([]);

  useEffect(() => {
    const unsubScores = subscribeWeeklyScores(roomId, currentWeekId, setScores);
    const unsubSummaries = subscribeWeeklySummaries(roomId, setSummaries);
    return () => {
      unsubScores();
      unsubSummaries();
    };
  }, [roomId, currentWeekId]);

  const champion = scores[0];

  return (
    <div className="p-4 sm:p-6 max-w-4xl mx-auto space-y-6 zapp-enter">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold tracking-tight">Weekly Leaderboard</h2>
          <p className="text-xs text-[var(--zapp-muted)]">
            Week {currentWeekId} · Points from mini games, plus laughs and activity
          </p>
        </div>
      </div>

      {champion && (
        <div
          style={{
            background: 'linear-gradient(135deg, var(--zapp-primary), var(--zapp-secondary))',
            color: 'var(--zapp-button-text)',
            boxShadow: '0 18px 48px -18px rgba(var(--zapp-glow-rgb), 0.72)',
          }}
          className="zapp-card-featured relative overflow-hidden p-5 rounded-3xl flex items-center justify-between gap-4"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-12 -right-10 w-44 h-44 rounded-full"
            style={{ background: 'radial-gradient(circle, rgba(255,255,255,0.18) 0%, transparent 70%)' }}
          />
          <div className="relative z-10 flex items-center gap-3.5 min-w-0">
            <div className="p-0.5 rounded-2xl bg-white/25">
              <UserAvatar
                photoUrl={usersMap[champion.uid]?.photoUrl}
                name={usersMap[champion.uid]?.displayName || 'Champion'}
                size="lg"
              />
            </div>
            <div className="min-w-0">
              <p className="text-xs opacity-90 font-semibold inline-flex items-center gap-1.5">
                <Crown className="w-3.5 h-3.5" />
                Current Weekly Leader
              </p>
              <p className="text-lg font-bold truncate">
                {usersMap[champion.uid]?.displayName || 'Member'}
              </p>
            </div>
          </div>
          <div className="relative z-10 text-right shrink-0">
            <p className="font-mono text-2xl font-extrabold tabular-nums">{champion.points}</p>
            <p className="text-xs opacity-85">points</p>
          </div>
        </div>
      )}

      <div className="zapp-card rounded-3xl overflow-hidden">
        {scores.length === 0 ? (
          <div className="p-10 text-center space-y-2.5">
            <div className="w-12 h-12 rounded-2xl bg-[var(--zapp-surface)] border border-[var(--zapp-border)] flex items-center justify-center mx-auto">
              <Trophy className="w-6 h-6 zapp-icon-accent" />
            </div>
            <p className="text-sm font-semibold">No points recorded this week yet</p>
            <p className="text-xs text-[var(--zapp-muted)]">
              Play a mini game or send messages in Hangout to climb the board.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[var(--zapp-border)]">
            {scores.map((row, idx) => {
              const u = usersMap[row.uid];
              return (
                <div
                  key={row.uid}
                  className="px-4 sm:px-5 py-3.5 flex items-center justify-between gap-4 hover:bg-[var(--zapp-surface)] transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`font-mono text-sm font-bold w-7 tabular-nums ${
                        idx === 0
                          ? 'zapp-icon-accent'
                          : idx < 3
                            ? 'text-[var(--zapp-text)]'
                            : 'text-[var(--zapp-muted)]'
                      }`}
                    >
                      #{idx + 1}
                    </span>
                    <UserAvatar photoUrl={u?.photoUrl} name={u?.displayName || 'M'} size="sm" />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold truncate">{u?.displayName || 'Member'}</p>
                      <p className="text-xs text-[var(--zapp-muted)] truncate">
                        @{u?.username || 'zapp'}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-5 shrink-0 text-xs">
                    <div className="hidden sm:flex items-center gap-1 text-[var(--zapp-muted)] font-mono tabular-nums" title="Laugh reactions received">
                      <Laugh className="w-3.5 h-3.5" />
                      {row.laughReactionsReceived}
                    </div>
                    <div className="hidden sm:flex items-center gap-1 text-[var(--zapp-muted)] font-mono tabular-nums" title="Messages sent">
                      <MessageSquare className="w-3.5 h-3.5" />
                      {row.messagesSent}
                    </div>
                    <div className="font-mono text-sm font-bold tabular-nums zapp-icon-accent">
                      {row.points} pts
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {summaries.length > 0 && (
        <div className="zapp-card rounded-3xl p-5 space-y-3">
          <h3 className="text-sm font-bold tracking-tight">Past Weekly Summaries</h3>
          <div className="divide-y divide-[var(--zapp-border)]">
            {summaries.map((sum) => (
              <div key={sum.weekId} className="py-3 text-xs flex flex-wrap items-center gap-x-4 gap-y-1">
                <span className="font-mono font-bold zapp-icon-accent">{sum.weekId}</span>
                <span>Champion: <strong>{usersMap[sum.championUid]?.displayName || 'Member'}</strong></span>
                <span aria-hidden="true" className="text-[var(--zapp-muted)]">·</span>
                <span>Funniest: <strong>{usersMap[sum.funniestUid]?.displayName || 'Member'}</strong></span>
                <span aria-hidden="true" className="text-[var(--zapp-muted)]">·</span>
                <span>Most Active: <strong>{usersMap[sum.mostActiveUid]?.displayName || 'Member'}</strong></span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
