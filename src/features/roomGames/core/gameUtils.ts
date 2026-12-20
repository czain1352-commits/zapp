/**
 * Pure, dependency-free multiplayer utilities for Zapp Rooms Brain Games Hub.
 * Compatible with Vite browser builds, Node 22 ESM, and Bun unit tests.
 */

import {
  BRAIN_GAME_IDS,
  BRAIN_GAME_PLAYER_LIMITS,
  type BrainGameDifficulty,
  type BrainGameId,
  type BrainGameMode,
} from '../GameTypes';
import type {
  BrainConnectionState,
  BrainFinalResultRef,
  BrainGameConfig,
  BrainSessionStatus,
  BrainStandingEntry,
  BrainTeamId,
  BrainTeamScoreSummary,
  RoomBrainPlayerStateDoc,
  RoomBrainSessionDoc,
} from '../GameSessionTypes';

export const BRAIN_SESSION_LIMITS = {
  MIN_PLAYERS: BRAIN_GAME_PLAYER_LIMITS.MIN_PLAYERS,
  MAX_PLAYERS: BRAIN_GAME_PLAYER_LIMITS.MAX_PLAYERS,
  MAX_INVITED: 16,
  MIN_ROUNDS: 1,
  MAX_ROUNDS: 20,
  MIN_TURN_SECONDS: 5,
  MAX_TURN_SECONDS: 180,
  MAX_SCORE: 100_000,
  MAX_SCORE_DELTA_PER_ACTION: 2_000,
  MAX_REVISION: 1_000_000,
  MAX_EVENT_PAYLOAD_BYTES: 4_000,
  MAX_SUMMARY_LENGTH: 160,
  HEARTBEAT_RECONNECT_MS: 30_000,
  HEARTBEAT_DISCONNECT_MS: 75_000,
} as const;

const VALID_ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;

export function isValidBrainEntityId(value: unknown): value is string {
  return typeof value === 'string' && VALID_ID_RE.test(value);
}

export function isValidBrainGameId(value: unknown): value is BrainGameId {
  return typeof value === 'string' && (BRAIN_GAME_IDS as readonly string[]).includes(value);
}

// ---------------------------------------------------------------------------
// Deterministic Seeded PRNG (Mulberry32)
// ---------------------------------------------------------------------------

export function generateMatchSeed(): number {
  if (typeof globalThis.crypto?.getRandomValues === 'function') {
    const arr = new Uint32Array(1);
    globalThis.crypto.getRandomValues(arr);
    const val = arr[0] % 2_147_483_647;
    return val > 0 ? val : 1;
  }
  return Math.max(1, Math.floor(Math.random() * 2_147_483_646) + 1);
}

export function normalizeSeed(seed: number): number {
  if (!Number.isFinite(seed)) return 1;
  const intVal = Math.abs(Math.trunc(seed)) % 2_147_483_647;
  return intVal > 0 ? intVal : 1;
}

/**
 * Creates a deterministic pseudo-random generator returning floats in [0, 1).
 * Using a shared session `seed` guarantees all 2–4 clients generate identical boards.
 */
export function createSeededRng(seed: number): () => number {
  let state = normalizeSeed(seed) >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

export function seededShuffle<T>(items: readonly T[], seed: number): T[] {
  const rng = createSeededRng(seed);
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

// ---------------------------------------------------------------------------
// Configuration & Validation
// ---------------------------------------------------------------------------

export function sanitizeSessionConfig(input: Partial<BrainGameConfig>): BrainGameConfig {
  const mode: BrainGameMode =
    input.mode === '1v1' || input.mode === '2v2' || input.mode === 'ffa'
      ? input.mode
      : '1v1';
  const difficulty: BrainGameDifficulty =
    input.difficulty === 'easy' ||
    input.difficulty === 'medium' ||
    input.difficulty === 'hard' ||
    input.difficulty === 'expert'
      ? input.difficulty
      : 'medium';

  const rawMax =
    mode === '1v1' ? 2 : mode === '2v2' ? 4 : Math.round(input.maxPlayers ?? 4);
  const maxPlayers = Math.max(
    BRAIN_SESSION_LIMITS.MIN_PLAYERS,
    Math.min(BRAIN_SESSION_LIMITS.MAX_PLAYERS, rawMax),
  ) as 2 | 3 | 4;

  const roundCount = Math.max(
    BRAIN_SESSION_LIMITS.MIN_ROUNDS,
    Math.min(BRAIN_SESSION_LIMITS.MAX_ROUNDS, Math.round(input.roundCount ?? 5)),
  );
  const turnSeconds = Math.max(
    BRAIN_SESSION_LIMITS.MIN_TURN_SECONDS,
    Math.min(BRAIN_SESSION_LIMITS.MAX_TURN_SECONDS, Math.round(input.turnSeconds ?? 30)),
  );

  return {
    mode,
    difficulty,
    maxPlayers,
    roundCount,
    turnSeconds,
    privateOnly: input.privateOnly !== false,
    seed: normalizeSeed(input.seed ?? generateMatchSeed()),
  };
}

// ---------------------------------------------------------------------------
// Player & Team Management
// ---------------------------------------------------------------------------

export function assignDefaultTeams(
  playerUids: readonly string[],
  mode: BrainGameMode,
): Record<string, BrainTeamId> {
  const unique = Array.from(new Set(playerUids)).slice(0, BRAIN_SESSION_LIMITS.MAX_PLAYERS);
  const assignments: Record<string, BrainTeamId> = {};
  if (mode === '2v2') {
    unique.forEach((uid, idx) => {
      assignments[uid] = idx % 2 === 0 ? 'alpha' : 'beta';
    });
  } else {
    unique.forEach((uid) => {
      assignments[uid] = 'solo';
    });
  }
  return assignments;
}

export function isValidTeamAssignment(
  playerUids: readonly string[],
  teams: Record<string, BrainTeamId>,
  mode: BrainGameMode,
): { valid: boolean; reason?: string } {
  const uniquePlayers = new Set(playerUids);
  for (const uid of Object.keys(teams)) {
    if (!uniquePlayers.has(uid)) {
      return { valid: false, reason: 'Team assignment contains a non-session player.' };
    }
  }
  for (const uid of uniquePlayers) {
    const team = teams[uid];
    if (team !== 'alpha' && team !== 'beta' && team !== 'solo') {
      return { valid: false, reason: 'Invalid team identifier.' };
    }
    if (mode !== '2v2' && team !== 'solo') {
      return { valid: false, reason: 'Teams are only allowed in 2v2 mode.' };
    }
  }
  if (mode === '2v2') {
    let alpha = 0;
    let beta = 0;
    for (const uid of uniquePlayers) {
      if (teams[uid] === 'alpha') alpha += 1;
      if (teams[uid] === 'beta') beta += 1;
    }
    if (alpha > BRAIN_GAME_PLAYER_LIMITS.MAX_TEAM_SIZE || beta > BRAIN_GAME_PLAYER_LIMITS.MAX_TEAM_SIZE) {
      return { valid: false, reason: 'Each 2v2 team can have at most 2 players.' };
    }
  }
  return { valid: true };
}

export function canJoinBrainSession(params: {
  session: Pick<RoomBrainSessionDoc, 'status' | 'playerUids' | 'invitedUids' | 'config' | 'hostUid'> | null | undefined;
  uid: string;
  roomMemberUids: readonly string[];
  blockedUids?: ReadonlySet<string>;
}): { allowed: boolean; reason?: string } {
  const { session, uid, roomMemberUids, blockedUids } = params;
  if (!session) return { allowed: false, reason: 'Game session no longer exists.' };
  if (!isValidBrainEntityId(uid)) return { allowed: false, reason: 'Invalid player ID.' };
  if (!roomMemberUids.includes(uid)) {
    return { allowed: false, reason: 'Only members of this room can join this game.' };
  }
  if (blockedUids?.has(session.hostUid)) {
    return { allowed: false, reason: 'Cannot join a session hosted by a blocked user.' };
  }
  if (session.playerUids.includes(uid)) {
    return { allowed: true };
  }
  if (session.status !== 'lobby' && session.status !== 'ready') {
    return { allowed: false, reason: 'This match has already started or ended.' };
  }
  if (session.playerUids.length >= session.config.maxPlayers) {
    return { allowed: false, reason: `Session is full (${session.config.maxPlayers} players max).` };
  }
  if (
    session.config.privateOnly &&
    session.invitedUids.length > 0 &&
    !session.invitedUids.includes(uid)
  ) {
    return { allowed: false, reason: 'This private session requires an invitation.' };
  }
  return { allowed: true };
}

export function computeNextHostAfterLeave(
  playerUids: readonly string[],
  leavingUid: string,
  currentHostUid: string,
): { nextPlayers: string[]; nextHostUid: string; shouldCancel: boolean } {
  const nextPlayers = playerUids.filter((id) => id !== leavingUid);
  if (nextPlayers.length === 0) {
    return { nextPlayers: [], nextHostUid: currentHostUid, shouldCancel: true };
  }
  const nextHostUid = leavingUid === currentHostUid ? nextPlayers[0] : currentHostUid;
  return { nextPlayers, nextHostUid, shouldCancel: false };
}

export function canStartBrainSession(params: {
  session: Pick<RoomBrainSessionDoc, 'status' | 'hostUid' | 'playerUids' | 'teamAssignments' | 'config'>;
  actorUid: string;
  playerStates: readonly Pick<RoomBrainPlayerStateDoc, 'playerId' | 'ready'>[];
}): { allowed: boolean; reason?: string } {
  const { session, actorUid, playerStates } = params;
  if (session.hostUid !== actorUid) {
    return { allowed: false, reason: 'Only the host can start the match.' };
  }
  if (session.status !== 'lobby' && session.status !== 'ready') {
    return { allowed: false, reason: 'Match cannot be started from its current status.' };
  }
  if (session.playerUids.length < BRAIN_SESSION_LIMITS.MIN_PLAYERS) {
    return { allowed: false, reason: 'At least 2 players are required to start.' };
  }
  if (session.config.mode === '1v1' && session.playerUids.length !== 2) {
    return { allowed: false, reason: '1v1 mode requires exactly 2 players.' };
  }
  if (session.config.mode === '2v2') {
    if (session.playerUids.length !== 4) {
      return { allowed: false, reason: '2v2 team mode requires exactly 4 players.' };
    }
    const alpha = session.playerUids.filter((uid) => session.teamAssignments[uid] === 'alpha').length;
    const beta = session.playerUids.filter((uid) => session.teamAssignments[uid] === 'beta').length;
    if (alpha !== 2 || beta !== 2) {
      return { allowed: false, reason: '2v2 teams must be balanced (2 vs 2).' };
    }
  }
  const readyByUid = new Map(playerStates.map((p) => [p.playerId, p.ready]));
  const unready = session.playerUids.filter((uid) => !readyByUid.get(uid));
  if (unready.length > 0) {
    return { allowed: false, reason: 'Every player must mark Ready before starting.' };
  }
  return { allowed: true };
}

// ---------------------------------------------------------------------------
// Session Status & Revision Control
// ---------------------------------------------------------------------------

const ALLOWED_STATUS_TRANSITIONS: Readonly<Record<BrainSessionStatus, readonly BrainSessionStatus[]>> = {
  lobby: ['lobby', 'ready', 'active', 'cancelled'],
  ready: ['lobby', 'ready', 'active', 'cancelled'],
  active: ['active', 'paused', 'completed', 'cancelled'],
  paused: ['paused', 'active', 'completed', 'cancelled'],
  completed: [],
  cancelled: [],
};

export function isValidStatusTransition(
  from: BrainSessionStatus,
  to: BrainSessionStatus,
): boolean {
  return ALLOWED_STATUS_TRANSITIONS[from].includes(to);
}

export function isTerminalSessionStatus(status: BrainSessionStatus): boolean {
  return status === 'completed' || status === 'cancelled';
}

export function checkRevisionConflict(
  currentRevision: number,
  expectedRevision?: number,
): { ok: boolean; nextRevision: number; reason?: string } {
  if (!Number.isInteger(currentRevision) || currentRevision < 1) {
    return { ok: false, nextRevision: 1, reason: 'Corrupted session revision.' };
  }
  if (expectedRevision !== undefined && expectedRevision !== currentRevision) {
    return {
      ok: false,
      nextRevision: currentRevision,
      reason: `Revision conflict (expected ${expectedRevision}, got ${currentRevision}).`,
    };
  }
  if (currentRevision >= BRAIN_SESSION_LIMITS.MAX_REVISION) {
    return { ok: false, nextRevision: currentRevision, reason: 'Session revision limit reached.' };
  }
  return { ok: true, nextRevision: currentRevision + 1 };
}

// ---------------------------------------------------------------------------
// Turn Management
// ---------------------------------------------------------------------------

export function buildTurnOrder(
  playerUids: readonly string[],
  mode: BrainGameMode,
  teams: Record<string, BrainTeamId>,
  seed: number,
): string[] {
  const unique = Array.from(new Set(playerUids)).slice(0, BRAIN_SESSION_LIMITS.MAX_PLAYERS);
  if (unique.length <= 1) return unique;

  if (mode === '2v2') {
    const alpha = seededShuffle(unique.filter((u) => teams[u] === 'alpha'), seed);
    const beta = seededShuffle(unique.filter((u) => teams[u] === 'beta'), seed + 7);
    const interleaved: string[] = [];
    const len = Math.max(alpha.length, beta.length);
    for (let i = 0; i < len; i += 1) {
      if (alpha[i]) interleaved.push(alpha[i]);
      if (beta[i]) interleaved.push(beta[i]);
    }
    return interleaved;
  }
  return seededShuffle(unique, seed);
}

export function computeNextTurn(
  turnOrder: readonly string[],
  currentIndex: number,
  roundIndex: number,
  roundCount: number,
): { nextTurnIndex: number; nextTurnUid: string; nextRoundIndex: number; wrappedRound: boolean } {
  if (turnOrder.length === 0) {
    return { nextTurnIndex: 0, nextTurnUid: '', nextRoundIndex: roundIndex, wrappedRound: false };
  }
  const nextRaw = currentIndex + 1;
  const wrappedRound = nextRaw >= turnOrder.length;
  const nextTurnIndex = nextRaw % turnOrder.length;
  const nextRoundIndex = wrappedRound ? Math.min(roundCount, roundIndex + 1) : roundIndex;
  return {
    nextTurnIndex,
    nextTurnUid: turnOrder[nextTurnIndex],
    nextRoundIndex,
    wrappedRound,
  };
}

export function isPlayersTurn(
  session: Pick<RoomBrainSessionDoc, 'status' | 'currentTurnUid' | 'playerUids'>,
  uid: string,
): boolean {
  return (
    session.status === 'active' &&
    session.playerUids.includes(uid) &&
    session.currentTurnUid === uid
  );
}

// ---------------------------------------------------------------------------
// Idempotency & Duplicate Action Prevention
// ---------------------------------------------------------------------------

export function buildDeterministicActionId(params: {
  sessionId: string;
  actorUid: string;
  roundIndex: number;
  actionSeq: number;
  actionKey: string;
}): string {
  const cleanKey = params.actionKey.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24) || 'act';
  const cleanActor = params.actorUid.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24) || 'u';
  const raw = `${cleanKey}_r${Math.max(0, Math.trunc(params.roundIndex))}_s${Math.max(0, Math.trunc(params.actionSeq))}_${cleanActor}`;
  return raw.slice(0, 96);
}

export function isDuplicateAction(
  existingActionIds: ReadonlySet<string> | readonly string[],
  lastActionId: string | undefined,
  candidateActionId: string,
): boolean {
  if (!candidateActionId) return false;
  if (lastActionId === candidateActionId) return true;
  if (Array.isArray(existingActionIds)) {
    return existingActionIds.includes(candidateActionId);
  }
  return (existingActionIds as ReadonlySet<string>).has(candidateActionId);
}

// ---------------------------------------------------------------------------
// Reconnection Handling
// ---------------------------------------------------------------------------

export function resolveBrainConnectionState(
  player: Pick<RoomBrainPlayerStateDoc, 'connected' | 'lastHeartbeatAtMs'>,
  nowMs = Date.now(),
): BrainConnectionState {
  if (!player.connected) return 'disconnected';
  if (!Number.isFinite(player.lastHeartbeatAtMs) || player.lastHeartbeatAtMs <= 0) {
    return 'connected';
  }
  const age = nowMs - player.lastHeartbeatAtMs;
  if (age >= BRAIN_SESSION_LIMITS.HEARTBEAT_DISCONNECT_MS) return 'disconnected';
  if (age >= BRAIN_SESSION_LIMITS.HEARTBEAT_RECONNECT_MS) return 'reconnecting';
  return 'connected';
}

// ---------------------------------------------------------------------------
// Score Calculation & Final Result Building
// ---------------------------------------------------------------------------

export function sanitizeScoreDelta(rawDelta: number): number {
  if (!Number.isFinite(rawDelta)) return 0;
  const rounded = Math.round(rawDelta);
  return Math.max(
    -BRAIN_SESSION_LIMITS.MAX_SCORE_DELTA_PER_ACTION,
    Math.min(BRAIN_SESSION_LIMITS.MAX_SCORE_DELTA_PER_ACTION, rounded),
  );
}

export function calculateMatchStandings(
  playerStates: readonly Pick<
    RoomBrainPlayerStateDoc,
    'playerId' | 'team' | 'score' | 'streak' | 'progressPct'
  >[],
): BrainStandingEntry[] {
  const sorted = [...playerStates].sort(
    (a, b) =>
      b.score - a.score ||
      b.progressPct - a.progressPct ||
      b.streak - a.streak ||
      a.playerId.localeCompare(b.playerId),
  );
  const topScore = sorted[0]?.score ?? 0;
  let currentRank = 1;
  return sorted.map((entry, idx) => {
    if (idx > 0 && entry.score < sorted[idx - 1].score) {
      currentRank = idx + 1;
    }
    return {
      uid: entry.playerId,
      team: entry.team,
      score: Math.max(0, Math.min(BRAIN_SESSION_LIMITS.MAX_SCORE, Math.round(entry.score))),
      rank: currentRank,
      streak: Math.max(0, Math.round(entry.streak)),
      progressPct: Math.max(0, Math.min(100, Math.round(entry.progressPct))),
      isWinner: sorted.length > 0 && entry.score === topScore && topScore > 0,
    };
  });
}

export function calculateTeamScores(
  playerStates: readonly Pick<RoomBrainPlayerStateDoc, 'playerId' | 'team' | 'score'>[],
): BrainTeamScoreSummary[] {
  const alphaMembers: string[] = [];
  const betaMembers: string[] = [];
  let alphaScore = 0;
  let betaScore = 0;

  for (const p of playerStates) {
    const safeScore = Math.max(0, Math.min(BRAIN_SESSION_LIMITS.MAX_SCORE, Math.round(p.score)));
    if (p.team === 'alpha') {
      alphaMembers.push(p.playerId);
      alphaScore += safeScore;
    } else if (p.team === 'beta') {
      betaMembers.push(p.playerId);
      betaScore += safeScore;
    }
  }

  return [
    {
      team: 'alpha',
      score: alphaScore,
      memberUids: alphaMembers,
      isWinner: alphaScore > 0 && alphaScore >= betaScore && alphaScore !== betaScore,
    },
    {
      team: 'beta',
      score: betaScore,
      memberUids: betaMembers,
      isWinner: betaScore > 0 && betaScore >= alphaScore && alphaScore !== betaScore,
    },
  ];
}

export function buildFinalResultRef(params: {
  mode: BrainGameMode;
  playerStates: readonly Pick<
    RoomBrainPlayerStateDoc,
    'playerId' | 'team' | 'score' | 'streak' | 'progressPct'
  >[];
}): BrainFinalResultRef {
  const standings = calculateMatchStandings(params.playerStates);
  const finalScores: Record<string, number> = {};
  for (const s of standings) {
    finalScores[s.uid] = s.score;
  }

  if (params.mode === '2v2') {
    const teams = calculateTeamScores(params.playerStates);
    const alpha = teams.find((t) => t.team === 'alpha')?.score ?? 0;
    const beta = teams.find((t) => t.team === 'beta')?.score ?? 0;
    const isDraw = alpha === beta;
    const winnerTeam: BrainTeamId | '' = isDraw ? '' : alpha > beta ? 'alpha' : 'beta';
    const winnerUids = isDraw
      ? standings.map((s) => s.uid)
      : standings.filter((s) => s.team === winnerTeam).map((s) => s.uid);

    return {
      resultVersion: 1,
      winnerUids,
      winnerTeam,
      isDraw,
      summaryCode: isDraw ? 'team_draw' : `team_${winnerTeam}_win`,
      finalScores,
      teamScores: { alpha, beta },
    };
  }

  const topScore = standings[0]?.score ?? 0;
  const winners = standings.filter((s) => s.score === topScore);
  const isDraw = winners.length > 1 || topScore === 0;
  return {
    resultVersion: 1,
    winnerUids: winners.map((w) => w.uid),
    winnerTeam: '',
    isDraw,
    summaryCode: topScore === 0 ? 'no_score_draw' : isDraw ? 'tie_draw' : 'solo_win',
    finalScores,
    teamScores: { alpha: 0, beta: 0 },
  };
}
