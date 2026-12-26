import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import * as webpush from 'web-push';
import {
  createReplayGuard,
  MIN_POSTBACK_SECRET_LENGTH,
  parseAndValidatePostbackPayload,
  POSTBACK_NONCE_HEADER,
  POSTBACK_SIGNATURE_HEADER,
  POSTBACK_TIMESTAMP_HEADER,
} from './src/core/affiliatePostback.ts';
import {
  processAndPersistAffiliatePostback,
  verifyAffiliatePostbackSignature,
} from './src/core/affiliateServerSettlement.ts';
import { verifySuperAdminAgainstFirestoreRest } from './src/core/superAdminPolicy.ts';
import { isAllowedCorsOrigin, parseAllowedCorsOrigins } from './src/core/apiOrigin.ts';
import {
  DEFAULT_VR_REALITY_POLICY,
  DEFAULT_VR_WORKSPACE_POLICY,
  evaluateVrFeatureAccess,
  evaluateVrRewardRedemptionPolicy,
  validateVrRealityConfigPatch,
  validateVrWorkspaceConfigPatch,
  VR_FUTURE_COMPATIBILITY_SPEC,
} from './src/core/vrFeaturePolicy.ts';
import type {
  VrFeatureKey,
  VrRealityPolicy,
  VrUserAccessSnapshot,
  VrWorkspacePolicy,
} from './src/core/vrFeaturePolicy.ts';
import {
  buildSharedLaunchUrl,
  computeConnectorDashboardStats,
  DEFAULT_API_CONFIG,
  DEFAULT_DEEP_LINK_CONFIG,
  DEFAULT_SDK_CONFIG,
  GAME_CONNECTION_STATUSES,
  getGamePublishMeta,
  isOriginAllowed,
  isPublishedGamePlayable,
  isValidConnectorId,
  toFutureHubListing,
  toPublishedGameRecord,
  validateBridgeEnvelope,
  validateGameFormInput,
  validatePublishPatch,
  type ConnectedGameInviteRecord,
  type ConnectedGameRecord,
  type ConnectedGameSessionRecord,
  type GameAchievementRecord,
  type GameConfigurationRecord,
  type GameConnectionLogRecord,
  type GameConnectionStatus,
  type GameProgressRecord,
  type GameSessionRecord,
  type PublishedGameRecord,
} from './src/core/gameConnectorPolicy.ts';
import {
  decryptSecretEnvelope,
  encryptSecretEnvelope,
  generateConnectorApiSecret,
  issueGameSessionToken,
  runServerConnectionProbe,
  verifyConnectorApiSignature,
  verifyGameSessionToken,
} from './src/core/gameConnectorServer.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// ---------------------------------------------------------------------------
// Config & VAPID initialization (no hardcoded secrets)
// ---------------------------------------------------------------------------
interface FirebaseAppletConfig {
  projectId?: string;
  firestoreDatabaseId?: string;
}

function loadFirebaseConfig(): { projectId: string; databaseId: string } {
  try {
    const raw = fs.readFileSync(path.resolve(__dirname, 'firebase-applet-config.json'), 'utf8');
    const parsed = JSON.parse(raw) as FirebaseAppletConfig;
    return {
      projectId: (parsed.projectId || '').trim(),
      databaseId: (parsed.firestoreDatabaseId || '(default)').trim() || '(default)',
    };
  } catch {
    return {
      projectId: (process.env.FIREBASE_PROJECT_ID || '').trim(),
      databaseId: (process.env.FIRESTORE_DATABASE_ID || '(default)').trim() || '(default)',
    };
  }
}

const FIREBASE_CFG = loadFirebaseConfig();
const FIREBASE_PROJECT_ID = FIREBASE_CFG.projectId;
const FIRESTORE_DATABASE_ID = FIREBASE_CFG.databaseId;
const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

const PUSH_DATA_DIR = path.resolve(__dirname, '.data');
const VAPID_CACHE_FILE = path.join(PUSH_DATA_DIR, 'vapid-keys.json');
const PUSH_DEVICES_CACHE_FILE = path.join(PUSH_DATA_DIR, 'push-devices.json');

function ensurePushDataDir(): void {
  try {
    fs.mkdirSync(PUSH_DATA_DIR, { recursive: true, mode: 0o700 });
  } catch {
    // Non-fatal in read-only filesystems
  }
}

function loadOrCreatePersistentVapidKeys(): { publicKey: string; privateKey: string } {
  try {
    if (fs.existsSync(VAPID_CACHE_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(VAPID_CACHE_FILE, 'utf8')) as {
        publicKey?: unknown;
        privateKey?: unknown;
      };
      if (
        typeof parsed.publicKey === 'string' &&
        typeof parsed.privateKey === 'string' &&
        parsed.publicKey.length >= 60 &&
        parsed.privateKey.length >= 30
      ) {
        return { publicKey: parsed.publicKey, privateKey: parsed.privateKey };
      }
    }
  } catch {
    // Regenerate cleanly below
  }

  const generated = webpush.generateVAPIDKeys();
  try {
    ensurePushDataDir();
    fs.writeFileSync(VAPID_CACHE_FILE, JSON.stringify(generated), { encoding: 'utf8', mode: 0o600 });
  } catch {
    // Continue with in-memory keys if filesystem is read-only
  }
  return generated;
}

const envVapidPublic = (process.env.VAPID_PUBLIC_KEY || '').trim();
const envVapidPrivate = (process.env.VAPID_PRIVATE_KEY || '').trim();
const envVapidSubject = (process.env.VAPID_SUBJECT || '').trim();

const hasEnvVapid = Boolean(envVapidPublic && envVapidPrivate);
const activeVapidKeys = hasEnvVapid
  ? { publicKey: envVapidPublic, privateKey: envVapidPrivate }
  : loadOrCreatePersistentVapidKeys();

const vapidSubject =
  envVapidSubject && (envVapidSubject.startsWith('mailto:') || envVapidSubject.startsWith('https://'))
    ? envVapidSubject
    : 'mailto:notifications@zapp-messenger.app';

webpush.setVapidDetails(vapidSubject, activeVapidKeys.publicKey, activeVapidKeys.privateKey);

// ---------------------------------------------------------------------------
// Firebase ID Token RS256 Verification (zero IAM / zero Admin SDK required)
// ---------------------------------------------------------------------------
const GOOGLE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

let cachedCerts: Record<string, string> = {};
let certsExpiresAtMs = 0;

async function getGooglePublicCerts(forceRefresh = false): Promise<Record<string, string>> {
  const now = Date.now();
  if (!forceRefresh && certsExpiresAtMs > now && Object.keys(cachedCerts).length > 0) {
    return cachedCerts;
  }

  const res = await fetch(GOOGLE_CERTS_URL);
  if (!res.ok) {
    throw new Error(`Failed to fetch Google public certificates (${res.status})`);
  }
  const cacheControl = res.headers.get('cache-control') || '';
  const maxAgeMatch = /max-age=(\d+)/i.exec(cacheControl);
  const maxAgeSec = maxAgeMatch ? Math.max(60, Math.min(86400, Number(maxAgeMatch[1]))) : 3600;
  const certs = (await res.json()) as Record<string, string>;
  cachedCerts = certs;
  certsExpiresAtMs = now + maxAgeSec * 1000;
  return certs;
}

interface VerifiedFirebaseUser {
  uid: string;
  email?: string;
  emailVerified: boolean;
}

interface JwtHeader {
  alg?: string;
  kid?: string;
}

interface JwtPayload {
  aud?: string;
  iss?: string;
  sub?: string;
  exp?: number;
  iat?: number;
  auth_time?: number;
  email?: string;
  email_verified?: boolean;
}

function decodeBase64UrlJson<T>(segment: string): T {
  const json = Buffer.from(segment, 'base64url').toString('utf8');
  return JSON.parse(json) as T;
}

async function verifyFirebaseIdToken(idToken: string): Promise<VerifiedFirebaseUser | null> {
  if (!FIREBASE_PROJECT_ID) return null;
  const parts = idToken.split('.');
  if (parts.length !== 3) return null;

  const [headerB64, payloadB64, signatureB64] = parts;
  let header: JwtHeader;
  let payload: JwtPayload;
  try {
    header = decodeBase64UrlJson<JwtHeader>(headerB64);
    payload = decodeBase64UrlJson<JwtPayload>(payloadB64);
  } catch {
    return null;
  }

  if (header.alg !== 'RS256' || typeof header.kid !== 'string' || !header.kid) {
    return null;
  }

  const nowSec = Math.floor(Date.now() / 1000);
  const expectedIssuer = `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`;
  if (
    payload.aud !== FIREBASE_PROJECT_ID ||
    payload.iss !== expectedIssuer ||
    typeof payload.sub !== 'string' ||
    payload.sub.length < 1 ||
    payload.sub.length > 128 ||
    typeof payload.exp !== 'number' ||
    payload.exp <= nowSec ||
    typeof payload.iat !== 'number' ||
    payload.iat > nowSec + 300 ||
    (typeof payload.auth_time === 'number' && payload.auth_time > nowSec + 300)
  ) {
    return null;
  }

  let certs = await getGooglePublicCerts(false);
  let certPem = certs[header.kid];
  if (!certPem) {
    certs = await getGooglePublicCerts(true);
    certPem = certs[header.kid];
  }
  if (!certPem) return null;

  const signingInput = Buffer.from(`${headerB64}.${payloadB64}`, 'utf8');
  const signature = Buffer.from(signatureB64, 'base64url');
  const isValidSig = crypto.verify('RSA-SHA256', signingInput, certPem, signature);
  if (!isValidSig) return null;

  return {
    uid: payload.sub,
    email: typeof payload.email === 'string' ? payload.email : undefined,
    emailVerified: payload.email_verified === true,
  };
}

// ---------------------------------------------------------------------------
// Super Admin Verification, Live Error Ring Buffer & Affiliate Postbacks
// ---------------------------------------------------------------------------
const AFFILIATE_POSTBACK_SECRET = (process.env.AFFILIATE_POSTBACK_SECRET || '').trim();
const postbackReplayGuard = createReplayGuard({ maxEntries: 5000, ttlMs: 10 * 60 * 1000 });
const postbackIpRateMap = new Map<string, { count: number; resetAtMs: number }>();
let lastPostbackPersistenceError = '';
let lastPostbackPersistenceOk: boolean | null = null;

function checkPostbackRateLimit(ip: string): boolean {
  const now = Date.now();
  const key = ip || 'unknown';
  const entry = postbackIpRateMap.get(key);
  if (!entry || entry.resetAtMs <= now) {
    postbackIpRateMap.set(key, { count: 1, resetAtMs: now + 60_000 });
    return true;
  }
  if (entry.count >= 60) return false;
  entry.count += 1;
  return true;
}

const SERVER_STARTED_AT_MS = Date.now();
const recentServerErrors: Array<{ ts: number; path: string; status: number; message: string }> = [];
const recentAffiliatePostbacks: Array<{
  ts: number;
  subId: string;
  network: string;
  orderRef: string;
  transactionId: string;
  amount: number;
  status: string;
  settlementStatus: string;
  persisted: boolean;
  isTest: boolean;
}> = [];

function recordServerError(reqPath: string, status: number, message: string): void {
  recentServerErrors.unshift({
    ts: Date.now(),
    path: reqPath.slice(0, 120),
    status,
    message: message.slice(0, 160),
  });
  if (recentServerErrors.length > 40) {
    recentServerErrors.length = 40;
  }
}

async function verifyIsSuperAdmin(user: VerifiedFirebaseUser, idToken: string): Promise<boolean> {
  const result = await verifySuperAdminAgainstFirestoreRest({
    user,
    idToken,
    projectId: FIREBASE_PROJECT_ID,
    databaseId: FIRESTORE_DATABASE_ID,
  });
  return result.isAdmin;
}

interface AuthedRequest extends Request {
  authUser?: VerifiedFirebaseUser;
  authToken?: string;
}

async function requireFirebaseAuth(
  req: AuthedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const token = authHeader.slice(7).trim();
  if (!token || token.length > 8192) {
    res.status(401).json({ error: 'Invalid authentication token.' });
    return;
  }

  try {
    const user = await verifyFirebaseIdToken(token);
    if (!user) {
      res.status(401).json({ error: 'Invalid or expired authentication token.' });
      return;
    }
    req.authUser = user;
    req.authToken = token;
    next();
  } catch {
    res.status(401).json({ error: 'Could not verify authentication token.' });
  }
}

// ---------------------------------------------------------------------------
// Private Media Vault (Authenticated, Membership-Verified, Non-Public Disk)
// ---------------------------------------------------------------------------
const MEDIA_ROOT = path.resolve(__dirname, '.zapp-private-media');
fs.mkdirSync(MEDIA_ROOT, { recursive: true });

const VALID_MEDIA_ID_RE = /^[a-zA-Z0-9_-]{8,64}$/;
const MAX_MEDIA_BYTES = 26 * 1024 * 1024; // 26 MB
const MEDIA_RATE_MAX = 40;
const mediaRateBuckets = new Map<string, number[]>();

const BLOCKED_MEDIA_EXTENSIONS = new Set([
  '.exe', '.bat', '.cmd', '.sh', '.bash', '.ps1', '.msi', '.dll', '.scr',
  '.com', '.pif', '.vbs', '.vbe', '.js', '.mjs', '.cjs', '.jsx', '.html',
  '.htm', '.xhtml', '.svg', '.svgz', '.php', '.asp', '.aspx', '.jsp', '.jar',
]);

const BLOCKED_MIME_PREFIXES = [
  'text/html',
  'application/xhtml',
  'image/svg',
  'application/javascript',
  'text/javascript',
  'application/x-msdownload',
  'application/x-sh',
  'application/x-executable',
  'application/x-httpd-php',
];

const INLINE_SAFE_MIME_PREFIXES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/avif',
  'audio/',
  'video/mp4',
  'video/webm',
  'video/quicktime',
  'video/ogg',
  'application/pdf',
];

interface PrivateMediaMeta {
  mediaId: string;
  ownerUid: string;
  scopeType: 'chat' | 'room';
  scopeId: string;
  fileName: string;
  mimeType: string;
  size: number;
  createdAtMs: number;
}

const membershipCache = new Map<string, number>();
const MEMBERSHIP_CACHE_TTL_MS = 30_000;

function pruneTimestampBuckets(map: Map<string, number[]>, windowMs: number, now: number): void {
  if (map.size < 256) return;
  for (const [k, list] of map.entries()) {
    const active = list.filter((ts) => now - ts < windowMs);
    if (active.length === 0) map.delete(k);
    else map.set(k, active);
  }
}

function checkMediaRateLimit(uid: string): boolean {
  const now = Date.now();
  pruneTimestampBuckets(mediaRateBuckets, 60_000, now);
  const prev = mediaRateBuckets.get(uid) || [];
  const recent = prev.filter((ts) => now - ts < 60_000);
  if (recent.length >= MEDIA_RATE_MAX) {
    mediaRateBuckets.set(uid, recent);
    return false;
  }
  recent.push(now);
  mediaRateBuckets.set(uid, recent);
  return true;
}

function sanitizeMediaFileName(raw: unknown): string {
  if (typeof raw !== 'string') return 'attachment.bin';
  let decoded = raw;
  try {
    decoded = decodeURIComponent(raw);
  } catch {
    decoded = raw;
  }
  const base = path.basename(decoded).replace(/[\u0000-\u001F\u007F<>:"/\\|?*]/g, '_').trim();
  return (base || 'attachment.bin').slice(0, 140);
}

function normalizeSafeMime(raw: unknown): string {
  if (typeof raw !== 'string') return 'application/octet-stream';
  const clean = raw.split(';')[0].trim().toLowerCase();
  if (!/^[a-z0-9!#$&^_.+-]+\/[a-z0-9!#$&^_.+-]+$/.test(clean)) {
    return 'application/octet-stream';
  }
  return clean.slice(0, 100);
}

function isDisallowedMediaFile(fileName: string, mimeType: string): boolean {
  const ext = path.extname(fileName).toLowerCase();
  if (ext && BLOCKED_MEDIA_EXTENSIONS.has(ext)) return true;
  if (BLOCKED_MIME_PREFIXES.some((prefix) => mimeType.startsWith(prefix))) return true;
  return false;
}

function resolveConfinedMediaPath(mediaId: string, suffix: '.bin' | '.json'): string | null {
  if (!VALID_MEDIA_ID_RE.test(mediaId)) return null;
  const candidate = path.resolve(MEDIA_ROOT, `${mediaId}${suffix}`);
  if (!candidate.startsWith(MEDIA_ROOT + path.sep)) return null;
  return candidate;
}

async function verifyScopeMembership(
  uid: string,
  idToken: string,
  scopeType: 'chat' | 'room',
  scopeId: string,
): Promise<boolean> {
  if (!FIREBASE_PROJECT_ID || !VALID_ID_RE.test(scopeId)) return false;
  const cacheKey = `${uid}:${scopeType}:${scopeId}`;
  const cachedUntil = membershipCache.get(cacheKey);
  if (cachedUntil && cachedUntil > Date.now()) {
    return true;
  }

  const collection = scopeType === 'chat' ? 'chats' : 'rooms';
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    FIREBASE_PROJECT_ID,
  )}/databases/${encodeURIComponent(FIRESTORE_DATABASE_ID)}/documents/${collection}/${encodeURIComponent(
    scopeId,
  )}`;

  try {
    const resp = await fetch(url, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${idToken}`,
      },
    });
    if (!resp.ok) return false;
    const docJson = (await resp.json()) as {
      fields?: {
        members?: {
          arrayValue?: {
            values?: Array<{ stringValue?: string }>;
          };
        };
      };
    };
    const members =
      docJson.fields?.members?.arrayValue?.values
        ?.map((v) => v.stringValue)
        .filter((v): v is string => typeof v === 'string') || [];

    if (members.includes(uid)) {
      const now = Date.now();
      if (membershipCache.size > 512) {
        for (const [k, exp] of membershipCache.entries()) {
          if (exp <= now) membershipCache.delete(k);
        }
      }
      membershipCache.set(cacheKey, now + MEMBERSHIP_CACHE_TTL_MS);
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// Push Subscription Store, SSRF Validation & Rate Limiting
// ---------------------------------------------------------------------------
const ALLOWED_PUSH_HOST_SUFFIXES = [
  'fcm.googleapis.com',
  'android.googleapis.com',
  'push.services.mozilla.com',
  'push.apple.com',
  'notify.windows.com',
  'wns.windows.com',
  'push.samsungosp.com',
];

const VALID_ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;
const VALID_DEVICE_ID_RE = /^[a-zA-Z0-9_-]{4,80}$/;
const VALID_TAG_RE = /^[a-zA-Z0-9_:-]{1,80}$/;
const VALID_B64URL_RE = /^[A-Za-z0-9+/_=-]{16,256}$/;

const ALLOWED_KINDS = new Set([
  'message',
  'room_message',
  'call',
  'missed_call',
  'group_call',
  'friend_request',
  'friend_accepted',
  'game_invite',
  'shared_world',
  'test',
]);

const ALLOWED_TARGET_TYPES = new Set(['chat', 'room', 'call', 'friends', 'gaming', 'settings']);

function isAllowedPushEndpoint(rawEndpoint: unknown): rawEndpoint is string {
  if (typeof rawEndpoint !== 'string' || rawEndpoint.length < 16 || rawEndpoint.length > 2048) {
    return false;
  }
  let parsed: URL;
  try {
    parsed = new URL(rawEndpoint);
  } catch {
    return false;
  }
  if (parsed.protocol !== 'https:') return false;
  if (parsed.username || parsed.password) return false;

  const host = parsed.hostname.toLowerCase();
  // Reject raw IPv4/IPv6 or localhost
  if (
    host === 'localhost' ||
    host.endsWith('.local') ||
    /^\d{1,3}(\.\d{1,3}){3}$/.test(host) ||
    host.includes(':')
  ) {
    return false;
  }

  return ALLOWED_PUSH_HOST_SUFFIXES.some(
    (suffix) => host === suffix || host.endsWith(`.${suffix}`),
  );
}

interface StoredPushDevice {
  deviceId: string;
  subscription: webpush.PushSubscription;
  userAgent: string;
  updatedAtMs: number;
}

const MAX_DEVICES_PER_USER = 8;
const userPushDevices = new Map<string, Map<string, StoredPushDevice>>();
let persistPushDevicesTimer: ReturnType<typeof setTimeout> | null = null;

function flushPushDevicesToDisk(): void {
  try {
    ensurePushDataDir();
    const serialized: Record<string, StoredPushDevice[]> = {};
    for (const [uid, devices] of userPushDevices.entries()) {
      if (devices.size > 0) {
        serialized[uid] = Array.from(devices.values());
      }
    }
    fs.writeFileSync(PUSH_DEVICES_CACHE_FILE, JSON.stringify(serialized), {
      encoding: 'utf8',
      mode: 0o600,
    });
  } catch {
    // Non-fatal in read-only filesystems
  }
}

function schedulePersistPushDevices(): void {
  if (persistPushDevicesTimer) return;
  persistPushDevicesTimer = setTimeout(() => {
    persistPushDevicesTimer = null;
    flushPushDevicesToDisk();
  }, 250);
}

function loadPushDevicesFromDisk(): void {
  try {
    if (!fs.existsSync(PUSH_DEVICES_CACHE_FILE)) return;
    const raw = JSON.parse(fs.readFileSync(PUSH_DEVICES_CACHE_FILE, 'utf8')) as Record<
      string,
      Array<{
        deviceId?: unknown;
        subscription?: { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } };
        userAgent?: unknown;
        updatedAtMs?: unknown;
      }>
    >;
    if (!raw || typeof raw !== 'object') return;
    for (const [uid, list] of Object.entries(raw)) {
      if (!VALID_ID_RE.test(uid) || !Array.isArray(list)) continue;
      for (const item of list.slice(0, MAX_DEVICES_PER_USER)) {
        const devId = typeof item.deviceId === 'string' ? item.deviceId : '';
        const endpoint = item.subscription?.endpoint;
        const p256dh = item.subscription?.keys?.p256dh;
        const authKey = item.subscription?.keys?.auth;
        if (
          VALID_DEVICE_ID_RE.test(devId) &&
          isAllowedPushEndpoint(endpoint) &&
          typeof p256dh === 'string' &&
          VALID_B64URL_RE.test(p256dh) &&
          typeof authKey === 'string' &&
          VALID_B64URL_RE.test(authKey)
        ) {
          let devices = userPushDevices.get(uid);
          if (!devices) {
            devices = new Map<string, StoredPushDevice>();
            userPushDevices.set(uid, devices);
          }
          devices.set(devId, {
            deviceId: devId,
            subscription: { endpoint, keys: { p256dh, auth: authKey } },
            userAgent: typeof item.userAgent === 'string' ? item.userAgent.slice(0, 120) : '',
            updatedAtMs: typeof item.updatedAtMs === 'number' ? item.updatedAtMs : Date.now(),
          });
        }
      }
    }
  } catch {
    // Ignore malformed disk cache
  }
}

loadPushDevicesFromDisk();

const senderRateBuckets = new Map<string, number[]>();
const RATE_WINDOW_MS = 60_000;
const RATE_MAX_REQUESTS = 80;

function checkSenderRateLimit(uid: string): boolean {
  const now = Date.now();
  pruneTimestampBuckets(senderRateBuckets, RATE_WINDOW_MS, now);
  const prev = senderRateBuckets.get(uid) || [];
  const recent = prev.filter((ts) => now - ts < RATE_WINDOW_MS);
  if (recent.length >= RATE_MAX_REQUESTS) {
    senderRateBuckets.set(uid, recent);
    return false;
  }
  recent.push(now);
  senderRateBuckets.set(uid, recent);
  return true;
}

function sanitizeText(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/[\u0000-\u001F\u007F]/g, ' ').trim().slice(0, maxLen);
}

function registerDeviceSubscription(
  uid: string,
  deviceId: string,
  subscription: webpush.PushSubscription,
  userAgent: string,
): number {
  let devices = userPushDevices.get(uid);
  if (!devices) {
    devices = new Map<string, StoredPushDevice>();
    userPushDevices.set(uid, devices);
  }

  // Deduplicate same endpoint across deviceIds for this user
  for (const [existingId, existingDevice] of devices.entries()) {
    if (existingId !== deviceId && existingDevice.subscription.endpoint === subscription.endpoint) {
      devices.delete(existingId);
    }
  }

  devices.set(deviceId, {
    deviceId,
    subscription,
    userAgent: userAgent.slice(0, 120),
    updatedAtMs: Date.now(),
  });

  if (devices.size > MAX_DEVICES_PER_USER) {
    const oldest = Array.from(devices.values()).sort((a, b) => a.updatedAtMs - b.updatedAtMs)[0];
    if (oldest) {
      devices.delete(oldest.deviceId);
    }
  }
  schedulePersistPushDevices();
  return devices.size;
}

const ALLOWED_CORS_ORIGINS = parseAllowedCorsOrigins(
  process.env.ALLOWED_CORS_ORIGINS,
  process.env.APP_URL,
);

function getPushDocsBaseUrl(): string {
  return `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    FIREBASE_PROJECT_ID,
  )}/databases/${encodeURIComponent(FIRESTORE_DATABASE_ID || '(default)')}/documents`;
}

async function persistPushSubscriptionToFirestore(
  uid: string,
  deviceId: string,
  subscription: webpush.PushSubscription,
  userAgent: string,
  idToken: string,
): Promise<boolean> {
  if (!FIREBASE_PROJECT_ID || !idToken) return false;
  const docName = `projects/${FIREBASE_PROJECT_ID}/databases/${
    FIRESTORE_DATABASE_ID || '(default)'
  }/documents/users/${uid}/pushSubscriptions/${deviceId}`;
  try {
    const resp = await fetch(`${getPushDocsBaseUrl()}:commit`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${idToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        writes: [
          {
            update: {
              name: docName,
              fields: {
                ownerUid: { stringValue: uid },
                deviceId: { stringValue: deviceId },
                endpoint: { stringValue: subscription.endpoint },
                p256dh: { stringValue: subscription.keys.p256dh },
                auth: { stringValue: subscription.keys.auth },
                userAgent: { stringValue: userAgent.slice(0, 160) },
              },
            },
            updateTransforms: [{ fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }],
          },
        ],
      }),
    });
    return resp.ok;
  } catch {
    return false;
  }
}

async function deletePushSubscriptionFromFirestore(
  uid: string,
  deviceId: string,
  idToken: string,
): Promise<boolean> {
  if (!FIREBASE_PROJECT_ID || !idToken) return false;
  const url = `${getPushDocsBaseUrl()}/users/${encodeURIComponent(
    uid,
  )}/pushSubscriptions/${encodeURIComponent(deviceId)}`;
  try {
    const resp = await fetch(url, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${idToken}` },
    });
    return resp.ok || resp.status === 404;
  } catch {
    return false;
  }
}

async function hydrateOwnPushSubscriptionsFromFirestore(
  uid: string,
  idToken: string,
): Promise<boolean> {
  if (!FIREBASE_PROJECT_ID || !idToken) return false;
  const url = `${getPushDocsBaseUrl()}/users/${encodeURIComponent(uid)}/pushSubscriptions?pageSize=20`;
  try {
    const resp = await fetch(url, {
      method: 'GET',
      headers: { Authorization: `Bearer ${idToken}` },
      cache: 'no-store',
    });
    if (!resp.ok) return false;
    const json = (await resp.json()) as {
      documents?: Array<{
        fields?: {
          deviceId?: { stringValue?: string };
          endpoint?: { stringValue?: string };
          p256dh?: { stringValue?: string };
          auth?: { stringValue?: string };
          userAgent?: { stringValue?: string };
        };
      }>;
    };
    const docs = json.documents || [];
    for (const d of docs) {
      const f = d.fields;
      const devId = f?.deviceId?.stringValue || '';
      const endpoint = f?.endpoint?.stringValue || '';
      const p256dh = f?.p256dh?.stringValue || '';
      const authKey = f?.auth?.stringValue || '';
      if (
        VALID_DEVICE_ID_RE.test(devId) &&
        isAllowedPushEndpoint(endpoint) &&
        VALID_B64URL_RE.test(p256dh) &&
        VALID_B64URL_RE.test(authKey)
      ) {
        registerDeviceSubscription(
          uid,
          devId,
          { endpoint, keys: { p256dh, auth: authKey } },
          f?.userAgent?.stringValue || '',
        );
      }
    }
    return true;
  } catch {
    return false;
  }
}

async function dispatchWebPushToUids(
  recipientUids: string[],
  payload: Record<string, unknown>,
  options: { ttlSec: number; urgency: 'very-low' | 'low' | 'normal' | 'high'; topic?: string },
): Promise<{ sent: number; failed: number; pruned: number }> {
  const bodyStr = JSON.stringify(payload);
  let sent = 0;
  let failed = 0;
  let pruned = 0;

  const jobs: Promise<void>[] = [];

  for (const recipientUid of recipientUids) {
    const devices = userPushDevices.get(recipientUid);
    if (!devices || devices.size === 0) continue;

    for (const [deviceId, entry] of devices.entries()) {
      const job = webpush
        .sendNotification(entry.subscription, bodyStr, {
          TTL: options.ttlSec,
          urgency: options.urgency,
          ...(options.topic ? { topic: options.topic.slice(0, 32).replace(/[^a-zA-Z0-9_-]/g, '') } : {}),
        })
        .then(() => {
          sent += 1;
        })
        .catch((err: { statusCode?: number }) => {
          failed += 1;
          if (err && (err.statusCode === 404 || err.statusCode === 410)) {
            devices.delete(deviceId);
            pruned += 1;
          }
        });
      jobs.push(job);
    }
  }

  if (jobs.length > 0) {
    await Promise.all(jobs);
  }
  if (pruned > 0) {
    schedulePersistPushDevices();
  }
  return { sent, failed, pruned };
}

// ---------------------------------------------------------------------------
// Express Application
// ---------------------------------------------------------------------------
function wrapAsync(
  handler: (req: AuthedRequest, res: Response, next: NextFunction) => Promise<void> | void,
) {
  return (req: Request, res: Response, next: NextFunction): void => {
    Promise.resolve(handler(req as AuthedRequest, res, next)).catch(next);
  };
}

async function createServer() {
  const app = express();
  app.set('trust proxy', 1);

  // Strict allowlisted CORS for GitHub Pages (/zapp/) & Capacitor origins (never wildcard '*')
  app.use('/api', (req: Request, res: Response, next: NextFunction) => {
    const originHeader = typeof req.headers.origin === 'string' ? req.headers.origin : undefined;
    const reqHost =
      (typeof req.headers['x-forwarded-host'] === 'string' ? req.headers['x-forwarded-host'] : undefined) ||
      req.headers.host;

    res.setHeader('Vary', 'Origin');

    if (originHeader) {
      const allowedOrigin = isAllowedCorsOrigin({
        origin: originHeader,
        allowedOrigins: ALLOWED_CORS_ORIGINS,
        requestHost: reqHost,
      });
      if (!allowedOrigin) {
        if (req.method === 'OPTIONS') {
          res.status(403).json({ error: 'Origin not allowed by CORS policy.' });
          return;
        }
        next();
        return;
      }
      res.setHeader('Access-Control-Allow-Origin', allowedOrigin);
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
      res.setHeader(
        'Access-Control-Allow-Headers',
        'Authorization, Content-Type, X-Zapp-Media-Name, X-Zapp-Media-Mime, X-Zapp-Scope-Type, X-Zapp-Scope-Id, X-Zapp-Postback-Signature, X-Zapp-Postback-Timestamp, X-Zapp-Postback-Nonce',
      );
      res.setHeader('Access-Control-Max-Age', '86400');
      if (req.method === 'OPTIONS') {
        res.status(204).end();
        return;
      }
    } else if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }

    next();
  });

  // Mount raw-body parser on /api/affiliate/postback FIRST so HMAC-SHA256 verifies
  // the exact wire bytes (never re-serialized JSON). Scope JSON parsing elsewhere.
  app.use('/api/push', express.json({ limit: '32kb' }));
  app.use('/api/admin', express.json({ limit: '32kb' }));
  app.use('/api/vr', express.json({ limit: '32kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      persistentVapid: hasEnvVapid,
      pushPersistence: FIREBASE_PROJECT_ID ? 'firestore_owner_synced' : 'memory_only',
    });
  });

  // Server-side verified Super Admin status & live telemetry (never exposes private chat/call data)
  app.get('/api/admin/verify', requireFirebaseAuth, wrapAsync(async (req: AuthedRequest, res: Response) => {
    const user = req.authUser!;
    const isAdmin = await verifyIsSuperAdmin(user, req.authToken!);
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      isAdmin,
      uid: user.uid,
      email: user.email || '',
    });
  }));

  app.get('/api/admin/telemetry', requireFirebaseAuth, wrapAsync(async (req: AuthedRequest, res: Response) => {
    const user = req.authUser!;
    const isAdmin = await verifyIsSuperAdmin(user, req.authToken!);
    res.setHeader('Cache-Control', 'no-store');
    if (!isAdmin) {
      res.status(403).json({ error: 'Super Admin authorization required.' });
      return;
    }
    let totalPushDevices = 0;
    for (const devices of userPushDevices.values()) {
      totalPushDevices += devices.size;
    }
    res.json({
      uptimeSec: Math.floor((Date.now() - SERVER_STARTED_AT_MS) / 1000),
      registeredPushUsers: userPushDevices.size,
      registeredPushDevices: totalPushDevices,
      postbackWebhookConfigured: Boolean(
        AFFILIATE_POSTBACK_SECRET && AFFILIATE_POSTBACK_SECRET.length >= MIN_POSTBACK_SECRET_LENGTH,
      ),
      postbackPersistenceReady: lastPostbackPersistenceOk === true,
      recentErrors: recentServerErrors.slice(0, 20),
      recentPostbacks: recentAffiliatePostbacks.slice(0, 20),
    });
  }));

  app.get('/api/admin/affiliate/status', requireFirebaseAuth, wrapAsync(async (req: AuthedRequest, res: Response) => {
    const user = req.authUser!;
    const isAdmin = await verifyIsSuperAdmin(user, req.authToken!);
    res.setHeader('Cache-Control', 'no-store');
    if (!isAdmin) {
      res.status(403).json({ error: 'Super Admin authorization required.' });
      return;
    }
    res.json({
      postbackSecretConfigured: Boolean(AFFILIATE_POSTBACK_SECRET),
      postbackSecretLengthOk: AFFILIATE_POSTBACK_SECRET.length >= MIN_POSTBACK_SECRET_LENGTH,
      firestorePersistenceStatus:
        lastPostbackPersistenceOk === true
          ? 'ready'
          : lastPostbackPersistenceOk === false
            ? 'error'
            : 'unverified',
      lastPersistenceError: lastPostbackPersistenceError,
      endpointPath: '/api/affiliate/postback',
      requiredHeaders: [POSTBACK_SIGNATURE_HEADER, POSTBACK_TIMESTAMP_HEADER],
      optionalHeaders: [POSTBACK_NONCE_HEADER],
      recentPostbacks: recentAffiliatePostbacks.slice(0, 20),
      recentAffiliateErrors: recentServerErrors
        .filter((e) => e.path.startsWith('/api/affiliate'))
        .slice(0, 15),
    });
  }));

  // Signed Affiliate Conversion Postback Receiver (Raw-body HMAC-SHA256 + Replay Protection + Durable Firestore Settlement)
  app.post(
    '/api/affiliate/postback',
    express.raw({ type: () => true, limit: '32kb' }),
    wrapAsync(async (req: Request, res: Response) => {
      const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
      if (!checkPostbackRateLimit(clientIp)) {
        recordServerError('/api/affiliate/postback', 429, 'Rate limit exceeded');
        res.status(429).json({ error: 'Too many postback requests. Please retry later.' });
        return;
      }

      if (!AFFILIATE_POSTBACK_SECRET || AFFILIATE_POSTBACK_SECRET.length < MIN_POSTBACK_SECRET_LENGTH) {
        recordServerError(
          '/api/affiliate/postback',
          503,
          'AFFILIATE_POSTBACK_SECRET is missing or shorter than 16 characters',
        );
        res.status(503).json({
          ok: false,
          error: 'Affiliate postback secret is not configured securely.',
        });
        return;
      }

      const rawBody = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
      const signatureHeader = req.headers[POSTBACK_SIGNATURE_HEADER];
      const timestampHeader = req.headers[POSTBACK_TIMESTAMP_HEADER];
      const nonceHeader = typeof req.headers[POSTBACK_NONCE_HEADER] === 'string'
        ? req.headers[POSTBACK_NONCE_HEADER]
        : '';

      const sigCheck = verifyAffiliatePostbackSignature({
        secret: AFFILIATE_POSTBACK_SECRET,
        rawBody,
        signatureHeader,
        timestampHeader,
      });
      if (!sigCheck.valid) {
        recordServerError('/api/affiliate/postback', 401, sigCheck.error || 'Invalid postback signature');
        res.status(401).json({ ok: false, error: sigCheck.error || 'Invalid postback signature.' });
        return;
      }

      let parsedJson: unknown;
      try {
        parsedJson = JSON.parse(rawBody.toString('utf8'));
      } catch {
        recordServerError('/api/affiliate/postback', 400, 'Malformed JSON payload');
        res.status(400).json({ ok: false, error: 'Postback body must be valid JSON.' });
        return;
      }

      const validated = parseAndValidatePostbackPayload(
        parsedJson,
        nonceHeader,
        sigCheck.timestampMs || Date.now(),
      );
      if (!validated.valid || !validated.data) {
        recordServerError('/api/affiliate/postback', 400, validated.error || 'Invalid payload');
        res.status(400).json({ ok: false, error: validated.error || 'Invalid postback payload.' });
        return;
      }

      const postback = validated.data;

      // Fast in-memory burst replay guard (durable uniqueness is also enforced in Firestore transaction)
      if (postback.nonce && postbackReplayGuard.hasOrRecord(`nonce:${postback.nonce}`)) {
        recordServerError('/api/affiliate/postback', 409, `Replayed nonce detected for ${postback.subId}`);
        res.status(409).json({ ok: false, duplicate: true, error: 'Replayed postback nonce rejected.' });
        return;
      }
      if (sigCheck.normalizedSignature && postbackReplayGuard.hasOrRecord(`sig:${sigCheck.normalizedSignature}`)) {
        recordServerError('/api/affiliate/postback', 200, `Duplicate burst signature for ${postback.transactionId}`);
        res.status(200).json({
          ok: true,
          duplicate: true,
          settled: false,
          message: 'Duplicate signed postback ignored.',
        });
        return;
      }

      const outcome = await processAndPersistAffiliatePostback({
        postback,
        projectId: FIREBASE_PROJECT_ID,
        databaseId: FIRESTORE_DATABASE_ID,
      });

      if (outcome.persisted) {
        lastPostbackPersistenceOk = true;
        lastPostbackPersistenceError = '';
      } else {
        lastPostbackPersistenceOk = false;
        lastPostbackPersistenceError = outcome.message;
        recordServerError('/api/affiliate/postback', outcome.httpStatus, outcome.message);
      }

      recentAffiliatePostbacks.unshift({
        ts: Date.now(),
        subId: postback.subId,
        network: postback.network,
        orderRef: postback.orderRef,
        transactionId: postback.transactionId,
        amount: postback.amount,
        status: postback.rawStatus,
        settlementStatus: outcome.settlementStatus,
        persisted: outcome.persisted,
        isTest: postback.isTest,
      });
      if (recentAffiliatePostbacks.length > 50) {
        recentAffiliatePostbacks.length = 50;
      }

      res.status(outcome.httpStatus).json({
        ok: outcome.ok,
        persisted: outcome.persisted,
        duplicate: outcome.duplicate,
        isTest: outcome.isTest,
        settled: outcome.settled,
        postbackId: outcome.postbackId,
        settlementStatus: outcome.settlementStatus,
        awardedPoints: outcome.awardedPoints,
        message: outcome.message,
      });
    }),
  );

  app.get('/api/push/vapid-public-key', (_req, res) => {
    res.json({
      publicKey: activeVapidKeys.publicKey,
      persistentVapid: hasEnvVapid,
    });
  });

  app.get('/api/push/status', requireFirebaseAuth, wrapAsync(async (req: AuthedRequest, res: Response) => {
    const uid = req.authUser!.uid;
    const idToken = req.authToken!;
    const deviceId = typeof req.query.deviceId === 'string' ? req.query.deviceId.trim() : '';
    let devices = userPushDevices.get(uid);
    let hydratedFromFirestore = false;
    if (!devices || devices.size === 0 || (deviceId && !devices.has(deviceId))) {
      hydratedFromFirestore = await hydrateOwnPushSubscriptionsFromFirestore(uid, idToken);
      devices = userPushDevices.get(uid);
    }
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      registeredDevices: devices ? devices.size : 0,
      hasCurrentDevice: Boolean(deviceId && devices?.has(deviceId)),
      persistentVapid: hasEnvVapid,
      hydratedFromFirestore,
    });
  }));

  app.post('/api/push/subscribe', requireFirebaseAuth, wrapAsync(async (req: AuthedRequest, res: Response) => {
    const uid = req.authUser!.uid;
    const idToken = req.authToken!;
    const body = req.body as {
      deviceId?: unknown;
      subscription?: {
        endpoint?: unknown;
        expirationTime?: unknown;
        keys?: { p256dh?: unknown; auth?: unknown };
      };
    };

    if (typeof body?.deviceId !== 'string' || !VALID_DEVICE_ID_RE.test(body.deviceId)) {
      res.status(400).json({ error: 'Invalid deviceId.' });
      return;
    }

    const sub = body.subscription;
    if (
      !sub ||
      !isAllowedPushEndpoint(sub.endpoint) ||
      typeof sub.keys?.p256dh !== 'string' ||
      !VALID_B64URL_RE.test(sub.keys.p256dh) ||
      typeof sub.keys?.auth !== 'string' ||
      !VALID_B64URL_RE.test(sub.keys.auth)
    ) {
      res.status(400).json({ error: 'Invalid or unsupported push subscription.' });
      return;
    }

    const cleanSubscription: webpush.PushSubscription = {
      endpoint: sub.endpoint,
      keys: {
        p256dh: sub.keys.p256dh,
        auth: sub.keys.auth,
      },
    };

    const ua = typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : '';
    const deviceCount = registerDeviceSubscription(uid, body.deviceId, cleanSubscription, ua);
    const persisted = await persistPushSubscriptionToFirestore(
      uid,
      body.deviceId,
      cleanSubscription,
      ua,
      idToken,
    );

    res.setHeader('Cache-Control', 'no-store');
    res.json({ ok: true, registeredDevices: deviceCount, persisted });
  }));

  app.post('/api/push/unsubscribe', requireFirebaseAuth, wrapAsync(async (req: AuthedRequest, res: Response) => {
    const uid = req.authUser!.uid;
    const idToken = req.authToken!;
    const body = req.body as { deviceId?: unknown };
    if (typeof body?.deviceId !== 'string' || !VALID_DEVICE_ID_RE.test(body.deviceId)) {
      res.status(400).json({ error: 'Invalid deviceId.' });
      return;
    }
    const devices = userPushDevices.get(uid);
    devices?.delete(body.deviceId);
    schedulePersistPushDevices();
    const deleted = await deletePushSubscriptionFromFirestore(uid, body.deviceId, idToken);
    res.setHeader('Cache-Control', 'no-store');
    res.json({ ok: true, registeredDevices: devices ? devices.size : 0, persistedDelete: deleted });
  }));

  app.post('/api/push/send', requireFirebaseAuth, wrapAsync(async (req: AuthedRequest, res: Response) => {
    const senderUid = req.authUser!.uid;
    if (!checkSenderRateLimit(senderUid)) {
      res.status(429).json({ error: 'Notification rate limit exceeded.' });
      return;
    }

    const body = req.body as {
      recipientUids?: unknown;
      kind?: unknown;
      title?: unknown;
      body?: unknown;
      tag?: unknown;
      targetType?: unknown;
      targetId?: unknown;
      callId?: unknown;
      callType?: unknown;
      senderName?: unknown;
    };

    if (!Array.isArray(body?.recipientUids) || body.recipientUids.length === 0) {
      res.status(400).json({ error: 'recipientUids is required.' });
      return;
    }

    const recipientUids = Array.from(
      new Set(
        body.recipientUids
          .filter((u): u is string => typeof u === 'string' && VALID_ID_RE.test(u) && u !== senderUid)
          .slice(0, 50),
      ),
    );

    if (recipientUids.length === 0) {
      res.json({ ok: true, sent: 0, failed: 0 });
      return;
    }

    const kind = typeof body.kind === 'string' && ALLOWED_KINDS.has(body.kind) ? body.kind : null;
    if (!kind || kind === 'test') {
      res.status(400).json({ error: 'Invalid notification kind.' });
      return;
    }

    const title = sanitizeText(body.title, 80);
    const notifBody = sanitizeText(body.body, 180);
    if (!title || !notifBody) {
      res.status(400).json({ error: 'Notification title and body are required.' });
      return;
    }

    const tag =
      typeof body.tag === 'string' && VALID_TAG_RE.test(body.tag)
        ? body.tag
        : `zapp-${kind}-${Date.now()}`;
    const targetType =
      typeof body.targetType === 'string' && ALLOWED_TARGET_TYPES.has(body.targetType)
        ? body.targetType
        : 'chat';
    const targetId =
      typeof body.targetId === 'string' && body.targetId.length <= 128 && /^[a-zA-Z0-9_-]*$/.test(body.targetId)
        ? body.targetId
        : '';
    const callId =
      typeof body.callId === 'string' && body.callId.length <= 128 && /^[a-zA-Z0-9_-]*$/.test(body.callId)
        ? body.callId
        : '';
    const callType = body.callType === 'video' ? 'video' : 'voice';
    const senderName = sanitizeText(body.senderName, 60) || 'Zapp Friend';

    const pushPayload = {
      title,
      body: notifBody,
      data: {
        kind,
        tag,
        targetType,
        targetId,
        callId,
        callType,
        callerName: senderName,
        senderUid,
        senderName,
        sentAtMs: Date.now(),
      },
    };

    const result = await dispatchWebPushToUids(recipientUids, pushPayload, {
      ttlSec: kind === 'call' ? 45 : 3600,
      urgency: 'high',
      topic: kind === 'call' && callId ? `call-${callId}` : undefined,
    });

    res.json({ ok: true, ...result });
  }));

  app.post('/api/push/test', requireFirebaseAuth, wrapAsync(async (req: AuthedRequest, res: Response) => {
    const uid = req.authUser!.uid;
    const idToken = req.authToken!;
    let devices = userPushDevices.get(uid);
    if (!devices || devices.size === 0) {
      await hydrateOwnPushSubscriptionsFromFirestore(uid, idToken);
      devices = userPushDevices.get(uid);
    }
    if (!devices || devices.size === 0) {
      res.status(404).json({
        error: 'No mobile push device registered yet. Tap Enable Alerts first.',
      });
      return;
    }

    const result = await dispatchWebPushToUids(
      [uid],
      {
        title: 'Zapp · Test Alert',
        body: 'Background mobile notifications with sound are active on this device!',
        data: {
          kind: 'test',
          tag: `zapp-test-${Date.now()}`,
          targetType: 'settings',
          targetId: '',
          senderUid: uid,
          senderName: 'Zapp',
          sentAtMs: Date.now(),
        },
      },
      { ttlSec: 60, urgency: 'high' },
    );

    res.json({ ok: true, ...result });
  }));

  // -------------------------------------------------------------------------
  // Private Media Endpoints
  // Persistent uploads now use Firebase Storage directly (works on GitHub Pages
  // under /zapp/ and survives restarts). GET/DELETE remain available strictly
  // as legacy read/cleanup compatibility for pre-Step-3 local-disk files.
  // -------------------------------------------------------------------------
  app.post(
    '/api/media/upload',
    requireFirebaseAuth,
    (_req: AuthedRequest, res: Response) => {
      res.status(410).json({
        error: 'Temporary local disk media uploads are retired. Use Firebase Storage.',
      });
    },
  );

  app.get('/api/media/:mediaId', requireFirebaseAuth, wrapAsync(async (req: AuthedRequest, res: Response) => {
    const uid = req.authUser!.uid;
    const idToken = req.authToken!;
    const mediaId = String(req.params.mediaId || '').trim();
    const binPath = resolveConfinedMediaPath(mediaId, '.bin');
    const metaPath = resolveConfinedMediaPath(mediaId, '.json');
    if (!binPath || !metaPath) {
      res.status(400).json({ error: 'Invalid media identifier.' });
      return;
    }

    let meta: PrivateMediaMeta;
    try {
      const rawMeta = await fs.promises.readFile(metaPath, 'utf8');
      meta = JSON.parse(rawMeta) as PrivateMediaMeta;
    } catch {
      res.status(404).json({ error: 'Media not found.' });
      return;
    }

    const allowed =
      meta.ownerUid === uid ||
      (await verifyScopeMembership(uid, idToken, meta.scopeType, meta.scopeId));
    if (!allowed) {
      res.status(403).json({ error: 'Access denied for this private file.' });
      return;
    }

    let stat: fs.Stats;
    try {
      stat = await fs.promises.stat(binPath);
    } catch {
      res.status(404).json({ error: 'Media content unavailable.' });
      return;
    }

    const isInlineSafe = INLINE_SAFE_MIME_PREFIXES.some((p) => meta.mimeType.startsWith(p));
    const disposition = isInlineSafe ? 'inline' : 'attachment';
    const encodedName = encodeURIComponent(meta.fileName);

    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, max-age=3600');
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Content-Type', meta.mimeType);
    res.setHeader(
      'Content-Disposition',
      `${disposition}; filename="${meta.fileName.replace(/"/g, '')}"; filename*=UTF-8''${encodedName}`,
    );

    const rangeHeader = req.headers.range;
    if (rangeHeader && /^bytes=\d*-\d*$/.test(rangeHeader)) {
      const [startStr, endStr] = rangeHeader.replace('bytes=', '').split('-');
      let start = 0;
      let end = stat.size - 1;
      if (!startStr && endStr) {
        const suffixLen = Number(endStr);
        if (!Number.isFinite(suffixLen) || suffixLen <= 0) {
          res.status(416).setHeader('Content-Range', `bytes */${stat.size}`).end();
          return;
        }
        start = Math.max(0, stat.size - suffixLen);
        end = stat.size - 1;
      } else {
        start = startStr ? Number(startStr) : 0;
        end = endStr ? Math.min(Number(endStr), stat.size - 1) : stat.size - 1;
      }
      if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || start > end || start >= stat.size) {
        res.status(416).setHeader('Content-Range', `bytes */${stat.size}`).end();
        return;
      }
      res.status(206);
      res.setHeader('Content-Range', `bytes ${start}-${end}/${stat.size}`);
      res.setHeader('Content-Length', String(end - start + 1));
      const stream = fs.createReadStream(binPath, { start, end });
      stream.on('error', () => {
        if (!res.headersSent) res.status(500).json({ error: 'Failed to stream media.' });
        else res.end();
      });
      stream.pipe(res);
      return;
    }

    res.setHeader('Content-Length', String(stat.size));
    const stream = fs.createReadStream(binPath);
    stream.on('error', () => {
      if (!res.headersSent) res.status(500).json({ error: 'Failed to stream media.' });
      else res.end();
    });
    stream.pipe(res);
  }));

  app.delete(
    '/api/media/:mediaId',
    requireFirebaseAuth,
    wrapAsync(async (req: AuthedRequest, res: Response) => {
      const uid = req.authUser!.uid;
      const mediaId = String(req.params.mediaId || '').trim();
      const binPath = resolveConfinedMediaPath(mediaId, '.bin');
      const metaPath = resolveConfinedMediaPath(mediaId, '.json');
      if (!binPath || !metaPath) {
        res.status(400).json({ error: 'Invalid media identifier.' });
        return;
      }

      let meta: PrivateMediaMeta;
      try {
        const rawMeta = await fs.promises.readFile(metaPath, 'utf8');
        meta = JSON.parse(rawMeta) as PrivateMediaMeta;
      } catch {
        res.json({ ok: true, deleted: false });
        return;
      }

      if (meta.ownerUid !== uid) {
        res.status(403).json({ error: 'Only the sender can delete this media file.' });
        return;
      }

      await Promise.all([
        fs.promises.unlink(binPath).catch(() => {}),
        fs.promises.unlink(metaPath).catch(() => {}),
      ]);
      res.json({ ok: true, deleted: true });
    }),
  );

  // -------------------------------------------------------------------------
  // VR Feature Flags Governance & Server-Side Access Gating (Step 7)
  // Both VR Reality Call and VR Workspace remain LOCKED & OFF by default.
  // -------------------------------------------------------------------------
  type FirestoreRestValue =
    | { nullValue: null }
    | { booleanValue: boolean }
    | { integerValue: string }
    | { doubleValue: number }
    | { stringValue: string }
    | { timestampValue: string }
    | { arrayValue: { values?: FirestoreRestValue[] } }
    | { mapValue: { fields?: Record<string, FirestoreRestValue> } };

  const decodeFirestoreValue = (val: FirestoreRestValue | undefined): unknown => {
    if (!val) return undefined;
    if ('nullValue' in val) return null;
    if ('booleanValue' in val) return val.booleanValue;
    if ('integerValue' in val) return Number(val.integerValue);
    if ('doubleValue' in val) return val.doubleValue;
    if ('stringValue' in val) return val.stringValue;
    if ('timestampValue' in val) return val.timestampValue;
    if ('arrayValue' in val) {
      return (val.arrayValue.values || []).map((item) => decodeFirestoreValue(item));
    }
    if ('mapValue' in val) {
      const out: Record<string, unknown> = {};
      const entries = Object.entries(val.mapValue.fields || {});
      for (const [k, v] of entries) {
        out[k] = decodeFirestoreValue(v);
      }
      return out;
    }
    return undefined;
  };

  const encodeFirestoreValue = (val: unknown): FirestoreRestValue => {
    if (val === null || val === undefined) return { nullValue: null };
    if (typeof val === 'boolean') return { booleanValue: val };
    if (typeof val === 'number') {
      if (Number.isInteger(val)) return { integerValue: String(val) };
      return { doubleValue: val };
    }
    if (typeof val === 'string') return { stringValue: val };
    if (Array.isArray(val)) {
      return { arrayValue: { values: val.map((item) => encodeFirestoreValue(item)) } };
    }
    if (typeof val === 'object') {
      const fields: Record<string, FirestoreRestValue> = {};
      for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
        if (v !== undefined) fields[k] = encodeFirestoreValue(v);
      }
      return { mapValue: { fields } };
    }
    return { stringValue: String(val) };
  };

  const firestoreDocBase = (): string =>
    `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      FIREBASE_PROJECT_ID,
    )}/databases/${encodeURIComponent(FIRESTORE_DATABASE_ID || '(default)')}/documents`;

  const firestoreDocName = (docPath: string): string =>
    `projects/${FIREBASE_PROJECT_ID}/databases/${FIRESTORE_DATABASE_ID || '(default)'}/documents/${docPath}`;

  const readFirestoreDocAsCaller = async (
    docPath: string,
    idToken: string,
  ): Promise<{ ok: true; exists: boolean; data: Record<string, unknown> | null } | { ok: false; status: number }> => {
    if (!FIREBASE_PROJECT_ID || !idToken) {
      return { ok: false, status: 503 };
    }
    const url = `${firestoreDocBase()}/${docPath.split('/').map(encodeURIComponent).join('/')}`;
    try {
      const resp = await fetch(url, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${idToken}`,
          'Cache-Control': 'no-cache',
        },
        cache: 'no-store',
      });
      if (resp.status === 404) {
        return { ok: true, exists: false, data: null };
      }
      if (!resp.ok) {
        return { ok: false, status: resp.status };
      }
      const json = (await resp.json()) as { fields?: Record<string, FirestoreRestValue> };
      const out: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(json.fields || {})) {
        out[k] = decodeFirestoreValue(v);
      }
      return { ok: true, exists: true, data: out };
    } catch {
      return { ok: false, status: 503 };
    }
  };

  const normalizeRealityConfigFromDoc = (raw: Record<string, unknown> | null): VrRealityPolicy => {
    if (!raw) return { ...DEFAULT_VR_REALITY_POLICY };
    return {
      ...DEFAULT_VR_REALITY_POLICY,
      enabled: raw.enabled === true,
      showComingSoonPreview: raw.showComingSoonPreview === true,
      freeAccessEnabled: raw.freeAccessEnabled === true,
      trialEnabled: raw.trialEnabled === true,
      rewardAccessEnabled:
        raw.rewardAccessEnabled === undefined
          ? DEFAULT_VR_REALITY_POLICY.rewardAccessEnabled
          : raw.rewardAccessEnabled === true,
      eligibilityMode:
        typeof raw.eligibilityMode === 'string' &&
        ['none', 'admins_only', 'allowlist', 'trial_or_paid', 'all_users'].includes(raw.eligibilityMode)
          ? (raw.eligibilityMode as VrRealityPolicy['eligibilityMode'])
          : DEFAULT_VR_REALITY_POLICY.eligibilityMode,
      allowedUids: Array.isArray(raw.allowedUids)
        ? raw.allowedUids.filter((u): u is string => typeof u === 'string').slice(0, 200)
        : [],
      trialDurationDays:
        typeof raw.trialDurationDays === 'number' && Number.isFinite(raw.trialDurationDays)
          ? raw.trialDurationDays
          : DEFAULT_VR_REALITY_POLICY.trialDurationDays,
      invitePointsForTrial:
        typeof raw.invitePointsForTrial === 'number' && Number.isFinite(raw.invitePointsForTrial)
          ? raw.invitePointsForTrial
          : DEFAULT_VR_REALITY_POLICY.invitePointsForTrial,
      zappPointsForTrial:
        typeof raw.zappPointsForTrial === 'number' && Number.isFinite(raw.zappPointsForTrial)
          ? raw.zappPointsForTrial
          : DEFAULT_VR_REALITY_POLICY.zappPointsForTrial,
      enabledTiers: Array.isArray(raw.enabledTiers)
        ? (raw.enabledTiers.filter((t) => typeof t === 'string') as VrRealityPolicy['enabledTiers'])
        : DEFAULT_VR_REALITY_POLICY.enabledTiers,
      availableEnvironments: Array.isArray(raw.availableEnvironments)
        ? raw.availableEnvironments.filter((e): e is string => typeof e === 'string')
        : DEFAULT_VR_REALITY_POLICY.availableEnvironments,
      packages: Array.isArray(raw.packages)
        ? (raw.packages as VrRealityPolicy['packages'])
        : DEFAULT_VR_REALITY_POLICY.packages,
      paymentProviderReady: raw.paymentProviderReady === true,
      updatedByUid: typeof raw.updatedByUid === 'string' ? raw.updatedByUid : '',
    };
  };

  const normalizeWorkspaceConfigFromDoc = (raw: Record<string, unknown> | null): VrWorkspacePolicy => {
    if (!raw) return { ...DEFAULT_VR_WORKSPACE_POLICY };
    return {
      ...DEFAULT_VR_WORKSPACE_POLICY,
      enabled: raw.enabled === true,
      showComingSoonPreview: raw.showComingSoonPreview === true,
      freeAccessEnabled: raw.freeAccessEnabled === true,
      trialEnabled: raw.trialEnabled === true,
      rewardAccessEnabled: raw.rewardAccessEnabled === true,
      eligibilityMode:
        typeof raw.eligibilityMode === 'string' &&
        ['none', 'admins_only', 'allowlist', 'trial_or_paid', 'all_users'].includes(raw.eligibilityMode)
          ? (raw.eligibilityMode as VrWorkspacePolicy['eligibilityMode'])
          : DEFAULT_VR_WORKSPACE_POLICY.eligibilityMode,
      allowedUids: Array.isArray(raw.allowedUids)
        ? raw.allowedUids.filter((u): u is string => typeof u === 'string').slice(0, 200)
        : [],
      trialDurationDays:
        typeof raw.trialDurationDays === 'number' && Number.isFinite(raw.trialDurationDays)
          ? raw.trialDurationDays
          : DEFAULT_VR_WORKSPACE_POLICY.trialDurationDays,
      invitePointsForWorkspace:
        typeof raw.invitePointsForWorkspace === 'number' && Number.isFinite(raw.invitePointsForWorkspace)
          ? raw.invitePointsForWorkspace
          : DEFAULT_VR_WORKSPACE_POLICY.invitePointsForWorkspace,
      zappPointsForWorkspace:
        typeof raw.zappPointsForWorkspace === 'number' && Number.isFinite(raw.zappPointsForWorkspace)
          ? raw.zappPointsForWorkspace
          : DEFAULT_VR_WORKSPACE_POLICY.zappPointsForWorkspace,
      screenSharingEnabled: raw.screenSharingEnabled === true,
      spatialAudioEnabled: raw.spatialAudioEnabled === true,
      webXrRequired: raw.webXrRequired !== false,
      maxParticipants:
        typeof raw.maxParticipants === 'number' && Number.isFinite(raw.maxParticipants)
          ? raw.maxParticipants
          : DEFAULT_VR_WORKSPACE_POLICY.maxParticipants,
      enabledTiers: Array.isArray(raw.enabledTiers)
        ? (raw.enabledTiers.filter((t) => typeof t === 'string') as VrWorkspacePolicy['enabledTiers'])
        : DEFAULT_VR_WORKSPACE_POLICY.enabledTiers,
      availableEnvironments: Array.isArray(raw.availableEnvironments)
        ? raw.availableEnvironments.filter((e): e is string => typeof e === 'string')
        : DEFAULT_VR_WORKSPACE_POLICY.availableEnvironments,
      packages: Array.isArray(raw.packages)
        ? (raw.packages as VrWorkspacePolicy['packages'])
        : DEFAULT_VR_WORKSPACE_POLICY.packages,
      paymentProviderReady: raw.paymentProviderReady === true,
      updatedByUid: typeof raw.updatedByUid === 'string' ? raw.updatedByUid : '',
    };
  };

  const toUserAccessSnapshot = (uid: string, raw: Record<string, unknown> | null): VrUserAccessSnapshot | null => {
    if (!raw) return null;
    const trialStatus =
      raw.trialStatus === 'active' || raw.trialStatus === 'used' ? raw.trialStatus : 'eligible';
    const tier =
      raw.tier === 'vr_lite' || raw.tier === 'vr_plus' || raw.tier === 'vr_ultimate'
        ? raw.tier
        : 'none';
    return {
      uid,
      trialStatus,
      activePackageId: typeof raw.activePackageId === 'string' ? raw.activePackageId : '',
      tier,
      expiresAtMs: typeof raw.expiresAtMs === 'number' && Number.isFinite(raw.expiresAtMs) ? raw.expiresAtMs : 0,
    };
  };

  app.get('/api/vr/status', requireFirebaseAuth, wrapAsync(async (req: AuthedRequest, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const user = req.authUser!;
    const idToken = req.authToken!;
    const [isAdmin, realityRes, workspaceRes, accessRes] = await Promise.all([
      verifyIsSuperAdmin(user, idToken),
      readFirestoreDocAsCaller('appConfig/vrRealityCall', idToken),
      readFirestoreDocAsCaller('appConfig/vrWorkspace', idToken),
      readFirestoreDocAsCaller(`vrAccess/${user.uid}`, idToken),
    ]);

    const realityConfig = realityRes.ok ? normalizeRealityConfigFromDoc(realityRes.data) : { ...DEFAULT_VR_REALITY_POLICY };
    const workspaceConfig = workspaceRes.ok ? normalizeWorkspaceConfigFromDoc(workspaceRes.data) : { ...DEFAULT_VR_WORKSPACE_POLICY };
    const userAccess = accessRes.ok ? toUserAccessSnapshot(user.uid, accessRes.data) : null;

    const realityDecision = evaluateVrFeatureAccess({
      feature: 'vrRealityCall',
      config: realityConfig,
      uid: user.uid,
      isAdmin,
      userAccess,
    });
    const workspaceDecision = evaluateVrFeatureAccess({
      feature: 'vrWorkspace',
      config: workspaceConfig,
      uid: user.uid,
      isAdmin,
      userAccess,
    });

    // Never leak allowedUids lists to ordinary users
    res.json({
      vrRealityCall: {
        enabled: realityConfig.enabled,
        showComingSoonPreview: realityConfig.showComingSoonPreview,
        trialEnabled: realityConfig.trialEnabled,
        rewardAccessEnabled: realityConfig.rewardAccessEnabled,
        paymentProviderReady: realityConfig.paymentProviderReady,
        access: realityDecision,
      },
      vrWorkspace: {
        enabled: workspaceConfig.enabled,
        showComingSoonPreview: workspaceConfig.showComingSoonPreview,
        trialEnabled: workspaceConfig.trialEnabled,
        rewardAccessEnabled: workspaceConfig.rewardAccessEnabled,
        paymentProviderReady: workspaceConfig.paymentProviderReady,
        screenSharingEnabled: workspaceConfig.screenSharingEnabled,
        spatialAudioEnabled: workspaceConfig.spatialAudioEnabled,
        webXrRequired: workspaceConfig.webXrRequired,
        maxParticipants: workspaceConfig.maxParticipants,
        access: workspaceDecision,
      },
      compatibility: VR_FUTURE_COMPATIBILITY_SPEC,
    });
  }));

  app.post('/api/vr/session/authorize', requireFirebaseAuth, wrapAsync(async (req: AuthedRequest, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const user = req.authUser!;
    const idToken = req.authToken!;
    const featureRaw = (req.body as { feature?: unknown } | undefined)?.feature;
    if (featureRaw !== 'vrRealityCall' && featureRaw !== 'vrWorkspace') {
      res.status(400).json({ allowed: false, code: 'invalid_feature', reason: 'Invalid VR feature requested.' });
      return;
    }
    const feature: VrFeatureKey = featureRaw;

    const [isAdmin, cfgRes, accessRes] = await Promise.all([
      verifyIsSuperAdmin(user, idToken),
      readFirestoreDocAsCaller(`appConfig/${feature}`, idToken),
      readFirestoreDocAsCaller(`vrAccess/${user.uid}`, idToken),
    ]);

    if (!cfgRes.ok) {
      res.status(403).json({
        allowed: false,
        code: 'feature_disabled',
        reason: 'VR policy could not be verified; access denied by fail-closed policy.',
      });
      return;
    }

    const config =
      feature === 'vrRealityCall'
        ? normalizeRealityConfigFromDoc(cfgRes.data)
        : normalizeWorkspaceConfigFromDoc(cfgRes.data);
    const userAccess = accessRes.ok ? toUserAccessSnapshot(user.uid, accessRes.data) : null;

    const decision = evaluateVrFeatureAccess({
      feature,
      config,
      uid: user.uid,
      isAdmin,
      userAccess,
    });

    if (!decision.allowed) {
      res.status(403).json({ ...decision, sessionCreated: false });
      return;
    }

    // Honest architecture boundary: never create fake VR sessions or charge users
    res.json({
      allowed: true,
      code: decision.code,
      reason: `${decision.reason} Live VR session streaming is not yet launched in this build.`,
      mode: 'architecture_only_not_launched',
      sessionCreated: false,
    });
  }));

  app.post('/api/vr/rewards/validate', requireFirebaseAuth, wrapAsync(async (req: AuthedRequest, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const user = req.authUser!;
    const idToken = req.authToken!;
    const rewardIdRaw = (req.body as { rewardId?: unknown } | undefined)?.rewardId;
    const rewardId = typeof rewardIdRaw === 'string' ? rewardIdRaw.trim() : '';
    if (!/^[a-zA-Z0-9_-]{2,128}$/.test(rewardId)) {
      res.status(400).json({ allowed: false, reason: 'Invalid reward identifier.' });
      return;
    }

    const [rewardRes, cfgRes, accessRes] = await Promise.all([
      readFirestoreDocAsCaller(`rewardCatalog/${rewardId}`, idToken),
      readFirestoreDocAsCaller('appConfig/vrRealityCall', idToken),
      readFirestoreDocAsCaller(`vrAccess/${user.uid}`, idToken),
    ]);

    if (!rewardRes.ok || !rewardRes.exists || !rewardRes.data) {
      res.status(404).json({ allowed: false, reason: 'Reward catalog item not found.' });
      return;
    }
    if (rewardRes.data.active !== true) {
      res.status(403).json({ allowed: false, reason: 'This reward is currently inactive.' });
      return;
    }

    const realityConfig = cfgRes.ok
      ? normalizeRealityConfigFromDoc(cfgRes.data)
      : { ...DEFAULT_VR_REALITY_POLICY };
    const userAccess = accessRes.ok ? toUserAccessSnapshot(user.uid, accessRes.data) : null;

    const policyCheck = evaluateVrRewardRedemptionPolicy({
      rewardCategory: typeof rewardRes.data.category === 'string' ? rewardRes.data.category : '',
      requiresVrEnabled: rewardRes.data.requiresVrEnabled === true,
      realityConfig,
      userAccess,
    });

    if (!policyCheck.allowed) {
      res.status(403).json(policyCheck);
      return;
    }

    res.json({
      allowed: true,
      rewardId,
      category: rewardRes.data.category,
      costPoints: typeof rewardRes.data.costPoints === 'number' ? rewardRes.data.costPoints : 0,
      costInvitePoints: typeof rewardRes.data.costInvitePoints === 'number' ? rewardRes.data.costInvitePoints : 0,
    });
  }));

  app.get('/api/admin/vr/config', requireFirebaseAuth, wrapAsync(async (req: AuthedRequest, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const user = req.authUser!;
    const idToken = req.authToken!;
    const isAdmin = await verifyIsSuperAdmin(user, idToken);
    if (!isAdmin) {
      res.status(403).json({ error: 'Super Admin authorization required.' });
      return;
    }

    const [realityRes, workspaceRes] = await Promise.all([
      readFirestoreDocAsCaller('appConfig/vrRealityCall', idToken),
      readFirestoreDocAsCaller('appConfig/vrWorkspace', idToken),
    ]);

    res.json({
      vrRealityCall: realityRes.ok ? normalizeRealityConfigFromDoc(realityRes.data) : { ...DEFAULT_VR_REALITY_POLICY },
      vrWorkspace: workspaceRes.ok ? normalizeWorkspaceConfigFromDoc(workspaceRes.data) : { ...DEFAULT_VR_WORKSPACE_POLICY },
      compatibility: VR_FUTURE_COMPATIBILITY_SPEC,
    });
  }));

  app.put('/api/admin/vr/config/:feature', requireFirebaseAuth, wrapAsync(async (req: AuthedRequest, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const user = req.authUser!;
    const idToken = req.authToken!;
    const isAdmin = await verifyIsSuperAdmin(user, idToken);
    if (!isAdmin) {
      res.status(403).json({ error: 'Super Admin authorization required.' });
      return;
    }

    const featureParam = String(req.params.feature || '');
    if (featureParam !== 'vrRealityCall' && featureParam !== 'vrWorkspace') {
      res.status(400).json({ error: 'Invalid VR feature flag identifier.' });
      return;
    }

    const validated =
      featureParam === 'vrRealityCall'
        ? validateVrRealityConfigPatch(req.body, user.uid)
        : validateVrWorkspaceConfigPatch(req.body, user.uid);

    if (!validated.ok) {
      res.status(400).json({ error: validated.error });
      return;
    }

    if (!FIREBASE_PROJECT_ID) {
      res.status(503).json({ error: 'Firebase project configuration is unavailable on the server.' });
      return;
    }

    const configFields: Record<string, FirestoreRestValue> = {};
    for (const [k, v] of Object.entries(validated.config as unknown as Record<string, unknown>)) {
      if (v !== undefined) configFields[k] = encodeFirestoreValue(v);
    }

    const auditId = `vr_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`;
    const summary =
      featureParam === 'vrRealityCall'
        ? `Updated VR Reality Call flags (enabled=${validated.config.enabled}, trial=${validated.config.trialEnabled}, rewardAccess=${validated.config.rewardAccessEnabled}, mode=${validated.config.eligibilityMode})`
        : `Updated VR Workspace flags (enabled=${validated.config.enabled}, trial=${validated.config.trialEnabled}, rewardAccess=${validated.config.rewardAccessEnabled}, mode=${validated.config.eligibilityMode})`;

    const auditFields: Record<string, FirestoreRestValue> = {
      adminUid: encodeFirestoreValue(user.uid),
      adminEmail: encodeFirestoreValue((user.email || '').slice(0, 254)),
      action: encodeFirestoreValue(featureParam === 'vrRealityCall' ? 'update_vr_config' : 'update_vr_workspace_config'),
      targetType: encodeFirestoreValue('vr_config'),
      targetId: encodeFirestoreValue(featureParam),
      summary: encodeFirestoreValue(summary.slice(0, 300)),
    };

    const commitUrl = `${firestoreDocBase()}:commit`;
    try {
      const resp = await fetch(commitUrl, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${idToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          writes: [
            {
              update: {
                name: firestoreDocName(`appConfig/${featureParam}`),
                fields: configFields,
              },
              updateTransforms: [
                { fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' },
              ],
            },
            {
              update: {
                name: firestoreDocName(`adminAuditLogs/${auditId}`),
                fields: auditFields,
              },
              currentDocument: { exists: false },
              updateTransforms: [
                { fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' },
              ],
            },
          ],
        }),
      });

      if (!resp.ok) {
        const status = resp.status === 403 ? 403 : resp.status === 400 ? 400 : 503;
        const errText = await resp.text().catch(() => '');
        recordServerError(`/api/admin/vr/config/${featureParam}`, status, errText.slice(0, 140) || 'Firestore commit rejected');
        res.status(status).json({
          error:
            status === 403
              ? 'Firestore Security Rules rejected this VR configuration update.'
              : 'Failed to persist VR configuration to Firestore.',
        });
        return;
      }

      res.json({
        ok: true,
        feature: featureParam,
        config: validated.config,
        auditLogId: auditId,
      });
    } catch {
      recordServerError(`/api/admin/vr/config/${featureParam}`, 503, 'Firestore REST unreachable');
      res.status(503).json({ error: 'Unable to reach Firestore to save VR configuration.' });
    }
  }));

  // -------------------------------------------------------------------------
  // Zapp Universal Game Connector (Strictly Super Admin Isolated)
  // Does NOT expose games to regular users or modify GamingWorldView.
  // -------------------------------------------------------------------------
  const gameBridgeReplayGuard = createReplayGuard({ ttlMs: 6 * 60 * 1000, maxEntries: 10000 });
  const gameApiReplayGuard = createReplayGuard({ ttlMs: 6 * 60 * 1000, maxEntries: 10000 });
  const revokedGameSessionIds = new Set<string>();
  const activeApiSecretEnvelopes = new Map<string, { envelope: string; maxScorePerEvent: number }>();

  const makeConnectorId = (prefix: string): string =>
    `${prefix}_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`;

  const listFirestoreCollectionAsCaller = async (
    collectionPath: string,
    idToken: string,
    pageSize = 100,
  ): Promise<{ ok: true; docs: Array<{ id: string; data: Record<string, unknown> }> } | { ok: false; status: number }> => {
    if (!FIREBASE_PROJECT_ID || !idToken) return { ok: false, status: 503 };
    const url = `${firestoreDocBase()}/${collectionPath.split('/').map(encodeURIComponent).join('/')}?pageSize=${Math.min(200, Math.max(1, pageSize))}`;
    try {
      const resp = await fetch(url, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${idToken}`,
          'Cache-Control': 'no-cache',
        },
        cache: 'no-store',
      });
      if (resp.status === 404) return { ok: true, docs: [] };
      if (!resp.ok) return { ok: false, status: resp.status };
      const json = (await resp.json()) as {
        documents?: Array<{ name?: string; fields?: Record<string, FirestoreRestValue> }>;
      };
      const docs = (json.documents || []).map((doc) => {
        const segs = (doc.name || '').split('/');
        const id = segs[segs.length - 1] || '';
        const data: Record<string, unknown> = {};
        for (const [k, v] of Object.entries(doc.fields || {})) {
          data[k] = decodeFirestoreValue(v);
        }
        return { id, data };
      });
      return { ok: true, docs };
    } catch {
      return { ok: false, status: 503 };
    }
  };

  const commitFirestoreWritesAsCaller = async (
    writes: Array<Record<string, unknown>>,
    idToken: string,
  ): Promise<{ ok: true } | { ok: false; status: number; message: string }> => {
    if (!FIREBASE_PROJECT_ID || !idToken) {
      return { ok: false, status: 503, message: 'Firebase configuration missing.' };
    }
    try {
      const resp = await fetch(`${firestoreDocBase()}:commit`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${idToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ writes }),
      });
      if (!resp.ok) {
        const txt = await resp.text().catch(() => '');
        return {
          ok: false,
          status: resp.status === 403 ? 403 : resp.status === 400 ? 400 : 503,
          message: txt.slice(0, 180) || 'Firestore commit rejected.',
        };
      }
      return { ok: true };
    } catch {
      return { ok: false, status: 503, message: 'Unable to reach Firestore.' };
    }
  };

  const stripConfigSecrets = (raw: Record<string, unknown> | null, gameId: string): GameConfigurationRecord => {
    const apiRaw = (raw?.apiConfig && typeof raw.apiConfig === 'object' ? raw.apiConfig : {}) as Record<string, unknown>;
    const sdkRaw = (raw?.sdkConfig && typeof raw.sdkConfig === 'object' ? raw.sdkConfig : {}) as Record<string, unknown>;
    const dlRaw = (raw?.deepLinkConfig && typeof raw.deepLinkConfig === 'object' ? raw.deepLinkConfig : {}) as Record<string, unknown>;
    const hasSecret = Boolean(raw?.apiSecretHash) || apiRaw.hasApiSecret === true;
    return {
      gameId,
      allowedOrigins: Array.isArray(raw?.allowedOrigins)
        ? raw.allowedOrigins.filter((o): o is string => typeof o === 'string').slice(0, 10)
        : [],
      sdkConfig: {
        ...DEFAULT_SDK_CONFIG,
        ...sdkRaw,
        sandboxPermissions: Array.isArray(sdkRaw.sandboxPermissions)
          ? sdkRaw.sandboxPermissions.filter((s): s is string => typeof s === 'string')
          : DEFAULT_SDK_CONFIG.sandboxPermissions,
      },
      apiConfig: {
        ...DEFAULT_API_CONFIG,
        ...apiRaw,
        hasApiSecret: hasSecret,
        apiKeyPrefix: typeof apiRaw.apiKeyPrefix === 'string' ? apiRaw.apiKeyPrefix : '',
        secretRotatedAtMs: typeof apiRaw.secretRotatedAtMs === 'number' ? apiRaw.secretRotatedAtMs : 0,
      },
      deepLinkConfig: {
        ...DEFAULT_DEEP_LINK_CONFIG,
        ...dlRaw,
      },
      updatedByUid: typeof raw?.updatedByUid === 'string' ? raw.updatedByUid : '',
      updatedAt: typeof raw?.updatedAt === 'string' ? raw.updatedAt : undefined,
    };
  };

  const requireVerifiedSuperAdmin = async (
    req: AuthedRequest,
    res: Response,
  ): Promise<{ user: VerifiedFirebaseUser; idToken: string } | null> => {
    res.setHeader('Cache-Control', 'no-store');
    const user = req.authUser;
    const authHeader = String(req.headers.authorization || '');
    const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!user || !idToken) {
      res.status(401).json({ error: 'Authentication required.' });
      return null;
    }
    const isAdmin = await verifyIsSuperAdmin(user, idToken);
    if (!isAdmin) {
      res.status(403).json({ error: 'Super Admin verification required.' });
      return null;
    }
    return { user, idToken };
  };

  const buildFieldsMap = (obj: Record<string, unknown>): Record<string, FirestoreRestValue> => {
    const out: Record<string, FirestoreRestValue> = {};
    for (const [k, v] of Object.entries(obj)) {
      if (v !== undefined) out[k] = encodeFirestoreValue(v);
    }
    return out;
  };

  const buildConnectorAuditWrite = (user: VerifiedFirebaseUser, action: string, targetId: string, summary: string) => {
    const auditId = makeConnectorId('gcl');
    return {
      update: {
        name: firestoreDocName(`adminAuditLogs/${auditId}`),
        fields: buildFieldsMap({
          adminUid: user.uid,
          adminEmail: (user.email || '').slice(0, 254),
          action: action.slice(0, 80),
          targetType: 'game_connector',
          targetId: targetId.slice(0, 128),
          summary: summary.slice(0, 300),
        }),
      },
      currentDocument: { exists: false },
      updateTransforms: [{ fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' }],
    };
  };

  const buildConnectionLogWrite = (params: {
    gameId: string;
    gameName: string;
    actorUid: string;
    eventType: string;
    level: 'info' | 'warn' | 'error';
    status: GameConnectionStatus;
    httpStatus?: number;
    latencyMs?: number;
    diagnosticMessage: string;
    details?: string;
  }) => {
    const logId = makeConnectorId('log');
    return {
      id: logId,
      write: {
        update: {
          name: firestoreDocName(`gameConnectionLogs/${logId}`),
          fields: buildFieldsMap({
            id: logId,
            gameId: params.gameId,
            gameName: params.gameName.slice(0, 80),
            actorUid: params.actorUid,
            eventType: params.eventType.slice(0, 64),
            level: params.level,
            status: params.status,
            httpStatus: params.httpStatus ?? 0,
            latencyMs: params.latencyMs ?? 0,
            diagnosticMessage: params.diagnosticMessage.slice(0, 400),
            details: (params.details || '').slice(0, 600),
            createdAtMs: Date.now(),
          }),
        },
        currentDocument: { exists: false },
        updateTransforms: [{ fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' }],
      },
    };
  };

  app.get('/api/admin/game-connector/overview', requireFirebaseAuth, wrapAsync(async (req: AuthedRequest, res: Response) => {
    const admin = await requireVerifiedSuperAdmin(req, res);
    if (!admin) return;
    const [gamesRes, configsRes, sessionsRes, logsRes] = await Promise.all([
      listFirestoreCollectionAsCaller('connectedGames', admin.idToken, 100),
      listFirestoreCollectionAsCaller('gameConfigurations', admin.idToken, 100),
      listFirestoreCollectionAsCaller('gameSessions', admin.idToken, 100),
      listFirestoreCollectionAsCaller('gameConnectionLogs', admin.idToken, 100),
    ]);
    if (!gamesRes.ok || !configsRes.ok || !sessionsRes.ok || !logsRes.ok) {
      res.status(503).json({ error: 'Unable to load game connector records from Firestore.' });
      return;
    }

    const games = gamesRes.docs
      .map((d) => ({ ...(d.data as unknown as ConnectedGameRecord), id: d.id }))
      .sort((a, b) => (b.lastTestedAtMs || 0) - (a.lastTestedAtMs || 0));

    const configurations: Record<string, GameConfigurationRecord> = {};
    for (const doc of configsRes.docs) {
      const stripped = stripConfigSecrets(doc.data, doc.id);
      configurations[doc.id] = stripped;
      if (typeof doc.data.apiSecretEnvelope === 'string' && doc.data.apiSecretEnvelope) {
        activeApiSecretEnvelopes.set(doc.id, {
          envelope: doc.data.apiSecretEnvelope,
          maxScorePerEvent: stripped.apiConfig.maxScorePerEvent,
        });
      }
    }

    const recentSessions = sessionsRes.docs
      .map((d) => ({ ...(d.data as unknown as GameSessionRecord), id: d.id }))
      .sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0))
      .slice(0, 50);

    const recentLogs = logsRes.docs
      .map((d) => ({ ...(d.data as unknown as GameConnectionLogRecord), id: d.id }))
      .sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0))
      .slice(0, 80);

    const nowMs = Date.now();
    // Auto-promote any scheduled game whose publish timestamp has arrived.
    const dueScheduledWrites: Array<Record<string, unknown>> = [];
    for (const game of games) {
      const meta = getGamePublishMeta(game);
      if (meta.publishState === 'scheduled' && meta.scheduledPublishAtMs > 0 && meta.scheduledPublishAtMs <= nowMs && meta.enabled && game.status === 'connected') {
        const cfg = configurations[game.id];
        const publishedDoc = toPublishedGameRecord(game, cfg, nowMs);
        if (publishedDoc) {
          game.publishState = 'published';
          game.publishedAtMs = publishedDoc.publishedAtMs;
          game.scheduledPublishAtMs = 0;
          game.publishedToHub = true;
          dueScheduledWrites.push(
            {
              update: {
                name: firestoreDocName(`connectedGames/${game.id}`),
                fields: buildFieldsMap({
                  publishState: 'published',
                  publishedAtMs: publishedDoc.publishedAtMs,
                  scheduledPublishAtMs: 0,
                  publishedToHub: true,
                  updatedByUid: admin.user.uid,
                }),
              },
              updateMask: { fieldPaths: ['publishState', 'publishedAtMs', 'scheduledPublishAtMs', 'publishedToHub', 'updatedByUid'] },
              updateTransforms: [{ fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }],
            },
            {
              update: {
                name: firestoreDocName(`publishedGames/${game.id}`),
                fields: buildFieldsMap(publishedDoc as unknown as Record<string, unknown>),
              },
              updateTransforms: [{ fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }],
            },
            buildConnectionLogWrite({
              gameId: game.id,
              gameName: game.name,
              actorUid: admin.user.uid,
              eventType: 'GAME_SCHEDULED_PUBLISHED',
              level: 'info',
              status: game.status,
              diagnosticMessage: 'Scheduled game reached its publish time and is now live in Connected Games.',
            }).write,
          );
        }
      }
    }
    if (dueScheduledWrites.length > 0) {
      await commitFirestoreWritesAsCaller(dueScheduledWrites, admin.idToken);
    }

    const stats = computeConnectorDashboardStats(games, recentSessions.length);
    res.json({ ok: true, stats, games, configurations, recentSessions, recentLogs });
  }));

  app.post('/api/admin/game-connector/games', requireFirebaseAuth, wrapAsync(async (req: AuthedRequest, res: Response) => {
    const admin = await requireVerifiedSuperAdmin(req, res);
    if (!admin) return;
    const validated = validateGameFormInput((req.body || {}) as Record<string, unknown>);
    if (!validated.ok) {
      res.status(400).json({ error: validated.error });
      return;
    }

    const gameId = makeConnectorId('game');
    const nowMs = Date.now();
    let oneTimeApiSecret: string | null = null;
    const configPayload: Record<string, unknown> = {
      gameId,
      allowedOrigins: validated.config.allowedOrigins,
      sdkConfig: validated.config.sdkConfig,
      apiConfig: { ...validated.config.apiConfig },
      deepLinkConfig: validated.config.deepLinkConfig,
      updatedByUid: admin.user.uid,
    };

    if (validated.game.authMethod === 'api_hmac' || validated.game.integrationType === 'api') {
      const secretData = generateConnectorApiSecret();
      const envelope = encryptSecretEnvelope(secretData.plaintextSecret);
      oneTimeApiSecret = secretData.plaintextSecret;
      configPayload.apiSecretHash = secretData.secretHash;
      configPayload.apiSecretSalt = secretData.secretSalt;
      configPayload.apiSecretEnvelope = envelope;
      (configPayload.apiConfig as Record<string, unknown>).apiKeyPrefix = secretData.keyPrefix;
      (configPayload.apiConfig as Record<string, unknown>).hasApiSecret = true;
      (configPayload.apiConfig as Record<string, unknown>).secretRotatedAtMs = nowMs;
      activeApiSecretEnvelopes.set(gameId, {
        envelope,
        maxScorePerEvent: validated.config.apiConfig.maxScorePerEvent,
      });
    }

    const gameRecord: Record<string, unknown> = {
      id: gameId,
      ...validated.game,
      status: 'pending',
      active: false,
      publishedToHub: false,
      publishState: 'draft',
      enabled: true,
      multiplayerSupported: false,
      featured: false,
      scheduledPublishAtMs: 0,
      publishedAtMs: 0,
      maxPlayers: 4,
      lastDiagnosticMessage: 'Game registered as DRAFT. Run Test Connection and explicitly Publish when ready.',
      lastTestedAtMs: 0,
      createdByUid: admin.user.uid,
      updatedByUid: admin.user.uid,
    };

    const logEntry = buildConnectionLogWrite({
      gameId,
      gameName: validated.game.name,
      actorUid: admin.user.uid,
      eventType: 'GAME_REGISTERED',
      level: 'info',
      status: 'pending',
      diagnosticMessage: 'New external game connector registered (pending verification).',
      details: `type=${validated.game.integrationType} launch=${validated.game.launchMode} auth=${validated.game.authMethod}`,
    });

    const commit = await commitFirestoreWritesAsCaller([
      {
        update: { name: firestoreDocName(`connectedGames/${gameId}`), fields: buildFieldsMap(gameRecord) },
        currentDocument: { exists: false },
        updateTransforms: [
          { fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' },
          { fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' },
        ],
      },
      {
        update: { name: firestoreDocName(`gameConfigurations/${gameId}`), fields: buildFieldsMap(configPayload) },
        currentDocument: { exists: false },
        updateTransforms: [{ fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }],
      },
      logEntry.write,
      buildConnectorAuditWrite(admin.user, 'register_external_game', gameId, `Registered external game ${validated.game.name} (${validated.game.integrationType})`),
    ], admin.idToken);

    if (!commit.ok) {
      res.status(commit.status).json({ error: commit.message });
      return;
    }

    res.status(201).json({
      ok: true,
      game: gameRecord,
      configuration: stripConfigSecrets(configPayload, gameId),
      oneTimeApiSecret,
    });
  }));

  app.put('/api/admin/game-connector/games/:gameId', requireFirebaseAuth, wrapAsync(async (req: AuthedRequest, res: Response) => {
    const admin = await requireVerifiedSuperAdmin(req, res);
    if (!admin) return;
    const gameId = String(req.params.gameId || '').trim();
    if (!isValidConnectorId(gameId)) {
      res.status(400).json({ error: 'Invalid game identifier.' });
      return;
    }

    const [existingGameRes, existingConfigRes] = await Promise.all([
      readFirestoreDocAsCaller(`connectedGames/${gameId}`, admin.idToken),
      readFirestoreDocAsCaller(`gameConfigurations/${gameId}`, admin.idToken),
    ]);
    if (!existingGameRes.ok || !existingGameRes.exists || !existingGameRes.data) {
      res.status(404).json({ error: 'Connected game not found.' });
      return;
    }
    const existingGame = existingGameRes.data;
    const existingConfig = (existingConfigRes.ok && existingConfigRes.data) || {};

    const validated = validateGameFormInput((req.body || {}) as Record<string, unknown>);
    if (!validated.ok) {
      res.status(400).json({ error: validated.error });
      return;
    }

    const existingApi = (existingConfig.apiConfig && typeof existingConfig.apiConfig === 'object' ? existingConfig.apiConfig : {}) as Record<string, unknown>;
    const updatedApiConfig = {
      ...validated.config.apiConfig,
      apiKeyPrefix: typeof existingApi.apiKeyPrefix === 'string' ? existingApi.apiKeyPrefix : '',
      hasApiSecret: Boolean(existingConfig.apiSecretHash) || existingApi.hasApiSecret === true,
      secretRotatedAtMs: typeof existingApi.secretRotatedAtMs === 'number' ? existingApi.secretRotatedAtMs : 0,
    };

    const configPayload: Record<string, unknown> = {
      gameId,
      allowedOrigins: validated.config.allowedOrigins,
      sdkConfig: validated.config.sdkConfig,
      apiConfig: updatedApiConfig,
      deepLinkConfig: validated.config.deepLinkConfig,
      ...(typeof existingConfig.apiSecretHash === 'string' ? { apiSecretHash: existingConfig.apiSecretHash } : {}),
      ...(typeof existingConfig.apiSecretSalt === 'string' ? { apiSecretSalt: existingConfig.apiSecretSalt } : {}),
      ...(typeof existingConfig.apiSecretEnvelope === 'string' ? { apiSecretEnvelope: existingConfig.apiSecretEnvelope } : {}),
      updatedByUid: admin.user.uid,
    };

    const existingMeta = getGamePublishMeta(existingGame as unknown as ConnectedGameRecord);
    const urlChanged = existingGame.gameUrl !== validated.game.gameUrl || existingGame.launchMode !== validated.game.launchMode;
    const nextStatus = urlChanged ? 'pending' : (String(existingGame.status || 'pending') as GameConnectionStatus);
    const nextPublishState = urlChanged ? 'unpublished' : existingMeta.publishState;
    const nextPublishedToHub = !urlChanged && nextPublishState === 'published' && existingMeta.enabled && nextStatus === 'connected';
    const updatedGame: Record<string, unknown> = {
      id: gameId,
      ...validated.game,
      status: GAME_CONNECTION_STATUSES.includes(nextStatus) ? nextStatus : 'pending',
      active: urlChanged ? false : existingGame.active === true,
      publishedToHub: nextPublishedToHub,
      publishState: nextPublishState,
      enabled: existingMeta.enabled,
      multiplayerSupported: existingMeta.multiplayerSupported,
      featured: existingMeta.featured,
      scheduledPublishAtMs: urlChanged ? 0 : existingMeta.scheduledPublishAtMs,
      publishedAtMs: existingMeta.publishedAtMs,
      maxPlayers: existingMeta.maxPlayers,
      lastDiagnosticMessage: urlChanged
        ? 'Configuration URL or launch mode changed — unpublished safely; re-run Test Connection before re-publishing.'
        : String(existingGame.lastDiagnosticMessage || ''),
      lastTestedAtMs: typeof existingGame.lastTestedAtMs === 'number' ? existingGame.lastTestedAtMs : 0,
      createdByUid: typeof existingGame.createdByUid === 'string' ? existingGame.createdByUid : admin.user.uid,
      updatedByUid: admin.user.uid,
    };

    const logEntry = buildConnectionLogWrite({
      gameId,
      gameName: validated.game.name,
      actorUid: admin.user.uid,
      eventType: 'CONFIGURATION_SAVED',
      level: urlChanged ? 'warn' : 'info',
      status: updatedGame.status as GameConnectionStatus,
      diagnosticMessage: urlChanged ? 'Config updated; unpublished & reset to pending for re-test.' : 'Game configuration saved.',
      details: `origins=${validated.config.allowedOrigins.join(',')}`,
    });

    const mirrorDoc = toPublishedGameRecord(
      updatedGame as unknown as ConnectedGameRecord,
      stripConfigSecrets(configPayload, gameId),
      Date.now(),
    );
    const mirrorWrite: Record<string, unknown> = mirrorDoc
      ? {
          update: {
            name: firestoreDocName(`publishedGames/${gameId}`),
            fields: buildFieldsMap(mirrorDoc as unknown as Record<string, unknown>),
          },
          updateTransforms: [{ fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }],
        }
      : { delete: firestoreDocName(`publishedGames/${gameId}`) };

    const commit = await commitFirestoreWritesAsCaller([
      {
        update: {
          name: firestoreDocName(`connectedGames/${gameId}`),
          fields: buildFieldsMap(updatedGame),
        },
        updateTransforms: [{ fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }],
        updateMask: { fieldPaths: Object.keys(updatedGame) },
      },
      {
        update: {
          name: firestoreDocName(`gameConfigurations/${gameId}`),
          fields: buildFieldsMap(configPayload),
        },
        updateTransforms: [{ fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }],
      },
      mirrorWrite,
      logEntry.write,
      buildConnectorAuditWrite(admin.user, 'update_external_game_config', gameId, `Updated config for ${validated.game.name}`),
    ], admin.idToken);

    if (!commit.ok) {
      res.status(commit.status).json({ error: commit.message });
      return;
    }

    if (typeof configPayload.apiSecretEnvelope === 'string') {
      activeApiSecretEnvelopes.set(gameId, {
        envelope: configPayload.apiSecretEnvelope,
        maxScorePerEvent: validated.config.apiConfig.maxScorePerEvent,
      });
    }

    res.json({
      ok: true,
      game: updatedGame,
      configuration: stripConfigSecrets(configPayload, gameId),
    });
  }));

  app.post('/api/admin/game-connector/games/:gameId/rotate-secret', requireFirebaseAuth, wrapAsync(async (req: AuthedRequest, res: Response) => {
    const admin = await requireVerifiedSuperAdmin(req, res);
    if (!admin) return;
    const gameId = String(req.params.gameId || '').trim();
    if (!isValidConnectorId(gameId)) {
      res.status(400).json({ error: 'Invalid game identifier.' });
      return;
    }
    const [gameRes, configRes] = await Promise.all([
      readFirestoreDocAsCaller(`connectedGames/${gameId}`, admin.idToken),
      readFirestoreDocAsCaller(`gameConfigurations/${gameId}`, admin.idToken),
    ]);
    if (!gameRes.ok || !gameRes.exists || !gameRes.data || !configRes.ok || !configRes.exists || !configRes.data) {
      res.status(404).json({ error: 'Connected game configuration not found.' });
      return;
    }
    const nowMs = Date.now();
    const secretData = generateConnectorApiSecret();
    const envelope = encryptSecretEnvelope(secretData.plaintextSecret);
    const existingApi = (configRes.data.apiConfig && typeof configRes.data.apiConfig === 'object' ? configRes.data.apiConfig : {}) as Record<string, unknown>;
    const updatedConfig: Record<string, unknown> = {
      ...configRes.data,
      gameId,
      apiConfig: {
        ...DEFAULT_API_CONFIG,
        ...existingApi,
        apiKeyPrefix: secretData.keyPrefix,
        hasApiSecret: true,
        secretRotatedAtMs: nowMs,
      },
      apiSecretHash: secretData.secretHash,
      apiSecretSalt: secretData.secretSalt,
      apiSecretEnvelope: envelope,
      updatedByUid: admin.user.uid,
    };
    delete updatedConfig.updatedAt;

    const logEntry = buildConnectionLogWrite({
      gameId,
      gameName: String(gameRes.data.name || gameId),
      actorUid: admin.user.uid,
      eventType: 'API_SECRET_ROTATED',
      level: 'info',
      status: (String(gameRes.data.status || 'pending') as GameConnectionStatus),
      diagnosticMessage: `Rotated API HMAC secret (prefix ${secretData.keyPrefix}…).`,
    });

    const commit = await commitFirestoreWritesAsCaller([
      {
        update: { name: firestoreDocName(`gameConfigurations/${gameId}`), fields: buildFieldsMap(updatedConfig) },
        updateTransforms: [{ fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }],
      },
      logEntry.write,
      buildConnectorAuditWrite(admin.user, 'rotate_game_api_secret', gameId, `Rotated API HMAC secret for ${String(gameRes.data.name || gameId)}`),
    ], admin.idToken);

    if (!commit.ok) {
      res.status(commit.status).json({ error: commit.message });
      return;
    }
    activeApiSecretEnvelopes.set(gameId, {
      envelope,
      maxScorePerEvent: typeof existingApi.maxScorePerEvent === 'number' ? existingApi.maxScorePerEvent : DEFAULT_API_CONFIG.maxScorePerEvent,
    });

    res.json({
      ok: true,
      oneTimeApiSecret: secretData.plaintextSecret,
      configuration: stripConfigSecrets(updatedConfig, gameId),
    });
  }));

  app.post('/api/admin/game-connector/games/:gameId/test', requireFirebaseAuth, wrapAsync(async (req: AuthedRequest, res: Response) => {
    const admin = await requireVerifiedSuperAdmin(req, res);
    if (!admin) return;
    const gameId = String(req.params.gameId || '').trim();
    if (!isValidConnectorId(gameId)) {
      res.status(400).json({ error: 'Invalid game identifier.' });
      return;
    }
    const [gameRes, configRes] = await Promise.all([
      readFirestoreDocAsCaller(`connectedGames/${gameId}`, admin.idToken),
      readFirestoreDocAsCaller(`gameConfigurations/${gameId}`, admin.idToken),
    ]);
    if (!gameRes.ok || !gameRes.exists || !gameRes.data) {
      res.status(404).json({ error: 'Connected game not found.' });
      return;
    }
    const game = gameRes.data;
    const cfg = stripConfigSecrets(configRes.ok ? configRes.data : null, gameId);
    const hostOrigin = String(req.headers.origin || process.env.APP_URL || '').trim();

    const diagnostic = await runServerConnectionProbe({
      gameUrl: String(game.gameUrl || ''),
      integrationType: String(game.integrationType || 'web') as ConnectedGameRecord['integrationType'],
      launchMode: String(game.launchMode || 'iframe_sandbox') as ConnectedGameRecord['launchMode'],
      fallbackUrl: cfg.deepLinkConfig.fallbackUrl,
      hostOrigin,
    });

    const nowMs = Date.now();
    const gamePatch: Record<string, unknown> = {
      status: diagnostic.status,
      lastDiagnosticMessage: diagnostic.message.slice(0, 400),
      lastTestedAtMs: nowMs,
      updatedByUid: admin.user.uid,
    };

    const logEntry = buildConnectionLogWrite({
      gameId,
      gameName: String(game.name || gameId),
      actorUid: admin.user.uid,
      eventType: 'CONNECTION_TEST',
      level: diagnostic.status === 'connected' ? 'info' : 'error',
      status: diagnostic.status,
      httpStatus: diagnostic.httpStatus,
      latencyMs: diagnostic.latencyMs,
      diagnosticMessage: diagnostic.message,
      details: `${diagnostic.framePolicyHeader}${diagnostic.warnings.length ? ` | ${diagnostic.warnings.join('; ')}` : ''}`,
    });

    await commitFirestoreWritesAsCaller([
      {
        update: { name: firestoreDocName(`connectedGames/${gameId}`), fields: buildFieldsMap(gamePatch) },
        updateMask: { fieldPaths: Object.keys(gamePatch) },
        updateTransforms: [{ fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }],
      },
      logEntry.write,
    ], admin.idToken);

    res.json({ ok: true, diagnostic, lastTestedAtMs: nowMs });
  }));

  app.post('/api/admin/game-connector/games/:gameId/status', requireFirebaseAuth, wrapAsync(async (req: AuthedRequest, res: Response) => {
    const admin = await requireVerifiedSuperAdmin(req, res);
    if (!admin) return;
    const gameId = String(req.params.gameId || '').trim();
    if (!isValidConnectorId(gameId)) {
      res.status(400).json({ error: 'Invalid game identifier.' });
      return;
    }
    const action = String((req.body as Record<string, unknown>)?.action || '').trim();
    if (!['activate', 'deactivate', 'disconnect'].includes(action)) {
      res.status(400).json({ error: 'Action must be activate, deactivate, or disconnect.' });
      return;
    }

    const gameRes = await readFirestoreDocAsCaller(`connectedGames/${gameId}`, admin.idToken);
    if (!gameRes.ok || !gameRes.exists || !gameRes.data) {
      res.status(404).json({ error: 'Connected game not found.' });
      return;
    }
    const game = gameRes.data;
    if (action === 'activate' && game.status !== 'connected') {
      res.status(400).json({
        error: 'Game cannot be activated until Test Connection succeeds with status CONNECTED.',
      });
      return;
    }

    const nextActive = action === 'activate';
    const nextStatus: GameConnectionStatus =
      action === 'disconnect' ? 'disconnected' : (String(game.status || 'pending') as GameConnectionStatus);
    const message =
      action === 'activate'
        ? 'Game activated by Super Admin (remains hidden from public Games Hub until explicitly published).'
        : action === 'deactivate'
          ? 'Game deactivated by Super Admin.'
          : 'Game disconnected by Super Admin.';

    const patch: Record<string, unknown> = {
      active: nextActive,
      status: nextStatus,
      ...(action !== 'activate' ? { publishedToHub: false, publishState: 'unpublished' } : {}),
      lastDiagnosticMessage: message,
      updatedByUid: admin.user.uid,
    };

    const logEntry = buildConnectionLogWrite({
      gameId,
      gameName: String(game.name || gameId),
      actorUid: admin.user.uid,
      eventType: action === 'activate' ? 'GAME_ACTIVATED' : action === 'deactivate' ? 'GAME_DEACTIVATED' : 'GAME_DISCONNECTED',
      level: action === 'disconnect' ? 'warn' : 'info',
      status: nextStatus,
      diagnosticMessage: message,
    });

    const statusWrites: Array<Record<string, unknown>> = [
      {
        update: { name: firestoreDocName(`connectedGames/${gameId}`), fields: buildFieldsMap(patch) },
        updateMask: { fieldPaths: Object.keys(patch) },
        updateTransforms: [{ fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }],
      },
      logEntry.write,
      buildConnectorAuditWrite(admin.user, `game_${action}`, gameId, `${action} game ${String(game.name || gameId)}`),
    ];
    if (action !== 'activate') {
      statusWrites.push({ delete: firestoreDocName(`publishedGames/${gameId}`) });
    }

    const commit = await commitFirestoreWritesAsCaller(statusWrites, admin.idToken);

    if (!commit.ok) {
      res.status(commit.status).json({ error: commit.message });
      return;
    }
    res.json({ ok: true, active: nextActive, status: nextStatus, message });
  }));

  // Admin Publishing & Availability Controls (strictly server-verified Super Admin)
  app.post('/api/admin/game-connector/games/:gameId/publish', requireFirebaseAuth, wrapAsync(async (req: AuthedRequest, res: Response) => {
    const admin = await requireVerifiedSuperAdmin(req, res);
    if (!admin) return;
    const gameId = String(req.params.gameId || '').trim();
    if (!isValidConnectorId(gameId)) {
      res.status(400).json({ error: 'Invalid game identifier.' });
      return;
    }
    const [gameRes, configRes] = await Promise.all([
      readFirestoreDocAsCaller(`connectedGames/${gameId}`, admin.idToken),
      readFirestoreDocAsCaller(`gameConfigurations/${gameId}`, admin.idToken),
    ]);
    if (!gameRes.ok || !gameRes.exists || !gameRes.data) {
      res.status(404).json({ error: 'Connected game not found.' });
      return;
    }

    const existingGame = { ...(gameRes.data as unknown as ConnectedGameRecord), id: gameId };
    const validated = validatePublishPatch((req.body || {}) as Record<string, unknown>, existingGame, Date.now());
    if (!validated.ok) {
      res.status(400).json({ error: validated.error });
      return;
    }

    const patch = validated.patch;
    const nowMs = Date.now();
    const mergedGame: ConnectedGameRecord = {
      ...existingGame,
      ...patch,
      active: patch.publishState === 'published' && patch.enabled ? true : existingGame.active,
      updatedByUid: admin.user.uid,
    };

    const cfg = stripConfigSecrets(configRes.ok ? configRes.data : null, gameId);
    const publishedDoc = toPublishedGameRecord(mergedGame, cfg, nowMs);

    const gameUpdateFields: Record<string, unknown> = {
      ...patch,
      active: mergedGame.active,
      updatedByUid: admin.user.uid,
    };

    const eventLabel =
      publishedDoc
        ? 'GAME_PUBLISHED'
        : patch.publishState === 'scheduled'
          ? 'GAME_PUBLISH_SCHEDULED'
          : patch.publishState === 'draft'
            ? 'GAME_SET_DRAFT'
            : 'GAME_UNPUBLISHED';

    const msg =
      publishedDoc
        ? `Published to Connected Games in Zapp Rooms (multiplayer=${patch.multiplayerSupported}, featured=${patch.featured}).`
        : patch.publishState === 'scheduled'
          ? `Scheduled to publish at ${new Date(patch.scheduledPublishAtMs).toISOString()}.`
          : !patch.enabled
            ? 'Game disabled and removed from public Connected Games listing.'
            : patch.publishState === 'draft'
              ? 'Moved back to DRAFT (hidden from users).'
              : 'Unpublished and removed from public Connected Games listing.';

    const logEntry = buildConnectionLogWrite({
      gameId,
      gameName: existingGame.name,
      actorUid: admin.user.uid,
      eventType: eventLabel,
      level: publishedDoc ? 'info' : 'warn',
      status: existingGame.status,
      diagnosticMessage: msg,
    });

    const writes: Array<Record<string, unknown>> = [
      {
        update: {
          name: firestoreDocName(`connectedGames/${gameId}`),
          fields: buildFieldsMap(gameUpdateFields),
        },
        updateMask: { fieldPaths: Object.keys(gameUpdateFields) },
        updateTransforms: [{ fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }],
      },
      publishedDoc
        ? {
            update: {
              name: firestoreDocName(`publishedGames/${gameId}`),
              fields: buildFieldsMap(publishedDoc as unknown as Record<string, unknown>),
            },
            updateTransforms: [{ fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }],
          }
        : { delete: firestoreDocName(`publishedGames/${gameId}`) },
      logEntry.write,
      buildConnectorAuditWrite(admin.user, eventLabel.toLowerCase(), gameId, msg),
    ];

    const commit = await commitFirestoreWritesAsCaller(writes, admin.idToken);
    if (!commit.ok) {
      res.status(commit.status).json({ error: commit.message });
      return;
    }

    res.json({
      ok: true,
      game: mergedGame,
      published: Boolean(publishedDoc),
      publishedGame: publishedDoc,
      message: msg,
    });
  }));

  app.get('/api/admin/game-connector/games/:gameId/logs', requireFirebaseAuth, wrapAsync(async (req: AuthedRequest, res: Response) => {
    const admin = await requireVerifiedSuperAdmin(req, res);
    if (!admin) return;
    const gameId = String(req.params.gameId || '').trim();
    if (!isValidConnectorId(gameId)) {
      res.status(400).json({ error: 'Invalid game identifier.' });
      return;
    }
    const logsRes = await listFirestoreCollectionAsCaller('gameConnectionLogs', admin.idToken, 150);
    if (!logsRes.ok) {
      res.status(503).json({ error: 'Could not read connection logs.' });
      return;
    }
    const logs = logsRes.docs
      .map((d) => ({ ...(d.data as unknown as GameConnectionLogRecord), id: d.id }))
      .filter((l) => l.gameId === gameId)
      .sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0))
      .slice(0, 60);
    res.json({ ok: true, logs });
  }));

  app.post('/api/admin/game-connector/games/:gameId/test-session', requireFirebaseAuth, wrapAsync(async (req: AuthedRequest, res: Response) => {
    const admin = await requireVerifiedSuperAdmin(req, res);
    if (!admin) return;
    const gameId = String(req.params.gameId || '').trim();
    if (!isValidConnectorId(gameId)) {
      res.status(400).json({ error: 'Invalid game identifier.' });
      return;
    }
    const [gameRes, configRes] = await Promise.all([
      readFirestoreDocAsCaller(`connectedGames/${gameId}`, admin.idToken),
      readFirestoreDocAsCaller(`gameConfigurations/${gameId}`, admin.idToken),
    ]);
    if (!gameRes.ok || !gameRes.exists || !gameRes.data) {
      res.status(404).json({ error: 'Connected game not found.' });
      return;
    }
    const cfg = stripConfigSecrets(configRes.ok ? configRes.data : null, gameId);
    const origin = cfg.allowedOrigins[0] || String(req.headers.origin || '').trim() || 'https://sandbox.zapp.invalid';
    const sessionId = makeConnectorId('sess');
    const nowMs = Date.now();
    const { token, claims } = issueGameSessionToken({
      gameId,
      sessionId,
      uid: admin.user.uid,
      origin,
      isAdminTest: true,
      ttlMinutes: cfg.sdkConfig.sessionTtlMinutes,
    });

    const sessionRecord: GameSessionRecord = {
      id: sessionId,
      gameId,
      gameName: String(gameRes.data.name || gameId),
      uid: admin.user.uid,
      origin,
      status: 'active',
      isAdminTest: true,
      tokenJti: claims.jti,
      expiresAtMs: claims.exp,
      lastEventType: 'GAME_LAUNCHED',
      lastScore: 0,
      lastLevel: 1,
      eventCount: 0,
      createdAtMs: nowMs,
    };

    const logEntry = buildConnectionLogWrite({
      gameId,
      gameName: sessionRecord.gameName,
      actorUid: admin.user.uid,
      eventType: 'TEST_SESSION_ISSUED',
      level: 'info',
      status: (String(gameRes.data.status || 'pending') as GameConnectionStatus),
      diagnosticMessage: `Issued short-lived Admin test session (${sessionId}), expires in ${cfg.sdkConfig.sessionTtlMinutes}m.`,
    });

    const commit = await commitFirestoreWritesAsCaller([
      {
        update: { name: firestoreDocName(`gameSessions/${sessionId}`), fields: buildFieldsMap(sessionRecord as unknown as Record<string, unknown>) },
        currentDocument: { exists: false },
        updateTransforms: [{ fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }],
      },
      logEntry.write,
    ], admin.idToken);

    if (!commit.ok) {
      res.status(commit.status).json({ error: commit.message });
      return;
    }

    res.status(201).json({
      ok: true,
      sessionToken: token,
      session: sessionRecord,
      allowedOrigins: cfg.allowedOrigins,
    });
  }));

  app.post('/api/admin/game-connector/sessions/:sessionId/revoke', requireFirebaseAuth, wrapAsync(async (req: AuthedRequest, res: Response) => {
    const admin = await requireVerifiedSuperAdmin(req, res);
    if (!admin) return;
    const sessionId = String(req.params.sessionId || '').trim();
    if (!isValidConnectorId(sessionId)) {
      res.status(400).json({ error: 'Invalid session identifier.' });
      return;
    }
    revokedGameSessionIds.add(sessionId);

    const sessRes = await readFirestoreDocAsCaller(`gameSessions/${sessionId}`, admin.idToken);
    if (sessRes.ok && sessRes.exists && sessRes.data) {
      const logEntry = buildConnectionLogWrite({
        gameId: String(sessRes.data.gameId || 'unknown'),
        gameName: String(sessRes.data.gameName || 'External Game'),
        actorUid: admin.user.uid,
        eventType: 'SESSION_REVOKED',
        level: 'warn',
        status: 'connected',
        diagnosticMessage: `Session ${sessionId} revoked immediately by Super Admin.`,
      });
      await commitFirestoreWritesAsCaller([
        {
          update: {
            name: firestoreDocName(`gameSessions/${sessionId}`),
            fields: buildFieldsMap({ status: 'revoked', lastEventType: 'SESSION_EXPIRED' }),
          },
          updateMask: { fieldPaths: ['status', 'lastEventType'] },
          updateTransforms: [{ fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }],
        },
        logEntry.write,
      ], admin.idToken);
    }

    res.json({ ok: true, sessionId, status: 'revoked' });
  }));

  // Validated Universal Game Bridge Event Endpoint
  app.post('/api/game-bridge/events', requireFirebaseAuth, wrapAsync(async (req: AuthedRequest, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const authHeader = String(req.headers.authorization || '');
    const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const user = req.authUser!;
    const body = (req.body || {}) as Record<string, unknown>;
    const sessionToken = typeof body.sessionToken === 'string' ? body.sessionToken : '';
    const reportedOrigin = typeof body.origin === 'string' ? body.origin.trim() : '';

    const tokenCheck = verifyGameSessionToken(sessionToken);
    if (!tokenCheck.ok) {
      res.status(401).json({ error: tokenCheck.error });
      return;
    }
    const claims = tokenCheck.claims;
    if (claims.uid !== user.uid) {
      res.status(403).json({ error: 'Session token does not belong to the authenticated account.' });
      return;
    }
    if (revokedGameSessionIds.has(claims.sessionId)) {
      res.status(403).json({ error: 'This game session has been revoked.' });
      return;
    }

    const envCheck = validateBridgeEnvelope(body.envelope);
    if (!envCheck.ok) {
      res.status(400).json({ error: envCheck.error });
      return;
    }
    const env = envCheck.envelope;
    if (env.gameId !== claims.gameId || env.sessionId !== claims.sessionId) {
      res.status(403).json({ error: 'Bridge event does not match the signed game session.' });
      return;
    }
    if (gameBridgeReplayGuard.hasOrRecord(`${claims.sessionId}:${env.eventId}`)) {
      res.status(409).json({ error: 'Duplicate bridge event rejected.' });
      return;
    }

    // Strict origin verification (test sandbox sessions must still match declared session origin).
    const isAdminTestLoopback = claims.isAdminTest && reportedOrigin === claims.origin;
    if (!isAdminTestLoopback && reportedOrigin && claims.origin && !isOriginAllowed(reportedOrigin, [claims.origin])) {
      res.status(403).json({ error: 'Event origin is not authorized for this game session.' });
      return;
    }

    const isAdmin = await verifyIsSuperAdmin(user, idToken);
    let persisted = false;
    if (isAdmin) {
      const sessRes = await readFirestoreDocAsCaller(`gameSessions/${claims.sessionId}`, idToken);
      if (!sessRes.ok || !sessRes.exists || !sessRes.data) {
        res.status(404).json({ error: 'Game session record not found.' });
        return;
      }
      if (sessRes.data.status === 'revoked') {
        revokedGameSessionIds.add(claims.sessionId);
        res.status(403).json({ error: 'This game session has been revoked.' });
        return;
      }

      const prevCount = typeof sessRes.data.eventCount === 'number' ? sessRes.data.eventCount : 0;
      const prevScore = typeof sessRes.data.lastScore === 'number' ? sessRes.data.lastScore : 0;
      const prevLevel = typeof sessRes.data.lastLevel === 'number' ? sessRes.data.lastLevel : 1;
      const nextScore = typeof env.payload.score === 'number' ? Math.max(prevScore, env.payload.score) : prevScore;
      const nextLevel = typeof env.payload.level === 'number'
        ? Math.max(prevLevel, env.payload.level)
        : typeof env.payload.currentLevel === 'number'
          ? Math.max(prevLevel, env.payload.currentLevel)
          : prevLevel;
      const nextStatus =
        env.type === 'GAME_CLOSED' ? 'closed' : env.type === 'SESSION_EXPIRED' ? 'expired' : 'active';

      const writes: Array<Record<string, unknown>> = [
        {
          update: {
            name: firestoreDocName(`gameSessions/${claims.sessionId}`),
            fields: buildFieldsMap({
              status: nextStatus,
              lastEventType: env.type,
              lastScore: nextScore,
              lastLevel: nextLevel,
              eventCount: prevCount + 1,
            }),
          },
          updateMask: { fieldPaths: ['status', 'lastEventType', 'lastScore', 'lastLevel', 'eventCount'] },
          updateTransforms: [{ fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }],
        },
      ];

      if (['SCORE_UPDATED', 'LEVEL_COMPLETED', 'GAME_PROGRESS_UPDATED'].includes(env.type)) {
        const progressId = `${claims.gameId}_${user.uid}`;
        const progressDoc: GameProgressRecord = {
          id: progressId,
          gameId: claims.gameId,
          uid: user.uid,
          highestScore: nextScore,
          currentLevel: nextLevel,
          levelsCompleted: env.type === 'LEVEL_COMPLETED' ? nextLevel : Math.max(0, nextLevel - 1),
          progressPercent: typeof env.payload.progressPercent === 'number' ? env.payload.progressPercent : 0,
          totalSessions: 1,
          lastVerifiedSource: claims.isAdminTest ? 'admin_test' : 'bridge_verified',
        };
        writes.push({
          update: {
            name: firestoreDocName(`gameProgress/${progressId}`),
            fields: buildFieldsMap(progressDoc as unknown as Record<string, unknown>),
          },
          updateTransforms: [{ fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }],
        });
      }

      if (env.type === 'ACHIEVEMENT_UNLOCKED' && typeof env.payload.achievementCode === 'string') {
        const achId = `${claims.gameId}_${user.uid}_${env.payload.achievementCode}`.slice(0, 180);
        const achDoc: GameAchievementRecord = {
          id: achId,
          gameId: claims.gameId,
          uid: user.uid,
          achievementCode: env.payload.achievementCode,
          title: String(env.payload.title || env.payload.achievementCode),
          verifiedSource: claims.isAdminTest ? 'admin_test' : 'bridge_verified',
          unlockedAtMs: Date.now(),
        };
        writes.push({
          update: {
            name: firestoreDocName(`gameAchievements/${achId}`),
            fields: buildFieldsMap(achDoc as unknown as Record<string, unknown>),
          },
          updateTransforms: [{ fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }],
        });
      }

      writes.push(
        buildConnectionLogWrite({
          gameId: claims.gameId,
          gameName: String(sessRes.data.gameName || claims.gameId),
          actorUid: user.uid,
          eventType: `BRIDGE_${env.type}`,
          level: 'info',
          status: 'connected',
          diagnosticMessage: `Verified ${env.type} event (${claims.isAdminTest ? 'Admin test harness' : 'Bridge'}).`,
          details: JSON.stringify(env.payload).slice(0, 260),
        }).write,
      );

      const commit = await commitFirestoreWritesAsCaller(writes, idToken);
      persisted = commit.ok;
    }

    res.json({
      ok: true,
      acceptedEvent: env.type,
      eventId: env.eventId,
      persisted,
      rewardsGranted: false, // Zapp wallet points are never granted from untrusted client bridge events.
    });
  }));

  // Backend-to-Backend API Connector HMAC Sync Endpoint
  app.post('/api/game-connector/api-sync', wrapAsync(async (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const gameId = String(req.headers['x-zapp-game-id'] || '').trim();
    const timestamp = String(req.headers['x-zapp-timestamp'] || '').trim();
    const nonce = String(req.headers['x-zapp-nonce'] || '').trim();
    const signature = String(req.headers['x-zapp-signature'] || '').trim();
    if (!isValidConnectorId(gameId) || !timestamp || !nonce || !signature) {
      res.status(401).json({ error: 'Missing required API Connector authentication headers.' });
      return;
    }
    if (gameApiReplayGuard.hasOrRecord(`${gameId}:${nonce}`)) {
      res.status(409).json({ error: 'Replayed API sync nonce rejected.' });
      return;
    }
    const cached = activeApiSecretEnvelopes.get(gameId);
    const plaintextSecret = cached ? decryptSecretEnvelope(cached.envelope) : null;
    if (!plaintextSecret) {
      res.status(401).json({ error: 'Game API secret is not active on this server instance. Reload connector overview as Super Admin or rotate the secret.' });
      return;
    }
    const rawBody = JSON.stringify(req.body || {});
    const valid = verifyConnectorApiSignature({
      timestamp,
      nonce,
      rawBody,
      providedSignature: signature,
      apiSecretPlaintext: plaintextSecret,
    });
    if (!valid) {
      res.status(401).json({ error: 'Invalid HMAC-SHA256 API signature or stale timestamp.' });
      return;
    }
    res.json({
      ok: true,
      verified: true,
      gameId,
      note: 'HMAC signature verified. Persistent settlement requires server IAM credentials when deployed beyond Starter Tier.',
    });
  }));

  // =========================================================================
  // Connected Games Player Ecosystem — Shared Sessions & Multiplayer Invites
  // All endpoints require Firebase Auth, verify live publishedGames state,
  // and bind HMAC-SHA256 tokens to the exact shared sessionId.
  // =========================================================================

  app.post('/api/connected-games/sessions', requireFirebaseAuth, wrapAsync(async (req: AuthedRequest, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const authHeader = String(req.headers.authorization || '');
    const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const user = req.authUser!;
    const body = (req.body || {}) as Record<string, unknown>;
    const gameId = String(body.gameId || '').trim();
    const requestMultiplayer = body.multiplayer === true;
    const hostName = String(body.hostName || user.email?.split('@')[0] || 'Player').slice(0, 60);

    if (!isValidConnectorId(gameId)) {
      res.status(400).json({ error: 'Invalid game identifier.' });
      return;
    }

    const pubRes = await readFirestoreDocAsCaller(`publishedGames/${gameId}`, idToken);
    if (!pubRes.ok || !pubRes.exists || !pubRes.data) {
      res.status(403).json({ error: 'This game is not currently published.', code: 'GAME_UNPUBLISHED' });
      return;
    }
    const pubGame = { ...(pubRes.data as unknown as PublishedGameRecord), id: gameId };
    if (!isPublishedGamePlayable(pubGame)) {
      res.status(403).json({ error: 'This game is currently disabled or unpublished.', code: 'GAME_UNPUBLISHED' });
      return;
    }
    if (requestMultiplayer && !pubGame.multiplayerSupported) {
      res.status(400).json({ error: 'This game does not support multiplayer sessions.' });
      return;
    }

    const sessionId = makeConnectorId('cgs');
    const nowMs = Date.now();
    const ttlMinutes = Math.max(10, Math.min(180, pubGame.sessionTtlMinutes || 45));
    const expiresAtMs = nowMs + ttlMinutes * 60 * 1000;
    const origin = pubGame.externalOrigin || pubGame.allowedOrigins?.[0] || '';
    const isMultiplayer = requestMultiplayer && pubGame.multiplayerSupported;

    const sessionRecord: ConnectedGameSessionRecord = {
      id: sessionId,
      sessionId,
      gameId,
      gameName: pubGame.name,
      gameLogoUrl: pubGame.logoUrl || '',
      hostUid: user.uid,
      hostName,
      invitedUids: [],
      participantUids: [user.uid],
      status: isMultiplayer ? 'waiting' : 'active',
      multiplayer: isMultiplayer,
      origin,
      maxPlayers: Math.max(2, Math.min(16, pubGame.maxPlayers || 4)),
      createdAtMs: nowMs,
      expiresAtMs,
      updatedAtMs: nowMs,
    };

    const commit = await commitFirestoreWritesAsCaller([
      {
        update: {
          name: firestoreDocName(`connectedGameSessions/${sessionId}`),
          fields: buildFieldsMap(sessionRecord as unknown as Record<string, unknown>),
        },
        currentDocument: { exists: false },
      },
    ], idToken);
    if (!commit.ok) {
      res.status(commit.status).json({ error: commit.message });
      return;
    }

    const { token } = issueGameSessionToken({
      gameId,
      sessionId,
      uid: user.uid,
      origin,
      isAdminTest: false,
      ttlMinutes,
      role: 'host',
      multiplayer: isMultiplayer,
    });
    const launchUrl = buildSharedLaunchUrl(pubGame.gameUrl, {
      sessionId,
      gameId,
      role: 'host',
      multiplayer: isMultiplayer,
      launchMode: pubGame.launchMode,
    });

    res.status(201).json({
      ok: true,
      session: sessionRecord,
      sessionToken: token,
      launchUrl,
      role: 'host' as const,
      allowedOrigins: pubGame.allowedOrigins || (origin ? [origin] : []),
    });
  }));

  app.post('/api/connected-games/sessions/:sessionId/invite', requireFirebaseAuth, wrapAsync(async (req: AuthedRequest, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const authHeader = String(req.headers.authorization || '');
    const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const user = req.authUser!;
    const sessionId = String(req.params.sessionId || '').trim();
    const body = (req.body || {}) as Record<string, unknown>;
    const rawToUids = Array.isArray(body.toUids) ? body.toUids : [];
    const fromName = String(body.fromName || user.email?.split('@')[0] || 'Friend').slice(0, 60);
    const friendNames = (body.friendNames && typeof body.friendNames === 'object' ? body.friendNames : {}) as Record<string, unknown>;

    if (!isValidConnectorId(sessionId)) {
      res.status(400).json({ error: 'Invalid session identifier.' });
      return;
    }

    const sessRes = await readFirestoreDocAsCaller(`connectedGameSessions/${sessionId}`, idToken);
    if (!sessRes.ok || !sessRes.exists || !sessRes.data) {
      res.status(404).json({ error: 'Game session not found.' });
      return;
    }
    const session = { ...(sessRes.data as unknown as ConnectedGameSessionRecord), id: sessionId };
    const nowMs = Date.now();
    if (session.expiresAtMs <= nowMs) {
      res.status(410).json({ error: 'This game session has expired.', code: 'SESSION_EXPIRED' });
      return;
    }
    if (['closed', 'expired', 'game_unpublished'].includes(session.status)) {
      res.status(410).json({ error: 'This game session is no longer active.' });
      return;
    }
    if (session.hostUid !== user.uid && !session.participantUids.includes(user.uid)) {
      res.status(403).json({ error: 'Only session participants can invite friends.' });
      return;
    }

    const pubRes = await readFirestoreDocAsCaller(`publishedGames/${session.gameId}`, idToken);
    if (!pubRes.ok || !pubRes.exists || !pubRes.data) {
      res.status(403).json({ error: 'This game has been unpublished.', code: 'GAME_UNPUBLISHED' });
      return;
    }
    const pubGame = { ...(pubRes.data as unknown as PublishedGameRecord), id: session.gameId };
    if (!isPublishedGamePlayable(pubGame) || !pubGame.multiplayerSupported) {
      res.status(403).json({ error: 'Multiplayer invitations are unavailable for this game.' });
      return;
    }

    const existingInvited = new Set(Array.isArray(session.invitedUids) ? session.invitedUids : []);
    const existingParticipants = new Set(Array.isArray(session.participantUids) ? session.participantUids : []);
    const targets = [...new Set(
      rawToUids
        .filter((uid): uid is string => typeof uid === 'string' && isValidConnectorId(uid))
        .filter((uid) => uid !== user.uid && !existingParticipants.has(uid)),
    )].slice(0, 10);

    if (targets.length === 0) {
      res.status(400).json({ error: 'Select at least one friend who is not already in this session.' });
      return;
    }

    const inviteExpiresAtMs = Math.min(session.expiresAtMs, nowMs + 15 * 60 * 1000);
    const createdInvites: ConnectedGameInviteRecord[] = [];
    const writes: Array<Record<string, unknown>> = [];

    for (const toUid of targets) {
      existingInvited.add(toUid);
      const inviteId = makeConnectorId('cgi');
      const inv: ConnectedGameInviteRecord = {
        id: inviteId,
        sessionId,
        gameId: session.gameId,
        gameName: session.gameName,
        gameLogoUrl: session.gameLogoUrl || '',
        fromUid: user.uid,
        fromName,
        toUid,
        toName: String(friendNames[toUid] || 'Friend').slice(0, 60),
        status: 'pending',
        createdAtMs: nowMs,
        expiresAtMs: inviteExpiresAtMs,
        updatedAtMs: nowMs,
      };
      createdInvites.push(inv);
      writes.push({
        update: {
          name: firestoreDocName(`connectedGameInvites/${inviteId}`),
          fields: buildFieldsMap(inv as unknown as Record<string, unknown>),
        },
        currentDocument: { exists: false },
      });
    }

    const nextInvitedUids = [...existingInvited].slice(0, 32);
    writes.push({
      update: {
        name: firestoreDocName(`connectedGameSessions/${sessionId}`),
        fields: buildFieldsMap({
          invitedUids: nextInvitedUids,
          multiplayer: true,
          updatedAtMs: nowMs,
        }),
      },
      updateMask: { fieldPaths: ['invitedUids', 'multiplayer', 'updatedAtMs'] },
    });

    const commit = await commitFirestoreWritesAsCaller(writes, idToken);
    if (!commit.ok) {
      res.status(commit.status).json({ error: commit.message });
      return;
    }

    res.status(201).json({ ok: true, invites: createdInvites, invitedUids: nextInvitedUids });
  }));

  app.post('/api/connected-games/invites/:inviteId/respond', requireFirebaseAuth, wrapAsync(async (req: AuthedRequest, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const authHeader = String(req.headers.authorization || '');
    const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const user = req.authUser!;
    const inviteId = String(req.params.inviteId || '').trim();
    const action = String((req.body as Record<string, unknown>)?.action || '').trim();

    if (!isValidConnectorId(inviteId) || !['accept', 'decline'].includes(action)) {
      res.status(400).json({ error: 'Invalid invite response request.' });
      return;
    }

    const invRes = await readFirestoreDocAsCaller(`connectedGameInvites/${inviteId}`, idToken);
    if (!invRes.ok || !invRes.exists || !invRes.data) {
      res.status(404).json({ error: 'Invitation not found.' });
      return;
    }
    const invite = { ...(invRes.data as unknown as ConnectedGameInviteRecord), id: inviteId };
    if (invite.toUid !== user.uid) {
      res.status(403).json({ error: 'You cannot respond to another user’s invitation.' });
      return;
    }

    const nowMs = Date.now();
    if (action === 'decline') {
      const commit = await commitFirestoreWritesAsCaller([
        {
          update: {
            name: firestoreDocName(`connectedGameInvites/${inviteId}`),
            fields: buildFieldsMap({ status: 'declined', updatedAtMs: nowMs }),
          },
          updateMask: { fieldPaths: ['status', 'updatedAtMs'] },
        },
      ], idToken);
      if (!commit.ok) {
        res.status(commit.status).json({ error: commit.message });
        return;
      }
      res.json({ ok: true, status: 'declined', sessionId: invite.sessionId, gameId: invite.gameId });
      return;
    }

    if (invite.expiresAtMs <= nowMs) {
      await commitFirestoreWritesAsCaller([
        {
          update: {
            name: firestoreDocName(`connectedGameInvites/${inviteId}`),
            fields: buildFieldsMap({ status: 'expired', updatedAtMs: nowMs }),
          },
          updateMask: { fieldPaths: ['status', 'updatedAtMs'] },
        },
      ], idToken);
      res.status(410).json({ error: 'This invitation has expired.', code: 'INVITE_EXPIRED' });
      return;
    }

    const [sessRes, pubRes] = await Promise.all([
      readFirestoreDocAsCaller(`connectedGameSessions/${invite.sessionId}`, idToken),
      readFirestoreDocAsCaller(`publishedGames/${invite.gameId}`, idToken),
    ]);
    if (!pubRes.ok || !pubRes.exists || !pubRes.data || !isPublishedGamePlayable(pubRes.data as unknown as PublishedGameRecord)) {
      res.status(403).json({ error: 'This game is no longer published.', code: 'GAME_UNPUBLISHED' });
      return;
    }
    if (!sessRes.ok || !sessRes.exists || !sessRes.data) {
      res.status(404).json({ error: 'The game session no longer exists.' });
      return;
    }
    const session = { ...(sessRes.data as unknown as ConnectedGameSessionRecord), id: invite.sessionId };
    if (session.expiresAtMs <= nowMs || ['closed', 'expired', 'game_unpublished'].includes(session.status)) {
      res.status(410).json({ error: 'This game session has already ended.' });
      return;
    }
    const participants = Array.isArray(session.participantUids) ? [...session.participantUids] : [];
    if (!participants.includes(user.uid)) {
      if (participants.length >= Math.max(2, session.maxPlayers || 4)) {
        res.status(409).json({ error: 'This game session is already full.' });
        return;
      }
      participants.push(user.uid);
    }

    const commit = await commitFirestoreWritesAsCaller([
      {
        update: {
          name: firestoreDocName(`connectedGameInvites/${inviteId}`),
          fields: buildFieldsMap({ status: 'accepted', updatedAtMs: nowMs }),
        },
        updateMask: { fieldPaths: ['status', 'updatedAtMs'] },
      },
      {
        update: {
          name: firestoreDocName(`connectedGameSessions/${invite.sessionId}`),
          fields: buildFieldsMap({
            participantUids: participants,
            status: 'active',
            updatedAtMs: nowMs,
          }),
        },
        updateMask: { fieldPaths: ['participantUids', 'status', 'updatedAtMs'] },
      },
    ], idToken);

    if (!commit.ok) {
      res.status(commit.status).json({ error: commit.message });
      return;
    }
    res.json({ ok: true, status: 'accepted', sessionId: invite.sessionId, gameId: invite.gameId });
  }));

  app.post('/api/connected-games/sessions/:sessionId/join', requireFirebaseAuth, wrapAsync(async (req: AuthedRequest, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const authHeader = String(req.headers.authorization || '');
    const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const user = req.authUser!;
    const sessionId = String(req.params.sessionId || '').trim();
    if (!isValidConnectorId(sessionId)) {
      res.status(400).json({ error: 'Invalid session identifier.' });
      return;
    }

    const sessRes = await readFirestoreDocAsCaller(`connectedGameSessions/${sessionId}`, idToken);
    if (!sessRes.ok || !sessRes.exists || !sessRes.data) {
      res.status(404).json({ error: 'Game session not found.' });
      return;
    }
    const session = { ...(sessRes.data as unknown as ConnectedGameSessionRecord), id: sessionId };
    const isAuthorized =
      session.hostUid === user.uid ||
      (Array.isArray(session.participantUids) && session.participantUids.includes(user.uid)) ||
      (Array.isArray(session.invitedUids) && session.invitedUids.includes(user.uid));
    if (!isAuthorized) {
      res.status(403).json({ error: 'You are not invited to this game session.' });
      return;
    }

    const nowMs = Date.now();
    if (session.expiresAtMs <= nowMs) {
      res.status(410).json({ error: 'This game session has expired.', code: 'SESSION_EXPIRED' });
      return;
    }
    if (session.status === 'closed' || session.status === 'game_unpublished') {
      res.status(410).json({ error: 'This game session has ended.', code: 'SESSION_CLOSED' });
      return;
    }

    const pubRes = await readFirestoreDocAsCaller(`publishedGames/${session.gameId}`, idToken);
    if (!pubRes.ok || !pubRes.exists || !pubRes.data || !isPublishedGamePlayable(pubRes.data as unknown as PublishedGameRecord)) {
      await commitFirestoreWritesAsCaller([
        {
          update: {
            name: firestoreDocName(`connectedGameSessions/${sessionId}`),
            fields: buildFieldsMap({ status: 'game_unpublished', updatedAtMs: nowMs }),
          },
          updateMask: { fieldPaths: ['status', 'updatedAtMs'] },
        },
      ], idToken);
      res.status(403).json({ error: 'Admin unpublished this game.', code: 'GAME_UNPUBLISHED' });
      return;
    }
    const pubGame = { ...(pubRes.data as unknown as PublishedGameRecord), id: session.gameId };

    const participants = Array.isArray(session.participantUids) ? [...session.participantUids] : [];
    if (!participants.includes(user.uid)) {
      if (participants.length >= Math.max(2, session.maxPlayers || 4)) {
        res.status(409).json({ error: 'Session is full.' });
        return;
      }
      participants.push(user.uid);
      await commitFirestoreWritesAsCaller([
        {
          update: {
            name: firestoreDocName(`connectedGameSessions/${sessionId}`),
            fields: buildFieldsMap({ participantUids: participants, status: 'active', updatedAtMs: nowMs }),
          },
          updateMask: { fieldPaths: ['participantUids', 'status', 'updatedAtMs'] },
        },
      ], idToken);
    }

    const role: 'host' | 'guest' = session.hostUid === user.uid ? 'host' : 'guest';
    const remainingMinutes = Math.max(5, Math.min(180, Math.ceil((session.expiresAtMs - nowMs) / 60000)));
    const origin = pubGame.externalOrigin || pubGame.allowedOrigins?.[0] || session.origin || '';
    const { token } = issueGameSessionToken({
      gameId: session.gameId,
      sessionId,
      uid: user.uid,
      origin,
      isAdminTest: false,
      ttlMinutes: remainingMinutes,
      role,
      multiplayer: session.multiplayer,
    });
    const launchUrl = buildSharedLaunchUrl(pubGame.gameUrl, {
      sessionId,
      gameId: session.gameId,
      role,
      multiplayer: session.multiplayer,
      launchMode: pubGame.launchMode,
    });

    res.json({
      ok: true,
      session: { ...session, participantUids: participants, status: participants.length > 1 ? 'active' : session.status },
      sessionToken: token,
      launchUrl,
      role,
      game: pubGame,
    });
  }));

  app.post('/api/connected-games/sessions/:sessionId/leave', requireFirebaseAuth, wrapAsync(async (req: AuthedRequest, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const authHeader = String(req.headers.authorization || '');
    const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const user = req.authUser!;
    const sessionId = String(req.params.sessionId || '').trim();
    if (!isValidConnectorId(sessionId)) {
      res.status(400).json({ error: 'Invalid session identifier.' });
      return;
    }

    const sessRes = await readFirestoreDocAsCaller(`connectedGameSessions/${sessionId}`, idToken);
    if (!sessRes.ok || !sessRes.exists || !sessRes.data) {
      res.status(404).json({ error: 'Game session not found.' });
      return;
    }
    const session = { ...(sessRes.data as unknown as ConnectedGameSessionRecord), id: sessionId };
    const nextParticipants = (Array.isArray(session.participantUids) ? session.participantUids : []).filter(
      (uid) => uid !== user.uid,
    );
    const shouldClose = session.hostUid === user.uid || nextParticipants.length === 0;
    const nextStatus = shouldClose ? 'closed' : session.status;
    const nowMs = Date.now();

    const commit = await commitFirestoreWritesAsCaller([
      {
        update: {
          name: firestoreDocName(`connectedGameSessions/${sessionId}`),
          fields: buildFieldsMap({
            participantUids: nextParticipants,
            status: nextStatus,
            updatedAtMs: nowMs,
          }),
        },
        updateMask: { fieldPaths: ['participantUids', 'status', 'updatedAtMs'] },
      },
    ], idToken);
    if (!commit.ok) {
      res.status(commit.status).json({ error: commit.message });
      return;
    }
    res.json({ ok: true, sessionId, status: nextStatus, participantUids: nextParticipants });
  }));

  // Games Hub Catalog Contract — returns published & enabled Connected Games.
  app.get('/api/game-connector/hub-catalog', requireFirebaseAuth, wrapAsync(async (req: AuthedRequest, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const authHeader = String(req.headers.authorization || '');
    const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const pubRes = await listFirestoreCollectionAsCaller('publishedGames', idToken, 50);
    if (pubRes.ok) {
      const listings = pubRes.docs
        .map((d) => ({ ...(d.data as unknown as PublishedGameRecord), id: d.id }))
        .filter((g) => isPublishedGamePlayable(g));
      res.json({ ok: true, games: listings });
      return;
    }
    const isAdmin = await verifyIsSuperAdmin(req.authUser!, idToken);
    if (!isAdmin) {
      res.json({ ok: true, games: [] });
      return;
    }
    const gamesRes = await listFirestoreCollectionAsCaller('connectedGames', idToken, 50);
    if (!gamesRes.ok) {
      res.json({ ok: true, games: [] });
      return;
    }
    const listings = gamesRes.docs
      .map((d) => toFutureHubListing({ ...(d.data as unknown as ConnectedGameRecord), id: d.id }))
      .filter((item): item is NonNullable<typeof item> => item !== null);
    res.json({ ok: true, games: listings });
  }));

  // Clean JSON 404 for unknown API routes (never return index.html for /api/*)
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  // Safe JSON error handler (prevents HTML stack traces leaking on malformed JSON or oversized payloads)
  app.use((err: unknown, req: Request, res: Response, next: NextFunction) => {
    if (res.headersSent) {
      next(err);
      return;
    }
    const e = err as { status?: number; statusCode?: number; type?: string };
    const status = e?.status || e?.statusCode || 500;
    if (e?.type === 'entity.parse.failed' || (err instanceof SyntaxError && status === 400)) {
      res.status(400).json({ error: 'Invalid JSON request body.' });
      return;
    }
    if (e?.type === 'entity.too.large' || status === 413) {
      res.status(413).json({ error: 'Request payload is too large.' });
      return;
    }
    if (req.path.startsWith('/api')) {
      const code = status >= 400 && status < 600 ? status : 500;
      if (code >= 500) {
        recordServerError(req.path, code, err instanceof Error ? err.message : 'Internal server error');
      }
      res.status(code).json({
        error: code >= 500 ? 'Internal server error.' : 'Invalid request.',
      });
      return;
    }
    next(err);
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Zapp server listening on http://0.0.0.0:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start Zapp server:', err);
  process.exit(1);
});
