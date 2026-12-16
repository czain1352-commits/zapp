import React, { useEffect, useState } from 'react';
import {
  Award,
  CheckCircle2,
  Clock,
  Flame,
  Gamepad2,
  HelpCircle,
  Play,
  Plus,
  SkipForward,
  Trash2,
  Type,
  Users,
} from 'lucide-react';
import { UserAvatar } from '../../components/UserAvatar';
import { AppUser, CustomLoserTask, GameSession, GameType } from '../../models/types';
import {
  addCustomLoserTask,
  advanceQuizRound,
  completeTruthDareTurn,
  createGameLobby,
  deleteCustomLoserTask,
  eliminateAntakshariPlayer,
  finishGameAndAwardPoints,
  joinGameLobby,
  startGameSession,
  subscribeActiveGames,
  subscribeCustomLoserTasks,
  submitAntakshariWord,
  submitQuizAnswer,
} from '../../services/gameService';

export const GamesPanel: React.FC<{
  roomId: string;
  myUid: string;
  roomAdminUid: string;
  usersMap: Record<string, AppUser>;
}> = ({ roomId, myUid, roomAdminUid, usersMap }) => {
  const [games, setGames] = useState<GameSession[]>([]);
  const [customTasks, setCustomTasks] = useState<CustomLoserTask[]>([]);
  const [newTaskText, setNewTaskText] = useState('');
  const [taskError, setTaskError] = useState('');
  const [wordInput, setWordInput] = useState('');
  const [wordError, setWordError] = useState('');
  const [nowMs, setNowMs] = useState(Date.now());
  const [showPicker, setShowPicker] = useState(false);

  useEffect(() => {
    const unsubGames = subscribeActiveGames(roomId, setGames);
    const unsubTasks = subscribeCustomLoserTasks(roomId, setCustomTasks);
    return () => {
      unsubGames();
      unsubTasks();
    };
  }, [roomId]);

  const currentGame = games[0] || null;

  useEffect(() => {
    if (!currentGame || currentGame.status !== 'active') return;
    const timer = setInterval(() => setNowMs(Date.now()), 500);
    return () => clearInterval(timer);
  }, [currentGame]);

  const secondsLeft = currentGame?.turnEndsAt
    ? Math.max(0, Math.ceil((currentGame.turnEndsAt - nowMs) / 1000))
    : 0;

  // Auto-eliminate in Antakshari if current turn timer expires and I'm the host or turn owner
  useEffect(() => {
    if (
      currentGame &&
      currentGame.status === 'active' &&
      currentGame.type === 'antakshari' &&
      currentGame.turnEndsAt > 0 &&
      nowMs > currentGame.turnEndsAt &&
      currentGame.currentTurnUid &&
      (myUid === currentGame.currentTurnUid || myUid === currentGame.hostUid)
    ) {
      void eliminateAntakshariPlayer(roomId, currentGame, currentGame.currentTurnUid);
    }
  }, [currentGame, nowMs, myUid, roomId]);

  const handleLaunchGame = async (type: GameType) => {
    setShowPicker(false);
    setWordError('');
    await createGameLobby(roomId, myUid, type);
  };

  const handleAntakshariSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentGame) return;
    setWordError('');
    const res = await submitAntakshariWord(roomId, currentGame, myUid, wordInput);
    if (res.error) {
      setWordError(res.error);
    } else {
      setWordInput('');
    }
  };

  const handleAddTask = async (e: React.FormEvent) => {
    e.preventDefault();
    setTaskError('');
    try {
      await addCustomLoserTask(roomId, myUid, newTaskText);
      setNewTaskText('');
    } catch (err) {
      setTaskError(err instanceof Error ? err.message : 'Could not add task.');
    }
  };

  const gameMeta: Record<GameType, { title: string; subtitle: string; icon: React.ReactNode }> = {
    antakshari: {
      title: 'Word Chain Antakshari',
      subtitle: '20s per turn · start with the last letter of the previous word',
      icon: <Type className="w-5 h-5" />,
    },
    quiz: {
      title: 'Speed Quiz',
      subtitle: '5 rounds · 15s per question · faster answers score higher',
      icon: <HelpCircle className="w-5 h-5" />,
    },
    truthdare: {
      title: 'Truth or Dare',
      subtitle: '30s timer · random player and random prompt each round',
      icon: <Flame className="w-5 h-5" />,
    },
  };

  const renderGamePicker = () => (
    <div className="grid gap-4 sm:grid-cols-3">
      {(['antakshari', 'quiz', 'truthdare'] as GameType[]).map((type) => (
        <button
          key={type}
          type="button"
          onClick={() => void handleLaunchGame(type)}
          className="text-left p-5 rounded-2xl bg-[#F8F7FB] dark:bg-[#0B0A10] border border-slate-200 dark:border-slate-800 hover:border-violet-500 transition-colors space-y-3"
        >
          <div className="w-10 h-10 rounded-xl bg-violet-600 text-white flex items-center justify-center">
            {gameMeta[type].icon}
          </div>
          <div>
            <p className="font-bold text-sm">{gameMeta[type].title}</p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
              {gameMeta[type].subtitle}
            </p>
          </div>
        </button>
      ))}
    </div>
  );

  const renderActiveOrResults = (game: GameSession) => {
    const isHost = game.hostUid === myUid;
    const joined = game.players.includes(myUid);

    if (game.status === 'lobby') {
      return (
        <div className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h4 className="text-lg font-bold">{gameMeta[game.type].title} · Lobby</h4>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {game.players.length} players ready · {gameMeta[game.type].subtitle}
              </p>
            </div>
            <div className="flex items-center gap-2">
              {!joined && (
                <button
                  type="button"
                  onClick={() => void joinGameLobby(roomId, game, myUid)}
                  className="h-10 px-4 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-semibold"
                >
                  Join Game
                </button>
              )}
              {isHost && (
                <button
                  type="button"
                  onClick={() => void startGameSession(roomId, game)}
                  className="h-10 px-4 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Play className="w-3.5 h-3.5" />
                  Start Match
                </button>
              )}
            </div>
          </div>

          <div className="flex flex-wrap gap-2.5">
            {game.players.map((uid) => {
              const u = usersMap[uid];
              return (
                <div
                  key={uid}
                  className="flex items-center gap-2 px-3 py-2 rounded-xl bg-[#F8F7FB] dark:bg-[#0B0A10] border border-slate-200 dark:border-slate-800"
                >
                  <UserAvatar photoUrl={u?.photoUrl} name={u?.displayName || 'P'} size="xs" />
                  <span className="text-xs font-medium">{u?.displayName || 'Player'}</span>
                </div>
              );
            })}
          </div>
        </div>
      );
    }

    if (game.status === 'finished') {
      const ranked = [...game.players].sort((a, b) => (game.scores[b] || 0) - (game.scores[a] || 0));
      const winnerUid = ranked[0];
      const loser = usersMap[game.loserUid];

      return (
        <div className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-violet-600 text-white flex items-center justify-center">
                <Award className="w-6 h-6" />
              </div>
              <div>
                <h4 className="text-lg font-bold">Match Results · {gameMeta[game.type].title}</h4>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Winner: {usersMap[winnerUid]?.displayName || 'Player'} · Points added to room leaderboard
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowPicker(true)}
              className="h-10 px-4 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-semibold"
            >
              Play Another Game
            </button>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F8F7FB] dark:bg-[#0B0A10]">
            {ranked.map((uid, idx) => {
              const u = usersMap[uid];
              return (
                <div key={uid} className="px-4 py-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="font-mono text-xs font-bold w-6 text-violet-600 dark:text-violet-400">
                      #{idx + 1}
                    </span>
                    <UserAvatar photoUrl={u?.photoUrl} name={u?.displayName || 'Player'} size="xs" />
                    <span className="text-sm font-semibold truncate">{u?.displayName || 'Player'}</span>
                  </div>
                  <span className="font-mono text-sm font-bold tabular-nums">
                    {game.scores[uid] || 0} pts
                  </span>
                </div>
              );
            })}
          </div>

          {game.loserTask && (
            <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/70 space-y-1">
              <p className="text-xs font-bold text-amber-800 dark:text-amber-300">
                Loser Task for {loser?.displayName || 'Player'}
              </p>
              <p className="text-sm text-amber-950 dark:text-amber-100">{game.loserTask}</p>
            </div>
          )}
        </div>
      );
    }

    // Active game UI
    return (
      <div className="space-y-5">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h4 className="text-base font-bold">{gameMeta[game.type].title}</h4>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {game.type === 'quiz'
                ? `Question ${game.questionIndex} of 5`
                : game.type === 'truthdare'
                  ? `Round ${game.questionIndex}`
                  : `${game.players.length - game.eliminated.length} players remaining`}
            </p>
          </div>
          <div className="flex items-center gap-3">
            <div
              className={`px-3 py-1.5 rounded-xl font-mono text-sm font-bold tabular-nums inline-flex items-center gap-1.5 ${
                secondsLeft <= 5
                  ? 'bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300'
                  : 'bg-violet-100 dark:bg-violet-950/60 text-violet-700 dark:text-violet-300'
              }`}
            >
              <Clock className="w-4 h-4" />
              {secondsLeft}s
            </div>
            {isHost && (
              <button
                type="button"
                onClick={() => void finishGameAndAwardPoints(roomId, game, game.scores)}
                className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                End Game
              </button>
            )}
          </div>
        </div>

        {/* Antakshari Board */}
        {game.type === 'antakshari' && (
          <div className="space-y-4">
            <div className="p-4 rounded-2xl bg-[#F8F7FB] dark:bg-[#0B0A10] border border-slate-200 dark:border-slate-800 space-y-2">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Current turn: <strong className="text-[#14111E] dark:text-white">{usersMap[game.currentTurnUid]?.displayName || 'Player'}</strong>
              </p>
              <p className="text-base font-bold text-violet-700 dark:text-violet-300">
                {game.currentPrompt}
              </p>
              {game.words.length > 0 && (
                <p className="text-xs text-slate-500 dark:text-slate-400 pt-1">
                  Played words: {game.words.slice(-8).join(' → ')}
                </p>
              )}
            </div>

            {game.currentTurnUid === myUid ? (
              <form onSubmit={handleAntakshariSubmit} className="space-y-2">
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={wordInput}
                    onChange={(e) => setWordInput(e.target.value)}
                    placeholder="Type your word..."
                    className="flex-1 h-11 px-4 rounded-xl bg-[#F8F7FB] dark:bg-[#0B0A10] border border-slate-200 dark:border-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-violet-600"
                  />
                  <button
                    type="submit"
                    className="h-11 px-5 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-sm font-semibold"
                  >
                    Submit
                  </button>
                </div>
                {wordError && <p className="text-xs text-rose-600 dark:text-rose-400">{wordError}</p>}
              </form>
            ) : (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Waiting for {usersMap[game.currentTurnUid]?.displayName || 'active player'} to submit a word...
              </p>
            )}
          </div>
        )}

        {/* Quiz Board */}
        {game.type === 'quiz' && (
          <div className="space-y-4">
            <div className="p-4 rounded-2xl bg-[#F8F7FB] dark:bg-[#0B0A10] border border-slate-200 dark:border-slate-800">
              <p className="text-base font-bold leading-snug">{game.currentPrompt}</p>
            </div>

            <div className="grid gap-2.5 sm:grid-cols-2">
              {game.currentOptions.map((opt, idx) => {
                const myAns = game.roundAnswers[myUid];
                const answered = Boolean(myAns);
                const isSelected = myAns?.optionIndex === idx;
                const isCorrect = idx === game.correctIndex;
                return (
                  <button
                    key={opt}
                    type="button"
                    disabled={answered || !joined}
                    onClick={() => void submitQuizAnswer(roomId, game, myUid, idx)}
                    className={`p-3.5 rounded-xl border text-left text-sm font-medium transition-colors ${
                      answered
                        ? isCorrect
                          ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-400 text-emerald-800 dark:text-emerald-200'
                          : isSelected
                            ? 'bg-rose-50 dark:bg-rose-950/50 border-rose-400 text-rose-800 dark:text-rose-200'
                            : 'bg-[#F8F7FB] dark:bg-[#0B0A10] border-slate-200 dark:border-slate-800 opacity-70'
                        : 'bg-white dark:bg-[#191625] border-slate-200 dark:border-slate-700 hover:border-violet-500'
                    }`}
                  >
                    {opt}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>
                {Object.keys(game.roundAnswers).length} / {game.players.length} answered
              </span>
              {isHost && (
                <button
                  type="button"
                  onClick={() => void advanceQuizRound(roomId, game)}
                  className="h-9 px-4 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  {game.questionIndex >= 5 ? 'Finish & Show Results' : 'Next Question'}
                  <SkipForward className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        )}

        {/* Truth or Dare Board */}
        {game.type === 'truthdare' && (
          <div className="space-y-4">
            <div className="p-5 rounded-2xl bg-[#F8F7FB] dark:bg-[#0B0A10] border border-slate-200 dark:border-slate-800 space-y-2">
              <div className="flex items-center gap-2">
                <UserAvatar
                  photoUrl={usersMap[game.currentTurnUid]?.photoUrl}
                  name={usersMap[game.currentTurnUid]?.displayName || 'P'}
                  size="xs"
                />
                <span className="text-xs font-semibold text-violet-600 dark:text-violet-400">
                  Selected Player: {usersMap[game.currentTurnUid]?.displayName || 'Player'}
                </span>
              </div>
              <p className="text-base font-bold leading-relaxed">{game.currentPrompt}</p>
            </div>

            {(myUid === game.currentTurnUid || isHost) && (
              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={() => void completeTruthDareTurn(roomId, game, true, false)}
                  className="h-10 px-4 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  Completed (+50 pts) & Next
                </button>
                <button
                  type="button"
                  onClick={() => void completeTruthDareTurn(roomId, game, false, false)}
                  className="h-10 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Skip & Next Player
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-5">
      <div className="bg-white dark:bg-[#14121D] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Gamepad2 className="w-5 h-5 text-violet-600 dark:text-violet-400" />
            <div>
              <h3 className="text-base font-bold">Mini Games</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Play together and earn points for this week's room leaderboard
              </p>
            </div>
          </div>
          {currentGame && !showPicker && (
            <button
              type="button"
              onClick={() => setShowPicker(true)}
              className="h-9 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              New Game
            </button>
          )}
        </div>

        {showPicker || !currentGame ? renderGamePicker() : renderActiveOrResults(currentGame)}
      </div>

      {/* Custom Loser Tasks Editor */}
      <div className="bg-white dark:bg-[#14121D] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold">Custom Room Loser Tasks</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Added to the starter task deck whenever a mini game ends
            </p>
          </div>
          <span className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1">
            <Users className="w-3.5 h-3.5" />
            {customTasks.length} custom
          </span>
        </div>

        <form onSubmit={handleAddTask} className="flex gap-2">
          <input
            type="text"
            maxLength={200}
            value={newTaskText}
            onChange={(e) => setNewTaskText(e.target.value)}
            placeholder="Add a fun loser task for this room..."
            className="flex-1 h-10 px-3.5 rounded-xl bg-[#F8F7FB] dark:bg-[#0B0A10] border border-slate-200 dark:border-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-violet-600"
          />
          <button
            type="submit"
            disabled={newTaskText.trim().length < 3}
            className="h-10 px-4 rounded-xl bg-violet-600 hover:bg-violet-700 disabled:opacity-40 text-white text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            Add
          </button>
        </form>
        {taskError && <p className="text-xs text-rose-600 dark:text-rose-400">{taskError}</p>}

        {customTasks.length > 0 && (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {customTasks.map((t) => (
              <div key={t.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                <span>{t.text}</span>
                {(t.createdByUid === myUid || roomAdminUid === myUid) && (
                  <button
                    type="button"
                    aria-label="Delete custom task"
                    onClick={() => void deleteCustomLoserTask(roomId, t.id)}
                    className="text-slate-400 hover:text-rose-600 p-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
