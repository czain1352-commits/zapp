export const REALITY_CATEGORIES = [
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

export type RealityCategory = (typeof REALITY_CATEGORIES)[number];

export type RealityMode = 'normal' | 'blur' | 'replace' | 'animated' | 'custom' | 'world3d';

export type RealityQualitySetting = 'auto' | 'low' | 'medium' | 'high';
export type ResolvedQualityTier = 'low' | 'medium' | 'high';

export interface SceneLightingProfile {
  /** Ambient RGB tint blended softly into foreground subject edges & skin highlights */
  r: number;
  g: number;
  b: number;
  /** Default tint strength 0..1 */
  strength: number;
  /** Subtle contrast boost 1.0..1.12 */
  contrast: number;
}

export interface RealityBackgroundPreset {
  id: string;
  name: string;
  category: RealityCategory;
  accentHex: string;
  lighting: SceneLightingProfile;
}

export interface World3dCameraPose {
  /** Horizontal orbit angle in degrees (-180..180) */
  yaw: number;
  /** Vertical tilt in degrees (-14..38) */
  pitch: number;
  /** Distance multiplier (0.7..1.65) */
  zoom: number;
}

export interface World3dPreset {
  id: string;
  name: string;
  subtitle: string;
  category: RealityCategory;
  accentHex: string;
  lighting: SceneLightingProfile;
  /** Phase 1 2D fallback preset if WebGL2 fails or device drops below minimum 3D FPS */
  fallbackPresetId: string;
  /** Key environmental animations active in this world */
  animations: string[];
  defaultCamera: World3dCameraPose;
}

export interface WorldAssetCacheEntry {
  worldId: string;
  version: number;
  sizeBytes: number;
  textureCount: number;
  cachedAt: number;
}

export type VlogCapabilityKind = 'hybrid' | 'sensors-3dof' | 'optical-2dof' | 'unavailable';

export interface VlogSettings {
  enabled: boolean;
  smoothMovement: boolean;
  /** Tracking sensitivity percentage (20..150) */
  sensitivity: number;
}

export interface VlogTrackingOffset {
  /** Perspective yaw offset in degrees (-28..28) */
  yawDeg: number;
  /** Perspective pitch offset in degrees (-16..16) */
  pitchDeg: number;
  /** Gentle horizon roll tilt in degrees (-3.5..3.5) */
  rollDeg: number;
  /** Normalized horizontal parallax shift (-1..1) */
  panX: number;
  /** Normalized vertical parallax shift (-1..1) */
  panY: number;
}

export interface VlogRuntimeStatus {
  capability: VlogCapabilityKind;
  permissionState: 'granted' | 'prompt' | 'denied' | 'not-needed';
  is6DofSupported: false;
  thermalThrottled: boolean;
  note: string;
}

export type ArObjectId =
  | 'ar_virtual_plants'
  | 'ar_flying_birds'
  | 'ar_butterflies'
  | 'ar_decorative_lights'
  | 'ar_floating_particles'
  | 'ar_env_lantern'
  | 'ar_water_petals'
  | 'ar_3d_ring';

export type ArCategory =
  | 'Virtual Plants'
  | 'Flying Birds'
  | 'Butterflies'
  | 'Decorative Lights'
  | 'Floating Particles'
  | 'Environmental Objects'
  | 'Water & Nature'
  | '3D Decorations';

export type ArPlacementLayer = 'behind' | 'front';

export type ArTrackingMode =
  | 'world-3d-anchored'
  | 'occlusion-3d-overlay'
  | 'screen-space-3d'
  | 'screen-space-2d';

export interface ArObjectMetadata {
  id: ArObjectId;
  name: string;
  category: ArCategory;
  accentHex: string;
  description: string;
  defaultLayer: ArPlacementLayer;
  defaultX: number;
  defaultY: number;
  defaultScale: number;
  defaultRotationDeg: number;
  rotatable: boolean;
}

export interface ArObjectState {
  enabled: boolean;
  /** Horizontal stage offset (-100..100) */
  x: number;
  /** Vertical stage offset (-60..60) */
  y: number;
  /** Object size percentage (50..180) */
  scale: number;
  /** Horizontal yaw rotation in degrees (-180..180) */
  rotationDeg: number;
  /** Whether object composites behind segmented speaker or in front */
  layer: ArPlacementLayer;
}

export interface ArSettings {
  /** Global effect intensity percentage (20..150) */
  intensity: number;
  objects: Record<ArObjectId, ArObjectState>;
}

export interface ArRuntimeStatus {
  trackingMode: ArTrackingMode;
  activeCount: number;
  renderedCount: number;
  webXrSupported: boolean;
  webgl3dSupported: boolean;
  reducedForPerformance: boolean;
  note: string;
}

export const AR_OBJECTS_META: ArObjectMetadata[] = [
  {
    id: 'ar_virtual_plants',
    name: 'Monstera Planter',
    category: 'Virtual Plants',
    accentHex: '#22c55e',
    description: 'Potted tropical foliage swaying beside you',
    defaultLayer: 'behind',
    defaultX: -62,
    defaultY: -22,
    defaultScale: 100,
    defaultRotationDeg: 18,
    rotatable: true,
  },
  {
    id: 'ar_flying_birds',
    name: 'Songbird Flock',
    category: 'Flying Birds',
    accentHex: '#38bdf8',
    description: 'Gliding 3D birds circling in open air',
    defaultLayer: 'behind',
    defaultX: 25,
    defaultY: 28,
    defaultScale: 100,
    defaultRotationDeg: 0,
    rotatable: true,
  },
  {
    id: 'ar_butterflies',
    name: 'Morpho Butterflies',
    category: 'Butterflies',
    accentHex: '#2dd4bf',
    description: 'Fluttering iridescent butterflies in motion',
    defaultLayer: 'front',
    defaultX: -38,
    defaultY: 16,
    defaultScale: 100,
    defaultRotationDeg: 0,
    rotatable: false,
  },
  {
    id: 'ar_decorative_lights',
    name: 'Warm String Lights',
    category: 'Decorative Lights',
    accentHex: '#fbbf24',
    description: 'Suspended warm amber bistro lights',
    defaultLayer: 'behind',
    defaultX: 0,
    defaultY: 42,
    defaultScale: 100,
    defaultRotationDeg: 0,
    rotatable: true,
  },
  {
    id: 'ar_floating_particles',
    name: 'Golden Fireflies',
    category: 'Floating Particles',
    accentHex: '#fde047',
    description: 'Soft ambient fireflies & sunlit motes',
    defaultLayer: 'front',
    defaultX: 0,
    defaultY: 0,
    defaultScale: 100,
    defaultRotationDeg: 0,
    rotatable: false,
  },
  {
    id: 'ar_env_lantern',
    name: 'Brass Terrarium',
    category: 'Environmental Objects',
    accentHex: '#f59e0b',
    description: 'Glass & brass lantern with botanical core',
    defaultLayer: 'behind',
    defaultX: 60,
    defaultY: -18,
    defaultScale: 100,
    defaultRotationDeg: -20,
    rotatable: true,
  },
  {
    id: 'ar_water_petals',
    name: 'Petals & Mist',
    category: 'Water & Nature',
    accentHex: '#f472b6',
    description: 'Drifting blossom petals & shimmering water mist',
    defaultLayer: 'front',
    defaultX: 12,
    defaultY: 10,
    defaultScale: 100,
    defaultRotationDeg: 0,
    rotatable: false,
  },
  {
    id: 'ar_3d_ring',
    name: 'Aurora Sculpture',
    category: '3D Decorations',
    accentHex: '#a78bfa',
    description: 'Brushed metallic 3D orbital halo backdrop',
    defaultLayer: 'behind',
    defaultX: 0,
    defaultY: 6,
    defaultScale: 100,
    defaultRotationDeg: 0,
    rotatable: true,
  },
];

export function createDefaultArObjects(): Record<ArObjectId, ArObjectState> {
  const map = {} as Record<ArObjectId, ArObjectState>;
  for (const meta of AR_OBJECTS_META) {
    map[meta.id] = {
      enabled: false,
      x: meta.defaultX,
      y: meta.defaultY,
      scale: meta.defaultScale,
      rotationDeg: meta.defaultRotationDeg,
      layer: meta.defaultLayer,
    };
  }
  return map;
}

export function createDefaultArSettings(): ArSettings {
  return {
    intensity: 90,
    objects: createDefaultArObjects(),
  };
}

export const DEFAULT_AR_SETTINGS: ArSettings = createDefaultArSettings();

export interface RealitySettings {
  mode: RealityMode;
  presetId: string;
  world3dId: string;
  world3dCamera: World3dCameraPose;
  vlog: VlogSettings;
  ar: ArSettings;
  blurAmount: number;
  naturalLighting: number;
  bgBrightness: number;
  customImageDataUrl: string | null;
  customImageName: string;
  quality: RealityQualitySetting;
}

export interface QualityProfile {
  tier: ResolvedQualityTier;
  maxWidth: number;
  maxHeight: number;
  targetFps: number;
  /** Run AI segmentation every N rendered frames (reuses smoothed mask between frames) */
  segmentInterval: number;
  featherPx: number;
  /** WebGL 3D render scaling & shadow flags */
  maxDpr: number;
  enableShadows: boolean;
  shadowMapSize: number;
}

export type RealityEngineStatus = 'idle' | 'loading' | 'ready' | 'fallback' | 'unsupported';
export type RealityRendererBackend = '2d' | 'webgl3d' | 'fallback-2d';

export interface RealityRuntimeStats {
  status: RealityEngineStatus;
  resolvedQuality: ResolvedQualityTier;
  fps: number;
  processMs: number;
  rendererBackend?: RealityRendererBackend;
  fallbackReason?: string;
  vlogStatus?: VlogRuntimeStatus;
  arStatus?: ArRuntimeStatus;
  message?: string;
}

export const DEFAULT_WORLD3D_CAMERA: World3dCameraPose = {
  yaw: 0,
  pitch: 8,
  zoom: 1,
};

export const DEFAULT_VLOG_SETTINGS: VlogSettings = {
  enabled: false,
  smoothMovement: true,
  sensitivity: 80,
};

export const ZERO_VLOG_OFFSET: VlogTrackingOffset = {
  yawDeg: 0,
  pitchDeg: 0,
  rollDeg: 0,
  panX: 0,
  panY: 0,
};

export const DEFAULT_REALITY_SETTINGS: RealitySettings = {
  mode: 'normal',
  presetId: 'nature_golden_meadow',
  world3dId: 'world3d_tropical_forest',
  world3dCamera: { ...DEFAULT_WORLD3D_CAMERA },
  vlog: { ...DEFAULT_VLOG_SETTINGS },
  ar: createDefaultArSettings(),
  blurAmount: 14,
  naturalLighting: 55,
  bgBrightness: 100,
  customImageDataUrl: null,
  customImageName: '',
  quality: 'auto',
};

export const QUALITY_PROFILES: Record<ResolvedQualityTier, QualityProfile> = {
  low: {
    tier: 'low',
    maxWidth: 480,
    maxHeight: 270,
    targetFps: 18,
    segmentInterval: 2,
    featherPx: 1.5,
    maxDpr: 1,
    enableShadows: false,
    shadowMapSize: 512,
  },
  medium: {
    tier: 'medium',
    maxWidth: 640,
    maxHeight: 360,
    targetFps: 24,
    segmentInterval: 1,
    featherPx: 2,
    maxDpr: 1.25,
    enableShadows: true,
    shadowMapSize: 1024,
  },
  high: {
    tier: 'high',
    maxWidth: 960,
    maxHeight: 540,
    targetFps: 30,
    segmentInterval: 1,
    featherPx: 2.5,
    maxDpr: 1.5,
    enableShadows: true,
    shadowMapSize: 1024,
  },
};

export function clampNumber(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

export function clampWorld3dCamera(pose?: Partial<World3dCameraPose> | null): World3dCameraPose {
  const rawYaw = typeof pose?.yaw === 'number' && Number.isFinite(pose.yaw) ? pose.yaw : 0;
  // Normalize yaw into [-180, 180]
  const wrappedYaw = ((((rawYaw + 180) % 360) + 360) % 360) - 180;
  return {
    yaw: Math.round(wrappedYaw * 10) / 10,
    pitch: Math.round(clampNumber(pose?.pitch ?? 8, -14, 38) * 10) / 10,
    zoom: Math.round(clampNumber(pose?.zoom ?? 1, 0.7, 1.65) * 100) / 100,
  };
}

export function clampVlogSettings(vlog?: Partial<VlogSettings> | null): VlogSettings {
  return {
    enabled: Boolean(vlog?.enabled),
    smoothMovement: vlog?.smoothMovement ?? true,
    sensitivity: Math.round(clampNumber(vlog?.sensitivity ?? 80, 20, 150)),
  };
}

export function clampVlogOffset(offset?: Partial<VlogTrackingOffset> | null): VlogTrackingOffset {
  return {
    yawDeg: clampNumber(offset?.yawDeg ?? 0, -28, 28),
    pitchDeg: clampNumber(offset?.pitchDeg ?? 0, -16, 16),
    rollDeg: clampNumber(offset?.rollDeg ?? 0, -3.5, 3.5),
    panX: clampNumber(offset?.panX ?? 0, -1, 1),
    panY: clampNumber(offset?.panY ?? 0, -1, 1),
  };
}

export function clampArObjectState(
  id: ArObjectId,
  raw?: Partial<ArObjectState> | null,
): ArObjectState {
  const meta = AR_OBJECTS_META.find((m) => m.id === id) || AR_OBJECTS_META[0];
  const rawYaw = typeof raw?.rotationDeg === 'number' && Number.isFinite(raw.rotationDeg)
    ? raw.rotationDeg
    : meta.defaultRotationDeg;
  const wrappedYaw = ((((rawYaw + 180) % 360) + 360) % 360) - 180;
  return {
    enabled: Boolean(raw?.enabled),
    x: Math.round(clampNumber(raw?.x ?? meta.defaultX, -100, 100)),
    y: Math.round(clampNumber(raw?.y ?? meta.defaultY, -60, 60)),
    scale: Math.round(clampNumber(raw?.scale ?? meta.defaultScale, 50, 180)),
    rotationDeg: Math.round(wrappedYaw),
    layer: raw?.layer === 'front' || raw?.layer === 'behind' ? raw.layer : meta.defaultLayer,
  };
}

export function clampArSettings(ar?: Partial<ArSettings> | null): ArSettings {
  const objects = {} as Record<ArObjectId, ArObjectState>;
  for (const meta of AR_OBJECTS_META) {
    objects[meta.id] = clampArObjectState(meta.id, ar?.objects?.[meta.id]);
  }
  return {
    intensity: Math.round(clampNumber(ar?.intensity ?? DEFAULT_AR_SETTINGS.intensity, 20, 150)),
    objects,
  };
}

export function countActiveArObjects(ar?: ArSettings | null): number {
  if (!ar) return 0;
  let count = 0;
  for (const meta of AR_OBJECTS_META) {
    if (ar.objects[meta.id]?.enabled) count += 1;
  }
  return count;
}

export function hasActiveArEffects(ar?: ArSettings | null): boolean {
  return countActiveArObjects(ar) > 0;
}

export function evaluateArObjectBudget(
  quality: ResolvedQualityTier,
  thermalThrottled: boolean,
): number {
  const base = quality === 'low' ? 3 : quality === 'medium' ? 5 : 8;
  return thermalThrottled ? Math.min(base, 3) : base;
}

export function areArSettingsEqual(a: ArSettings, b: ArSettings): boolean {
  const ca = clampArSettings(a);
  const cb = clampArSettings(b);
  if (ca.intensity !== cb.intensity) return false;
  for (const meta of AR_OBJECTS_META) {
    const oa = ca.objects[meta.id];
    const ob = cb.objects[meta.id];
    if (
      oa.enabled !== ob.enabled ||
      oa.x !== ob.x ||
      oa.y !== ob.y ||
      oa.scale !== ob.scale ||
      oa.rotationDeg !== ob.rotationDeg ||
      oa.layer !== ob.layer
    ) {
      return false;
    }
  }
  return true;
}

export function clampRealitySettings(settings: RealitySettings): RealitySettings {
  return {
    ...settings,
    world3dId: settings.world3dId || DEFAULT_REALITY_SETTINGS.world3dId,
    world3dCamera: clampWorld3dCamera(settings.world3dCamera),
    vlog: clampVlogSettings(settings.vlog),
    ar: clampArSettings(settings.ar),
    blurAmount: Math.round(clampNumber(settings.blurAmount, 2, 28)),
    naturalLighting: Math.round(clampNumber(settings.naturalLighting, 0, 100)),
    bgBrightness: Math.round(clampNumber(settings.bgBrightness, 50, 150)),
  };
}

export function isAndroidUserAgent(userAgent?: string): boolean {
  const ua = userAgent ?? (typeof navigator !== 'undefined' ? navigator.userAgent : '');
  return /Android/i.test(ua);
}

/**
 * Evaluates whether the device is meeting its frame budget and adjusts
 * effective quality tier cleanly for smooth video calling without audio glitches.
 */
export function evaluateAdaptiveQuality(params: {
  configured: RealityQualitySetting;
  currentResolved: ResolvedQualityTier;
  avgProcessMs: number;
  hardwareConcurrency?: number;
  isAndroid?: boolean;
  is3dActive?: boolean;
}): ResolvedQualityTier {
  if (params.configured !== 'auto') {
    return params.configured;
  }

  const cores = params.hardwareConcurrency ?? 4;
  const android = params.isAndroid ?? isAndroidUserAgent();

  // Initial baseline if no timing collected yet
  if (params.avgProcessMs <= 0) {
    if (cores <= 2) return 'low';
    if (android || cores <= 4 || params.is3dActive) return 'medium';
    return 'high';
  }

  const severeThresholdMs = params.is3dActive ? 42 : 44;
  const stepDownThresholdMs = params.is3dActive ? 26 : 28;
  const upgradeHighMs = params.is3dActive ? 13 : 16;

  // Step down quickly if inference + 3D compositing is struggling
  if (params.avgProcessMs > severeThresholdMs) {
    return 'low';
  }
  if (params.avgProcessMs > stepDownThresholdMs) {
    return params.currentResolved === 'high' ? 'medium' : params.currentResolved;
  }
  // Step back up cautiously when headroom is plentiful
  if (params.avgProcessMs < upgradeHighMs && cores >= 4 && (!android || !params.is3dActive || cores >= 6)) {
    return 'high';
  }
  if (params.avgProcessMs < 20 && params.currentResolved === 'low') {
    return 'medium';
  }
  return params.currentResolved;
}

export function areRealitySettingsEqual(a: RealitySettings, b: RealitySettings): boolean {
  const camA = clampWorld3dCamera(a.world3dCamera);
  const camB = clampWorld3dCamera(b.world3dCamera);
  const vlogA = clampVlogSettings(a.vlog);
  const vlogB = clampVlogSettings(b.vlog);
  return (
    a.mode === b.mode &&
    a.presetId === b.presetId &&
    a.world3dId === b.world3dId &&
    camA.yaw === camB.yaw &&
    camA.pitch === camB.pitch &&
    camA.zoom === camB.zoom &&
    vlogA.enabled === vlogB.enabled &&
    vlogA.smoothMovement === vlogB.smoothMovement &&
    vlogA.sensitivity === vlogB.sensitivity &&
    areArSettingsEqual(a.ar, b.ar) &&
    a.blurAmount === b.blurAmount &&
    a.naturalLighting === b.naturalLighting &&
    a.bgBrightness === b.bgBrightness &&
    a.customImageDataUrl === b.customImageDataUrl &&
    a.quality === b.quality
  );
}
