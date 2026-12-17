import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import {
  GAMING_CATALOG,
  getGameById,
  isGamePlayable,
} from '../../features/gaming/gameRegistry';
import {
  getPictureRevealCategory,
  getPictureRevealItem,
  PICTURE_REVEAL_CATEGORIES,
  PICTURE_REVEAL_ITEMS,
} from '../../features/gaming/pictureReveal/pictureRevealCatalog';
import {
  buildFirstLetterHint,
  computePictureRevealPoints,
  determinePictureRevealWinner,
  getMultipleChoiceOptions,
  getPictureRevealDifficulty,
  isGuessCorrect,
  MAX_ROUND_POINTS,
  PICTURE_REVEAL_DIFFICULTIES,
  PICTURE_REVEAL_HINT_COSTS,
  pickEliminatedOptionIndexes,
  pickHelpfulUnrevealedTile,
  rankPictureRevealPlayers,
  selectRoundItemIds,
} from '../../features/gaming/pictureReveal/pictureRevealEngine';

describe('Picture Reveal Challenge — Registry & Catalog', () => {
  it('1. Registers Picture Reveal Challenge as playable in Challenge Games with voice & quick match', () => {
    const game = getGameById('challenge_picture_reveal');
    assert.ok(game);
    assert.equal(game.categoryId, 'challenge');
    assert.equal(game.status, 'playable');
    assert.equal(game.implemented, true);
    assert.equal(game.supportsVoiceChat, true);
    assert.equal(game.supportsQuickMatch, true);
    assert.equal(isGamePlayable(game), true);

    // Ensure no unbuilt games were falsely flipped to playable
    const playableIds = GAMING_CATALOG.filter((g) => isGamePlayable(g)).map((g) => g.id);
    assert.deepEqual(playableIds, ['puzzle_jigsaw_battle', 'challenge_picture_reveal']);
  });

  it('2. Includes all 11 required image categories with unique items and valid distractors', () => {
    const requiredIds = [
      'animals',
      'birds',
      'nature',
      'famous_places',
      'architecture',
      'food',
      'objects',
      'science',
      'space',
      'islamic_architecture',
      'general_knowledge',
    ];
    const actualIds = PICTURE_REVEAL_CATEGORIES.map((c) => c.id);
    for (const id of requiredIds) {
      assert.ok(actualIds.includes(id as (typeof actualIds)[number]), `Missing category: ${id}`);
      assert.ok(getPictureRevealCategory(id));
      const itemsInCat = PICTURE_REVEAL_ITEMS.filter((i) => i.categoryId === id);
      assert.ok(itemsInCat.length >= 2, `Category ${id} should have at least 2 items`);
    }

    const uniqueIds = new Set(PICTURE_REVEAL_ITEMS.map((i) => i.id));
    assert.equal(uniqueIds.size, PICTURE_REVEAL_ITEMS.length);

    for (const item of PICTURE_REVEAL_ITEMS) {
      assert.ok(item.answer.trim().length > 1);
      assert.equal(item.distractors.length, 3);
      assert.ok(!item.distractors.includes(item.answer));
      assert.equal(getPictureRevealItem(item.id).id, item.id);
    }
  });
});

describe('Picture Reveal Challenge — Gameplay Engine & Anti-Cheat Scoring', () => {
  it('3. Defines 4 distinct difficulty levels scaling grid size, attempts, hints, and multiplier', () => {
    assert.deepEqual(
      PICTURE_REVEAL_DIFFICULTIES.map((d) => d.id),
      ['easy', 'normal', 'hard', 'expert'],
    );
    const easy = getPictureRevealDifficulty('easy');
    const normal = getPictureRevealDifficulty('normal');
    const hard = getPictureRevealDifficulty('hard');
    const expert = getPictureRevealDifficulty('expert');

    assert.equal(easy.totalTiles, 9);
    assert.equal(normal.totalTiles, 16);
    assert.equal(hard.totalTiles, 25);
    assert.equal(expert.totalTiles, 36);

    assert.ok(easy.maxAttempts > expert.maxAttempts);
    assert.ok(easy.maxHints > expert.maxHints);
    assert.ok(expert.scoreMultiplier > hard.scoreMultiplier);
    assert.ok(hard.scoreMultiplier > normal.scoreMultiplier);
    assert.ok(normal.scoreMultiplier > easy.scoreMultiplier);
  });

  it('4. selectRoundItemIds returns deterministic unique items and biases hard/expert subjects on Expert', () => {
    const a = selectRoundItemIds({
      categoryFilter: 'all',
      difficulty: 'normal',
      roundCount: 5,
      seed: 123456,
    });
    const b = selectRoundItemIds({
      categoryFilter: 'all',
      difficulty: 'normal',
      roundCount: 5,
      seed: 123456,
    });
    assert.deepEqual(a, b);
    assert.equal(new Set(a).size, 5);

    const expertIds = selectRoundItemIds({
      categoryFilter: 'all',
      difficulty: 'expert',
      roundCount: 6,
      seed: 98765,
    });
    const firstItem = getPictureRevealItem(expertIds[0]);
    assert.ok(firstItem.tier === 'expert' || firstItem.tier === 'hard');
  });

  it('5. Validates canonical answers, aliases, article stripping, and 1-char typo tolerance', () => {
    const eiffel = getPictureRevealItem('places_eiffel');
    assert.equal(isGuessCorrect('Eiffel Tower', eiffel), true);
    assert.equal(isGuessCorrect('the eiffel tower!', eiffel), true);
    assert.equal(isGuessCorrect('eiffel', eiffel), true);
    assert.equal(isGuessCorrect('Eifel Tower', eiffel), true);
    assert.equal(isGuessCorrect('Big Ben', eiffel), false);
    assert.equal(isGuessCorrect('', eiffel), false);
  });

  it('6. Hints work deterministically across clients (first letter, 50/50, bonus center tile)', () => {
    assert.equal(buildFirstLetterHint('Eiffel Tower'), 'E _ _ _ _ _   T _ _ _ _');
    assert.deepEqual(Object.keys(PICTURE_REVEAL_HINT_COSTS), [
      'reveal_tile',
      'show_category',
      'first_letter',
      'remove_options',
    ]);

    const item = getPictureRevealItem('animals_panda');
    const opts1 = getMultipleChoiceOptions(item, 'match_abc_0');
    const opts2 = getMultipleChoiceOptions(item, 'match_abc_0');
    assert.deepEqual(opts1, opts2);
    assert.equal(opts1.length, 4);
    assert.ok(opts1.includes(item.answer));

    const elim = pickEliminatedOptionIndexes(opts1, item.answer, []);
    assert.equal(elim.length, 2);
    for (const idx of elim) {
      assert.notEqual(opts1[idx], item.answer);
    }

    assert.equal(pickHelpfulUnrevealedTile(3, 3, []), 4);
    const next = pickHelpfulUnrevealedTile(3, 3, [4]);
    assert.ok(next !== null && next !== 4);
  });

  it('7. Scoring rewards fewer revealed tiles, scales by difficulty, deducts hints, and stays <= MAX_ROUND_POINTS', () => {
    const early = computePictureRevealPoints({
      difficulty: 'normal',
      totalTiles: 16,
      revealedCount: 2,
      attemptsRemaining: 4,
      responseSec: 10,
      hintsUsed: 0,
    });
    const late = computePictureRevealPoints({
      difficulty: 'normal',
      totalTiles: 16,
      revealedCount: 14,
      attemptsRemaining: 4,
      responseSec: 10,
      hintsUsed: 0,
    });
    const withHints = computePictureRevealPoints({
      difficulty: 'normal',
      totalTiles: 16,
      revealedCount: 2,
      attemptsRemaining: 4,
      responseSec: 10,
      hintsUsed: 2,
    });
    const expertMax = computePictureRevealPoints({
      difficulty: 'expert',
      totalTiles: 36,
      revealedCount: 0,
      attemptsRemaining: 2,
      responseSec: 1,
      hintsUsed: 0,
    });

    assert.ok(early > late);
    assert.ok(early > withHints);
    assert.ok(expertMax <= MAX_ROUND_POINTS);
    assert.ok(late >= 100);
  });

  it('8. Ranks multiplayer standings and identifies the verified winner accurately', () => {
    const standings = rankPictureRevealPlayers({
      playerUids: ['u1', 'u2', 'u3'],
      playerScores: { u1: 1200, u2: 2450, u3: 2450 },
      playerCorrectCount: { u1: 1, u2: 2, u3: 3 },
      playerTilesRevealed: { u1: 5, u2: 4, u3: 3 },
    });
    assert.equal(standings[0].uid, 'u3');
    assert.equal(standings[1].uid, 'u2');
    assert.equal(standings[2].uid, 'u1');
    assert.equal(
      determinePictureRevealWinner({
        playerUids: ['u1', 'u2', 'u3'],
        playerScores: { u1: 1200, u2: 2450, u3: 2450 },
        playerCorrectCount: { u1: 1, u2: 2, u3: 3 },
        playerTilesRevealed: { u1: 5, u2: 4, u3: 3 },
      }),
      'u3',
    );
  });
});

describe('Picture Reveal Challenge — Zero-Trust Security Rules & Blueprint Coverage', () => {
  it('9. Enforces room-member access, turn lock, append-only tile reveals, score cap, and immutable guesses', () => {
    const rules = readFileSync(join(process.cwd(), 'firestore.rules'), 'utf8');
    assert.ok(rules.includes('match /pictureRevealMatch/{matchDocId}'));
    assert.ok(rules.includes('match /pictureRevealGuesses/{guessId}'));
    assert.ok(rules.includes('isValidPictureRevealMatch'));
    assert.ok(rules.includes('isValidPictureRevealGuess'));
    assert.ok(rules.includes('existing().turnUid == request.auth.uid'));
    assert.ok(rules.includes('incoming().revealedTiles.hasAll(existing().revealedTiles)'));
    assert.ok(rules.includes('<= 3000'));
    assert.ok(rules.includes('allow update: if false;'));
  });

  it('10. Maps PictureRevealMatch and PictureRevealGuess collections in firebase-blueprint.json', () => {
    const blueprint = JSON.parse(
      readFileSync(join(process.cwd(), 'firebase-blueprint.json'), 'utf8'),
    );
    assert.ok(blueprint.entities.PictureRevealMatch);
    assert.ok(blueprint.entities.PictureRevealGuess);
    assert.ok(blueprint.firestore['/gamingRooms/{roomId}/pictureRevealMatch/{matchDocId}']);
    assert.ok(blueprint.firestore['/gamingRooms/{roomId}/pictureRevealGuesses/{guessId}']);
  });
});
