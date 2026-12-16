import { WorldAssetCacheEntry } from '../features/reality/realityTypes';
import { getWorld3dById, WORLDS_3D_PRESETS, World3dTextureRecipe } from '../features/reality/worlds3dMeta';

const CACHE_STORAGE_NAME = 'zapp-reality-3d-assets-v1';
const MANIFEST_STORAGE_KEY = 'zapp_reality_3d_manifest_v1';
const CURRENT_ASSET_VERSION = 2;

export interface WorldAssetBundle {
  worldId: string;
  version: number;
  skyCanvas: HTMLCanvasElement;
  groundCanvas: HTMLCanvasElement;
  detailCanvas: HTMLCanvasElement;
  thumbnailDataUrl: string;
  sizeBytes: number;
  cachedAt: number;
}

const memoryBundleCache = new Map<string, WorldAssetBundle>();
const inflightLoads = new Map<string, Promise<WorldAssetBundle>>();

function seededRand(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

function makeCacheUrl(worldId: string, part: 'sky' | 'ground' | 'detail' | 'thumb'): string {
  return `https://zapp-reality-cache.local/v${CURRENT_ASSET_VERSION}/${encodeURIComponent(worldId)}/${part}`;
}

function readManifestFromStorage(): Record<string, WorldAssetCacheEntry> {
  if (typeof localStorage === 'undefined') return {};
  try {
    const raw = localStorage.getItem(MANIFEST_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, WorldAssetCacheEntry>;
    if (!parsed || typeof parsed !== 'object') return {};
    const valid: Record<string, WorldAssetCacheEntry> = {};
    for (const [id, entry] of Object.entries(parsed)) {
      if (entry && entry.version === CURRENT_ASSET_VERSION && typeof entry.sizeBytes === 'number') {
        valid[id] = entry;
      }
    }
    return valid;
  } catch {
    return {};
  }
}

function writeManifestToStorage(manifest: Record<string, WorldAssetCacheEntry>): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(MANIFEST_STORAGE_KEY, JSON.stringify(manifest));
  } catch {
    // Storage quota exceeded — ignore gracefully while keeping in-memory cache working
  }
}

function paintSkyEquirectCanvas(recipe: World3dTextureRecipe, seedBase: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const grad = ctx.createLinearGradient(0, 0, 0, canvas.height);
  grad.addColorStop(0, recipe.skyStops[0]);
  grad.addColorStop(0.55, recipe.skyStops[1]);
  grad.addColorStop(1, recipe.skyStops[2]);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Add subtle atmospheric stars, clouds, or depth glow depending on world pattern
  if (recipe.pattern === 'nebula' || recipe.pattern === 'windows' || recipe.pattern === 'neon') {
    for (let i = 0; i < 160; i += 1) {
      const sx = seededRand(i * 11 + seedBase) * canvas.width;
      const sy = seededRand(i * 17 + seedBase) * (canvas.height * 0.65);
      const r = 0.6 + seededRand(i * 7 + seedBase) * 1.4;
      ctx.fillStyle = `rgba(255,255,255,${0.35 + seededRand(i * 3) * 0.6})`;
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // Soft horizon mist band + atmospheric cloud streaks
    for (let i = 0; i < 14; i += 1) {
      const cx = seededRand(i * 13 + seedBase) * canvas.width;
      const cy = 48 + seededRand(i * 23 + seedBase) * 84;
      const rx = 44 + seededRand(i * 5 + seedBase) * 56;
      const ry = 10 + seededRand(i * 9 + seedBase) * 14;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  return canvas;
}

function paintPbrSurfaceCanvas(
  baseHex: string,
  accentHex: string,
  pattern: World3dTextureRecipe['pattern'],
  isDetail: boolean,
  seedBase: number,
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);

  if (pattern === 'windows' && isDetail) {
    // Lit architectural skyscraper windows atlas (tileable)
    const cols = 8;
    const rows = 16;
    const cellW = 256 / cols;
    const cellH = 256 / rows;
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        const roll = seededRand(r * 31 + c * 17 + seedBase);
        if (roll > 0.34) {
          ctx.globalAlpha = 0.35 + roll * 0.65;
          ctx.fillStyle = accentHex;
          ctx.fillRect(c * cellW + 5, r * cellH + 4, cellW - 10, cellH - 8);
        }
      }
    }
    ctx.globalAlpha = 1;
    return canvas;
  }

  if (pattern === 'neon' && isDetail) {
    ctx.fillStyle = accentHex;
    for (let y = 12; y < 256; y += 32) {
      ctx.globalAlpha = 0.72;
      ctx.fillRect(0, y, 256, 4);
      ctx.globalAlpha = 0.25;
      ctx.fillRect(0, y - 3, 256, 10);
    }
    ctx.globalAlpha = 1;
    return canvas;
  }

  if (pattern === 'marble') {
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 1.6;
    for (let v = 0; v < 18; v += 1) {
      ctx.globalAlpha = 0.24;
      ctx.beginPath();
      let x = seededRand(v * 7 + seedBase) * 256;
      let y = 0;
      ctx.moveTo(x, y);
      for (let step = 1; step <= 8; step += 1) {
        x += (seededRand(v * 19 + step) - 0.5) * 34;
        y = (step / 8) * 256;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    return canvas;
  }

  if (pattern === 'water') {
    // Flowing vertical stream highlights for waterfall & lagoon ripples
    for (let i = 0; i < 65; i += 1) {
      const x = seededRand(i * 11 + seedBase) * 256;
      const y = seededRand(i * 19 + seedBase) * 256;
      const h = 18 + seededRand(i * 5 + seedBase) * 52;
      ctx.fillStyle = accentHex;
      ctx.globalAlpha = 0.16 + seededRand(i * 3) * 0.28;
      ctx.fillRect(x, y, 3, h);
    }
    ctx.globalAlpha = 1;
    return canvas;
  }

  // Organic multi-octave speckle & soft grain for terrain, rock, sand, snow, foliage, coral, nebula
  for (let i = 0; i < 420; i += 1) {
    const x = seededRand(i * 13 + seedBase) * 256;
    const y = seededRand(i * 29 + seedBase) * 256;
    const r = 2 + seededRand(i * 7 + seedBase) * 10;
    ctx.fillStyle = accentHex;
    ctx.globalAlpha = 0.06 + seededRand(i * 3 + seedBase) * 0.16;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  return canvas;
}

function paint3dWorldThumbnail(worldId: string): string {
  const world = getWorld3dById(worldId);
  const { textureRecipe: recipe } = world;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 160;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const grad = ctx.createLinearGradient(0, 0, 0, 160);
  grad.addColorStop(0, recipe.skyStops[0]);
  grad.addColorStop(0.55, recipe.skyStops[1]);
  grad.addColorStop(1, recipe.skyStops[2]);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 160);

  // Depth horizon plane + stylized 3D perspective lines so thumbnail reflects real 3D spatial depth
  ctx.fillStyle = recipe.groundBase;
  ctx.fillRect(0, 108, 256, 52);

  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.lineWidth = 1;
  for (let i = -4; i <= 4; i += 1) {
    ctx.beginPath();
    ctx.moveTo(128 + i * 12, 108);
    ctx.lineTo(128 + i * 48, 160);
    ctx.stroke();
  }

  // Iconic focal landmark silhouette matching world
  ctx.fillStyle = recipe.detailAccent;
  ctx.globalAlpha = 0.85;
  if (worldId === 'world3d_paris_evening') {
    ctx.fillStyle = '#18181b';
    ctx.beginPath();
    ctx.moveTo(182, 22);
    ctx.lineTo(198, 112);
    ctx.lineTo(166, 112);
    ctx.closePath();
    ctx.fill();
  } else if (worldId === 'world3d_dubai_skyline') {
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.moveTo(92, 18);
    ctx.lineTo(106, 112);
    ctx.lineTo(78, 112);
    ctx.closePath();
    ctx.fill();
  } else if (worldId === 'world3d_space_environment') {
    ctx.beginPath();
    ctx.arc(174, 54, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#e9d5ff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(174, 54, 42, 10, -0.25, 0, Math.PI * 2);
    ctx.stroke();
  } else if (worldId === 'world3d_waterfall_world') {
    ctx.fillRect(108, 28, 40, 84);
  } else if (worldId === 'world3d_mountain_valley' || worldId === 'world3d_snow_mountains') {
    ctx.fillStyle = recipe.detailBase;
    ctx.beginPath();
    ctx.moveTo(0, 110);
    ctx.lineTo(72, 42);
    ctx.lineTo(148, 92);
    ctx.lineTo(208, 36);
    ctx.lineTo(256, 110);
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.arc(186, 46, 16, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  return canvas.toDataURL('image/jpeg', 0.84);
}

function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve) => {
    if (typeof canvas.toBlob === 'function') {
      canvas.toBlob(
        (blob) => {
          resolve(blob || new Blob([''], { type: 'image/png' }));
        },
        'image/png',
      );
    } else {
      resolve(new Blob([''], { type: 'image/png' }));
    }
  });
}

async function blobToCanvas(blob: Blob): Promise<HTMLCanvasElement | null> {
  if (typeof document === 'undefined') return null;
  try {
    const url = URL.createObjectURL(blob);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Failed to decode cached asset image'));
        el.src = url;
      });
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth || 256;
      canvas.height = img.naturalHeight || 256;
      const ctx = canvas.getContext('2d');
      ctx?.drawImage(img, 0, 0);
      return canvas;
    } finally {
      URL.revokeObjectURL(url);
    }
  } catch {
    return null;
  }
}

async function loadBundleFromCacheStorage(worldId: string): Promise<WorldAssetBundle | null> {
  if (typeof caches === 'undefined') return null;
  try {
    const cache = await caches.open(CACHE_STORAGE_NAME);
    const [skyRes, groundRes, detailRes, thumbRes] = await Promise.all([
      cache.match(makeCacheUrl(worldId, 'sky')),
      cache.match(makeCacheUrl(worldId, 'ground')),
      cache.match(makeCacheUrl(worldId, 'detail')),
      cache.match(makeCacheUrl(worldId, 'thumb')),
    ]);
    if (!skyRes || !groundRes || !detailRes || !thumbRes) return null;

    const [skyBlob, groundBlob, detailBlob, thumbText] = await Promise.all([
      skyRes.blob(),
      groundRes.blob(),
      detailRes.blob(),
      thumbRes.text(),
    ]);
    const [skyCanvas, groundCanvas, detailCanvas] = await Promise.all([
      blobToCanvas(skyBlob),
      blobToCanvas(groundBlob),
      blobToCanvas(detailBlob),
    ]);
    if (!skyCanvas || !groundCanvas || !detailCanvas) return null;

    const sizeBytes = skyBlob.size + groundBlob.size + detailBlob.size + thumbText.length;
    const manifest = readManifestFromStorage();
    return {
      worldId,
      version: CURRENT_ASSET_VERSION,
      skyCanvas,
      groundCanvas,
      detailCanvas,
      thumbnailDataUrl: thumbText,
      sizeBytes,
      cachedAt: manifest[worldId]?.cachedAt || Date.now(),
    };
  } catch {
    return null;
  }
}

async function saveBundleToCacheStorage(bundle: WorldAssetBundle): Promise<number> {
  const [skyBlob, groundBlob, detailBlob] = await Promise.all([
    canvasToPngBlob(bundle.skyCanvas),
    canvasToPngBlob(bundle.groundCanvas),
    canvasToPngBlob(bundle.detailCanvas),
  ]);
  const totalBytes = skyBlob.size + groundBlob.size + detailBlob.size + bundle.thumbnailDataUrl.length;

  if (typeof caches !== 'undefined') {
    try {
      const cache = await caches.open(CACHE_STORAGE_NAME);
      await Promise.all([
        cache.put(makeCacheUrl(bundle.worldId, 'sky'), new Response(skyBlob, { headers: { 'Content-Type': 'image/png' } })),
        cache.put(makeCacheUrl(bundle.worldId, 'ground'), new Response(groundBlob, { headers: { 'Content-Type': 'image/png' } })),
        cache.put(makeCacheUrl(bundle.worldId, 'detail'), new Response(detailBlob, { headers: { 'Content-Type': 'image/png' } })),
        cache.put(makeCacheUrl(bundle.worldId, 'thumb'), new Response(bundle.thumbnailDataUrl, { headers: { 'Content-Type': 'text/plain' } })),
      ]);
    } catch {
      // Ignore CacheStorage quota restriction
    }
  }

  const manifest = readManifestFromStorage();
  manifest[bundle.worldId] = {
    worldId: bundle.worldId,
    version: CURRENT_ASSET_VERSION,
    sizeBytes: totalBytes,
    textureCount: 3,
    cachedAt: bundle.cachedAt,
  };
  writeManifestToStorage(manifest);
  return totalBytes;
}

export function getWorldThumbnailFast(worldId: string): string {
  const inMemory = memoryBundleCache.get(worldId);
  if (inMemory?.thumbnailDataUrl) return inMemory.thumbnailDataUrl;
  const cachedThumb = fastThumbCache.get(worldId);
  if (cachedThumb) return cachedThumb;
  if (typeof document === 'undefined') return '';
  const url = paint3dWorldThumbnail(worldId);
  fastThumbCache.set(worldId, url);
  return url;
}

const fastThumbCache = new Map<string, string>();

export function getCachedWorldManifest(): Record<string, WorldAssetCacheEntry> {
  return readManifestFromStorage();
}

export function isWorldCached(worldId: string): boolean {
  if (memoryBundleCache.has(worldId)) return true;
  const manifest = readManifestFromStorage();
  return Boolean(manifest[worldId]);
}

export function getWorldCacheTotalBytes(): number {
  const manifest = readManifestFromStorage();
  return Object.values(manifest).reduce((sum, entry) => sum + (entry.sizeBytes || 0), 0);
}

export function formatAssetBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.round(kb)} KB`;
  return `${(kb / 1024).toFixed(1)} MB`;
}

/**
 * Loads a world's procedural 3D textures from memory cache or persistent CacheStorage,
 * only building & storing once per world ID so switching worlds never re-downloads repeatedly.
 */
export async function ensureWorldAssetsCached(worldId: string): Promise<WorldAssetBundle> {
  const inMemory = memoryBundleCache.get(worldId);
  if (inMemory) {
    return inMemory;
  }

  const pending = inflightLoads.get(worldId);
  if (pending) {
    return pending;
  }

  const loadPromise = (async (): Promise<WorldAssetBundle> => {
    const persisted = await loadBundleFromCacheStorage(worldId);
    if (persisted) {
      memoryBundleCache.set(worldId, persisted);
      return persisted;
    }

    const world = getWorld3dById(worldId);
    const seedBase = WORLDS_3D_PRESETS.findIndex((w) => w.id === world.id) * 97 + 13;
    const { textureRecipe: recipe } = world;

    const skyCanvas = paintSkyEquirectCanvas(recipe, seedBase);
    const groundCanvas = paintPbrSurfaceCanvas(
      recipe.groundBase,
      recipe.groundAccent,
      recipe.pattern,
      false,
      seedBase + 11,
    );
    const detailCanvas = paintPbrSurfaceCanvas(
      recipe.detailBase,
      recipe.detailAccent,
      recipe.pattern,
      true,
      seedBase + 37,
    );
    const thumbnailDataUrl = paint3dWorldThumbnail(world.id);
    const cachedAt = Date.now();

    const bundle: WorldAssetBundle = {
      worldId: world.id,
      version: CURRENT_ASSET_VERSION,
      skyCanvas,
      groundCanvas,
      detailCanvas,
      thumbnailDataUrl,
      sizeBytes: 0,
      cachedAt,
    };

    bundle.sizeBytes = await saveBundleToCacheStorage(bundle);
    memoryBundleCache.set(world.id, bundle);
    return bundle;
  })();

  inflightLoads.set(worldId, loadPromise);
  try {
    return await loadPromise;
  } finally {
    inflightLoads.delete(worldId);
  }
}

export async function downloadWorldAsset(worldId: string): Promise<WorldAssetCacheEntry> {
  const bundle = await ensureWorldAssetsCached(worldId);
  return {
    worldId: bundle.worldId,
    version: bundle.version,
    sizeBytes: bundle.sizeBytes,
    textureCount: 3,
    cachedAt: bundle.cachedAt,
  };
}

export async function downloadAllWorldAssets(
  onProgress?: (completed: number, total: number) => void,
): Promise<WorldAssetCacheEntry[]> {
  const entries: WorldAssetCacheEntry[] = [];
  const total = WORLDS_3D_PRESETS.length;
  for (let i = 0; i < total; i += 1) {
    const entry = await downloadWorldAsset(WORLDS_3D_PRESETS[i].id);
    entries.push(entry);
    onProgress?.(i + 1, total);
  }
  return entries;
}

export async function removeCachedWorldAsset(worldId: string): Promise<void> {
  memoryBundleCache.delete(worldId);
  const manifest = readManifestFromStorage();
  delete manifest[worldId];
  writeManifestToStorage(manifest);

  if (typeof caches !== 'undefined') {
    try {
      const cache = await caches.open(CACHE_STORAGE_NAME);
      await Promise.all([
        cache.delete(makeCacheUrl(worldId, 'sky')),
        cache.delete(makeCacheUrl(worldId, 'ground')),
        cache.delete(makeCacheUrl(worldId, 'detail')),
        cache.delete(makeCacheUrl(worldId, 'thumb')),
      ]);
    } catch {
      // Ignore cache delete race
    }
  }
}

export async function clearAllCachedWorldAssets(): Promise<void> {
  memoryBundleCache.clear();
  writeManifestToStorage({});
  if (typeof caches !== 'undefined') {
    try {
      await caches.delete(CACHE_STORAGE_NAME);
    } catch {
      // Ignore cache delete failure
    }
  }
}
