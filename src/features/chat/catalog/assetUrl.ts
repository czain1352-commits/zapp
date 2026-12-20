/**
 * Resolves public asset URLs safely across local dev (`./`), root (`/`),
 * and GitHub Pages subpath builds (`/zapp/`), as well as Node unit tests.
 */
export function resolveZappAssetUrl(relativePath?: string): string {
  if (!relativePath) return '';
  if (
    relativePath.startsWith('http://') ||
    relativePath.startsWith('https://') ||
    relativePath.startsWith('data:') ||
    relativePath.startsWith('blob:')
  ) {
    return relativePath;
  }

  const cleanRel = relativePath.replace(/^\.?\//, '');
  let base = './';
  try {
    const envBase = (import.meta as { env?: { BASE_URL?: string } })?.env?.BASE_URL;
    if (typeof envBase === 'string' && envBase.trim()) {
      base = envBase.trim();
    }
  } catch {
    base = './';
  }

  if (base === './' || base === '.') {
    return `./${cleanRel}`;
  }
  if (base === '/') {
    return `/${cleanRel}`;
  }
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  return `${normalizedBase}${cleanRel}`;
}

const loadedAssets = new Set<string>();
const inflightPreloads = new Map<string, Promise<boolean>>();

export function isAssetUrlLoaded(url: string): boolean {
  return loadedAssets.has(url);
}

export function markAssetUrlLoaded(url: string): void {
  if (url) loadedAssets.add(url);
}

export function getLoadedAssetCount(): number {
  return loadedAssets.size;
}

/**
 * Gently preloads a bounded batch of image URLs (with small concurrency)
 * so opening a pack never floods the network or tries to fetch thousands of assets.
 */
export async function preloadAssetUrls(
  urls: string[],
  options?: { concurrency?: number; maxCount?: number; signal?: AbortSignal },
): Promise<{ loaded: number; failed: number }> {
  if (typeof Image === 'undefined') {
    return { loaded: 0, failed: 0 };
  }
  const concurrency = Math.max(1, Math.min(options?.concurrency ?? 4, 8));
  const maxCount = Math.max(1, options?.maxCount ?? 24);
  const queue = Array.from(new Set(urls.filter((u) => u && !loadedAssets.has(u)))).slice(0, maxCount);

  let loaded = 0;
  let failed = 0;
  let idx = 0;

  const loadOne = (url: string): Promise<boolean> => {
    if (loadedAssets.has(url)) return Promise.resolve(true);
    const existing = inflightPreloads.get(url);
    if (existing) return existing;

    const promise = new Promise<boolean>((resolve) => {
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => {
        loadedAssets.add(url);
        inflightPreloads.delete(url);
        resolve(true);
      };
      img.onerror = () => {
        inflightPreloads.delete(url);
        resolve(false);
      };
      img.src = url;
    });
    inflightPreloads.set(url, promise);
    return promise;
  };

  const worker = async () => {
    while (idx < queue.length) {
      if (options?.signal?.aborted) return;
      const current = queue[idx];
      idx += 1;
      const ok = await loadOne(current);
      if (ok) loaded += 1;
      else failed += 1;
    }
  };

  await Promise.all(Array.from({ length: Math.min(concurrency, queue.length) }, () => worker()));
  return { loaded, failed };
}
