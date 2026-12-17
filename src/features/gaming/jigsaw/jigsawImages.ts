import { JigsawDifficultyId } from '../../../models/types';
import { mulberry32 } from './jigsawEngine';

export const JIGSAW_STUDIO_HERO_URL = new URL(
  '../../../assets/images/nature_backdrop_peaks_1797527940652.jpg',
  import.meta.url,
).href;

const STUDIO_PUZZLE_ASSETS = {
  nature_alpine_lake: new URL(
    '../../../assets/images/nature_alpine_lake_1797527941693.jpg',
    import.meta.url,
  ).href,
  nature_forest_waterfall: new URL(
    '../../../assets/images/nature_forest_waterfall_1797527942470.jpg',
    import.meta.url,
  ).href,
  nature_autumn_valley: new URL(
    '../../../assets/images/nature_autumn_valley_1797527943433.jpg',
    import.meta.url,
  ).href,
  nature_coastal_beach: new URL(
    '../../../assets/images/nature_coastal_beach_1797527945022.jpg',
    import.meta.url,
  ).href,
  nature_misty_forest: new URL(
    '../../../assets/images/nature_misty_forest_1797527944839.jpg',
    import.meta.url,
  ).href,
  nature_sunrise_peaks: JIGSAW_STUDIO_HERO_URL,
  wildlife_snow_leopard: new URL(
    '../../../assets/images/puzzle_wildlife_leopard_1797526806126.jpg',
    import.meta.url,
  ).href,
  islamic_alhambra_courtyard: new URL(
    '../../../assets/images/puzzle_islamic_courtyard_1797526806914.jpg',
    import.meta.url,
  ).href,
  vehicles_alpine_express: new URL(
    '../../../assets/images/puzzle_vehicles_train_1797526806948.jpg',
    import.meta.url,
  ).href,
  geometric_royal_mandala: new URL(
    '../../../assets/images/puzzle_geometric_mosaic_1797526808338.jpg',
    import.meta.url,
  ).href,
  space_ringed_cosmos: new URL(
    '../../../assets/images/puzzle_space_cosmos_1797526811034.jpg',
    import.meta.url,
  ).href,
} as const;

export type JigsawImageCategoryId =
  | 'wildlife'
  | 'nature'
  | 'landscapes'
  | 'architecture'
  | 'space'
  | 'vehicles'
  | 'animals'
  | 'islamic'
  | 'geometric';

export interface JigsawImageCategory {
  id: JigsawImageCategoryId;
  label: string;
}

export interface JigsawBuiltinImage {
  id: string;
  categoryId: JigsawImageCategoryId;
  title: string;
  subtitle: string;
  palette: [string, string, string];
  assetUrl?: string;
  recommendedDifficulty?: JigsawDifficultyId;
  collection?: string;
  featured?: boolean;
  /** True for authentic photorealistic nature photography shown in Nature Puzzle Studio */
  natureStudio?: boolean;
  /** Short nature label (Mountains, Waterfalls, Valleys, Beaches, Forests, Wildlife, Lakes) */
  natureTag?: string;
}

export const JIGSAW_IMAGE_CATEGORIES: readonly JigsawImageCategory[] = [
  { id: 'wildlife', label: 'Wildlife' },
  { id: 'nature', label: 'Nature' },
  { id: 'landscapes', label: 'Landscapes' },
  { id: 'architecture', label: 'Architecture' },
  { id: 'space', label: 'Space' },
  { id: 'vehicles', label: 'Vehicles' },
  { id: 'animals', label: 'Animals' },
  { id: 'islamic', label: 'Islamic Architecture' },
  { id: 'geometric', label: 'Geometric Art' },
] as const;

export const JIGSAW_BUILTIN_IMAGES: readonly JigsawBuiltinImage[] = [
  // Primary Nature Puzzle Studio Photorealistic Collection (7 authentic high-res photographs)
  {
    id: 'nature_alpine_lake',
    categoryId: 'landscapes',
    title: 'Dolomite Mirror Lake',
    subtitle: 'Emerald mountain lake and limestone peaks',
    palette: ['#0f2e2b', '#15803d', '#bae6fd'],
    assetUrl: STUDIO_PUZZLE_ASSETS.nature_alpine_lake,
    recommendedDifficulty: 'normal',
    collection: 'Nature Studio',
    featured: true,
    natureStudio: true,
    natureTag: 'Mountains & Lakes',
  },
  {
    id: 'nature_forest_waterfall',
    categoryId: 'nature',
    title: 'Rainforest Cascade Falls',
    subtitle: 'Multi-tiered waterfall in mossy basalt canyon',
    palette: ['#064e3b', '#15803d', '#d1fae5'],
    assetUrl: STUDIO_PUZZLE_ASSETS.nature_forest_waterfall,
    recommendedDifficulty: 'normal',
    collection: 'Nature Studio',
    featured: true,
    natureStudio: true,
    natureTag: 'Waterfalls',
  },
  {
    id: 'nature_autumn_valley',
    categoryId: 'landscapes',
    title: 'Autumn River Valley',
    subtitle: 'Winding alpine river through golden aspens',
    palette: ['#78350f', '#d97706', '#0284c7'],
    assetUrl: STUDIO_PUZZLE_ASSETS.nature_autumn_valley,
    recommendedDifficulty: 'medium',
    collection: 'Nature Studio',
    featured: true,
    natureStudio: true,
    natureTag: 'Valleys & Rivers',
  },
  {
    id: 'nature_coastal_beach',
    categoryId: 'landscapes',
    title: 'Turquoise Cliff Cove',
    subtitle: 'Golden sandy cove and Atlantic sea stacks',
    palette: ['#0c4a6e', '#0ea5e9', '#d97706'],
    assetUrl: STUDIO_PUZZLE_ASSETS.nature_coastal_beach,
    recommendedDifficulty: 'normal',
    collection: 'Nature Studio',
    featured: true,
    natureStudio: true,
    natureTag: 'Beaches',
  },
  {
    id: 'nature_misty_forest',
    categoryId: 'nature',
    title: 'Ancient Redwood Stream',
    subtitle: 'Morning sunlight through old-growth forest',
    palette: ['#14532d', '#3f6212', '#fde68a'],
    assetUrl: STUDIO_PUZZLE_ASSETS.nature_misty_forest,
    recommendedDifficulty: 'medium',
    collection: 'Nature Studio',
    featured: true,
    natureStudio: true,
    natureTag: 'Forests',
  },
  {
    id: 'nature_sunrise_peaks',
    categoryId: 'landscapes',
    title: 'Alpine Sunrise Peaks',
    subtitle: 'Snow-dusted peaks reflected at dawn',
    palette: ['#0f172a', '#0f766e', '#f59e0b'],
    assetUrl: STUDIO_PUZZLE_ASSETS.nature_sunrise_peaks,
    recommendedDifficulty: 'hard',
    collection: 'Nature Studio',
    featured: true,
    natureStudio: true,
    natureTag: 'Mountains',
  },
  {
    id: 'wildlife_snow_leopard',
    categoryId: 'wildlife',
    title: 'Himalayan Snow Leopard',
    subtitle: 'Alpine wildlife on a misty granite ridge',
    palette: ['#44403c', '#d97706', '#fef3c7'],
    assetUrl: STUDIO_PUZZLE_ASSETS.wildlife_snow_leopard,
    recommendedDifficulty: 'medium',
    collection: 'Nature Studio',
    featured: true,
    natureStudio: true,
    natureTag: 'Wildlife',
  },

  // Legacy & Extended Built-in Catalog (preserved for 100% compatibility with existing matches & saved data)
  {
    id: 'islamic_alhambra_courtyard',
    categoryId: 'islamic',
    title: 'Alhambra Golden Courtyard',
    subtitle: 'Carved horseshoe arches, zellige tiles & marble reflection pool',
    palette: ['#78350f', '#0d9488', '#fde68a'],
    assetUrl: STUDIO_PUZZLE_ASSETS.islamic_alhambra_courtyard,
    recommendedDifficulty: 'hard',
    collection: 'World Heritage',
  },
  {
    id: 'vehicles_alpine_express',
    categoryId: 'vehicles',
    title: 'Alpine Viaduct Express',
    subtitle: 'Vintage steam locomotive crossing mountain stone arches',
    palette: ['#14532d', '#f59e0b', '#fef08a'],
    assetUrl: STUDIO_PUZZLE_ASSETS.vehicles_alpine_express,
    recommendedDifficulty: 'normal',
    collection: 'Classic Voyages',
  },
  {
    id: 'geometric_royal_mandala',
    categoryId: 'geometric',
    title: 'Royal Sapphire Mandala',
    subtitle: 'Inlaid gold leaf, cobalt enamel & turquoise star tessellation',
    palette: ['#1e1b4b', '#06b6d4', '#eab308'],
    assetUrl: STUDIO_PUZZLE_ASSETS.geometric_royal_mandala,
    recommendedDifficulty: 'expert',
    collection: 'World Heritage',
  },
  {
    id: 'space_ringed_cosmos',
    categoryId: 'space',
    title: 'Ringed Cosmic Horizon',
    subtitle: 'Luminous nebula framing a ringed gas giant',
    palette: ['#020617', '#06b6d4', '#f59e0b'],
    assetUrl: STUDIO_PUZZLE_ASSETS.space_ringed_cosmos,
    recommendedDifficulty: 'medium',
    collection: 'Deep Cosmos',
  },
  {
    id: 'wildlife_arctic_wolf',
    categoryId: 'wildlife',
    title: 'Silver Pine Ridge',
    subtitle: 'Timber wolf overlooking a snowy evergreen valley',
    palette: ['#0f172a', '#38bdf8', '#e2e8f0'],
    assetUrl: STUDIO_PUZZLE_ASSETS.wildlife_snow_leopard,
    recommendedDifficulty: 'normal',
    collection: 'Wild Horizons',
  },
  {
    id: 'vehicles_sunset_schooner',
    categoryId: 'vehicles',
    title: 'Golden Horizon Schooner',
    subtitle: 'Tall-masted wooden sailing vessel gliding across amber seas',
    palette: ['#1e3a8a', '#f97316', '#fde047'],
    recommendedDifficulty: 'normal',
    collection: 'Classic Voyages',
  },
  {
    id: 'nature_emerald_falls',
    categoryId: 'nature',
    title: 'Emerald Cascade Falls',
    subtitle: 'Sunlit rainforest waterfall & mossy boulders',
    palette: ['#065f46', '#10b981', '#fbbf24'],
    assetUrl: STUDIO_PUZZLE_ASSETS.nature_forest_waterfall,
    recommendedDifficulty: 'easy',
    collection: 'Living Earth',
  },
  {
    id: 'nature_autumn_mirror',
    categoryId: 'nature',
    title: 'Autumn Mirror Lake',
    subtitle: 'Golden autumn valley reflected on calm mountain water',
    palette: ['#9a3412', '#f97316', '#38bdf8'],
    assetUrl: STUDIO_PUZZLE_ASSETS.nature_autumn_valley,
    recommendedDifficulty: 'normal',
    collection: 'Living Earth',
  },
  {
    id: 'animals_savanna_pride',
    categoryId: 'animals',
    title: 'Golden Savanna Dusk',
    subtitle: 'Acacia silhouettes, elephants & soaring cranes at sunset',
    palette: ['#7c2d12', '#f59e0b', '#fde047'],
    recommendedDifficulty: 'easy',
    collection: 'Wild Horizons',
  },
  {
    id: 'animals_coral_reef',
    categoryId: 'animals',
    title: 'Azure Coral Sanctuary',
    subtitle: 'Sea turtles, tropical tangs & luminous coral garden',
    palette: ['#0c4a6e', '#06b6d4', '#fb7185'],
    recommendedDifficulty: 'normal',
    collection: 'Ocean Depths',
  },
  {
    id: 'arch_grand_canal',
    categoryId: 'architecture',
    title: 'Venetian Sunset Canal',
    subtitle: 'Terracotta palazzos, arched bridge & glowing lanterns',
    palette: ['#1e3a8a', '#f97316', '#fcd34d'],
    recommendedDifficulty: 'medium',
    collection: 'World Landmarks',
  },
  {
    id: 'arch_golden_span',
    categoryId: 'architecture',
    title: 'Harbor Suspension Bridge',
    subtitle: 'Crimson steel towers rising above golden-hour bay',
    palette: ['#991b1b', '#fb923c', '#0284c7'],
    recommendedDifficulty: 'normal',
    collection: 'World Landmarks',
  },
  {
    id: 'land_aurora_peaks',
    categoryId: 'landscapes',
    title: 'Alpine Peaks Reflection',
    subtitle: 'Mountain ridges over calm glacial waters',
    palette: ['#0f172a', '#2dd4bf', '#a855f7'],
    assetUrl: STUDIO_PUZZLE_ASSETS.nature_alpine_lake,
    recommendedDifficulty: 'medium',
    collection: 'World Landmarks',
  },
  {
    id: 'land_sahara_dunes',
    categoryId: 'landscapes',
    title: 'Amber Desert Dunes',
    subtitle: 'Sculpted golden sand ridges under twilight indigo sky',
    palette: ['#451a03', '#ea580c', '#fde68a'],
    recommendedDifficulty: 'hard',
    collection: 'Living Earth',
  },
  {
    id: 'space_orion_nebula',
    categoryId: 'space',
    title: 'Orion Starlight Nebula',
    subtitle: 'Cosmic magenta dust pillars & glittering star clusters',
    palette: ['#090d24', '#c026d3', '#38bdf8'],
    recommendedDifficulty: 'hard',
    collection: 'Deep Cosmos',
  },
  {
    id: 'space_saturn_horizon',
    categoryId: 'space',
    title: 'Ringed Giant Horizon',
    subtitle: 'Icy planetary rings arching over a sunlit moonscape',
    palette: ['#020617', '#6366f1', '#fbbf24'],
    recommendedDifficulty: 'normal',
    collection: 'Deep Cosmos',
  },
  {
    id: 'islamic_blue_mosque',
    categoryId: 'islamic',
    title: 'Sapphire Domes at Dusk',
    subtitle: 'Cascading domes, slender minarets & crescent glow',
    palette: ['#172554', '#0ea5e9', '#f59e0b'],
    recommendedDifficulty: 'medium',
    collection: 'Sacred Heritage',
  },
  {
    id: 'islamic_zellige_star',
    categoryId: 'geometric',
    title: 'Andalusian Zellige Mosaic',
    subtitle: 'Eight-fold geometric star tessellation in cobalt & gold',
    palette: ['#1e1b4b', '#0d9488', '#eab308'],
    recommendedDifficulty: 'expert',
    collection: 'Sacred Heritage',
  },
] as const;

export const JIGSAW_NATURE_STUDIO_PHOTOS: readonly JigsawBuiltinImage[] =
  JIGSAW_BUILTIN_IMAGES.filter((img) => Boolean(img.natureStudio));

export const ALLOWED_UPLOAD_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export const MAX_UPLOAD_RAW_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_MULTIPLAYER_IMAGE_DATA_URL_LEN = 140_000;

export function getBuiltinImageById(imageId: string): JigsawBuiltinImage {
  return JIGSAW_BUILTIN_IMAGES.find((img) => img.id === imageId) || JIGSAW_BUILTIN_IMAGES[0];
}

export function validateUploadedImageMeta(file: {
  type: string;
  size: number;
  name?: string;
}): { ok: true } | { ok: false; error: string } {
  if (!ALLOWED_UPLOAD_MIME_TYPES.includes(file.type as (typeof ALLOWED_UPLOAD_MIME_TYPES)[number])) {
    return { ok: false, error: 'Please upload a JPG, PNG, or WebP image.' };
  }
  if (file.size <= 0) {
    return { ok: false, error: 'Selected image file is empty.' };
  }
  if (file.size > MAX_UPLOAD_RAW_BYTES) {
    return { ok: false, error: 'Image must be 5 MB or smaller.' };
  }
  return { ok: true };
}

/**
 * Validates, center-crops to 4:3, and compresses a user-uploaded image in the browser
 * so it can render cleanly on canvas and sync across multiplayer matches without external storage.
 */
export async function validateAndProcessUploadedImage(
  file: File,
  forMultiplayer = true,
): Promise<{ dataUrl: string; title: string }> {
  const check = validateUploadedImageMeta(file);
  if (!check.ok) {
    throw new Error(check.error);
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read the selected image file.'));
    reader.readAsDataURL(file);
  });

  const img = await loadImageFromDataUrl(rawDataUrl);
  const targetRatio = 4 / 3;
  const srcRatio = img.width / Math.max(1, img.height);
  let sx = 0;
  let sy = 0;
  let sw = img.width;
  let sh = img.height;

  if (srcRatio > targetRatio) {
    sw = img.height * targetRatio;
    sx = (img.width - sw) / 2;
  } else {
    sh = img.width / targetRatio;
    sy = (img.height - sh) / 2;
  }

  const maxChars = forMultiplayer ? MAX_MULTIPLAYER_IMAGE_DATA_URL_LEN : 900_000;
  const dimensionSteps = forMultiplayer
    ? [
        [720, 540, 0.82],
        [640, 480, 0.76],
        [560, 420, 0.72],
        [480, 360, 0.68],
      ]
    : [[1040, 780, 0.88]];

  let encoded = '';
  for (const [w, h, q] of dimensionSteps) {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable.');
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, w, h);
    encoded = canvas.toDataURL('image/jpeg', q);
    if (encoded.length <= maxChars) break;
  }

  if (!encoded || encoded.length > maxChars) {
    throw new Error('Image is too detailed to share in multiplayer. Try a simpler photo.');
  }

  const cleanTitle = (file.name || 'Custom Puzzle')
    .replace(/\.[^.]+$/, '')
    .replace(/[^a-zA-Z0-9 _-]/g, ' ')
    .trim()
    .slice(0, 60);

  return {
    dataUrl: encoded,
    title: cleanTitle || 'Custom Photo',
  };
}

export function loadImageFromDataUrl(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to decode puzzle image.'));
    img.src = src;
  });
}

// ---------------------------------------------------------------------------
// High-Resolution Procedural Canvas Artworks (12 Distinct Scenes across 6 Categories)
// ---------------------------------------------------------------------------

const thumbnailCache = new Map<string, string>();

export function getBuiltinThumbnailUrl(imageId: string): string {
  const builtin = JIGSAW_BUILTIN_IMAGES.find((img) => img.id === imageId);
  if (builtin?.assetUrl) return builtin.assetUrl;

  const existing = thumbnailCache.get(imageId);
  if (existing) return existing;
  if (typeof document === 'undefined') return '';
  const canvas = renderBuiltinArtworkToCanvas(imageId, 360, 270);
  const url = canvas.toDataURL('image/jpeg', 0.84);
  thumbnailCache.set(imageId, url);
  return url;
}

function drawCoverImageToCanvas(
  img: HTMLImageElement,
  width: number,
  height: number,
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const targetRatio = width / Math.max(1, height);
  const srcRatio = img.width / Math.max(1, img.height);
  let sx = 0;
  let sy = 0;
  let sw = img.width;
  let sh = img.height;

  if (srcRatio > targetRatio) {
    sw = img.height * targetRatio;
    sx = (img.width - sw) / 2;
  } else {
    sh = img.width / targetRatio;
    sy = (img.height - sh) / 2;
  }

  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, width, height);
  return canvas;
}

export async function renderPuzzleSourceToCanvas(params: {
  imageId: string;
  customImageDataUrl?: string;
  width?: number;
  height?: number;
}): Promise<HTMLCanvasElement> {
  const width = params.width ?? 1200;
  const height = params.height ?? 900;

  if (params.customImageDataUrl && params.customImageDataUrl.startsWith('data:image/')) {
    const img = await loadImageFromDataUrl(params.customImageDataUrl);
    return drawCoverImageToCanvas(img, width, height);
  }

  const builtin = JIGSAW_BUILTIN_IMAGES.find((i) => i.id === params.imageId);
  if (builtin?.assetUrl) {
    try {
      const img = await loadImageFromDataUrl(builtin.assetUrl);
      return drawCoverImageToCanvas(img, width, height);
    } catch {
      // Seamless fallback to procedural artwork if local asset decode ever fails
    }
  }

  return renderBuiltinArtworkToCanvas(params.imageId, width, height);
}

export function renderBuiltinArtworkToCanvas(
  imageId: string,
  width = 1200,
  height = 900,
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  ctx.save();
  ctx.scale(width / 1200, height / 900);

  switch (imageId) {
    case 'wildlife_arctic_wolf':
    case 'wildlife_snow_leopard':
      paintArcticWolf(ctx);
      break;
    case 'vehicles_sunset_schooner':
    case 'vehicles_alpine_express':
      paintSunsetSchooner(ctx);
      break;
    case 'nature_emerald_falls':
      paintEmeraldFalls(ctx);
      break;
    case 'nature_autumn_mirror':
      paintAutumnMirror(ctx);
      break;
    case 'animals_savanna_pride':
      paintSavannaDusk(ctx);
      break;
    case 'animals_coral_reef':
      paintCoralReef(ctx);
      break;
    case 'arch_grand_canal':
      paintVenetianCanal(ctx);
      break;
    case 'arch_golden_span':
      paintHarborBridge(ctx);
      break;
    case 'land_aurora_peaks':
      paintAuroraPeaks(ctx);
      break;
    case 'land_sahara_dunes':
      paintSaharaDunes(ctx);
      break;
    case 'space_orion_nebula':
    case 'space_ringed_cosmos':
      paintOrionNebula(ctx);
      break;
    case 'space_saturn_horizon':
      paintSaturnHorizon(ctx);
      break;
    case 'islamic_blue_mosque':
    case 'islamic_alhambra_courtyard':
      paintBlueMosque(ctx);
      break;
    case 'islamic_zellige_star':
    case 'geometric_royal_mandala':
      paintZelligeMosaic(ctx);
      break;
    default:
      paintEmeraldFalls(ctx);
      break;
  }

  ctx.restore();
  return canvas;
}

// --- 1. Nature: Emerald Cascade Falls ---
function paintEmeraldFalls(ctx: CanvasRenderingContext2D) {
  const sky = ctx.createLinearGradient(0, 0, 0, 420);
  sky.addColorStop(0, '#0ea5e9');
  sky.addColorStop(0.55, '#7dd3fc');
  sky.addColorStop(1, '#fef3c7');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 1200, 900);

  // Sunbeams
  const sun = ctx.createRadialGradient(880, 120, 20, 880, 120, 320);
  sun.addColorStop(0, 'rgba(254, 249, 195, 0.95)');
  sun.addColorStop(0.4, 'rgba(253, 224, 71, 0.38)');
  sun.addColorStop(1, 'rgba(253, 224, 71, 0)');
  ctx.fillStyle = sun;
  ctx.fillRect(0, 0, 1200, 600);

  // Distant misty ridge
  ctx.fillStyle = '#0f766e';
  ctx.beginPath();
  ctx.moveTo(0, 340);
  ctx.quadraticCurveTo(280, 160, 560, 290);
  ctx.quadraticCurveTo(880, 120, 1200, 270);
  ctx.lineTo(1200, 900);
  ctx.lineTo(0, 900);
  ctx.closePath();
  ctx.fill();

  // Left & Right Mossy Cliffs
  const drawCliff = (points: Array<[number, number]>, color: string) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(points[0][0], points[0][1]);
    for (let i = 1; i < points.length; i++) ctx.lineTo(points[i][0], points[i][1]);
    ctx.closePath();
    ctx.fill();
  };
  drawCliff([[0, 180], [450, 240], [430, 640], [0, 680]], '#14532d');
  drawCliff([[1200, 160], [720, 250], [740, 640], [1200, 690]], '#166534');

  // Waterfall plunge
  const fall = ctx.createLinearGradient(440, 240, 740, 660);
  fall.addColorStop(0, '#e0f2fe');
  fall.addColorStop(0.5, '#67e8f9');
  fall.addColorStop(1, '#cffafe');
  ctx.fillStyle = fall;
  ctx.fillRect(450, 240, 275, 420);

  // Vertical water streaks
  const rand = mulberry32(101);
  for (let i = 0; i < 42; i++) {
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(255,255,255,0.65)' : 'rgba(6,182,212,0.45)';
    ctx.lineWidth = 2 + rand() * 5;
    const x = 458 + rand() * 260;
    ctx.beginPath();
    ctx.moveTo(x, 245 + rand() * 50);
    ctx.lineTo(x + (rand() - 0.5) * 16, 650);
    ctx.stroke();
  }

  // Turquoise plunge pool
  const pool = ctx.createLinearGradient(0, 630, 0, 900);
  pool.addColorStop(0, '#0891b2');
  pool.addColorStop(0.45, '#0d9488');
  pool.addColorStop(1, '#042f2e');
  ctx.fillStyle = pool;
  ctx.fillRect(0, 635, 1200, 265);

  // Mist cloud at base
  for (let i = 0; i < 18; i++) {
    const mx = 420 + rand() * 360;
    const my = 620 + rand() * 55;
    const r = 35 + rand() * 55;
    const g = ctx.createRadialGradient(mx, my, 4, mx, my, r);
    g.addColorStop(0, 'rgba(255,255,255,0.65)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(mx, my, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Foliage clusters & tropical flowers for crisp puzzle landmarks
  const foliageColors = ['#059669', '#10b981', '#34d399', '#15803d', '#047857'];
  for (let i = 0; i < 65; i++) {
    const side = i % 2 === 0 ? rand() * 440 : 750 + rand() * 450;
    const fy = 120 + rand() * 520;
    ctx.fillStyle = foliageColors[i % foliageColors.length];
    ctx.beginPath();
    ctx.arc(side, fy, 22 + rand() * 42, 0, Math.PI * 2);
    ctx.fill();
  }

  // Foreground stepping stones & bright hibiscus blooms
  const stones = [[170, 770, 120, 60], [340, 825, 110, 50], [870, 790, 130, 62], [1050, 840, 115, 55]];
  for (const [sx, sy, rx, ry] of stones) {
    ctx.fillStyle = '#334155';
    ctx.beginPath();
    ctx.ellipse(sx, sy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#15803d';
    ctx.beginPath();
    ctx.ellipse(sx, sy - ry * 0.35, rx * 0.78, ry * 0.4, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  const flowers: Array<[number, number, string]> = [[140, 560, '#f43f5e'], [240, 610, '#fbbf24'], [940, 520, '#f43f5e'], [1040, 590, '#fb923c'], [830, 640, '#facc15']];
  for (const [fx, fy, col] of flowers) {
    ctx.fillStyle = col;
    for (let p = 0; p < 5; p++) {
      const a = (p * Math.PI * 2) / 5;
      ctx.beginPath();
      ctx.arc(fx + Math.cos(a) * 14, fy + Math.sin(a) * 14, 11, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(fx, fy, 7, 0, Math.PI * 2);
    ctx.fill();
  }
}

// --- 2. Nature: Autumn Mirror Lake ---
function paintAutumnMirror(ctx: CanvasRenderingContext2D) {
  const sky = ctx.createLinearGradient(0, 0, 0, 480);
  sky.addColorStop(0, '#1d4ed8');
  sky.addColorStop(0.5, '#60a5fa');
  sky.addColorStop(1, '#fed7aa');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 1200, 480);

  // Soft clouds
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  for (const [cx, cy, r] of [[240, 130, 55], [300, 125, 65], [360, 135, 50], [830, 100, 50], [890, 95, 68], [955, 105, 48]]) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Snow-dusted autumn peaks
  const drawMountain = (pts: Array<[number, number]>, col: string) => {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
    ctx.fill();
  };
  drawMountain([[0, 480], [280, 190], [560, 480]], '#475569');
  drawMountain([[360, 480], [680, 140], [1020, 480]], '#334155');
  drawMountain([[780, 480], [1040, 210], [1200, 480]], '#1e293b');
  // Snow caps
  drawMountain([[280, 190], [220, 255], [275, 240], [335, 250]], '#f8fafc');
  drawMountain([[680, 140], [600, 235], [670, 215], [750, 230]], '#f8fafc');

  // Autumn forest canopy along shoreline
  const rand = mulberry32(202);
  const autColors = ['#b91c1c', '#dc2626', '#ea580c', '#f59e0b', '#eab308', '#9a3412'];
  for (let i = 0; i < 85; i++) {
    const tx = rand() * 1200;
    const ty = 380 + rand() * 95;
    const tr = 22 + rand() * 38;
    ctx.fillStyle = autColors[i % autColors.length];
    ctx.beginPath();
    ctx.arc(tx, ty, tr, 0, Math.PI * 2);
    ctx.fill();
  }

  // Mirror Lake
  const lake = ctx.createLinearGradient(0, 480, 0, 900);
  lake.addColorStop(0, '#93c5fd');
  lake.addColorStop(0.45, '#0284c7');
  lake.addColorStop(1, '#1e3a8a');
  ctx.fillStyle = lake;
  ctx.fillRect(0, 480, 1200, 420);

  // Reflected autumn bands
  for (let i = 0; i < 60; i++) {
    ctx.fillStyle = autColors[i % autColors.length] + '55';
    const rx = rand() * 1140;
    const ry = 490 + rand() * 160;
    ctx.fillRect(rx, ry, 45 + rand() * 120, 6 + rand() * 8);
  }

  // Wooden rowboat with red scarf accent
  ctx.fillStyle = '#78350f';
  ctx.beginPath();
  ctx.moveTo(470, 695);
  ctx.quadraticCurveTo(600, 745, 745, 695);
  ctx.lineTo(710, 745);
  ctx.quadraticCurveTo(600, 775, 500, 745);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#b45309';
  ctx.fillRect(515, 700, 180, 10);
  ctx.fillStyle = '#ef4444';
  ctx.fillRect(585, 696, 48, 18);

  // Water ripples
  ctx.strokeStyle = 'rgba(255,255,255,0.4)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 32; i++) {
    const wx = rand() * 1120;
    const wy = 510 + rand() * 360;
    ctx.beginPath();
    ctx.moveTo(wx, wy);
    ctx.lineTo(wx + 35 + rand() * 75, wy);
    ctx.stroke();
  }
}

// --- 3. Animals: Golden Savanna Dusk ---
function paintSavannaDusk(ctx: CanvasRenderingContext2D) {
  const sky = ctx.createLinearGradient(0, 0, 0, 640);
  sky.addColorStop(0, '#4c1d95');
  sky.addColorStop(0.35, '#be185d');
  sky.addColorStop(0.7, '#f97316');
  sky.addColorStop(1, '#fde047');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 1200, 900);

  // Huge glowing African sun
  const sun = ctx.createRadialGradient(600, 440, 20, 600, 440, 210);
  sun.addColorStop(0, '#fef9c3');
  sun.addColorStop(0.6, '#fde047');
  sun.addColorStop(1, 'rgba(251, 146, 60, 0)');
  ctx.fillStyle = sun;
  ctx.beginPath();
  ctx.arc(600, 440, 210, 0, Math.PI * 2);
  ctx.fill();

  // Rolling savanna plains
  ctx.fillStyle = '#9a3412';
  ctx.beginPath();
  ctx.moveTo(0, 610);
  ctx.quadraticCurveTo(420, 560, 820, 605);
  ctx.quadraticCurveTo(1020, 625, 1200, 590);
  ctx.lineTo(1200, 900);
  ctx.lineTo(0, 900);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#451a03';
  ctx.beginPath();
  ctx.moveTo(0, 690);
  ctx.quadraticCurveTo(560, 650, 1200, 710);
  ctx.lineTo(1200, 900);
  ctx.lineTo(0, 900);
  ctx.closePath();
  ctx.fill();

  // Iconic Acacia Tree on left
  ctx.fillStyle = '#1c1917';
  ctx.fillRect(195, 385, 26, 330);
  ctx.lineWidth = 14;
  ctx.strokeStyle = '#1c1917';
  ctx.beginPath();
  ctx.moveTo(208, 445);
  ctx.lineTo(125, 385);
  ctx.moveTo(208, 430);
  ctx.lineTo(315, 380);
  ctx.stroke();
  for (const [ax, ay, rx, ry] of [[210, 365, 165, 34], [120, 375, 90, 22], [320, 372, 105, 24]]) {
    ctx.beginPath();
    ctx.ellipse(ax, ay, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Stylized Elephant family silhouettes (adult + calf)
  const drawElephant = (x: number, y: number, scale: number) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.fillStyle = '#1c1917';
    // Body
    ctx.beginPath();
    ctx.ellipse(0, 0, 85, 58, 0, 0, Math.PI * 2);
    ctx.fill();
    // Head & ear
    ctx.beginPath();
    ctx.arc(82, -26, 40, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(60, -28, 28, 38, -0.2, 0, Math.PI * 2);
    ctx.fill();
    // Trunk
    ctx.lineWidth = 16;
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#1c1917';
    ctx.beginPath();
    ctx.moveTo(112, -16);
    ctx.quadraticCurveTo(135, 32, 114, 65);
    ctx.stroke();
    // Ivory tusk
    ctx.strokeStyle = '#fef3c7';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(106, -4);
    ctx.quadraticCurveTo(136, 4, 150, -10);
    ctx.stroke();
    // Legs
    ctx.fillRect(-62, 32, 24, 68);
    ctx.fillRect(-20, 36, 24, 64);
    ctx.fillRect(28, 36, 24, 64);
    ctx.fillRect(62, 30, 24, 70);
    ctx.restore();
  };
  drawElephant(540, 620, 1.12);
  drawElephant(760, 658, 0.65);

  // Giraffe silhouette on right ridge
  ctx.save();
  ctx.translate(970, 600);
  ctx.fillStyle = '#29150c';
  ctx.beginPath();
  ctx.ellipse(0, 0, 44, 28, -0.15, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 16;
  ctx.strokeStyle = '#29150c';
  ctx.beginPath();
  ctx.moveTo(22, -14);
  ctx.lineTo(54, -148);
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(66, -152, 22, 11, 0.15, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.moveTo(-28, 16);
  ctx.lineTo(-34, 108);
  ctx.moveTo(-10, 18);
  ctx.lineTo(-10, 108);
  ctx.moveTo(18, 12);
  ctx.lineTo(22, 108);
  ctx.moveTo(32, 10);
  ctx.lineTo(40, 108);
  ctx.stroke();
  ctx.restore();

  // Soaring birds across glowing sky
  ctx.strokeStyle = '#1c1917';
  ctx.lineWidth = 4;
  for (const [bx, by, s] of [[420, 210, 16], [470, 185, 13], [520, 220, 15], [720, 190, 18], [785, 225, 14], [840, 175, 12]]) {
    ctx.beginPath();
    ctx.moveTo(bx - s, by + 6);
    ctx.quadraticCurveTo(bx - s / 2, by - 10, bx, by + 2);
    ctx.quadraticCurveTo(bx + s / 2, by - 10, bx + s, by + 6);
    ctx.stroke();
  }
}

// --- 4. Animals: Azure Coral Sanctuary ---
function paintCoralReef(ctx: CanvasRenderingContext2D) {
  const sea = ctx.createLinearGradient(0, 0, 0, 900);
  sea.addColorStop(0, '#38bdf8');
  sea.addColorStop(0.35, '#0284c7');
  sea.addColorStop(0.75, '#0c4a6e');
  sea.addColorStop(1, '#082f49');
  ctx.fillStyle = sea;
  ctx.fillRect(0, 0, 1200, 900);

  // Shimmering surface light shafts
  for (let i = 0; i < 7; i++) {
    const x = 120 + i * 165;
    const g = ctx.createLinearGradient(x, 0, x + 120, 620);
    g.addColorStop(0, 'rgba(186, 230, 253, 0.34)');
    g.addColorStop(1, 'rgba(186, 230, 253, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(x - 30, 0);
    ctx.lineTo(x + 45, 0);
    ctx.lineTo(x + 155, 640);
    ctx.lineTo(x + 25, 640);
    ctx.closePath();
    ctx.fill();
  }

  // Sandy seafloor
  ctx.fillStyle = '#fde68a';
  ctx.beginPath();
  ctx.moveTo(0, 770);
  ctx.quadraticCurveTo(400, 710, 760, 775);
  ctx.quadraticCurveTo(1000, 810, 1200, 740);
  ctx.lineTo(1200, 900);
  ctx.lineTo(0, 900);
  ctx.closePath();
  ctx.fill();

  // Vibrant branching corals
  const drawCoral = (x: number, y: number, col: string, scale: number) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.strokeStyle = col;
    ctx.lineCap = 'round';
    ctx.lineWidth = 22;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -110);
    ctx.moveTo(0, -45);
    ctx.lineTo(-55, -105);
    ctx.moveTo(0, -65);
    ctx.lineTo(58, -125);
    ctx.moveTo(-30, -80);
    ctx.lineTo(-78, -140);
    ctx.moveTo(32, -95);
    ctx.lineTo(86, -150);
    ctx.stroke();
    ctx.restore();
  };
  drawCoral(180, 810, '#fb7185', 1.3);
  drawCoral(360, 835, '#a855f7', 1.0);
  drawCoral(880, 825, '#f97316', 1.25);
  drawCoral(1060, 800, '#ec4899', 1.15);

  // Sea turtle centerpiece
  ctx.save();
  ctx.translate(580, 385);
  ctx.rotate(-0.18);
  ctx.fillStyle = '#059669';
  // Flippers
  ctx.beginPath();
  ctx.ellipse(25, -95, 85, 28, -0.5, 0, Math.PI * 2);
  ctx.ellipse(25, 95, 85, 28, 0.5, 0, Math.PI * 2);
  ctx.ellipse(-95, -55, 42, 18, 0.4, 0, Math.PI * 2);
  ctx.ellipse(-95, 55, 42, 18, -0.4, 0, Math.PI * 2);
  ctx.fill();
  // Head
  ctx.beginPath();
  ctx.ellipse(132, 0, 42, 28, 0, 0, Math.PI * 2);
  ctx.fill();
  // Shell with mosaic scutes
  ctx.fillStyle = '#065f46';
  ctx.beginPath();
  ctx.ellipse(0, 0, 108, 78, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#34d399';
  ctx.lineWidth = 4;
  for (const [sx, sy, sr] of [[0, 0, 32], [-50, -25, 24], [-50, 25, 24], [48, -26, 24], [48, 26, 24]]) {
    ctx.beginPath();
    ctx.arc(sx, sy, sr, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.arc(146, -8, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Colorful tropical fish school
  const fishList: Array<[number, number, string, string, number]> = [
    [250, 260, '#facc15', '#0f172a', 1.1],
    [340, 330, '#fb923c', '#ffffff', 0.9],
    [220, 430, '#38bdf8', '#facc15', 1.0],
    [890, 240, '#facc15', '#1d4ed8', 1.15],
    [970, 340, '#fb7185', '#fef08a', 0.95],
    [840, 460, '#a3e635', '#0f172a', 0.9],
  ];
  for (const [fx, fy, body, stripe, sc] of fishList) {
    ctx.save();
    ctx.translate(fx, fy);
    ctx.scale(sc, sc);
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.ellipse(0, 0, 36, 20, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-32, 0);
    ctx.lineTo(-56, -18);
    ctx.lineTo(-56, 18);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = stripe;
    ctx.fillRect(-8, -18, 10, 36);
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(18, -4, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Rising bubbles
  const rand = mulberry32(404);
  ctx.strokeStyle = 'rgba(255,255,255,0.65)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 34; i++) {
    ctx.beginPath();
    ctx.arc(rand() * 1200, 60 + rand() * 700, 4 + rand() * 12, 0, Math.PI * 2);
    ctx.stroke();
  }
}

// --- 5. Architecture: Venetian Sunset Canal ---
function paintVenetianCanal(ctx: CanvasRenderingContext2D) {
  const sky = ctx.createLinearGradient(0, 0, 0, 460);
  sky.addColorStop(0, '#1e3a8a');
  sky.addColorStop(0.5, '#7c3aed');
  sky.addColorStop(0.8, '#f97316');
  sky.addColorStop(1, '#fde047');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 1200, 500);

  // Canal water
  const water = ctx.createLinearGradient(0, 480, 0, 900);
  water.addColorStop(0, '#0369a1');
  water.addColorStop(0.5, '#1e3a8a');
  water.addColorStop(1, '#0f172a');
  ctx.fillStyle = water;
  ctx.fillRect(0, 480, 1200, 420);

  // Left and Right Venetian Palazzos
  const buildings: Array<[number, number, number, number, string]> = [
    [0, 190, 210, 360, '#c2410c'],
    [205, 240, 165, 310, '#d97706'],
    [365, 290, 125, 250, '#b91c1c'],
    [710, 285, 130, 255, '#be123c'],
    [835, 225, 170, 325, '#ea580c'],
    [1000, 175, 200, 375, '#9a3412'],
  ];
  for (const [bx, by, bw, bh, col] of buildings) {
    ctx.fillStyle = col;
    ctx.fillRect(bx, by, bw, bh);
    // Warm lit arched windows
    const cols = Math.max(2, Math.floor(bw / 52));
    const rows = Math.max(2, Math.floor(bh / 82));
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const wx = bx + 18 + c * ((bw - 36) / cols);
        const wy = by + 26 + r * 68;
        ctx.fillStyle = (r + c) % 3 === 0 ? '#fef08a' : '#fed7aa';
        ctx.beginPath();
        ctx.arc(wx + 12, wy + 12, 12, Math.PI, 0);
        ctx.lineTo(wx + 24, wy + 38);
        ctx.lineTo(wx, wy + 38);
        ctx.closePath();
        ctx.fill();
      }
    }
  }

  // Iconic Dome in center distance
  ctx.fillStyle = '#334155';
  ctx.beginPath();
  ctx.arc(600, 360, 78, Math.PI, 0);
  ctx.fill();
  ctx.fillRect(588, 255, 24, 34);

  // Classic Stone Arch Bridge spanning the canal
  ctx.fillStyle = '#e7e5e4';
  ctx.beginPath();
  ctx.moveTo(395, 535);
  ctx.quadraticCurveTo(600, 420, 805, 535);
  ctx.lineTo(805, 585);
  ctx.quadraticCurveTo(600, 485, 395, 585);
  ctx.closePath();
  ctx.fill();

  // Golden water reflections
  const rand = mulberry32(505);
  for (let i = 0; i < 65; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(253, 224, 71, 0.35)' : 'rgba(251, 146, 60, 0.32)';
    const rx = 60 + rand() * 1080;
    const ry = 550 + rand() * 320;
    ctx.fillRect(rx, ry, 25 + rand() * 85, 5 + rand() * 6);
  }

  // Gondola with glowing bow lantern
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.moveTo(430, 755);
  ctx.quadraticCurveTo(600, 825, 795, 735);
  ctx.lineTo(765, 795);
  ctx.quadraticCurveTo(600, 845, 455, 795);
  ctx.closePath();
  ctx.fill();
  const glow = ctx.createRadialGradient(785, 725, 4, 785, 725, 48);
  glow.addColorStop(0, '#fef08a');
  glow.addColorStop(1, 'rgba(253,224,71,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(785, 725, 48, 0, Math.PI * 2);
  ctx.fill();
}

// --- 6. Architecture: Harbor Suspension Bridge ---
function paintHarborBridge(ctx: CanvasRenderingContext2D) {
  const sky = ctx.createLinearGradient(0, 0, 0, 560);
  sky.addColorStop(0, '#0284c7');
  sky.addColorStop(0.55, '#fb923c');
  sky.addColorStop(1, '#fef08a');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 1200, 580);

  // Bay water
  const bay = ctx.createLinearGradient(0, 560, 0, 900);
  bay.addColorStop(0, '#0369a1');
  bay.addColorStop(1, '#0f172a');
  ctx.fillStyle = bay;
  ctx.fillRect(0, 560, 1200, 340);

  // Distant coastal headlands
  ctx.fillStyle = '#334155';
  ctx.beginPath();
  ctx.moveTo(0, 560);
  ctx.lineTo(0, 420);
  ctx.quadraticCurveTo(200, 360, 430, 560);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(810, 560);
  ctx.quadraticCurveTo(1010, 390, 1200, 440);
  ctx.lineTo(1200, 560);
  ctx.closePath();
  ctx.fill();

  // Crimson Suspension Towers
  const drawTower = (tx: number) => {
    ctx.fillStyle = '#b91c1c';
    ctx.fillRect(tx - 38, 120, 22, 480);
    ctx.fillRect(tx + 16, 120, 22, 480);
    // Cross struts
    for (const sy of [165, 255, 345, 435]) {
      ctx.fillStyle = '#991b1b';
      ctx.fillRect(tx - 38, sy, 76, 18);
    }
  };
  drawTower(360);
  drawTower(840);

  // Bridge deck
  ctx.fillStyle = '#dc2626';
  ctx.fillRect(0, 485, 1200, 26);

  // Main sweeping suspension cables
  ctx.strokeStyle = '#991b1b';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.moveTo(0, 460);
  ctx.quadraticCurveTo(190, 410, 360, 130);
  ctx.quadraticCurveTo(600, 465, 840, 130);
  ctx.quadraticCurveTo(1010, 410, 1200, 460);
  ctx.stroke();

  // Vertical suspender cables
  ctx.strokeStyle = 'rgba(185, 28, 28, 0.78)';
  ctx.lineWidth = 3;
  for (let x = 40; x < 1180; x += 32) {
    let cableY = 460;
    if (x < 360) {
      const t = x / 360;
      cableY = (1 - t) * (1 - t) * 460 + 2 * (1 - t) * t * 410 + t * t * 130;
    } else if (x <= 840) {
      const t = (x - 360) / 480;
      cableY = (1 - t) * (1 - t) * 130 + 2 * (1 - t) * t * 465 + t * t * 130;
    } else {
      const t = (x - 840) / 360;
      cableY = (1 - t) * (1 - t) * 130 + 2 * (1 - t) * t * 410 + t * t * 460;
    }
    ctx.beginPath();
    ctx.moveTo(x, cableY);
    ctx.lineTo(x, 485);
    ctx.stroke();
  }

  // Sailboats on bay
  const drawSail = (sx: number, sy: number, sc: number) => {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx, sy - 65 * sc);
    ctx.lineTo(sx + 38 * sc, sy - 10 * sc);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.moveTo(sx - 28 * sc, sy);
    ctx.lineTo(sx + 40 * sc, sy);
    ctx.lineTo(sx + 26 * sc, sy + 14 * sc);
    ctx.lineTo(sx - 18 * sc, sy + 14 * sc);
    ctx.closePath();
    ctx.fill();
  };
  drawSail(240, 725, 1.15);
  drawSail(650, 680, 0.85);
  drawSail(930, 760, 1.25);
}

// --- 7. Landscapes: Aurora Alpine Peaks ---
function paintAuroraPeaks(ctx: CanvasRenderingContext2D) {
  const night = ctx.createLinearGradient(0, 0, 0, 900);
  night.addColorStop(0, '#020617');
  night.addColorStop(0.55, '#0f172a');
  night.addColorStop(1, '#1e1b4b');
  ctx.fillStyle = night;
  ctx.fillRect(0, 0, 1200, 900);

  // Starfield
  const rand = mulberry32(707);
  for (let i = 0; i < 160; i++) {
    ctx.fillStyle = `rgba(255,255,255,${0.35 + rand() * 0.65})`;
    ctx.beginPath();
    ctx.arc(rand() * 1200, rand() * 520, 1 + rand() * 2.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Flowing emerald & violet aurora curtains
  const drawRibbon = (yBase: number, c1: string, c2: string) => {
    const grad = ctx.createLinearGradient(0, yBase - 140, 1200, yBase + 80);
    grad.addColorStop(0, 'rgba(16,185,129,0)');
    grad.addColorStop(0.25, c1);
    grad.addColorStop(0.65, c2);
    grad.addColorStop(1, 'rgba(168,85,247,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(0, yBase);
    ctx.bezierCurveTo(300, yBase - 160, 620, yBase + 110, 1200, yBase - 90);
    ctx.lineTo(1200, yBase + 65);
    ctx.bezierCurveTo(650, yBase + 210, 320, yBase - 30, 0, yBase + 110);
    ctx.closePath();
    ctx.fill();
  };
  drawRibbon(220, 'rgba(45, 212, 191, 0.72)', 'rgba(168, 85, 247, 0.65)');
  drawRibbon(310, 'rgba(52, 211, 153, 0.55)', 'rgba(56, 189, 248, 0.6)');

  // Dramatic alpine peaks
  const peaks: Array<[number, number, number, string]> = [
    [160, 310, 480, '#1e293b'],
    [540, 230, 560, '#0f172a'],
    [940, 280, 520, '#1e293b'],
  ];
  for (const [px, py, baseW, col] of peaks) {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(px - baseW / 2, 650);
    ctx.lineTo(px + baseW / 2, 650);
    ctx.closePath();
    ctx.fill();
    // Lit snow ridge
    ctx.fillStyle = '#bae6fd';
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(px + 25, py + 120);
    ctx.lineTo(px + 95, py + 150);
    ctx.closePath();
    ctx.fill();
  }

  // Frozen glacial lake reflecting aurora
  const ice = ctx.createLinearGradient(0, 640, 0, 900);
  ice.addColorStop(0, '#0f172a');
  ice.addColorStop(0.5, '#115e59');
  ice.addColorStop(1, '#312e81');
  ctx.fillStyle = ice;
  ctx.fillRect(0, 645, 1200, 255);

  // Cozy lit alpine cabin on shoreline
  ctx.fillStyle = '#292524';
  ctx.fillRect(830, 595, 95, 58);
  ctx.beginPath();
  ctx.moveTo(815, 598);
  ctx.lineTo(877, 550);
  ctx.lineTo(940, 598);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#fde047';
  ctx.fillRect(852, 614, 22, 22);
  ctx.fillRect(888, 614, 22, 22);

  // Pine silhouettes
  ctx.fillStyle = '#020617';
  for (let x = 20; x < 1180; x += 55) {
    if (x > 790 && x < 955) continue;
    const h = 45 + (x % 3) * 18;
    ctx.beginPath();
    ctx.moveTo(x, 655 - h);
    ctx.lineTo(x - 18, 658);
    ctx.lineTo(x + 18, 658);
    ctx.closePath();
    ctx.fill();
  }
}

// --- 8. Landscapes: Amber Desert Dunes ---
function paintSaharaDunes(ctx: CanvasRenderingContext2D) {
  const sky = ctx.createLinearGradient(0, 0, 0, 480);
  sky.addColorStop(0, '#1e1b4b');
  sky.addColorStop(0.42, '#9333ea');
  sky.addColorStop(0.75, '#f97316');
  sky.addColorStop(1, '#fef08a');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 1200, 900);

  // Crescent moon & evening stars
  ctx.fillStyle = '#fef9c3';
  ctx.beginPath();
  ctx.arc(960, 145, 42, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#4c1d95';
  ctx.beginPath();
  ctx.arc(980, 134, 38, 0, Math.PI * 2);
  ctx.fill();

  // Layered sculptural sand dunes (light & shadow crests)
  const dunes: Array<{ y: number; peakX: number; peakY: number; lit: string; shade: string }> = [
    { y: 490, peakX: 320, peakY: 360, lit: '#fbbf24', shade: '#b45309' },
    { y: 590, peakX: 840, peakY: 430, lit: '#f59e0b', shade: '#9a3412' },
    { y: 740, peakX: 430, peakY: 565, lit: '#ea580c', shade: '#7c2d12' },
    { y: 880, peakX: 920, peakY: 670, lit: '#d97706', shade: '#451a03' },
  ];

  for (const d of dunes) {
    ctx.fillStyle = d.lit;
    ctx.beginPath();
    ctx.moveTo(0, d.y);
    ctx.quadraticCurveTo(d.peakX * 0.65, d.peakY + 40, d.peakX, d.peakY);
    ctx.quadraticCurveTo((d.peakX + 1200) * 0.5, d.peakY + 60, 1200, d.y);
    ctx.lineTo(1200, 900);
    ctx.lineTo(0, 900);
    ctx.closePath();
    ctx.fill();

    // Crisp shadow crest
    ctx.fillStyle = d.shade;
    ctx.beginPath();
    ctx.moveTo(d.peakX, d.peakY);
    ctx.quadraticCurveTo((d.peakX + 1200) * 0.5, d.peakY + 60, 1200, d.y);
    ctx.lineTo(1200, 900);
    ctx.lineTo(d.peakX - 90, 900);
    ctx.quadraticCurveTo(d.peakX - 20, d.peakY + 130, d.peakX, d.peakY);
    ctx.closePath();
    ctx.fill();
  }

  // Camel caravan silhouette traversing the midground ridge
  const drawCamel = (cx: number, cy: number, sc: number) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(sc, sc);
    ctx.fillStyle = '#1c1917';
    ctx.beginPath();
    ctx.ellipse(0, 0, 26, 15, 0, 0, Math.PI * 2);
    ctx.arc(0, -14, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 7;
    ctx.strokeStyle = '#1c1917';
    ctx.beginPath();
    ctx.moveTo(20, -4);
    ctx.quadraticCurveTo(36, -6, 40, -26);
    ctx.lineTo(48, -26);
    ctx.stroke();
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-16, 10);
    ctx.lineTo(-20, 38);
    ctx.moveTo(-6, 12);
    ctx.lineTo(-4, 38);
    ctx.moveTo(10, 12);
    ctx.lineTo(12, 38);
    ctx.moveTo(18, 10);
    ctx.lineTo(24, 38);
    ctx.stroke();
    ctx.restore();
  };
  drawCamel(240, 560, 0.85);
  drawCamel(340, 545, 0.9);
  drawCamel(445, 535, 0.95);
}

// --- 9. Space: Orion Starlight Nebula ---
function paintOrionNebula(ctx: CanvasRenderingContext2D) {
  const bg = ctx.createRadialGradient(600, 450, 60, 600, 450, 760);
  bg.addColorStop(0, '#1e1b4b');
  bg.addColorStop(0.55, '#090d24');
  bg.addColorStop(1, '#020617');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1200, 900);

  // Swirling nebula clouds
  const clouds: Array<[number, number, number, string]> = [
    [340, 320, 340, 'rgba(192, 38, 211, 0.42)'],
    [720, 480, 380, 'rgba(56, 189, 248, 0.38)'],
    [560, 410, 260, 'rgba(244, 63, 94, 0.36)'],
    [880, 240, 290, 'rgba(99, 102, 241, 0.38)'],
    [260, 650, 310, 'rgba(20, 184, 166, 0.34)'],
    [600, 430, 180, 'rgba(253, 224, 71, 0.32)'],
  ];
  for (const [cx, cy, r, col] of clouds) {
    const g = ctx.createRadialGradient(cx, cy, 12, cx, cy, r);
    g.addColorStop(0, col);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Spiral galaxy core in upper left
  ctx.save();
  ctx.translate(290, 250);
  ctx.rotate(-0.4);
  for (let arm = 0; arm < 2; arm++) {
    ctx.strokeStyle = arm === 0 ? 'rgba(125,211,252,0.55)' : 'rgba(244,114,182,0.55)';
    ctx.lineWidth = 10;
    ctx.beginPath();
    for (let t = 0; t < 4.5; t += 0.15) {
      const r = 12 + t * 28;
      const a = t + arm * Math.PI;
      const px = Math.cos(a) * r;
      const py = Math.sin(a) * r * 0.55;
      if (t === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
  }
  ctx.fillStyle = '#fef9c3';
  ctx.beginPath();
  ctx.arc(0, 0, 22, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Sparkling starfield & cross-flares
  const rand = mulberry32(909);
  for (let i = 0; i < 320; i++) {
    const sx = rand() * 1200;
    const sy = rand() * 900;
    const sr = 0.8 + rand() * 2.6;
    const tints = ['#ffffff', '#bae6fd', '#fde68a', '#fbcfe8'];
    ctx.fillStyle = tints[i % tints.length];
    ctx.beginPath();
    ctx.arc(sx, sy, sr, 0, Math.PI * 2);
    ctx.fill();
  }

  const flares = [[600, 420, 48], [890, 260, 36], [420, 620, 32], [960, 680, 40]];
  for (const [fx, fy, len] of flares) {
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(fx - len, fy);
    ctx.lineTo(fx + len, fy);
    ctx.moveTo(fx, fy - len);
    ctx.lineTo(fx, fy + len);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(fx, fy, 6, 0, Math.PI * 2);
    ctx.fill();
  }
}

// --- 10. Space: Ringed Giant Horizon ---
function paintSaturnHorizon(ctx: CanvasRenderingContext2D) {
  ctx.fillStyle = '#020617';
  ctx.fillRect(0, 0, 1200, 900);

  const rand = mulberry32(1010);
  for (let i = 0; i < 240; i++) {
    ctx.fillStyle = `rgba(255,255,255,${0.3 + rand() * 0.7})`;
    ctx.beginPath();
    ctx.arc(rand() * 1200, rand() * 680, 0.8 + rand() * 2.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Back half of planetary rings
  ctx.save();
  ctx.translate(640, 360);
  ctx.rotate(-0.26);
  const drawRings = (startA: number, endA: number) => {
    const bands: Array<[number, number, string]> = [
      [340, 26, 'rgba(253, 230, 138, 0.72)'],
      [295, 22, 'rgba(251, 191, 36, 0.65)'],
      [252, 18, 'rgba(147, 197, 253, 0.55)'],
    ];
    for (const [rx, lw, col] of bands) {
      ctx.strokeStyle = col;
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, rx * 0.28, 0, startA, endA);
      ctx.stroke();
    }
  };
  drawRings(Math.PI, Math.PI * 2);

  // Ringed gas giant sphere
  const planet = ctx.createLinearGradient(-170, -170, 170, 170);
  planet.addColorStop(0, '#fef3c7');
  planet.addColorStop(0.35, '#f59e0b');
  planet.addColorStop(0.7, '#9a3412');
  planet.addColorStop(1, '#1e1b4b');
  ctx.fillStyle = planet;
  ctx.beginPath();
  ctx.arc(0, 0, 175, 0, Math.PI * 2);
  ctx.fill();

  // Subtle atmospheric stripes
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, 175, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = 'rgba(254, 243, 199, 0.22)';
  ctx.fillRect(-190, -85, 380, 24);
  ctx.fillRect(-190, -18, 380, 30);
  ctx.fillRect(-190, 54, 380, 22);
  ctx.restore();

  // Front half of rings
  drawRings(0, Math.PI);
  ctx.restore();

  // Distant blue icy moon
  const moon = ctx.createRadialGradient(210, 210, 10, 225, 225, 58);
  moon.addColorStop(0, '#e0f2fe');
  moon.addColorStop(0.6, '#38bdf8');
  moon.addColorStop(1, '#0c4a6e');
  ctx.fillStyle = moon;
  ctx.beginPath();
  ctx.arc(225, 225, 56, 0, Math.PI * 2);
  ctx.fill();

  // Rocky foreground cratered moonscape
  const ground = ctx.createLinearGradient(0, 620, 0, 900);
  ground.addColorStop(0, '#475569');
  ground.addColorStop(1, '#0f172a');
  ctx.fillStyle = ground;
  ctx.beginPath();
  ctx.moveTo(0, 690);
  ctx.quadraticCurveTo(360, 610, 740, 680);
  ctx.quadraticCurveTo(980, 720, 1200, 640);
  ctx.lineTo(1200, 900);
  ctx.lineTo(0, 900);
  ctx.closePath();
  ctx.fill();

  // Craters
  for (const [cx, cy, rx, ry] of [[240, 780, 88, 28], [640, 815, 110, 32], [990, 770, 74, 22]]) {
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 3;
    ctx.stroke();
  }
}

// --- 11. Islamic Architecture: Sapphire Domes at Dusk ---
function paintBlueMosque(ctx: CanvasRenderingContext2D) {
  const sky = ctx.createLinearGradient(0, 0, 0, 620);
  sky.addColorStop(0, '#0f172a');
  sky.addColorStop(0.4, '#1e3a8a');
  sky.addColorStop(0.78, '#0284c7');
  sky.addColorStop(1, '#fbbf24');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 1200, 650);

  // Golden crescent & evening stars
  ctx.fillStyle = '#fef08a';
  ctx.beginPath();
  ctx.arc(230, 145, 38, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#172554';
  ctx.beginPath();
  ctx.arc(248, 134, 34, 0, Math.PI * 2);
  ctx.fill();

  const rand = mulberry32(1111);
  for (let i = 0; i < 90; i++) {
    ctx.fillStyle = 'rgba(254, 249, 195, 0.75)';
    ctx.beginPath();
    ctx.arc(rand() * 1200, rand() * 340, 1 + rand() * 1.8, 0, Math.PI * 2);
    ctx.fill();
  }

  // Slender Ottoman minarets
  const drawMinaret = (mx: number, topY: number) => {
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(mx - 14, topY + 60, 28, 600 - topY);
    // Pointed spire
    ctx.fillStyle = '#0ea5e9';
    ctx.beginPath();
    ctx.moveTo(mx, topY);
    ctx.lineTo(mx - 15, topY + 62);
    ctx.lineTo(mx + 15, topY + 62);
    ctx.closePath();
    ctx.fill();
    // Lit balconies (serefe)
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(mx - 22, topY + 130, 44, 10);
    ctx.fillRect(mx - 22, topY + 230, 44, 10);
  };
  drawMinaret(160, 140);
  drawMinaret(335, 195);
  drawMinaret(865, 195);
  drawMinaret(1040, 140);

  // Cascading central and side domes
  const drawDome = (cx: number, cy: number, r: number, col: string) => {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(cx, cy, r, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    // Finial
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(cx, cy - r);
    ctx.lineTo(cx, cy - r - 30);
    ctx.stroke();
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.arc(cx, cy - r - 18, 6, 0, Math.PI * 2);
    ctx.fill();
  };
  drawDome(600, 435, 165, '#1d4ed8');
  drawDome(435, 495, 105, '#1e40af');
  drawDome(765, 495, 105, '#1e40af');
  drawDome(600, 510, 118, '#2563eb');

  // Grand arched facade
  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(260, 505, 680, 175);

  // Warm illuminated courtyard arches
  for (let i = 0; i < 7; i++) {
    const ax = 295 + i * 90;
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(ax + 30, 585, 26, Math.PI, 0);
    ctx.lineTo(ax + 56, 665);
    ctx.lineTo(ax + 4, 665);
    ctx.closePath();
    ctx.fill();
  }

  // Reflecting marble courtyard & fountain pool
  const plaza = ctx.createLinearGradient(0, 675, 0, 900);
  plaza.addColorStop(0, '#0f172a');
  plaza.addColorStop(0.4, '#1e3a8a');
  plaza.addColorStop(1, '#0c4a6e');
  ctx.fillStyle = plaza;
  ctx.fillRect(0, 675, 1200, 225);

  // Golden lantern reflections on pool
  for (let i = 0; i < 7; i++) {
    const ax = 295 + i * 90;
    const g = ctx.createLinearGradient(ax, 685, ax, 865);
    g.addColorStop(0, 'rgba(253, 224, 71, 0.52)');
    g.addColorStop(1, 'rgba(253, 224, 71, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(ax + 8, 685, 44, 175);
  }
}

// --- 12. Islamic Geometric Patterns: Andalusian Zellige Star Mosaic ---
function paintZelligeMosaic(ctx: CanvasRenderingContext2D) {
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, 1200, 900);

  const cell = 150;
  const drawEightPointStar = (
    cx: number,
    cy: number,
    outerR: number,
    innerR: number,
    fill: string,
    stroke: string,
  ) => {
    ctx.beginPath();
    for (let i = 0; i < 16; i++) {
      const a = (i * Math.PI) / 8;
      const r = i % 2 === 0 ? outerR : innerR;
      const x = cx + Math.cos(a) * r;
      const y = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 3;
    ctx.stroke();
  };

  const tileColors = ['#0d9488', '#1d4ed8', '#b45309', '#0f766e', '#1e40af', '#ca8a04'];

  for (let row = 0; row <= 6; row++) {
    for (let col = 0; col <= 8; col++) {
      const cx = col * cell;
      const cy = row * cell;
      const color = tileColors[(row * 3 + col) % tileColors.length];

      // Interlocking octagonal rosette
      drawEightPointStar(cx, cy, 72, 46, color, '#fef3c7');
      drawEightPointStar(cx, cy, 44, 24, '#eab308', '#0f172a');

      ctx.fillStyle = (row + col) % 2 === 0 ? '#f8fafc' : '#38bdf8';
      ctx.beginPath();
      ctx.arc(cx, cy, 13, 0, Math.PI * 2);
      ctx.fill();

      // Secondary diamond knots at half-cell offsets
      if (row < 6 && col < 8) {
        const mx = cx + cell / 2;
        const my = cy + cell / 2;
        ctx.fillStyle = (row + col) % 2 === 0 ? '#1e3a8a' : '#115e59';
        ctx.beginPath();
        ctx.moveTo(mx, my - 46);
        ctx.lineTo(mx + 46, my);
        ctx.lineTo(mx, my + 46);
        ctx.lineTo(mx - 46, my);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#fde68a';
        ctx.lineWidth = 3;
        ctx.stroke();

        drawEightPointStar(mx, my, 28, 15, '#f59e0b', '#fef3c7');
      }
    }
  }

  // Ornate geometric frame border
  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 18;
  ctx.strokeRect(18, 18, 1164, 864);
  ctx.strokeStyle = '#fef3c7';
  ctx.lineWidth = 4;
  ctx.strokeRect(36, 36, 1128, 828);
}

// --- 13. Wildlife: Silver Pine Ridge (Moonlit Arctic Wolf) ---
function paintArcticWolf(ctx: CanvasRenderingContext2D) {
  const sky = ctx.createLinearGradient(0, 0, 0, 620);
  sky.addColorStop(0, '#020617');
  sky.addColorStop(0.45, '#0f294a');
  sky.addColorStop(0.85, '#1d4ed8');
  sky.addColorStop(1, '#7dd3fc');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 1200, 900);

  // Luminous full moon with icy halo
  const halo = ctx.createRadialGradient(840, 210, 40, 840, 210, 240);
  halo.addColorStop(0, 'rgba(240, 249, 255, 0.95)');
  halo.addColorStop(0.35, 'rgba(186, 230, 253, 0.45)');
  halo.addColorStop(1, 'rgba(56, 189, 248, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(840, 210, 240, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.arc(840, 210, 74, 0, Math.PI * 2);
  ctx.fill();

  const rand = mulberry32(1313);
  for (let i = 0; i < 140; i++) {
    ctx.fillStyle = `rgba(241, 245, 249, ${0.35 + rand() * 0.65})`;
    ctx.beginPath();
    ctx.arc(rand() * 1200, rand() * 440, 1 + rand() * 2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Distant snowy mountain range
  ctx.fillStyle = '#1e3a5f';
  ctx.beginPath();
  ctx.moveTo(0, 560);
  ctx.lineTo(220, 320);
  ctx.lineTo(440, 490);
  ctx.lineTo(680, 280);
  ctx.lineTo(950, 470);
  ctx.lineTo(1200, 340);
  ctx.lineTo(1200, 900);
  ctx.lineTo(0, 900);
  ctx.closePath();
  ctx.fill();

  // Snowlit ridge foreground
  const snow = ctx.createLinearGradient(0, 520, 0, 900);
  snow.addColorStop(0, '#e2e8f0');
  snow.addColorStop(0.5, '#94a3b8');
  snow.addColorStop(1, '#1e293b');
  ctx.fillStyle = snow;
  ctx.beginPath();
  ctx.moveTo(0, 580);
  ctx.quadraticCurveTo(380, 500, 680, 610);
  ctx.quadraticCurveTo(960, 700, 1200, 615);
  ctx.lineTo(1200, 900);
  ctx.lineTo(0, 900);
  ctx.closePath();
  ctx.fill();

  // Evergreen pine forest across right valley
  for (let x = 680; x < 1180; x += 48) {
    const h = 110 + (x % 3) * 34;
    const baseY = 670 + (x % 2) * 28;
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.moveTo(x, baseY - h);
    ctx.lineTo(x - 32, baseY);
    ctx.lineTo(x + 32, baseY);
    ctx.closePath();
    ctx.fill();
  }

  // Stylized Silver Wolf perched on left snowy ledge
  ctx.save();
  ctx.translate(390, 560);
  ctx.fillStyle = '#0f172a';
  // Body & chest
  ctx.beginPath();
  ctx.ellipse(0, 20, 95, 50, -0.15, 0, Math.PI * 2);
  ctx.fill();
  // Head & raised muzzle
  ctx.beginPath();
  ctx.ellipse(84, -46, 36, 26, -0.45, 0, Math.PI * 2);
  ctx.fill();
  // Pointed ears
  ctx.beginPath();
  ctx.moveTo(54, -62);
  ctx.lineTo(62, -96);
  ctx.lineTo(78, -68);
  ctx.closePath();
  ctx.fill();
  // Bushy tail
  ctx.beginPath();
  ctx.ellipse(-118, 42, 56, 22, -0.5, 0, Math.PI * 2);
  ctx.fill();
  // Legs
  ctx.fillRect(-62, 48, 22, 118);
  ctx.fillRect(-18, 52, 22, 114);
  ctx.fillRect(36, 42, 22, 124);
  ctx.fillRect(68, 38, 22, 128);
  // Crisp moonlit rim fur highlight + amber eye
  ctx.strokeStyle = '#bae6fd';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(84, -46, 34, -Math.PI * 0.85, -0.1);
  ctx.stroke();
  ctx.fillStyle = '#fbbf24';
  ctx.beginPath();
  ctx.arc(92, -52, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// --- 14. Vehicles: Golden Horizon Schooner ---
function paintSunsetSchooner(ctx: CanvasRenderingContext2D) {
  const sky = ctx.createLinearGradient(0, 0, 0, 560);
  sky.addColorStop(0, '#1e3a8a');
  sky.addColorStop(0.45, '#be185d');
  sky.addColorStop(0.78, '#f97316');
  sky.addColorStop(1, '#fef08a');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 1200, 580);

  // Glowing sunset sun on horizon
  const sun = ctx.createRadialGradient(840, 520, 20, 840, 520, 220);
  sun.addColorStop(0, '#fef9c3');
  sun.addColorStop(0.45, '#fde047');
  sun.addColorStop(1, 'rgba(249, 115, 22, 0)');
  ctx.fillStyle = sun;
  ctx.beginPath();
  ctx.arc(840, 520, 220, 0, Math.PI * 2);
  ctx.fill();

  // Ocean waves
  const ocean = ctx.createLinearGradient(0, 560, 0, 900);
  ocean.addColorStop(0, '#0369a1');
  ocean.addColorStop(0.45, '#0c4a6e');
  ocean.addColorStop(1, '#082f49');
  ctx.fillStyle = ocean;
  ctx.fillRect(0, 560, 1200, 340);

  // Golden sun reflections across waves
  const rand = mulberry32(1414);
  for (let i = 0; i < 75; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(253, 224, 71, 0.45)' : 'rgba(251, 146, 60, 0.35)';
    const y = 575 + rand() * 290;
    const spread = 120 + (y - 575) * 0.8;
    ctx.fillRect(840 - spread / 2 + rand() * spread * 0.7, y, 28 + rand() * 75, 5 + rand() * 5);
  }

  // Tall wooden schooner silhouette with warm sunlit canvas sails
  ctx.save();
  ctx.translate(490, 620);
  // Masts
  ctx.fillStyle = '#451a03';
  ctx.fillRect(-92, -395, 14, 395);
  ctx.fillRect(46, -445, 16, 445);
  // Full billowed cream sails
  const sailGrad = ctx.createLinearGradient(-140, -400, 180, -80);
  sailGrad.addColorStop(0, '#fef3c7');
  sailGrad.addColorStop(0.6, '#fed7aa');
  sailGrad.addColorStop(1, '#fb923c');
  ctx.fillStyle = sailGrad;
  // Main sail
  ctx.beginPath();
  ctx.moveTo(62, -420);
  ctx.quadraticCurveTo(225, -260, 200, -48);
  ctx.lineTo(62, -48);
  ctx.closePath();
  ctx.fill();
  // Fore sail
  ctx.beginPath();
  ctx.moveTo(-78, -370);
  ctx.quadraticCurveTo(44, -220, 34, -54);
  ctx.lineTo(-78, -54);
  ctx.closePath();
  ctx.fill();
  // Jib sail
  ctx.beginPath();
  ctx.moveTo(-92, -350);
  ctx.quadraticCurveTo(-185, -180, -255, -26);
  ctx.lineTo(-92, -54);
  ctx.closePath();
  ctx.fill();

  // Carved dark mahogany hull with brass stripe & cabin windows
  ctx.fillStyle = '#1c1917';
  ctx.beginPath();
  ctx.moveTo(-250, -26);
  ctx.lineTo(240, -34);
  ctx.lineTo(205, 58);
  ctx.quadraticCurveTo(-10, 74, -205, 52);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(-195, -6, 405, 8);
  for (let w = 0; w < 5; w++) {
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(-110 + w * 65, 22, 8, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
