import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  Unsubscribe,
} from 'firebase/firestore';
import { COLLECTIONS, GAME_TIMERS } from '../core/constants';
import { db, handleFirestoreError, OperationType } from '../core/firebase';
import loserTasksData from '../data/loser_tasks.json';
import quizQuestionsData from '../data/quiz_questions.json';
import truthsAndDaresData from '../data/truths_and_dares.json';
import { CustomLoserTask, GameSession, GameType } from '../models/types';
import { adjustPlayerStat } from './leaderboardService';

interface QuizQuestionItem {
  question: string;
  options: string[];
  correctIndex: number;
}

interface TruthDareItem {
  kind: 'truth' | 'dare';
  prompt: string;
}

const QUIZ_BANK = quizQuestionsData as QuizQuestionItem[];
const TD_BANK = truthsAndDaresData as TruthDareItem[];
const STARTER_TASKS = loserTasksData as string[];

export function subscribeActiveGames(
  roomId: string,
  onData: (games: GameSession[]) => void,
): Unsubscribe {
  const path = `${COLLECTIONS.ROOMS}/${roomId}/${COLLECTIONS.GAMES}`;
  const q = query(
    collection(db, COLLECTIONS.ROOMS, roomId, COLLECTIONS.GAMES),
    orderBy('createdAt', 'desc'),
    limit(10),
  );
  return onSnapshot(
    q,
    (snap) => {
      onData(
        snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<GameSession, 'id'>),
        })),
      );
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path),
  );
}

export function subscribeCustomLoserTasks(
  roomId: string,
  onData: (tasks: CustomLoserTask[]) => void,
): Unsubscribe {
  const path = `${COLLECTIONS.ROOMS}/${roomId}/${COLLECTIONS.LOSER_TASKS}`;
  const q = query(
    collection(db, COLLECTIONS.ROOMS, roomId, COLLECTIONS.LOSER_TASKS),
    orderBy('createdAt', 'desc'),
    limit(50),
  );
  return onSnapshot(
    q,
    (snap) => {
      onData(
        snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<CustomLoserTask, 'id'>),
        })),
      );
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path),
  );
}

export async function addCustomLoserTask(
  roomId: string,
  createdByUid: string,
  rawText: string,
): Promise<void> {
  const text = rawText.trim().slice(0, 200);
  if (text.length < 3) throw new Error('Task must be at least 3 characters.');
  const taskRef = doc(collection(db, COLLECTIONS.ROOMS, roomId, COLLECTIONS.LOSER_TASKS));
  const path = `${COLLECTIONS.ROOMS}/${roomId}/${COLLECTIONS.LOSER_TASKS}/${taskRef.id}`;
  try {
    await setDoc(taskRef, {
      text,
      createdByUid,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteCustomLoserTask(roomId: string, taskId: string): Promise<void> {
  const path = `${COLLECTIONS.ROOMS}/${roomId}/${COLLECTIONS.LOSER_TASKS}/${taskId}`;
  try {
    await deleteDoc(doc(db, COLLECTIONS.ROOMS, roomId, COLLECTIONS.LOSER_TASKS, taskId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createGameLobby(
  roomId: string,
  hostUid: string,
  type: GameType,
): Promise<string> {
  const gameRef = doc(collection(db, COLLECTIONS.ROOMS, roomId, COLLECTIONS.GAMES));
  const path = `${COLLECTIONS.ROOMS}/${roomId}/${COLLECTIONS.GAMES}/${gameRef.id}`;
  const now = serverTimestamp();

  try {
    await setDoc(gameRef, {
      type,
      status: 'lobby',
      hostUid,
      players: [hostUid],
      eliminated: [],
      currentTurnUid: hostUid,
      turnEndsAt: 0,
      currentPrompt: '',
      currentOptions: [],
      correctIndex: 0,
      words: [],
      questionIndex: 0,
      roundAnswers: {},
      scores: { [hostUid]: 0 },
      loserUid: '',
      loserTask: '',
      createdAt: now,
      updatedAt: now,
    });
    return gameRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function joinGameLobby(roomId: string, game: GameSession, uid: string): Promise<void> {
  if (game.players.includes(uid) || game.status !== 'lobby') return;
  const path = `${COLLECTIONS.ROOMS}/${roomId}/${COLLECTIONS.GAMES}/${game.id}`;
  const nextPlayers = [...game.players, uid].slice(0, 50);
  const nextScores = { ...game.scores, [uid]: 0 };
  try {
    await updateDoc(doc(db, COLLECTIONS.ROOMS, roomId, COLLECTIONS.GAMES, game.id), {
      players: nextPlayers,
      scores: nextScores,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function startGameSession(roomId: string, game: GameSession): Promise<void> {
  const path = `${COLLECTIONS.ROOMS}/${roomId}/${COLLECTIONS.GAMES}/${game.id}`;
  const nowMs = Date.now();
  let updates: Record<string, unknown> = {
    status: 'active',
    updatedAt: serverTimestamp(),
  };

  if (game.type === 'antakshari') {
    updates = {
      ...updates,
      currentTurnUid: game.players[0] || '',
      turnEndsAt: nowMs + GAME_TIMERS.ANTAKSHARI_SECONDS * 1000,
      currentPrompt: 'Play any starting word to kick off Antakshari!',
      words: [],
      eliminated: [],
    };
  } else if (game.type === 'quiz') {
    const qItem = QUIZ_BANK[Math.floor(Math.random() * QUIZ_BANK.length)];
    updates = {
      ...updates,
      questionIndex: 1,
      currentPrompt: qItem.question,
      currentOptions: qItem.options,
      correctIndex: qItem.correctIndex,
      roundAnswers: {},
      turnEndsAt: nowMs + GAME_TIMERS.QUIZ_SECONDS * 1000,
    };
  } else {
    const tdItem = TD_BANK[Math.floor(Math.random() * TD_BANK.length)];
    const picked = game.players[Math.floor(Math.random() * game.players.length)] || '';
    updates = {
      ...updates,
      questionIndex: 1,
      currentTurnUid: picked,
      currentPrompt: `${tdItem.kind.toUpperCase()}: ${tdItem.prompt}`,
      turnEndsAt: nowMs + GAME_TIMERS.TRUTH_DARE_SECONDS * 1000,
    };
  }

  try {
    await updateDoc(doc(db, COLLECTIONS.ROOMS, roomId, COLLECTIONS.GAMES, game.id), updates);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

function nextActivePlayer(players: string[], eliminated: string[], currentUid: string): string {
  const alive = players.filter((p) => !eliminated.includes(p));
  if (alive.length === 0) return '';
  const idx = alive.indexOf(currentUid);
  return alive[(idx + 1) % alive.length];
}

async function pickLoserTask(roomId: string): Promise<string> {
  try {
    const snap = await getDocs(
      query(collection(db, COLLECTIONS.ROOMS, roomId, COLLECTIONS.LOSER_TASKS), limit(30)),
    );
    const custom = snap.docs.map((d) => String(d.data().text || '')).filter(Boolean);
    const pool = [...STARTER_TASKS, ...custom];
    return pool[Math.floor(Math.random() * pool.length)] || STARTER_TASKS[0];
  } catch {
    return STARTER_TASKS[Math.floor(Math.random() * STARTER_TASKS.length)];
  }
}

export async function finishGameAndAwardPoints(
  roomId: string,
  game: GameSession,
  finalScores: Record<string, number>,
  extraUpdates: Record<string, unknown> = {},
): Promise<void> {
  const path = `${COLLECTIONS.ROOMS}/${roomId}/${COLLECTIONS.GAMES}/${game.id}`;
  const entries = game.players.map((uid) => ({ uid, pts: finalScores[uid] || 0 }));
  entries.sort((a, b) => a.pts - b.pts);
  const loserUid = entries.length > 1 ? entries[0].uid : entries[0]?.uid || '';
  const loserTask = await pickLoserTask(roomId);

  try {
    await updateDoc(doc(db, COLLECTIONS.ROOMS, roomId, COLLECTIONS.GAMES, game.id), {
      ...extraUpdates,
      scores: finalScores,
      status: 'finished',
      loserUid,
      loserTask,
      updatedAt: serverTimestamp(),
    });

    await Promise.all(
      Object.entries(finalScores).map(([uid, pts]) =>
        pts > 0 ? adjustPlayerStat(roomId, uid, { points: pts }) : Promise.resolve(),
      ),
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function submitAntakshariWord(
  roomId: string,
  game: GameSession,
  uid: string,
  rawWord: string,
): Promise<{ error?: string }> {
  if (game.status !== 'active' || game.currentTurnUid !== uid) {
    return { error: 'Not your turn.' };
  }
  const word = rawWord.trim().toLowerCase().replace(/[^a-z]/g, '');
  if (word.length < 2) {
    return { error: 'Enter a word with at least 2 letters.' };
  }
  const prevWord = game.words[game.words.length - 1];
  if (prevWord) {
    const requiredLetter = prevWord[prevWord.length - 1];
    if (word[0] !== requiredLetter) {
      return { error: `Word must start with "${requiredLetter.toUpperCase()}".` };
    }
  }
  if (game.words.includes(word)) {
    return { error: `"${word}" was already used!` };
  }

  const nextWords = [...game.words, word].slice(0, 100);
  const nextScores = { ...game.scores, [uid]: (game.scores[uid] || 0) + 25 };
  const nextTurnUid = nextActivePlayer(game.players, game.eliminated, uid);
  const nextLetter = word[word.length - 1].toUpperCase();
  const path = `${COLLECTIONS.ROOMS}/${roomId}/${COLLECTIONS.GAMES}/${game.id}`;

  try {
    await updateDoc(doc(db, COLLECTIONS.ROOMS, roomId, COLLECTIONS.GAMES, game.id), {
      words: nextWords,
      scores: nextScores,
      currentTurnUid: nextTurnUid,
      turnEndsAt: Date.now() + GAME_TIMERS.ANTAKSHARI_SECONDS * 1000,
      currentPrompt: `Next word must start with "${nextLetter}"`,
      updatedAt: serverTimestamp(),
    });
    return {};
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function eliminateAntakshariPlayer(
  roomId: string,
  game: GameSession,
  targetUid: string,
): Promise<void> {
  if (game.status !== 'active' || game.eliminated.includes(targetUid)) return;
  const nextEliminated = [...game.eliminated, targetUid];
  const remaining = game.players.filter((p) => !nextEliminated.includes(p));

  if (remaining.length <= 1) {
    const winnerUid = remaining[0];
    const finalScores = { ...game.scores };
    if (winnerUid) {
      finalScores[winnerUid] = (finalScores[winnerUid] || 0) + 100;
    }
    await finishGameAndAwardPoints(roomId, game, finalScores, {
      eliminated: nextEliminated,
      currentTurnUid: winnerUid || '',
    });
    return;
  }

  const nextTurnUid = nextActivePlayer(game.players, nextEliminated, targetUid);
  const path = `${COLLECTIONS.ROOMS}/${roomId}/${COLLECTIONS.GAMES}/${game.id}`;
  try {
    await updateDoc(doc(db, COLLECTIONS.ROOMS, roomId, COLLECTIONS.GAMES, game.id), {
      eliminated: nextEliminated,
      currentTurnUid: nextTurnUid,
      turnEndsAt: Date.now() + GAME_TIMERS.ANTAKSHARI_SECONDS * 1000,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function submitQuizAnswer(
  roomId: string,
  game: GameSession,
  uid: string,
  optionIndex: number,
): Promise<void> {
  if (game.status !== 'active' || game.roundAnswers[uid]) return;
  const secondsLeft = Math.max(0, Math.ceil((game.turnEndsAt - Date.now()) / 1000));
  const isCorrect = optionIndex === game.correctIndex;
  const earned = isCorrect ? 100 + secondsLeft * 10 : 0;

  const nextAnswers = {
    ...game.roundAnswers,
    [uid]: { optionIndex, points: earned },
  };
  const nextScores = {
    ...game.scores,
    [uid]: (game.scores[uid] || 0) + earned,
  };

  const path = `${COLLECTIONS.ROOMS}/${roomId}/${COLLECTIONS.GAMES}/${game.id}`;
  try {
    await updateDoc(doc(db, COLLECTIONS.ROOMS, roomId, COLLECTIONS.GAMES, game.id), {
      roundAnswers: nextAnswers,
      scores: nextScores,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function advanceQuizRound(roomId: string, game: GameSession): Promise<void> {
  if (game.status !== 'active') return;
  const totalQuestions = 5;
  if (game.questionIndex >= totalQuestions) {
    await finishGameAndAwardPoints(roomId, game, game.scores);
    return;
  }

  const qItem = QUIZ_BANK[Math.floor(Math.random() * QUIZ_BANK.length)];
  const path = `${COLLECTIONS.ROOMS}/${roomId}/${COLLECTIONS.GAMES}/${game.id}`;
  try {
    await updateDoc(doc(db, COLLECTIONS.ROOMS, roomId, COLLECTIONS.GAMES, game.id), {
      questionIndex: game.questionIndex + 1,
      currentPrompt: qItem.question,
      currentOptions: qItem.options,
      correctIndex: qItem.correctIndex,
      roundAnswers: {},
      turnEndsAt: Date.now() + GAME_TIMERS.QUIZ_SECONDS * 1000,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function completeTruthDareTurn(
  roomId: string,
  game: GameSession,
  completed: boolean,
  finishAfter: boolean,
): Promise<void> {
  if (game.status !== 'active') return;
  const nextScores = { ...game.scores };
  if (completed && game.currentTurnUid) {
    nextScores[game.currentTurnUid] = (nextScores[game.currentTurnUid] || 0) + 50;
  }

  if (finishAfter || game.questionIndex >= 6) {
    await finishGameAndAwardPoints(roomId, game, nextScores);
    return;
  }

  const tdItem = TD_BANK[Math.floor(Math.random() * TD_BANK.length)];
  const picked = game.players[Math.floor(Math.random() * game.players.length)] || '';
  const path = `${COLLECTIONS.ROOMS}/${roomId}/${COLLECTIONS.GAMES}/${game.id}`;
  try {
    await updateDoc(doc(db, COLLECTIONS.ROOMS, roomId, COLLECTIONS.GAMES, game.id), {
      questionIndex: game.questionIndex + 1,
      currentTurnUid: picked,
      currentPrompt: `${tdItem.kind.toUpperCase()}: ${tdItem.prompt}`,
      scores: nextScores,
      turnEndsAt: Date.now() + GAME_TIMERS.TRUTH_DARE_SECONDS * 1000,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
