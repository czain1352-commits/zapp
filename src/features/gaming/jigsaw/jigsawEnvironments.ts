export type JigsawEnvironmentId =
  | 'modern_studio'
  | 'luxury_wood'
  | 'dark_studio'
  | 'nature_retreat'
  | 'minimal_studio';

export interface JigsawStudioEnvironment {
  id: JigsawEnvironmentId;
  name: string;
  tagline: string;
  swatch: [string, string, string];
  bgCenter: string;
  bgEdge: string;
  tableStyle: 'slate' | 'wood' | 'velvet' | 'botanical' | 'alabaster';
  boardWellBg: string;
  boardFrameOuter: string;
  boardFrameInner: string;
  boardRimStroke: string;
  gridDotColor: string;
  ambientGlowColor: string;
  ambientMoteColor: string;
  isLightSurface: boolean;
}

export const JIGSAW_STUDIO_ENVIRONMENTS: readonly JigsawStudioEnvironment[] = [
  {
    id: 'luxury_wood',
    name: 'Luxury Wooden Table',
    tagline: 'Hand-rubbed walnut grain with warm brass inlay and overhead lamp light',
    swatch: ['#4a2c18', '#2c180c', '#d4a359'],
    bgCenter: '#4b2e1b',
    bgEdge: '#1c0f08',
    tableStyle: 'wood',
    boardWellBg: '#1b120c',
    boardFrameOuter: '#3a2213',
    boardFrameInner: '#6e4729',
    boardRimStroke: 'rgba(218, 175, 98, 0.58)',
    gridDotColor: 'rgba(245, 214, 155, 0.14)',
    ambientGlowColor: 'rgba(251, 191, 36, 0.13)',
    ambientMoteColor: 'rgba(253, 230, 138, 0.32)',
    isLightSurface: false,
  },
  {
    id: 'modern_studio',
    name: 'Modern Puzzle Studio',
    tagline: 'Drafting slate table with crisp architectural lighting and steel trim',
    swatch: ['#1e293b', '#0f172a', '#38bdf8'],
    bgCenter: '#1e2c44',
    bgEdge: '#090f1d',
    tableStyle: 'slate',
    boardWellBg: '#0c1424',
    boardFrameOuter: '#172338',
    boardFrameInner: '#2a3c58',
    boardRimStroke: 'rgba(125, 211, 252, 0.42)',
    gridDotColor: 'rgba(148, 163, 184, 0.16)',
    ambientGlowColor: 'rgba(56, 189, 248, 0.1)',
    ambientMoteColor: 'rgba(186, 230, 253, 0.25)',
    isLightSurface: false,
  },
  {
    id: 'dark_studio',
    name: 'Dark Premium Studio',
    tagline: 'Obsidian velvet surface with dramatic focus lighting and titanium frame',
    swatch: ['#18181b', '#050507', '#a78bfa'],
    bgCenter: '#17171f',
    bgEdge: '#040407',
    tableStyle: 'velvet',
    boardWellBg: '#09090e',
    boardFrameOuter: '#15151d',
    boardFrameInner: '#272736',
    boardRimStroke: 'rgba(196, 181, 253, 0.36)',
    gridDotColor: 'rgba(161, 161, 170, 0.12)',
    ambientGlowColor: 'rgba(139, 92, 246, 0.1)',
    ambientMoteColor: 'rgba(221, 214, 254, 0.22)',
    isLightSurface: false,
  },
  {
    id: 'nature_retreat',
    name: 'Nature Environment',
    tagline: 'Botanical sage linen table bathed in soft dappled forest sunlight',
    swatch: ['#1f3a2e', '#0e1f18', '#6ee7b7'],
    bgCenter: '#214033',
    bgEdge: '#0b1b15',
    tableStyle: 'botanical',
    boardWellBg: '#10211a',
    boardFrameOuter: '#274434',
    boardFrameInner: '#476b53',
    boardRimStroke: 'rgba(167, 243, 208, 0.42)',
    gridDotColor: 'rgba(167, 243, 208, 0.14)',
    ambientGlowColor: 'rgba(52, 211, 153, 0.11)',
    ambientMoteColor: 'rgba(209, 250, 229, 0.3)',
    isLightSurface: false,
  },
  {
    id: 'minimal_studio',
    name: 'Minimal Elegant Studio',
    tagline: 'Gallery alabaster linen mat with natural daylight depth and champagne trim',
    swatch: ['#f1efe9', '#dedad0', '#b45309'],
    bgCenter: '#f3f1ec',
    bgEdge: '#d8d3c8',
    tableStyle: 'alabaster',
    boardWellBg: '#e7e3da',
    boardFrameOuter: '#d4cec1',
    boardFrameInner: '#ffffff',
    boardRimStroke: 'rgba(180, 126, 54, 0.45)',
    gridDotColor: 'rgba(100, 116, 139, 0.2)',
    ambientGlowColor: 'rgba(255, 251, 235, 0.45)',
    ambientMoteColor: 'rgba(180, 126, 54, 0.18)',
    isLightSurface: true,
  },
] as const;

export function getJigsawEnvironment(id: JigsawEnvironmentId): JigsawStudioEnvironment {
  return (
    JIGSAW_STUDIO_ENVIRONMENTS.find((env) => env.id === id) || JIGSAW_STUDIO_ENVIRONMENTS[0]
  );
}

const patternCanvasCache = new Map<string, HTMLCanvasElement>();

/**
 * Generates lightweight cached procedural surface tile textures (walnut woodgrain,
 * fine linen weave, velvet micro-grain) so puzzle tables look rich on every device
 * with zero external image fetches and minimal GPU cost.
 */
export function getEnvironmentTextureTile(
  env: JigsawStudioEnvironment,
): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const cached = patternCanvasCache.get(env.id);
  if (cached) return cached;

  const tile = document.createElement('canvas');
  tile.width = 256;
  tile.height = 256;
  const ctx = tile.getContext('2d');
  if (!ctx) return null;

  if (env.tableStyle === 'wood') {
    // Warm walnut horizontal woodgrain planks
    ctx.fillStyle = 'rgba(0,0,0,0)';
    ctx.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 3) {
      const wave = Math.sin(y * 0.08) * 0.5 + Math.cos(y * 0.23) * 0.5;
      ctx.fillStyle =
        wave > 0
          ? `rgba(255, 214, 153, ${0.018 + wave * 0.028})`
          : `rgba(12, 5, 2, ${0.03 + Math.abs(wave) * 0.055})`;
      ctx.fillRect(0, y, 256, 2);
    }
    // Subtle plank join seam
    ctx.fillStyle = 'rgba(10, 4, 1, 0.16)';
    ctx.fillRect(0, 127, 256, 1.5);
    ctx.fillStyle = 'rgba(255, 224, 178, 0.06)';
    ctx.fillRect(0, 129, 256, 1);
  } else if (env.tableStyle === 'botanical' || env.tableStyle === 'alabaster') {
    // Woven linen fabric texture
    const stroke = env.isLightSurface ? 'rgba(60, 52, 40, 0.045)' : 'rgba(255, 255, 255, 0.03)';
    ctx.fillStyle = stroke;
    for (let i = 0; i < 256; i += 6) {
      ctx.fillRect(i, 0, 1, 256);
      ctx.fillRect(0, i, 256, 1);
    }
  } else if (env.tableStyle === 'velvet') {
    // Ultra-fine dark velvet felt noise
    for (let y = 0; y < 256; y += 4) {
      for (let x = 0; x < 256; x += 4) {
        const h = ((x * 73856093) ^ (y * 19349663)) & 255;
        if (h > 195) {
          ctx.fillStyle = 'rgba(255, 255, 255, 0.022)';
          ctx.fillRect(x, y, 2, 2);
        }
      }
    }
  } else {
    // Modern architectural drafting grid
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.05)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 256; i += 32) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 256);
      ctx.moveTo(0, i);
      ctx.lineTo(256, i);
      ctx.stroke();
    }
  }

  patternCanvasCache.set(env.id, tile);
  return tile;
}
