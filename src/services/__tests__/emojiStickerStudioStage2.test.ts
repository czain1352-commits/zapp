import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { resolveZappAssetUrl } from '../../features/chat/catalog/assetUrl';
import {
  EMOJI_STUDIO_CATEGORIES,
  GENERATED_3D_EMOJIS,
  getEmojiCatalogStats,
  queryStudioEmojis,
  STUDIO_EMOJIS,
} from '../../features/chat/catalog/emojiCatalog';
import {
  GENERATED_3D_STICKERS,
  getStickerCatalogStats,
  queryStudioStickers,
  STICKER_PACK_MANIFESTS,
  STICKER_STUDIO_CATEGORIES,
  STUDIO_STICKERS,
} from '../../features/chat/catalog/stickerCatalog';
import {
  formatZappTextPreview,
  isZappEmojiOnlyMessage,
  parseZappEmojiSegments,
  ZAPP_EMOJIS,
} from '../../features/chat/zappEmojis';
import {
  STUDIO_RASTER_STICKER_PATHS,
  ZAPP_BUILTIN_STICKERS,
  ZAPP_STICKER_PACKS,
} from '../../features/chat/zappStickers';

const ROOT = path.resolve(import.meta.dirname, '../../..');

describe('Stage 2 — Zapp Emoji & Sticker Studio Foundation', () => {
  it('defines 30 emoji categories and 28 sticker categories with 2,000+/3,000+ planned capacity', () => {
    assert.equal(EMOJI_STUDIO_CATEGORIES.length, 30);
    assert.equal(STICKER_STUDIO_CATEGORIES.length, 28);

    const emojiStats = getEmojiCatalogStats();
    assert.ok(emojiStats.plannedCapacity >= 2000, `Expected >= 2000 emoji capacity, got ${emojiStats.plannedCapacity}`);
    assert.equal(emojiStats.legacySvgCount, 42);
    assert.equal(emojiStats.generatedRasterCount, GENERATED_3D_EMOJIS.length);
    assert.equal(
      emojiStats.totalAvailableCount,
      emojiStats.legacySvgCount + emojiStats.generatedRasterCount,
    );
    assert.equal(
      emojiStats.remainingPlannedCount,
      emojiStats.plannedCapacity - emojiStats.totalAvailableCount,
    );

    const stickerStats = getStickerCatalogStats();
    assert.ok(stickerStats.plannedCapacity >= 3000, `Expected >= 3000 sticker capacity, got ${stickerStats.plannedCapacity}`);
    assert.equal(stickerStats.legacySvgCount, 20);
    assert.equal(stickerStats.generatedRasterCount, GENERATED_3D_STICKERS.length);
    assert.equal(
      stickerStats.totalAvailableCount,
      stickerStats.legacySvgCount + stickerStats.generatedRasterCount,
    );
  });

  it('preserves all legacy emoji tokens, sticker packs, and sticker IDs untouched', () => {
    assert.equal(ZAPP_EMOJIS.length, 42);
    assert.equal(ZAPP_STICKER_PACKS.length, 4);
    assert.equal(ZAPP_BUILTIN_STICKERS.length, 20);

    const legacyParsed = parseZappEmojiSegments('Hey :z_happy: :z_bolt:!');
    assert.equal(legacyParsed.length, 5);
    assert.equal(legacyParsed[1].type, 'emoji');
    assert.equal(legacyParsed[3].type, 'emoji');
    assert.equal(isZappEmojiOnlyMessage(':z_happy: :z_fire:'), true);
    assert.ok(formatZappTextPreview(':z_happy:').length > 0);
  });

  it('parses and previews new 3D WebP studio emoji tokens cleanly', () => {
    const segs = parseZappEmojiSegments(':z_spark_fox_smile: :z_volt_gem:');
    assert.equal(segs.length, 3);
    assert.equal(segs[0].type, 'studio_emoji');
    assert.equal(segs[2].type, 'studio_emoji');
    assert.equal(isZappEmojiOnlyMessage(':z_spark_fox_smile: :z_volt_gem:'), true);
    assert.equal(isZappEmojiOnlyMessage('hello :z_spark_fox_smile:'), false);
    assert.ok(formatZappTextPreview(':z_spark_fox_smile:').includes('🦊'));
  });

  it('verifies every generated 3D WebP asset exists on disk (zero fake/duplicate paths)', () => {
    const seenPaths = new Set<string>();
    for (const e of GENERATED_3D_EMOJIS) {
      assert.ok(e.thumbPath && e.fullPath);
      assert.ok(!seenPaths.has(e.thumbPath), `Duplicate thumbPath: ${e.thumbPath}`);
      assert.ok(!seenPaths.has(e.fullPath), `Duplicate fullPath: ${e.fullPath}`);
      seenPaths.add(e.thumbPath);
      seenPaths.add(e.fullPath);
      assert.ok(fs.existsSync(path.join(ROOT, 'public', e.thumbPath)), `Missing ${e.thumbPath}`);
      assert.ok(fs.existsSync(path.join(ROOT, 'public', e.fullPath)), `Missing ${e.fullPath}`);
      assert.ok(/^[a-z0-9_]+$/.test(e.id));
    }

    for (const s of GENERATED_3D_STICKERS) {
      assert.ok(s.thumbPath && s.fullPath);
      assert.ok(!seenPaths.has(s.thumbPath), `Duplicate thumbPath: ${s.thumbPath}`);
      assert.ok(!seenPaths.has(s.fullPath), `Duplicate fullPath: ${s.fullPath}`);
      seenPaths.add(s.thumbPath);
      seenPaths.add(s.fullPath);
      assert.ok(fs.existsSync(path.join(ROOT, 'public', s.thumbPath)), `Missing ${s.thumbPath}`);
      assert.ok(fs.existsSync(path.join(ROOT, 'public', s.fullPath)), `Missing ${s.fullPath}`);
      assert.ok(/^[a-zA-Z0-9_-]+$/.test(s.id), `Invalid Firestore stickerId: ${s.id}`);
      assert.ok(/^[a-zA-Z0-9_-]+$/.test(s.packId), `Invalid Firestore packId: ${s.packId}`);
      assert.ok(STUDIO_RASTER_STICKER_PATHS[s.id], `Missing renderer path map for ${s.id}`);
    }
  });

  it('keeps pack statuses strictly consistent with verified stickers', () => {
    for (const pack of STICKER_PACK_MANIFESTS) {
      if (pack.status === 'planned') {
        assert.equal(pack.stickerIds.length, 0, `Planned pack ${pack.id} must not fake ready stickers`);
      } else {
        assert.ok(pack.stickerIds.length > 0, `Generated pack ${pack.id} must contain verified stickers`);
      }
      assert.ok(pack.plannedCount >= pack.stickerIds.length);
    }

    const readyIds = new Set(STUDIO_STICKERS.map((s) => s.id));
    assert.equal(readyIds.size, STUDIO_STICKERS.length, 'No duplicate sticker IDs allowed');
    const emojiIds = new Set(STUDIO_EMOJIS.map((e) => e.id));
    assert.equal(emojiIds.size, STUDIO_EMOJIS.length, 'No duplicate emoji IDs allowed');
  });

  it('supports instant search, collections, category filtering, and pagination', () => {
    const foxSearch = queryStudioEmojis({ search: 'spark fox' });
    assert.ok(foxSearch.total >= 1);
    assert.ok(foxSearch.items.some((e) => e.id === 'spark_fox_smile'));

    const exclusiveEmojis = queryStudioEmojis({ collection: 'exclusive' });
    assert.ok(exclusiveEmojis.items.some((e) => e.id === 'volt_gem'));

    const page1 = queryStudioEmojis({ page: 1, pageSize: 10 });
    assert.equal(page1.items.length, 10);
    assert.equal(page1.hasMore, true);

    const owlSearch = queryStudioStickers({ search: 'lantern' });
    assert.ok(owlSearch.total >= 1);
    assert.ok(owlSearch.items.some((s) => s.id === 'astro_owl_wave'));

    const foundersPack = STICKER_PACK_MANIFESTS.find((p) => p.id === 'zapp_3d_founders');
    assert.ok(foundersPack);
    const packFiltered = queryStudioStickers({ packId: 'zapp_3d_founders' });
    assert.equal(packFiltered.total, foundersPack.stickerIds.length);
  });

  it('resolves asset URLs safely and preserves sole chat-icon access + Firebase Storage export', () => {
    const resolved = resolveZappAssetUrl('assets/zapp-studio/emojis/thumb/spark_fox_smile.webp');
    assert.ok(resolved.endsWith('assets/zapp-studio/emojis/thumb/spark_fox_smile.webp'));
    assert.equal(
      resolveZappAssetUrl('https://example.com/a.webp'),
      'https://example.com/a.webp',
    );

    const appSource = fs.readFileSync(path.join(ROOT, 'src/App.tsx'), 'utf8');
    assert.ok(!appSource.includes('EmojiStickerPicker'), 'Picker must NOT be added to main App nav/settings');
    assert.ok(!appSource.includes('StickerPackManager'), 'Pack Manager must NOT be added to main App nav/settings');

    const composerSource = fs.readFileSync(path.join(ROOT, 'src/features/chat/ChatComposer.tsx'), 'utf8');
    assert.ok(composerSource.includes('React.lazy('), 'EmojiStickerPicker must be lazy-loaded');
    assert.ok(composerSource.includes('Open Zapp Emojis and Stickers'), 'Existing emoji button must remain intact');
    assert.ok(!composerSource.includes('Zapp Stickers'), 'Duplicate attach-menu Zapp Stickers trigger must be removed');

    const emojiRendererSource = fs.readFileSync(path.join(ROOT, 'src/features/chat/ZappEmojiRenderer.tsx'), 'utf8');
    assert.ok(emojiRendererSource.includes('onError='), 'ZappEmojiIcon must gracefully handle raster load errors');

    const stickerRendererSource = fs.readFileSync(path.join(ROOT, 'src/features/chat/zappStickers.tsx'), 'utf8');
    assert.ok(stickerRendererSource.includes('onError='), 'ZappStickerArt must gracefully handle raster load errors');

    const firebaseSource = fs.readFileSync(path.join(ROOT, 'src/core/firebase.ts'), 'utf8');
    assert.ok(
      firebaseSource.includes('export const storage: FirebaseStorage = getStorage(app);'),
      'Firebase Storage export must remain intact',
    );
  });
});
