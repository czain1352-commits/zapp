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
    <div className="p-4 sm:p-6 max-w-4xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold">Weekly Leaderboard</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Week {currentWeekId} · Points from mini games, plus laughs and activity
          </p>
        </div>
      </div>

      {champion && (
        <div className="p-5 rounded-2xl bg-violet-600 text-white flex items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <UserAvatar
              photoUrl={usersMap[champion.uid]?.photoUrl}
              name={usersMap[champion.uid]?.displayName || 'Champion'}
              size="lg"
            />
            <div className="min-w-0">
              <p className="text-xs text-violet-100 font-medium inline-flex items-center gap-1.5">
                <Crown className="w-3.5 h-3.5" />
                Current Weekly Leader
              </p>
              <p className="text-lg font-bold truncate">
                {usersMap[champion.uid]?.displayName || 'Member'}
              </p>
            </div>
          </div>
          <div className="text-right shrink-0">
            <p className="font-mono text-2xl font-extrabold tabular-nums">{champion.points}</p>
            <p className="text-xs text-violet-100">points</p>
          </div>
        </div>
      )}

      <div className="bg-white dark:bg-[#14121D] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
        {scores.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <Trophy className="w-8 h-8 text-violet-500 mx-auto" />
            <p className="text-sm font-semibold">No points recorded this week yet</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Play a mini game or send messages in Hangout to climb the board.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {scores.map((row, idx) => {
              const u = usersMap[row.uid];
              return (
                <div key={row.uid} className="px-4 sm:px-5 py-3.5 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`font-mono text-sm font-bold w-7 tabular-nums ${
                        idx === 0 ? 'text-violet-600 dark:text-violet-400' : 'text-slate-400'
                      }`}
                    >
                      #{idx + 1}
                    </span>
                    <UserAvatar photoUrl={u?.photoUrl} name={u?.displayName || 'M'} size="sm" />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold truncate">{u?.displayName || 'Member'}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        @{u?.username || 'zapp'}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-5 shrink-0 text-xs">
                    <div className="hidden sm:flex items-center gap-1 text-slate-500 dark:text-slate-400 font-mono tabular-nums" title="Laugh reactions received">
                      <Laugh className="w-3.5 h-3.5" />
                      {row.laughReactionsReceived}
                    </div>
                    <div className="hidden sm:flex items-center gap-1 text-slate-500 dark:text-slate-400 font-mono tabular-nums" title="Messages sent">
                      <MessageSquare className="w-3.5 h-3.5" />
                      {row.messagesSent}
                    </div>
                    <div className="font-mono text-sm font-bold tabular-nums text-violet-700 dark:text-violet-300">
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
        <div className="bg-white dark:bg-[#14121D] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3">
          <h3 className="text-sm font-bold">Past Weekly Summaries</h3>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {summaries.map((sum) => (
              <div key={sum.weekId} className="py-3 text-xs flex flex-wrap items-center gap-x-4 gap-y-1">
                <span className="font-mono font-bold text-violet-600 dark:text-violet-400">{sum.weekId}</span>
                <span>Champion: <strong>{usersMap[sum.championUid]?.displayName || 'Member'}</strong></span>
                <span aria-hidden="true">·</span>
                <span>Funniest: <strong>{usersMap[sum.funniestUid]?.displayName || 'Member'}</strong></span>
                <span aria-hidden="true">·</span>
                <span>Most Active: <strong>{usersMap[sum.mostActiveUid]?.displayName || 'Member'}</strong></span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
