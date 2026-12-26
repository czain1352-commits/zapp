/**
 * Zapp Universal Game Connector — Pure Policy, Validation & Bridge Protocol
 *
 * Shared between client UI, UniversalGameBridge, Express server, and unit tests.
 * Zero Node-only imports so it bundles cleanly in both browser and server runtimes.
 */

export const ZAPP_GAME_SDK_VERSION = '1.0.0';
export const ZAPP_GAME_BRIDGE_PROTOCOL = 'zapp-game-bridge/v1';

export type GameIntegrationType = 'web' | 'sdk' | 'api' | 'deep_link';
export type GameConnectionStatus = 'connected' | 'pending' | 'error' | 'disconnected';
export type GameAuthMethod = 'none' | 'signed_session_token' | 'oauth_bearer' | 'api_hmac';
export type GameLaunchMode = 'iframe_sandbox' | 'external_tab' | 'deep_link' | 'api_headless';
export type GamePlatform = 'web' | 'android' | 'ios' | 'desktop';
export type GameConnectionMethod = 'https_iframe' | 'https_redirect' | 'sdk_postmessage' | 'rest_api' | 'app_link';
export type GamePublishState = 'draft' | 'published' | 'unpublished' | 'scheduled';
export type ConnectedGameSessionStatus = 'waiting' | 'active' | 'closed' | 'expired' | 'game_unpublished';
export type ConnectedGameInviteStatus = 'pending' | 'accepted' | 'declined' | 'expired' | 'cancelled';

export const GAME_PUBLISH_STATES: readonly GamePublishState[] = [
  'draft',
  'published',
  'unpublished',
  'scheduled',
];

export const GAME_INTEGRATION_TYPES: readonly GameIntegrationType[] = [
  'web',
  'sdk',
  'api',
  'deep_link',
];

export const GAME_CONNECTION_STATUSES: readonly GameConnectionStatus[] = [
  'connected',
  'pending',
  'error',
  'disconnected',
];

export const GAME_AUTH_METHODS: readonly GameAuthMethod[] = [
  'none',
  'signed_session_token',
  'oauth_bearer',
  'api_hmac',
];

export const GAME_LAUNCH_MODES: readonly GameLaunchMode[] = [
  'iframe_sandbox',
  'external_tab',
  'deep_link',
  'api_headless',
];

export const GAME_PLATFORMS: readonly GamePlatform[] = ['web', 'android', 'ios', 'desktop'];

export const GAME_CONNECTION_METHODS: readonly GameConnectionMethod[] = [
  'https_iframe',
  'https_redirect',
  'sdk_postmessage',
  'rest_api',
  'app_link',
];

export const GAME_BRIDGE_EVENT_TYPES = [
  'GAME_LAUNCHED',
  'GAME_READY',
  'GAME_CLOSED',
  'PLAYER_AUTHENTICATED',
  'LEVEL_COMPLETED',
  'SCORE_UPDATED',
  'ACHIEVEMENT_UNLOCKED',
  'GAME_PROGRESS_UPDATED',
  'SESSION_EXPIRED',
] as const;

export type GameBridgeEventType = (typeof GAME_BRIDGE_EVENT_TYPES)[number];

export interface ConnectedGameRecord {
  id: string;
  name: string;
  description: string;
  logoUrl: string;
  coverImageUrl: string;
  gameUrl: string;
  integrationType: GameIntegrationType;
  packageIdentifier: string;
  version: string;
  supportedPlatforms: GamePlatform[];
  connectionMethod: GameConnectionMethod;
  authMethod: GameAuthMethod;
  launchMode: GameLaunchMode;
  status: GameConnectionStatus;
  active: boolean;
  /** Strictly false by default; public Connected Games only shows explicitly published games. */
  publishedToHub: boolean;
  publishState?: GamePublishState;
  enabled?: boolean;
  multiplayerSupported?: boolean;
  featured?: boolean;
  scheduledPublishAtMs?: number;
  publishedAtMs?: number;
  maxPlayers?: number;
  lastDiagnosticMessage: string;
  lastTestedAtMs: number;
  createdByUid: string;
  updatedByUid: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface GameSdkConfig {
  sdkVersion: string;
  sessionTtlMinutes: number;
  emitScoreEvents: boolean;
  emitAchievementEvents: boolean;
  emitProgressEvents: boolean;
  sandboxPermissions: string[];
}

export interface GameApiConfig {
  apiBaseUrl: string;
  webhookCallbackUrl: string;
  syncIntervalSeconds: number;
  maxScorePerEvent: number;
  /** Public key prefix (never the full secret). */
  apiKeyPrefix: string;
  /** Whether a hashed API/HMAC secret is currently configured on the server. */
  hasApiSecret: boolean;
  secretRotatedAtMs: number;
}

export interface GameDeepLinkConfig {
  androidScheme: string;
  iosScheme: string;
  fallbackUrl: string;
  fallbackMessage: string;
}

export interface GameConfigurationRecord {
  gameId: string;
  allowedOrigins: string[];
  sdkConfig: GameSdkConfig;
  apiConfig: GameApiConfig;
  deepLinkConfig: GameDeepLinkConfig;
  updatedByUid: string;
  updatedAt?: string;
}

/** Public-safe non-secret summary used inside future Games Hub contracts. */
export interface FutureHubGameListing {
  id: string;
  name: string;
  description: string;
  logoUrl: string;
  coverImageUrl: string;
  integrationType: GameIntegrationType;
  launchMode: GameLaunchMode;
  supportedPlatforms: GamePlatform[];
  version: string;
  externalOrigin: string;
  publishedAtMs: number;
}

/** Sanitized public-only record mirrored to `publishedGames/{gameId}`. Never contains secrets or admin config. */
export interface PublishedGameRecord {
  id: string;
  name: string;
  description: string;
  logoUrl: string;
  coverImageUrl: string;
  gameUrl: string;
  integrationType: GameIntegrationType;
  launchMode: GameLaunchMode;
  supportedPlatforms: GamePlatform[];
  version: string;
  externalOrigin: string;
  allowedOrigins: string[];
  multiplayerSupported: boolean;
  featured: boolean;
  enabled: boolean;
  publishState: GamePublishState;
  scheduledPublishAtMs: number;
  publishedAtMs: number;
  maxPlayers: number;
  sessionTtlMinutes: number;
  sandboxPermissions: string[];
  fallbackUrl: string;
  fallbackMessage: string;
  androidScheme: string;
  iosScheme: string;
  updatedAtMs: number;
}

export interface GamePublishPatchInput {
  publishState?: GamePublishState;
  enabled?: boolean;
  multiplayerSupported?: boolean;
  featured?: boolean;
  scheduledPublishAtMs?: number;
  maxPlayers?: number;
}

export interface ConnectedGameSessionRecord {
  id: string;
  sessionId: string;
  gameId: string;
  gameName: string;
  gameLogoUrl: string;
  hostUid: string;
  hostName: string;
  invitedUids: string[];
  participantUids: string[];
  status: ConnectedGameSessionStatus;
  multiplayer: boolean;
  origin: string;
  maxPlayers: number;
  createdAtMs: number;
  expiresAtMs: number;
  updatedAtMs: number;
}

export interface ConnectedGameInviteRecord {
  id: string;
  sessionId: string;
  gameId: string;
  gameName: string;
  gameLogoUrl: string;
  fromUid: string;
  fromName: string;
  toUid: string;
  toName: string;
  status: ConnectedGameInviteStatus;
  createdAtMs: number;
  expiresAtMs: number;
  updatedAtMs: number;
}

export interface GameSessionRecord {
  id: string;
  gameId: string;
  gameName: string;
  uid: string;
  origin: string;
  status: 'active' | 'closed' | 'expired' | 'revoked';
  isAdminTest: boolean;
  tokenJti: string;
  expiresAtMs: number;
  lastEventType: string;
  lastScore: number;
  lastLevel: number;
  eventCount: number;
  createdAtMs: number;
  updatedAt?: string;
}

export interface GameProgressRecord {
  id: string;
  gameId: string;
  uid: string;
  highestScore: number;
  currentLevel: number;
  levelsCompleted: number;
  progressPercent: number;
  totalSessions: number;
  lastVerifiedSource: 'admin_test' | 'bridge_verified' | 'api_hmac';
  updatedAt?: string;
}

export interface GameAchievementRecord {
  id: string;
  gameId: string;
  uid: string;
  achievementCode: string;
  title: string;
  verifiedSource: 'admin_test' | 'bridge_verified' | 'api_hmac';
  unlockedAtMs: number;
  updatedAt?: string;
}

export interface GameConnectionLogRecord {
  id: string;
  gameId: string;
  gameName: string;
  actorUid: string;
  eventType: string;
  level: 'info' | 'warn' | 'error';
  status: GameConnectionStatus;
  httpStatus: number;
  latencyMs: number;
  diagnosticMessage: string;
  details: string;
  createdAtMs: number;
}

export interface GameConnectorDashboardStats {
  totalConnected: number;
  activeGames: number;
  inactiveGames: number;
  failedConnections: number;
  pendingConnections: number;
  recentSessionsCount: number;
}

export interface GameBridgeEnvelope {
  protocol: typeof ZAPP_GAME_BRIDGE_PROTOCOL;
  eventId: string;
  type: GameBridgeEventType;
  gameId: string;
  sessionId: string;
  timestampMs: number;
  payload: Record<string, unknown>;
}

export interface GameDiagnosticResult {
  status: GameConnectionStatus;
  compatible: boolean;
  iframeCompatible: boolean;
  httpStatus: number;
  latencyMs: number;
  framePolicyHeader: string;
  message: string;
  warnings: string[];
}

export interface GameFormInput {
  name: string;
  description: string;
  logoUrl: string;
  coverImageUrl: string;
  gameUrl: string;
  integrationType: GameIntegrationType;
  packageIdentifier: string;
  version: string;
  supportedPlatforms: GamePlatform[];
  connectionMethod: GameConnectionMethod;
  authMethod: GameAuthMethod;
  launchMode: GameLaunchMode;
  allowedOrigins: string[];
  sdkConfig?: Partial<GameSdkConfig>;
  apiConfig?: Partial<Pick<GameApiConfig, 'apiBaseUrl' | 'webhookCallbackUrl' | 'syncIntervalSeconds' | 'maxScorePerEvent'>>;
  deepLinkConfig?: Partial<GameDeepLinkConfig>;
}

export const DEFAULT_SANDBOX_PERMISSIONS: readonly string[] = [
  'allow-scripts',
  'allow-same-origin',
  'allow-forms',
  'allow-popups',
];

export const ALLOWED_SANDBOX_TOKENS: readonly string[] = [
  'allow-scripts',
  'allow-same-origin',
  'allow-forms',
  'allow-popups',
  'allow-pointer-lock',
  'allow-orientation-lock',
  'allow-fullscreen',
];

export const DEFAULT_SDK_CONFIG: GameSdkConfig = {
  sdkVersion: ZAPP_GAME_SDK_VERSION,
  sessionTtlMinutes: 15,
  emitScoreEvents: true,
  emitAchievementEvents: true,
  emitProgressEvents: true,
  sandboxPermissions: ['allow-scripts', 'allow-forms', 'allow-popups'],
};

export const DEFAULT_API_CONFIG: GameApiConfig = {
  apiBaseUrl: '',
  webhookCallbackUrl: '',
  syncIntervalSeconds: 60,
  maxScorePerEvent: 100000,
  apiKeyPrefix: '',
  hasApiSecret: false,
  secretRotatedAtMs: 0,
};

export const DEFAULT_DEEP_LINK_CONFIG: GameDeepLinkConfig = {
  androidScheme: '',
  iosScheme: '',
  fallbackUrl: '',
  fallbackMessage: 'Install the external game app to continue.',
};

const ID_RE = /^[a-zA-Z0-9_-]{3,80}$/;
const PACKAGE_RE = /^[a-zA-Z0-9._-]{2,128}$/;
const VERSION_RE = /^[0-9]+\.[0-9]+(?:\.[0-9]+)?(?:-[a-zA-Z0-9._-]+)?$/;
const CUSTOM_SCHEME_RE = /^[a-z][a-z0-9+.-]{1,31}:\/\/[a-zA-Z0-9._~:/?#[\]@!$&'()*+,;=%-]{0,200}$/i;
const FORBIDDEN_SCHEMES = new Set([
  'javascript:',
  'data:',
  'vbscript:',
  'file:',
  'blob:',
  'about:',
  'chrome:',
  'chrome-extension:',
  'ftp:',
]);

export function isValidConnectorId(value: string): boolean {
  return ID_RE.test(value.trim());
}

/**
 * Checks whether a hostname or IP literal resolves to loopback, private, link-local,
 * multicast, or cloud metadata address space (SSRF protection).
 */
export function isBlockedInternalHostname(rawHost: string): boolean {
  const host = rawHost.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!host) return true;
  if (
    host === 'localhost' ||
    host === '0.0.0.0' ||
    host === '::' ||
    host === '::1' ||
    host === 'metadata.google.internal' ||
    host === 'metadata' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.home.arpa')
  ) {
    return true;
  }

  // IPv4-mapped IPv6 e.g. ::ffff:127.0.0.1
  if (host.startsWith('::ffff:')) {
    return isBlockedInternalHostname(host.slice(7));
  }

  // Private / reserved IPv4 checks
  const ipv4Match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (ipv4Match) {
    const [a, b, c, d] = ipv4Match.slice(1).map((n) => Number(n));
    if ([a, b, c, d].some((oct) => oct < 0 || oct > 255)) return true;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true; // link-local & cloud metadata 169.254.169.254
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
    if (a >= 224) return true; // multicast/reserved
  }

  // IPv6 unique-local (fc00::/7), link-local (fe80::/10), multicast (ff00::/8)
  if (host.includes(':')) {
    if (
      host.startsWith('fc') ||
      host.startsWith('fd') ||
      host.startsWith('fe8') ||
      host.startsWith('fe9') ||
      host.startsWith('fea') ||
      host.startsWith('feb') ||
      host.startsWith('ff')
    ) {
      return true;
    }
  }

  return false;
}

export function validateExternalHttpsUrl(
  rawUrl: string,
  options: { allowEmpty?: boolean; fieldName?: string } = {},
): { ok: true; url: string; origin: string } | { ok: false; error: string } {
  const field = options.fieldName || 'URL';
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    if (options.allowEmpty) return { ok: true, url: '', origin: '' };
    return { ok: false, error: `${field} is required.` };
  }
  if (trimmed.length > 500) {
    return { ok: false, error: `${field} must be 500 characters or fewer.` };
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: `${field} must be a valid HTTPS URL.` };
  }
  if (parsed.protocol !== 'https:') {
    return { ok: false, error: `${field} must use HTTPS (no http, javascript, data, or file URLs).` };
  }
  if (parsed.username || parsed.password) {
    return { ok: false, error: `${field} must not contain embedded credentials.` };
  }
  if (isBlockedInternalHostname(parsed.hostname)) {
    return { ok: false, error: `${field} cannot target localhost, private networks, or internal metadata hosts.` };
  }
  return { ok: true, url: parsed.toString(), origin: parsed.origin };
}

export function validateDeepLinkUri(
  rawUri: string,
  options: { allowEmpty?: boolean; fieldName?: string } = {},
): { ok: true; uri: string } | { ok: false; error: string } {
  const field = options.fieldName || 'Deep link';
  const trimmed = rawUri.trim();
  if (!trimmed) {
    if (options.allowEmpty) return { ok: true, uri: '' };
    return { ok: false, error: `${field} is required.` };
  }
  if (trimmed.length > 260) {
    return { ok: false, error: `${field} must be 260 characters or fewer.` };
  }
  const lower = trimmed.toLowerCase();
  for (const forbidden of FORBIDDEN_SCHEMES) {
    if (lower.startsWith(forbidden)) {
      return { ok: false, error: `${field} uses a forbidden URI scheme.` };
    }
  }
  if (lower.startsWith('https://')) {
    const res = validateExternalHttpsUrl(trimmed, { fieldName: field });
    if (!res.ok) return res;
    return { ok: true, uri: res.url };
  }
  if (lower.startsWith('http://')) {
    return { ok: false, error: `${field} must use HTTPS or a valid native app scheme (e.g. mygame://open).` };
  }
  if (!CUSTOM_SCHEME_RE.test(trimmed)) {
    return { ok: false, error: `${field} must be a valid native app scheme (e.g. mygame://launch) or HTTPS app link.` };
  }
  return { ok: true, uri: trimmed };
}

export function normalizeOrigin(raw: string): string | null {
  const res = validateExternalHttpsUrl(raw);
  if (!res.ok) return null;
  return res.origin;
}

export function isOriginAllowed(origin: string, allowedOrigins: readonly string[]): boolean {
  if (!origin) return false;
  const normalized = normalizeOrigin(origin);
  if (!normalized) return false;
  return allowedOrigins.some((entry) => normalizeOrigin(entry) === normalized);
}

/**
 * Computes safe iframe `sandbox` attribute tokens, never granting `allow-same-origin`
 * combined with `allow-top-navigation` or unknown directives.
 */
export function buildSafeIframeSandbox(requested: readonly string[] = []): string {
  const allowedSet = new Set(ALLOWED_SANDBOX_TOKENS);
  const tokens = new Set<string>(['allow-scripts']);
  for (const item of requested) {
    const clean = item.trim().toLowerCase();
    if (allowedSet.has(clean)) {
      tokens.add(clean);
    }
  }
  // Never allow top navigation or downloads inside an embedded external game iframe.
  tokens.delete('allow-top-navigation');
  tokens.delete('allow-downloads');
  return Array.from(tokens).join(' ');
}

/**
 * Inspects X-Frame-Options and Content-Security-Policy headers to honestly report
 * whether a third-party HTTPS game permits embedding in an iframe.
 */
export function evaluateIframeHeaders(
  xFrameOptions: string | null | undefined,
  cspHeader: string | null | undefined,
  hostOrigin = '',
): { allowed: boolean; headerSummary: string; reason: string } {
  const xfo = (xFrameOptions || '').trim().toUpperCase();
  if (xfo === 'DENY') {
    return {
      allowed: false,
      headerSummary: `X-Frame-Options: ${xfo}`,
      reason: 'Remote server blocks all iframe embedding via X-Frame-Options: DENY. Switch launch mode to External Tab or ask the game host to allowlist Zapp.',
    };
  }
  if (xfo === 'SAMEORIGIN') {
    return {
      allowed: false,
      headerSummary: `X-Frame-Options: ${xfo}`,
      reason: 'Remote server restricts embedding to its own domain via X-Frame-Options: SAMEORIGIN. Use External Tab launch mode or update remote headers.',
    };
  }

  const csp = (cspHeader || '').trim();
  if (csp) {
    const match = /frame-ancestors\s+([^;]+)/i.exec(csp);
    if (match) {
      const directive = match[1].trim();
      const tokens = directive.split(/\s+/).map((t) => t.toLowerCase());
      if (tokens.includes("'none'")) {
        return {
          allowed: false,
          headerSummary: `CSP frame-ancestors ${directive}`,
          reason: "Remote server blocks iframe embedding via CSP frame-ancestors 'none'. Switch to External Tab launch mode.",
        };
      }
      if (tokens.includes("'self'") && tokens.length === 1) {
        return {
          allowed: false,
          headerSummary: `CSP frame-ancestors ${directive}`,
          reason: "Remote server restricts iframe embedding via CSP frame-ancestors 'self'. Switch to External Tab or ask the host to add Zapp's origin.",
        };
      }
      if (!tokens.includes('*') && hostOrigin) {
        const hostLower = hostOrigin.toLowerCase();
        const permitted = tokens.some((tok) => {
          if (tok === hostLower) return true;
          if (tok.startsWith('https://*.')) {
            const suffix = tok.slice('https://*'.length);
            return hostLower.startsWith('https://') && hostLower.endsWith(suffix);
          }
          return false;
        });
        if (!permitted) {
          return {
            allowed: false,
            headerSummary: `CSP frame-ancestors ${directive}`,
            reason: `Remote CSP frame-ancestors (${directive}) does not appear to include Zapp's origin (${hostOrigin}).`,
          };
        }
      }
      return {
        allowed: true,
        headerSummary: `CSP frame-ancestors ${directive}`,
        reason: 'Remote server declares compatible CSP frame-ancestors policy.',
      };
    }
  }

  return {
    allowed: true,
    headerSummary: xfo ? `X-Frame-Options: ${xfo}` : 'No restrictive framing headers detected',
    reason: 'No X-Frame-Options DENY/SAMEORIGIN or blocking CSP frame-ancestors header was returned.',
  };
}

function clampString(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function clampInt(val: unknown, min: number, max: number, fallback: number): number {
  const num = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, Math.round(num)));
}

export function validateGameFormInput(
  raw: Record<string, unknown>,
):
  | {
      ok: true;
      game: Omit<ConnectedGameRecord, 'id' | 'status' | 'active' | 'publishedToHub' | 'lastDiagnosticMessage' | 'lastTestedAtMs' | 'createdByUid' | 'updatedByUid' | 'createdAt' | 'updatedAt'>;
      config: Omit<GameConfigurationRecord, 'gameId' | 'updatedByUid' | 'updatedAt'>;
    }
  | { ok: false; error: string } {
  const name = clampString(raw.name, 80);
  if (name.length < 2) return { ok: false, error: 'Game name must be at least 2 characters.' };

  const description = clampString(raw.description, 400);
  if (description.length < 4) return { ok: false, error: 'Game description must be at least 4 characters.' };

  const integrationType = clampString(raw.integrationType, 20) as GameIntegrationType;
  if (!GAME_INTEGRATION_TYPES.includes(integrationType)) {
    return { ok: false, error: 'Select a valid integration type (web, sdk, api, or deep_link).' };
  }

  const connectionMethod = clampString(raw.connectionMethod, 24) as GameConnectionMethod;
  if (!GAME_CONNECTION_METHODS.includes(connectionMethod)) {
    return { ok: false, error: 'Select a valid connection method.' };
  }

  const authMethod = clampString(raw.authMethod, 24) as GameAuthMethod;
  if (!GAME_AUTH_METHODS.includes(authMethod)) {
    return { ok: false, error: 'Select a valid authentication method.' };
  }

  const launchMode = clampString(raw.launchMode, 24) as GameLaunchMode;
  if (!GAME_LAUNCH_MODES.includes(launchMode)) {
    return { ok: false, error: 'Select a valid launch mode.' };
  }

  const packageIdentifier = clampString(raw.packageIdentifier, 128);
  if (!PACKAGE_RE.test(packageIdentifier)) {
    return { ok: false, error: 'Package/Identifier must be 2–128 chars using letters, numbers, dot, dash, or underscore.' };
  }

  const version = clampString(raw.version || '1.0.0', 32);
  if (!VERSION_RE.test(version)) {
    return { ok: false, error: 'Version must follow semver format (e.g. 1.0.0 or 1.2.0-beta).' };
  }

  const rawPlatforms = Array.isArray(raw.supportedPlatforms) ? raw.supportedPlatforms : [];
  const supportedPlatforms = Array.from(
    new Set(
      rawPlatforms
        .filter((p): p is string => typeof p === 'string')
        .map((p) => p.trim().toLowerCase() as GamePlatform)
        .filter((p) => GAME_PLATFORMS.includes(p)),
    ),
  );
  if (supportedPlatforms.length === 0) {
    return { ok: false, error: 'Select at least one supported platform.' };
  }

  const logoCheck = validateExternalHttpsUrl(clampString(raw.logoUrl, 500), { allowEmpty: true, fieldName: 'Logo URL' });
  if (!logoCheck.ok) return logoCheck;

  const coverCheck = validateExternalHttpsUrl(clampString(raw.coverImageUrl, 500), { allowEmpty: true, fieldName: 'Cover image URL' });
  if (!coverCheck.ok) return coverCheck;

  const rawGameUrl = clampString(raw.gameUrl, 500);
  let gameUrl = '';
  let gameOrigin = '';
  if (integrationType === 'deep_link') {
    const dlCheck = validateDeepLinkUri(rawGameUrl, { fieldName: 'Game deep link URL' });
    if (!dlCheck.ok) return dlCheck;
    gameUrl = dlCheck.uri;
    if (gameUrl.startsWith('https://')) {
      gameOrigin = new URL(gameUrl).origin;
    }
  } else {
    const urlCheck = validateExternalHttpsUrl(rawGameUrl, { fieldName: 'Game URL' });
    if (!urlCheck.ok) return urlCheck;
    gameUrl = urlCheck.url;
    gameOrigin = urlCheck.origin;
  }

  // Enforce honest compatibility constraints between integrationType and launchMode.
  if (integrationType === 'api' && launchMode === 'iframe_sandbox') {
    return { ok: false, error: 'API Connector uses headless server sync — select API Headless or External Tab launch mode.' };
  }
  if (integrationType === 'deep_link' && launchMode === 'iframe_sandbox') {
    return { ok: false, error: 'Deep Link Connector opens a native app — select Deep Link launch mode.' };
  }
  if (integrationType === 'api' && authMethod === 'none') {
    return { ok: false, error: 'API Connector requires authenticated API HMAC or OAuth Bearer auth.' };
  }

  const rawOrigins = Array.isArray(raw.allowedOrigins)
    ? raw.allowedOrigins
    : typeof raw.allowedOrigins === 'string'
      ? raw.allowedOrigins.split(/[\n,;]+/)
      : [];
  const allowedOriginSet = new Set<string>();
  for (const item of rawOrigins) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim();
    if (!trimmed) continue;
    const norm = normalizeOrigin(trimmed);
    if (!norm) {
      return { ok: false, error: `Allowed origin "${trimmed}" must be a valid public HTTPS origin.` };
    }
    allowedOriginSet.add(norm);
    if (allowedOriginSet.size >= 10) break;
  }
  if (gameOrigin && allowedOriginSet.size === 0) {
    allowedOriginSet.add(gameOrigin);
  }

  const rawSdk = (raw.sdkConfig && typeof raw.sdkConfig === 'object' ? raw.sdkConfig : {}) as Record<string, unknown>;
  const requestedSandbox = Array.isArray(rawSdk.sandboxPermissions)
    ? rawSdk.sandboxPermissions.filter((s): s is string => typeof s === 'string')
    : DEFAULT_SDK_CONFIG.sandboxPermissions;
  const sdkConfig: GameSdkConfig = {
    sdkVersion: clampString(rawSdk.sdkVersion || ZAPP_GAME_SDK_VERSION, 24) || ZAPP_GAME_SDK_VERSION,
    sessionTtlMinutes: clampInt(rawSdk.sessionTtlMinutes, 5, 60, DEFAULT_SDK_CONFIG.sessionTtlMinutes),
    emitScoreEvents: rawSdk.emitScoreEvents !== false,
    emitAchievementEvents: rawSdk.emitAchievementEvents !== false,
    emitProgressEvents: rawSdk.emitProgressEvents !== false,
    sandboxPermissions: buildSafeIframeSandbox(requestedSandbox).split(' '),
  };

  const rawApi = (raw.apiConfig && typeof raw.apiConfig === 'object' ? raw.apiConfig : {}) as Record<string, unknown>;
  const apiBaseCheck = validateExternalHttpsUrl(clampString(rawApi.apiBaseUrl, 500), {
    allowEmpty: true,
    fieldName: 'API Base URL',
  });
  if (!apiBaseCheck.ok) return apiBaseCheck;
  const webhookCheck = validateExternalHttpsUrl(clampString(rawApi.webhookCallbackUrl, 500), {
    allowEmpty: true,
    fieldName: 'Webhook callback URL',
  });
  if (!webhookCheck.ok) return webhookCheck;

  const apiConfig: GameApiConfig = {
    apiBaseUrl: apiBaseCheck.url,
    webhookCallbackUrl: webhookCheck.url,
    syncIntervalSeconds: clampInt(rawApi.syncIntervalSeconds, 10, 3600, DEFAULT_API_CONFIG.syncIntervalSeconds),
    maxScorePerEvent: clampInt(rawApi.maxScorePerEvent, 1, 10000000, DEFAULT_API_CONFIG.maxScorePerEvent),
    apiKeyPrefix: '',
    hasApiSecret: false,
    secretRotatedAtMs: 0,
  };

  const rawDeep = (raw.deepLinkConfig && typeof raw.deepLinkConfig === 'object' ? raw.deepLinkConfig : {}) as Record<string, unknown>;
  const androidCheck = validateDeepLinkUri(clampString(rawDeep.androidScheme, 260), {
    allowEmpty: true,
    fieldName: 'Android deep link',
  });
  if (!androidCheck.ok) return androidCheck;
  const iosCheck = validateDeepLinkUri(clampString(rawDeep.iosScheme, 260), {
    allowEmpty: true,
    fieldName: 'iOS deep link',
  });
  if (!iosCheck.ok) return iosCheck;
  const fallbackCheck = validateExternalHttpsUrl(clampString(rawDeep.fallbackUrl, 500), {
    allowEmpty: true,
    fieldName: 'Deep link fallback URL',
  });
  if (!fallbackCheck.ok) return fallbackCheck;

  const deepLinkConfig: GameDeepLinkConfig = {
    androidScheme: androidCheck.uri,
    iosScheme: iosCheck.uri,
    fallbackUrl: fallbackCheck.url,
    fallbackMessage:
      clampString(rawDeep.fallbackMessage, 240) || DEFAULT_DEEP_LINK_CONFIG.fallbackMessage,
  };

  if (integrationType === 'deep_link' && !deepLinkConfig.androidScheme && !deepLinkConfig.iosScheme && gameUrl.startsWith('https://')) {
    deepLinkConfig.androidScheme = gameUrl;
  }

  return {
    ok: true,
    game: {
      name,
      description,
      logoUrl: logoCheck.url,
      coverImageUrl: coverCheck.url,
      gameUrl,
      integrationType,
      packageIdentifier,
      version,
      supportedPlatforms,
      connectionMethod,
      authMethod,
      launchMode,
    },
    config: {
      allowedOrigins: Array.from(allowedOriginSet),
      sdkConfig,
      apiConfig,
      deepLinkConfig,
    },
  };
}

/**
 * Validates an incoming Universal Zapp Game Bridge message envelope and payload bounds.
 */
export function validateBridgeEnvelope(
  raw: unknown,
  options: { maxScorePerEvent?: number } = {},
): { ok: true; envelope: GameBridgeEnvelope } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, error: 'Bridge message must be a JSON object.' };
  }
  const obj = raw as Record<string, unknown>;
  if (obj.protocol !== ZAPP_GAME_BRIDGE_PROTOCOL) {
    return { ok: false, error: `Invalid bridge protocol. Expected ${ZAPP_GAME_BRIDGE_PROTOCOL}.` };
  }
  const type = typeof obj.type === 'string' ? obj.type.trim() : '';
  if (!GAME_BRIDGE_EVENT_TYPES.includes(type as GameBridgeEventType)) {
    return { ok: false, error: `Unsupported bridge event type: ${type || '(missing)'}.` };
  }
  const eventId = clampString(obj.eventId, 96);
  if (!ID_RE.test(eventId)) {
    return { ok: false, error: 'Bridge eventId must be 3–80 alphanumeric/dash/underscore chars.' };
  }
  const gameId = clampString(obj.gameId, 96);
  if (!ID_RE.test(gameId)) {
    return { ok: false, error: 'Bridge gameId is missing or invalid.' };
  }
  const sessionId = clampString(obj.sessionId, 96);
  if (!ID_RE.test(sessionId)) {
    return { ok: false, error: 'Bridge sessionId is missing or invalid.' };
  }
  const timestampMs = typeof obj.timestampMs === 'number' ? obj.timestampMs : Number(obj.timestampMs);
  if (!Number.isFinite(timestampMs) || timestampMs <= 0) {
    return { ok: false, error: 'Bridge timestampMs must be a positive epoch millisecond number.' };
  }
  // Reject stale or far-future messages (5 minute tolerance).
  const skewMs = Math.abs(Date.now() - timestampMs);
  if (skewMs > 5 * 60 * 1000) {
    return { ok: false, error: 'Bridge message timestamp is outside the allowed 5-minute window.' };
  }

  const rawPayload = obj.payload;
  if (rawPayload !== undefined && (typeof rawPayload !== 'object' || rawPayload === null || Array.isArray(rawPayload))) {
    return { ok: false, error: 'Bridge payload must be an object.' };
  }
  const payloadObj = (rawPayload || {}) as Record<string, unknown>;
  const serializedSize = JSON.stringify(payloadObj).length;
  if (serializedSize > 4096) {
    return { ok: false, error: 'Bridge payload exceeds 4KB limit.' };
  }

  const maxScore = options.maxScorePerEvent ?? DEFAULT_API_CONFIG.maxScorePerEvent;
  const sanitizedPayload: Record<string, unknown> = {};

  switch (type as GameBridgeEventType) {
    case 'SCORE_UPDATED': {
      const score = Number(payloadObj.score);
      if (!Number.isFinite(score) || score < 0 || score > maxScore) {
        return { ok: false, error: `Score must be between 0 and ${maxScore}.` };
      }
      sanitizedPayload.score = Math.round(score);
      if (payloadObj.level !== undefined) {
        sanitizedPayload.level = clampInt(payloadObj.level, 1, 10000, 1);
      }
      break;
    }
    case 'LEVEL_COMPLETED': {
      const level = Number(payloadObj.level);
      if (!Number.isFinite(level) || level < 1 || level > 10000) {
        return { ok: false, error: 'Level must be an integer between 1 and 10000.' };
      }
      sanitizedPayload.level = Math.round(level);
      if (payloadObj.score !== undefined) {
        const s = Number(payloadObj.score);
        if (!Number.isFinite(s) || s < 0 || s > maxScore) {
          return { ok: false, error: `Score must be between 0 and ${maxScore}.` };
        }
        sanitizedPayload.score = Math.round(s);
      }
      break;
    }
    case 'ACHIEVEMENT_UNLOCKED': {
      const code = clampString(payloadObj.achievementCode, 64);
      if (!ID_RE.test(code)) {
        return { ok: false, error: 'achievementCode must be 3–64 alphanumeric/dash/underscore chars.' };
      }
      const title = clampString(payloadObj.title, 100);
      if (title.length < 2) {
        return { ok: false, error: 'Achievement title is required.' };
      }
      sanitizedPayload.achievementCode = code;
      sanitizedPayload.title = title;
      break;
    }
    case 'GAME_PROGRESS_UPDATED': {
      const progressPercent = Number(payloadObj.progressPercent);
      if (!Number.isFinite(progressPercent) || progressPercent < 0 || progressPercent > 100) {
        return { ok: false, error: 'progressPercent must be between 0 and 100.' };
      }
      sanitizedPayload.progressPercent = Math.round(progressPercent);
      if (payloadObj.currentLevel !== undefined) {
        sanitizedPayload.currentLevel = clampInt(payloadObj.currentLevel, 1, 10000, 1);
      }
      break;
    }
    case 'PLAYER_AUTHENTICATED': {
      sanitizedPayload.playerAlias = clampString(payloadObj.playerAlias, 60);
      break;
    }
    case 'GAME_LAUNCHED':
    case 'GAME_READY':
    case 'GAME_CLOSED':
    case 'SESSION_EXPIRED': {
      if (payloadObj.reason !== undefined) {
        sanitizedPayload.reason = clampString(payloadObj.reason, 160);
      }
      if (payloadObj.sdkVersion !== undefined) {
        sanitizedPayload.sdkVersion = clampString(payloadObj.sdkVersion, 24);
      }
      break;
    }
  }

  return {
    ok: true,
    envelope: {
      protocol: ZAPP_GAME_BRIDGE_PROTOCOL,
      eventId,
      type: type as GameBridgeEventType,
      gameId,
      sessionId,
      timestampMs,
      payload: sanitizedPayload,
    },
  };
}

export function getGamePublishMeta(game: Partial<ConnectedGameRecord>): {
  publishState: GamePublishState;
  enabled: boolean;
  multiplayerSupported: boolean;
  featured: boolean;
  scheduledPublishAtMs: number;
  publishedAtMs: number;
  maxPlayers: number;
} {
  const rawState = game.publishState;
  const publishState: GamePublishState =
    rawState && GAME_PUBLISH_STATES.includes(rawState)
      ? rawState
      : game.publishedToHub === true
        ? 'published'
        : 'draft';
  const enabled = typeof game.enabled === 'boolean' ? game.enabled : true;
  const multiplayerSupported = game.multiplayerSupported === true;
  const featured = game.featured === true;
  const scheduledPublishAtMs =
    typeof game.scheduledPublishAtMs === 'number' && Number.isFinite(game.scheduledPublishAtMs)
      ? Math.max(0, Math.round(game.scheduledPublishAtMs))
      : 0;
  const publishedAtMs =
    typeof game.publishedAtMs === 'number' && Number.isFinite(game.publishedAtMs)
      ? Math.max(0, Math.round(game.publishedAtMs))
      : 0;
  const maxPlayersRaw = typeof game.maxPlayers === 'number' && Number.isFinite(game.maxPlayers) ? game.maxPlayers : 4;
  const maxPlayers = Math.max(2, Math.min(16, Math.round(maxPlayersRaw)));
  return {
    publishState,
    enabled,
    multiplayerSupported,
    featured,
    scheduledPublishAtMs,
    publishedAtMs,
    maxPlayers,
  };
}

export function validatePublishPatch(
  raw: Record<string, unknown>,
  existing: ConnectedGameRecord,
  nowMs = Date.now(),
):
  | {
      ok: true;
      patch: {
        publishState: GamePublishState;
        enabled: boolean;
        multiplayerSupported: boolean;
        featured: boolean;
        scheduledPublishAtMs: number;
        publishedAtMs: number;
        publishedToHub: boolean;
        maxPlayers: number;
      };
    }
  | { ok: false; error: string } {
  const prev = getGamePublishMeta(existing);
  const nextStateRaw = raw.publishState !== undefined ? String(raw.publishState).trim() : prev.publishState;
  if (!GAME_PUBLISH_STATES.includes(nextStateRaw as GamePublishState)) {
    return { ok: false, error: 'publishState must be draft, published, unpublished, or scheduled.' };
  }
  const publishState = nextStateRaw as GamePublishState;
  const enabled = raw.enabled !== undefined ? raw.enabled === true : prev.enabled;
  const multiplayerSupported =
    raw.multiplayerSupported !== undefined ? raw.multiplayerSupported === true : prev.multiplayerSupported;
  const featured = raw.featured !== undefined ? raw.featured === true : prev.featured;
  const maxPlayersNum = raw.maxPlayers !== undefined ? Number(raw.maxPlayers) : prev.maxPlayers;
  if (!Number.isFinite(maxPlayersNum) || maxPlayersNum < 2 || maxPlayersNum > 16) {
    return { ok: false, error: 'Max players must be between 2 and 16.' };
  }
  const maxPlayers = Math.round(maxPlayersNum);

  let scheduledPublishAtMs =
    raw.scheduledPublishAtMs !== undefined ? Number(raw.scheduledPublishAtMs) : prev.scheduledPublishAtMs;
  if (!Number.isFinite(scheduledPublishAtMs) || scheduledPublishAtMs < 0) {
    scheduledPublishAtMs = 0;
  }
  scheduledPublishAtMs = Math.round(scheduledPublishAtMs);

  if (publishState === 'scheduled') {
    if (scheduledPublishAtMs <= 0) {
      return { ok: false, error: 'Please select a valid future date & time to schedule publishing.' };
    }
    if (existing.status !== 'connected') {
      return { ok: false, error: 'Game must pass Test Connection (CONNECTED) before scheduling publication.' };
    }
  }

  if (publishState === 'published' && existing.status !== 'connected') {
    return { ok: false, error: 'Game must pass Test Connection (CONNECTED) before publishing to Zapp Rooms.' };
  }

  const publishedAtMs =
    publishState === 'published'
      ? prev.publishedAtMs > 0
        ? prev.publishedAtMs
        : nowMs
      : publishState === 'scheduled'
        ? 0
        : prev.publishedAtMs;

  return {
    ok: true,
    patch: {
      publishState,
      enabled,
      multiplayerSupported,
      featured,
      scheduledPublishAtMs: publishState === 'scheduled' ? scheduledPublishAtMs : 0,
      publishedAtMs,
      publishedToHub: publishState === 'published' && enabled,
      maxPlayers,
    },
  };
}

export function isPublishedGamePlayable(
  game: Partial<PublishedGameRecord> | null | undefined,
  nowMs = Date.now(),
): boolean {
  if (!game) return false;
  if (game.publishState !== 'published') return false;
  if (game.enabled !== true) return false;
  if (typeof game.scheduledPublishAtMs === 'number' && game.scheduledPublishAtMs > nowMs) {
    return false;
  }
  if (!game.id || !game.gameUrl) return false;
  return true;
}

export function toPublishedGameRecord(
  game: ConnectedGameRecord,
  config?: Partial<GameConfigurationRecord> | null,
  nowMs = Date.now(),
): PublishedGameRecord | null {
  const meta = getGamePublishMeta(game);
  const dueScheduled =
    meta.publishState === 'scheduled' && meta.scheduledPublishAtMs > 0 && meta.scheduledPublishAtMs <= nowMs;
  const effectiveState: GamePublishState = dueScheduled ? 'published' : meta.publishState;
  if (effectiveState !== 'published' || !meta.enabled || game.status !== 'connected') {
    return null;
  }
  let externalOrigin = config?.allowedOrigins?.[0] || '';
  if (!externalOrigin && game.gameUrl.startsWith('https://')) {
    try {
      externalOrigin = new URL(game.gameUrl).origin;
    } catch {
      externalOrigin = '';
    }
  }
  const allowedOrigins = Array.isArray(config?.allowedOrigins)
    ? config.allowedOrigins.filter((o): o is string => typeof o === 'string' && o.startsWith('https://')).slice(0, 10)
    : externalOrigin
      ? [externalOrigin]
      : [];
  const rawSandbox = config?.sdkConfig?.sandboxPermissions;
  const sandboxPermissions = Array.isArray(rawSandbox)
    ? rawSandbox.filter((tok): tok is string => ALLOWED_SANDBOX_TOKENS.includes(tok))
    : ['allow-scripts', 'allow-forms', 'allow-popups'];
  const ttlRaw = config?.sdkConfig?.sessionTtlMinutes;
  const sessionTtlMinutes = typeof ttlRaw === 'number' && Number.isFinite(ttlRaw) ? Math.max(5, Math.min(180, Math.round(ttlRaw))) : 30;

  return {
    id: game.id,
    name: game.name,
    description: game.description,
    logoUrl: game.logoUrl || '',
    coverImageUrl: game.coverImageUrl || '',
    gameUrl: game.gameUrl,
    integrationType: game.integrationType,
    launchMode: game.launchMode,
    supportedPlatforms: Array.isArray(game.supportedPlatforms) ? game.supportedPlatforms : ['web'],
    version: game.version || '1.0.0',
    externalOrigin,
    allowedOrigins,
    multiplayerSupported: meta.multiplayerSupported,
    featured: meta.featured,
    enabled: meta.enabled,
    publishState: 'published',
    scheduledPublishAtMs: 0,
    publishedAtMs: meta.publishedAtMs > 0 ? meta.publishedAtMs : nowMs,
    maxPlayers: meta.maxPlayers,
    sessionTtlMinutes,
    sandboxPermissions,
    fallbackUrl: config?.deepLinkConfig?.fallbackUrl || '',
    fallbackMessage: config?.deepLinkConfig?.fallbackMessage || DEFAULT_DEEP_LINK_CONFIG.fallbackMessage,
    androidScheme: config?.deepLinkConfig?.androidScheme || '',
    iosScheme: config?.deepLinkConfig?.iosScheme || '',
    updatedAtMs: nowMs,
  };
}

/**
 * Safely appends shared multiplayer session context to an HTTPS game URL
 * without breaking existing query params or hash fragments.
 */
export function buildSharedLaunchUrl(
  gameUrl: string,
  params: {
    sessionId: string;
    gameId: string;
    role: 'host' | 'guest';
    multiplayer: boolean;
    launchMode?: GameLaunchMode;
  },
): string {
  const trimmed = String(gameUrl || '').trim();
  if (!trimmed) return '';
  if (params.launchMode === 'deep_link' || (!trimmed.startsWith('https://') && !trimmed.startsWith('http://'))) {
    const dlCheck = validateDeepLinkUri(trimmed, { fieldName: 'Deep link URI' });
    return dlCheck.ok ? dlCheck.uri : '';
  }
  const urlCheck = validateExternalHttpsUrl(trimmed, { fieldName: 'Game URL' });
  if (!urlCheck.ok) return '';
  try {
    const parsed = new URL(urlCheck.url);
    parsed.searchParams.set('zappSession', params.sessionId);
    parsed.searchParams.set('zappGameId', params.gameId);
    parsed.searchParams.set('zappRole', params.role);
    parsed.searchParams.set('zappMultiplayer', params.multiplayer ? '1' : '0');
    return parsed.toString();
  } catch {
    return '';
  }
}

/**
 * Future Zapp Games Hub adapter. Strictly returns null unless a Super Admin has
 * explicitly verified (`connected`) AND published the game (`publishState === 'published'` or legacy `publishedToHub`).
 */
export function toFutureHubListing(
  game: ConnectedGameRecord,
  config?: GameConfigurationRecord | null,
): FutureHubGameListing | null {
  const meta = getGamePublishMeta(game);
  const isPublished = meta.publishState === 'published' && meta.enabled && game.status === 'connected';
  const legacyPublished = game.publishedToHub && game.active && game.status === 'connected';
  if (!isPublished && !legacyPublished) {
    return null;
  }
  let externalOrigin = config?.allowedOrigins?.[0] || '';
  if (!externalOrigin && game.gameUrl.startsWith('https://')) {
    try {
      externalOrigin = new URL(game.gameUrl).origin;
    } catch {
      externalOrigin = '';
    }
  }
  return {
    id: game.id,
    name: game.name,
    description: game.description,
    logoUrl: game.logoUrl,
    coverImageUrl: game.coverImageUrl,
    integrationType: game.integrationType,
    launchMode: game.launchMode,
    supportedPlatforms: game.supportedPlatforms,
    version: game.version,
    externalOrigin,
    publishedAtMs: meta.publishedAtMs || game.lastTestedAtMs || Date.now(),
  };
}

export function computeConnectorDashboardStats(
  games: readonly ConnectedGameRecord[],
  sessionsCount: number,
): GameConnectorDashboardStats {
  let activeGames = 0;
  let inactiveGames = 0;
  let failedConnections = 0;
  let pendingConnections = 0;
  for (const g of games) {
    if (g.active && g.status === 'connected') activeGames += 1;
    else inactiveGames += 1;
    if (g.status === 'error') failedConnections += 1;
    if (g.status === 'pending') pendingConnections += 1;
  }
  return {
    totalConnected: games.length,
    activeGames,
    inactiveGames,
    failedConnections,
    pendingConnections,
    recentSessionsCount: sessionsCount,
  };
}

export function buildSdkIntegrationSnippet(gameId: string, origin = 'https://your-zapp-domain.example'): string {
  return `// Zapp Game SDK Contract (${ZAPP_GAME_BRIDGE_PROTOCOL} · SDK v${ZAPP_GAME_SDK_VERSION})
// Embed inside your externally hosted HTTPS game.
window.addEventListener('message', (event) => {
  if (event.origin !== '${origin}') return;
  if (event.data?.type !== 'ZAPP_INIT') return;
  const { sessionId, sessionToken, gameId } = event.data;

  const sendEvent = (type, payload = {}) => {
    event.source.postMessage({
      protocol: '${ZAPP_GAME_BRIDGE_PROTOCOL}',
      eventId: 'evt_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8),
      type,
      gameId: gameId || '${gameId}',
      sessionId,
      timestampMs: Date.now(),
      payload,
    }, event.origin);
  };

  sendEvent('GAME_READY', { sdkVersion: '${ZAPP_GAME_SDK_VERSION}' });
  sendEvent('SCORE_UPDATED', { score: 250, level: 2 });
  sendEvent('ACHIEVEMENT_UNLOCKED', { achievementCode: 'first_win', title: 'First Win' });
  sendEvent('GAME_PROGRESS_UPDATED', { progressPercent: 45, currentLevel: 2 });
  // Keep sessionToken in memory only; never log or persist it to localStorage.
});`;
}

export function buildApiHmacSnippet(gameId: string): string {
  return `// Server-to-Server API Connector HMAC-SHA256 Signing
// POST /api/game-connector/api-sync
const crypto = require('node:crypto');
const timestamp = String(Date.now());
const nonce = crypto.randomBytes(12).toString('hex');
const body = JSON.stringify({
  gameId: '${gameId}',
  sessionId: 'sess_example',
  uid: 'PLAYER_UID',
  eventType: 'SCORE_UPDATED',
  payload: { score: 500, level: 3 },
});
const signingPayload = \`\${timestamp}.\${nonce}.\${body}\`;
const signature = crypto
  .createHmac('sha256', process.env.ZAPP_GAME_API_SECRET)
  .update(signingPayload)
  .digest('hex');

// Required headers:
//   X-Zapp-Game-Id: ${gameId}
//   X-Zapp-Timestamp: <timestamp>
//   X-Zapp-Nonce: <nonce>
//   X-Zapp-Signature: <signature>`;
}

export function buildDeepLinkSnippet(game: Pick<ConnectedGameRecord, 'name' | 'packageIdentifier'>, dl: GameDeepLinkConfig): string {
  return `// Deep Link Connector Config for ${game.name} (${game.packageIdentifier})
Android URI: ${dl.androidScheme || 'mygame://launch?source=zapp'}
iOS URI:     ${dl.iosScheme || 'mygame://launch?source=zapp'}
Fallback:    ${dl.fallbackUrl || 'https://example.com/install'}
Message:     ${dl.fallbackMessage}`;
}
