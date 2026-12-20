import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { EMOJI_STUDIO_CATEGORIES, GENERATED_3D_EMOJIS } from '../../features/chat/catalog/emojiCatalog';
import {
  FACTORY_GENERATED_EMOJIS,
  FACTORY_GENERATED_STICKERS,
  FACTORY_RASTER_EMOJI_META,
  FACTORY_RASTER_STICKER_PATHS,
} from '../../features/chat/catalog/generatedManifest';
import { GENERATED_3D_STICKERS, STICKER_STUDIO_CATEGORIES } from '../../features/chat/catalog/stickerCatalog';

const ROOT = path.resolve(import.meta.dirname, '../../..');
const MANIFEST_PATH = path.join(ROOT, 'scripts/zapp-studio-factory/manifest.json');
const QUEUE_PATH = path.join(ROOT, 'scripts/zapp-studio-factory/queue.json');

interface FactoryAsset {
  id: string;
  type: 'emoji' | 'sticker';
  category: string;
  thumbPath: string;
  fullPath: string;
  status: string;
  qc: {
    passed: boolean;
    exists: boolean;
    readable: boolean;
    hasTransparency: boolean;
    width: number;
    height: number;
    thumbWidth: number;
    thumbHeight: number;
    sha256: string;
  };
}

describe('Zapp Emoji & Sticker Factory — Integrity & Consistency', () => {
  it('manifest.json, queue.json, and generatedManifest.ts match 1:1 with zero duplicates', () => {
    const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8')) as { assets: FactoryAsset[] };
    const queue = JSON.parse(fs.readFileSync(QUEUE_PATH, 'utf8')) as {
      progress: { completed: number; completedEmojis: number; completedStickers: number; failed: number; rejectedDuplicates: number };
    };

    const completed = manifest.assets.filter((a) => a.status === 'completed');
    const emojis = completed.filter((a) => a.type === 'emoji');
    const stickers = completed.filter((a) => a.type === 'sticker');

    assert.equal(queue.progress.completed, completed.length);
    assert.equal(queue.progress.completedEmojis, emojis.length);
    assert.equal(queue.progress.completedStickers, stickers.length);
    assert.equal(FACTORY_GENERATED_EMOJIS.length, emojis.length);
    assert.equal(FACTORY_GENERATED_STICKERS.length, stickers.length);
    assert.equal(GENERATED_3D_EMOJIS.length, emojis.length);
    assert.equal(GENERATED_3D_STICKERS.length, stickers.length);
    assert.equal(Object.keys(FACTORY_RASTER_EMOJI_META).length, emojis.length);
    assert.equal(Object.keys(FACTORY_RASTER_STICKER_PATHS).length, stickers.length);

    const hashes = new Set<string>();
    const ids = new Set<string>();
    for (const a of completed) {
      assert.equal(a.qc.passed, true, `Asset ${a.id} failed QC`);
      assert.equal(a.qc.exists, true);
      assert.equal(a.qc.readable, true);
      assert.equal(a.qc.hasTransparency, true, `Asset ${a.id} lacks alpha transparency`);
      assert.equal(a.qc.width, 384);
      assert.equal(a.qc.height, 384);
      assert.equal(a.qc.thumbWidth, 128);
      assert.equal(a.qc.thumbHeight, 128);
      assert.ok(/^[a-zA-Z0-9_-]+$/.test(a.id), `Invalid Firestore-safe ID: ${a.id}`);
      assert.ok(!hashes.has(a.qc.sha256), `Duplicate SHA-256 detected for ${a.id}`);
      assert.ok(!ids.has(`${a.type}:${a.id}`), `Duplicate ID detected for ${a.type}:${a.id}`);
      hashes.add(a.qc.sha256);
      ids.add(`${a.type}:${a.id}`);
      assert.ok(fs.existsSync(path.join(ROOT, 'public', a.fullPath)), `Missing full WebP ${a.fullPath}`);
      assert.ok(fs.existsSync(path.join(ROOT, 'public', a.thumbPath)), `Missing thumb WebP ${a.thumbPath}`);
    }
  });

  it('populates every single one of the 30 emoji categories and 28 sticker categories with genuine 3D artwork', () => {
    const emojiCats = new Set(FACTORY_GENERATED_EMOJIS.map((e) => e.category));
    const missingEmojiCats = EMOJI_STUDIO_CATEGORIES.filter((c) => !emojiCats.has(c.id)).map((c) => c.id);
    assert.deepEqual(missingEmojiCats, [], `Missing 3D artwork for emoji categories: ${missingEmojiCats.join(', ')}`);

    const stickerCats = new Set(FACTORY_GENERATED_STICKERS.map((s) => s.category));
    const missingStickerCats = STICKER_STUDIO_CATEGORIES.filter((c) => !stickerCats.has(c.id)).map((c) => c.id);
    assert.deepEqual(missingStickerCats, [], `Missing 3D artwork for sticker categories: ${missingStickerCats.join(', ')}`);
  });
});
