import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Ar3dSceneController } from '../features/reality/arObjects3d';
import {
  ArPlacementLayer,
  ArSettings,
  clampNumber,
  clampVlogOffset,
  clampWorld3dCamera,
  isAndroidUserAgent,
  QUALITY_PROFILES,
  ResolvedQualityTier,
  VlogTrackingOffset,
  World3dCameraPose,
} from '../features/reality/realityTypes';
import { buildWorld3dScene, BuiltWorld3dScene } from '../features/reality/worlds3dLibrary';
import { ensureWorldAssetsCached, WorldAssetBundle } from './realityWorldCache';

export interface Reality3dCapability {
  webglSupported: boolean;
  isSoftwareGl: boolean;
  isAndroid: boolean;
  rendererLabel: string;
}

let cachedCapability: Reality3dCapability | null = null;

export function detectReality3dCapability(): Reality3dCapability {
  if (cachedCapability) return cachedCapability;
  const android = isAndroidUserAgent();
  if (typeof document === 'undefined') {
    cachedCapability = {
      webglSupported: false,
      isSoftwareGl: false,
      isAndroid: android,
      rendererLabel: 'headless',
    };
    return cachedCapability;
  }

  try {
    const probeCanvas = document.createElement('canvas');
    const gl = (probeCanvas.getContext('webgl2') ||
      probeCanvas.getContext('webgl')) as WebGLRenderingContext | null;
    if (!gl) {
      cachedCapability = {
        webglSupported: false,
        isSoftwareGl: false,
        isAndroid: android,
        rendererLabel: 'unavailable',
      };
      return cachedCapability;
    }

    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const unmasked = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '') : '';
    const isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(unmasked);

    // Explicitly lose context on temporary probe canvas so GPU slot is freed immediately
    gl.getExtension('WEBGL_lose_context')?.loseContext();

    cachedCapability = {
      webglSupported: true,
      isSoftwareGl,
      isAndroid: android,
      rendererLabel: unmasked || 'WebGL',
    };
    return cachedCapability;
  } catch {
    cachedCapability = {
      webglSupported: false,
      isSoftwareGl: false,
      isAndroid: android,
      rendererLabel: 'blocked',
    };
    return cachedCapability;
  }
}

export class Reality3dEngine {
  private canvas: HTMLCanvasElement | null = null;
  private renderer: THREE.WebGLRenderer | null = null;
  private camera: THREE.PerspectiveCamera | null = null;
  private pmremGenerator: THREE.PMREMGenerator | null = null;
  private roomEnvTexture: THREE.Texture | null = null;
  private builtScene: BuiltWorld3dScene | null = null;
  private arController = new Ar3dSceneController();

  private activeWorldId: string | null = null;
  private activeQuality: ResolvedQualityTier | null = null;
  private pendingBuildKey: string | null = null;

  private capability: Reality3dCapability = detectReality3dCapability();
  private fallbackTriggered = false;
  private fallbackReason = '';
  private slowFrameStreak = 0;
  private avgRenderMs = 0;
  private contextLostHandler: ((e: Event) => void) | null = null;

  getCanvas(): HTMLCanvasElement | null {
    return this.canvas;
  }

  isFallbackActive(): boolean {
    return this.fallbackTriggered;
  }

  getFallbackReason(): string {
    return this.fallbackReason;
  }

  getAvgRenderMs(): number {
    return Math.round(this.avgRenderMs);
  }

  getCapability(): Reality3dCapability {
    return this.capability;
  }

  clearFallbackIfSupported(): void {
    if (this.capability.webglSupported) {
      this.fallbackTriggered = false;
      this.fallbackReason = '';
      this.slowFrameStreak = 0;
    }
  }

  private ensureRenderer(width: number, height: number, quality: ResolvedQualityTier): boolean {
    if (this.fallbackTriggered) return false;
    this.capability = detectReality3dCapability();
    if (!this.capability.webglSupported || typeof document === 'undefined') {
      this.fallbackTriggered = true;
      this.fallbackReason = 'WebGL 3D unavailable on this device — using Phase 1 scene';
      return false;
    }

    const effectiveQuality: ResolvedQualityTier =
      this.capability.isSoftwareGl && quality === 'high' ? 'medium' : quality;
    const profile = QUALITY_PROFILES[effectiveQuality];

    if (!this.renderer || !this.canvas) {
      try {
        this.canvas = document.createElement('canvas');
        this.canvas.width = width;
        this.canvas.height = height;

        this.contextLostHandler = (e: Event) => {
          e.preventDefault();
          this.fallbackTriggered = true;
          this.fallbackReason = 'Graphics context reset — switched smoothly to Phase 1 scene';
        };
        this.canvas.addEventListener('webglcontextlost', this.contextLostHandler);

        const renderer = new THREE.WebGLRenderer({
          canvas: this.canvas,
          antialias: !this.capability.isSoftwareGl && effectiveQuality !== 'low',
          alpha: false,
          powerPreference: this.capability.isAndroid ? 'default' : 'high-performance',
          preserveDrawingBuffer: true,
        });

        renderer.outputColorSpace = THREE.SRGBColorSpace;
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.05;
        renderer.shadowMap.enabled = profile.enableShadows && !this.capability.isSoftwareGl;
        renderer.shadowMap.type = THREE.PCFSoftShadowMap;

        const pmrem = new THREE.PMREMGenerator(renderer);
        const roomEnv = new RoomEnvironment();
        const envRT = pmrem.fromScene(roomEnv, 0.04);
        roomEnv.dispose();

        this.renderer = renderer;
        this.pmremGenerator = pmrem;
        this.roomEnvTexture = envRT.texture;
        this.camera = new THREE.PerspectiveCamera(56, width / Math.max(1, height), 0.25, 160);
      } catch {
        this.fallbackTriggered = true;
        this.fallbackReason = '3D graphics initialization failed — using Phase 1 scene';
        return false;
      }
    }

    const dpr = Math.min(window.devicePixelRatio || 1, this.capability.isSoftwareGl ? 1 : profile.maxDpr);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(width, height, false);
    this.renderer.shadowMap.enabled = profile.enableShadows && !this.capability.isSoftwareGl;

    if (this.camera) {
      this.camera.aspect = width / Math.max(1, height);
      this.camera.updateProjectionMatrix();
    }
    return true;
  }

  private ensureSceneLoaded(worldId: string, quality: ResolvedQualityTier): void {
    const buildKey = `${worldId}:${quality}`;
    if (this.activeWorldId === worldId && this.activeQuality === quality && this.builtScene) {
      return;
    }
    if (this.pendingBuildKey === buildKey) {
      return;
    }
    this.pendingBuildKey = buildKey;

    void ensureWorldAssetsCached(worldId)
      .then((bundle: WorldAssetBundle) => {
        if (this.pendingBuildKey !== buildKey || !this.renderer) return;
        this.arController.detachFromScene();
        this.builtScene?.dispose();
        const built = buildWorld3dScene(worldId, quality, bundle);
        if (this.roomEnvTexture) {
          built.scene.environment = this.roomEnvTexture;
          built.scene.environmentIntensity = 0.62;
        }
        this.arController.attachToScene(built.scene);
        this.builtScene = built;
        this.activeWorldId = worldId;
        this.activeQuality = quality;
        this.slowFrameStreak = 0;
      })
      .catch(() => {
        this.fallbackTriggered = true;
        this.fallbackReason = '3D environment assets unavailable — using Phase 1 scene';
      })
      .finally(() => {
        if (this.pendingBuildKey === buildKey) {
          this.pendingBuildKey = null;
        }
      });
  }

  private applyCameraPose(rawPose: World3dCameraPose, rawVlogOffset?: VlogTrackingOffset): void {
    if (!this.camera) return;
    const pose = clampWorld3dCamera(rawPose);
    const vlog = rawVlogOffset ? clampVlogOffset(rawVlogOffset) : null;

    const totalYaw = pose.yaw + (vlog ? vlog.yawDeg : 0);
    const totalPitch = clampNumber(pose.pitch + (vlog ? vlog.pitchDeg : 0), -18, 42);
    const yawRad = THREE.MathUtils.degToRad(totalYaw);
    const pitchRad = THREE.MathUtils.degToRad(totalPitch);

    // Orbit smoothly + subtle lateral depth parallax so near & distant objects shift naturally
    const targetX = vlog ? vlog.panX * 1.35 : 0;
    const targetY = 1.6 + (vlog ? vlog.panY * 0.65 : 0);
    const targetZ = -13;
    const orbitDist = 14.5 * pose.zoom;

    const camX = targetX + Math.sin(yawRad) * Math.cos(pitchRad) * orbitDist;
    const camY = clampNumber(targetY + Math.sin(pitchRad) * orbitDist * 0.55, 0.35, 16);
    const camZ = targetZ + Math.cos(yawRad) * Math.cos(pitchRad) * orbitDist;

    this.camera.position.set(camX, camY, camZ);
    this.camera.lookAt(targetX, targetY, targetZ - 3);
    if (vlog && Math.abs(vlog.rollDeg) > 0.05) {
      this.camera.rotateZ(THREE.MathUtils.degToRad(vlog.rollDeg));
    }
  }

  /**
   * Renders one live 3D frame and returns the WebGL canvas if ready,
   * or null if still warming up or auto-fallen back to Phase 1.
   */
  renderFrame(params: {
    worldId: string;
    quality: ResolvedQualityTier;
    width: number;
    height: number;
    timeSec: number;
    cameraPose: World3dCameraPose;
    brightnessPct: number;
    vlogOffset?: VlogTrackingOffset;
    arSettings?: ArSettings;
    thermalThrottled?: boolean;
    arLayerFilter?: ArPlacementLayer | 'all';
  }): HTMLCanvasElement | null {
    if (!this.ensureRenderer(params.width, params.height, params.quality)) {
      return null;
    }

    this.ensureSceneLoaded(params.worldId, params.quality);
    if (!this.builtScene || !this.renderer || !this.camera || !this.canvas) {
      return null;
    }

    const start = performance.now();
    this.renderer.toneMappingExposure = 0.55 + (clampNumber(params.brightnessPct, 50, 150) / 100) * 0.52;
    this.applyCameraPose(params.cameraPose, params.vlogOffset);
    this.builtScene.update(params.timeSec);
    if (params.arSettings) {
      this.arController.attachToScene(this.builtScene.scene);
      this.arController.update({
        elapsedSec: params.timeSec,
        arSettings: params.arSettings,
        quality: params.quality,
        thermalThrottled: Boolean(params.thermalThrottled),
        isWorld3d: true,
      });
      this.arController.setVisibleLayerFilter(params.arLayerFilter ?? 'all');
    } else {
      this.arController.setVisibleLayerFilter('behind');
    }
    this.renderer.render(this.builtScene.scene, this.camera);

    const elapsed = performance.now() - start;
    this.avgRenderMs = this.avgRenderMs === 0 ? elapsed : this.avgRenderMs * 0.85 + elapsed * 0.15;

    // Protect Android / weak GPUs: if even Low Quality sustains >45ms draw cost, seamlessly fall back to Phase 1
    if (params.quality === 'low' && this.avgRenderMs > 45) {
      this.slowFrameStreak += 1;
      if (this.slowFrameStreak >= 24) {
        this.fallbackTriggered = true;
        this.fallbackReason = 'Auto-switched to Phase 1 2D mode for smooth call performance';
        return null;
      }
    } else {
      this.slowFrameStreak = 0;
    }

    return this.canvas;
  }

  dispose(): void {
    this.arController.dispose();
    this.builtScene?.dispose();
    this.builtScene = null;
    this.activeWorldId = null;
    this.activeQuality = null;
    this.pendingBuildKey = null;

    if (this.roomEnvTexture) {
      this.roomEnvTexture.dispose();
      this.roomEnvTexture = null;
    }
    if (this.pmremGenerator) {
      this.pmremGenerator.dispose();
      this.pmremGenerator = null;
    }
    if (this.canvas && this.contextLostHandler) {
      this.canvas.removeEventListener('webglcontextlost', this.contextLostHandler);
      this.contextLostHandler = null;
    }
    if (this.renderer) {
      this.renderer.dispose();
      this.renderer = null;
    }
    this.camera = null;
    this.canvas = null;
  }
}
