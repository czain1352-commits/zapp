import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { COLLECTIONS } from '../../core/constants';
import {
  BRAIN_GAME_REGISTRY,
  getBrainGameById,
  getBrainGameCategory,
  getBrainGamesByCategory,
  isBrainGamePlayable,
} from '../../features/roomGames/GameRegistry';
import { BRAIN_GAME_CATEGORIES, BRAIN_GAME_IDS } from '../../features/roomGames/GameTypes';
import {
  assignDefaultTeams,
  BRAIN_SESSION_LIMITS,
  buildDeterministicActionId,
  buildFinalResultRef,
  buildTurnOrder,
  calculateMatchStandings,
  calculateTeamScores,
  canJoinBrainSession,
  canStartBrainSession,
  checkRevisionConflict,
  computeNextHostAfterLeave,
  computeNextTurn,
  createSeededRng,
  isDuplicateAction,
  isPlayersTurn,
  isTerminalSessionStatus,
  isValidStatusTransition,
  isValidTeamAssignment,
  resolveBrainConnectionState,
  sanitizeScoreDelta,
  sanitizeSessionConfig,
  seededShuffle,
} from '../../features/roomGames/core/gameUtils';

const ROOT = process.cwd();
const readText = (relPath: string) => readFileSync(join(ROOT, relPath), 'utf8');

const EXPECTED_16_GAMES: ReadonlyArray<{ id: string; title: string }> = [
  { id: 'wooden_puzzle', title: 'Wooden Puzzle' },
  { id: 'memory_master', title: 'Memory Master' },
  { id: 'word_builder', title: 'Word Builder' },
  { id: 'math_battle', title: 'Math Battle' },
  { id: 'hidden_object', title: 'Hidden Object' },
  { id: 'pattern_master', title: 'Pattern Master' },
  { id: 'shape_builder', title: 'Shape Builder' },
  { id: 'detective_challenge', title: 'Detective Challenge' },
  { id: 'geography_challenge', title: 'Geography Challenge' },
  { id: 'scientific_challenge', title: 'Scientific Challenge' },
  { id: 'tower_builder', title: 'Tower Builder' },
  { id: 'route_master', title: 'Route Master' },
  { id: 'chess_strategy', title: 'Chess & Strategy' },
  { id: 'build_the_machine', title: 'Build the Machine' },
  { id: 'observation_master', title: 'Observation Master' },
  { id: 'emergency_decision_challenge', title: 'Emergency Decision Challenge' },
];

describe('Zapp Rooms Brain Games — Stage 0 Foundation & Security', () => {
  it('1. Registers the exact 16 approved Brain Games (only wooden_puzzle playable in Stage 1)', () => {
    assert.equal(BRAIN_GAME_REGISTRY.length, 16);
    assert.equal(BRAIN_GAME_IDS.length, 16);
    assert.deepEqual(
      BRAIN_GAME_REGISTRY.map((g) => ({ id: g.id, title: g.title })),
      EXPECTED_16_GAMES,
    );

    const uniqueIds = new Set(BRAIN_GAME_REGISTRY.map((g) => g.id));
    assert.equal(uniqueIds.size, 16);

    for (const game of BRAIN_GAME_REGISTRY) {
      if (game.id === 'wooden_puzzle') {
        assert.equal(game.status, 'playable', 'wooden_puzzle must be playable in Stage 1');
        assert.equal(game.implemented, true, 'wooden_puzzle must be implemented in Stage 1');
        assert.equal(isBrainGamePlayable(game), true);
      } else {
        assert.equal(game.status, 'planned', `${game.id} must remain planned in Stage 1`);
        assert.equal(game.implemented, false, `${game.id} must remain unimplemented in Stage 1`);
        assert.equal(isBrainGamePlayable(game), false);
      }
      assert.equal(getBrainGameById(game.id)?.title, game.title);
      assert.equal(getBrainGameCategory(game.categoryId).id, game.categoryId);
      assert.equal(game.minPlayers, 2);
      assert.equal(game.maxPlayers, 4);
    }

    assert.equal(getBrainGamesByCategory('all').length, 16);
    const totalByCategory = BRAIN_GAME_CATEGORIES.reduce(
      (sum, cat) => sum + getBrainGamesByCategory(cat.id).length,
      0,
    );
    assert.equal(totalByCategory, 16);
  });

  it('2. Produces deterministic seeded PRNG sequences and shuffles', () => {
    const rngA = createSeededRng(123456);
    const rngB = createSeededRng(123456);
    const rngC = createSeededRng(654321);

    const seqA = Array.from({ length: 8 }, () => rngA());
    const seqB = Array.from({ length: 8 }, () => rngB());
    const seqC = Array.from({ length: 8 }, () => rngC());

    assert.deepEqual(seqA, seqB);
    assert.notDeepEqual(seqA, seqC);
    for (const val of seqA) {
      assert.ok(val >= 0 && val < 1);
    }

    const deck = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
    assert.deepEqual(seededShuffle(deck, 42), seededShuffle(deck, 42));
    assert.notDeepEqual(seededShuffle(deck, 42), seededShuffle(deck, 99));
    assert.deepEqual([...seededShuffle(deck, 42)].sort(), [...deck].sort());
  });

  it('3. Sanitizes session configs strictly by mode and safe bounds', () => {
    const duel = sanitizeSessionConfig({
      mode: '1v1',
      maxPlayers: 4,
      roundCount: 999,
      turnSeconds: 1,
      seed: -55,
    });
    assert.equal(duel.maxPlayers, 2);
    assert.equal(duel.roundCount, BRAIN_SESSION_LIMITS.MAX_ROUNDS);
    assert.equal(duel.turnSeconds, BRAIN_SESSION_LIMITS.MIN_TURN_SECONDS);
    assert.equal(duel.privateOnly, true);
    assert.ok(duel.seed >= 1);

    const team = sanitizeSessionConfig({ mode: '2v2', maxPlayers: 2, difficulty: 'hard' });
    assert.equal(team.maxPlayers, 4);
    assert.equal(team.difficulty, 'hard');

    const ffa = sanitizeSessionConfig({ mode: 'ffa', maxPlayers: 3, roundCount: 0, turnSeconds: 999 });
    assert.equal(ffa.maxPlayers, 3);
    assert.equal(ffa.roundCount, BRAIN_SESSION_LIMITS.MIN_ROUNDS);
    assert.equal(ffa.turnSeconds, BRAIN_SESSION_LIMITS.MAX_TURN_SECONDS);
  });

  it('4. Enforces room membership, block checks, invites, capacity, and lobby status on join', () => {
    const baseSession = {
      status: 'lobby' as const,
      hostUid: 'host',
      playerUids: ['host'],
      invitedUids: ['friend1'],
      config: sanitizeSessionConfig({ mode: '1v1', privateOnly: true, seed: 7 }),
    };
    const roomMembers = ['host', 'friend1', 'member2'];

    // Non-room member rejected
    assert.equal(
      canJoinBrainSession({ session: baseSession, uid: 'outsider', roomMemberUids: roomMembers }).allowed,
      false,
    );

    // Uninvited room member rejected when privateOnly & invitedUids non-empty
    assert.equal(
      canJoinBrainSession({ session: baseSession, uid: 'member2', roomMemberUids: roomMembers }).allowed,
      false,
    );

    // Invited room member allowed
    assert.equal(
      canJoinBrainSession({ session: baseSession, uid: 'friend1', roomMemberUids: roomMembers }).allowed,
      true,
    );

    // Blocked host rejected
    assert.equal(
      canJoinBrainSession({
        session: baseSession,
        uid: 'friend1',
        roomMemberUids: roomMembers,
        blockedUids: new Set(['host']),
      }).allowed,
      false,
    );

    // Full session rejected
    assert.equal(
      canJoinBrainSession({
        session: { ...baseSession, playerUids: ['host', 'friend1'], invitedUids: [] },
        uid: 'member2',
        roomMemberUids: roomMembers,
      }).allowed,
      false,
    );

    // Active match rejected for newcomers, allowed for existing player reconnect
    const activeSession = { ...baseSession, status: 'active' as const, playerUids: ['host', 'friend1'] };
    assert.equal(
      canJoinBrainSession({ session: activeSession, uid: 'member2', roomMemberUids: roomMembers }).allowed,
      false,
    );
    assert.equal(
      canJoinBrainSession({ session: activeSession, uid: 'friend1', roomMemberUids: roomMembers }).allowed,
      true,
    );
  });

  it('5. Handles leaving players, host migration, and last-player cancellation', () => {
    const stay = computeNextHostAfterLeave(['h1', 'p2', 'p3'], 'p2', 'h1');
    assert.deepEqual(stay, { nextPlayers: ['h1', 'p3'], nextHostUid: 'h1', shouldCancel: false });

    const migrated = computeNextHostAfterLeave(['h1', 'p2', 'p3'], 'h1', 'h1');
    assert.deepEqual(migrated, { nextPlayers: ['p2', 'p3'], nextHostUid: 'p2', shouldCancel: false });

    const empty = computeNextHostAfterLeave(['h1'], 'h1', 'h1');
    assert.deepEqual(empty, { nextPlayers: [], nextHostUid: 'h1', shouldCancel: true });
  });

  it('6. Validates 2v2 team balancing and host-only ready start gates', () => {
    const defaultTeams = assignDefaultTeams(['u1', 'u2', 'u3', 'u4'], '2v2');
    assert.equal(defaultTeams.u1, 'alpha');
    assert.equal(defaultTeams.u2, 'beta');
    assert.equal(defaultTeams.u3, 'alpha');
    assert.equal(defaultTeams.u4, 'beta');
    assert.equal(isValidTeamAssignment(['u1', 'u2', 'u3', 'u4'], defaultTeams, '2v2').valid, true);

    const unbalanced = { u1: 'alpha', u2: 'alpha', u3: 'alpha', u4: 'beta' } as const;
    assert.equal(isValidTeamAssignment(['u1', 'u2', 'u3', 'u4'], { ...unbalanced }, '2v2').valid, false);
    assert.equal(isValidTeamAssignment(['u1', 'u2'], { u1: 'alpha', u2: 'beta' }, '1v1').valid, false);
    assert.equal(isValidTeamAssignment(['u1', 'u2'], { u1: 'solo', outsider: 'solo' }, '1v1').valid, false);

    const session = {
      status: 'lobby' as const,
      hostUid: 'u1',
      playerUids: ['u1', 'u2', 'u3', 'u4'],
      teamAssignments: defaultTeams,
      config: sanitizeSessionConfig({ mode: '2v2', seed: 11 }),
    };
    const allReady = ['u1', 'u2', 'u3', 'u4'].map((playerId) => ({ playerId, ready: true }));
    const oneUnready = allReady.map((p) => (p.playerId === 'u4' ? { ...p, ready: false } : p));

    assert.equal(canStartBrainSession({ session, actorUid: 'u2', playerStates: allReady }).allowed, false);
    assert.equal(canStartBrainSession({ session, actorUid: 'u1', playerStates: oneUnready }).allowed, false);
    assert.equal(
      canStartBrainSession({
        session: { ...session, teamAssignments: { u1: 'alpha', u2: 'alpha', u3: 'alpha', u4: 'beta' } },
        actorUid: 'u1',
        playerStates: allReady,
      }).allowed,
      false,
    );
    assert.equal(canStartBrainSession({ session, actorUid: 'u1', playerStates: allReady }).allowed, true);
  });

  it('7. Enforces status transitions, terminal locking, and revision conflict detection', () => {
    assert.equal(isValidStatusTransition('lobby', 'active'), true);
    assert.equal(isValidStatusTransition('active', 'paused'), true);
    assert.equal(isValidStatusTransition('paused', 'completed'), true);
    assert.equal(isValidStatusTransition('lobby', 'completed'), false);
    assert.equal(isValidStatusTransition('completed', 'active'), false);
    assert.equal(isValidStatusTransition('cancelled', 'lobby'), false);
    assert.equal(isTerminalSessionStatus('completed'), true);
    assert.equal(isTerminalSessionStatus('cancelled'), true);
    assert.equal(isTerminalSessionStatus('active'), false);

    assert.deepEqual(checkRevisionConflict(3, 3), { ok: true, nextRevision: 4 });
    assert.equal(checkRevisionConflict(4, 3).ok, false);
    assert.equal(checkRevisionConflict(0, 0).ok, false);
    assert.equal(checkRevisionConflict(BRAIN_SESSION_LIMITS.MAX_REVISION).ok, false);
  });

  it('8. Manages turn ordering, wrapping, and active turn ownership', () => {
    const teams = { a1: 'alpha' as const, a2: 'alpha' as const, b1: 'beta' as const, b2: 'beta' as const };
    const order = buildTurnOrder(['a1', 'a2', 'b1', 'b2'], '2v2', teams, 17);
    assert.equal(order.length, 4);
    // Interleaved alpha/beta turns
    assert.equal(teams[order[0] as keyof typeof teams], 'alpha');
    assert.equal(teams[order[1] as keyof typeof teams], 'beta');
    assert.equal(teams[order[2] as keyof typeof teams], 'alpha');
    assert.equal(teams[order[3] as keyof typeof teams], 'beta');

    const step1 = computeNextTurn(order, 0, 1, 5);
    assert.deepEqual(step1, {
      nextTurnIndex: 1,
      nextTurnUid: order[1],
      nextRoundIndex: 1,
      wrappedRound: false,
    });

    const wrap = computeNextTurn(order, 3, 1, 5);
    assert.deepEqual(wrap, {
      nextTurnIndex: 0,
      nextTurnUid: order[0],
      nextRoundIndex: 2,
      wrappedRound: true,
    });

    assert.equal(
      isPlayersTurn({ status: 'active', currentTurnUid: 'a1', playerUids: ['a1', 'b1'] }, 'a1'),
      true,
    );
    assert.equal(
      isPlayersTurn({ status: 'active', currentTurnUid: 'a1', playerUids: ['a1', 'b1'] }, 'b1'),
      false,
    );
    assert.equal(
      isPlayersTurn({ status: 'paused', currentTurnUid: 'a1', playerUids: ['a1', 'b1'] }, 'a1'),
      false,
    );
  });

  it('9. Prevents duplicate actions and resolves reconnection thresholds', () => {
    const idA = buildDeterministicActionId({
      sessionId: 'sess_1',
      actorUid: 'user_1',
      roundIndex: 2,
      actionSeq: 5,
      actionKey: 'move!',
    });
    const idB = buildDeterministicActionId({
      sessionId: 'sess_1',
      actorUid: 'user_1',
      roundIndex: 2,
      actionSeq: 5,
      actionKey: 'move!',
    });
    assert.equal(idA, idB);
    assert.match(idA, /^[a-zA-Z0-9_-]{1,96}$/);
    assert.equal(isDuplicateAction(new Set([idA]), undefined, idA), true);
    assert.equal(isDuplicateAction([], idA, idA), true);
    assert.equal(isDuplicateAction([], 'other', idA), false);

    const now = 1_750_000_000_000;
    assert.equal(
      resolveBrainConnectionState({ connected: true, lastHeartbeatAtMs: now - 5_000 }, now),
      'connected',
    );
    assert.equal(
      resolveBrainConnectionState(
        { connected: true, lastHeartbeatAtMs: now - BRAIN_SESSION_LIMITS.HEARTBEAT_RECONNECT_MS },
        now,
      ),
      'reconnecting',
    );
    assert.equal(
      resolveBrainConnectionState(
        { connected: true, lastHeartbeatAtMs: now - BRAIN_SESSION_LIMITS.HEARTBEAT_DISCONNECT_MS },
        now,
      ),
      'disconnected',
    );
    assert.equal(
      resolveBrainConnectionState({ connected: false, lastHeartbeatAtMs: now }, now),
      'disconnected',
    );
  });

  it('10. Clamps score deltas, ranks standings, sums 2v2 teams, and builds finalResultRef', () => {
    assert.equal(sanitizeScoreDelta(999_999), BRAIN_SESSION_LIMITS.MAX_SCORE_DELTA_PER_ACTION);
    assert.equal(sanitizeScoreDelta(-999_999), -BRAIN_SESSION_LIMITS.MAX_SCORE_DELTA_PER_ACTION);
    assert.equal(sanitizeScoreDelta(Number.NaN), 0);

    const players = [
      { playerId: 'p1', team: 'alpha' as const, score: 300, streak: 2, progressPct: 100 },
      { playerId: 'p2', team: 'beta' as const, score: 250, streak: 1, progressPct: 90 },
      { playerId: 'p3', team: 'alpha' as const, score: 300, streak: 4, progressPct: 100 },
      { playerId: 'p4', team: 'beta' as const, score: 100, streak: 0, progressPct: 50 },
    ];

    const standings = calculateMatchStandings(players);
    assert.equal(standings[0].uid, 'p3'); // Higher streak breaks tie
    assert.equal(standings[0].rank, 1);
    assert.equal(standings[1].uid, 'p1');
    assert.equal(standings[1].rank, 1);
    assert.equal(standings[2].rank, 3);
    assert.equal(standings[3].rank, 4);

    const teamScores = calculateTeamScores(players);
    assert.equal(teamScores.find((t) => t.team === 'alpha')?.score, 600);
    assert.equal(teamScores.find((t) => t.team === 'beta')?.score, 350);
    assert.equal(teamScores.find((t) => t.team === 'alpha')?.isWinner, true);

    const finalRef = buildFinalResultRef({ mode: '2v2', playerStates: players });
    assert.equal(finalRef.winnerTeam, 'alpha');
    assert.equal(finalRef.isDraw, false);
    assert.equal(finalRef.summaryCode, 'team_alpha_win');
    assert.deepEqual(finalRef.winnerUids.sort(), ['p1', 'p3']);
    assert.deepEqual(finalRef.teamScores, { alpha: 600, beta: 350 });
  });

  it('11. Enforces hardened Firestore security rules contracts for Brain Games & legacy collections', () => {
    const rules = readText('firestore.rules');

    // New Brain Games collections
    assert.ok(rules.includes('match /brainGames/{sessionId}'));
    assert.ok(rules.includes('match /playerStates/{playerId}'));
    assert.ok(rules.includes('match /events/{eventId}'));
    assert.ok(rules.includes('incoming().revision == existing().revision + 1'));
    assert.ok(rules.includes("existing().status != 'completed'"));
    assert.ok(rules.includes("existing().status != 'cancelled'"));
    assert.ok(rules.includes('incoming().config.seed == existing().config.seed'));
    assert.ok(rules.includes('request.auth.uid == playerId'));
    assert.ok(rules.includes('incoming().score <= existing().score + 2000'));
    assert.ok(rules.includes('isBrainSessionHost(roomId, sessionId)'));
    assert.ok(rules.includes('isBrainSessionMember(roomId, sessionId)'));
    assert.ok(
      rules.includes(
        '!exists(/databases/$(database)/documents/rooms/$(roomId)/brainGames/$(sessionId)/events/$(eventId))',
      ),
    );
    assert.ok(rules.includes('allow update, delete: if false;'));

    // Legacy room games hardening
    const gamesStart = rules.indexOf('match /games/{gameId}');
    const gamesSlice = rules.slice(gamesStart, rules.indexOf('match /scores/{weekId}/players/{uid}'));
    assert.ok(gamesSlice.includes("incoming().status == 'lobby'"));
    assert.ok(gamesSlice.includes("existing().status != 'finished'"));
    assert.ok(gamesSlice.includes('request.auth.uid == existing().currentTurnUid'));
    assert.ok(gamesSlice.includes('allow delete: if false;'));

    // Legacy room scores cross-user lock (non-owner restricted to laughReactionsReceived ±1 only)
    const scoresStart = rules.indexOf('match /scores/{weekId}/players/{uid}');
    const scoresSlice = rules.slice(scoresStart, rules.indexOf('match /weeklySummaries/{weekId}'));
    assert.ok(scoresSlice.includes("hasOnly(['laughReactionsReceived', 'updatedAt'])"));
    assert.ok(scoresSlice.includes('incoming().points <= existing().points + 1000'));
    assert.ok(scoresSlice.includes('allow delete: if false;'));

    // Gaming World rules preserved untouched
    assert.ok(rules.includes('match /gamingRooms/{roomId}'));
  });

  it('12. Preserves existing Rooms, legacy GamesPanel/gameService, Gaming World, and blueprint sync', () => {
    assert.equal(COLLECTIONS.BRAIN_GAMES, 'brainGames');
    assert.equal(COLLECTIONS.PLAYER_STATES, 'playerStates');
    assert.equal(COLLECTIONS.EVENTS, 'events');

    const roomsView = readText('src/features/rooms/RoomsView.tsx');
    assert.ok(roomsView.includes('GamesPanel'), 'RoomsView must still preserve legacy GamesPanel in Stage 0');
    assert.equal(existsSync(join(ROOT, 'src/services/gameService.ts')), true);
    assert.equal(existsSync(join(ROOT, 'src/services/gamingRoomService.ts')), true);

    const leaderboard = readText('src/services/leaderboardService.ts');
    assert.ok(leaderboard.includes('runTransaction'), 'adjustPlayerStat must use runTransaction');

    const blueprint = JSON.parse(readText('firebase-blueprint.json')) as {
      entities: Record<string, unknown>;
      firestore: Record<string, unknown>;
    };
    assert.ok(blueprint.entities.RoomBrainSession);
    assert.ok(blueprint.entities.RoomBrainPlayerState);
    assert.ok(blueprint.entities.RoomBrainEvent);
    assert.ok(blueprint.firestore['/rooms/{roomId}/brainGames/{sessionId}']);
    assert.ok(
      blueprint.firestore['/rooms/{roomId}/brainGames/{sessionId}/playerStates/{playerId}'],
    );
    assert.ok(blueprint.firestore['/rooms/{roomId}/brainGames/{sessionId}/events/{eventId}']);
  });
});
