import {
  AR_OBJECTS_META,
  areRealitySettingsEqual,
  ArObjectId,
  ArSettings,
  DEFAULT_REALITY_SETTINGS,
  evaluateAdaptiveQuality,
  hasActiveArEffects,
  QUALITY_PROFILES,
  RealityRendererBackend,
  RealityRuntimeStats,
  RealitySettings,
  ResolvedQualityTier,
  VlogTrackingOffset,
  ZERO_VLOG_OFFSET,
} from '../features/reality/realityTypes';
import {
  buildArRuntimeStatus,
  getCachedWebXrArSupport,
  probeWebXrArSupport,
  RealityArOverlayEngine,
} from './arEffectsService';
import { detectReality3dCapability, Reality3dEngine } from './reality3dEngine';
import { RealitySegmentationEngine } from './realitySegmentationService';
import { VlogTracker } from './vlogTrackingService';

export interface RealityProcessorCallbacks {
  onOutgoingTrack?: (track: MediaStreamTrack | null) => void;
  onStats?: (stats: RealityRuntimeStats) => void;
}

/**
 * Coordinates raw camera input -> optional on-device AI segmentation ->
 * live WebRTC outgoing track AND optional private "Preview Before Applying" canvas.
 * Integrates both Phase 1 2D/blur scenes and Phase 2 Three.js 3D virtual worlds.
 * Never activates the camera on its own; strictly consumes the active call's raw track.
 */
export class RealityStreamProcessor {
  private engine = new RealitySegmentationEngine();
  private vlogTracker = new VlogTracker();
  private live3dEngine: Reality3dEngine | null = null;
  private preview3dEngine: Reality3dEngine | null = null;
  private liveArEngine: RealityArOverlayEngine | null = null;
  private previewArEngine: RealityArOverlayEngine | null = null;
  private thermalThrottled = false;

  private rawTrack: MediaStreamTrack | null = null;
  private videoEl: HTMLVideoElement | null = null;
  private liveCanvas: HTMLCanvasElement | null = null;
  private capturedStream: MediaStream | null = null;
  private capturedTrack: MediaStreamTrack | null = null;

  private appliedSettings: RealitySettings = { ...DEFAULT_REALITY_SETTINGS };
  private previewSettings: RealitySettings | null = null;
  private previewCanvas: HTMLCanvasElement | null = null;

  private rafId: number | null = null;
  private lastRenderMs = 0;
  private lastStatsEmitMs = 0;
  private fpsCounter = 0;
  private fpsWindowStartMs = 0;
  private measuredFps = 0;
  private callbacks: RealityProcessorCallbacks;

  constructor(callbacks?: RealityProcessorCallbacks) {
    this.callbacks = callbacks || {};
    void probeWebXrArSupport();
  }

  getAppliedSettings(): RealitySettings {
    return this.appliedSettings;
  }

  async requestVlogSensorPermission(): Promise<'granted' | 'denied'> {
    const res = await this.vlogTracker.requestSensorPermission();
    this.emitStats(true);
    return res;
  }

  resetVlogView(): void {
    this.vlogTracker.resetCenter();
    this.emitStats(true);
  }

  setRawTrack(track: MediaStreamTrack | null): void {
    if (this.rawTrack === track && track?.readyState === 'live') {
      return;
    }
    this.rawTrack = track && track.readyState === 'live' ? track : null;
    this.engine.resetMaskHistory();
    this.vlogTracker.setHasCameraFeed(Boolean(this.rawTrack));

    if (!this.rawTrack) {
      this.stopLoop();
      this.releaseCaptureStream();
      this.releaseVideoElement();
      this.dispose3dEngines();
      this.callbacks.onOutgoingTrack?.(null);
      this.emitStats(true);
      return;
    }

    this.attachRawTrackToVideo(this.rawTrack);
    void this.syncPipeline();
  }

  async setAppliedSettings(next: RealitySettings): Promise<void> {
    const changedWorldOrQuality =
      next.world3dId !== this.appliedSettings.world3dId ||
      next.quality !== this.appliedSettings.quality ||
      next.mode !== this.appliedSettings.mode;
    this.appliedSettings = { ...next };

    if (next.mode !== 'world3d' && this.live3dEngine) {
      this.live3dEngine.dispose();
      this.live3dEngine = null;
    } else if (changedWorldOrQuality && this.live3dEngine) {
      this.live3dEngine.clearFallbackIfSupported();
    }

    await this.syncPipeline();
  }

  setPreviewTarget(canvas: HTMLCanvasElement | null, settings: RealitySettings | null): void {
    this.previewCanvas = canvas;
    this.previewSettings = settings ? { ...settings } : null;

    if ((!canvas || !settings || settings.mode !== 'world3d') && this.preview3dEngine) {
      this.preview3dEngine.dispose();
      this.preview3dEngine = null;
    } else if (settings?.mode === 'world3d' && this.preview3dEngine) {
      this.preview3dEngine.clearFallbackIfSupported();
    }

    void this.syncPipeline();
  }

  private dispose3dEngines(): void {
    if (this.live3dEngine) {
      this.live3dEngine.dispose();
      this.live3dEngine = null;
    }
    if (this.preview3dEngine) {
      this.preview3dEngine.dispose();
      this.preview3dEngine = null;
    }
    if (this.liveArEngine) {
      this.liveArEngine.dispose();
      this.liveArEngine = null;
    }
    if (this.previewArEngine) {
      this.previewArEngine.dispose();
      this.previewArEngine = null;
    }
  }

  private attachRawTrackToVideo(track: MediaStreamTrack): void {
    if (typeof document === 'undefined') return;
    if (!this.videoEl) {
      this.videoEl = document.createElement('video');
      this.videoEl.playsInline = true;
      this.videoEl.muted = true;
      this.videoEl.autoplay = true;
    }
    this.videoEl.srcObject = new MediaStream([track]);
    void this.videoEl.play().catch(() => {});
  }

  private releaseVideoElement(): void {
    if (this.videoEl) {
      this.videoEl.pause();
      this.videoEl.srcObject = null;
      this.videoEl = null;
    }
  }

  private releaseCaptureStream(): void {
    if (this.capturedTrack) {
      this.capturedTrack.stop();
      this.capturedTrack = null;
    }
    if (this.capturedStream) {
      this.capturedStream.getTracks().forEach((t) => t.stop());
      this.capturedStream = null;
    }
  }

  private stopLoop(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  private emitStats(force = false): void {
    const now = performance.now();
    if (!force && now - this.lastStatsEmitMs < 650) return;
    this.lastStatsEmitMs = now;
    const st = this.engine.getStatus();

    const activeSettings = this.previewSettings || this.appliedSettings;
    const active3d = this.live3dEngine || this.preview3dEngine;
    let rendererBackend: RealityRendererBackend = '2d';
    let fallbackReason: string | undefined;

    if (activeSettings.mode === 'world3d') {
      if (active3d?.isFallbackActive()) {
        rendererBackend = 'fallback-2d';
        fallbackReason = active3d.getFallbackReason();
      } else {
        rendererBackend = 'webgl3d';
      }
    }

    const arCost =
      (this.liveArEngine?.getAvgRenderMs() || 0) || (this.previewArEngine?.getAvgRenderMs() || 0);
    const activeArEngine = this.liveArEngine || this.previewArEngine;
    const cap3d = detectReality3dCapability();
    const arStatus = buildArRuntimeStatus({
      mode: activeSettings.mode,
      arSettings: activeSettings.ar,
      quality: st.resolvedQuality,
      thermalThrottled: this.thermalThrottled,
      using2dFallback:
        activeSettings.mode === 'world3d'
          ? Boolean(active3d?.isFallbackActive())
          : Boolean(activeArEngine?.isUsing2dFallback()),
      webgl3dSupported: cap3d.webglSupported,
      webXrSupported: getCachedWebXrArSupport(),
    });

    this.callbacks.onStats?.({
      status: st.status,
      resolvedQuality: st.resolvedQuality,
      fps: this.measuredFps,
      processMs: st.avgProcessMs + (active3d ? active3d.getAvgRenderMs() : 0) + arCost,
      rendererBackend,
      fallbackReason,
      vlogStatus: this.vlogTracker.getStatus(activeSettings.vlog),
      arStatus,
      message: st.message,
    });
  }

  private async syncPipeline(): Promise<void> {
    if (!this.rawTrack || this.rawTrack.readyState !== 'live') {
      this.stopLoop();
      this.releaseCaptureStream();
      return;
    }

    const liveHasAr = hasActiveArEffects(this.appliedSettings.ar);
    const previewHasAr = hasActiveArEffects(this.previewSettings?.ar);
    const needLiveEffects = this.appliedSettings.mode !== 'normal' || liveHasAr;
    const needPreviewRender = Boolean(this.previewCanvas && this.previewSettings);

    if (!liveHasAr && this.liveArEngine) {
      this.liveArEngine.dispose();
      this.liveArEngine = null;
    }
    if (!previewHasAr && this.previewArEngine) {
      this.previewArEngine.dispose();
      this.previewArEngine = null;
    }

    if (!needLiveEffects && !needPreviewRender) {
      this.stopLoop();
      this.releaseCaptureStream();
      this.callbacks.onOutgoingTrack?.(this.rawTrack);
      this.emitStats(true);
      return;
    }

    // Check browser capability for live canvas video capture
    if (needLiveEffects && (typeof HTMLCanvasElement === 'undefined' || !HTMLCanvasElement.prototype.captureStream)) {
      this.callbacks.onOutgoingTrack?.(this.rawTrack);
      this.callbacks.onStats?.({
        status: 'unsupported',
        resolvedQuality: 'medium',
        fps: 0,
        processMs: 0,
        rendererBackend: '2d',
        message: 'Live background & AR effects are not supported in this browser.',
      });
      return;
    }

    const needsSegmentation =
      (needLiveEffects && this.appliedSettings.mode !== 'normal') ||
      Boolean(this.previewSettings && this.previewSettings.mode !== 'normal');

    if (needsSegmentation) {
      this.emitStats(true);
      const ready = await this.engine.ensureInitialized();
      this.emitStats(true);
      if (!ready && needLiveEffects && this.appliedSettings.mode !== 'normal') {
        // Unsupported or offline fallback -> keep call uninterrupted on normal camera
        this.releaseCaptureStream();
        this.callbacks.onOutgoingTrack?.(this.rawTrack);
        if (!needPreviewRender) return;
      }
    }

    const canRunLivePipeline =
      needLiveEffects &&
      (this.appliedSettings.mode === 'normal' || this.engine.getStatus().status === 'ready');

    if (canRunLivePipeline) {
      if (!this.liveCanvas) {
        this.liveCanvas = document.createElement('canvas');
        this.liveCanvas.width = 640;
        this.liveCanvas.height = 360;
      }
      if (!this.capturedTrack) {
        this.capturedStream = this.liveCanvas.captureStream(30);
        this.capturedTrack = this.capturedStream.getVideoTracks()[0] || null;
        if (this.capturedTrack) {
          this.callbacks.onOutgoingTrack?.(this.capturedTrack);
        }
      }
    } else {
      this.releaseCaptureStream();
      this.callbacks.onOutgoingTrack?.(this.rawTrack);
    }

    this.startLoop();
  }

  private renderWorldCanvasFor(
    engineSlot: 'live' | 'preview',
    settings: RealitySettings,
    width: number,
    height: number,
    nowMs: number,
    vlogOffset?: VlogTrackingOffset,
  ): HTMLCanvasElement | null {
    if (settings.mode !== 'world3d') return null;

    if (engineSlot === 'live') {
      if (!this.live3dEngine) {
        this.live3dEngine = new Reality3dEngine();
      }
      const st = this.engine.getStatus();
      const q = evaluateAdaptiveQuality({
        configured: settings.quality,
        currentResolved: st.resolvedQuality,
        avgProcessMs: st.avgProcessMs + this.live3dEngine.getAvgRenderMs(),
        hardwareConcurrency: typeof navigator !== 'undefined' ? navigator.hardwareConcurrency : 4,
        is3dActive: true,
      });
      return this.live3dEngine.renderFrame({
        worldId: settings.world3dId,
        quality: q,
        width,
        height,
        timeSec: nowMs / 1000,
        cameraPose: settings.world3dCamera,
        brightnessPct: settings.bgBrightness,
        vlogOffset,
        arSettings: settings.ar,
        thermalThrottled: this.thermalThrottled,
        arLayerFilter: 'behind',
      });
    }

    // Preview slot: share live3dEngine frame if applied & preview world/camera match
    if (
      this.live3dEngine &&
      this.appliedSettings.mode === 'world3d' &&
      areRealitySettingsEqual(this.appliedSettings, settings)
    ) {
      return this.live3dEngine.getCanvas();
    }

    if (!this.preview3dEngine) {
      this.preview3dEngine = new Reality3dEngine();
    }
    const st = this.engine.getStatus();
    const q = evaluateAdaptiveQuality({
      configured: settings.quality,
      currentResolved: st.resolvedQuality,
      avgProcessMs: st.avgProcessMs + this.preview3dEngine.getAvgRenderMs(),
      hardwareConcurrency: typeof navigator !== 'undefined' ? navigator.hardwareConcurrency : 4,
      is3dActive: true,
    });
    return this.preview3dEngine.renderFrame({
      worldId: settings.world3dId,
      quality: q,
      width,
      height,
      timeSec: nowMs / 1000,
      cameraPose: settings.world3dCamera,
      brightnessPct: settings.bgBrightness,
      vlogOffset,
      arSettings: settings.ar,
      thermalThrottled: this.thermalThrottled,
      arLayerFilter: 'behind',
    });
  }

  private renderArLayersFor(
    engineSlot: 'live' | 'preview',
    settings: RealitySettings,
    width: number,
    height: number,
    nowMs: number,
    resolved: ResolvedQualityTier,
    vlogOffset?: VlogTrackingOffset,
  ): { behindCanvas?: HTMLCanvasElement | null; frontCanvas?: HTMLCanvasElement | null } | undefined {
    if (!hasActiveArEffects(settings.ar)) return undefined;

    // In 3D World mode, 'behind' AR objects are already rendered inside the 3D scene itself;
    // only render 'front' AR objects via transparent overlay if any are enabled in front layer.
    let targetAr: ArSettings = settings.ar;
    if (settings.mode === 'world3d') {
      const hasFrontIn3d = AR_OBJECTS_META.some(
        (m) => settings.ar.objects[m.id]?.enabled && settings.ar.objects[m.id]?.layer === 'front',
      );
      if (!hasFrontIn3d) return undefined;
      const frontOnlyObjects = {} as Record<ArObjectId, ArSettings['objects'][ArObjectId]>;
      for (const m of AR_OBJECTS_META) {
        const cur = settings.ar.objects[m.id];
        frontOnlyObjects[m.id] = cur.layer === 'front' ? cur : { ...cur, enabled: false };
      }
      targetAr = { ...settings.ar, objects: frontOnlyObjects };
    }

    if (engineSlot === 'live') {
      if (!this.liveArEngine) {
        this.liveArEngine = new RealityArOverlayEngine();
      }
      return this.liveArEngine.renderLayers({
        width,
        height,
        timeSec: nowMs / 1000,
        arSettings: targetAr,
        quality: resolved,
        thermalThrottled: this.thermalThrottled,
        splitOcclusionLayers: settings.mode !== 'normal',
        vlogOffset,
      });
    }

    if (!this.previewArEngine) {
      this.previewArEngine = new RealityArOverlayEngine();
    }
    return this.previewArEngine.renderLayers({
      width,
      height,
      timeSec: nowMs / 1000,
      arSettings: targetAr,
      quality: resolved,
      thermalThrottled: this.thermalThrottled,
      splitOcclusionLayers: settings.mode !== 'normal',
      vlogOffset,
    });
  }

  private startLoop(): void {
    if (this.rafId !== null) return;
    this.fpsWindowStartMs = performance.now();
    this.fpsCounter = 0;

    const tick = (nowMs: number) => {
      if (!this.rawTrack || this.rawTrack.readyState !== 'live' || !this.videoEl) {
        this.rafId = null;
        return;
      }

      const needLiveEffects =
        (this.appliedSettings.mode !== 'normal' || hasActiveArEffects(this.appliedSettings.ar)) &&
        Boolean(this.liveCanvas) &&
        (this.appliedSettings.mode === 'normal' || this.engine.getStatus().status === 'ready');
      const needPreview = Boolean(this.previewCanvas && this.previewSettings);

      if (!needLiveEffects && !needPreview) {
        this.rafId = null;
        return;
      }

      const resolved = this.engine.getStatus().resolvedQuality;
      const targetFps = QUALITY_PROFILES[resolved].targetFps;
      const minInterval = 1000 / Math.max(12, targetFps);

      if (this.videoEl.readyState >= 2 && nowMs - this.lastRenderMs >= minInterval * 0.9) {
        this.lastRenderMs = nowMs;

        const st = this.engine.getStatus();
        const active3d = this.live3dEngine || this.preview3dEngine;
        const activeAr = this.liveArEngine || this.previewArEngine;
        const totalProcessMs =
          st.avgProcessMs +
          (active3d ? active3d.getAvgRenderMs() : 0) +
          (activeAr ? activeAr.getAvgRenderMs() : 0);
        this.thermalThrottled = totalProcessMs > 42;
        this.vlogTracker.setThermalThrottled(this.thermalThrottled);

        const activeVlogSettings =
          needPreview && this.previewSettings ? this.previewSettings.vlog : this.appliedSettings.vlog;
        const computedOffset = activeVlogSettings.enabled
          ? this.vlogTracker.step(activeVlogSettings, nowMs)
          : ZERO_VLOG_OFFSET;

        const liveVlogOffset = this.appliedSettings.vlog.enabled ? computedOffset : ZERO_VLOG_OFFSET;
        const previewVlogOffset =
          this.previewSettings?.vlog.enabled ? computedOffset : ZERO_VLOG_OFFSET;

        if (needLiveEffects && this.liveCanvas) {
          const liveW = this.liveCanvas.width || QUALITY_PROFILES[resolved].maxWidth;
          const liveH = this.liveCanvas.height || QUALITY_PROFILES[resolved].maxHeight;
          const liveWorldCanvas = this.renderWorldCanvasFor(
            'live',
            this.appliedSettings,
            liveW,
            liveH,
            nowMs,
            liveVlogOffset,
          );
          const liveArLayers = this.renderArLayersFor(
            'live',
            this.appliedSettings,
            liveW,
            liveH,
            nowMs,
            resolved,
            liveVlogOffset,
          );

          this.engine.processFrame(
            this.videoEl,
            this.liveCanvas,
            this.appliedSettings,
            nowMs,
            liveWorldCanvas,
            liveVlogOffset,
            liveArLayers,
          );

          if (activeVlogSettings.enabled) {
            const mask = this.engine.getLatestPersonMask();
            this.vlogTracker.sampleOpticalMotion(this.videoEl, mask.data, mask.width, mask.height);
          }

          if (needPreview && this.previewCanvas && this.previewSettings) {
            const pw = this.previewCanvas.width || 480;
            const ph = this.previewCanvas.height || 270;
            const previewWorldCanvas = this.renderWorldCanvasFor(
              'preview',
              this.previewSettings,
              pw,
              ph,
              nowMs,
              previewVlogOffset,
            );
            const previewArLayers = this.renderArLayersFor(
              'preview',
              this.previewSettings,
              pw,
              ph,
              nowMs,
              resolved,
              previewVlogOffset,
            );
            this.engine.renderFrameWithCachedMask(
              this.videoEl,
              this.previewCanvas,
              this.previewSettings,
              nowMs,
              previewWorldCanvas,
              previewVlogOffset,
              previewArLayers,
            );
          }
        } else if (needPreview && this.previewCanvas && this.previewSettings) {
          const pw = this.previewCanvas.width || 480;
          const ph = this.previewCanvas.height || 270;
          const previewWorldCanvas = this.renderWorldCanvasFor(
            'preview',
            this.previewSettings,
            pw,
            ph,
            nowMs,
            previewVlogOffset,
          );
          const previewArLayers = this.renderArLayersFor(
            'preview',
            this.previewSettings,
            pw,
            ph,
            nowMs,
            resolved,
            previewVlogOffset,
          );
          this.engine.processFrame(
            this.videoEl,
            this.previewCanvas,
            this.previewSettings,
            nowMs,
            previewWorldCanvas,
            previewVlogOffset,
            previewArLayers,
          );

          if (activeVlogSettings.enabled) {
            const mask = this.engine.getLatestPersonMask();
            this.vlogTracker.sampleOpticalMotion(this.videoEl, mask.data, mask.width, mask.height);
          }
        }

        this.fpsCounter += 1;
        const winMs = nowMs - this.fpsWindowStartMs;
        if (winMs >= 1000) {
          this.measuredFps = Math.round((this.fpsCounter * 1000) / winMs);
          this.fpsCounter = 0;
          this.fpsWindowStartMs = nowMs;
        }
        this.emitStats(false);
      }

      this.rafId = requestAnimationFrame(tick);
    };

    this.rafId = requestAnimationFrame(tick);
  }

  dispose(): void {
    this.stopLoop();
    this.releaseCaptureStream();
    this.releaseVideoElement();
    this.dispose3dEngines();
    this.vlogTracker.dispose();
    this.engine.dispose();
    this.rawTrack = null;
    this.previewCanvas = null;
    this.previewSettings = null;
    this.liveCanvas = null;
  }
}
