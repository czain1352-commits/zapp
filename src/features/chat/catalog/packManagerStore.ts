import { preloadAssetUrls, resolveZappAssetUrl } from './assetUrl';
import { STICKER_PACK_BY_ID, STUDIO_STICKER_BY_ID } from './stickerCatalog';

const SAVED_PACKS_KEY = 'zapp_sticker_packs_saved_v1';
const FAV_PACKS_KEY = 'zapp_sticker_packs_favs_v1';
const SEND_MODE_KEY = 'zapp_studio_send_mode_v1';
const STUDIO_CACHE_NAME = 'zapp-studio-packs-v1';

export type StudioSendMode = 'preview' | 'instant';

const DEFAULT_SAVED_PACKS = ['zapp_3d_founders', 'zappy', 'reactions', 'party', 'cozy'];

function safeReadStringArray(key: string, fallback: string[]): string[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return fallback;
    return parsed.filter((x): x is string => typeof x === 'string' && x.length > 0);
  } catch {
    return fallback;
  }
}

function safeWriteJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota/sandbox failures
  }
}

export function loadSavedPackIds(): string[] {
  const list = safeReadStringArray(SAVED_PACKS_KEY, DEFAULT_SAVED_PACKS);
  return Array.from(new Set(list.filter((id) => Boolean(STICKER_PACK_BY_ID[id]))));
}

export function loadFavoritePackIds(): string[] {
  const list = safeReadStringArray(FAV_PACKS_KEY, ['zapp_3d_founders']);
  return Array.from(new Set(list.filter((id) => Boolean(STICKER_PACK_BY_ID[id]))));
}

export function toggleFavoritePackId(packId: string): string[] {
  if (!STICKER_PACK_BY_ID[packId]) return loadFavoritePackIds();
  const cur = loadFavoritePackIds();
  const next = cur.includes(packId)
    ? cur.filter((id) => id !== packId)
    : [packId, ...cur].slice(0, 64);
  safeWriteJson(FAV_PACKS_KEY, next);
  return next;
}

export function loadStudioSendMode(): StudioSendMode {
  try {
    const raw = localStorage.getItem(SEND_MODE_KEY);
    return raw === 'instant' ? 'instant' : 'preview';
  } catch {
    return 'preview';
  }
}

export function saveStudioSendMode(mode: StudioSendMode): StudioSendMode {
  try {
    localStorage.setItem(SEND_MODE_KEY, mode);
  } catch {
    // Ignore storage failures
  }
  return mode;
}

function collectPackAssetUrls(packId: string): string[] {
  const pack = STICKER_PACK_BY_ID[packId];
  if (!pack) return [];
  const urls: string[] = [];
  if (pack.coverThumbPath) urls.push(resolveZappAssetUrl(pack.coverThumbPath));
  for (const sid of pack.stickerIds) {
    const entry = STUDIO_STICKER_BY_ID[sid];
    if (entry?.thumbPath) urls.push(resolveZappAssetUrl(entry.thumbPath));
    if (entry?.fullPath) urls.push(resolveZappAssetUrl(entry.fullPath));
  }
  return Array.from(new Set(urls.filter(Boolean)));
}

/**
 * Saves a pack locally and gently caches its real raster assets (if any)
 * via the browser Cache API so offline & repeat opens are instantaneous.
 */
export async function saveAndCacheStickerPack(
  packId: string,
): Promise<{ savedIds: string[]; cachedAssets: number; cacheSupported: boolean }> {
  const pack = STICKER_PACK_BY_ID[packId];
  if (!pack || pack.status !== 'generated') {
    return { savedIds: loadSavedPackIds(), cachedAssets: 0, cacheSupported: false };
  }

  const cur = loadSavedPackIds();
  const next = cur.includes(packId) ? cur : [packId, ...cur];
  safeWriteJson(SAVED_PACKS_KEY, next);

  const urls = collectPackAssetUrls(packId);
  let cachedAssets = 0;
  let cacheSupported = false;

  if (urls.length > 0 && typeof window !== 'undefined' && 'caches' in window) {
    cacheSupported = true;
    try {
      const cache = await window.caches.open(STUDIO_CACHE_NAME);
      for (const url of urls.slice(0, 48)) {
        try {
          const existing = await cache.match(url);
          if (!existing) {
            const res = await fetch(url);
            if (res.ok) {
              await cache.put(url, res);
            }
          }
          cachedAssets += 1;
        } catch {
          // Non-fatal per-asset cache miss
        }
      }
    } catch {
      cacheSupported = false;
    }
  }

  if (urls.length > 0) {
    void preloadAssetUrls(urls, { concurrency: 4, maxCount: 24 });
  }

  return { savedIds: next, cachedAssets, cacheSupported };
}

/**
 * Removes a pack from the user's saved library and evicts its cached raster URLs.
 */
export async function removeSavedStickerPack(packId: string): Promise<string[]> {
  const cur = loadSavedPackIds();
  const next = cur.filter((id) => id !== packId);
  safeWriteJson(SAVED_PACKS_KEY, next);

  const urls = collectPackAssetUrls(packId);
  if (urls.length > 0 && typeof window !== 'undefined' && 'caches' in window) {
    try {
      const cache = await window.caches.open(STUDIO_CACHE_NAME);
      await Promise.all(urls.map((url) => cache.delete(url)));
    } catch {
      // Non-fatal cache cleanup error
    }
  }
  return next;
}
