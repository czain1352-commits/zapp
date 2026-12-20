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

const envVapidPublic = (process.env.VAPID_PUBLIC_KEY || '').trim();
const envVapidPrivate = (process.env.VAPID_PRIVATE_KEY || '').trim();
const envVapidSubject = (process.env.VAPID_SUBJECT || '').trim();

const hasEnvVapid = Boolean(envVapidPublic && envVapidPrivate);
const activeVapidKeys = hasEnvVapid
  ? { publicKey: envVapidPublic, privateKey: envVapidPrivate }
  : webpush.generateVAPIDKeys();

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
