import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import {
  getAllCoveredCategories,
  getPresetById,
  getPresetsByCategory,
  REALITY_PRESETS,
} from '../../features/reality/backgroundLibrary';
import {
  areRealitySettingsEqual,
  clampRealitySettings,
  DEFAULT_REALITY_SETTINGS,
  evaluateAdaptiveQuality,
  QUALITY_PROFILES,
  REALITY_CATEGORIES,
} from '../../features/reality/realityTypes';

const REQUIRED_CATEGORIES = [
  'Nature',
  'Forest',
  'Mountains',
  'Beaches',
  'Cities',
  'Paris',
  'Dubai',
  'London',
  'Snow World',
  'Space',
  'Underwater',
  'Luxury Interiors',
  'Modern Architecture',
] as const;

describe('Zapp Reality Call — Phase 1 Pipeline & Library', () => {
  it('1. Covers all 13 required background categories with valid lighting profiles', () => {
    assert.deepEqual([...REALITY_CATEGORIES], [...REQUIRED_CATEGORIES]);
    const covered = getAllCoveredCategories();
    assert.equal(covered.length, 13);
    for (const cat of REQUIRED_CATEGORIES) {
      const items = getPresetsByCategory(cat);
      assert.ok(items.length >= 1, `Expected at least 1 preset in category ${cat}`);
      for (const preset of items) {
        assert.ok(preset.lighting.strength > 0 && preset.lighting.strength <= 0.4);
        assert.ok(preset.lighting.contrast >= 1);
      }
    }
    assert.equal(getPresetsByCategory('All').length, REALITY_PRESETS.length);
  });

  it('2. Clamps blur, natural lighting, and background brightness within safe visual ranges', () => {
    const clamped = clampRealitySettings({
      ...DEFAULT_REALITY_SETTINGS,
      mode: 'blur',
      blurAmount: 999,
      naturalLighting: -25,
      bgBrightness: 300,
    });
    assert.equal(clamped.blurAmount, 28);
    assert.equal(clamped.naturalLighting, 0);
    assert.equal(clamped.bgBrightness, 150);
  });

  it('3. Adapts quality automatically to device performance while honoring manual presets', () => {
    assert.equal(
      evaluateAdaptiveQuality({
        configured: 'low',
        currentResolved: 'high',
        avgProcessMs: 5,
      }),
      'low',
    );
    assert.equal(
      evaluateAdaptiveQuality({
        configured: 'high',
        currentResolved: 'low',
        avgProcessMs: 50,
      }),
      'high',
    );

    // Auto downgrades under heavy frame cost
    assert.equal(
      evaluateAdaptiveQuality({
        configured: 'auto',
        currentResolved: 'high',
        avgProcessMs: 48,
        hardwareConcurrency: 8,
      }),
      'low',
    );
    assert.equal(
      evaluateAdaptiveQuality({
        configured: 'auto',
        currentResolved: 'high',
        avgProcessMs: 32,
        hardwareConcurrency: 8,
      }),
      'medium',
    );

    // Auto upgrades on fast frames
    assert.equal(
      evaluateAdaptiveQuality({
        configured: 'auto',
        currentResolved: 'medium',
        avgProcessMs: 12,
        hardwareConcurrency: 8,
      }),
      'high',
    );
  });

  it('4. Quality profiles scale resolution, FPS, and segmentation cadence sensibly', () => {
    assert.ok(QUALITY_PROFILES.low.maxWidth < QUALITY_PROFILES.medium.maxWidth);
    assert.ok(QUALITY_PROFILES.medium.maxWidth < QUALITY_PROFILES.high.maxWidth);
    assert.ok(QUALITY_PROFILES.low.targetFps < QUALITY_PROFILES.high.targetFps);
    assert.equal(QUALITY_PROFILES.low.segmentInterval, 2);
    assert.equal(QUALITY_PROFILES.high.segmentInterval, 1);
  });

  it('5. Tracks Preview Before Applying pending edits & Reset cleanly', () => {
    const applied = { ...DEFAULT_REALITY_SETTINGS };
    const staged = { ...applied, mode: 'animated' as const, presetId: 'paris_eiffel_twilight' };
    assert.equal(areRealitySettingsEqual(applied, staged), false);
    assert.equal(getPresetById(staged.presetId).category, 'Paris');

    const resetBack = { ...DEFAULT_REALITY_SETTINGS };
    assert.equal(areRealitySettingsEqual(applied, resetBack), true);
  });

  it('6. Bundles local MediaPipe WASM files and contains zero MediaRecorder or call media upload calls', () => {
    const wasmDir = join(process.cwd(), 'public/mediapipe/wasm/vision_wasm_internal.wasm');
    assert.equal(existsSync(wasmDir), true);

    const files = [
      'src/services/realitySegmentationService.ts',
      'src/services/realityStreamProcessor.ts',
      'src/features/reality/RealityStudioSheet.tsx',
    ];
    for (const f of files) {
      const content = readFileSync(join(process.cwd(), f), 'utf8');
      assert.equal(/MediaRecorder/i.test(content), false, `MediaRecorder must not appear in ${f}`);
      assert.equal(/firebase\/storage/i.test(content), false, `No storage uploads in ${f}`);
    }
  });
});
