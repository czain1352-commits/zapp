import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import * as THREE from 'three';
import { Ar3dSceneController } from '../../features/reality/arObjects3d';
import {
  AR_OBJECTS_META,
  areArSettingsEqual,
  areRealitySettingsEqual,
  clampArObjectState,
  clampArSettings,
  countActiveArObjects,
  createDefaultArSettings,
  DEFAULT_REALITY_SETTINGS,
  evaluateArObjectBudget,
  hasActiveArEffects,
} from '../../features/reality/realityTypes';
import { buildArRuntimeStatus } from '../arEffectsService';

const REQUIRED_CATEGORIES = [
  'Virtual Plants',
  'Flying Birds',
  'Butterflies',
  'Decorative Lights',
  'Floating Particles',
  'Environmental Objects',
  'Water & Nature',
  '3D Decorations',
] as const;

describe('Zapp Reality Call — Phase 4 (Augmented Reality Effects)', () => {
  it('1. Defines all 8 required AR object library categories with clean defaults', () => {
    assert.equal(AR_OBJECTS_META.length, 8);
    const categories = AR_OBJECTS_META.map((m) => m.category);
    for (const req of REQUIRED_CATEGORIES) {
      assert.ok(categories.includes(req), `Missing required AR category: ${req}`);
    }

    const defaults = createDefaultArSettings();
    assert.equal(defaults.intensity, 90);
    assert.equal(hasActiveArEffects(defaults), false);
    assert.equal(countActiveArObjects(defaults), 0);
  });

  it('2. Clamps AR positions, scales, rotation wrap-around, intensity, and detects changes', () => {
    const plant = clampArObjectState('ar_virtual_plants', {
      enabled: true,
      x: 240,
      y: -150,
      scale: 400,
      rotationDeg: 270,
      layer: 'front',
    });
    assert.equal(plant.enabled, true);
    assert.equal(plant.x, 100);
    assert.equal(plant.y, -60);
    assert.equal(plant.scale, 180);
    assert.equal(plant.rotationDeg, -90);
    assert.equal(plant.layer, 'front');

    const a = createDefaultArSettings();
    const b = clampArSettings({
      intensity: 200,
      objects: {
        ...a.objects,
        ar_butterflies: { ...a.objects.ar_butterflies, enabled: true },
      },
    });
    assert.equal(b.intensity, 150);
    assert.equal(hasActiveArEffects(b), true);
    assert.equal(countActiveArObjects(b), 1);
    assert.equal(areArSettingsEqual(a, b), false);

    const ra = { ...DEFAULT_REALITY_SETTINGS, ar: a };
    const rb = { ...DEFAULT_REALITY_SETTINGS, ar: b };
    assert.equal(areRealitySettingsEqual(ra, rb), false);
  });

  it('3. Builds multi-part Three.js AR objects, respects GPU budget caps, and disposes cleanly', () => {
    const scene = new THREE.Scene();
    const ctrl = new Ar3dSceneController();
    ctrl.attachToScene(scene);

    const fullAr = createDefaultArSettings();
    for (const meta of AR_OBJECTS_META) {
      fullAr.objects[meta.id] = {
        ...fullAr.objects[meta.id],
        enabled: true,
      };
    }

    // High quality permits all 8 objects simultaneously
    const renderedHigh = ctrl.update({
      elapsedSec: 1.25,
      arSettings: fullAr,
      quality: 'high',
      thermalThrottled: false,
      isWorld3d: true,
    });
    assert.equal(renderedHigh, 8);

    // Every object group should contain multi-part meshes/instanced meshes
    let meshCount = 0;
    scene.traverse((node) => {
      if ((node as THREE.Mesh).isMesh || (node as THREE.InstancedMesh).isInstancedMesh) {
        meshCount += 1;
      }
    });
    assert.ok(meshCount >= 18, `Expected rich composite 3D AR meshes, got ${meshCount}`);

    // Weak hardware / thermal guard automatically scales down active count to 3
    assert.equal(evaluateArObjectBudget('low', false), 3);
    assert.equal(evaluateArObjectBudget('high', true), 3);
    const renderedThrottled = ctrl.update({
      elapsedSec: 1.5,
      arSettings: fullAr,
      quality: 'medium',
      thermalThrottled: true,
      isWorld3d: false,
    });
    assert.equal(renderedThrottled, 3);

    ctrl.dispose();
    assert.equal(ctrl.root.parent, null);
  });

  it('4. Honestly distinguishes 3D World Anchored, Occlusion 3D, Screen-Space 3D, and 2D Fallback', () => {
    const activeAr = createDefaultArSettings();
    activeAr.objects.ar_virtual_plants.enabled = true;
    activeAr.objects.ar_flying_birds.enabled = true;
    activeAr.objects.ar_butterflies.enabled = true;
    activeAr.objects.ar_decorative_lights.enabled = true;

    const worldStatus = buildArRuntimeStatus({
      mode: 'world3d',
      arSettings: activeAr,
      quality: 'high',
      thermalThrottled: false,
      using2dFallback: false,
      webgl3dSupported: true,
      webXrSupported: false,
    });
    assert.equal(worldStatus.trackingMode, 'world-3d-anchored');
    assert.equal(worldStatus.renderedCount, 4);

    const occlusionStatus = buildArRuntimeStatus({
      mode: 'replace',
      arSettings: activeAr,
      quality: 'medium',
      thermalThrottled: false,
      using2dFallback: false,
      webgl3dSupported: true,
      webXrSupported: true,
    });
    assert.equal(occlusionStatus.trackingMode, 'occlusion-3d-overlay');
    assert.equal(occlusionStatus.webXrSupported, true);
    assert.ok(occlusionStatus.note.includes('WebXR'));

    const screen3dStatus = buildArRuntimeStatus({
      mode: 'normal',
      arSettings: activeAr,
      quality: 'low',
      thermalThrottled: false,
      using2dFallback: false,
      webgl3dSupported: true,
      webXrSupported: false,
    });
    assert.equal(screen3dStatus.trackingMode, 'screen-space-3d');
    assert.equal(screen3dStatus.reducedForPerformance, true);
    assert.equal(screen3dStatus.renderedCount, 3);
    assert.ok(screen3dStatus.note.includes('Screen-space 3D'));

    const fallback2dStatus = buildArRuntimeStatus({
      mode: 'normal',
      arSettings: activeAr,
      quality: 'low',
      thermalThrottled: true,
      using2dFallback: true,
      webgl3dSupported: false,
      webXrSupported: false,
    });
    assert.equal(fallback2dStatus.trackingMode, 'screen-space-2d');
    assert.ok(fallback2dStatus.note.includes('2D screen-space fallback'));
  });

  it('5. Privacy guard: AR modules contain zero MediaRecorder or remote footage uploads', () => {
    const arObjectsSrc = readFileSync(
      join(process.cwd(), 'src/features/reality/arObjects3d.ts'),
      'utf8',
    );
    const arSvcSrc = readFileSync(join(process.cwd(), 'src/services/arEffectsService.ts'), 'utf8');
    for (const src of [arObjectsSrc, arSvcSrc]) {
      assert.equal(src.includes('MediaRecorder'), false);
      assert.equal(src.includes('firebase/storage'), false);
      assert.equal(src.includes('uploadBytes'), false);
    }
  });
});
