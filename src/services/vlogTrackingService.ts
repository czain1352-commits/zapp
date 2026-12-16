import {
  clampNumber,
  clampVlogOffset,
  clampVlogSettings,
  VlogCapabilityKind,
  VlogRuntimeStatus,
  VlogSettings,
  VlogTrackingOffset,
  ZERO_VLOG_OFFSET,
} from '../features/reality/realityTypes';

const FLOW_W = 24;
const FLOW_H = 16;
const FLOW_LEN = FLOW_W * FLOW_H;

interface DeviceOrientationConstructorWithPermission {
  requestPermission?: () => Promise<'granted' | 'denied'>;
}

export function shortestAngleDeltaDeg(current: number, baseline: number): number {
  const diff = (((current - baseline + 180) % 360) + 360) % 360 - 180;
  return diff;
}

/**
 * Probes browser/hardware capabilities honestly without making false 6DoF claims.
 */
export function inspectBrowserMotionCapability(): {
  hasOrientationApi: boolean;
  needsPermissionPrompt: boolean;
} {
  if (typeof window === 'undefined') {
    return { hasOrientationApi: false, needsPermissionPrompt: false };
  }
  const hasOrientationApi = 'DeviceOrientationEvent' in window;
  const ctor = (window as unknown as { DeviceOrientationEvent?: DeviceOrientationConstructorWithPermission })
    .DeviceOrientationEvent;
  const needsPermissionPrompt = typeof ctor?.requestPermission === 'function';
  return { hasOrientationApi, needsPermissionPrompt };
}

/**
 * Real-time dual-source Vlog camera movement tracker:
 * 1) 3DoF DeviceOrientation gyro/accelerometer when hardware sensors actually emit valid angles.
 * 2) Ultra-lightweight 24x16 optical background-shift estimation from live camera video.
 *
 * Strictly zero per-frame React state updates or heap allocations during tracking.
 */
export class VlogTracker {
  private listening = false;
  private permissionState: VlogRuntimeStatus['permissionState'] = 'not-needed';
  private sensorReadingsLive = false;
  private hasCameraFeed = false;
  private thermalThrottled = false;

  // Sensor baseline & latest Euler angles
  private baseAlpha: number | null = null;
  private baseBeta: number | null = null;
  private baseGamma: number | null = null;
  private curAlpha = 0;
  private curBeta = 0;
  private curGamma = 0;

  // Optical camera flow state (pre-allocated typed buffers)
  private flowCanvas: HTMLCanvasElement | null = null;
  private flowCtx: CanvasRenderingContext2D | null = null;
  private prevLuma = new Float32Array(FLOW_LEN);
  private curLuma = new Float32Array(FLOW_LEN);
  private bgWeight = new Float32Array(FLOW_LEN);
  private hasPrevLuma = false;
  private opticalAccumX = 0;
  private opticalAccumY = 0;
  private opticalSampleCounter = 0;

  // Smoothed perspective state
  private currentOffset: VlogTrackingOffset = { ...ZERO_VLOG_OFFSET };
  private lastStepMs = 0;

  private readonly onOrientation = (ev: DeviceOrientationEvent) => {
    if (ev.alpha === null && ev.beta === null && ev.gamma === null) {
      return;
    }
    const alpha = ev.alpha ?? 0;
    const beta = ev.beta ?? 0;
    const gamma = ev.gamma ?? 0;
    this.sensorReadingsLive = true;

    if (this.baseAlpha === null || this.baseBeta === null || this.baseGamma === null) {
      this.baseAlpha = alpha;
      this.baseBeta = beta;
      this.baseGamma = gamma;
    }
    this.curAlpha = alpha;
    this.curBeta = beta;
    this.curGamma = gamma;
  };

  constructor() {
    const cap = inspectBrowserMotionCapability();
    if (cap.needsPermissionPrompt) {
      this.permissionState = 'prompt';
    } else {
      this.permissionState = 'not-needed';
    }
  }

  setHasCameraFeed(active: boolean): void {
    if (this.hasCameraFeed === active) return;
    this.hasCameraFeed = active;
    if (!active) {
      this.hasPrevLuma = false;
      this.opticalAccumX = 0;
      this.opticalAccumY = 0;
    }
  }

  setThermalThrottled(throttled: boolean): void {
    this.thermalThrottled = throttled;
  }

  async requestSensorPermission(): Promise<'granted' | 'denied'> {
    if (typeof window === 'undefined') return 'denied';
    const ctor = (window as unknown as { DeviceOrientationEvent?: DeviceOrientationConstructorWithPermission })
      .DeviceOrientationEvent;
    if (typeof ctor?.requestPermission === 'function') {
      try {
        const res = await ctor.requestPermission();
        this.permissionState = res === 'granted' ? 'granted' : 'denied';
        if (this.permissionState === 'granted') {
          this.startSensors();
        }
        return this.permissionState;
      } catch {
        this.permissionState = 'denied';
        return 'denied';
      }
    }
    this.permissionState = 'not-needed';
    this.startSensors();
    return 'granted';
  }

  startSensors(): void {
    if (this.listening || typeof window === 'undefined') return;
    const cap = inspectBrowserMotionCapability();
    if (!cap.hasOrientationApi || this.permissionState === 'prompt' || this.permissionState === 'denied') {
      return;
    }
    window.addEventListener('deviceorientation', this.onOrientation);
    this.listening = true;
  }

  stopSensors(): void {
    if (this.listening && typeof window !== 'undefined') {
      window.removeEventListener('deviceorientation', this.onOrientation);
    }
    this.listening = false;
    this.hasPrevLuma = false;
    this.currentOffset = { ...ZERO_VLOG_OFFSET };
  }

  resetCenter(): void {
    if (this.sensorReadingsLive) {
      this.baseAlpha = this.curAlpha;
      this.baseBeta = this.curBeta;
      this.baseGamma = this.curGamma;
    } else {
      this.baseAlpha = null;
      this.baseBeta = null;
      this.baseGamma = null;
    }
    this.opticalAccumX = 0;
    this.opticalAccumY = 0;
    this.currentOffset = { ...ZERO_VLOG_OFFSET };
  }

  /**
   * Estimates camera pan purely from background regions of the video frame (inverse of person mask)
   * so moving hands/head inside frame do not falsely move the background.
   */
  sampleOpticalMotion(
    videoEl: HTMLVideoElement,
    personMask?: Float32Array | null,
    maskW = 0,
    maskH = 0,
  ): void {
    if (!this.hasCameraFeed || videoEl.readyState < 2 || typeof document === 'undefined') return;

    // Under thermal guard, sample optical flow every 2nd call
    this.opticalSampleCounter += 1;
    if (this.thermalThrottled && this.opticalSampleCounter % 2 === 1) return;

    if (!this.flowCanvas) {
      this.flowCanvas = document.createElement('canvas');
      this.flowCanvas.width = FLOW_W;
      this.flowCanvas.height = FLOW_H;
      this.flowCtx = this.flowCanvas.getContext('2d', { willReadFrequently: true });
    }
    if (!this.flowCtx) return;

    this.flowCtx.drawImage(videoEl, 0, 0, FLOW_W, FLOW_H);
    const rgba = this.flowCtx.getImageData(0, 0, FLOW_W, FLOW_H).data;

    for (let y = 0; y < FLOW_H; y += 1) {
      for (let x = 0; x < FLOW_W; x += 1) {
        const idx = y * FLOW_W + x;
        const p = idx * 4;
        // Fast perceptual luminance
        this.curLuma[idx] = rgba[p] * 0.299 + rgba[p + 1] * 0.587 + rgba[p + 2] * 0.114;

        let weight = 1;
        if (personMask && maskW > 0 && maskH > 0) {
          const mx = Math.min(maskW - 1, Math.floor((x / FLOW_W) * maskW));
          const my = Math.min(maskH - 1, Math.floor((y / FLOW_H) * maskH));
          const pProb = personMask[my * maskW + mx];
          // Down-weight person silhouette pixels strongly so subject motion doesn't drag background
          weight = pProb > 0.35 ? 0.08 : 1.0;
        }
        this.bgWeight[idx] = weight;
      }
    }

    if (!this.hasPrevLuma) {
      this.prevLuma.set(this.curLuma);
      this.hasPrevLuma = true;
      return;
    }

    // Small search window (-2..2 px) global SAD shift over interior pixels
    let bestDx = 0;
    let bestDy = 0;
    let bestErr = Number.POSITIVE_INFINITY;

    for (let dy = -2; dy <= 2; dy += 1) {
      for (let dx = -2; dx <= 2; dx += 1) {
        let errSum = 0;
        let wSum = 0;
        for (let y = 2; y < FLOW_H - 2; y += 1) {
          const ny = y + dy;
          for (let x = 2; x < FLOW_W - 2; x += 1) {
            const nx = x + dx;
            const curIdx = y * FLOW_W + x;
            const w = this.bgWeight[curIdx];
            if (w < 0.2) continue;
            const prevIdx = ny * FLOW_W + nx;
            errSum += Math.abs(this.curLuma[curIdx] - this.prevLuma[prevIdx]) * w;
            wSum += w;
          }
        }
        const score = wSum > 12 ? errSum / wSum : Number.POSITIVE_INFINITY;
        // Slight zero-bias deadzone suppresses sensor compression noise
        const regularized = dx === 0 && dy === 0 ? score * 0.94 : score;
        if (regularized < bestErr) {
          bestErr = regularized;
          bestDx = dx;
          bestDy = dy;
        }
      }
    }

    this.prevLuma.set(this.curLuma);

    // Camera panning right shifts scene pixels left (bestDx < 0) -> accumulate opposing world shift
    if (bestErr < 42) {
      this.opticalAccumX = clampNumber(this.opticalAccumX - bestDx * 0.055, -1, 1);
      this.opticalAccumY = clampNumber(this.opticalAccumY - bestDy * 0.06, -1, 1);
    }

    // Gentle drift recentering when sensors are absent so optical parallax stays balanced
    if (!this.sensorReadingsLive) {
      this.opticalAccumX *= 0.985;
      this.opticalAccumY *= 0.985;
    }
  }

  /**
   * Steps tracking smoothing forward cleanly for `nowMs` and returns perspective offsets.
   */
  step(rawSettings: VlogSettings, nowMs: number): VlogTrackingOffset {
    const settings = clampVlogSettings(rawSettings);
    if (!settings.enabled) {
      this.stopSensors();
      return ZERO_VLOG_OFFSET;
    }

    this.startSensors();

    const dtSec =
      this.lastStepMs > 0 ? clampNumber((nowMs - this.lastStepMs) / 1000, 0.004, 0.1) : 0.033;
    this.lastStepMs = nowMs;

    const sensScale = settings.sensitivity / 80;
    let targetYaw = 0;
    let targetPitch = 0;
    let targetRoll = 0;

    if (this.sensorReadingsLive && this.baseAlpha !== null && this.baseBeta !== null && this.baseGamma !== null) {
      // Orientation delta relative to neutral pose
      const dYaw = shortestAngleDeltaDeg(this.curAlpha, this.baseAlpha);
      const dPitch = this.curBeta - this.baseBeta;
      const dGamma = this.curGamma - this.baseGamma;

      const deadYaw = Math.abs(dYaw) < 0.45 ? 0 : dYaw;
      const deadPitch = Math.abs(dPitch) < 0.45 ? 0 : dPitch;
      const deadGamma = Math.abs(dGamma) < 0.6 ? 0 : dGamma;

      // Blend gyro orientation with small optical camera stabilization cue
      targetYaw = (deadYaw * 0.58 + this.opticalAccumX * 6) * sensScale;
      targetPitch = (deadPitch * 0.42 + this.opticalAccumY * 4) * sensScale;
      targetRoll = clampNumber(-deadGamma * 0.11 * sensScale, -3.5, 3.5);
    } else if (this.hasCameraFeed) {
      // Optical-only 2DoF camera motion fallback (desktop webcams / tablets without gyro)
      const optX = Math.abs(this.opticalAccumX) < 0.025 ? 0 : this.opticalAccumX;
      const optY = Math.abs(this.opticalAccumY) < 0.025 ? 0 : this.opticalAccumY;
      targetYaw = optX * 16 * sensScale;
      targetPitch = optY * 10 * sensScale;
      targetRoll = 0;
    }

    const clampedTarget = clampVlogOffset({
      yawDeg: targetYaw,
      pitchDeg: targetPitch,
      rollDeg: targetRoll,
      panX: targetYaw / 24,
      panY: targetPitch / 14,
    });

    // Smooth movement damping (tau=0.14s smooth vs 0.035s crisp)
    const tau = settings.smoothMovement ? 0.14 : 0.035;
    const alpha = 1 - Math.exp(-dtSec / tau);

    this.currentOffset = clampVlogOffset({
      yawDeg: this.currentOffset.yawDeg + (clampedTarget.yawDeg - this.currentOffset.yawDeg) * alpha,
      pitchDeg: this.currentOffset.pitchDeg + (clampedTarget.pitchDeg - this.currentOffset.pitchDeg) * alpha,
      rollDeg: this.currentOffset.rollDeg + (clampedTarget.rollDeg - this.currentOffset.rollDeg) * alpha,
      panX: this.currentOffset.panX + (clampedTarget.panX - this.currentOffset.panX) * alpha,
      panY: this.currentOffset.panY + (clampedTarget.panY - this.currentOffset.panY) * alpha,
    });

    return this.currentOffset;
  }

  getStatus(rawSettings: VlogSettings): VlogRuntimeStatus {
    const settings = clampVlogSettings(rawSettings);
    const cap = inspectBrowserMotionCapability();

    let capability: VlogCapabilityKind = 'unavailable';
    let note = 'Camera inactive. Turn camera on to track movement.';

    if (this.sensorReadingsLive && this.hasCameraFeed) {
      capability = 'hybrid';
      note =
        '3DoF gyro & orientation sensors + camera motion active (depth parallax only — 6DoF room tracking requires native ARCore/ARKit).';
    } else if (this.sensorReadingsLive) {
      capability = 'sensors-3dof';
      note = '3DoF device orientation tracking active (rotational tilt & pan, not 6DoF).';
    } else if (cap.needsPermissionPrompt && this.permissionState === 'prompt') {
      capability = this.hasCameraFeed ? 'optical-2dof' : 'unavailable';
      note =
        'Tap Allow Sensors to enable phone gyro tracking; currently using 2D camera pan only (not 6DoF).';
    } else if (cap.needsPermissionPrompt && this.permissionState === 'denied') {
      capability = this.hasCameraFeed ? 'optical-2dof' : 'unavailable';
      note =
        'Motion sensor permission denied — limited to 2D camera motion tracking (not 6DoF).';
    } else if (this.hasCameraFeed) {
      capability = 'optical-2dof';
      note =
        'No active gyroscope detected — using camera pan tracking (2DoF parallax only, not 6DoF).';
    }

    if (settings.enabled && this.thermalThrottled) {
      note = `${note} Reduced tracking rate to keep device cool.`;
    }

    return {
      capability,
      permissionState: this.permissionState,
      is6DofSupported: false,
      thermalThrottled: this.thermalThrottled,
      note,
    };
  }

  dispose(): void {
    this.stopSensors();
    this.flowCanvas = null;
    this.flowCtx = null;
  }
}
