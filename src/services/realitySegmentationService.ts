import { FilesetResolver, ImageSegmenter, ImageSegmenterResult } from '@mediapipe/tasks-vision';
import { getPresetById, renderRealityBackground } from '../features/reality/backgroundLibrary';
import { getWorld3dById } from '../features/reality/worlds3dMeta';
import {
  clampRealitySettings,
  clampVlogOffset,
  evaluateAdaptiveQuality,
  QUALITY_PROFILES,
  RealityBackgroundPreset,
  RealityEngineStatus,
  RealitySettings,
  ResolvedQualityTier,
  SceneLightingProfile,
  VlogTrackingOffset,
} from '../features/reality/realityTypes';

const MEDIAPIPE_WASM_ROOT = './mediapipe/wasm';
// Official Google MediaPipe public float16 selfie segmenter model (on-device inference, $0 API cost)
export const SELFIE_SEGMENTER_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite';

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * On-device AI person segmentation + edge smoothing + natural lighting compositor
 * powered by @mediapipe/tasks-vision ImageSegmenter.
 */
export class RealitySegmentationEngine {
  private segmenter: ImageSegmenter | null = null;
  private initPromise: Promise<boolean> | null = null;
  private status: RealityEngineStatus = 'idle';
  private statusMessage = '';
  private personMaskIndex: number | null = null;
  private invertSingleMask = false;

  // Temporal & spatial mask buffers
  private prevMask: Float32Array | null = null;
  private prevMaskW = 0;
  private prevMaskH = 0;
  private maskImageData: ImageData | null = null;
  private maskRawCanvas: HTMLCanvasElement | null = null;
  private maskRawCtx: CanvasRenderingContext2D | null = null;
  private maskFeatherCanvas: HTMLCanvasElement | null = null;
  private maskFeatherCtx: CanvasRenderingContext2D | null = null;
  private fgCanvas: HTMLCanvasElement | null = null;
  private fgCtx: CanvasRenderingContext2D | null = null;
  private blurScratchCanvas: HTMLCanvasElement | null = null;
  private blurScratchCtx: CanvasRenderingContext2D | null = null;
  private bgOverscanCanvas: HTMLCanvasElement | null = null;
  private bgOverscanCtx: CanvasRenderingContext2D | null = null;

  // Custom uploaded background image cache
  private loadedCustomUrl: string | null = null;
  private loadedCustomImg: HTMLImageElement | null = null;

  // Adaptive performance telemetry
  private avgProcessMs = 0;
  private resolvedQuality: ResolvedQualityTier = evaluateAdaptiveQuality({
    configured: 'auto',
    currentResolved: 'high',
    avgProcessMs: 0,
    hardwareConcurrency: typeof navigator !== 'undefined' ? navigator.hardwareConcurrency : 4,
  });
  private frameCounter = 0;
  private lastVideoTimestamp = -1;

  getLatestPersonMask(): { data: Float32Array | null; width: number; height: number } {
    return { data: this.prevMask, width: this.prevMaskW, height: this.prevMaskH };
  }

  getStatus(): { status: RealityEngineStatus; message: string; resolvedQuality: ResolvedQualityTier; avgProcessMs: number } {
    return {
      status: this.status,
      message: this.statusMessage,
      resolvedQuality: this.resolvedQuality,
      avgProcessMs: Math.round(this.avgProcessMs),
    };
  }

  async ensureInitialized(): Promise<boolean> {
    if (this.segmenter) {
      this.status = 'ready';
      return true;
    }
    if (this.initPromise) {
      return this.initPromise;
    }

    this.status = 'loading';
    this.statusMessage = 'Starting on-device background engine...';

    this.initPromise = (async () => {
      try {
        if (typeof WebAssembly === 'undefined') {
          this.status = 'unsupported';
          this.statusMessage = 'This browser does not support WebAssembly background AI.';
          return false;
        }

        const vision = await FilesetResolver.forVisionTasks(MEDIAPIPE_WASM_ROOT);
        let seg: ImageSegmenter | null = null;

        try {
          seg = await ImageSegmenter.createFromOptions(vision, {
            baseOptions: {
              modelAssetPath: SELFIE_SEGMENTER_MODEL_URL,
              delegate: 'GPU',
            },
            runningMode: 'VIDEO',
            outputCategoryMask: false,
            outputConfidenceMasks: true,
          });
        } catch {
          // Graceful fallback to CPU WASM delegate on devices with restricted WebGL2
          seg = await ImageSegmenter.createFromOptions(vision, {
            baseOptions: {
              modelAssetPath: SELFIE_SEGMENTER_MODEL_URL,
              delegate: 'CPU',
            },
            runningMode: 'VIDEO',
            outputCategoryMask: false,
            outputConfidenceMasks: true,
          });
        }

        const labels = seg.getLabels().map((l) => l.toLowerCase());
        const explicitPersonIdx = labels.findIndex(
          (l) => l.includes('person') || l.includes('selfie') || l.includes('foreground'),
        );
        if (explicitPersonIdx >= 0) {
          this.personMaskIndex = explicitPersonIdx;
          this.invertSingleMask = false;
        } else if (labels.length === 1 && labels[0].includes('background')) {
          this.personMaskIndex = 0;
          this.invertSingleMask = true;
        } else {
          // Default MediaPipe selfie_segmenter mapping: index 0 = background, index 1 = person
          this.personMaskIndex = null;
          this.invertSingleMask = false;
        }

        this.segmenter = seg;
        this.status = 'ready';
        this.statusMessage = '';
        return true;
      } catch {
        this.status = 'fallback';
        this.statusMessage =
          'Background AI model unavailable offline or blocked on this device — showing standard camera.';
        return false;
      } finally {
        this.initPromise = null;
      }
    })();

    return this.initPromise;
  }

  private ensureCanvases(w: number, h: number): void {
    if (!this.maskRawCanvas) {
      this.maskRawCanvas = document.createElement('canvas');
      this.maskRawCtx = this.maskRawCanvas.getContext('2d');
    }
    if (!this.maskFeatherCanvas) {
      this.maskFeatherCanvas = document.createElement('canvas');
      this.maskFeatherCtx = this.maskFeatherCanvas.getContext('2d');
    }
    if (!this.fgCanvas) {
      this.fgCanvas = document.createElement('canvas');
      this.fgCtx = this.fgCanvas.getContext('2d');
    }
    if (!this.blurScratchCanvas) {
      this.blurScratchCanvas = document.createElement('canvas');
      this.blurScratchCtx = this.blurScratchCanvas.getContext('2d');
    }

    if (this.maskFeatherCanvas.width !== w || this.maskFeatherCanvas.height !== h) {
      this.maskFeatherCanvas.width = w;
      this.maskFeatherCanvas.height = h;
    }
    if (this.fgCanvas.width !== w || this.fgCanvas.height !== h) {
      this.fgCanvas.width = w;
      this.fgCanvas.height = h;
    }
  }

  private syncCustomImage(dataUrl: string | null): HTMLImageElement | null {
    if (!dataUrl) {
      this.loadedCustomUrl = null;
      this.loadedCustomImg = null;
      return null;
    }
    if (this.loadedCustomUrl === dataUrl) {
      return this.loadedCustomImg && this.loadedCustomImg.complete ? this.loadedCustomImg : null;
    }
    this.loadedCustomUrl = dataUrl;
    const img = new Image();
    img.src = dataUrl;
    this.loadedCustomImg = img;
    return img.complete ? img : null;
  }

  private updateMaskFromResult(result: ImageSegmenterResult, featherPx: number, outW: number, outH: number): void {
    const masks = result.confidenceMasks;
    if (!masks || masks.length === 0) return;

    let maskIdx = 0;
    let invert = false;
    if (this.personMaskIndex !== null && this.personMaskIndex < masks.length) {
      maskIdx = this.personMaskIndex;
      invert = this.invertSingleMask;
    } else if (masks.length >= 2) {
      maskIdx = 1; // person channel
      invert = false;
    } else {
      maskIdx = 0;
      invert = true; // single background channel
    }

    const mpMask = masks[maskIdx];
    const mw = mpMask.width;
    const mh = mpMask.height;
    if (mw <= 0 || mh <= 0) return;

    const floatData = mpMask.getAsFloat32Array();
    const total = mw * mh;

    if (!this.prevMask || this.prevMask.length !== total) {
      this.prevMask = new Float32Array(total);
      this.prevMask.fill(0);
    }
    this.prevMaskW = mw;
    this.prevMaskH = mh;

    if (
      !this.maskRawCanvas ||
      !this.maskRawCtx ||
      this.maskRawCanvas.width !== mw ||
      this.maskRawCanvas.height !== mh ||
      !this.maskImageData
    ) {
      if (!this.maskRawCanvas) {
        this.maskRawCanvas = document.createElement('canvas');
        this.maskRawCtx = this.maskRawCanvas.getContext('2d');
      }
      this.maskRawCanvas.width = mw;
      this.maskRawCanvas.height = mh;
      this.maskImageData = this.maskRawCtx ? this.maskRawCtx.createImageData(mw, mh) : null;
    }

    if (!this.maskRawCtx || !this.maskImageData || !this.maskFeatherCtx) return;

    const pixels = this.maskImageData.data;
    const prev = this.prevMask;

    for (let i = 0; i < total; i += 1) {
      const rawProb = invert ? 1 - floatData[i] : floatData[i];
      // Edge-preserving confidence curve: keeps hair strands & moving hands intact while clearing noise
      const curved = smoothstep(0.24, 0.74, rawProb);
      const oldVal = prev[i];
      const delta = Math.abs(curved - oldVal);
      // Motion-adaptive temporal smoothing eliminates edge shimmer without hand lag
      const alpha = delta > 0.28 ? 0.74 : delta > 0.12 ? 0.54 : 0.36;
      const nextVal = oldVal + alpha * (curved - oldVal);
      prev[i] = nextVal;

      const pIdx = i * 4;
      pixels[pIdx] = 255;
      pixels[pIdx + 1] = 255;
      pixels[pIdx + 2] = 255;
      pixels[pIdx + 3] = Math.round(nextVal * 255);
    }

    this.maskRawCtx.putImageData(this.maskImageData, 0, 0);

    // Upscale and softly feather mask edges onto output resolution canvas
    const fCtx = this.maskFeatherCtx;
    fCtx.save();
    fCtx.clearRect(0, 0, outW, outH);
    fCtx.imageSmoothingEnabled = true;
    fCtx.imageSmoothingQuality = 'high';
    if ('filter' in fCtx) {
      fCtx.filter = `blur(${featherPx}px)`;
    }
    fCtx.drawImage(this.maskRawCanvas, 0, 0, outW, outH);
    fCtx.filter = 'none';
    fCtx.restore();
  }

  private drawBlurredCameraBackground(
    outCtx: CanvasRenderingContext2D,
    videoEl: HTMLVideoElement,
    w: number,
    h: number,
    blurPx: number,
    brightnessPct: number,
  ): void {
    // Expand draw rect slightly so blur doesn't create dark vignettes along frame borders
    const margin = Math.max(8, blurPx * 1.4);
    const supportsFilter = typeof outCtx.filter === 'string';
    outCtx.save();
    if (supportsFilter) {
      outCtx.filter = `blur(${blurPx}px) brightness(${brightnessPct}%)`;
      outCtx.drawImage(videoEl, -margin, -margin, w + margin * 2, h + margin * 2);
      outCtx.filter = 'none';
    } else if (this.blurScratchCanvas && this.blurScratchCtx) {
      // Multi-pass downscale box-blur fallback when CanvasRenderingContext2D.filter is unavailable
      const scale = Math.max(0.06, 0.24 - blurPx * 0.006);
      const sw = Math.max(24, Math.round(w * scale));
      const sh = Math.max(16, Math.round(h * scale));
      this.blurScratchCanvas.width = sw;
      this.blurScratchCanvas.height = sh;
      this.blurScratchCtx.imageSmoothingEnabled = true;
      this.blurScratchCtx.drawImage(videoEl, 0, 0, sw, sh);
      outCtx.imageSmoothingEnabled = true;
      outCtx.drawImage(this.blurScratchCanvas, 0, 0, w, h);
    } else {
      outCtx.drawImage(videoEl, 0, 0, w, h);
    }
    outCtx.restore();
  }

  private drawCoverImage(
    ctx: CanvasRenderingContext2D,
    img: HTMLImageElement,
    w: number,
    h: number,
    brightnessPct: number,
  ): void {
    const iw = img.naturalWidth || w;
    const ih = img.naturalHeight || h;
    const scale = Math.max(w / iw, h / ih);
    const dw = iw * scale;
    const dh = ih * scale;
    const dx = (w - dw) / 2;
    const dy = (h - dh) / 2;
    ctx.save();
    if ('filter' in ctx) {
      ctx.filter = `brightness(${brightnessPct}%)`;
    }
    ctx.drawImage(img, dx, dy, dw, dh);
    ctx.filter = 'none';
    ctx.restore();
  }

  private resolveSceneContext(settings: RealitySettings): {
    preset: RealityBackgroundPreset;
    lighting: SceneLightingProfile;
  } {
    if (settings.mode === 'world3d') {
      const world3d = getWorld3dById(settings.world3dId);
      return {
        preset: getPresetById(world3d.fallbackPresetId),
        lighting: world3d.lighting,
      };
    }
    const preset = getPresetById(settings.presetId);
    return {
      preset,
      lighting: preset.lighting,
    };
  }

  /**
   * Renders 2D/Animated/Custom virtual background with aspect-safe overscan parallax
   * when Vlog Mode tracking is active — preventing stretching or black edges.
   */
  private drawVirtualBackground2d(
    outCtx: CanvasRenderingContext2D,
    w: number,
    h: number,
    settings: RealitySettings,
    preset: RealityBackgroundPreset,
    timeSec: number,
    vlogOffset?: VlogTrackingOffset,
  ): void {
    const vlog =
      settings.vlog.enabled && vlogOffset ? clampVlogOffset(vlogOffset) : null;
    const needsParallax =
      Boolean(vlog) &&
      (Math.abs(vlog!.panX) > 0.002 ||
        Math.abs(vlog!.panY) > 0.002 ||
        Math.abs(vlog!.rollDeg) > 0.04);

    if (!needsParallax || !vlog) {
      if (settings.mode === 'custom') {
        const customImg = this.syncCustomImage(settings.customImageDataUrl);
        if (customImg) {
          this.drawCoverImage(outCtx, customImg, w, h, settings.bgBrightness);
          return;
        }
      }
      renderRealityBackground(
        outCtx,
        w,
        h,
        preset,
        timeSec,
        settings.mode === 'animated',
        settings.bgBrightness,
      );
      return;
    }

    // Proportional 18% overscan canvas preserves exact aspect ratio (no stretching)
    const ow = Math.round(w * 1.18);
    const oh = Math.round(h * 1.18);
    if (!this.bgOverscanCanvas) {
      this.bgOverscanCanvas = document.createElement('canvas');
      this.bgOverscanCtx = this.bgOverscanCanvas.getContext('2d', { alpha: false });
    }
    if (!this.bgOverscanCanvas || !this.bgOverscanCtx) {
      renderRealityBackground(
        outCtx,
        w,
        h,
        preset,
        timeSec,
        settings.mode === 'animated',
        settings.bgBrightness,
      );
      return;
    }
    if (this.bgOverscanCanvas.width !== ow || this.bgOverscanCanvas.height !== oh) {
      this.bgOverscanCanvas.width = ow;
      this.bgOverscanCanvas.height = oh;
    }

    if (settings.mode === 'custom') {
      const customImg = this.syncCustomImage(settings.customImageDataUrl);
      if (customImg) {
        this.drawCoverImage(this.bgOverscanCtx, customImg, ow, oh, settings.bgBrightness);
      } else {
        renderRealityBackground(this.bgOverscanCtx, ow, oh, preset, timeSec, false, settings.bgBrightness);
      }
    } else {
      renderRealityBackground(
        this.bgOverscanCtx,
        ow,
        oh,
        preset,
        timeSec,
        settings.mode === 'animated',
        settings.bgBrightness,
      );
    }

    const maxShiftX = (ow - w) * 0.44;
    const maxShiftY = (oh - h) * 0.44;
    const shiftX = -vlog.panX * maxShiftX;
    const shiftY = -vlog.panY * maxShiftY;

    outCtx.save();
    outCtx.translate(w / 2 + shiftX, h / 2 + shiftY);
    if (Math.abs(vlog.rollDeg) > 0.04) {
      outCtx.rotate((vlog.rollDeg * Math.PI) / 180);
    }
    outCtx.drawImage(this.bgOverscanCanvas, -ow / 2, -oh / 2, ow, oh);
    outCtx.restore();
  }

  /**
   * Processes one camera video frame according to settings and draws the composited
   * result onto `outCanvas`. Returns resolved quality tier used for this frame.
   */
  processFrame(
    videoEl: HTMLVideoElement,
    outCanvas: HTMLCanvasElement,
    rawSettings: RealitySettings,
    nowMs: number,
    externalWorld3dCanvas?: HTMLCanvasElement | null,
    vlogOffset?: VlogTrackingOffset,
    arLayers?: { behindCanvas?: HTMLCanvasElement | null; frontCanvas?: HTMLCanvasElement | null },
  ): ResolvedQualityTier {
    const settings = clampRealitySettings(rawSettings);
    this.resolvedQuality = evaluateAdaptiveQuality({
      configured: settings.quality,
      currentResolved: this.resolvedQuality,
      avgProcessMs: this.avgProcessMs,
      hardwareConcurrency: typeof navigator !== 'undefined' ? navigator.hardwareConcurrency : 4,
      is3dActive: settings.mode === 'world3d',
    });
    const profile = QUALITY_PROFILES[this.resolvedQuality];

    const srcW = videoEl.videoWidth || 640;
    const srcH = videoEl.videoHeight || 360;
    const scale = Math.min(1, profile.maxWidth / srcW, profile.maxHeight / srcH);
    const w = Math.max(160, Math.round((srcW * scale) / 2) * 2);
    const h = Math.max(120, Math.round((srcH * scale) / 2) * 2);

    if (outCanvas.width !== w || outCanvas.height !== h) {
      outCanvas.width = w;
      outCanvas.height = h;
    }

    const outCtx = outCanvas.getContext('2d', { alpha: false });
    if (!outCtx) return this.resolvedQuality;

    // Normal mode or unsupported/unready fallback -> pass raw camera directly + optional screen-space AR
    if (settings.mode === 'normal' || !this.segmenter) {
      outCtx.drawImage(videoEl, 0, 0, w, h);
      if (arLayers?.behindCanvas) {
        outCtx.drawImage(arLayers.behindCanvas, 0, 0, w, h);
      }
      if (arLayers?.frontCanvas) {
        outCtx.drawImage(arLayers.frontCanvas, 0, 0, w, h);
      }
      return this.resolvedQuality;
    }

    const startMs = performance.now();
    this.ensureCanvases(w, h);
    this.frameCounter += 1;

    // 1. Run AI segmentation on configured frame cadence (timestamps must monotonically increase)
    const shouldSegment =
      this.frameCounter % profile.segmentInterval === 1 || !this.prevMask || profile.segmentInterval === 1;

    if (shouldSegment) {
      const ts = Math.max(this.lastVideoTimestamp + 1, Math.floor(nowMs));
      this.lastVideoTimestamp = ts;
      try {
        this.segmenter.segmentForVideo(videoEl, ts, (result) => {
          this.updateMaskFromResult(result, profile.featherPx, w, h);
        });
      } catch {
        // Fallback smoothly on transient frame error
        outCtx.drawImage(videoEl, 0, 0, w, h);
        return this.resolvedQuality;
      }
    }

    const { preset, lighting } = this.resolveSceneContext(settings);
    const timeSec = nowMs / 1000;

    // 2. Render background layer
    if (settings.mode === 'world3d') {
      if (externalWorld3dCanvas && externalWorld3dCanvas.width > 0 && externalWorld3dCanvas.height > 0) {
        outCtx.drawImage(externalWorld3dCanvas, 0, 0, w, h);
      } else {
        // Phase 1 animated fallback while 3D scene warms up or when GPU falls back
        this.drawVirtualBackground2d(
          outCtx,
          w,
          h,
          { ...settings, mode: 'animated' },
          preset,
          timeSec,
          vlogOffset,
        );
      }
    } else if (settings.mode === 'blur') {
      this.drawBlurredCameraBackground(outCtx, videoEl, w, h, settings.blurAmount, settings.bgBrightness);
    } else {
      this.drawVirtualBackground2d(outCtx, w, h, settings, preset, timeSec, vlogOffset);
    }

    // 2.5 Composite behind-person AR layer before drawing the foreground subject
    if (arLayers?.behindCanvas) {
      outCtx.drawImage(arLayers.behindCanvas, 0, 0, w, h);
    }

    // 3. Build foreground person cutout + natural lighting match
    if (this.fgCtx && this.fgCanvas && this.maskFeatherCanvas) {
      const fCtx = this.fgCtx;
      fCtx.save();
      fCtx.globalCompositeOperation = 'source-over';
      fCtx.clearRect(0, 0, w, h);

      // Natural lighting contrast subtly matches environmental exposure
      const lightingFactor = settings.naturalLighting / 100;
      const contrastBoost =
        settings.mode === 'blur' ? 1 : 1 + (lighting.contrast - 1) * lightingFactor;
      if ('filter' in fCtx && contrastBoost > 1.005) {
        fCtx.filter = `contrast(${contrastBoost.toFixed(3)})`;
      }
      fCtx.drawImage(videoEl, 0, 0, w, h);
      fCtx.filter = 'none';

      // Subtle directional ambient light spill onto person (shifts subtly with Vlog head/phone pan)
      if (settings.mode !== 'blur' && lightingFactor > 0.02) {
        const tintAlpha = lighting.strength * lightingFactor;
        fCtx.globalCompositeOperation = 'soft-light';
        const shiftX = vlogOffset ? vlogOffset.panX * w * 0.25 : 0;
        const grad = fCtx.createLinearGradient(shiftX, 0, w + shiftX, h);
        grad.addColorStop(0, `rgba(${lighting.r}, ${lighting.g}, ${lighting.b}, ${(tintAlpha * 1.18).toFixed(3)})`);
        grad.addColorStop(1, `rgba(${lighting.r}, ${lighting.g}, ${lighting.b}, ${(tintAlpha * 0.72).toFixed(3)})`);
        fCtx.fillStyle = grad;
        fCtx.fillRect(0, 0, w, h);
      }

      // Cut out person using feathered temporal alpha mask
      fCtx.globalCompositeOperation = 'destination-in';
      fCtx.drawImage(this.maskFeatherCanvas, 0, 0, w, h);
      fCtx.restore();

      // Composite person onto rendered background
      outCtx.drawImage(this.fgCanvas, 0, 0, w, h);
    } else {
      outCtx.drawImage(videoEl, 0, 0, w, h);
    }

    // 4. Composite front-of-person AR layer
    if (arLayers?.frontCanvas) {
      outCtx.drawImage(arLayers.frontCanvas, 0, 0, w, h);
    }

    const elapsed = performance.now() - startMs;
    this.avgProcessMs = this.avgProcessMs === 0 ? elapsed : this.avgProcessMs * 0.85 + elapsed * 0.15;
    return this.resolvedQuality;
  }

  /**
   * Renders another preview canvas reusing the freshly computed segmentation mask
   * from the same frame so "Preview Before Applying" adds near-zero AI overhead.
   */
  renderFrameWithCachedMask(
    videoEl: HTMLVideoElement,
    previewCanvas: HTMLCanvasElement,
    rawSettings: RealitySettings,
    nowMs: number,
    externalWorld3dCanvas?: HTMLCanvasElement | null,
    vlogOffset?: VlogTrackingOffset,
    arLayers?: { behindCanvas?: HTMLCanvasElement | null; frontCanvas?: HTMLCanvasElement | null },
  ): void {
    const settings = clampRealitySettings(rawSettings);
    const w = previewCanvas.width || 480;
    const h = previewCanvas.height || 270;
    const ctx = previewCanvas.getContext('2d', { alpha: false });
    if (!ctx) return;

    if (settings.mode === 'normal' || !this.segmenter || !this.maskFeatherCanvas) {
      ctx.drawImage(videoEl, 0, 0, w, h);
      if (arLayers?.behindCanvas) {
        ctx.drawImage(arLayers.behindCanvas, 0, 0, w, h);
      }
      if (arLayers?.frontCanvas) {
        ctx.drawImage(arLayers.frontCanvas, 0, 0, w, h);
      }
      return;
    }

    const { preset, lighting } = this.resolveSceneContext(settings);
    const timeSec = nowMs / 1000;

    if (settings.mode === 'world3d') {
      if (externalWorld3dCanvas && externalWorld3dCanvas.width > 0 && externalWorld3dCanvas.height > 0) {
        ctx.drawImage(externalWorld3dCanvas, 0, 0, w, h);
      } else {
        this.drawVirtualBackground2d(
          ctx,
          w,
          h,
          { ...settings, mode: 'animated' },
          preset,
          timeSec,
          vlogOffset,
        );
      }
    } else if (settings.mode === 'blur') {
      this.drawBlurredCameraBackground(ctx, videoEl, w, h, settings.blurAmount, settings.bgBrightness);
    } else {
      this.drawVirtualBackground2d(ctx, w, h, settings, preset, timeSec, vlogOffset);
    }

    if (arLayers?.behindCanvas) {
      ctx.drawImage(arLayers.behindCanvas, 0, 0, w, h);
    }

    this.ensureCanvases(w, h);
    if (this.fgCtx && this.fgCanvas && this.maskFeatherCanvas) {
      const fCtx = this.fgCtx;
      fCtx.save();
      fCtx.globalCompositeOperation = 'source-over';
      fCtx.clearRect(0, 0, w, h);
      const lightingFactor = settings.naturalLighting / 100;
      const contrastBoost =
        settings.mode === 'blur' ? 1 : 1 + (lighting.contrast - 1) * lightingFactor;
      if ('filter' in fCtx && contrastBoost > 1.005) {
        fCtx.filter = `contrast(${contrastBoost.toFixed(3)})`;
      }
      fCtx.drawImage(videoEl, 0, 0, w, h);
      fCtx.filter = 'none';

      if (settings.mode !== 'blur' && lightingFactor > 0.02) {
        const tintAlpha = lighting.strength * lightingFactor;
        fCtx.globalCompositeOperation = 'soft-light';
        const shiftX = vlogOffset ? vlogOffset.panX * w * 0.25 : 0;
        const grad = fCtx.createLinearGradient(shiftX, 0, w + shiftX, h);
        grad.addColorStop(0, `rgba(${lighting.r}, ${lighting.g}, ${lighting.b}, ${(tintAlpha * 1.18).toFixed(3)})`);
        grad.addColorStop(1, `rgba(${lighting.r}, ${lighting.g}, ${lighting.b}, ${(tintAlpha * 0.72).toFixed(3)})`);
        fCtx.fillStyle = grad;
        fCtx.fillRect(0, 0, w, h);
      }

      fCtx.globalCompositeOperation = 'destination-in';
      fCtx.drawImage(this.maskFeatherCanvas, 0, 0, w, h);
      fCtx.restore();

      ctx.drawImage(this.fgCanvas, 0, 0, w, h);
    } else {
      ctx.drawImage(videoEl, 0, 0, w, h);
    }

    if (arLayers?.frontCanvas) {
      ctx.drawImage(arLayers.frontCanvas, 0, 0, w, h);
    }
  }

  resetMaskHistory(): void {
    this.prevMask = null;
    this.prevMaskW = 0;
    this.prevMaskH = 0;
    this.frameCounter = 0;
  }

  dispose(): void {
    try {
      this.segmenter?.close();
    } catch {
      // Ignore close race
    }
    this.segmenter = null;
    this.prevMask = null;
    this.prevMaskW = 0;
    this.prevMaskH = 0;
    this.maskImageData = null;
    this.maskRawCanvas = null;
    this.maskRawCtx = null;
    this.maskFeatherCanvas = null;
    this.maskFeatherCtx = null;
    this.fgCanvas = null;
    this.fgCtx = null;
    this.blurScratchCanvas = null;
    this.blurScratchCtx = null;
    this.bgOverscanCanvas = null;
    this.bgOverscanCtx = null;
    this.loadedCustomImg = null;
    this.loadedCustomUrl = null;
    this.status = 'idle';
  }
}
