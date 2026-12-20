import type { Timestamp } from 'firebase/firestore';
import type { BrainGameMode, BrainTeamId } from '../../GameTypesExports';

export type WoodenPuzzleSize = 16 | 24 | 30;

export type WoodenPuzzleCategoryId =
  | 'pictures'
  | 'numbers'
  | 'alphabet'
  | 'shapes'
  | 'diagrams';

export type WoodenPuzzlePlayStyle = 'speed_battle' | 'turn_based';

export type WoodenPuzzleBoardStatus = 'preview' | 'active' | 'solved' | 'expired';

export interface WoodenPuzzleGridDims {
  size: WoodenPuzzleSize;
  cols: number;
  rows: number;
  aspectRatio: string;
  label: string;
  recommendedSeconds: number;
}

export interface WoodenPuzzleItem {
  id: string;
  categoryId: WoodenPuzzleCategoryId;
  title: string;
  subtitle: string;
  accentHex: string;
  diagramKind?: 'solar_system' | 'water_cycle' | 'fractions_wheel';
}

export interface WoodenPuzzleSetupOptions {
  puzzleSize: WoodenPuzzleSize;
  categoryId: WoodenPuzzleCategoryId;
  itemId: string;
  playStyle: WoodenPuzzlePlayStyle;
  mode: BrainGameMode;
  timeLimitSec: number;
}

/**
 * Shared board document stored at:
 *   /rooms/{roomId}/brainGames/{sessionId}/boards/main
 *
 * Compact single-document design (< 4 KB) keeps all 2–4 players synchronized
 * with one real-time listener and transactional revision locking.
 */
export interface WoodenPuzzleBoardDoc {
  boardId: 'main';
  sessionId: string;
  roomId: string;
  puzzleSize: WoodenPuzzleSize;
  cols: number;
  rows: number;
  categoryId: WoodenPuzzleCategoryId;
  itemId: string;
  playStyle: WoodenPuzzlePlayStyle;
  status: WoodenPuzzleBoardStatus;
  seed: number;
  /** slots[slotIndex] = tileId currently occupying that slot */
  slots: number[];
  /** slotIndex strings mapped to the UID that locked the tile into its correct home */
  lockedBySlot: Record<string, string>;
  /** Number of tiles locked in their correct home slot (0..puzzleSize) */
  placedCount: number;
  /** Total valid swaps/placements executed */
  movesCount: number;
  /** Last moved pair for brief visual highlight (never animated per-frame) */
  lastMoveFromSlot: number;
  lastMoveToSlot: number;
  lastMoveByUid: string;
  lastActionId: string;
  activeTurnUid: string;
  turnOrder: string[];
  turnIndex: number;
  previewEndsAtMs: number;
  matchEndsAtMs: number;
  startedAtMs: number;
  completedAtMs: number;
  winnerUid: string;
  winnerTeam: BrainTeamId | '';
  isDraw: boolean;
  revision: number;
  updatedAt?: Timestamp;
}

export interface WoodenPuzzleMoveResult {
  ok: boolean;
  duplicate?: boolean;
  conflict?: boolean;
  invalid?: boolean;
  reason?: string;
  lockedSlotIndices?: number[];
  pointsDelta?: number;
  solved?: boolean;
  nextBoard?: WoodenPuzzleBoardDoc;
}

export interface WoodenPuzzlePlayerSummary {
  uid: string;
  team: BrainTeamId;
  lockedPieces: number;
  provisionalPoints: number;
  progressPct: number;
  rank: number;
  isWinner: boolean;
}

export interface WoodenPuzzleTeamSummary {
  team: 'alpha' | 'beta';
  lockedPieces: number;
  provisionalPoints: number;
  memberUids: string[];
  isWinner: boolean;
}
