#!/usr/bin/env node
/**
 * Zapp Emoji & Sticker Factory — Automated Asset Pipeline
 *
 * Features:
 * - Persistent manifest.json & queue.json tracking every asset (pending/processing/completed/failed/rejected_duplicate)
 * - Automatic background removal (solid white exterior floodfill + optional inner holes), trim, pad
 * - Dual-resolution WebP export: thumb (128x128) & full (384x384)
 * - 8-point Quality Control: exists, decodable, alpha transparency, dimensions, non-empty size,
 *   SHA-256 exact duplicate detection, 64-bit dHash perceptual visual similarity check
 * - Safe resume: skips already-completed verified assets, retries failed jobs safely
 * - Automatic catalog codegen -> src/features/chat/catalog/generatedManifest.ts
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const ROOT = path.resolve(import.meta.dirname, '../..');
const FACTORY_DIR = path.join(ROOT, 'scripts/zapp-studio-factory');
const MANIFEST_PATH = path.join(FACTORY_DIR, 'manifest.json');
const QUEUE_PATH = path.join(FACTORY_DIR, 'queue.json');
const GENERATED_TS_PATH = path.join(ROOT, 'src/features/chat/catalog/generatedManifest.ts');
const PUBLIC_ROOT = path.join(ROOT, 'public');

const MAX_VISUAL_DISTANCE_DUP = 4; // Hamming distance <= 4 out of 64 bits flags near-duplicate

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function readJson(filePath, fallback) {
  if (!fs.existsSync(filePath)) return fallback;
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

function writeJsonAtomic(filePath, data) {
  ensureDir(path.dirname(filePath));
  const tmp = `${filePath}.tmp`;
  fs.writeFileSync(tmp, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
  fs.renameSync(tmp, filePath);
}

function sha256File(filePath) {
  const hash = crypto.createHash('sha256');
  hash.update(fs.readFileSync(filePath));
  return hash.digest('hex');
}

/**
 * Computes a 64-bit perceptual difference hash (dHash) using ImageMagick raw grayscale 9x8 output.
 */
function computeDHash(filePath) {
  const buf = execFileSync(
    'convert',
    [filePath, '-background', '#808080', '-alpha', 'remove', '-alpha', 'off', '-colorspace', 'Gray', '-resize', '9x8!', '-depth', '8', 'gray:-'],
    { maxBuffer: 1024 * 64 },
  );
  if (buf.length < 72) return '0000000000000000';
  let bits = '';
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      const left = buf[row * 9 + col];
      const right = buf[row * 9 + col + 1];
      bits += left < right ? '1' : '0';
    }
  }
  return BigInt(`0b${bits}`).toString(16).padStart(16, '0');
}

function hammingDistanceHex(hexA, hexB) {
  if (!hexA || !hexB || hexA.length !== 16 || hexB.length !== 16) return 64;
  let x = BigInt(`0x${hexA}`) ^ BigInt(`0x${hexB}`);
  let count = 0;
  while (x > 0n) {
    count += Number(x & 1n);
    x >>= 1n;
  }
  return count;
}

function inspectWebP(filePath) {
  const stat = fs.statSync(filePath);
  const info = execFileSync('identify', ['-format', '%w %h %[opaque] %[fx:1-mean.a]', filePath], {
    encoding: 'utf8',
  }).trim();
  const [wStr, hStr, opaqueStr, transStr] = info.split(/\s+/);
  const width = Number(wStr) || 0;
  const height = Number(hStr) || 0;
  const opaque = opaqueStr === 'True' || opaqueStr === 'true';
  const transparentRatio = Number(Number(transStr).toFixed(4));
  return {
    bytes: stat.size,
    width,
    height,
    opaque,
    hasTransparency: !opaque && transparentRatio > 0.01,
    transparentRatio: Number.isFinite(transparentRatio) ? transparentRatio : 0,
  };
}

function convertSourceToWebP(srcAbs, fullAbs, thumbAbs, options = {}) {
  const fuzz = options.fuzz ?? 6;
  const extraFloodPoints = Array.isArray(options.extraFloodPoints) ? options.extraFloodPoints : [];
  const eraseRegions = Array.isArray(options.eraseRegions) ? options.eraseRegions : [];

  ensureDir(path.dirname(fullAbs));
  ensureDir(path.dirname(thumbAbs));

  const dims = execFileSync('identify', ['-format', '%w %h', srcAbs], { encoding: 'utf8' }).trim();
  const [wStr, hStr] = dims.split(/\s+/);
  const rx = Math.max(0, Number(wStr) - 1);
  const ry = Math.max(0, Number(hStr) - 1);

  const args = [
    srcAbs,
    '-alpha', 'set',
    '-fuzz', `${fuzz}%`,
    '-fill', 'none',
    '-draw', 'color 0,0 floodfill',
    '-draw', `color ${rx},0 floodfill`,
    '-draw', `color 0,${ry} floodfill`,
    '-draw', `color ${rx},${ry} floodfill`,
  ];

  for (const pt of extraFloodPoints) {
    args.push('-draw', `color ${pt} floodfill`);
  }
  for (const reg of eraseRegions) {
    args.push('-region', reg, '-fill', 'none', '-colorize', '100%', '+region');
  }

  args.push(
    '-trim', '+repage',
    '-background', 'none',
    '-gravity', 'center',
    '-resize', '348x348>',
    '-extent', '384x384',
    '-define', 'webp:alpha-quality=90',
    '-quality', '86',
    fullAbs,
  );
  execFileSync('convert', args);

  execFileSync('convert', [
    fullAbs,
    '-resize', '128x128',
    '-define', 'webp:alpha-quality=90',
    '-quality', '82',
    thumbAbs,
  ]);
}

function runQualityControl(asset, existingAssets) {
  const fullAbs = path.join(PUBLIC_ROOT, asset.fullPath);
  const thumbAbs = path.join(PUBLIC_ROOT, asset.thumbPath);

  const qc = {
    exists: false,
    readable: false,
    hasTransparency: false,
    transparentRatio: 0,
    width: 0,
    height: 0,
    thumbWidth: 0,
    thumbHeight: 0,
    thumbBytes: 0,
    fullBytes: 0,
    sha256: '',
    dhash: '',
    minVisualDistance: 64,
    duplicateOf: null,
    passed: false,
    notes: [],
  };

  if (!fs.existsSync(fullAbs) || !fs.existsSync(thumbAbs)) {
    qc.notes.push('Missing thumb or full WebP file');
    return qc;
  }
  qc.exists = true;

  try {
    const fullMeta = inspectWebP(fullAbs);
    const thumbMeta = inspectWebP(thumbAbs);
    qc.readable = true;
    qc.width = fullMeta.width;
    qc.height = fullMeta.height;
    qc.fullBytes = fullMeta.bytes;
    qc.thumbWidth = thumbMeta.width;
    qc.thumbHeight = thumbMeta.height;
    qc.thumbBytes = thumbMeta.bytes;
    qc.hasTransparency = fullMeta.hasTransparency;
    qc.transparentRatio = fullMeta.transparentRatio;
    qc.sha256 = sha256File(fullAbs);
    qc.dhash = computeDHash(fullAbs);
  } catch (err) {
    qc.notes.push(`Decode failed: ${err.message}`);
    return qc;
  }

  if (qc.width !== 384 || qc.height !== 384) {
    qc.notes.push(`Unexpected full dimensions ${qc.width}x${qc.height} (expected 384x384)`);
  }
  if (qc.thumbWidth !== 128 || qc.thumbHeight !== 128) {
    qc.notes.push(`Unexpected thumb dimensions ${qc.thumbWidth}x${qc.thumbHeight} (expected 128x128)`);
  }
  if (qc.fullBytes < 1024 || qc.thumbBytes < 300) {
    qc.notes.push(`Suspiciously small file size (full=${qc.fullBytes}B, thumb=${qc.thumbBytes}B)`);
  }
  if (!qc.hasTransparency) {
    qc.notes.push('Image has no alpha transparency');
  } else if (qc.transparentRatio < 0.08) {
    qc.notes.push(`Low transparent ratio (${qc.transparentRatio}); background may not be removed cleanly`);
  } else if (qc.transparentRatio > 0.96) {
    qc.notes.push(`Too empty (${qc.transparentRatio} transparent)`);
  }

  // Duplicate & visual similarity scan against previously verified completed assets
  for (const other of existingAssets) {
    if (other.id === asset.id && other.type === asset.type) continue;
    if (other.status !== 'completed' || !other.qc?.sha256) continue;
    if (other.qc.sha256 === qc.sha256) {
      qc.duplicateOf = `${other.type}:${other.id}`;
      qc.minVisualDistance = 0;
      qc.notes.push(`Exact SHA-256 duplicate of ${qc.duplicateOf}`);
      break;
    }
    const dist = hammingDistanceHex(qc.dhash, other.qc.dhash);
    if (dist < qc.minVisualDistance) {
      qc.minVisualDistance = dist;
      if (dist <= MAX_VISUAL_DISTANCE_DUP) {
        qc.duplicateOf = `${other.type}:${other.id}`;
      }
    }
  }
  if (qc.duplicateOf && qc.minVisualDistance > 0) {
    qc.notes.push(`Visual near-duplicate of ${qc.duplicateOf} (dHash distance=${qc.minVisualDistance})`);
  }

  qc.passed = qc.notes.length === 0;
  return qc;
}

function loadManifest() {
  return readJson(MANIFEST_PATH, {
    version: '1.0.0',
    referenceImage: 'public/assets/aistudio/Zapp_Premium_Emoji_Collection_96adbcd7.png',
    updatedAt: new Date().toISOString(),
    assets: [],
  });
}

function saveManifestAndQueue(manifest) {
  manifest.updatedAt = new Date().toISOString();
  writeJsonAtomic(MANIFEST_PATH, manifest);

  const counts = {
    total: manifest.assets.length,
    completed: 0,
    completedEmojis: 0,
    completedStickers: 0,
    pending: 0,
    processing: 0,
    failed: 0,
    rejectedDuplicates: 0,
    totalThumbBytes: 0,
    totalFullBytes: 0,
  };
  const byCategory = { emoji: {}, sticker: {} };

  for (const a of manifest.assets) {
    if (a.status === 'completed' && a.qc?.passed) {
      counts.completed += 1;
      if (a.type === 'emoji') counts.completedEmojis += 1;
      else counts.completedStickers += 1;
      counts.totalThumbBytes += a.qc.thumbBytes || 0;
      counts.totalFullBytes += a.qc.fullBytes || 0;
      byCategory[a.type][a.category] = (byCategory[a.type][a.category] || 0) + 1;
    } else if (a.status === 'pending') counts.pending += 1;
    else if (a.status === 'processing') counts.processing += 1;
    else if (a.status === 'failed') counts.failed += 1;
    else if (a.status === 'rejected_duplicate') counts.rejectedDuplicates += 1;
  }

  const EMOJI_TARGET = 2255;
  const STICKER_TARGET = 3355;
  const LEGACY_EMOJIS = 42;
  const LEGACY_STICKERS = 20;
  const totalTarget = EMOJI_TARGET + STICKER_TARGET;
  const totalReadyWithLegacy = counts.completedEmojis + LEGACY_EMOJIS + counts.completedStickers + LEGACY_STICKERS;

  const queue = {
    updatedAt: manifest.updatedAt,
    targets: {
      emojis: EMOJI_TARGET,
      stickers: STICKER_TARGET,
      combined: totalTarget,
    },
    progress: {
      ...counts,
      legacyEmojis: LEGACY_EMOJIS,
      legacyStickers: LEGACY_STICKERS,
      totalReadyWithLegacy,
      remainingEmojis: Math.max(0, EMOJI_TARGET - (counts.completedEmojis + LEGACY_EMOJIS)),
      remainingStickers: Math.max(0, STICKER_TARGET - (counts.completedStickers + LEGACY_STICKERS)),
      remainingCombined: Math.max(0, totalTarget - totalReadyWithLegacy),
      completionPercent: Number(((totalReadyWithLegacy / totalTarget) * 100).toFixed(2)),
    },
    verifiedByCategory: byCategory,
    failedIds: manifest.assets.filter((a) => a.status === 'failed').map((a) => `${a.type}:${a.id}`),
    rejectedDuplicateIds: manifest.assets
      .filter((a) => a.status === 'rejected_duplicate')
      .map((a) => `${a.type}:${a.id}`),
    pendingIds: manifest.assets.filter((a) => a.status === 'pending').map((a) => `${a.type}:${a.id}`),
  };

  writeJsonAtomic(QUEUE_PATH, queue);
  return queue;
}

function generateCatalogModule(manifest) {
  const verifiedEmojis = manifest.assets.filter(
    (a) => a.type === 'emoji' && a.status === 'completed' && a.qc?.passed,
  );
  const verifiedStickers = manifest.assets.filter(
    (a) => a.type === 'sticker' && a.status === 'completed' && a.qc?.passed,
  );

  const emojiRows = verifiedEmojis.map((e) => ({
    id: e.id,
    token: `:z_${e.id}:`,
    label: e.name,
    previewChar: e.previewChar || '✨',
    category: e.category,
    ...(e.secondaryCategories?.length ? { secondaryCategories: e.secondaryCategories } : {}),
    family: e.family || 'zapp_icons',
    tags: Array.from(new Set([...(e.tags || []), e.category, e.family || 'zapp_icons', '3d', 'zapp'])),
    status: 'generated',
    renderer: 'webp_3d',
    thumbPath: e.thumbPath,
    fullPath: e.fullPath,
    isTrending: Boolean(e.isTrending),
    isNew: e.isNew !== false,
    isExclusive: e.isExclusive !== false,
    batchId: e.batchId || 'factory_v1',
  }));

  const stickerRows = verifiedStickers.map((s) => ({
    id: s.id,
    packId: s.packId || 'zapp_3d_founders',
    label: s.name,
    ...(s.caption ? { caption: s.caption } : {}),
    category: s.category,
    family: s.family || 'zapp_icons',
    tags: Array.from(new Set([...(s.tags || []), s.category, s.family || 'zapp_icons', '3d', 'zapp'])),
    status: 'generated',
    renderer: 'webp_3d',
    thumbPath: s.thumbPath,
    fullPath: s.fullPath,
    isTrending: Boolean(s.isTrending),
    isNew: s.isNew !== false,
    isExclusive: s.isExclusive !== false,
    batchId: s.batchId || 'factory_v1',
  }));

  const rasterEmojiMeta = Object.fromEntries(
    emojiRows.map((e) => [
      e.id,
      {
        id: e.id,
        token: e.token,
        label: e.label,
        previewChar: e.previewChar,
        thumbPath: e.thumbPath,
        fullPath: e.fullPath,
      },
    ]),
  );

  const rasterStickerPaths = Object.fromEntries(
    stickerRows.map((s) => [
      s.id,
      {
        packId: s.packId,
        label: s.label,
        thumbPath: s.thumbPath,
        fullPath: s.fullPath,
      },
    ]),
  );

  const content = `/* eslint-disable */
// AUTO-GENERATED by scripts/zapp-studio-factory/factory.mjs — do not edit by hand.
// Every entry below passed existence, decode, alpha transparency, dimensions, SHA-256, and dHash QC.
import type { StudioEmojiEntry, StudioStickerEntry } from './studioTypes';

export interface GeneratedRasterEmojiMeta {
  id: string;
  token: string;
  label: string;
  previewChar: string;
  thumbPath: string;
  fullPath: string;
}

export interface GeneratedRasterStickerPath {
  packId: string;
  label: string;
  thumbPath: string;
  fullPath: string;
}

export const FACTORY_GENERATED_EMOJIS: StudioEmojiEntry[] = ${JSON.stringify(emojiRows, null, 2)};

export const FACTORY_GENERATED_STICKERS: StudioStickerEntry[] = ${JSON.stringify(stickerRows, null, 2)};

export const FACTORY_RASTER_EMOJI_META: Record<string, GeneratedRasterEmojiMeta> = ${JSON.stringify(rasterEmojiMeta, null, 2)};

export const FACTORY_RASTER_STICKER_PATHS: Record<string, GeneratedRasterStickerPath> = ${JSON.stringify(rasterStickerPaths, null, 2)};
`;
  fs.writeFileSync(GENERATED_TS_PATH, content, 'utf8');
  return { emojiCount: emojiRows.length, stickerCount: stickerRows.length };
}

function cmdInitExisting() {
  const manifest = loadManifest();
  const seedItems = [
    {
      id: 'spark_fox_smile',
      name: 'Spark Fox Smile',
      type: 'emoji',
      category: 'mascots_3d',
      secondaryCategories: ['moods', 'forest_critters'],
      family: 'spark_fox',
      previewChar: '🦊',
      tags: ['spark', 'fox', 'mascot', 'smile', 'happy', 'cute', 'cobalt', 'bolt'],
      isTrending: true,
      isNew: true,
      isExclusive: true,
      batchId: 'stage2_starter_3d',
      thumbPath: 'assets/zapp-studio/emojis/thumb/spark_fox_smile.webp',
      fullPath: 'assets/zapp-studio/emojis/full/spark_fox_smile.webp',
    },
    {
      id: 'volt_gem',
      name: 'Volt Crystal Gem',
      type: 'emoji',
      category: 'symbols_glow',
      secondaryCategories: ['vibes', 'mascots_3d'],
      family: 'zapp_icons',
      previewChar: '⚡',
      tags: ['volt', 'bolt', 'lightning', 'gem', 'crystal', 'sapphire', 'gold', 'energy'],
      isTrending: true,
      isNew: true,
      isExclusive: true,
      batchId: 'stage2_starter_3d',
      thumbPath: 'assets/zapp-studio/emojis/thumb/volt_gem.webp',
      fullPath: 'assets/zapp-studio/emojis/full/volt_gem.webp',
    },
    {
      id: 'astro_owl_wave',
      name: 'Astro Owl Hey',
      type: 'sticker',
      category: 'exclusive_3d',
      packId: 'zapp_3d_founders',
      family: 'astro_owl',
      caption: 'HEY!',
      tags: ['astro', 'owl', 'wave', 'hey', 'hi', 'hello', 'lantern', 'violet', 'cute'],
      isTrending: true,
      isNew: true,
      isExclusive: true,
      batchId: 'stage2_starter_3d',
      thumbPath: 'assets/zapp-studio/stickers/thumb/astro_owl_wave.webp',
      fullPath: 'assets/zapp-studio/stickers/full/astro_owl_wave.webp',
    },
    {
      id: 'moss_turtle_wink',
      name: 'Moss Turtle Wink',
      type: 'sticker',
      category: 'exclusive_3d',
      packId: 'zapp_3d_founders',
      family: 'moss_turtle',
      caption: 'WINK',
      tags: ['moss', 'turtle', 'wink', 'emerald', 'crystal', 'shell', 'ocean', 'cute'],
      isTrending: true,
      isNew: true,
      isExclusive: true,
      batchId: 'stage2_starter_3d',
      thumbPath: 'assets/zapp-studio/stickers/thumb/moss_turtle_wink.webp',
      fullPath: 'assets/zapp-studio/stickers/full/moss_turtle_wink.webp',
    },
  ];

  for (const item of seedItems) {
    const existingIdx = manifest.assets.findIndex((a) => a.id === item.id && a.type === item.type);
    if (existingIdx >= 0 && manifest.assets[existingIdx].status === 'completed') continue;
    const qc = runQualityControl(item, manifest.assets);
    const entry = {
      ...item,
      sourceFile: 'pre_existing_stage2_webp',
      status: qc.passed ? 'completed' : qc.duplicateOf ? 'rejected_duplicate' : 'failed',
      qc,
      attempts: 1,
      timestamp: new Date().toISOString(),
      error: qc.passed ? null : qc.notes.join('; '),
    };
    if (existingIdx >= 0) manifest.assets[existingIdx] = entry;
    else manifest.assets.push(entry);
  }
  const q = saveManifestAndQueue(manifest);
  const gen = generateCatalogModule(manifest);
  console.log('Initialized existing Stage 2 assets:', gen, 'queue:', q.progress);
}

function cmdIngest(batchJsonPath) {
  const batch = readJson(batchJsonPath, []);
  if (!Array.isArray(batch)) {
    throw new Error(`Batch file must be a JSON array: ${batchJsonPath}`);
  }
  const manifest = loadManifest();
  let added = 0;
  let skipped = 0;
  let failed = 0;
  let dupes = 0;

  for (const job of batch) {
    const existingIdx = manifest.assets.findIndex((a) => a.id === job.id && a.type === job.type);
    if (existingIdx >= 0 && manifest.assets[existingIdx].status === 'completed' && !job.force) {
      skipped += 1;
      continue;
    }

    const folder = job.type === 'emoji' ? 'emojis' : 'stickers';
    const thumbPath = `assets/zapp-studio/${folder}/thumb/${job.id}.webp`;
    const fullPath = `assets/zapp-studio/${folder}/full/${job.id}.webp`;
    const fullAbs = path.join(PUBLIC_ROOT, fullPath);
    const thumbAbs = path.join(PUBLIC_ROOT, thumbPath);
    const srcAbs = path.resolve(ROOT, job.sourceFile);

    const record = {
      id: job.id,
      name: job.name,
      type: job.type,
      category: job.category,
      ...(job.secondaryCategories ? { secondaryCategories: job.secondaryCategories } : {}),
      ...(job.packId ? { packId: job.packId } : {}),
      ...(job.caption ? { caption: job.caption } : {}),
      ...(job.previewChar ? { previewChar: job.previewChar } : {}),
      family: job.family || 'zapp_icons',
      tags: job.tags || [],
      isTrending: Boolean(job.isTrending),
      isNew: job.isNew !== false,
      isExclusive: job.isExclusive !== false,
      batchId: job.batchId || 'factory_batch',
      sourceFile: job.sourceFile,
      thumbPath,
      fullPath,
      status: 'processing',
      qc: null,
      attempts: (existingIdx >= 0 ? manifest.assets[existingIdx].attempts || 0 : 0) + 1,
      timestamp: new Date().toISOString(),
      error: null,
    };

    try {
      if (!fs.existsSync(srcAbs)) {
        throw new Error(`Source image missing: ${job.sourceFile}`);
      }
      convertSourceToWebP(srcAbs, fullAbs, thumbAbs, job.convertOptions || {});
      const qc = runQualityControl(record, manifest.assets);
      record.qc = qc;
      if (qc.passed) {
        record.status = 'completed';
        added += 1;
        console.log(`[PASS] ${job.type}:${job.id} (${qc.thumbBytes}B/${qc.fullBytes}B, trans=${(qc.transparentRatio * 100).toFixed(1)}%, minDist=${qc.minVisualDistance})`);
      } else if (qc.duplicateOf) {
        record.status = 'rejected_duplicate';
        record.error = qc.notes.join('; ');
        // Remove duplicate outputs so no stale/duplicate files stay in public/
        if (fs.existsSync(fullAbs)) fs.unlinkSync(fullAbs);
        if (fs.existsSync(thumbAbs)) fs.unlinkSync(thumbAbs);
        dupes += 1;
        console.warn(`[DUPE] ${job.type}:${job.id}: ${record.error}`);
      } else {
        record.status = 'failed';
        record.error = qc.notes.join('; ');
        if (fs.existsSync(fullAbs)) fs.unlinkSync(fullAbs);
        if (fs.existsSync(thumbAbs)) fs.unlinkSync(thumbAbs);
        failed += 1;
        console.warn(`[FAIL] ${job.type}:${job.id}: ${record.error}`);
      }
    } catch (err) {
      record.status = 'failed';
      record.error = err.message;
      failed += 1;
      console.error(`[ERR]  ${job.type}:${job.id}: ${err.message}`);
    }

    if (existingIdx >= 0) manifest.assets[existingIdx] = record;
    else manifest.assets.push(record);
    // Persist immediately after every single asset for crash-safe resume
    saveManifestAndQueue(manifest);
  }

  const gen = generateCatalogModule(manifest);
  console.log(`\nBatch complete: added=${added} skipped=${skipped} failed=${failed} dupes=${dupes}`);
  console.log(`Synced generatedManifest.ts: ${gen.emojiCount} emojis, ${gen.stickerCount} stickers`);
}

function cmdVerify() {
  const manifest = loadManifest();
  let ok = 0;
  let bad = 0;
  const completed = manifest.assets.filter((a) => a.status === 'completed');
  const seenHash = new Set();
  for (const a of completed) {
    const qc = runQualityControl(a, completed);
    const dupHash = seenHash.has(qc.sha256);
    if (qc.passed && !dupHash) {
      seenHash.add(qc.sha256);
      ok += 1;
    } else {
      bad += 1;
      console.error(`[VERIFY FAIL] ${a.type}:${a.id}`, dupHash ? 'duplicate hash' : qc.notes);
    }
  }
  console.log(`Verified ${ok}/${completed.length} completed assets (failed=${bad}).`);
  if (bad > 0) process.exit(1);
}

function cmdStatus() {
  const manifest = loadManifest();
  const q = saveManifestAndQueue(manifest);
  console.log(JSON.stringify(q, null, 2));
}

function cmdSync() {
  const manifest = loadManifest();
  saveManifestAndQueue(manifest);
  const gen = generateCatalogModule(manifest);
  console.log('Synced generatedManifest.ts:', gen);
}

const [, , cmd, arg] = process.argv;
if (cmd === 'init-existing') cmdInitExisting();
else if (cmd === 'ingest' && arg) cmdIngest(arg);
else if (cmd === 'verify') cmdVerify();
else if (cmd === 'sync-catalog') cmdSync();
else if (cmd === 'status') cmdStatus();
else {
  console.error('Usage: node scripts/zapp-studio-factory/factory.mjs <init-existing|ingest <file>|verify|sync-catalog|status>');
  process.exit(1);
}
