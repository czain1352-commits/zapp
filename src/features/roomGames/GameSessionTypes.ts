import type { Timestamp } from 'firebase/firestore';
import type {
  BrainGameDifficulty,
  BrainGameId,
  BrainGameMode,
} from './GameTypes';

export type BrainSessionStatus =
  | 'lobby'
  | 'ready'
  | 'active'
  | 'paused'
  | 'completed'
  | 'cancelled';

export type BrainTeamId = 'alpha' | 'beta' | 'solo';

export type BrainPlayerRole = 'host' | 'player';

export type BrainConnectionState = 'connected' | 'reconnecting' | 'disconnected';

export type BrainEventType =
  | 'session_created'
  | 'player_joined'
  | 'player_left'
  | 'player_ready'
  | 'teams_updated'
  | 'host_migrated'
  | 'match_started'
  | 'turn_advanced'
  | 'player_action'
  | 'player_reconnected'
  | 'match_paused'
  | 'match_resumed'
  | 'match_completed'
  | 'match_cancelled'
  | 'points_awarded';

export interface BrainGameConfig {
  mode: BrainGameMode;
  difficulty: BrainGameDifficulty;
  maxPlayers: 2 | 3 | 4;
  roundCount: number;
  turnSeconds: number;
  privateOnly: boolean;
  seed: number;
}

export interface BrainFinalResultRef {
  resultVersion: number;
  winnerUids: string[];
  winnerTeam: BrainTeamId | '';
  isDraw: boolean;
  summaryCode: string;
  finalScores: Record<string, number>;
  teamScores: Record<'alpha' | 'beta', number>;
}

/**
 * Shared match document stored at:
 *   /rooms/{roomId}/brainGames/{sessionId}
 * Intentionally excludes hidden answers or future game solutions.
 */
export interface RoomBrainSessionDoc {
  sessionId: string;
  roomId: string;
  gameId: BrainGameId;
  hostUid: string;
  playerUids: string[];
  invitedUids: string[];
  teamAssignments: Record<string, BrainTeamId>;
  status: BrainSessionStatus;
  currentTurnUid: string;
  turnOrder: string[];
  turnIndex: number;
  turnEndsAtMs: number;
  roundIndex: number;
  revision: number;
  lastActionId: string;
  pointsAwarded: boolean;
  config: BrainGameConfig;
  finalResultRef: BrainFinalResultRef | null;
  createdAt?: Timestamp;
  startedAt?: Timestamp | null;
  completedAt?: Timestamp | null;
  updatedAt?: Timestamp;
}

/**
 * Individual per-player document stored at:
 *   /rooms/{roomId}/brainGames/{sessionId}/playerStates/{playerId}
 * Isolates concurrent player writes so simultaneous actions do not clobber each other.
 */
export interface RoomBrainPlayerStateDoc {
  playerId: string;
  sessionId: string;
  roomId: string;
  role: BrainPlayerRole;
  team: BrainTeamId;
  ready: boolean;
  connected: boolean;
  connectionState: BrainConnectionState;
  score: number;
  streak: number;
  progressPct: number;
  movesCount: number;
  lastActionId: string;
  lastActionSeq: number;
  lastHeartbeatAtMs: number;
  joinedAt?: Timestamp;
  updatedAt?: Timestamp;
}

/**
 * Append-only game event document stored at:
 *   /rooms/{roomId}/brainGames/{sessionId}/events/{eventId}
 * Document ID matches deterministic `actionId` to guarantee idempotency.
 */
export interface RoomBrainEventDoc {
  eventId: string;
  actionId: string;
  sessionId: string;
  roomId: string;
  actorUid: string;
  type: BrainEventType;
  roundIndex: number;
  revision: number;
  summary: string;
  payloadJson: string;
  createdAt?: Timestamp;
}

export interface BrainStandingEntry {
  uid: string;
  team: BrainTeamId;
  score: number;
  rank: number;
  streak: number;
  progressPct: number;
  isWinner: boolean;
}

export interface BrainTeamScoreSummary {
  team: 'alpha' | 'beta';
  score: number;
  memberUids: string[];
  isWinner: boolean;
}

export interface BrainActionResult {
  ok: boolean;
  duplicate?: boolean;
  conflict?: boolean;
  reason?: string;
  revision?: number;
}
