/**
 * Shared HTTPS Backend Origin Resolver & Strict CORS Allowlist Policy.
 * Pure, dependency-free, compatible with Vite browser builds, Node 22 ESM, and tests.
 */

export const DEFAULT_ALLOWED_CORS_ORIGINS: ReadonlyArray<string> = [
  'https://czain1352-commits.github.io',
  'capacitor://localhost',
  'https://localhost',
  'http://localhost',
];

export function isStaticGitHubPagesHost(hostname?: string): boolean {
  const host = (
    hostname ?? (typeof window !== 'undefined' ? window.location.hostname : '')
  )
    .trim()
    .toLowerCase();
  return host.endsWith('.github.io') || host === 'github.io';
}

/**
 * Validates and normalizes an external backend origin (e.g. from VITE_API_BASE_URL).
 * Requires https: for any non-localhost host; rejects credentials, query strings, hashes, and wildcards.
 */
export function normalizeApiBaseUrl(raw?: string | null): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed === '*') return null;

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  if (parsed.username || parsed.password || parsed.search || parsed.hash) {
    return null;
  }

  const host = parsed.hostname.toLowerCase();
  const isLocalHost = host === 'localhost' || host === '127.0.0.1';
  if (parsed.protocol !== 'https:' && !(isLocalHost && parsed.protocol === 'http:')) {
    return null;
  }

  const cleanPath = parsed.pathname.replace(/\/+$/, '');
  return `${parsed.origin}${cleanPath}`;
}

function readConfiguredEnvApiBase(): string | null {
  try {
    const metaEnv = (import.meta as unknown as { env?: Record<string, unknown> })?.env;
    if (metaEnv && typeof metaEnv.VITE_API_BASE_URL === 'string') {
      return normalizeApiBaseUrl(metaEnv.VITE_API_BASE_URL);
    }
  } catch {
    // Node/non-Vite execution
  }
  return null;
}

export function getConfiguredApiBaseUrl(explicitBase?: string | null): string | null {
  if (explicitBase !== undefined) {
    return normalizeApiBaseUrl(explicitBase);
  }
  return readConfiguredEnvApiBase();
}

/**
 * Resolves an `/api/...` path against the configured persistent HTTPS backend origin.
 * - On static GitHub Pages with NO `VITE_API_BASE_URL` configured, returns `null` so callers
 *   fail honestly instead of sending broken requests to GitHub Pages (which returns 404 HTML).
 * - On same-origin Express deployments (Cloud Run / dev), returns the relative `/api/...` path.
 */
export function resolveApiUrl(
  apiPath: string,
  options?: { apiBaseUrl?: string | null; hostname?: string },
): string | null {
  const cleanPath = apiPath.startsWith('/') ? apiPath : `/${apiPath}`;
  if (!cleanPath.startsWith('/api/')) {
    return null;
  }

  const base = getConfiguredApiBaseUrl(options?.apiBaseUrl);
  if (base) {
    return `${base}${cleanPath}`;
  }

  if (isStaticGitHubPagesHost(options?.hostname)) {
    return null;
  }

  return cleanPath;
}

export function isBackendApiAvailable(options?: {
  apiBaseUrl?: string | null;
  hostname?: string;
}): boolean {
  return resolveApiUrl('/api/health', options) !== null;
}

export function parseAllowedCorsOrigins(extraCsv?: string | null, appUrl?: string | null): Set<string> {
  const set = new Set<string>(DEFAULT_ALLOWED_CORS_ORIGINS);
  const candidates: string[] = [];
  if (typeof appUrl === 'string' && appUrl.trim()) {
    candidates.push(appUrl.trim());
  }
  if (typeof extraCsv === 'string' && extraCsv.trim()) {
    candidates.push(...extraCsv.split(','));
  }
  for (const item of candidates) {
    const normalized = normalizeApiBaseUrl(item);
    if (normalized) {
      try {
        set.add(new URL(normalized).origin);
      } catch {
        // Skip invalid origin
      }
    }
  }
  return set;
}

/**
 * Strict origin check for CORS on authenticated `/api/*` routes.
 * Never returns `*`. Allows same-origin requests or exact allowlisted origins.
 */
export function isAllowedCorsOrigin(params: {
  origin: string | undefined;
  allowedOrigins: Set<string>;
  requestHost?: string;
}): string | null {
  if (!params.origin || params.origin === 'null') return null;
  const trimmed = params.origin.trim();
  if (trimmed === '*') return null;

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  // WHATWG URL.origin returns "null" for non-special schemes like capacitor:.
  const normalizedOrigin =
    parsed.protocol === 'capacitor:'
      ? `${parsed.protocol}//${parsed.host}`
      : parsed.origin;
  if (
    parsed.username ||
    parsed.password ||
    parsed.search ||
    parsed.hash ||
    normalizedOrigin !== trimmed
  ) {
    return null;
  }

  if (params.allowedOrigins.has(normalizedOrigin)) {
    return normalizedOrigin;
  }

  // Allow exact same-host origin (handles reverse-proxied Cloud Run URLs)
  if (
    params.requestHost &&
    (parsed.protocol === 'https:' || parsed.protocol === 'http:')
  ) {
    const hostClean = params.requestHost.split(',')[0].trim().toLowerCase();
    if (hostClean && parsed.host.toLowerCase() === hostClean) {
      return normalizedOrigin;
    }
  }

  return null;
}
