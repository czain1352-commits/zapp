import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Ar3dSceneController } from '../features/reality/arObjects3d';
import {
  AR_OBJECTS_META,
  ArPlacementLayer,
  ArRuntimeStatus,
  ArSettings,
  ArTrackingMode,
  clampArSettings,
  clampVlogOffset,
  countActiveArObjects,
  evaluateArObjectBudget,
  hasActiveArEffects,
  isAndroidUserAgent,
  QUALITY_PROFILES,
  RealityMode,
  ResolvedQualityTier,
  VlogTrackingOffset,
} from '../features/reality/realityTypes';
import { detectReality3dCapability } from './reality3dEngine';

interface NavigatorWithXr {
  xr?: {
    isSessionSupported?: (mode: string) => Promise<boolean>;
  };
}

let cachedWebXrArSupported: boolean | null = null;
let webXrProbeStarted = false;

/**
 * Probes real browser WebXR immersive-ar availability (Android Chrome ARCore).
 * Never claims plane/room SLAM tracking unless genuinely active.
 */
export async function probeWebXrArSupport(): Promise<boolean> {
  if (cachedWebXrArSupported !== null) return cachedWebXrArSupported;
  if (typeof navigator === 'undefined') {
    cachedWebXrArSupported = false;
    return false;
  }
  const nav = navigator as unknown as NavigatorWithXr;
  if (!nav.xr || typeof nav.xr.isSessionSupported !== 'function') {
    cachedWebXrArSupported = false;
    return false;
  }
  try {
    const supported = await nav.xr.isSessionSupported('immersive-ar');
    cachedWebXrArSupported = Boolean(supported);
    return cachedWebXrArSupported;
  } catch {
    cachedWebXrArSupported = false;
    return false;
  }
}

export function getCachedWebXrArSupport(): boolean {
  if (!webXrProbeStarted && typeof navigator !== 'undefined') {
    webXrProbeStarted = true;
    void probeWebXrArSupport();
  }
  return Boolean(cachedWebXrArSupported);
}

export function buildArRuntimeStatus(params: {
  mode: RealityMode;
  arSettings: ArSettings;
  quality: ResolvedQualityTier;
  thermalThrottled: boolean;
  using2dFallback: boolean;
  webgl3dSupported: boolean;
  webXrSupported?: boolean;
}): ArRuntimeStatus {
  const ar = clampArSettings(params.arSettings);
  const activeCount = countActiveArObjects(ar);
  const budget = evaluateArObjectBudget(params.quality, params.thermalThrottled);
  const renderedCount = Math.min(activeCount, budget);
  const reducedForPerformance = activeCount > renderedCount || params.thermalThrottled;
  const webXrSupported = params.webXrSupported ?? getCachedWebXrArSupport();
  const android = isAndroidUserAgent();

  let trackingMode: ArTrackingMode = 'screen-space-3d';
  if (params.mode === 'world3d' && params.webgl3dSupported && !params.using2dFallback) {
    trackingMode = 'world-3d-anchored';
  } else if (params.using2dFallback || !params.webgl3dSupported) {
    trackingMode = 'screen-space-2d';
  } else if (params.mode !== 'normal') {
    trackingMode = 'occlusion-3d-overlay';
  } else {
    trackingMode = 'screen-space-3d';
  }

  let note = 'Tap any AR object below to place it in your video call.';
  if (activeCount > 0) {
    if (trackingMode === 'world-3d-anchored') {
      note =
        'Objects are placed in real 3D coordinates inside your Virtual World with depth & Vlog camera parallax.';
    } else if (trackingMode === 'occlusion-3d-overlay') {
      note = webXrSupported
        ? 'WebXR ARCore detected on Android; active WebRTC call uses occlusion-aware 3D overlay (person cutout in front of behind-stage props) to preserve encrypted live calling.'
        : 'Occlusion-aware 3D overlay active (not surface SLAM) — behind-stage props stay behind your silhouette.';
    } else if (trackingMode === 'screen-space-3d') {
      note = webXrSupported
        ? 'Screen-space 3D overlay over camera feed. Choose a background or 3D World for person occlusion depth.'
        : 'Screen-space 3D overlay only (no physical surface SLAM in browser WebRTC camera mode).';
    } else {
      note = android
        ? '2D screen-space fallback active for smooth Android performance.'
        : '2D screen-space fallback active (WebGL 3D overlay unavailable).';
    }

    if (activeCount > renderedCount) {
      note = `${note} Showing ${renderedCount} of ${activeCount} active items at ${params.quality} quality.`;
    } else if (params.thermalThrottled) {
      note = `${note} Particle density reduced to prevent overheating.`;
    }
  } else if (webXrSupported) {
    note =
      'Android WebXR AR device detected · Calls use live 3D depth/screen overlay without capturing raw room scans.';
  }

  return {
    trackingMode,
    activeCount,
    renderedCount,
    webXrSupported,
    webgl3dSupported: params.webgl3dSupported,
    reducedForPerformance,
    note,
  };
}

function draw2dFallbackLayer(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  ar: ArSettings,
  layer: ArPlacementLayer,
  timeSec: number,
  quality: ResolvedQualityTier,
  thermalThrottled: boolean,
  vlogOffset?: VlogTrackingOffset,
): void {
  ctx.clearRect(0, 0, w, h);
  const budget = evaluateArObjectBudget(quality, thermalThrottled);
  const vlog = vlogOffset ? clampVlogOffset(vlogOffset) : null;
  const shiftX = vlog ? vlog.panX * w * (layer === 'behind' ? 0.06 : 0.03) : 0;
  const shiftY = vlog ? vlog.panY * h * (layer === 'behind' ? 0.04 : 0.02) : 0;
  const intensity = ar.intensity / 100;

  let totalEnabledSeen = 0;
  for (const meta of AR_OBJECTS_META) {
    const st = ar.objects[meta.id];
    if (!st.enabled) continue;
    totalEnabledSeen += 1;
    if (totalEnabledSeen > budget) break;
    if (st.layer !== layer) continue;

    const cx = w * 0.5 + (st.x / 100) * w * 0.42 + shiftX;
    const cy = h * 0.5 - (st.y / 60) * h * 0.36 - shiftY;
    const s = (st.scale / 100) * (Math.min(w, h) / 360);

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate((st.rotationDeg * Math.PI) / 180 * 0.15);
    ctx.scale(s, s);

    if (meta.id === 'ar_virtual_plants') {
      // Ceramic planter + swaying 2D botanical leaves
      ctx.fillStyle = '#d6cfc2';
      ctx.beginPath();
      ctx.moveTo(-22, 0);
      ctx.lineTo(22, 0);
      ctx.lineTo(17, 42);
      ctx.lineTo(-17, 42);
      ctx.closePath();
      ctx.fill();
      for (let i = -2; i <= 2; i += 1) {
        const sway = Math.sin(timeSec * 1.5 + i) * 4;
        ctx.fillStyle = i % 2 === 0 ? '#2f855a' : '#38a169';
        ctx.beginPath();
        ctx.ellipse(i * 12 + sway, -24 - Math.abs(i) * 4, 11, 26, i * 0.28, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (meta.id === 'ar_flying_birds') {
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 2.4;
      for (let i = 0; i < 4; i += 1) {
        const bx = Math.cos(timeSec * 0.9 + i * 1.4) * 65;
        const by = Math.sin(timeSec * 1.6 + i * 1.4) * 20;
        const flap = Math.sin(timeSec * 9 + i) * 6;
        ctx.beginPath();
        ctx.moveTo(bx - 12, by + flap);
        ctx.quadraticCurveTo(bx - 5, by - 5, bx, by);
        ctx.quadraticCurveTo(bx + 5, by - 5, bx + 12, by + flap);
        ctx.stroke();
      }
    } else if (meta.id === 'ar_butterflies') {
      for (let i = 0; i < 4; i += 1) {
        const bx = Math.sin(timeSec * 0.8 + i * 1.5) * 60;
        const by = Math.cos(timeSec * 1.7 + i * 1.5) * 25;
        const flap = Math.abs(Math.sin(timeSec * 11 + i)) * 0.8 + 0.25;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(45, 212, 191, 0.85)' : 'rgba(245, 158, 11, 0.85)';
        ctx.beginPath();
        ctx.ellipse(bx - 6 * flap, by, 8 * flap, 6, -0.3, 0, Math.PI * 2);
        ctx.ellipse(bx + 6 * flap, by, 8 * flap, 6, 0.3, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (meta.id === 'ar_decorative_lights') {
      ctx.strokeStyle = 'rgba(30,41,59,0.85)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-140, -18);
      ctx.quadraticCurveTo(0, 26, 140, -18);
      ctx.stroke();
      for (let i = 0; i < 7; i += 1) {
        const u = i / 6 - 0.5;
        const bx = u * 260;
        const by = -18 + (1 - u * u * 4) * 22;
        const glow = 0.55 + 0.35 * Math.sin(timeSec * 2.4 + i);
        ctx.fillStyle = `rgba(251, 191, 36, ${Math.min(0.95, glow * intensity)})`;
        ctx.beginPath();
        ctx.arc(bx, by + 8, 7, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (meta.id === 'ar_floating_particles') {
      const count = Math.max(8, Math.round(18 * intensity));
      for (let i = 0; i < count; i += 1) {
        const px = Math.sin(timeSec * 0.5 + i * 2.1) * 140;
        const py = Math.cos(timeSec * 0.65 + i * 1.7) * 75;
        ctx.fillStyle = 'rgba(254, 240, 138, 0.75)';
        ctx.beginPath();
        ctx.arc(px, py, 2.8, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (meta.id === 'ar_env_lantern') {
      ctx.strokeStyle = '#d4a346';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(-18, -28, 36, 48);
      ctx.fillStyle = `rgba(245, 158, 11, ${Math.min(0.9, 0.7 * intensity)})`;
      ctx.beginPath();
      ctx.arc(0, 0, 8, 0, Math.PI * 2);
      ctx.fill();
    } else if (meta.id === 'ar_water_petals') {
      for (let i = 0; i < 14; i += 1) {
        const px = Math.sin(i * 3.1 + timeSec * 0.7) * 130;
        const py = (((i * 29 + timeSec * 48) % 180) - 90);
        ctx.fillStyle = i % 2 === 0 ? 'rgba(249, 168, 212, 0.85)' : 'rgba(186, 230, 253, 0.75)';
        ctx.beginPath();
        ctx.ellipse(px, py, 4.5, 2.8, timeSec + i, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (meta.id === 'ar_3d_ring') {
      ctx.strokeStyle = 'rgba(234, 179, 8, 0.85)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.ellipse(0, 0, 54, 54 * (0.75 + 0.25 * Math.cos(timeSec * 0.6)), timeSec * 0.3, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.restore();
  }
}

/**
 * Transparent WebGL 3D AR Overlay Engine (with seamless 2D canvas fallback).
 * Uses a single WebGL context to output optional behind-person and front-of-person AR layers.
 */
export class RealityArOverlayEngine {
  private renderer: THREE.WebGLRenderer | null = null;
  private glCanvas: HTMLCanvasElement | null = null;
  private scene: THREE.Scene | null = null;
  private camera: THREE.PerspectiveCamera | null = null;
  private pmrem: THREE.PMREMGenerator | null = null;
  private envTex: THREE.Texture | null = null;
  private arController = new Ar3dSceneController();

  private behindCanvas: HTMLCanvasElement | null = null;
  private behindCtx: CanvasRenderingContext2D | null = null;
  private frontCanvas: HTMLCanvasElement | null = null;
  private frontCtx: CanvasRenderingContext2D | null = null;

  private use2dFallback = false;
  private avgRenderMs = 0;
  private slowStreak = 0;

  isUsing2dFallback(): boolean {
    return this.use2dFallback;
  }

  getAvgRenderMs(): number {
    return Math.round(this.avgRenderMs);
  }

  private ensure2dBuffers(w: number, h: number): void {
    if (!this.behindCanvas) {
      this.behindCanvas = document.createElement('canvas');
      this.behindCtx = this.behindCanvas.getContext('2d');
    }
    if (!this.frontCanvas) {
      this.frontCanvas = document.createElement('canvas');
      this.frontCtx = this.frontCanvas.getContext('2d');
    }
    if (this.behindCanvas.width !== w || this.behindCanvas.height !== h) {
      this.behindCanvas.width = w;
      this.behindCanvas.height = h;
    }
    if (this.frontCanvas.width !== w || this.frontCanvas.height !== h) {
      this.frontCanvas.width = w;
      this.frontCanvas.height = h;
    }
  }

  private ensureWebGl(w: number, h: number, quality: ResolvedQualityTier): boolean {
    if (this.use2dFallback || typeof document === 'undefined') return false;
    const cap = detectReality3dCapability();
    if (!cap.webglSupported) {
      this.use2dFallback = true;
      return false;
    }

    if (!this.renderer || !this.glCanvas || !this.scene || !this.camera) {
      try {
        this.glCanvas = document.createElement('canvas');
        this.glCanvas.width = w;
        this.glCanvas.height = h;
        const renderer = new THREE.WebGLRenderer({
          canvas: this.glCanvas,
          alpha: true,
          antialias: !cap.isSoftwareGl && quality !== 'low',
          powerPreference: cap.isAndroid ? 'default' : 'high-performance',
          preserveDrawingBuffer: true,
        });
        renderer.setClearColor(0x000000, 0);
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.05;

        const scene = new THREE.Scene();
        const pmrem = new THREE.PMREMGenerator(renderer);
        const roomEnv = new RoomEnvironment();
        const envRT = pmrem.fromScene(roomEnv, 0.04);
        roomEnv.dispose();
        scene.environment = envRT.texture;
        scene.environmentIntensity = 0.72;

        const keyLight = new THREE.DirectionalLight(0xfff1d6, 1.85);
        keyLight.position.set(4, 7, 5);
        const hemiLight = new THREE.HemisphereLight(0xc7d2fe, 0x334155, 0.85);
        const rimLight = new THREE.DirectionalLight(0xbae6fd, 0.75);
        rimLight.position.set(-5, 3, -6);
        scene.add(keyLight, hemiLight, rimLight);

        this.arController.attachToScene(scene);

        this.renderer = renderer;
        this.scene = scene;
        this.pmrem = pmrem;
        this.envTex = envRT.texture;
        this.camera = new THREE.PerspectiveCamera(52, w / Math.max(1, h), 0.1, 60);
      } catch {
        this.use2dFallback = true;
        return false;
      }
    }

    const profile = QUALITY_PROFILES[quality];
    const dpr = Math.min(window.devicePixelRatio || 1, cap.isSoftwareGl ? 1 : profile.maxDpr);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
    return true;
  }

  /**
   * Renders enabled AR objects into transparent behind-subject and front-of-subject canvases.
   * Skips rendering entirely when no AR objects are enabled (zero GPU waste).
   */
  renderLayers(params: {
    width: number;
    height: number;
    timeSec: number;
    arSettings: ArSettings;
    quality: ResolvedQualityTier;
    thermalThrottled: boolean;
    splitOcclusionLayers: boolean;
    vlogOffset?: VlogTrackingOffset;
  }): { behindCanvas: HTMLCanvasElement | null; frontCanvas: HTMLCanvasElement | null } {
    const ar = clampArSettings(params.arSettings);
    if (!hasActiveArEffects(ar)) {
      return { behindCanvas: null, frontCanvas: null };
    }

    const w = Math.max(64, params.width);
    const h = Math.max(64, params.height);
    this.ensure2dBuffers(w, h);

    const budget = evaluateArObjectBudget(params.quality, params.thermalThrottled);
    let hasBehind = false;
    let hasFront = false;
    let seen = 0;
    for (const meta of AR_OBJECTS_META) {
      const st = ar.objects[meta.id];
      if (!st.enabled) continue;
      seen += 1;
      if (seen > budget) break;
      if (!params.splitOcclusionLayers || st.layer === 'front') {
        hasFront = true;
      } else {
        hasBehind = true;
      }
    }

    const start = performance.now();

    if (this.ensureWebGl(w, h, params.quality) && this.renderer && this.scene && this.camera && this.glCanvas) {
      const vlog = params.vlogOffset ? clampVlogOffset(params.vlogOffset) : null;
      const yawRad = vlog ? THREE.MathUtils.degToRad(vlog.yawDeg * 0.45) : 0;
      const pitchRad = vlog ? THREE.MathUtils.degToRad(vlog.pitchDeg * 0.45) : 0;
      const panX = vlog ? vlog.panX * 0.38 : 0;
      const panY = vlog ? vlog.panY * 0.25 : 0;

      this.camera.position.set(panX, 1.4 + panY, 0);
      this.camera.lookAt(panX - Math.sin(yawRad) * 6, 1.4 + panY - Math.sin(pitchRad) * 4, -6);
      if (vlog && Math.abs(vlog.rollDeg) > 0.04) {
        this.camera.rotateZ(THREE.MathUtils.degToRad(vlog.rollDeg * 0.7));
      }

      this.arController.update({
        elapsedSec: params.timeSec,
        arSettings: ar,
        quality: params.quality,
        thermalThrottled: params.thermalThrottled,
        isWorld3d: false,
      });

      if (params.splitOcclusionLayers) {
        if (hasBehind && this.behindCtx && this.behindCanvas) {
          this.arController.setVisibleLayerFilter('behind');
          this.renderer.clear();
          this.renderer.render(this.scene, this.camera);
          this.behindCtx.clearRect(0, 0, w, h);
          this.behindCtx.drawImage(this.glCanvas, 0, 0, w, h);
        }
        if (hasFront && this.frontCtx && this.frontCanvas) {
          this.arController.setVisibleLayerFilter('front');
          this.renderer.clear();
          this.renderer.render(this.scene, this.camera);
          this.frontCtx.clearRect(0, 0, w, h);
          this.frontCtx.drawImage(this.glCanvas, 0, 0, w, h);
        }
      } else if (hasFront && this.frontCtx && this.frontCanvas) {
        this.arController.setVisibleLayerFilter('all');
        this.renderer.clear();
        this.renderer.render(this.scene, this.camera);
        this.frontCtx.clearRect(0, 0, w, h);
        this.frontCtx.drawImage(this.glCanvas, 0, 0, w, h);
      }

      const elapsed = performance.now() - start;
      this.avgRenderMs = this.avgRenderMs === 0 ? elapsed : this.avgRenderMs * 0.85 + elapsed * 0.15;

      // Auto-fall back to crisp 2D screen-space AR if WebGL draw consistently stalls weak hardware
      if (params.quality === 'low' && this.avgRenderMs > 36) {
        this.slowStreak += 1;
        if (this.slowStreak >= 20) {
          this.use2dFallback = true;
        }
      } else {
        this.slowStreak = 0;
      }

      return {
        behindCanvas: hasBehind ? this.behindCanvas : null,
        frontCanvas: hasFront ? this.frontCanvas : null,
      };
    }

    // Lightweight 2D procedural fallback
    if (params.splitOcclusionLayers) {
      if (hasBehind && this.behindCtx) {
        draw2dFallbackLayer(
          this.behindCtx,
          w,
          h,
          ar,
          'behind',
          params.timeSec,
          params.quality,
          params.thermalThrottled,
          params.vlogOffset,
        );
      }
      if (hasFront && this.frontCtx) {
        draw2dFallbackLayer(
          this.frontCtx,
          w,
          h,
          ar,
          'front',
          params.timeSec,
          params.quality,
          params.thermalThrottled,
          params.vlogOffset,
        );
      }
    } else if (hasFront && this.frontCtx) {
      // Combine both layers in screen-space when normal camera has no silhouette cutout
      draw2dFallbackLayer(
        this.frontCtx,
        w,
        h,
        {
          ...ar,
          objects: Object.fromEntries(
            AR_OBJECTS_META.map((m) => [m.id, { ...ar.objects[m.id], layer: 'front' }]),
          ) as ArSettings['objects'],
        },
        'front',
        params.timeSec,
        params.quality,
        params.thermalThrottled,
        params.vlogOffset,
      );
    }

    const elapsed = performance.now() - start;
    this.avgRenderMs = this.avgRenderMs === 0 ? elapsed : this.avgRenderMs * 0.85 + elapsed * 0.15;

    return {
      behindCanvas: hasBehind ? this.behindCanvas : null,
      frontCanvas: hasFront ? this.frontCanvas : null,
    };
  }

  dispose(): void {
    this.arController.dispose();
    if (this.envTex) {
      this.envTex.dispose();
      this.envTex = null;
    }
    if (this.pmrem) {
      this.pmrem.dispose();
      this.pmrem = null;
    }
    if (this.renderer) {
      this.renderer.dispose();
      this.renderer = null;
    }
    this.scene = null;
    this.camera = null;
    this.glCanvas = null;
    this.behindCanvas = null;
    this.behindCtx = null;
    this.frontCanvas = null;
    this.frontCtx = null;
    this.slowStreak = 0;
  }
}
