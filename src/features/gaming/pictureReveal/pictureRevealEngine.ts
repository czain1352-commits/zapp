import { PictureRevealDifficultyId } from '../../../models/types';
import {
  PICTURE_REVEAL_ITEMS,
  PictureRevealItem,
} from './pictureRevealCatalog';

export interface PictureRevealDifficultyConfig {
  id: PictureRevealDifficultyId;
  label: string;
  gridCols: number;
  gridRows: number;
  totalTiles: number;
  maxAttempts: number;
  maxHints: number;
  turnSeconds: number;
  roundCount: number;
  scoreMultiplier: number;
  wrongGuessPenalty: number;
  tagline: string;
}

export const PICTURE_REVEAL_DIFFICULTIES: readonly PictureRevealDifficultyConfig[] = [
  {
    id: 'easy',
    label: 'Easy',
    gridCols: 3,
    gridRows: 3,
    totalTiles: 9,
    maxAttempts: 5,
    maxHints: 3,
    turnSeconds: 45,
    roundCount: 5,
    scoreMultiplier: 1.0,
    wrongGuessPenalty: 35,
    tagline: '3×3 large tiles · 5 attempts · 3 hints',
  },
  {
    id: 'normal',
    label: 'Normal',
    gridCols: 4,
    gridRows: 4,
    totalTiles: 16,
    maxAttempts: 4,
    maxHints: 3,
    turnSeconds: 35,
    roundCount: 5,
    scoreMultiplier: 1.35,
    wrongGuessPenalty: 50,
    tagline: '4×4 balanced grid · 4 attempts · 3 hints',
  },
  {
    id: 'hard',
    label: 'Hard',
    gridCols: 5,
    gridRows: 5,
    totalTiles: 25,
    maxAttempts: 3,
    maxHints: 2,
    turnSeconds: 25,
    roundCount: 6,
    scoreMultiplier: 1.8,
    wrongGuessPenalty: 70,
    tagline: '5×5 smaller reveals · 3 attempts · 2 hints',
  },
  {
    id: 'expert',
    label: 'Expert',
    gridCols: 6,
    gridRows: 6,
    totalTiles: 36,
    maxAttempts: 2,
    maxHints: 1,
    turnSeconds: 20,
    roundCount: 6,
    scoreMultiplier: 2.4,
    wrongGuessPenalty: 90,
    tagline: '6×6 precision tiles · 2 attempts · 1 hint',
  },
] as const;

export type PictureRevealHintType =
  | 'reveal_tile'
  | 'show_category'
  | 'first_letter'
  | 'remove_options';

export const PICTURE_REVEAL_HINT_COSTS: Record<PictureRevealHintType, number> = {
  reveal_tile: 120,
  show_category: 80,
  first_letter: 100,
  remove_options: 140,
};

export const MAX_ROUND_POINTS = 3000;

export function getPictureRevealDifficulty(
  id: PictureRevealDifficultyId,
): PictureRevealDifficultyConfig {
  return (
    PICTURE_REVEAL_DIFFICULTIES.find((d) => d.id === id) ||
    PICTURE_REVEAL_DIFFICULTIES[1]
  );
}

function seededRand(seed: number): () => number {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Selects a unique, deterministic list of puzzle item IDs for a match.
 * On Hard/Expert difficulties, prioritizes trickier items first before mixing in the rest.
 */
export function selectRoundItemIds(params: {
  categoryFilter: string;
  difficulty: PictureRevealDifficultyId;
  roundCount: number;
  seed: number;
}): string[] {
  const { categoryFilter, difficulty, roundCount, seed } = params;
  const rand = seededRand(seed);

  const pool =
    categoryFilter === 'all'
      ? [...PICTURE_REVEAL_ITEMS]
      : PICTURE_REVEAL_ITEMS.filter((i) => i.categoryId === categoryFilter);

  const source = pool.length > 0 ? pool : [...PICTURE_REVEAL_ITEMS];

  // Deterministic Fisher-Yates shuffle
  const shuffled = [...source];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }

  // On Hard/Expert, bias harder-tier subjects to appear first
  if (difficulty === 'expert' || difficulty === 'hard') {
    const rankWeight = (t: PictureRevealDifficultyId) =>
      t === 'expert' ? 0 : t === 'hard' ? 1 : t === 'normal' ? 2 : 3;
    shuffled.sort((a, b) => rankWeight(a.tier) - rankWeight(b.tier));
  }

  const desired = Math.max(1, Math.min(roundCount, shuffled.length));
  return shuffled.slice(0, desired).map((item) => item.id);
}

export function normalizeGuessText(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\b(a|an|the)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const dp: number[] = Array.from({ length: n + 1 }, (_, i) => i);
  for (let i = 1; i <= m; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= n; j++) {
      const temp = dp[j];
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + cost);
      prev = temp;
    }
  }
  return dp[n];
}

/**
 * Validates a player's text or multiple-choice guess against the canonical answer
 * and accepted aliases (allowing a 1-character typo on answers >= 5 chars).
 */
export function isGuessCorrect(rawGuess: string, item: PictureRevealItem): boolean {
  const normalized = normalizeGuessText(rawGuess);
  if (!normalized) return false;

  const candidates = [item.answer, ...item.acceptedAliases].map(normalizeGuessText);
  for (const target of candidates) {
    if (!target) continue;
    if (normalized === target) return true;
    if (target.length >= 5 && Math.abs(normalized.length - target.length) <= 1) {
      if (levenshtein(normalized, target) <= 1) return true;
    }
  }
  return false;
}

/**
 * Produces a masked first-letter hint like "T _ _   M _ _ _ _"
 */
export function buildFirstLetterHint(answer: string): string {
  return answer
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => {
      const first = word[0].toUpperCase();
      const rest = word
        .slice(1)
        .split('')
        .map(() => '_')
        .join(' ');
      return rest ? `${first} ${rest}` : first;
    })
    .join('   ');
}

/**
 * Deterministically shuffles the 4 multiple-choice options (1 correct + 3 distractors)
 * so every multiplayer participant sees identical option indices (critical for 50/50 hint sync!).
 */
export function getMultipleChoiceOptions(
  item: PictureRevealItem,
  seedStr: string,
): string[] {
  let hash = 2166136261;
  for (let i = 0; i < seedStr.length; i++) {
    hash ^= seedStr.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const rand = seededRand(hash >>> 0);
  const opts = [item.answer, ...item.distractors];
  for (let i = opts.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [opts[i], opts[j]] = [opts[j], opts[i]];
  }
  return opts;
}

/**
 * Picks up to 2 incorrect option indices to eliminate for the 50/50 hint.
 */
export function pickEliminatedOptionIndexes(
  options: readonly string[],
  correctAnswer: string,
  alreadyEliminated: readonly number[],
): number[] {
  const wrongIndices = options
    .map((opt, idx) => ({ opt, idx }))
    .filter((entry) => entry.opt !== correctAnswer && !alreadyEliminated.includes(entry.idx))
    .map((entry) => entry.idx);
  return Array.from(new Set([...alreadyEliminated, ...wrongIndices.slice(0, 2)])).slice(0, 2);
}

/**
 * Picks an unrevealed tile near the visual center of the board for the Bonus Reveal Hint.
 */
export function pickHelpfulUnrevealedTile(
  gridCols: number,
  gridRows: number,
  revealedTiles: readonly number[],
): number | null {
  const revealedSet = new Set(revealedTiles);
  const total = gridCols * gridRows;
  const cx = (gridCols - 1) / 2;
  const cy = (gridRows - 1) / 2;

  let bestTile: number | null = null;
  let bestDist = Infinity;

  for (let idx = 0; idx < total; idx++) {
    if (revealedSet.has(idx)) continue;
    const r = Math.floor(idx / gridCols);
    const c = idx % gridCols;
    const d = Math.hypot(c - cx, r - cy);
    if (d < bestDist) {
      bestDist = d;
      bestTile = idx;
    }
  }
  return bestTile;
}

/**
 * Authoritative deterministic round scoring formula:
 * - Strongly rewards guessing with FEWER revealed tiles!
 * - Rewards remaining attempts, faster response speed, and higher difficulty.
 * - Clearly deducts hint costs and stays strictly inside Firestore rule bounds (0..3000).
 */
export function computePictureRevealPoints(params: {
  difficulty: PictureRevealDifficultyId;
  totalTiles: number;
  revealedCount: number;
  attemptsRemaining: number;
  responseSec: number;
  hintsUsed: number;
}): number {
  const cfg = getPictureRevealDifficulty(params.difficulty);
  const safeTotal = Math.max(1, params.totalTiles);
  const safeRevealed = Math.max(0, Math.min(safeTotal, params.revealedCount));
  const unrevealedRatio = Math.max(0, (safeTotal - safeRevealed) / safeTotal);

  // Base reward scales strongly with unrevealed fraction (guessing at 1 tile >> guessing at 8 tiles)
  const basePoints = 320 + Math.round(780 * unrevealedRatio);
  const attemptBonus = Math.max(0, params.attemptsRemaining) * 55;
  const speedRatio = Math.max(0, Math.min(1, (60 - Math.max(1, params.responseSec)) / 60));
  const speedBonus = Math.round(180 * speedRatio);
  const hintDeduction = Math.max(0, params.hintsUsed) * 100;

  const scaled = Math.round((basePoints + attemptBonus + speedBonus) * cfg.scoreMultiplier) - hintDeduction;
  return Math.max(100, Math.min(MAX_ROUND_POINTS, scaled));
}

export interface PictureRevealStanding {
  uid: string;
  score: number;
  correctCount: number;
  tilesRevealed: number;
  rank: number;
}

export function rankPictureRevealPlayers(params: {
  playerUids: readonly string[];
  playerScores: Record<string, number>;
  playerCorrectCount: Record<string, number>;
  playerTilesRevealed: Record<string, number>;
}): PictureRevealStanding[] {
  const sorted = [...params.playerUids].sort((a, b) => {
    const scoreDiff = (params.playerScores[b] || 0) - (params.playerScores[a] || 0);
    if (scoreDiff !== 0) return scoreDiff;
    const correctDiff = (params.playerCorrectCount[b] || 0) - (params.playerCorrectCount[a] || 0);
    if (correctDiff !== 0) return correctDiff;
    return a.localeCompare(b);
  });

  return sorted.map((uid, idx) => ({
    uid,
    score: params.playerScores[uid] || 0,
    correctCount: params.playerCorrectCount[uid] || 0,
    tilesRevealed: params.playerTilesRevealed[uid] || 0,
    rank: idx + 1,
  }));
}

export function determinePictureRevealWinner(params: {
  playerUids: readonly string[];
  playerScores: Record<string, number>;
  playerCorrectCount: Record<string, number>;
  playerTilesRevealed: Record<string, number>;
}): string {
  const ranked = rankPictureRevealPlayers(params);
  return ranked.length > 0 ? ranked[0].uid : '';
}
