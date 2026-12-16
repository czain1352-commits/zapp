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
          className="zapp-surface group text-left p-5 rounded-2xl border hover:border-[var(--zapp-primary)] hover:-translate-y-0.5 transition-all active:scale-[0.98] space-y-3"
        >
          <div
            className="w-11 h-11 rounded-xl flex items-center justify-center transition-transform group-hover:scale-105"
            style={{
              background: 'linear-gradient(135deg, var(--zapp-primary), var(--zapp-secondary))',
              color: 'var(--zapp-button-text)',
              boxShadow: '0 8px 20px -6px rgba(var(--zapp-glow-rgb), 0.6)',
            }}
          >
            {gameMeta[type].icon}
          </div>
          <div>
            <p className="font-bold text-sm">{gameMeta[type].title}</p>
            <p className="text-xs text-[var(--zapp-muted)] mt-1 leading-relaxed">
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
        <div className="space-y-5 zapp-enter">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h4 className="text-lg font-bold tracking-tight">{gameMeta[game.type].title} · Lobby</h4>
              <p className="text-xs text-[var(--zapp-muted)]">
                {game.players.length} players ready · {gameMeta[game.type].subtitle}
              </p>
            </div>
            <div className="flex items-center gap-2">
              {!joined && (
                <button
                  type="button"
                  onClick={() => void joinGameLobby(roomId, game, myUid)}
                  className="zapp-btn-primary h-10 px-4 rounded-xl text-xs font-semibold"
                >
                  Join Game
                </button>
              )}
              {isHost && (
                <button
                  type="button"
                  onClick={() => void startGameSession(roomId, game)}
                  className="zapp-btn-primary h-10 px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5"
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
                  className="zapp-surface flex items-center gap-2 px-3 py-2 rounded-xl border"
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
        <div className="space-y-5 zapp-enter">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div
                className="w-11 h-11 rounded-2xl flex items-center justify-center"
                style={{
                  background: 'linear-gradient(135deg, var(--zapp-primary), var(--zapp-secondary))',
                  color: 'var(--zapp-button-text)',
                }}
              >
                <Award className="w-6 h-6" />
              </div>
              <div>
                <h4 className="text-lg font-bold tracking-tight">Match Results · {gameMeta[game.type].title}</h4>
                <p className="text-xs text-[var(--zapp-muted)]">
                  Winner: {usersMap[winnerUid]?.displayName || 'Player'} · Points added to room leaderboard
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowPicker(true)}
              className="zapp-btn-primary h-10 px-4 rounded-xl text-xs font-semibold"
            >
              Play Another Game
            </button>
          </div>

          <div className="zapp-surface divide-y divide-[var(--zapp-border)] rounded-2xl border overflow-hidden">
            {ranked.map((uid, idx) => {
              const u = usersMap[uid];
              return (
                <div key={uid} className="px-4 py-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`font-mono text-xs font-bold w-6 ${
                        idx === 0 ? 'zapp-icon-accent' : 'text-[var(--zapp-muted)]'
                      }`}
                    >
                      #{idx + 1}
                    </span>
                    <UserAvatar photoUrl={u?.photoUrl} name={u?.displayName || 'Player'} size="xs" />
                    <span className="text-sm font-semibold truncate">{u?.displayName || 'Player'}</span>
                  </div>
                  <span className="font-mono text-sm font-bold tabular-nums zapp-icon-accent">
                    {game.scores[uid] || 0} pts
                  </span>
                </div>
              );
            })}
          </div>

          {game.loserTask && (
            <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-700/50 space-y-1">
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
      <div className="space-y-5 zapp-enter">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h4 className="text-base font-bold tracking-tight">{gameMeta[game.type].title}</h4>
            <p className="text-xs text-[var(--zapp-muted)]">
              {game.type === 'quiz'
                ? `Question ${game.questionIndex} of 5`
                : game.type === 'truthdare'
                  ? `Round ${game.questionIndex}`
                  : `${game.players.length - game.eliminated.length} players remaining`}
            </p>
          </div>
          <div className="flex items-center gap-3">
            <div
              className={`px-3 py-1.5 rounded-xl font-mono text-sm font-bold tabular-nums inline-flex items-center gap-1.5 border ${
                secondsLeft <= 5
                  ? 'bg-rose-50 dark:bg-rose-950/60 border-rose-300 dark:border-rose-700/60 text-rose-600 dark:text-rose-300'
                  : 'zapp-surface zapp-icon-accent'
              }`}
            >
              <Clock className="w-4 h-4" />
              {secondsLeft}s
            </div>
            {isHost && (
              <button
                type="button"
                onClick={() => void finishGameAndAwardPoints(roomId, game, game.scores)}
                className="zapp-btn-secondary h-9 px-3 rounded-xl text-xs font-semibold"
              >
                End Game
              </button>
            )}
          </div>
        </div>

        {/* Antakshari Board */}
        {game.type === 'antakshari' && (
          <div className="space-y-4">
            <div className="zapp-surface p-4 rounded-2xl border space-y-2.5">
              <p className="text-xs text-[var(--zapp-muted)]">
                Current turn: <strong className="text-[var(--zapp-text)]">{usersMap[game.currentTurnUid]?.displayName || 'Player'}</strong>
              </p>
              <p className="text-base font-bold text-[var(--zapp-accent)]">
                {game.currentPrompt}
              </p>
              {game.words.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  {game.words.slice(-8).map((word, idx) => (
                    <span
                      key={`${word}-${idx}`}
                      className="zapp-card px-2.5 py-1 rounded-lg text-xs font-medium"
                    >
                      {word}
                    </span>
                  ))}
                </div>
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
                    className="zapp-input flex-1 h-11 px-4 rounded-xl text-sm"
                  />
                  <button
                    type="submit"
                    className="zapp-btn-primary h-11 px-5 rounded-xl text-sm font-semibold"
                  >
                    Submit
                  </button>
                </div>
                {wordError && <p className="text-xs text-rose-500 dark:text-rose-400">{wordError}</p>}
              </form>
            ) : (
              <p className="text-xs text-[var(--zapp-muted)]">
                Waiting for {usersMap[game.currentTurnUid]?.displayName || 'active player'} to submit a word...
              </p>
            )}
          </div>
        )}

        {/* Quiz Board */}
        {game.type === 'quiz' && (
          <div className="space-y-4">
            <div className="zapp-surface p-4 rounded-2xl border">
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
                    className={`p-3.5 rounded-xl border text-left text-sm font-medium transition-all active:scale-[0.98] ${
                      answered
                        ? isCorrect
                          ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-400 text-emerald-800 dark:text-emerald-200'
                          : isSelected
                            ? 'bg-rose-50 dark:bg-rose-950/50 border-rose-400 text-rose-800 dark:text-rose-200'
                            : 'zapp-surface opacity-65'
                        : 'zapp-surface hover:border-[var(--zapp-primary)]'
                    }`}
                  >
                    {opt}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-between text-xs text-[var(--zapp-muted)]">
              <span>
                {Object.keys(game.roundAnswers).length} / {game.players.length} answered
              </span>
              {isHost && (
                <button
                  type="button"
                  onClick={() => void advanceQuizRound(roomId, game)}
                  className="zapp-btn-primary h-9 px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5"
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
            <div className="zapp-surface p-5 rounded-2xl border border-[var(--zapp-primary)]/40 space-y-2.5">
              <div className="flex items-center gap-2">
                <UserAvatar
                  photoUrl={usersMap[game.currentTurnUid]?.photoUrl}
                  name={usersMap[game.currentTurnUid]?.displayName || 'P'}
                  size="xs"
                />
                <span className="text-xs font-semibold zapp-icon-accent">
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
                  className="zapp-btn-primary h-10 px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  Completed (+50 pts) & Next
                </button>
                <button
                  type="button"
                  onClick={() => void completeTruthDareTurn(roomId, game, false, false)}
                  className="zapp-btn-secondary h-10 px-4 rounded-xl text-xs font-semibold"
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
    <div className="space-y-5 zapp-enter">
      <div className="zapp-card rounded-2xl p-5 space-y-5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[var(--zapp-surface)] border border-[var(--zapp-border)] flex items-center justify-center shrink-0">
              <Gamepad2 className="w-5 h-5 zapp-icon-accent" />
            </div>
            <div>
              <h3 className="text-base font-bold tracking-tight">Mini Games</h3>
              <p className="text-xs text-[var(--zapp-muted)]">
                Play together and earn points for this week's room leaderboard
              </p>
            </div>
          </div>
          {currentGame && !showPicker && (
            <button
              type="button"
              onClick={() => setShowPicker(true)}
              className="zapp-btn-secondary h-9 px-3.5 rounded-xl text-xs font-semibold"
            >
              New Game
            </button>
          )}
        </div>

        {showPicker || !currentGame ? renderGamePicker() : renderActiveOrResults(currentGame)}
      </div>

      {/* Custom Loser Tasks Editor */}
      <div className="zapp-card rounded-2xl p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold tracking-tight">Custom Room Loser Tasks</h3>
            <p className="text-xs text-[var(--zapp-muted)]">
              Added to the starter task deck whenever a mini game ends
            </p>
          </div>
          <span className="text-xs text-[var(--zapp-muted)] flex items-center gap-1">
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
            className="zapp-input flex-1 h-10 px-3.5 rounded-xl text-sm"
          />
          <button
            type="submit"
            disabled={newTaskText.trim().length < 3}
            className="zapp-btn-primary h-10 px-4 rounded-xl disabled:opacity-40 text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            Add
          </button>
        </form>
        {taskError && <p className="text-xs text-rose-500 dark:text-rose-400">{taskError}</p>}

        {customTasks.length > 0 && (
          <div className="divide-y divide-[var(--zapp-border)]">
            {customTasks.map((t) => (
              <div key={t.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                <span>{t.text}</span>
                {(t.createdByUid === myUid || roomAdminUid === myUid) && (
                  <button
                    type="button"
                    aria-label="Delete custom task"
                    onClick={() => void deleteCustomLoserTask(roomId, t.id)}
                    className="text-[var(--zapp-muted)] hover:text-rose-500 p-1 transition-colors"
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
