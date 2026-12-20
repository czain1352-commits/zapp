import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bird,
  Box,
  Check,
  Compass,
  Download,
  Droplets,
  Eye,
  Film,
  Flame,
  Flower2,
  HardDrive,
  Image as ImageIcon,
  Layers,
  Lightbulb,
  MonitorSmartphone,
  Move3d,
  Orbit,
  RotateCcw,
  Sparkles,
  Sprout,
  Sun,
  Trash2,
  Upload,
  Video,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  getPresetById,
  getPresetThumbnailDataUrl,
  getPresetsByCategory,
} from './backgroundLibrary';
import {
  AR_OBJECTS_META,
  areRealitySettingsEqual,
  ArObjectId,
  ArObjectState,
  clampArObjectState,
  clampArSettings,
  clampVlogSettings,
  clampWorld3dCamera,
  countActiveArObjects,
  createDefaultArSettings,
  DEFAULT_REALITY_SETTINGS,
  DEFAULT_VLOG_SETTINGS,
  DEFAULT_WORLD3D_CAMERA,
  REALITY_CATEGORIES,
  RealityCategory,
  RealityMode,
  RealityQualitySetting,
  RealityRuntimeStats,
  RealitySettings,
  WorldAssetCacheEntry,
  World3dCameraPose,
} from './realityTypes';
const World3dExplorerCanvas = React.lazy(() =>
  import('./World3dExplorerCanvas').then((m) => ({ default: m.World3dExplorerCanvas })),
);
import { getWorld3dById, WORLDS_3D_PRESETS } from './worlds3dMeta';
import {
  clearAllCachedWorldAssets,
  downloadAllWorldAssets,
  downloadWorldAsset,
  ensureWorldAssetsCached,
  formatAssetBytes,
  getCachedWorldManifest,
  getWorldThumbnailFast,
  removeCachedWorldAsset,
} from '../../services/realityWorldCache';

const UPLOAD_MAX_DIM = 1280;

function readUploadedBackgroundFile(file: File): Promise<{ dataUrl: string; name: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read selected image.'));
    reader.onload = () => {
      const src = typeof reader.result === 'string' ? reader.result : '';
      if (!src) {
        reject(new Error('Invalid image file.'));
        return;
      }
      const img = new Image();
      img.onerror = () => reject(new Error('Unsupported image format.'));
      img.onload = () => {
        const scale = Math.min(1, UPLOAD_MAX_DIM / Math.max(img.width, img.height, 1));
        const w = Math.max(16, Math.round(img.width * scale));
        const h = Math.max(16, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve({ dataUrl: src, name: file.name });
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve({ dataUrl: canvas.toDataURL('image/jpeg', 0.88), name: file.name });
      };
      img.src = src;
    };
    reader.readAsDataURL(file);
  });
}

export interface RealityStudioSheetProps {
  open: boolean;
  isVideoOn: boolean;
  facingMode: 'user' | 'environment';
  appliedSettings: RealitySettings;
  stats: RealityRuntimeStats;
  onApplySettings: (next: RealitySettings) => void;
  onBindPreview: (canvas: HTMLCanvasElement | null, settings: RealitySettings | null) => void;
  onRequestVlogPermission?: () => Promise<'granted' | 'denied'>;
  onResetVlogView?: () => void;
  onEnableCamera?: () => void;
  onClose: () => void;
}

export const RealityStudioSheet: React.FC<RealityStudioSheetProps> = ({
  open,
  isVideoOn,
  facingMode,
  appliedSettings,
  stats,
  onApplySettings,
  onBindPreview,
  onRequestVlogPermission,
  onResetVlogView,
  onEnableCamera,
  onClose,
}) => {
  const [previewBeforeApply, setPreviewBeforeApply] = useState(false);
  const [studioTab, setStudioTab] = useState<'scenes' | 'ar' | 'vlog'>('scenes');
  const [selectedArId, setSelectedArId] = useState<ArObjectId>('ar_virtual_plants');
  const [draft, setDraft] = useState<RealitySettings>(appliedSettings);
  const [selectedCategory, setSelectedCategory] = useState<RealityCategory | 'All'>('All');
  const [uploadError, setUploadError] = useState('');
  const [showStoragePanel, setShowStoragePanel] = useState(false);
  const [cacheManifest, setCacheManifest] = useState<Record<string, WorldAssetCacheEntry>>(() =>
    getCachedWorldManifest(),
  );
  const [downloadingAllProgress, setDownloadingAllProgress] = useState<string | null>(null);
  const [downloadingWorldId, setDownloadingWorldId] = useState<string | null>(null);
  const [explorerFallbackReason, setExplorerFallbackReason] = useState('');
  const [vlogCenteredNotice, setVlogCenteredNotice] = useState(false);
  const [vlogPermissionBusy, setVlogPermissionBusy] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement>(null);
  const previewDragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    startPose: World3dCameraPose;
  } | null>(null);

  const refreshManifest = useCallback(() => {
    setCacheManifest({ ...getCachedWorldManifest() });
  }, []);

  // Sync draft when sheet opens or applied settings change externally
  useEffect(() => {
    if (open) {
      setDraft(appliedSettings);
      refreshManifest();
      setExplorerFallbackReason('');
    }
  }, [open, appliedSettings, refreshManifest]);

  // Pre-cache active 3D world textures cleanly on selection
  useEffect(() => {
    if (!open || draft.mode !== 'world3d') return;
    let active = true;
    void ensureWorldAssetsCached(draft.world3dId).then(() => {
      if (active) refreshManifest();
    });
    return () => {
      active = false;
    };
  }, [open, draft.mode, draft.world3dId, refreshManifest]);

  // Attach/detach local preview canvas cleanly when Preview Before Applying is enabled
  useEffect(() => {
    if (!open || !previewBeforeApply || !isVideoOn) {
      onBindPreview(null, null);
      return;
    }
    onBindPreview(previewCanvasRef.current, draft);
    return () => {
      onBindPreview(null, null);
    };
  }, [open, previewBeforeApply, isVideoOn, draft, onBindPreview]);

  const visiblePresets = useMemo(
    () => getPresetsByCategory(selectedCategory),
    [selectedCategory],
  );

  const visible3dWorlds = useMemo(() => {
    if (selectedCategory === 'All') return WORLDS_3D_PRESETS;
    const filtered = WORLDS_3D_PRESETS.filter((w) => w.category === selectedCategory);
    return filtered.length > 0 ? filtered : WORLDS_3D_PRESETS;
  }, [selectedCategory]);

  const thumbnails2d = useMemo(() => {
    const map: Record<string, string> = {};
    visiblePresets.forEach((p) => {
      map[p.id] = getPresetThumbnailDataUrl(p);
    });
    return map;
  }, [visiblePresets]);

  const thumbnails3d = useMemo(() => {
    const map: Record<string, string> = {};
    WORLDS_3D_PRESETS.forEach((w) => {
      map[w.id] = getWorldThumbnailFast(w.id);
    });
    return map;
  }, []);

  if (!open) return null;

  const activeSettings = previewBeforeApply ? draft : appliedSettings;
  const hasPendingChanges = previewBeforeApply && !areRealitySettingsEqual(draft, appliedSettings);
  const currentPreset = getPresetById(activeSettings.presetId);
  const currentWorld3d = getWorld3dById(activeSettings.world3dId);
  const cachedCount = Object.keys(cacheManifest).length;
  const totalCachedBytes = Object.values(cacheManifest).reduce(
    (sum, item) => sum + (item?.sizeBytes || 0),
    0,
  );

  const commitChange = (updater: (prev: RealitySettings) => RealitySettings) => {
    const next = updater(activeSettings);
    setDraft(next);
    if (!previewBeforeApply) {
      onApplySettings(next);
    }
  };

  const handleModeSelect = (mode: RealityMode) => {
    if (mode === 'custom' && !activeSettings.customImageDataUrl) {
      fileInputRef.current?.click();
      return;
    }
    commitChange((prev) => ({ ...prev, mode }));
  };

  const handlePresetSelect = (presetId: string) => {
    commitChange((prev) => ({
      ...prev,
      mode: prev.mode === 'animated' ? 'animated' : 'replace',
      presetId,
    }));
  };

  const handleWorld3dSelect = (world3dId: string) => {
    const world = getWorld3dById(world3dId);
    setExplorerFallbackReason('');
    // Selecting a 3D world automatically turns on preview staging if user wants to inspect & click Apply World,
    // or updates immediately in Live Sync mode.
    commitChange((prev) => ({
      ...prev,
      mode: 'world3d',
      world3dId,
      world3dCamera: { ...world.defaultCamera },
    }));
  };

  const handleCameraChange = (nextPose: World3dCameraPose) => {
    commitChange((prev) => ({
      ...prev,
      world3dCamera: clampWorld3dCamera(nextPose),
    }));
  };

  const handleUploadFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadError('');
    try {
      const { dataUrl, name } = await readUploadedBackgroundFile(file);
      commitChange((prev) => ({
        ...prev,
        mode: 'custom',
        customImageDataUrl: dataUrl,
        customImageName: name,
      }));
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Unable to load image.');
    }
  };

  const handleReset = () => {
    const resetState: RealitySettings = {
      ...DEFAULT_REALITY_SETTINGS,
      world3dCamera: { ...DEFAULT_WORLD3D_CAMERA },
      vlog: { ...DEFAULT_VLOG_SETTINGS },
      ar: createDefaultArSettings(),
      customImageDataUrl: activeSettings.customImageDataUrl,
      customImageName: activeSettings.customImageName,
    };
    setDraft(resetState);
    setExplorerFallbackReason('');
    onResetVlogView?.();
    if (!previewBeforeApply) {
      onApplySettings(resetState);
    }
  };

  const handleResetArOnly = () => {
    commitChange((prev) => ({
      ...prev,
      ar: createDefaultArSettings(),
    }));
  };

  const updateArObject = (id: ArObjectId, patch: Partial<ArObjectState>) => {
    commitChange((prev) => {
      const current = prev.ar.objects[id];
      const nextObj = clampArObjectState(id, { ...current, ...patch });
      return {
        ...prev,
        ar: {
          ...prev.ar,
          objects: {
            ...prev.ar.objects,
            [id]: nextObj,
          },
        },
      };
    });
  };

  const handleResetVlogView = () => {
    onResetVlogView?.();
    setVlogCenteredNotice(true);
    window.setTimeout(() => setVlogCenteredNotice(false), 1600);
  };

  const handleRequestVlogSensors = async () => {
    if (!onRequestVlogPermission) return;
    setVlogPermissionBusy(true);
    try {
      await onRequestVlogPermission();
    } finally {
      setVlogPermissionBusy(false);
    }
  };

  const handleApplyDraft = () => {
    onApplySettings(draft);
  };

  const handleDownloadSingleWorld = async (worldId: string) => {
    setDownloadingWorldId(worldId);
    try {
      await downloadWorldAsset(worldId);
      refreshManifest();
    } finally {
      setDownloadingWorldId(null);
    }
  };

  const handleDownloadAllWorlds = async () => {
    setDownloadingAllProgress(`0/${WORLDS_3D_PRESETS.length}`);
    try {
      await downloadAllWorldAssets((done, total) => {
        setDownloadingAllProgress(`${done}/${total}`);
        refreshManifest();
      });
    } finally {
      setDownloadingAllProgress(null);
      refreshManifest();
    }
  };

  const handleRemoveSingleWorld = async (worldId: string) => {
    await removeCachedWorldAsset(worldId);
    refreshManifest();
  };

  const handleClearCache = async () => {
    await clearAllCachedWorldAssets();
    refreshManifest();
  };

  const activeArCount = countActiveArObjects(activeSettings.ar);
  const selectedArMeta = AR_OBJECTS_META.find((m) => m.id === selectedArId) || AR_OBJECTS_META[0];
  const selectedArState = activeSettings.ar.objects[selectedArMeta.id];

  const renderArObjectIcon = (id: ArObjectId) => {
    switch (id) {
      case 'ar_virtual_plants':
        return <Sprout className="w-4 h-4 shrink-0" />;
      case 'ar_flying_birds':
        return <Bird className="w-4 h-4 shrink-0" />;
      case 'ar_butterflies':
        return <Sparkles className="w-4 h-4 shrink-0" />;
      case 'ar_decorative_lights':
        return <Lightbulb className="w-4 h-4 shrink-0" />;
      case 'ar_floating_particles':
        return <Sun className="w-4 h-4 shrink-0" />;
      case 'ar_env_lantern':
        return <Flame className="w-4 h-4 shrink-0" />;
      case 'ar_water_petals':
        return <Flower2 className="w-4 h-4 shrink-0" />;
      case 'ar_3d_ring':
      default:
        return <Orbit className="w-4 h-4 shrink-0" />;
    }
  };

  const statusSummary = (() => {
    if (stats.status === 'unsupported' || stats.status === 'fallback') {
      return stats.message || 'Standard camera fallback active';
    }
    if (stats.status === 'loading') {
      return 'Preparing AI background...';
    }
    const arSuffix = activeArCount > 0 ? ` · AR (${activeArCount})` : '';
    if (activeSettings.mode === 'normal') {
      if (activeArCount > 0) {
        const modeLabel =
          stats.arStatus?.trackingMode === 'screen-space-2d'
            ? '2D Screen AR'
            : 'Screen-Space 3D AR';
        return `${modeLabel} · ${activeArCount} active${stats.fps > 0 ? ` · ${stats.fps} fps` : ''}`;
      }
      return 'Normal camera active';
    }
    const qLabel =
      stats.resolvedQuality === 'high'
        ? 'High'
        : stats.resolvedQuality === 'medium'
          ? 'Medium'
          : 'Low';
    const vlogSuffix =
      activeSettings.vlog.enabled && activeSettings.mode !== 'blur' ? ' · Vlog' : '';
    if (activeSettings.mode === 'world3d') {
      const backendLabel =
        stats.rendererBackend === 'fallback-2d' || explorerFallbackReason
          ? 'Phase 1 Fallback'
          : '3D WebGL';
      return `${backendLabel} · ${qLabel}${vlogSuffix}${arSuffix}${stats.fps > 0 ? ` · ${stats.fps} fps` : ''}`;
    }
    return `On-device AI · ${qLabel}${vlogSuffix}${arSuffix}${stats.fps > 0 ? ` · ${stats.fps} fps` : ''}`;
  })();

  const isVirtualSceneMode =
    activeSettings.mode === 'world3d' ||
    activeSettings.mode === 'replace' ||
    activeSettings.mode === 'animated' ||
    activeSettings.mode === 'custom';

  const vlogCapabilityText = (() => {
    if (!activeSettings.vlog.enabled) {
      return 'Turn tracking on to shift your virtual background naturally as you move.';
    }
    if (!isVirtualSceneMode) {
      return 'Select a 3D World or virtual background above to see camera perspective tracking.';
    }
    if (stats.vlogStatus?.note) {
      return stats.vlogStatus.note;
    }
    return 'Uses device motion sensors and camera pan when available (3DoF/2DoF parallax, not 6DoF).';
  })();

  const effectivePreviewQuality = stats.resolvedQuality || 'medium';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Zapp Reality Studio"
      className="fixed inset-0 z-[92] flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-sm p-0 sm:p-4 zapp-enter"
    >
      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        onChange={(e) => void handleUploadFile(e)}
        className="hidden"
      />

      <div className="zapp-card w-full sm:max-w-2xl max-h-[90vh] rounded-t-3xl sm:rounded-3xl border shadow-2xl flex flex-col overflow-hidden">
        {/* Top Header */}
        <div className="px-4 sm:px-6 pt-3 pb-3 border-b border-[var(--zapp-border)] shrink-0">
          <div className="w-10 h-1 rounded-full bg-[var(--zapp-border)] mx-auto mb-2.5 sm:hidden" />
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 zapp-icon-accent shrink-0" />
                <h3 className="font-display text-base font-bold truncate">Zapp Reality Studio</h3>
              </div>
              <p className="text-xs text-[var(--zapp-muted)] truncate mt-0.5">{statusSummary}</p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleReset}
                aria-label="Reset background"
                className="zapp-btn-secondary min-h-[44px] px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Reset</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close Reality panel"
                className="zapp-btn-secondary min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 space-y-5">
          {/* Camera off notice */}
          {!isVideoOn && (
            <div className="p-3.5 rounded-2xl bg-[var(--zapp-surface)] border border-[var(--zapp-border)] flex items-center justify-between gap-3">
              <p className="text-xs text-[var(--zapp-muted)]">
                Turn camera on to apply backgrounds live to this call. You can still explore 3D Worlds below.
              </p>
              {onEnableCamera && (
                <button
                  type="button"
                  onClick={onEnableCamera}
                  className="zapp-btn-primary min-h-[44px] px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 whitespace-nowrap"
                >
                  <Video className="w-3.5 h-3.5" />
                  Turn On
                </button>
              )}
            </div>
          )}

          {/* Fallback Notice */}
          {(stats.fallbackReason || explorerFallbackReason) && activeSettings.mode === 'world3d' && (
            <div className="p-3 rounded-2xl bg-amber-500/15 border border-amber-400/40 text-xs text-amber-200">
              {stats.fallbackReason || explorerFallbackReason}
            </div>
          )}

          {/* Preview Before Applying Switch + Live Stage */}
          <div className="p-3 rounded-2xl bg-[var(--zapp-surface)] border border-[var(--zapp-border)] space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-semibold">Preview Before Applying</p>
                <p className="text-[11px] text-[var(--zapp-muted)]">
                  {previewBeforeApply
                    ? 'Test & rotate privately before others see changes'
                    : 'Changes update your live video right away'}
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={previewBeforeApply}
                onClick={() => setPreviewBeforeApply((v) => !v)}
                className={`min-h-[44px] px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-all ${
                  previewBeforeApply ? 'zapp-btn-primary' : 'zapp-btn-secondary'
                }`}
              >
                <Eye className="w-3.5 h-3.5" />
                <span>{previewBeforeApply ? 'Preview On' : 'Live Sync'}</span>
              </button>
            </div>

            {previewBeforeApply && isVideoOn ? (
              <div className="relative rounded-2xl overflow-hidden bg-black aspect-video border border-[var(--zapp-border)]">
                <canvas
                  ref={previewCanvasRef}
                  width={480}
                  height={270}
                  onPointerDown={
                    draft.mode === 'world3d'
                      ? (e) => {
                          e.currentTarget.setPointerCapture(e.pointerId);
                          previewDragRef.current = {
                            pointerId: e.pointerId,
                            startX: e.clientX,
                            startY: e.clientY,
                            startPose: draft.world3dCamera,
                          };
                        }
                      : undefined
                  }
                  onPointerMove={
                    draft.mode === 'world3d'
                      ? (e) => {
                          const drag = previewDragRef.current;
                          if (!drag || drag.pointerId !== e.pointerId) return;
                          const dx = e.clientX - drag.startX;
                          const dy = e.clientY - drag.startY;
                          handleCameraChange({
                            yaw: drag.startPose.yaw - dx * 0.45,
                            pitch: drag.startPose.pitch + dy * 0.25,
                            zoom: drag.startPose.zoom,
                          });
                        }
                      : undefined
                  }
                  onPointerUp={(e) => {
                    if (previewDragRef.current?.pointerId === e.pointerId) {
                      previewDragRef.current = null;
                      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                        e.currentTarget.releasePointerCapture(e.pointerId);
                      }
                    }
                  }}
                  className={`w-full h-full object-cover ${
                    facingMode === 'user' ? '-scale-x-100' : ''
                  } ${draft.mode === 'world3d' ? 'touch-none cursor-grab active:cursor-grabbing' : ''}`}
                />
                {/* Zero backdrop-blur over live canvas */}
                <span className="absolute top-2.5 left-2.5 px-2.5 py-1 rounded-lg bg-black/75 text-white text-[11px] font-semibold">
                  Private Preview ·{' '}
                  {draft.mode === 'normal'
                    ? 'Normal'
                    : draft.mode === 'blur'
                      ? 'Blur'
                      : draft.mode === 'custom'
                        ? 'Custom'
                        : draft.mode === 'world3d'
                          ? `${currentWorld3d.name} (Drag to Rotate)`
                          : currentPreset.name}
                </span>
              </div>
            ) : (
              activeSettings.mode === 'world3d' && (
                <div className="relative rounded-2xl overflow-hidden bg-slate-950 aspect-video border border-[var(--zapp-border)]">
                  <React.Suspense
                    fallback={
                      <div className="w-full h-full flex items-center justify-center text-xs text-slate-400">
                        Loading 3D preview...
                      </div>
                    }
                  >
                    <World3dExplorerCanvas
                      worldId={activeSettings.world3dId}
                      quality={effectivePreviewQuality}
                      cameraPose={activeSettings.world3dCamera}
                      brightnessPct={activeSettings.bgBrightness}
                      arSettings={activeSettings.ar}
                      onChangeCamera={handleCameraChange}
                      onFallbackNotice={(reason) => setExplorerFallbackReason(reason)}
                    />
                  </React.Suspense>
                  {/* Zero backdrop-blur over live WebGL canvas */}
                  <span className="pointer-events-none absolute top-2.5 left-2.5 px-2.5 py-1 rounded-lg bg-black/75 text-white text-[11px] font-semibold inline-flex items-center gap-1.5">
                    <Compass className="w-3.5 h-3.5 text-emerald-400" />
                    3D Preview · {currentWorld3d.name} · Drag to Explore
                  </span>
                </div>
              )
            )}

            {/* 3D Orbit Camera Controls when exploring a 3D World */}
            {activeSettings.mode === 'world3d' && (
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--zapp-muted)]">
                  <span>{currentWorld3d.animations.slice(0, 2).join(' · ')}</span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    aria-label="Zoom in 3D world"
                    onClick={() =>
                      handleCameraChange({
                        ...activeSettings.world3dCamera,
                        zoom: activeSettings.world3dCamera.zoom - 0.15,
                      })
                    }
                    className="zapp-btn-secondary min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center"
                  >
                    <ZoomIn className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="Zoom out 3D world"
                    onClick={() =>
                      handleCameraChange({
                        ...activeSettings.world3dCamera,
                        zoom: activeSettings.world3dCamera.zoom + 0.15,
                      })
                    }
                    className="zapp-btn-secondary min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center"
                  >
                    <ZoomOut className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCameraChange(currentWorld3d.defaultCamera)}
                    className="zapp-btn-secondary min-h-[44px] px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1"
                  >
                    <Compass className="w-3.5 h-3.5" />
                    <span>Center View</span>
                  </button>
                  {previewBeforeApply && (
                    <button
                      type="button"
                      onClick={handleApplyDraft}
                      disabled={!hasPendingChanges}
                      className="zapp-btn-primary min-h-[44px] px-3.5 rounded-xl text-xs font-semibold disabled:opacity-45 inline-flex items-center gap-1.5"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Apply World</span>
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Studio Section Tabs */}
          <div className="grid grid-cols-3 gap-1.5 p-1 rounded-2xl bg-[var(--zapp-surface)] border border-[var(--zapp-border)]">
            <button
              type="button"
              onClick={() => setStudioTab('scenes')}
              className={`min-h-[44px] px-2.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-all ${
                studioTab === 'scenes' ? 'zapp-btn-primary shadow-sm' : 'text-[var(--zapp-muted)]'
              }`}
            >
              Scenes &amp; 3D
            </button>
            <button
              type="button"
              onClick={() => setStudioTab('ar')}
              className={`min-h-[44px] px-2.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-all ${
                studioTab === 'ar' ? 'zapp-btn-primary shadow-sm' : 'text-[var(--zapp-muted)]'
              }`}
            >
              AR Effects{activeArCount > 0 ? ` (${activeArCount})` : ''}
            </button>
            <button
              type="button"
              onClick={() => setStudioTab('vlog')}
              className={`min-h-[44px] px-2.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-all ${
                studioTab === 'vlog' ? 'zapp-btn-primary shadow-sm' : 'text-[var(--zapp-muted)]'
              }`}
            >
              Vlog &amp; Tuning
            </button>
          </div>

          {studioTab === 'scenes' && (
            <>
          {/* Primary Controls: Normal / Blur / Replace / Animated / 3D Worlds / Upload Image */}
          <div className="space-y-2">
            <p className="text-xs font-semibold text-[var(--zapp-muted)]">Mode</p>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {(
                [
                  { id: 'normal', label: 'Normal', icon: Video },
                  { id: 'blur', label: 'Blur', icon: Droplets },
                  { id: 'replace', label: 'Replace', icon: ImageIcon },
                  { id: 'animated', label: 'Animated', icon: Film },
                  { id: 'world3d', label: '3D Worlds', icon: Box },
                  { id: 'custom', label: 'Upload Image', icon: Upload },
                ] as const
              ).map((item) => {
                const Icon = item.icon;
                const active = activeSettings.mode === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleModeSelect(item.id)}
                    className={`min-h-[44px] px-3 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-all active:scale-[0.97] ${
                      active ? 'zapp-btn-primary shadow-sm' : 'zapp-btn-secondary'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>

            {activeSettings.customImageDataUrl && (
              <div className="flex items-center justify-between gap-2 pt-1 text-xs">
                <span className="text-[var(--zapp-muted)] truncate">
                  Uploaded: {activeSettings.customImageName || 'Custom image'}
                </span>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="text-xs font-semibold underline shrink-0"
                >
                  Change Photo
                </button>
              </div>
            )}
            {uploadError && <p className="text-xs text-rose-500">{uploadError}</p>}
          </div>

          {/* Phase 2: 3D Virtual Worlds Library & Asset Cache */}
          {activeSettings.mode === 'world3d' ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold text-[var(--zapp-muted)]">
                    3D Virtual Worlds · {WORLDS_3D_PRESETS.length} Environments
                  </p>
                  <p className="text-[11px] text-[var(--zapp-muted)]">
                    Real-time WebGL lighting, depth & environmental animations
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowStoragePanel((v) => !v)}
                  className="zapp-btn-secondary min-h-[44px] px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <HardDrive className="w-3.5 h-3.5 zapp-icon-accent" />
                  <span>
                    Storage ({cachedCount}/{WORLDS_3D_PRESETS.length})
                  </span>
                </button>
              </div>

              {/* 3D Storage & Asset Cache Manager */}
              {showStoragePanel && (
                <div className="p-3.5 rounded-2xl bg-[var(--zapp-surface)] border border-[var(--zapp-border)] space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-bold">3D Asset Cache &amp; Storage</p>
                      <p className="text-[11px] text-[var(--zapp-muted)]">
                        {cachedCount} of {WORLDS_3D_PRESETS.length} worlds cached ·{' '}
                        {formatAssetBytes(totalCachedBytes)} used locally
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={Boolean(downloadingAllProgress)}
                        onClick={() => void handleDownloadAllWorlds()}
                        className="zapp-btn-primary min-h-[44px] px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>
                          {downloadingAllProgress
                            ? `Caching ${downloadingAllProgress}`
                            : 'Download All'}
                        </span>
                      </button>
                      <button
                        type="button"
                        disabled={cachedCount === 0}
                        onClick={() => void handleClearCache()}
                        className="zapp-btn-secondary min-h-[44px] px-3 rounded-xl text-xs font-semibold text-rose-400 inline-flex items-center gap-1.5 disabled:opacity-40"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Clear Cache</span>
                      </button>
                    </div>
                  </div>

                  <div className="max-h-48 overflow-y-auto divide-y divide-[var(--zapp-border)]">
                    {WORLDS_3D_PRESETS.map((w) => {
                      const entry = cacheManifest[w.id];
                      const isBusy = downloadingWorldId === w.id;
                      return (
                        <div
                          key={w.id}
                          className="py-2 flex items-center justify-between gap-3 text-xs"
                        >
                          <div className="min-w-0">
                            <p className="font-semibold truncate">{w.name}</p>
                            <p className="text-[11px] text-[var(--zapp-muted)]">
                              {entry
                                ? `Cached · ${formatAssetBytes(entry.sizeBytes)}`
                                : 'On-demand build (0 KB stored)'}
                            </p>
                          </div>
                          {entry ? (
                            <button
                              type="button"
                              onClick={() => void handleRemoveSingleWorld(w.id)}
                              className="zapp-btn-secondary min-h-[38px] px-2.5 rounded-lg text-[11px] font-semibold text-rose-400 shrink-0"
                            >
                              Remove
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleDownloadSingleWorld(w.id)}
                              className="zapp-btn-secondary min-h-[38px] px-2.5 rounded-lg text-[11px] font-semibold shrink-0 disabled:opacity-50"
                            >
                              {isBusy ? 'Caching...' : 'Cache'}
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* 12 3D Worlds Card Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {visible3dWorlds.map((world) => {
                  const isSelected = activeSettings.world3dId === world.id;
                  const cached = Boolean(cacheManifest[world.id]);
                  return (
                    <button
                      key={world.id}
                      type="button"
                      onClick={() => handleWorld3dSelect(world.id)}
                      className={`group relative rounded-2xl overflow-hidden border text-left transition-all active:scale-[0.98] ${
                        isSelected
                          ? 'border-[var(--zapp-primary)] ring-2 ring-[var(--zapp-primary)]/40'
                          : 'border-[var(--zapp-border)] hover:border-[var(--zapp-primary)]/60'
                      }`}
                    >
                      <div className="relative aspect-[16/10] bg-slate-950 overflow-hidden">
                        <img
                          src={thumbnails3d[world.id]}
                          alt={world.name}
                          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                        />
                        <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-black/75 text-white text-[10px] font-bold">
                          3D
                        </span>
                        {cached && (
                          <span className="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded bg-emerald-600/90 text-white text-[10px] font-semibold">
                            Cached
                          </span>
                        )}
                      </div>
                      <div className="p-2 bg-[var(--zapp-surface)] flex items-center justify-between gap-1.5">
                        <div className="min-w-0">
                          <p className="text-xs font-semibold truncate">{world.name}</p>
                          <p className="text-[10px] text-[var(--zapp-muted)] truncate">
                            {world.animations[0]}
                          </p>
                        </div>
                        {isSelected && (
                          <Check className="w-3.5 h-3.5 text-[var(--zapp-primary)] shrink-0" />
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            /* Phase 1: 13-Category 2D & Animated Background Library */
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-[var(--zapp-muted)]">
                  Background Library · {REALITY_CATEGORIES.length} Categories
                </p>
                <span className="text-[11px] text-[var(--zapp-muted)]">
                  {activeSettings.mode === 'animated' ? 'Live Motion' : 'HD Scene'}
                </span>
              </div>

              {/* Category Horizontal Tabs */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1.5">
                <button
                  type="button"
                  onClick={() => setSelectedCategory('All')}
                  className={`min-h-[44px] px-3.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-all ${
                    selectedCategory === 'All' ? 'zapp-btn-primary' : 'zapp-btn-secondary'
                  }`}
                >
                  All
                </button>
                {REALITY_CATEGORIES.map((category) => (
                  <button
                    key={category}
                    type="button"
                    onClick={() => setSelectedCategory(category)}
                    className={`min-h-[44px] px-3.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-all ${
                      selectedCategory === category ? 'zapp-btn-primary' : 'zapp-btn-secondary'
                    }`}
                  >
                    {category}
                  </button>
                ))}
              </div>

              {/* Background Cards Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {visiblePresets.map((preset) => {
                  const isSelected =
                    (activeSettings.mode === 'replace' || activeSettings.mode === 'animated') &&
                    activeSettings.presetId === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => handlePresetSelect(preset.id)}
                      className={`group relative rounded-2xl overflow-hidden border text-left transition-all active:scale-[0.98] ${
                        isSelected
                          ? 'border-[var(--zapp-primary)] ring-2 ring-[var(--zapp-primary)]/40'
                          : 'border-[var(--zapp-border)] hover:border-[var(--zapp-primary)]/60'
                      }`}
                    >
                      <div className="aspect-[16/10] bg-slate-900 overflow-hidden">
                        <img
                          src={thumbnails2d[preset.id]}
                          alt={preset.name}
                          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                        />
                      </div>
                      <div className="p-2 bg-[var(--zapp-surface)] flex items-center justify-between gap-1.5">
                        <div className="min-w-0">
                          <p className="text-xs font-semibold truncate">{preset.name}</p>
                          <p className="text-[10px] text-[var(--zapp-muted)] truncate">
                            {preset.category}
                          </p>
                        </div>
                        {isSelected && (
                          <Check className="w-3.5 h-3.5 text-[var(--zapp-primary)] shrink-0" />
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
            </>
          )}

          {studioTab === 'ar' && (
            <div className="space-y-4">
              {/* AR Header & Reset */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold text-[var(--zapp-muted)]">
                    AR Object Library · {AR_OBJECTS_META.length} Interactive Props
                  </p>
                  <p className="text-[11px] text-[var(--zapp-muted)] mt-0.5">
                    {stats.arStatus?.trackingMode === 'world-3d-anchored'
                      ? '3D World Anchored'
                      : stats.arStatus?.trackingMode === 'occlusion-3d-overlay'
                        ? 'Occlusion-Aware 3D Overlay'
                        : stats.arStatus?.trackingMode === 'screen-space-2d'
                          ? '2D Screen-Space Fallback'
                          : 'Screen-Space 3D Overlay'}
                    {' · '}
                    <span className="tabular-nums">{activeArCount} active</span>
                  </p>
                </div>
                <button
                  type="button"
                  disabled={activeArCount === 0 && activeSettings.ar.intensity === 90}
                  onClick={handleResetArOnly}
                  className="zapp-btn-secondary min-h-[44px] px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-40"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset AR</span>
                </button>
              </div>

              {/* 8-Item AR Object Library Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {AR_OBJECTS_META.map((meta) => {
                  const st = activeSettings.ar.objects[meta.id];
                  const isSelected = selectedArId === meta.id;
                  return (
                    <button
                      key={meta.id}
                      type="button"
                      onClick={() => {
                        setSelectedArId(meta.id);
                        if (!st.enabled) {
                          updateArObject(meta.id, { enabled: true });
                        } else if (isSelected) {
                          updateArObject(meta.id, { enabled: false });
                        }
                      }}
                      className={`min-h-[78px] p-2.5 rounded-2xl border text-left transition-all active:scale-[0.98] flex flex-col justify-between gap-1.5 ${
                        isSelected
                          ? 'border-[var(--zapp-primary)] ring-2 ring-[var(--zapp-primary)]/35 bg-[var(--zapp-surface)]'
                          : st.enabled
                            ? 'border-emerald-500/60 bg-[var(--zapp-surface)]'
                            : 'border-[var(--zapp-border)] bg-[var(--zapp-surface)]/60'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1.5 w-full">
                        <span
                          style={{ color: meta.accentHex }}
                          className="w-7 h-7 rounded-lg bg-black/20 flex items-center justify-center shrink-0"
                        >
                          {renderArObjectIcon(meta.id)}
                        </span>
                        <span className="text-[11px] font-semibold text-[var(--zapp-muted)]">
                          {st.enabled ? 'On' : 'Add'}
                        </span>
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold truncate">{meta.name}</p>
                        <p className="text-[10px] text-[var(--zapp-muted)] truncate">
                          {meta.category}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Selected AR Object Inspector */}
              <div className="p-3.5 rounded-2xl bg-[var(--zapp-surface)] border border-[var(--zapp-border)] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-bold truncate">{selectedArMeta.name}</p>
                    <p className="text-[11px] text-[var(--zapp-muted)] truncate">
                      {selectedArMeta.category} · {selectedArMeta.description}
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={selectedArState.enabled}
                    onClick={() =>
                      updateArObject(selectedArMeta.id, { enabled: !selectedArState.enabled })
                    }
                    className={`min-h-[44px] px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-all ${
                      selectedArState.enabled ? 'zapp-btn-primary' : 'zapp-btn-secondary'
                    }`}
                  >
                    <span>{selectedArState.enabled ? 'Visible' : 'Hidden'}</span>
                  </button>
                </div>

                {/* Position X / Y */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold">Horizontal Position</span>
                      <span className="font-mono tabular-nums text-[var(--zapp-muted)]">
                        {selectedArState.x > 0 ? `+${selectedArState.x}` : selectedArState.x}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={-100}
                      max={100}
                      step={2}
                      value={selectedArState.x}
                      onChange={(e) =>
                        updateArObject(selectedArMeta.id, { x: Number(e.target.value) })
                      }
                      className="w-full accent-[var(--zapp-primary)]"
                    />
                  </label>

                  <label className="block space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold">Vertical Position</span>
                      <span className="font-mono tabular-nums text-[var(--zapp-muted)]">
                        {selectedArState.y > 0 ? `+${selectedArState.y}` : selectedArState.y}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={-60}
                      max={60}
                      step={2}
                      value={selectedArState.y}
                      onChange={(e) =>
                        updateArObject(selectedArMeta.id, { y: Number(e.target.value) })
                      }
                      className="w-full accent-[var(--zapp-primary)]"
                    />
                  </label>
                </div>

                {/* Size & Rotation */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold">Object Size</span>
                      <span className="font-mono tabular-nums text-[var(--zapp-muted)]">
                        {selectedArState.scale}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={50}
                      max={180}
                      step={5}
                      value={selectedArState.scale}
                      onChange={(e) =>
                        updateArObject(selectedArMeta.id, { scale: Number(e.target.value) })
                      }
                      className="w-full accent-[var(--zapp-primary)]"
                    />
                  </label>

                  {selectedArMeta.rotatable && (
                    <label className="block space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold">Rotation</span>
                        <span className="font-mono tabular-nums text-[var(--zapp-muted)]">
                          {selectedArState.rotationDeg}°
                        </span>
                      </div>
                      <input
                        type="range"
                        min={-180}
                        max={180}
                        step={5}
                        value={selectedArState.rotationDeg}
                        onChange={(e) =>
                          updateArObject(selectedArMeta.id, { rotationDeg: Number(e.target.value) })
                        }
                        className="w-full accent-[var(--zapp-primary)]"
                      />
                    </label>
                  )}
                </div>

                {/* Placement Layer */}
                <div className="space-y-1.5 pt-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold inline-flex items-center gap-1.5">
                      <Layers className="w-3.5 h-3.5 zapp-icon-accent" />
                      Depth Placement
                    </span>
                    <span className="text-[11px] text-[var(--zapp-muted)]">
                      {activeSettings.mode === 'normal'
                        ? 'Needs Background/3D for occlusion'
                        : selectedArState.layer === 'behind'
                          ? 'Behind subject'
                          : 'In front of subject'}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => updateArObject(selectedArMeta.id, { layer: 'behind' })}
                      className={`min-h-[44px] rounded-xl text-xs font-semibold transition-all ${
                        selectedArState.layer === 'behind' ? 'zapp-btn-primary' : 'zapp-btn-secondary'
                      }`}
                    >
                      Behind You
                    </button>
                    <button
                      type="button"
                      onClick={() => updateArObject(selectedArMeta.id, { layer: 'front' })}
                      className={`min-h-[44px] rounded-xl text-xs font-semibold transition-all ${
                        selectedArState.layer === 'front' ? 'zapp-btn-primary' : 'zapp-btn-secondary'
                      }`}
                    >
                      In Front
                    </button>
                  </div>
                </div>
              </div>

              {/* Global AR Intensity + Honest Technology Disclosure */}
              <div className="p-3.5 rounded-2xl bg-[var(--zapp-surface)] border border-[var(--zapp-border)] space-y-2.5">
                <label className="block space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold">Effect Intensity</span>
                    <span className="font-mono tabular-nums text-[var(--zapp-muted)]">
                      {activeSettings.ar.intensity}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={20}
                    max={150}
                    step={5}
                    value={activeSettings.ar.intensity}
                    onChange={(e) =>
                      commitChange((prev) => ({
                        ...prev,
                        ar: clampArSettings({ ...prev.ar, intensity: Number(e.target.value) }),
                      }))
                    }
                    className="w-full accent-[var(--zapp-primary)]"
                  />
                </label>
                <p className="text-[11px] leading-relaxed text-[var(--zapp-muted)]">
                  {stats.arStatus?.note ||
                    'AR props stay strictly on-device with no raw camera or room scans uploaded.'}
                </p>
              </div>
            </div>
          )}

          {studioTab === 'vlog' && (
            <>
          {/* Lighting, Blur, Brightness & Quality Adjustments */}
          <div className="p-3.5 rounded-2xl bg-[var(--zapp-surface)] border border-[var(--zapp-border)] space-y-3.5">
            {activeSettings.mode === 'blur' && (
              <label className="block space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold">Blur Strength</span>
                  <span className="font-mono text-[var(--zapp-muted)]">
                    {activeSettings.blurAmount}px
                  </span>
                </div>
                <input
                  type="range"
                  min={4}
                  max={28}
                  step={1}
                  value={activeSettings.blurAmount}
                  onChange={(e) =>
                    commitChange((prev) => ({ ...prev, blurAmount: Number(e.target.value) }))
                  }
                  className="w-full accent-[var(--zapp-primary)]"
                />
              </label>
            )}

            <label className="block space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold inline-flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 zapp-icon-accent" />
                  Natural Lighting Match
                </span>
                <span className="font-mono text-[var(--zapp-muted)]">
                  {activeSettings.naturalLighting}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={activeSettings.naturalLighting}
                onChange={(e) =>
                  commitChange((prev) => ({ ...prev, naturalLighting: Number(e.target.value) }))
                }
                className="w-full accent-[var(--zapp-primary)]"
              />
            </label>

            <label className="block space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold inline-flex items-center gap-1.5">
                  <Sun className="w-3.5 h-3.5 zapp-icon-accent" />
                  Background Brightness
                </span>
                <span className="font-mono text-[var(--zapp-muted)]">
                  {activeSettings.bgBrightness}%
                </span>
              </div>
              <input
                type="range"
                min={50}
                max={150}
                step={5}
                value={activeSettings.bgBrightness}
                onChange={(e) =>
                  commitChange((prev) => ({ ...prev, bgBrightness: Number(e.target.value) }))
                }
                className="w-full accent-[var(--zapp-primary)]"
              />
            </label>

            {/* Quality Setting */}
            <div className="space-y-1.5 pt-1">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold">Quality</span>
                <span className="text-[11px] text-[var(--zapp-muted)]">
                  Auto scales 3D &amp; falls back smoothly
                </span>
              </div>
              <div className="grid grid-cols-4 gap-2">
                {(['auto', 'low', 'medium', 'high'] as RealityQualitySetting[]).map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => commitChange((prev) => ({ ...prev, quality: q }))}
                    className={`min-h-[44px] rounded-xl text-xs font-semibold capitalize transition-all ${
                      activeSettings.quality === q ? 'zapp-btn-primary' : 'zapp-btn-secondary'
                    }`}
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Phase 3: Vlog Mode (Camera Movement & Perspective Tracking) */}
          <div className="p-3.5 rounded-2xl bg-[var(--zapp-surface)] border border-[var(--zapp-border)] space-y-3.5">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-bold inline-flex items-center gap-1.5">
                  <Move3d className="w-4 h-4 zapp-icon-accent shrink-0" />
                  <span>Vlog Mode</span>
                </p>
                <p className="text-[11px] text-[var(--zapp-muted)] mt-0.5">
                  Perspective-aware camera &amp; sensor tracking
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={activeSettings.vlog.enabled}
                onClick={() =>
                  commitChange((prev) => ({
                    ...prev,
                    vlog: clampVlogSettings({ ...prev.vlog, enabled: !prev.vlog.enabled }),
                  }))
                }
                className={`min-h-[44px] px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-all ${
                  activeSettings.vlog.enabled ? 'zapp-btn-primary' : 'zapp-btn-secondary'
                }`}
              >
                <span>{activeSettings.vlog.enabled ? 'Tracking On' : 'Tracking Off'}</span>
              </button>
            </div>

            {activeSettings.vlog.enabled && (
              <>
                <label className="block space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold">Tracking Sensitivity</span>
                    <span className="font-mono tabular-nums text-[var(--zapp-muted)]">
                      {activeSettings.vlog.sensitivity}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={20}
                    max={150}
                    step={5}
                    value={activeSettings.vlog.sensitivity}
                    onChange={(e) =>
                      commitChange((prev) => ({
                        ...prev,
                        vlog: clampVlogSettings({
                          ...prev.vlog,
                          sensitivity: Number(e.target.value),
                        }),
                      }))
                    }
                    className="w-full accent-[var(--zapp-primary)]"
                  />
                </label>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    role="switch"
                    aria-checked={activeSettings.vlog.smoothMovement}
                    onClick={() =>
                      commitChange((prev) => ({
                        ...prev,
                        vlog: clampVlogSettings({
                          ...prev.vlog,
                          smoothMovement: !prev.vlog.smoothMovement,
                        }),
                      }))
                    }
                    className={`min-h-[44px] px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-all ${
                      activeSettings.vlog.smoothMovement ? 'zapp-btn-primary' : 'zapp-btn-secondary'
                    }`}
                  >
                    <span>
                      {activeSettings.vlog.smoothMovement ? 'Smooth Movement: On' : 'Smooth Movement: Off'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={handleResetVlogView}
                    className="zapp-btn-secondary min-h-[44px] px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Compass className="w-3.5 h-3.5" />
                    <span>{vlogCenteredNotice ? 'View Centered' : 'Reset View'}</span>
                  </button>

                  {stats.vlogStatus?.permissionState === 'prompt' && onRequestVlogPermission && (
                    <button
                      type="button"
                      disabled={vlogPermissionBusy}
                      onClick={() => void handleRequestVlogSensors()}
                      className="zapp-btn-primary min-h-[44px] px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50"
                    >
                      <MonitorSmartphone className="w-3.5 h-3.5" />
                      <span>{vlogPermissionBusy ? 'Requesting...' : 'Allow Sensors'}</span>
                    </button>
                  )}
                </div>
              </>
            )}

            <p className="text-[11px] leading-relaxed text-[var(--zapp-muted)]">
              {vlogCapabilityText}
            </p>
          </div>
            </>
          )}
        </div>

        {/* Bottom Sticky Bar */}
        <div className="px-4 sm:px-6 py-3 border-t border-[var(--zapp-border)] bg-[var(--zapp-surface)] flex items-center justify-between gap-3 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="zapp-btn-secondary min-h-[44px] px-4 rounded-xl text-xs font-semibold"
          >
            Back to Call
          </button>

          {previewBeforeApply ? (
            <button
              type="button"
              onClick={handleApplyDraft}
              disabled={!hasPendingChanges}
              className="zapp-btn-primary min-h-[44px] px-5 rounded-xl text-xs font-semibold disabled:opacity-45 inline-flex items-center gap-1.5"
            >
              <Check className="w-4 h-4" />
              <span>
                {draft.mode === 'world3d'
                  ? hasPendingChanges
                    ? 'Apply World'
                    : 'World Applied'
                  : hasPendingChanges
                    ? 'Apply to Call'
                    : 'Applied'}
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                onApplySettings(activeSettings);
                onClose();
              }}
              className="zapp-btn-primary min-h-[44px] px-5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Check className="w-4 h-4" />
              <span>{activeSettings.mode === 'world3d' ? 'Apply World' : 'Done'}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
