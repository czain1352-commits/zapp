import {
  collection,
  doc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  writeBatch,
} from 'firebase/firestore';
import { COLLECTIONS } from '../core/constants';
import { db } from '../core/firebase';
import {
  GamingRoom,
  PictureRevealDifficultyId,
  PictureRevealGuessDoc,
  PictureRevealMatchDoc,
  PictureRevealMultiplayerMode,
} from '../models/types';
import {
  getPictureRevealCategory,
  getPictureRevealItem,
} from '../features/gaming/pictureReveal/pictureRevealCatalog';
import {
  computePictureRevealPoints,
  determinePictureRevealWinner,
  getMultipleChoiceOptions,
  getPictureRevealDifficulty,
  isGuessCorrect,
  pickEliminatedOptionIndexes,
  pickHelpfulUnrevealedTile,
  PictureRevealHintType,
  selectRoundItemIds,
} from '../features/gaming/pictureReveal/pictureRevealEngine';

export const PICTURE_REVEAL_MATCH_DOC_ID = 'active';

function matchDocRef(roomId: string) {
  return doc(
    db,
    COLLECTIONS.GAMING_ROOMS,
    roomId,
    COLLECTIONS.PICTURE_REVEAL_MATCH,
    PICTURE_REVEAL_MATCH_DOC_ID,
  );
}

function guessesColRef(roomId: string) {
  return collection(
    db,
    COLLECTIONS.GAMING_ROOMS,
    roomId,
    COLLECTIONS.PICTURE_REVEAL_GUESSES,
  );
}

function makeMatchId(): string {
  return `pr_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function makeSeed(): number {
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const arr = new Uint32Array(1);
    crypto.getRandomValues(arr);
    return Math.max(1, arr[0] % 2_147_483_640);
  }
  return Math.max(1, Math.floor(Math.random() * 2_147_483_640));
}

export interface StartPictureRevealConfig {
  mode: PictureRevealMultiplayerMode;
  difficulty: PictureRevealDifficultyId;
  categoryFilter: string;
  multipleChoice: boolean;
}

/**
 * Host initializes or restarts an authoritative Picture Reveal Challenge match
 * inside an existing Gaming World room.
 */
export async function startPictureRevealMatch(params: {
  room: GamingRoom;
  hostUid: string;
  existingMatch: PictureRevealMatchDoc | null;
  config: StartPictureRevealConfig;
}): Promise<PictureRevealMatchDoc> {
  const { room, hostUid, existingMatch, config } = params;
  const diff = getPictureRevealDifficulty(config.difficulty);
  const seed = makeSeed();
  const matchId = makeMatchId();
  const nowMs = Date.now();

  const turnOrder = room.members.length > 0 ? room.members.slice(0, 8) : [hostUid];
  const roundItemIds = selectRoundItemIds({
    categoryFilter: config.categoryFilter,
    difficulty: diff.id,
    roundCount: diff.roundCount,
    seed,
  });

  const playerScores: Record<string, number> = {};
  const playerTilesRevealed: Record<string, number> = {};
  const playerCorrectCount: Record<string, number> = {};
  for (const uid of turnOrder) {
    playerScores[uid] = 0;
    playerTilesRevealed[uid] = 0;
    playerCorrectCount[uid] = 0;
  }

  const nextRevision = (existingMatch?.revision || 0) + 1;

  const payload: Omit<PictureRevealMatchDoc, 'updatedAt'> = {
    matchId,
    roomId: room.id,
    mode: config.mode,
    status: 'playing',
    difficulty: diff.id,
    categoryFilter: config.categoryFilter.replace(/[^a-z_]/g, '') || 'all',
    multipleChoice: Boolean(config.multipleChoice),
    gridCols: diff.gridCols,
    gridRows: diff.gridRows,
    totalTiles: diff.totalTiles,
    roundCount: roundItemIds.length,
    roundIndex: 0,
    roundItemIds,
    revealedTiles: [],
    turnOrder,
    turnIndex: 0,
    turnUid: turnOrder[0],
    turnHasRevealed: false,
    turnStartedAtMs: nowMs,
    roundStartedAtMs: nowMs,
    attemptsRemaining: diff.maxAttempts,
    hintsUsed: 0,
    hintCategoryShown: false,
    hintFirstLetterShown: false,
    eliminatedOptionIndexes: [],
    playerScores,
    playerTilesRevealed,
    playerCorrectCount,
    teamScore: 0,
    lastRoundWinnerUid: '',
    lastRoundPoints: 0,
    lastRoundOutcome: 'none',
    lastActionLabel:
      config.mode === 'coop'
        ? 'Co-op match started! Tap any tile to begin uncovering the picture.'
        : 'Match started! First player can reveal a tile and make a guess.',
    winnerUid: '',
    hostUid,
    revision: nextRevision,
    updatedByUid: hostUid,
  };

  await setDoc(matchDocRef(room.id), {
    ...payload,
    updatedAt: serverTimestamp(),
  });

  // Clean up old guess logs asynchronously so subcollection stays compact
  void cleanupOldGuesses(room.id, matchId);

  return payload;
}

async function cleanupOldGuesses(roomId: string, activeMatchId: string): Promise<void> {
  try {
    const snap = await getDocs(query(guessesColRef(roomId), limit(100)));
    const stale = snap.docs.filter((d) => (d.data() as PictureRevealGuessDoc).matchId !== activeMatchId);
    if (stale.length === 0) return;
    const batch = writeBatch(db);
    stale.forEach((d) => batch.delete(d.ref));
    await batch.commit();
  } catch {
    // Non-critical housekeeping
  }
}

export function subscribePictureRevealMatch(
  roomId: string,
  onData: (match: PictureRevealMatchDoc | null) => void,
  onError?: (err: Error) => void,
): () => void {
  return onSnapshot(
    matchDocRef(roomId),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      onData(snap.data() as PictureRevealMatchDoc);
    },
    (err) => {
      console.error('Picture Reveal match subscription error:', err);
      onError?.(err);
    },
  );
}

export function subscribePictureRevealGuesses(
  roomId: string,
  onData: (guesses: PictureRevealGuessDoc[]) => void,
): () => void {
  const q = query(guessesColRef(roomId), orderBy('createdAt', 'desc'), limit(40));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as PictureRevealGuessDoc),
      }));
      onData(list);
    },
    (err) => console.error('Picture Reveal guesses subscription error:', err),
  );
}

/**
 * Atomically reveals one covered tile via Firestore transaction.
 * Prevents duplicate tile selection and strictly blocks out-of-turn reveals in Battle mode.
 */
export async function revealPictureTile(params: {
  roomId: string;
  myUid: string;
  myName: string;
  tileIndex: number;
}): Promise<{ ok: boolean; reason?: string }> {
  const { roomId, myUid, myName, tileIndex } = params;
  const ref = matchDocRef(roomId);

  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) throw new Error('Match not found.');
      const m = snap.data() as PictureRevealMatchDoc;

      if (m.status !== 'playing') throw new Error('Round is not active.');
      if (tileIndex < 0 || tileIndex >= m.totalTiles) throw new Error('Invalid tile.');
      if (m.revealedTiles.includes(tileIndex)) {
        throw new Error('Tile already revealed.');
      }
      if (m.mode === 'battle') {
        if (m.turnUid !== myUid) {
          throw new Error('Wait for your turn to reveal a tile.');
        }
        if (m.turnHasRevealed) {
          throw new Error('You already revealed a tile this turn — submit a guess or end turn.');
        }
      }

      const nextRevealed = [...m.revealedTiles, tileIndex];
      const nextTilesByPlayer = {
        ...m.playerTilesRevealed,
        [myUid]: (m.playerTilesRevealed[myUid] || 0) + 1,
      };

      tx.update(ref, {
        revealedTiles: nextRevealed,
        turnHasRevealed: m.mode === 'battle' ? true : m.turnHasRevealed,
        playerTilesRevealed: nextTilesByPlayer,
        lastActionLabel: `${myName.slice(0, 24)} revealed tile #${tileIndex + 1}`.slice(0, 140),
        revision: m.revision + 1,
        updatedByUid: myUid,
        updatedAt: serverTimestamp(),
      });
    });
    return { ok: true };
  } catch (err) {
    return { ok: false, reason: err instanceof Error ? err.message : 'Unable to reveal tile.' };
  }
}

/**
 * Atomically applies one of the 4 limited hints with clear scoring consequences.
 */
export async function applyPictureRevealHint(params: {
  roomId: string;
  myUid: string;
  myName: string;
  hintType: PictureRevealHintType;
}): Promise<{ ok: boolean; reason?: string }> {
  const { roomId, myUid, myName, hintType } = params;
  const ref = matchDocRef(roomId);

  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) throw new Error('Match not found.');
      const m = snap.data() as PictureRevealMatchDoc;
      const diff = getPictureRevealDifficulty(m.difficulty);

      if (m.status !== 'playing') throw new Error('Round is not active.');
      if (m.mode === 'battle' && m.turnUid !== myUid) {
        throw new Error('You can only use hints on your turn.');
      }
      if (m.hintsUsed >= diff.maxHints) {
        throw new Error('No hints remaining for this round.');
      }

      const currentItem = getPictureRevealItem(m.roundItemIds[m.roundIndex]);
      let nextRevealed = m.revealedTiles;
      let nextCatShown = m.hintCategoryShown;
      let nextFirstShown = m.hintFirstLetterShown;
      let nextElim = m.eliminatedOptionIndexes;
      let label = `${myName.slice(0, 24)} used a hint`;

      if (hintType === 'reveal_tile') {
        const picked = pickHelpfulUnrevealedTile(m.gridCols, m.gridRows, m.revealedTiles);
        if (picked === null) throw new Error('All tiles are already revealed.');
        nextRevealed = [...m.revealedTiles, picked];
        label = `${myName.slice(0, 24)} used Bonus Reveal (tile #${picked + 1})`;
      } else if (hintType === 'show_category') {
        if (m.hintCategoryShown) throw new Error('Category clue is already shown.');
        nextCatShown = true;
        const cat = getPictureRevealCategory(currentItem.categoryId);
        label = `${myName.slice(0, 24)} revealed category: ${cat?.label || currentItem.categoryId}`;
      } else if (hintType === 'first_letter') {
        if (m.hintFirstLetterShown) throw new Error('First letter hint is already shown.');
        nextFirstShown = true;
        label = `${myName.slice(0, 24)} revealed the first-letter pattern`;
      } else if (hintType === 'remove_options') {
        if (!m.multipleChoice) throw new Error('50/50 hint requires Multiple-Choice mode.');
        if (m.eliminatedOptionIndexes.length >= 2) {
          throw new Error('Wrong options were already removed.');
        }
        const opts = getMultipleChoiceOptions(currentItem, `${m.matchId}_${m.roundIndex}`);
        nextElim = pickEliminatedOptionIndexes(opts, currentItem.answer, m.eliminatedOptionIndexes);
        label = `${myName.slice(0, 24)} removed 2 wrong choices`;
      }

      tx.update(ref, {
        hintsUsed: m.hintsUsed + 1,
        revealedTiles: nextRevealed,
        hintCategoryShown: nextCatShown,
        hintFirstLetterShown: nextFirstShown,
        eliminatedOptionIndexes: nextElim,
        lastActionLabel: label.slice(0, 140),
        revision: m.revision + 1,
        updatedByUid: myUid,
        updatedAt: serverTimestamp(),
      });
    });
    return { ok: true };
  } catch (err) {
    return { ok: false, reason: err instanceof Error ? err.message : 'Unable to use hint.' };
  }
}

/**
 * Atomically submits and validates a guess, awards deterministic verified points on
 * match, records an immutable guess log entry, and transitions turn or round cleanly.
 */
export async function submitPictureRevealGuess(params: {
  roomId: string;
  myUid: string;
  myName: string;
  guessText: string;
}): Promise<{ ok: boolean; correct?: boolean; pointsAwarded?: number; reason?: string }> {
  const { roomId, myUid, myName, guessText } = params;
  const cleaned = guessText.trim().slice(0, 80);
  if (!cleaned) return { ok: false, reason: 'Please enter a guess.' };

  const ref = matchDocRef(roomId);
  const guessDocRef = doc(guessesColRef(roomId));

  try {
    let outcomeCorrect = false;
    let outcomePoints = 0;

    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) throw new Error('Match not found.');
      const m = snap.data() as PictureRevealMatchDoc;
      if (m.status !== 'playing') throw new Error('Round is already finished.');
      if (m.mode === 'battle' && m.turnUid !== myUid) {
        throw new Error('Wait for your turn to submit a guess.');
      }

      const diff = getPictureRevealDifficulty(m.difficulty);
      const item = getPictureRevealItem(m.roundItemIds[m.roundIndex]);
      const correct = isGuessCorrect(cleaned, item);
      const nowMs = Date.now();
      const responseSec = Math.max(1, Math.floor((nowMs - (m.roundStartedAtMs || nowMs)) / 1000));

      outcomeCorrect = correct;

      const nextScores = { ...m.playerScores };
      const nextCorrectMap = { ...m.playerCorrectCount };
      let nextTeamScore = m.teamScore;
      let pointsAwarded = 0;

      if (correct) {
        pointsAwarded = computePictureRevealPoints({
          difficulty: m.difficulty,
          totalTiles: m.totalTiles,
          revealedCount: m.revealedTiles.length,
          attemptsRemaining: m.attemptsRemaining,
          responseSec,
          hintsUsed: m.hintsUsed,
        });
        outcomePoints = pointsAwarded;
        nextScores[myUid] = Math.min(100_000, (nextScores[myUid] || 0) + pointsAwarded);
        nextCorrectMap[myUid] = (nextCorrectMap[myUid] || 0) + 1;
        nextTeamScore = Math.min(100_000, m.teamScore + pointsAwarded);

        const isLastRound = m.roundIndex + 1 >= m.roundCount;
        const allTileIndices = Array.from({ length: m.totalTiles }, (_, i) => i);
        const winnerUid = isLastRound
          ? m.mode === 'coop'
            ? 'team_coop'
            : determinePictureRevealWinner({
                playerUids: m.turnOrder,
                playerScores: nextScores,
                playerCorrectCount: nextCorrectMap,
                playerTilesRevealed: m.playerTilesRevealed,
              })
          : '';

        tx.update(ref, {
          status: isLastRound ? 'completed' : 'round_summary',
          revealedTiles: allTileIndices,
          playerScores: nextScores,
          playerCorrectCount: nextCorrectMap,
          teamScore: nextTeamScore,
          lastRoundWinnerUid: myUid,
          lastRoundPoints: pointsAwarded,
          lastRoundOutcome: 'guessed',
          lastActionLabel: `${myName.slice(0, 24)} guessed "${item.answer}" (+${pointsAwarded} pts)!`.slice(
            0,
            140,
          ),
          winnerUid,
          revision: m.revision + 1,
          updatedByUid: myUid,
          updatedAt: serverTimestamp(),
        });
      } else {
        // Incorrect guess: consume an attempt, apply difficulty score penalty (battle), advance turn
        const nextAttempts = Math.max(0, m.attemptsRemaining - 1);
        if (m.mode === 'battle') {
          nextScores[myUid] = Math.max(0, (nextScores[myUid] || 0) - diff.wrongGuessPenalty);
        } else {
          nextTeamScore = Math.max(0, m.teamScore - Math.round(diff.wrongGuessPenalty / 2));
        }

        const exhausted = nextAttempts <= 0;
        const nextTurnIdx = (m.turnIndex + 1) % m.turnOrder.length;
        const nextTurnUid = m.turnOrder[nextTurnIdx] || m.turnUid;
        const isLastRound = m.roundIndex + 1 >= m.roundCount;

        if (exhausted) {
          const allTileIndices = Array.from({ length: m.totalTiles }, (_, i) => i);
          const winnerUid = isLastRound
            ? m.mode === 'coop'
              ? 'team_coop'
              : determinePictureRevealWinner({
                  playerUids: m.turnOrder,
                  playerScores: nextScores,
                  playerCorrectCount: nextCorrectMap,
                  playerTilesRevealed: m.playerTilesRevealed,
                })
            : '';

          tx.update(ref, {
            status: isLastRound ? 'completed' : 'round_summary',
            attemptsRemaining: 0,
            revealedTiles: allTileIndices,
            playerScores: nextScores,
            teamScore: nextTeamScore,
            lastRoundWinnerUid: '',
            lastRoundPoints: 0,
            lastRoundOutcome: 'exhausted',
            lastActionLabel: `Out of attempts! The picture was "${item.answer}".`.slice(0, 140),
            winnerUid,
            revision: m.revision + 1,
            updatedByUid: myUid,
            updatedAt: serverTimestamp(),
          });
        } else {
          tx.update(ref, {
            status: 'playing',
            attemptsRemaining: nextAttempts,
            turnIndex: m.mode === 'battle' ? nextTurnIdx : m.turnIndex,
            turnUid: m.mode === 'battle' ? nextTurnUid : m.turnUid,
            turnHasRevealed: false,
            turnStartedAtMs: nowMs,
            playerScores: nextScores,
            teamScore: nextTeamScore,
            lastActionLabel: `${myName.slice(0, 24)} guessed "${cleaned}" — not quite!`.slice(0, 140),
            revision: m.revision + 1,
            updatedByUid: myUid,
            updatedAt: serverTimestamp(),
          });
        }
      }

      const guessEntry: Omit<PictureRevealGuessDoc, 'id' | 'createdAt'> = {
        matchId: m.matchId,
        roundIndex: m.roundIndex,
        uid: myUid,
        displayName: myName.trim().slice(0, 60) || 'Player',
        guessText: cleaned,
        isCorrect: correct,
        revealedCount: m.revealedTiles.length,
        pointsAwarded: correct ? pointsAwarded : 0,
      };
      tx.set(guessDocRef, {
        ...guessEntry,
        createdAt: serverTimestamp(),
      });
    });

    return { ok: true, correct: outcomeCorrect, pointsAwarded: outcomePoints };
  } catch (err) {
    return { ok: false, reason: err instanceof Error ? err.message : 'Unable to submit guess.' };
  }
}

/**
 * Ends the active player's turn (after revealing a tile) or advances a stalled timed-out turn.
 */
export async function advanceBattleTurn(params: {
  roomId: string;
  myUid: string;
  myName: string;
  isTimeout?: boolean;
}): Promise<void> {
  const { roomId, myUid, myName, isTimeout = false } = params;
  const ref = matchDocRef(roomId);
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) return;
      const m = snap.data() as PictureRevealMatchDoc;
      if (m.status !== 'playing' || m.mode !== 'battle') return;
      if (!isTimeout && m.turnUid !== myUid) return;

      const nextTurnIdx = (m.turnIndex + 1) % m.turnOrder.length;
      const nextTurnUid = m.turnOrder[nextTurnIdx] || m.turnUid;
      tx.update(ref, {
        turnIndex: nextTurnIdx,
        turnUid: nextTurnUid,
        turnHasRevealed: false,
        turnStartedAtMs: Date.now(),
        lastActionLabel: (isTimeout
          ? 'Turn timer expired — moving to next player.'
          : `${myName.slice(0, 24)} passed the turn.`
        ).slice(0, 140),
        revision: m.revision + 1,
        updatedByUid: myUid,
        updatedAt: serverTimestamp(),
      });
    });
  } catch {
    // Ignore benign race if another client already advanced the turn
  }
}

/**
 * Advances from `round_summary` to the next picture round (or completes match if final).
 */
export async function advanceToNextPictureRound(params: {
  roomId: string;
  myUid: string;
}): Promise<void> {
  const { roomId, myUid } = params;
  const ref = matchDocRef(roomId);
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) return;
      const m = snap.data() as PictureRevealMatchDoc;
      if (m.status !== 'round_summary') return;

      const nextRoundIdx = m.roundIndex + 1;
      if (nextRoundIdx >= m.roundCount) {
        const winnerUid =
          m.mode === 'coop'
            ? 'team_coop'
            : determinePictureRevealWinner({
                playerUids: m.turnOrder,
                playerScores: m.playerScores,
                playerCorrectCount: m.playerCorrectCount,
                playerTilesRevealed: m.playerTilesRevealed,
              });
        tx.update(ref, {
          status: 'completed',
          winnerUid,
          lastActionLabel: 'Match complete!',
          revision: m.revision + 1,
          updatedByUid: myUid,
          updatedAt: serverTimestamp(),
        });
        return;
      }

      const diff = getPictureRevealDifficulty(m.difficulty);
      const nextTurnIdx = nextRoundIdx % m.turnOrder.length;
      const nowMs = Date.now();

      tx.update(ref, {
        status: 'playing',
        roundIndex: nextRoundIdx,
        revealedTiles: [],
        turnIndex: nextTurnIdx,
        turnUid: m.turnOrder[nextTurnIdx] || m.turnOrder[0],
        turnHasRevealed: false,
        turnStartedAtMs: nowMs,
        roundStartedAtMs: nowMs,
        attemptsRemaining: diff.maxAttempts,
        hintsUsed: 0,
        hintCategoryShown: false,
        hintFirstLetterShown: false,
        eliminatedOptionIndexes: [],
        lastRoundWinnerUid: '',
        lastRoundPoints: 0,
        lastRoundOutcome: 'none',
        lastActionLabel: `Round ${nextRoundIdx + 1} of ${m.roundCount} — uncover a tile!`,
        winnerUid: '',
        revision: m.revision + 1,
        updatedByUid: myUid,
        updatedAt: serverTimestamp(),
      });
    });
  } catch {
    // Ignore benign concurrent advance race
  }
}
