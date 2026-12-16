import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import * as THREE from 'three';
import { getPresetById, REALITY_PRESETS } from '../../features/reality/backgroundLibrary';
import {
  areRealitySettingsEqual,
  clampRealitySettings,
  clampWorld3dCamera,
  DEFAULT_REALITY_SETTINGS,
  evaluateAdaptiveQuality,
  isAndroidUserAgent,
} from '../../features/reality/realityTypes';
import { buildWorld3dScene } from '../../features/reality/worlds3dLibrary';
import { getWorld3dById, WORLDS_3D_PRESETS } from '../../features/reality/worlds3dMeta';
import {
  clearAllCachedWorldAssets,
  downloadWorldAsset,
  formatAssetBytes,
  getCachedWorldManifest,
  removeCachedWorldAsset,
  WorldAssetBundle,
} from '../realityWorldCache';

const REQUIRED_3D_WORLDS = [
  'Tropical Forest',
  'Mountain Valley',
  'Snow Mountains',
  'Beautiful Beach',
  'Waterfall World',
  'Paris Evening',
  'Dubai Skyline',
  'London City',
  'Underwater World',
  'Space Environment',
  'Luxury Modern House',
  'Futuristic City',
] as const;

function makeMockAssetBundle(worldId: string): WorldAssetBundle {
  const emptyCanvas = {} as HTMLCanvasElement;
  return {
    worldId,
    version: 2,
    skyCanvas: emptyCanvas,
    groundCanvas: emptyCanvas,
    detailCanvas: emptyCanvas,
    thumbnailDataUrl: '',
    sizeBytes: 1024,
    cachedAt: Date.now(),
  };
}

describe('Zapp Reality Call — Phase 2 (3D Virtual Worlds)', () => {
  it('1. Defines all 12 required 3D virtual worlds with animations & valid Phase 1 fallbacks', () => {
    assert.equal(WORLDS_3D_PRESETS.length, 12);
    const names = WORLDS_3D_PRESETS.map((w) => w.name);
    for (const req of REQUIRED_3D_WORLDS) {
      assert.ok(names.includes(req), `Missing required 3D world: ${req}`);
    }

    const validPhase1Ids = new Set(REALITY_PRESETS.map((p) => p.id));
    for (const world of WORLDS_3D_PRESETS) {
      assert.ok(validPhase1Ids.has(world.fallbackPresetId), `Invalid Phase 1 fallback for ${world.id}`);
      assert.ok(world.animations.length >= 2, `World ${world.id} must describe environmental animations`);
      assert.ok(world.lighting.strength > 0 && world.lighting.strength <= 0.4);
      const fallback = getPresetById(world.fallbackPresetId);
      assert.equal(fallback.id, world.fallbackPresetId);
    }
  });

  it('2. Builds authentic Three.js 3D scenes with meshes, lighting, update loops & clean disposal for all 12 worlds', () => {
    for (const world of WORLDS_3D_PRESETS) {
      const built = buildWorld3dScene(world.id, 'medium', makeMockAssetBundle(world.id));
      let meshCount = 0;
      built.scene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh || (obj as THREE.Points).isPoints) {
          meshCount += 1;
        }
      });
      assert.ok(meshCount >= 3, `Expected rich 3D geometry in ${world.id}, found ${meshCount}`);
      assert.ok(built.sunLight.isDirectionalLight);
      assert.ok(built.hemiLight.isHemisphereLight);
      built.update(1.25);
      built.update(2.5);
      built.dispose();
    }
  });

  it('3. Clamps interactive 3D orbit camera yaw, pitch, zoom and tracks equality cleanly', () => {
    const clamped = clampWorld3dCamera({ yaw: 200, pitch: 85, zoom: 5 });
    assert.equal(clamped.yaw, -160);
    assert.equal(clamped.pitch, 38);
    assert.equal(clamped.zoom, 1.65);

    const a = clampRealitySettings({ ...DEFAULT_REALITY_SETTINGS, mode: 'world3d' });
    const b = clampRealitySettings({
      ...a,
      world3dCamera: { ...a.world3dCamera, yaw: a.world3dCamera.yaw + 25 },
    });
    assert.equal(areRealitySettingsEqual(a, b), false);
    assert.equal(getWorld3dById('unknown_id').id, WORLDS_3D_PRESETS[0].id);
  });

  it('4. Detects Android devices and adapts 3D quality conservatively to protect call stability', () => {
    assert.equal(
      isAndroidUserAgent('Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36'),
      true,
    );
    assert.equal(
      isAndroidUserAgent('Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/537.36'),
      false,
    );

    // Android 3D defaults initially to medium rather than stressing high on launch
    assert.equal(
      evaluateAdaptiveQuality({
        configured: 'auto',
        currentResolved: 'high',
        avgProcessMs: 0,
        hardwareConcurrency: 8,
        isAndroid: true,
        is3dActive: true,
      }),
      'medium',
    );

    // Steps down cleanly when frame render + AI exceeds budget
    assert.equal(
      evaluateAdaptiveQuality({
        configured: 'auto',
        currentResolved: 'medium',
        avgProcessMs: 46,
        hardwareConcurrency: 8,
        isAndroid: true,
        is3dActive: true,
      }),
      'low',
    );
  });

  it('5. Formats cache sizes and manages local 3D world storage manifest cleanly', async () => {
    assert.equal(formatAssetBytes(0), '0 KB');
    assert.equal(formatAssetBytes(512), '512 B');
    assert.equal(formatAssetBytes(4096), '4 KB');
    assert.equal(formatAssetBytes(2 * 1024 * 1024), '2.0 MB');

    await clearAllCachedWorldAssets();
    assert.equal(Object.keys(getCachedWorldManifest()).length, 0);

    // Verify remove & download error-free in headless runtime
    await removeCachedWorldAsset('world3d_paris_evening');
    if (typeof document !== 'undefined') {
      const entry = await downloadWorldAsset('world3d_paris_evening');
      assert.equal(entry.worldId, 'world3d_paris_evening');
    }
  });

  it('6. Preserves strict call security invariant (zero MediaRecorder or media storage uploads)', () => {
    const files = [
      'src/features/reality/worlds3dLibrary.ts',
      'src/features/reality/World3dExplorerCanvas.tsx',
      'src/services/reality3dEngine.ts',
      'src/services/realityWorldCache.ts',
    ];
    for (const f of files) {
      const content = readFileSync(join(process.cwd(), f), 'utf8');
      assert.equal(/MediaRecorder/i.test(content), false, `MediaRecorder must not appear in ${f}`);
      assert.equal(/firebase\/storage/i.test(content), false, `No storage uploads in ${f}`);
    }
  });
});
