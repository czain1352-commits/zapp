import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { COLLECTIONS } from '../../core/constants';
import { BRAIN_GAME_REGISTRY, isBrainGamePlayable } from '../../features/roomGames/GameRegistry';
import {
  assignDefaultTeams,
  BRAIN_SESSION_LIMITS,
  computeNextHostAfterLeave,
  resolveBrainConnectionState,
} from '../../features/roomGames/core/gameUtils';
import {
  ALPHABET_TILE_TOKENS,
  getWoodenPuzzleDims,
  getWoodenPuzzleItemsByCategory,
  SHAPE_TILE_SPECS,
  WOODEN_PUZZLE_CATEGORIES,
  WOODEN_PUZZLE_SIZE_LIST,
} from '../../features/roomGames/games/woodenPuzzle/woodenPuzzleCatalog';
import {
  applyWoodenPuzzleSwap,
  calculateWoodenPuzzleSummaries,
  calculateWoodenPuzzleTeamSummaries,
  createInitialWoodenPuzzleBoard,
  createShuffledPuzzleSlots,
  determineWoodenPuzzleWinner,
  expireWoodenPuzzleBoardState,
  isPuzzleBoardSolved,
  isValidPuzzleSlotsPermutation,
  WOODEN_PUZZLE_RULES,
} from '../../features/roomGames/games/woodenPuzzle/woodenPuzzleEngine';
import type { WoodenPuzzleBoardDoc } from '../../features/roomGames/games/woodenPuzzle/woodenPuzzleTypes';

const ROOT = process.cwd();
const readText = (relPath: string) => readFileSync(join(ROOT, relPath), 'utf8');

function findCorrectingSwap(slots: readonly number[], lockedBySlot: Readonly<Record<string, string>>): [number, number] {
  for (let i = 0; i < slots.length; i += 1) {
    if (slots[i] !== i && !lockedBySlot[String(i)]) {
      const targetPos = slots.indexOf(i);
      if (targetPos !== -1 && targetPos !== i && !lockedBySlot[String(targetPos)]) {
        return [i, targetPos];
      }
    }
  }
  throw new Error('Could not find a correcting swap for unsolved board');
}

describe('Zapp Rooms Brain Games — Stage 1: Wooden Puzzle', () => {
  it('1. Supports all 3 puzzle sizes (16, 24, 30) and all 5 categories', () => {
    assert.deepEqual(WOODEN_PUZZLE_SIZE_LIST, [16, 24, 30]);
    assert.deepEqual(
      { c: getWoodenPuzzleDims(16).cols, r: getWoodenPuzzleDims(16).rows },
      { c: 4, r: 4 },
    );
    assert.deepEqual(
      { c: getWoodenPuzzleDims(24).cols, r: getWoodenPuzzleDims(24).rows },
      { c: 6, r: 4 },
    );
    assert.deepEqual(
      { c: getWoodenPuzzleDims(30).cols, r: getWoodenPuzzleDims(30).rows },
      { c: 6, r: 5 },
    );

    const catIds = WOODEN_PUZZLE_CATEGORIES.map((c) => c.id);
    assert.deepEqual(catIds, ['pictures', 'numbers', 'alphabet', 'shapes', 'diagrams']);

    for (const catId of catIds) {
      const items = getWoodenPuzzleItemsByCategory(catId);
      assert.ok(items.length >= 1, `Category ${catId} must have at least one item`);
    }
    assert.equal(getWoodenPuzzleItemsByCategory('pictures').length, 7);
    assert.equal(getWoodenPuzzleItemsByCategory('diagrams').length, 3);
    assert.equal(ALPHABET_TILE_TOKENS.length, 30);
    assert.equal(SHAPE_TILE_SPECS.length, 30);
  });

  it('2. Generates deterministic derangement shuffles (0 pre-locked tiles)', () => {
    for (const size of WOODEN_PUZZLE_SIZE_LIST) {
      const boardA = createShuffledPuzzleSlots(size, 4242);
      const boardB = createShuffledPuzzleSlots(size, 4242);
      const boardC = createShuffledPuzzleSlots(size, 9191);

      assert.deepEqual(boardA, boardB);
      assert.notDeepEqual(boardA, boardC);
      assert.equal(isValidPuzzleSlotsPermutation(boardA, size), true);
      assert.equal(isPuzzleBoardSolved(boardA), false);

      // Every tile must start outside its home slot
      for (let i = 0; i < size; i += 1) {
        assert.notEqual(boardA[i], i, `Size ${size} slot ${i} should not start solved`);
      }
    }
  });

  it('3. Synchronizes 2-player (1v1) turn-based match to completion with exact scoring', () => {
    const players = ['alice', 'bob'];
    const teams = assignDefaultTeams(players, '1v1');
    let board: WoodenPuzzleBoardDoc = createInitialWoodenPuzzleBoard({
      sessionId: 'sess_1v1',
      roomId: 'room_1',
      puzzleSize: 16,
      categoryId: 'pictures',
      itemId: 'pic_alpine_lake',
      playStyle: 'turn_based',
      mode: '1v1',
      playerUids: players,
      teamAssignments: teams,
      seed: 101,
      startedAtMs: 1_000,
    });

    assert.equal(board.status, 'preview');
    assert.equal(board.placedCount, 0);
    let nowMs = board.previewEndsAtMs + 100;
    let step = 0;

    while (board.status !== 'solved' && step < 40) {
      const actor = board.activeTurnUid;
      const other = players.find((u) => u !== actor)!;
      const [fromSlot, toSlot] = findCorrectingSwap(board.slots, board.lockedBySlot);

      // Out-of-turn move must be rejected
      const wrongTurn = applyWoodenPuzzleSwap({
        board,
        actorUid: other,
        fromSlot,
        toSlot,
        actionId: `wrong_${step}`,
        expectedRevision: board.revision,
        mode: '1v1',
        playerUids: players,
        teamAssignments: teams,
        nowMs,
      });
      assert.equal(wrongTurn.ok, false);
      assert.equal(wrongTurn.invalid, true);

      const move = applyWoodenPuzzleSwap({
        board,
        actorUid: actor,
        fromSlot,
        toSlot,
        actionId: `move_${step}`,
        expectedRevision: board.revision,
        mode: '1v1',
        playerUids: players,
        teamAssignments: teams,
        nowMs,
      });
      assert.equal(move.ok, true);
      assert.ok((move.pointsDelta ?? 0) >= WOODEN_PUZZLE_RULES.LOCK_POINTS_PER_TILE);
      board = move.nextBoard!;
      nowMs += 1_000;
      step += 1;
    }

    assert.equal(board.status, 'solved');
    assert.equal(board.placedCount, 16);
    assert.equal(isPuzzleBoardSolved(board.slots), true);

    const summaries = calculateWoodenPuzzleSummaries({
      board,
      playerUids: players,
      teamAssignments: teams,
    });
    const totalLocked = summaries.reduce((acc, s) => acc + s.lockedPieces, 0);
    const totalPts = summaries.reduce((acc, s) => acc + s.provisionalPoints, 0);
    assert.equal(totalLocked, 16);
    assert.equal(totalPts, 16 * WOODEN_PUZZLE_RULES.LOCK_POINTS_PER_TILE);
  });

  it('4. Synchronizes 3-player and 4-player speed battles & rejects invalid/duplicate/stale moves', () => {
    const players3 = ['u1', 'u2', 'u3'];
    const teams3 = assignDefaultTeams(players3, 'ffa');
    let board3 = createInitialWoodenPuzzleBoard({
      sessionId: 'sess_3p',
      roomId: 'room_1',
      puzzleSize: 24,
      categoryId: 'numbers',
      itemId: 'num_classic_walnut',
      playStyle: 'speed_battle',
      mode: 'ffa',
      playerUids: players3,
      teamAssignments: teams3,
      seed: 202,
      startedAtMs: 5_000,
    });

    // Move during memorize preview must fail
    const [a0, b0] = findCorrectingSwap(board3.slots, board3.lockedBySlot);
    const duringPreview = applyWoodenPuzzleSwap({
      board: board3,
      actorUid: 'u1',
      fromSlot: a0,
      toSlot: b0,
      actionId: 'early_move',
      expectedRevision: board3.revision,
      mode: 'ffa',
      playerUids: players3,
      teamAssignments: teams3,
      nowMs: board3.previewEndsAtMs - 1,
    });
    assert.equal(duringPreview.ok, false);
    assert.equal(duringPreview.invalid, true);

    const playNow = board3.previewEndsAtMs + 50;

    // Non-member rejected
    assert.equal(
      applyWoodenPuzzleSwap({
        board: board3,
        actorUid: 'intruder',
        fromSlot: a0,
        toSlot: b0,
        actionId: 'intruder_move',
        expectedRevision: board3.revision,
        mode: 'ffa',
        playerUids: players3,
        teamAssignments: teams3,
        nowMs: playNow,
      }).ok,
      false,
    );

    // Out-of-bounds and identical slots rejected
    assert.equal(
      applyWoodenPuzzleSwap({
        board: board3,
        actorUid: 'u1',
        fromSlot: -1,
        toSlot: 2,
        actionId: 'oob_move',
        expectedRevision: board3.revision,
        mode: 'ffa',
        playerUids: players3,
        teamAssignments: teams3,
        nowMs: playNow,
      }).ok,
      false,
    );
    assert.equal(
      applyWoodenPuzzleSwap({
        board: board3,
        actorUid: 'u1',
        fromSlot: 3,
        toSlot: 3,
        actionId: 'same_slot',
        expectedRevision: board3.revision,
        mode: 'ffa',
        playerUids: players3,
        teamAssignments: teams3,
        nowMs: playNow,
      }).ok,
      false,
    );

    // Valid move from u2 (speed_battle lets any player act without waiting for turn)
    const revBefore = board3.revision;
    const valid = applyWoodenPuzzleSwap({
      board: board3,
      actorUid: 'u2',
      fromSlot: a0,
      toSlot: b0,
      actionId: 'act_u2_1',
      expectedRevision: revBefore,
      mode: 'ffa',
      playerUids: players3,
      teamAssignments: teams3,
      nowMs: playNow,
    });
    assert.equal(valid.ok, true);
    board3 = valid.nextBoard!;

    // Duplicate action ID returns ok: true, duplicate: true, 0 pointsDelta
    const dup = applyWoodenPuzzleSwap({
      board: board3,
      actorUid: 'u2',
      fromSlot: a0,
      toSlot: b0,
      actionId: 'act_u2_1',
      expectedRevision: revBefore,
      mode: 'ffa',
      playerUids: players3,
      teamAssignments: teams3,
      nowMs: playNow + 100,
    });
    assert.equal(dup.ok, true);
    assert.equal(dup.duplicate, true);
    assert.equal(dup.pointsDelta, 0);

    // Stale revision conflict rejected
    const [a1, b1] = findCorrectingSwap(board3.slots, board3.lockedBySlot);
    const stale = applyWoodenPuzzleSwap({
      board: board3,
      actorUid: 'u3',
      fromSlot: a1,
      toSlot: b1,
      actionId: 'act_u3_stale',
      expectedRevision: revBefore,
      mode: 'ffa',
      playerUids: players3,
      teamAssignments: teams3,
      nowMs: playNow + 200,
    });
    assert.equal(stale.ok, false);
    assert.equal(stale.conflict, true);

    // Moving an already-locked tile must be rejected
    const lockedIdx = Number(Object.keys(board3.lockedBySlot)[0]);
    const freeIdx = board3.slots.findIndex((_, idx) => !board3.lockedBySlot[String(idx)]);
    const moveLocked = applyWoodenPuzzleSwap({
      board: board3,
      actorUid: 'u1',
      fromSlot: lockedIdx,
      toSlot: freeIdx,
      actionId: 'act_locked',
      expectedRevision: board3.revision,
      mode: 'ffa',
      playerUids: players3,
      teamAssignments: teams3,
      nowMs: playNow + 300,
    });
    assert.equal(moveLocked.ok, false);
    assert.equal(moveLocked.invalid, true);

    // 4-player speed battle check with 30-piece alphabet board
    const players4 = ['p1', 'p2', 'p3', 'p4'];
    const teams4 = assignDefaultTeams(players4, 'ffa');
    let board4 = createInitialWoodenPuzzleBoard({
      sessionId: 'sess_4p',
      roomId: 'room_1',
      puzzleSize: 30,
      categoryId: 'alphabet',
      itemId: 'alpha_english_blocks',
      playStyle: 'speed_battle',
      mode: 'ffa',
      playerUids: players4,
      teamAssignments: teams4,
      seed: 303,
      startedAtMs: 1_000,
    });
    let t = board4.previewEndsAtMs + 100;
    for (let i = 0; i < 4; i += 1) {
      const [s1, s2] = findCorrectingSwap(board4.slots, board4.lockedBySlot);
      const res = applyWoodenPuzzleSwap({
        board: board4,
        actorUid: players4[i],
        fromSlot: s1,
        toSlot: s2,
        actionId: `p4_${i}`,
        expectedRevision: board4.revision,
        mode: 'ffa',
        playerUids: players4,
        teamAssignments: teams4,
        nowMs: t + i * 500,
      });
      assert.equal(res.ok, true);
      board4 = res.nextBoard!;
    }
    assert.ok(board4.placedCount >= 4);
    assert.equal(board4.movesCount, 4);
  });

  it('5. Computes accurate 2v2 team results, timer expiration, and draw detection', () => {
    const players = ['a1', 'b1', 'a2', 'b2'];
    const teams = assignDefaultTeams(players, '2v2');
    assert.equal(teams.a1, 'alpha');
    assert.equal(teams.a2, 'alpha');
    assert.equal(teams.b1, 'beta');
    assert.equal(teams.b2, 'beta');

    let board = createInitialWoodenPuzzleBoard({
      sessionId: 'sess_2v2',
      roomId: 'room_1',
      puzzleSize: 16,
      categoryId: 'diagrams',
      itemId: 'diag_solar_system',
      playStyle: 'speed_battle',
      mode: '2v2',
      playerUids: players,
      teamAssignments: teams,
      seed: 404,
      startedAtMs: 10_000,
    });

    // Alpha locks more pieces than Beta, then timer expires
    let nowMs = board.previewEndsAtMs + 100;
    for (const actor of ['a1', 'a2', 'a1', 'b1']) {
      const [s1, s2] = findCorrectingSwap(board.slots, board.lockedBySlot);
      const res = applyWoodenPuzzleSwap({
        board,
        actorUid: actor,
        fromSlot: s1,
        toSlot: s2,
        actionId: `t2v2_${actor}_${nowMs}`,
        expectedRevision: board.revision,
        mode: '2v2',
        playerUids: players,
        teamAssignments: teams,
        nowMs,
      });
      assert.equal(res.ok, true);
      board = res.nextBoard!;
      nowMs += 200;
    }

    // Cannot expire before matchEndsAtMs
    assert.equal(
      expireWoodenPuzzleBoardState({
        board,
        mode: '2v2',
        playerUids: players,
        teamAssignments: teams,
        nowMs: board.matchEndsAtMs - 1,
      }).ok,
      false,
    );

    // Expire cleanly at deadline
    const expired = expireWoodenPuzzleBoardState({
      board,
      mode: '2v2',
      playerUids: players,
      teamAssignments: teams,
      nowMs: board.matchEndsAtMs,
    });
    assert.equal(expired.ok, true);
    const finalBoard = expired.nextBoard!;
    assert.equal(finalBoard.status, 'expired');
    assert.equal(finalBoard.winnerTeam, 'alpha');
    assert.equal(finalBoard.isDraw, false);

    const summaries = calculateWoodenPuzzleSummaries({
      board: finalBoard,
      playerUids: players,
      teamAssignments: teams,
    });
    const teamSummaries = calculateWoodenPuzzleTeamSummaries(summaries);
    const alphaTeam = teamSummaries.find((t) => t.team === 'alpha')!;
    const betaTeam = teamSummaries.find((t) => t.team === 'beta')!;
    assert.ok(alphaTeam.lockedPieces > betaTeam.lockedPieces);
    assert.equal(alphaTeam.isWinner, true);
    assert.equal(betaTeam.isWinner, false);
    assert.equal(alphaTeam.provisionalPoints, alphaTeam.lockedPieces * 100);

    // Equal locked pieces => draw
    const drawOutcome = determineWoodenPuzzleWinner({
      board: {
        puzzleSize: 16,
        lockedBySlot: { '0': 'a1', '1': 'b1' },
      },
      mode: '2v2',
      playerUids: players,
      teamAssignments: teams,
    });
    assert.equal(drawOutcome.isDraw, true);
    assert.equal(drawOutcome.winnerTeam, '');

    // Swapping after expiry must fail
    const [s1, s2] = findCorrectingSwap(finalBoard.slots, finalBoard.lockedBySlot);
    assert.equal(
      applyWoodenPuzzleSwap({
        board: finalBoard,
        actorUid: 'a1',
        fromSlot: s1,
        toSlot: s2,
        actionId: 'after_expire',
        expectedRevision: finalBoard.revision,
        mode: '2v2',
        playerUids: players,
        teamAssignments: teams,
        nowMs: board.matchEndsAtMs + 500,
      }).ok,
      false,
    );
  });

  it('6. Handles reconnection thresholds, leaving players, and host migration during active turn', () => {
    const now = 2_000_000_000;
    assert.equal(
      resolveBrainConnectionState({ connected: true, lastHeartbeatAtMs: now - 3_000 }, now),
      'connected',
    );
    assert.equal(
      resolveBrainConnectionState(
        { connected: true, lastHeartbeatAtMs: now - BRAIN_SESSION_LIMITS.HEARTBEAT_RECONNECT_MS },
        now,
      ),
      'reconnecting',
    );

    const activePlayers = ['host', 'p2', 'p3'];
    const migrated = computeNextHostAfterLeave(activePlayers, 'host', 'host');
    assert.deepEqual(migrated, {
      nextPlayers: ['p2', 'p3'],
      nextHostUid: 'p2',
      shouldCancel: false,
    });

    // When a player leaves a turn-based board, applyWoodenPuzzleSwap filters departed players cleanly
    const teams = assignDefaultTeams(activePlayers, 'ffa');
    let board = createInitialWoodenPuzzleBoard({
      sessionId: 'sess_leave',
      roomId: 'room_1',
      puzzleSize: 16,
      categoryId: 'shapes',
      itemId: 'shape_marquetry',
      playStyle: 'turn_based',
      mode: 'ffa',
      playerUids: activePlayers,
      teamAssignments: teams,
      seed: 777,
      startedAtMs: 1_000,
    });
    const turnHolder = board.activeTurnUid;
    const remaining = activePlayers.filter((u) => u !== 'p3');
    if (turnHolder !== 'p3') {
      const [s1, s2] = findCorrectingSwap(board.slots, board.lockedBySlot);
      const res = applyWoodenPuzzleSwap({
        board,
        actorUid: turnHolder,
        fromSlot: s1,
        toSlot: s2,
        actionId: 'after_leave',
        expectedRevision: board.revision,
        mode: 'ffa',
        playerUids: remaining,
        teamAssignments: teams,
        nowMs: board.previewEndsAtMs + 100,
      });
      assert.equal(res.ok, true);
      board = res.nextBoard!;
      assert.equal(board.turnOrder.includes('p3'), false);
      assert.equal(remaining.includes(board.activeTurnUid), true);
    }
  });

  it('7. Enforces Stage 1 security rules, blueprint sync, Gaming World isolation, and Rooms preservation', () => {
    assert.equal(COLLECTIONS.BOARDS, 'boards');

    // Only Wooden Puzzle may be playable in Stage 1
    const playable = BRAIN_GAME_REGISTRY.filter((g) => isBrainGamePlayable(g));
    assert.deepEqual(
      playable.map((g) => g.id),
      ['wooden_puzzle'],
    );
    assert.equal(BRAIN_GAME_REGISTRY.filter((g) => g.status === 'planned').length, 15);

    const rules = readText('firestore.rules');
    assert.ok(rules.includes('function isValidWoodenPuzzleBoard(data, roomId, sessionId)'));
    assert.ok(rules.includes('match /boards/{boardId}'));
    assert.ok(rules.includes("boardId == 'main'"));
    assert.ok(rules.includes("incoming().status == 'preview'"));
    assert.ok(rules.includes("existing().status != 'solved'"));
    assert.ok(rules.includes("existing().status != 'expired'"));
    assert.ok(rules.includes('incoming().seed == existing().seed'));
    assert.ok(rules.includes('incoming().placedCount >= existing().placedCount'));
    assert.ok(rules.includes('incoming().movesCount <= existing().movesCount + 1'));

    const blueprint = JSON.parse(readText('firebase-blueprint.json')) as {
      entities: Record<string, unknown>;
      firestore: Record<string, unknown>;
    };
    assert.ok(blueprint.entities.WoodenPuzzleBoard);
    assert.ok(blueprint.firestore['/rooms/{roomId}/brainGames/{sessionId}/boards/{boardId}']);

    // Verify Rooms preserves chat, legacy GamesPanel, and existing VoiceCallManager stream reuse
    const roomsView = readText('src/features/rooms/RoomsView.tsx');
    assert.ok(roomsView.includes('GamesPanel'));
    assert.ok(roomsView.includes('BrainGamesHub'));

    const callOverlay = readText('src/features/roomGames/CallOverlayBar.tsx');
    assert.ok(callOverlay.includes('attachMediaStreamToVideo'));
    assert.ok(callOverlay.includes('micNotice'));

    const results = readText('src/features/roomGames/games/woodenPuzzle/WoodenPuzzleResults.tsx');
    assert.match(results, /provisional/i);

    // Ensure leaveBrainGameSession only mutates boards/main when leaving player holds the active turn
    const service = readText('src/services/roomBrainGameService.ts');
    assert.ok(service.includes('board.activeTurnUid === params.uid'));

    // Gaming World & legacy gameService preserved
    assert.equal(existsSync(join(ROOT, 'src/services/gameService.ts')), true);
    assert.equal(existsSync(join(ROOT, 'src/services/gamingRoomService.ts')), true);
    assert.ok(rules.includes('match /gamingRooms/{roomId}'));
  });
});
