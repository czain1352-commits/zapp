import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { getGameById, isGamePlayable } from '../../features/gaming/gameRegistry';
import {
  BOARD_FRAME,
  BOARD_WORLD,
  computeCoopContributions,
  computeJigsawScore,
  createInitialPieces,
  determineBattleWinner,
  generatePuzzleBlueprint,
  JIGSAW_DIFFICULTIES,
  MAX_JIGSAW_HINTS,
  MAX_JIGSAW_SCORE,
  movePieceGroup,
  rankBattlePlayers,
  rotatePieceGroup,
  trySnapAndMerge,
} from '../../features/gaming/jigsaw/jigsawEngine';
import {
  DEFAULT_JIGSAW_STUDIO_PREFS,
  jigsawAudio,
  loadJigsawStudioPreferences,
} from '../../features/gaming/jigsaw/jigsawAudio';
import {
  getJigsawEnvironment,
  JIGSAW_STUDIO_ENVIRONMENTS,
} from '../../features/gaming/jigsaw/jigsawEnvironments';
import {
  JIGSAW_BUILTIN_IMAGES,
  JIGSAW_IMAGE_CATEGORIES,
  JIGSAW_NATURE_STUDIO_PHOTOS,
  MAX_UPLOAD_RAW_BYTES,
  validateUploadedImageMeta,
} from '../../features/gaming/jigsaw/jigsawImages';
import { JigsawDifficultyId, JigsawPlayerProgressDoc } from '../../models/types';

describe('Jigsaw Puzzle Battle — Engine, Multiplayer Sync & Security', () => {
  it('1. Registers Jigsaw Puzzle Battle as a playable Puzzle Game with real component', () => {
    const game = getGameById('puzzle_jigsaw_battle');
    assert.ok(game, 'Expected puzzle_jigsaw_battle in GAMING_CATALOG');
    assert.equal(game.categoryId, 'puzzle');
    assert.equal(game.implemented, true);
    assert.equal(game.status, 'playable');
    assert.equal(game.supportsVoiceChat, true);
    assert.equal(isGamePlayable(game), true);
  });

  it('2. Generates exact piece counts (12, 24, 48, 96, 150) with authentic interlocking opposing edges and flat outer borders', () => {
    const expected: Record<JigsawDifficultyId, { cols: number; rows: number; total: number }> = {
      easy: { cols: 4, rows: 3, total: 12 },
      normal: { cols: 6, rows: 4, total: 24 },
      medium: { cols: 8, rows: 6, total: 48 },
      hard: { cols: 12, rows: 8, total: 96 },
      expert: { cols: 15, rows: 10, total: 150 },
    };

    assert.equal(JIGSAW_DIFFICULTIES.length, 5);

    for (const cfg of JIGSAW_DIFFICULTIES) {
      const exp = expected[cfg.id];
      assert.equal(cfg.cols, exp.cols);
      assert.equal(cfg.rows, exp.rows);
      assert.equal(cfg.totalPieces, exp.total);

      const bp = generatePuzzleBlueprint(cfg.id, 424242);
      assert.equal(bp.pieces.length, exp.total);

      // Verify outer borders are strictly flat (0) and every internal seam strictly opposes (+1 <-> -1)
      let nonFlatInternalCount = 0;
      for (const p of bp.pieces) {
        if (p.row === 0) assert.equal(p.edges.top, 0);
        if (p.row === bp.rows - 1) assert.equal(p.edges.bottom, 0);
        if (p.col === 0) assert.equal(p.edges.left, 0);
        if (p.col === bp.cols - 1) assert.equal(p.edges.right, 0);

        if (p.col < bp.cols - 1) {
          const rightNeighbor = bp.pieces[p.row * bp.cols + (p.col + 1)];
          assert.ok(p.edges.right === 1 || p.edges.right === -1);
          assert.equal(p.edges.right, -rightNeighbor.edges.left);
          nonFlatInternalCount++;
        }
        if (p.row < bp.rows - 1) {
          const bottomNeighbor = bp.pieces[(p.row + 1) * bp.cols + p.col];
          assert.ok(p.edges.bottom === 1 || p.edges.bottom === -1);
          assert.equal(p.edges.bottom, -bottomNeighbor.edges.top);
          nonFlatInternalCount++;
        }
      }
      assert.ok(nonFlatInternalCount > 0);
    }
  });

  it('3. Produces deterministic identical piece layouts for multiplayer players sharing the same seed', () => {
    const seed = 987654321;
    const bpA = generatePuzzleBlueprint('medium', seed);
    const bpB = generatePuzzleBlueprint('medium', seed);
    assert.deepEqual(bpA.pieces, bpB.pieces);

    const piecesA = createInitialPieces(bpA, true, seed);
    const piecesB = createInitialPieces(bpB, true, seed);
    assert.deepEqual(piecesA, piecesB);

    // Every initial piece stays inside Firestore-enforced logical world bounds
    for (const p of piecesA) {
      assert.ok(p.x >= BOARD_WORLD.minX && p.x <= BOARD_WORLD.maxX);
      assert.ok(p.y >= BOARD_WORLD.minY && p.y <= BOARD_WORLD.maxY);
      assert.ok([0, 90, 180, 270].includes(p.rotation));
    }
  });

  it('4. Handles drag movement, 90-degree rotation, board snap lock, and neighbor cluster merging cleanly', () => {
    const bp = generatePuzzleBlueprint('easy', 12345);
    const initial = createInitialPieces(bp, false, 12345);

    // Move piece 0 to near its target slot, verify board snap lock
    const p0 = initial[0];
    const bp0 = bp.pieces[0];
    const movedNearTarget = movePieceGroup(
      initial,
      p0.groupId,
      bp0.targetX + 8 - p0.x,
      bp0.targetY - 6 - p0.y,
    );
    const lockRes = trySnapAndMerge(movedNearTarget, p0.groupId, bp, 'alice');
    assert.equal(lockRes.snapped, true);
    assert.deepEqual(lockRes.newlyLockedIds, [0]);
    const locked0 = lockRes.pieces.find((p) => p.pieceIndex === 0)!;
    assert.equal(locked0.locked, true);
    assert.equal(locked0.x, bp0.targetX);
    assert.equal(locked0.y, bp0.targetY);
    assert.equal(locked0.placedByUid, 'alice');

    // Test rotation preventing premature snap until rotated upright (0 deg)
    const rotatedPieces = rotatePieceGroup(lockRes.pieces, 1, bp);
    assert.equal(rotatedPieces.find((p) => p.pieceIndex === 1)!.rotation, 90);
    const bp1 = bp.pieces[1];
    const p1Rot = rotatedPieces.find((p) => p.pieceIndex === 1)!;
    const movedRotated = movePieceGroup(
      rotatedPieces,
      p1Rot.groupId,
      bp1.targetX - p1Rot.x,
      bp1.targetY - p1Rot.y,
    );
    const noSnapWhileRotated = trySnapAndMerge(movedRotated, p1Rot.groupId, bp, 'alice');
    assert.equal(noSnapWhileRotated.newlyLockedIds.length, 0);

    // Rotate 3 more times (90 -> 180 -> 270 -> 0) and verify snap succeeds
    let upright = noSnapWhileRotated.pieces;
    upright = rotatePieceGroup(upright, 1, bp);
    upright = rotatePieceGroup(upright, 1, bp);
    upright = rotatePieceGroup(upright, 1, bp);
    assert.equal(upright.find((p) => p.pieceIndex === 1)!.rotation, 0);
    const snappedAfterRotate = trySnapAndMerge(upright, 1, bp, 'alice');
    assert.deepEqual(snappedAfterRotate.newlyLockedIds, [1]);

    // Test unlocked neighbor piece-to-piece cluster merging (piece 5 & piece 6 away from board)
    const testPieces = snappedAfterRotate.pieces.map((p) => {
      if (p.pieceIndex === 5) return { ...p, x: BOARD_FRAME.x - 180, y: 300, rotation: 0 as const };
      if (p.pieceIndex === 6) {
        return {
          ...p,
          x: BOARD_FRAME.x - 180 + bp.pieceWidth + 5,
          y: 304,
          rotation: 0 as const,
        };
      }
      return p;
    });
    const mergeRes = trySnapAndMerge(testPieces, 6, bp, 'bob');
    assert.equal(mergeRes.mergedCount, 1);
    const merged5 = mergeRes.pieces.find((p) => p.pieceIndex === 5)!;
    const merged6 = mergeRes.pieces.find((p) => p.pieceIndex === 6)!;
    assert.equal(merged5.groupId, merged6.groupId);
    assert.equal(merged5.locked, false);
    assert.equal(Math.round(merged6.x - merged5.x), Math.round(bp.pieceWidth));
  });

  it('5. Computes bounded verified scores, competitive Battle winners, and Co-op player contributions', () => {
    const score = computeJigsawScore({
      placedCount: 48,
      totalPieces: 48,
      difficulty: 'medium',
      comboCount: 20,
      hintsUsed: 1,
      elapsedSec: 180,
      completed: true,
    });
    assert.ok(score > 0 && score <= MAX_JIGSAW_SCORE);

    const progressList: JigsawPlayerProgressDoc[] = [
      {
        uid: 'bob',
        matchId: 'm1',
        placedPieceIds: Array.from({ length: 24 }, (_, i) => i),
        placedCount: 24,
        comboCount: 10,
        hintsUsed: 0,
        score: 4800,
        completed: true,
        completedAtMs: 1_750_000_200_000,
      },
      {
        uid: 'alice',
        matchId: 'm1',
        placedPieceIds: Array.from({ length: 24 }, (_, i) => i),
        placedCount: 24,
        comboCount: 8,
        hintsUsed: 1,
        score: 4600,
        completed: true,
        completedAtMs: 1_750_000_100_000, // Finished earlier -> wins tie
      },
      {
        uid: 'charlie',
        matchId: 'm1',
        placedPieceIds: [0, 1, 2, 3],
        placedCount: 4,
        comboCount: 2,
        hintsUsed: 0,
        score: 600,
        completed: false,
        completedAtMs: 0,
      },
    ];

    assert.equal(determineBattleWinner(progressList, 24), 'alice');
    const ranked = rankBattlePlayers(progressList, 24);
    assert.deepEqual(
      ranked.map((r) => r.uid),
      ['alice', 'bob', 'charlie'],
    );

    // Co-op contribution breakdown
    const bp = generatePuzzleBlueprint('easy', 77);
    const coopPieces = createInitialPieces(bp, false, 77).map((p, idx) => ({
      ...p,
      locked: true,
      placedByUid: idx < 8 ? 'alice' : 'bob',
    }));
    const contribs = computeCoopContributions(coopPieces, ['alice', 'bob'], 'easy', 95);
    assert.equal(contribs[0].uid, 'alice');
    assert.equal(contribs[0].placedCount, 8);
    assert.equal(contribs[1].uid, 'bob');
    assert.equal(contribs[1].placedCount, 4);
    assert.equal(MAX_JIGSAW_HINTS, 3);
  });

  it('6. Covers all 9 studio image categories and validates custom uploads strictly', () => {
    const catIds = JIGSAW_IMAGE_CATEGORIES.map((c) => c.id);
    assert.deepEqual(catIds, [
      'wildlife',
      'nature',
      'landscapes',
      'architecture',
      'space',
      'vehicles',
      'animals',
      'islamic',
      'geometric',
    ]);
    assert.ok(JIGSAW_BUILTIN_IMAGES.length >= 19);
    assert.ok(JIGSAW_NATURE_STUDIO_PHOTOS.length >= 7);
    for (const photo of JIGSAW_NATURE_STUDIO_PHOTOS) {
      assert.ok(photo.assetUrl && photo.assetUrl.length > 0, `Nature Studio photo ${photo.id} must have a real photographic assetUrl`);
    }
    for (const cat of JIGSAW_IMAGE_CATEGORIES) {
      const imgs = JIGSAW_BUILTIN_IMAGES.filter((img) => img.categoryId === cat.id);
      assert.ok(imgs.length >= 1, `Category ${cat.id} should include at least 1 curated artwork`);
    }

    assert.equal(validateUploadedImageMeta({ type: 'image/jpeg', size: 512_000 }).ok, true);
    assert.equal(validateUploadedImageMeta({ type: 'image/png', size: 1_000_000 }).ok, true);
    assert.equal(validateUploadedImageMeta({ type: 'image/webp', size: 250_000 }).ok, true);
    assert.equal(validateUploadedImageMeta({ type: 'image/svg+xml', size: 10_000 }).ok, false);
    assert.equal(validateUploadedImageMeta({ type: 'application/pdf', size: 10_000 }).ok, false);
    assert.equal(
      validateUploadedImageMeta({ type: 'image/jpeg', size: MAX_UPLOAD_RAW_BYTES + 1 }).ok,
      false,
    );
    assert.equal(validateUploadedImageMeta({ type: 'image/png', size: 0 }).ok, false);
  });

  it('7. Enforces hardened Firestore rules and blueprint entries for Jigsaw multiplayer collections', () => {
    const root = process.cwd();
    const rules = readFileSync(join(root, 'firestore.rules'), 'utf8');
    const blueprint = JSON.parse(readFileSync(join(root, 'firebase-blueprint.json'), 'utf8'));

    assert.ok(rules.includes('function isValidJigsawMatch(data, roomId)'));
    assert.ok(rules.includes('function isValidJigsawProgress(data, uid)'));
    assert.ok(rules.includes('function isValidJigsawCoopPiece(data)'));
    assert.ok(rules.includes('match /jigsawMatch/{matchDocId}'));
    assert.ok(rules.includes('match /jigsawProgress/{uid}'));
    assert.ok(rules.includes('match /jigsawBoard/{pieceId}'));
    assert.ok(rules.includes('data.totalPieces in [12, 24, 48, 96, 150]'));
    assert.ok(rules.includes('data.placedCount == data.placedPieceIds.size()'));
    assert.ok(rules.includes('existing().heldExpiresAtMs < request.time.toMillis()'));

    assert.ok(blueprint.entities.JigsawMatch);
    assert.ok(blueprint.entities.JigsawPlayerProgress);
    assert.ok(blueprint.entities.JigsawCoopPiece);
    assert.ok(blueprint.firestore['/gamingRooms/{roomId}/jigsawMatch/{matchDocId}']);
    assert.ok(blueprint.firestore['/gamingRooms/{roomId}/jigsawProgress/{uid}']);
    assert.ok(blueprint.firestore['/gamingRooms/{roomId}/jigsawBoard/{pieceId}']);
  });

  it('8. Exposes all 5 studio environments and keeps background music OFF by default with bounded volume sliders', () => {
    const envIds = JIGSAW_STUDIO_ENVIRONMENTS.map((e) => e.id);
    assert.deepEqual(envIds, [
      'luxury_wood',
      'modern_studio',
      'dark_studio',
      'nature_retreat',
      'minimal_studio',
    ]);
    for (const id of envIds) {
      assert.equal(getJigsawEnvironment(id).id, id);
    }

    assert.equal(DEFAULT_JIGSAW_STUDIO_PREFS.musicEnabled, false);
    const loaded = loadJigsawStudioPreferences();
    assert.equal(loaded.musicEnabled, false);

    const updated = jigsawAudio.updatePreferences({
      musicVolume: 145,
      sfxVolume: -12,
      voiceVolume: 82,
      environmentId: 'nature_retreat',
    });
    assert.equal(updated.musicVolume, 100);
    assert.equal(updated.sfxVolume, 0);
    assert.equal(updated.voiceVolume, 82);
    assert.equal(updated.environmentId, 'nature_retreat');

    // Restore clean defaults
    jigsawAudio.updatePreferences({ ...DEFAULT_JIGSAW_STUDIO_PREFS });
  });
});
