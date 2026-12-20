/**
 * Pure, dependency-free Wooden Puzzle rules engine.
 * Compatible with Vite browser builds, Node, and Bun unit tests.
 *
 * Security / Fairness Notice:
 * - Client-side validation guarantees consistent UX and guards against invalid/duplicate
 *   moves inside Firestore transactions.
 * - Because there is no dedicated server/Cloud Function authoritative scorer yet,
 *   all scores computed here are PROVISIONAL and MUST NOT grant permanent wallet points.
 */

import {
  buildTurnOrder,
  computeNextTurn,
  createSeededRng,
  normalizeSeed,
} from '../../core/gameUtils';
import type { BrainGameMode, BrainTeamId } from '../../GameTypesExports';
import {
  getWoodenPuzzleDefaultItem,
  getWoodenPuzzleDims,
  getWoodenPuzzleItemById,
} from './woodenPuzzleCatalog';
import type {
  WoodenPuzzleBoardDoc,
  WoodenPuzzleCategoryId,
  WoodenPuzzleMoveResult,
  WoodenPuzzlePlayerSummary,
  WoodenPuzzlePlayStyle,
  WoodenPuzzleSize,
  WoodenPuzzleTeamSummary,
} from './woodenPuzzleTypes';

export const WOODEN_PUZZLE_RULES = {
  PREVIEW_DURATION_MS: 4_500,
  LOCK_POINTS_PER_TILE: 100,
  MIN_TIME_LIMIT_SEC: 60,
  MAX_TIME_LIMIT_SEC: 900,
  MAX_REVISION: 1_000_000,
} as const;

export function isValidWoodenPuzzleSize(value: unknown): value is WoodenPuzzleSize {
  return value === 16 || value === 24 || value === 30;
}

export function isValidWoodenPuzzleCategory(value: unknown): value is WoodenPuzzleCategoryId {
  return (
    value === 'pictures' ||
    value === 'numbers' ||
    value === 'alphabet' ||
    value === 'shapes' ||
    value === 'diagrams'
  );
}

export function sanitizeWoodenPuzzleTimeLimit(size: WoodenPuzzleSize, raw?: number): number {
  const dims = getWoodenPuzzleDims(size);
  const candidate = Number.isFinite(raw) ? Math.round(raw as number) : dims.recommendedSeconds;
  return Math.max(
    WOODEN_PUZZLE_RULES.MIN_TIME_LIMIT_SEC,
    Math.min(WOODEN_PUZZLE_RULES.MAX_TIME_LIMIT_SEC, candidate),
  );
}

/**
 * Generates a deterministic derangement (no tile starts already in its solved slot)
 * using the session seed so all 2–4 players receive the exact same starting board.
 */
export function createShuffledPuzzleSlots(size: WoodenPuzzleSize, seed: number): number[] {
  const rng = createSeededRng(normalizeSeed(seed));
  const slots = Array.from({ length: size }, (_, i) => i);

  // Fisher-Yates shuffle
  for (let i = size - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [slots[i], slots[j]] = [slots[j], slots[i]];
  }

  // Convert any fixed points (tile === slot) into swaps so 0 pieces start pre-locked
  for (let i = 0; i < size; i += 1) {
    if (slots[i] === i) {
      const swapWith = (i + 1 + Math.floor(rng() * (size - 1))) % size;
      [slots[i], slots[swapWith]] = [slots[swapWith], slots[i]];
    }
  }

  return slots;
}

export function isValidPuzzleSlotsPermutation(slots: readonly number[], size: WoodenPuzzleSize): boolean {
  if (!Array.isArray(slots) || slots.length !== size) return false;
  const seen = new Set<number>();
  for (const tileId of slots) {
    if (!Number.isInteger(tileId) || tileId < 0 || tileId >= size || seen.has(tileId)) {
      return false;
    }
    seen.add(tileId);
  }
  return seen.size === size;
}

export function countLockedPuzzlePieces(
  slots: readonly number[],
  lockedBySlot: Readonly<Record<string, string>>,
): number {
  let count = 0;
  for (let i = 0; i < slots.length; i += 1) {
    if (slots[i] === i && Boolean(lockedBySlot[String(i)])) {
      count += 1;
    }
  }
  return count;
}

export function isPuzzleBoardSolved(slots: readonly number[]): boolean {
  for (let i = 0; i < slots.length; i += 1) {
    if (slots[i] !== i) return false;
  }
  return slots.length > 0;
}

export function createInitialWoodenPuzzleBoard(params: {
  sessionId: string;
  roomId: string;
  puzzleSize: WoodenPuzzleSize;
  categoryId: WoodenPuzzleCategoryId;
  itemId: string;
  playStyle: WoodenPuzzlePlayStyle;
  mode: BrainGameMode;
  playerUids: readonly string[];
  teamAssignments: Record<string, BrainTeamId>;
  seed: number;
  timeLimitSec?: number;
  startedAtMs?: number;
}): WoodenPuzzleBoardDoc {
  const safeSize: WoodenPuzzleSize = isValidWoodenPuzzleSize(params.puzzleSize)
    ? params.puzzleSize
    : 16;
  const safeCategory: WoodenPuzzleCategoryId = isValidWoodenPuzzleCategory(params.categoryId)
    ? params.categoryId
    : 'pictures';
  const matchedItem = getWoodenPuzzleItemById(params.itemId);
  const safeItem =
    matchedItem && matchedItem.categoryId === safeCategory
      ? matchedItem
      : getWoodenPuzzleDefaultItem(safeCategory);
  const dims = getWoodenPuzzleDims(safeSize);
  const safeSeed = normalizeSeed(params.seed);
  const slots = createShuffledPuzzleSlots(safeSize, safeSeed);
  const turnOrder = buildTurnOrder(params.playerUids, params.mode, params.teamAssignments, safeSeed);
  const startedAtMs = params.startedAtMs ?? Date.now();
  const timeLimitSec = sanitizeWoodenPuzzleTimeLimit(safeSize, params.timeLimitSec);
  const previewEndsAtMs = startedAtMs + WOODEN_PUZZLE_RULES.PREVIEW_DURATION_MS;
  const matchEndsAtMs = previewEndsAtMs + timeLimitSec * 1000;

  return {
    boardId: 'main',
    sessionId: params.sessionId,
    roomId: params.roomId,
    puzzleSize: safeSize,
    cols: dims.cols,
    rows: dims.rows,
    categoryId: safeCategory,
    itemId: safeItem.id,
    playStyle: params.playStyle === 'turn_based' ? 'turn_based' : 'speed_battle',
    status: 'preview',
    seed: safeSeed,
    slots,
    lockedBySlot: {},
    placedCount: 0,
    movesCount: 0,
    lastMoveFromSlot: -1,
    lastMoveToSlot: -1,
    lastMoveByUid: '',
    lastActionId: 'init',
    activeTurnUid: turnOrder[0] || params.playerUids[0] || '',
    turnOrder,
    turnIndex: 0,
    previewEndsAtMs,
    matchEndsAtMs,
    startedAtMs,
    completedAtMs: 0,
    winnerUid: '',
    winnerTeam: '',
    isDraw: false,
    revision: 1,
  };
}

/**
 * Computes player standings accurately from `lockedBySlot` (each tile counted exactly once!).
 */
export function calculateWoodenPuzzleSummaries(params: {
  board: Pick<WoodenPuzzleBoardDoc, 'puzzleSize' | 'lockedBySlot'>;
  playerUids: readonly string[];
  teamAssignments: Readonly<Record<string, BrainTeamId>>;
}): WoodenPuzzlePlayerSummary[] {
  const counts = new Map<string, number>();
  for (const uid of params.playerUids) {
    counts.set(uid, 0);
  }
  for (const [slotKey, ownerUid] of Object.entries(params.board.lockedBySlot)) {
    const idx = Number(slotKey);
    if (!Number.isInteger(idx) || idx < 0 || idx >= params.board.puzzleSize) continue;
    counts.set(ownerUid, (counts.get(ownerUid) || 0) + 1);
  }

  const total = Math.max(1, params.board.puzzleSize);
  const rows = params.playerUids.map((uid) => {
    const lockedPieces = counts.get(uid) || 0;
    return {
      uid,
      team: params.teamAssignments[uid] || 'solo',
      lockedPieces,
      provisionalPoints: lockedPieces * WOODEN_PUZZLE_RULES.LOCK_POINTS_PER_TILE,
      progressPct: Math.round((lockedPieces / total) * 100),
      rank: 1,
      isWinner: false,
    };
  });

  rows.sort((a, b) => b.lockedPieces - a.lockedPieces || a.uid.localeCompare(b.uid));
  const top = rows[0]?.lockedPieces ?? 0;
  let currentRank = 1;
  return rows.map((row, i) => {
    if (i > 0 && row.lockedPieces < rows[i - 1].lockedPieces) {
      currentRank = i + 1;
    }
    return {
      ...row,
      rank: currentRank,
      isWinner: rows.length > 0 && row.lockedPieces === top && top > 0,
    };
  });
}

export function calculateWoodenPuzzleTeamSummaries(
  playerSummaries: readonly WoodenPuzzlePlayerSummary[],
): WoodenPuzzleTeamSummary[] {
  const alphaMembers: string[] = [];
  const betaMembers: string[] = [];
  let alphaPieces = 0;
  let betaPieces = 0;

  for (const p of playerSummaries) {
    if (p.team === 'alpha') {
      alphaMembers.push(p.uid);
      alphaPieces += p.lockedPieces;
    } else if (p.team === 'beta') {
      betaMembers.push(p.uid);
      betaPieces += p.lockedPieces;
    }
  }

  return [
    {
      team: 'alpha',
      lockedPieces: alphaPieces,
      provisionalPoints: alphaPieces * WOODEN_PUZZLE_RULES.LOCK_POINTS_PER_TILE,
      memberUids: alphaMembers,
      isWinner: alphaPieces > 0 && alphaPieces > betaPieces,
    },
    {
      team: 'beta',
      lockedPieces: betaPieces,
      provisionalPoints: betaPieces * WOODEN_PUZZLE_RULES.LOCK_POINTS_PER_TILE,
      memberUids: betaMembers,
      isWinner: betaPieces > 0 && betaPieces > alphaPieces,
    },
  ];
}

export function determineWoodenPuzzleWinner(params: {
  board: Pick<WoodenPuzzleBoardDoc, 'puzzleSize' | 'lockedBySlot'>;
  mode: BrainGameMode;
  playerUids: readonly string[];
  teamAssignments: Readonly<Record<string, BrainTeamId>>;
}): { winnerUid: string; winnerTeam: BrainTeamId | ''; isDraw: boolean } {
  const playerSummaries = calculateWoodenPuzzleSummaries({
    board: params.board,
    playerUids: params.playerUids,
    teamAssignments: params.teamAssignments,
  });

  if (params.mode === '2v2') {
    const teams = calculateWoodenPuzzleTeamSummaries(playerSummaries);
    const alpha = teams[0].lockedPieces;
    const beta = teams[1].lockedPieces;
    if (alpha === beta) {
      return { winnerUid: '', winnerTeam: '', isDraw: true };
    }
    const winnerTeam: BrainTeamId = alpha > beta ? 'alpha' : 'beta';
    const topPlayer = playerSummaries.find((p) => p.team === winnerTeam);
    return {
      winnerUid: topPlayer?.uid || '',
      winnerTeam,
      isDraw: false,
    };
  }

  const topScore = playerSummaries[0]?.lockedPieces ?? 0;
  const topPlayers = playerSummaries.filter((p) => p.lockedPieces === topScore);
  if (topScore === 0 || topPlayers.length > 1) {
    return { winnerUid: '', winnerTeam: '', isDraw: true };
  }
  return {
    winnerUid: topPlayers[0].uid,
    winnerTeam: '',
    isDraw: false,
  };
}

/**
 * Validates and applies a single tile swap move deterministically.
 * Prevents:
 * - Moves before preview ends or after solve/expiry
 * - Out-of-bounds or identical slot swaps
 * - Moving already-locked tiles
 * - Out-of-turn moves in turn_based mode
 * - Duplicate action IDs and stale revision conflicts
 * - Double scoring for the same tile slot
 */
export function applyWoodenPuzzleSwap(params: {
  board: WoodenPuzzleBoardDoc;
  actorUid: string;
  fromSlot: number;
  toSlot: number;
  actionId: string;
  expectedRevision: number;
  mode: BrainGameMode;
  playerUids: readonly string[];
  teamAssignments: Readonly<Record<string, BrainTeamId>>;
  nowMs?: number;
}): WoodenPuzzleMoveResult {
  const { board, actorUid, fromSlot, toSlot, actionId, expectedRevision } = params;
  const nowMs = params.nowMs ?? Date.now();

  if (!params.playerUids.includes(actorUid)) {
    return { ok: false, invalid: true, reason: 'Only session players can move puzzle tiles.' };
  }
  if (!actionId || typeof actionId !== 'string') {
    return { ok: false, invalid: true, reason: 'Missing action identifier.' };
  }
  if (board.lastActionId === actionId) {
    return { ok: true, duplicate: true, nextBoard: board, pointsDelta: 0 };
  }
  if (board.status === 'solved' || board.status === 'expired') {
    return { ok: false, invalid: true, reason: 'This puzzle match has already ended.' };
  }
  if (nowMs < board.previewEndsAtMs) {
    return { ok: false, invalid: true, reason: 'Memorize preview is still active.' };
  }
  if (nowMs >= board.matchEndsAtMs) {
    return { ok: false, invalid: true, reason: 'Time limit has expired.' };
  }
  if (board.revision !== expectedRevision) {
    return {
      ok: false,
      conflict: true,
      reason: `Board updated by another player (expected rev ${expectedRevision}, got ${board.revision}).`,
    };
  }
  if (board.playStyle === 'turn_based' && board.activeTurnUid !== actorUid) {
    return { ok: false, invalid: true, reason: 'Wait for your turn to move a tile.' };
  }
  if (
    !Number.isInteger(fromSlot) ||
    !Number.isInteger(toSlot) ||
    fromSlot < 0 ||
    toSlot < 0 ||
    fromSlot >= board.puzzleSize ||
    toSlot >= board.puzzleSize
  ) {
    return { ok: false, invalid: true, reason: 'Tile position is out of bounds.' };
  }
  if (fromSlot === toSlot) {
    return { ok: false, invalid: true, reason: 'Choose two different tiles to swap.' };
  }
  if (board.lockedBySlot[String(fromSlot)] || board.lockedBySlot[String(toSlot)]) {
    return { ok: false, invalid: true, reason: 'Locked pieces are already in their correct home.' };
  }

  const nextSlots = [...board.slots];
  const temp = nextSlots[fromSlot];
  nextSlots[fromSlot] = nextSlots[toSlot];
  nextSlots[toSlot] = temp;

  const nextLocked: Record<string, string> = { ...board.lockedBySlot };
  const newlyLocked: number[] = [];

  if (nextSlots[fromSlot] === fromSlot && !nextLocked[String(fromSlot)]) {
    nextLocked[String(fromSlot)] = actorUid;
    newlyLocked.push(fromSlot);
  }
  if (nextSlots[toSlot] === toSlot && !nextLocked[String(toSlot)]) {
    nextLocked[String(toSlot)] = actorUid;
    newlyLocked.push(toSlot);
  }

  const placedCount = countLockedPuzzlePieces(nextSlots, nextLocked);
  const solved = isPuzzleBoardSolved(nextSlots) && placedCount === board.puzzleSize;
  const pointsDelta = newlyLocked.length * WOODEN_PUZZLE_RULES.LOCK_POINTS_PER_TILE;

  // Turn rotation only in turn_based mode (keep active turn order filtered to current players)
  const validTurnOrder = board.turnOrder.filter((uid) => params.playerUids.includes(uid));
  const currentTurnIdx = Math.max(0, validTurnOrder.indexOf(board.activeTurnUid));
  const nextTurn =
    board.playStyle === 'turn_based' && !solved && validTurnOrder.length > 0
      ? computeNextTurn(validTurnOrder, currentTurnIdx, 1, 1)
      : {
          nextTurnIndex: currentTurnIdx,
          nextTurnUid: board.activeTurnUid,
        };

  const outcome = solved
    ? determineWoodenPuzzleWinner({
        board: { puzzleSize: board.puzzleSize, lockedBySlot: nextLocked },
        mode: params.mode,
        playerUids: params.playerUids,
        teamAssignments: params.teamAssignments,
      })
    : { winnerUid: '', winnerTeam: '' as const, isDraw: false };

  const nextBoard: WoodenPuzzleBoardDoc = {
    ...board,
    status: solved ? 'solved' : 'active',
    slots: nextSlots,
    lockedBySlot: nextLocked,
    placedCount,
    movesCount: board.movesCount + 1,
    lastMoveFromSlot: fromSlot,
    lastMoveToSlot: toSlot,
    lastMoveByUid: actorUid,
    lastActionId: actionId,
    turnOrder: validTurnOrder,
    turnIndex: nextTurn.nextTurnIndex,
    activeTurnUid: nextTurn.nextTurnUid,
    completedAtMs: solved ? nowMs : 0,
    winnerUid: outcome.winnerUid,
    winnerTeam: outcome.winnerTeam,
    isDraw: outcome.isDraw,
    revision: board.revision + 1,
  };

  return {
    ok: true,
    lockedSlotIndices: newlyLocked,
    pointsDelta,
    solved,
    nextBoard,
  };
}

export function expireWoodenPuzzleBoardState(params: {
  board: WoodenPuzzleBoardDoc;
  mode: BrainGameMode;
  playerUids: readonly string[];
  teamAssignments: Readonly<Record<string, BrainTeamId>>;
  nowMs?: number;
}): { ok: boolean; reason?: string; nextBoard?: WoodenPuzzleBoardDoc } {
  const { board } = params;
  const nowMs = params.nowMs ?? Date.now();
  if (board.status === 'solved' || board.status === 'expired') {
    return { ok: false, reason: 'Board already finalized.' };
  }
  if (nowMs < board.matchEndsAtMs) {
    return { ok: false, reason: 'Match timer has not expired yet.' };
  }

  const outcome = determineWoodenPuzzleWinner({
    board,
    mode: params.mode,
    playerUids: params.playerUids,
    teamAssignments: params.teamAssignments,
  });

  return {
    ok: true,
    nextBoard: {
      ...board,
      status: 'expired',
      completedAtMs: nowMs,
      winnerUid: outcome.winnerUid,
      winnerTeam: outcome.winnerTeam,
      isDraw: outcome.isDraw,
      revision: board.revision + 1,
    },
  };
}
