import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import {
  areRealitySettingsEqual,
  clampVlogOffset,
  clampVlogSettings,
  DEFAULT_REALITY_SETTINGS,
  DEFAULT_VLOG_SETTINGS,
  ZERO_VLOG_OFFSET,
} from '../../features/reality/realityTypes';
import { shortestAngleDeltaDeg, VlogTracker } from '../vlogTrackingService';

describe('Zapp Reality Call — Phase 3 (Vlog Mode)', () => {
  it('1. Clamps Vlog settings and perspective offsets safely to prevent distortion', () => {
    const clamped = clampVlogSettings({
      enabled: true,
      smoothMovement: false,
      sensitivity: 999,
    });
    assert.equal(clamped.enabled, true);
    assert.equal(clamped.smoothMovement, false);
    assert.equal(clamped.sensitivity, 150);

    const minClamped = clampVlogSettings({
      enabled: false,
      smoothMovement: true,
      sensitivity: -10,
    });
    assert.equal(minClamped.sensitivity, 20);

    const clampedOffset = clampVlogOffset({
      yawDeg: 80,
      pitchDeg: -50,
      rollDeg: 14,
      panX: 3.5,
      panY: -4.2,
    });
    assert.equal(clampedOffset.yawDeg, 28);
    assert.equal(clampedOffset.pitchDeg, -16);
    assert.equal(clampedOffset.rollDeg, 3.5);
    assert.equal(clampedOffset.panX, 1);
    assert.equal(clampedOffset.panY, -1);
  });

  it('2. Detects Vlog setting differences in areRealitySettingsEqual', () => {
    const a = { ...DEFAULT_REALITY_SETTINGS, vlog: { ...DEFAULT_VLOG_SETTINGS } };
    const b = {
      ...DEFAULT_REALITY_SETTINGS,
      vlog: { ...DEFAULT_VLOG_SETTINGS, enabled: true },
    };
    const c = {
      ...DEFAULT_REALITY_SETTINGS,
      vlog: { ...DEFAULT_VLOG_SETTINGS, enabled: true, sensitivity: 120 },
    };
    const d = {
      ...DEFAULT_REALITY_SETTINGS,
      vlog: { ...DEFAULT_VLOG_SETTINGS, enabled: true, smoothMovement: false },
    };

    assert.equal(areRealitySettingsEqual(a, { ...a }), true);
    assert.equal(areRealitySettingsEqual(a, b), false);
    assert.equal(areRealitySettingsEqual(b, c), false);
    assert.equal(areRealitySettingsEqual(b, d), false);
  });

  it('3. Computes shortest compass angle delta across the 0/360 wrap-around boundary', () => {
    assert.equal(shortestAngleDeltaDeg(2, 358), 4);
    assert.equal(shortestAngleDeltaDeg(358, 2), -4);
    assert.equal(shortestAngleDeltaDeg(90, 90), 0);
    assert.equal(shortestAngleDeltaDeg(190, 10), -180);
  });

  it('4. Reports honest browser sensor limitations (never fakes 6DoF) and respects thermal throttling', () => {
    const tracker = new VlogTracker();

    // Without camera or sensors -> unavailable & strictly is6DofSupported: false
    const idleStatus = tracker.getStatus({ ...DEFAULT_VLOG_SETTINGS, enabled: true });
    assert.equal(idleStatus.is6DofSupported, false);
    assert.equal(idleStatus.capability, 'unavailable');

    // With camera active but no gyroscope -> optical-2dof honest notice
    tracker.setHasCameraFeed(true);
    const camStatus = tracker.getStatus({ ...DEFAULT_VLOG_SETTINGS, enabled: true });
    assert.equal(camStatus.is6DofSupported, false);
    assert.equal(camStatus.capability, 'optical-2dof');
    assert.ok(camStatus.note.includes('not 6DoF'));

    // Thermal guard reflects cleanly in status notice when active
    tracker.setThermalThrottled(true);
    const warmStatus = tracker.getStatus({ ...DEFAULT_VLOG_SETTINGS, enabled: true });
    assert.equal(warmStatus.thermalThrottled, true);
    assert.ok(warmStatus.note.toLowerCase().includes('cool'));

    // Disabled tracking always returns exact ZERO_VLOG_OFFSET
    const disabledOffset = tracker.step({ enabled: false, smoothMovement: true, sensitivity: 100 }, 1000);
    assert.deepEqual(disabledOffset, ZERO_VLOG_OFFSET);

    // Reset view returns centered offset
    tracker.resetCenter();
    const afterReset = tracker.step({ enabled: true, smoothMovement: true, sensitivity: 80 }, 1033);
    assert.deepEqual(afterReset, ZERO_VLOG_OFFSET);

    tracker.dispose();
  });

  it('5. Smooth movement interpolates gradually compared to crisp tracking', () => {
    const trackerSmooth = new VlogTracker();
    const trackerCrisp = new VlogTracker();

    // Simulate internal non-zero optical pan accumulator to verify smoothing damping curve
    (trackerSmooth as unknown as { hasCameraFeed: boolean; opticalAccumX: number }).hasCameraFeed = true;
    (trackerSmooth as unknown as { opticalAccumX: number }).opticalAccumX = 0.8;
    (trackerCrisp as unknown as { hasCameraFeed: boolean; opticalAccumX: number }).hasCameraFeed = true;
    (trackerCrisp as unknown as { opticalAccumX: number }).opticalAccumX = 0.8;

    const smoothFirst = trackerSmooth.step({ enabled: true, smoothMovement: true, sensitivity: 80 }, 1000);
    const crispFirst = trackerCrisp.step({ enabled: true, smoothMovement: false, sensitivity: 80 }, 1000);

    assert.ok(Math.abs(smoothFirst.yawDeg) < Math.abs(crispFirst.yawDeg));
    assert.ok(crispFirst.yawDeg > 0);

    trackerSmooth.dispose();
    trackerCrisp.dispose();
  });

  it('6. Vlog tracking service contains no MediaRecorder or cloud media uploads', () => {
    const src = readFileSync(join(process.cwd(), 'src/services/vlogTrackingService.ts'), 'utf8');
    assert.equal(src.includes('MediaRecorder'), false);
    assert.equal(src.includes('firebase/storage'), false);
  });
});
