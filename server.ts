import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import * as webpush from 'web-push';
import { verifySuperAdminAgainstFirestoreRest } from './src/core/superAdminPolicy.ts';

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

const SERVER_STARTED_AT_MS = Date.now();
const recentServerErrors: Array<{ ts: number; path: string; status: number; message: string }> = [];
const recentAffiliatePostbacks: Array<{
  ts: number;
  subId: string;
  network: string;
  orderRef: string;
  amount: number;
  status: string;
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
  // Scope JSON parsing to /api/push, /api/admin, and /api/affiliate so binary /api/media/upload stays raw
  app.use('/api/push', express.json({ limit: '32kb' }));
  app.use('/api/admin', express.json({ limit: '32kb' }));
  app.use('/api/affiliate', express.json({ limit: '32kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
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
      postbackWebhookConfigured: Boolean(AFFILIATE_POSTBACK_SECRET),
      recentErrors: recentServerErrors.slice(0, 20),
      recentPostbacks: recentAffiliatePostbacks.slice(0, 20),
    });
  }));

  // Signed Affiliate Conversion Postback Receiver (HMAC-SHA256 verified)
  app.post('/api/affiliate/postback', (req: Request, res: Response) => {
    if (!AFFILIATE_POSTBACK_SECRET) {
      res.status(503).json({ error: 'Affiliate postback secret is not configured.' });
      return;
    }
    const providedSig = String(req.headers['x-zapp-postback-signature'] || '').trim();
    const rawPayload = JSON.stringify(req.body || {});
    const expectedSig = crypto
      .createHmac('sha256', AFFILIATE_POSTBACK_SECRET)
      .update(rawPayload)
      .digest('hex');

    const providedBuf = Buffer.from(providedSig, 'utf8');
    const expectedBuf = Buffer.from(expectedSig, 'utf8');
    if (
      providedBuf.length !== expectedBuf.length ||
      !crypto.timingSafeEqual(providedBuf, expectedBuf)
    ) {
      res.status(401).json({ error: 'Invalid postback signature.' });
      return;
    }

    const body = req.body as {
      subId?: unknown;
      network?: unknown;
      orderRef?: unknown;
      amount?: unknown;
      status?: unknown;
    };
    const subId = sanitizeText(body.subId, 80);
    if (!subId || !/^[a-zA-Z0-9_-]{6,80}$/.test(subId)) {
      res.status(400).json({ error: 'Valid subId is required.' });
      return;
    }
    const amountNum = Number(body.amount);
    recentAffiliatePostbacks.unshift({
      ts: Date.now(),
      subId,
      network: sanitizeText(body.network, 60) || 'affiliate_network',
      orderRef: sanitizeText(body.orderRef, 80) || subId,
      amount: Number.isFinite(amountNum) && amountNum >= 0 ? Math.min(amountNum, 1_000_000) : 0,
      status: sanitizeText(body.status, 30) || 'confirmed',
    });
    if (recentAffiliatePostbacks.length > 50) {
      recentAffiliatePostbacks.length = 50;
    }
    res.json({ ok: true, received: true, subId });
  });

  app.get('/api/push/vapid-public-key', (_req, res) => {
    res.json({
      publicKey: activeVapidKeys.publicKey,
      persistentVapid: hasEnvVapid,
    });
  });

  app.get('/api/push/status', requireFirebaseAuth, (req: AuthedRequest, res: Response) => {
    const uid = req.authUser!.uid;
    const deviceId = typeof req.query.deviceId === 'string' ? req.query.deviceId.trim() : '';
    const devices = userPushDevices.get(uid);
    res.json({
      registeredDevices: devices ? devices.size : 0,
      hasCurrentDevice: Boolean(deviceId && devices?.has(deviceId)),
      persistentVapid: hasEnvVapid,
    });
  });

  app.post('/api/push/subscribe', requireFirebaseAuth, (req: AuthedRequest, res: Response) => {
    const uid = req.authUser!.uid;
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

    res.json({ ok: true, registeredDevices: deviceCount });
  });

  app.post('/api/push/unsubscribe', requireFirebaseAuth, (req: AuthedRequest, res: Response) => {
    const uid = req.authUser!.uid;
    const body = req.body as { deviceId?: unknown };
    if (typeof body?.deviceId !== 'string' || !VALID_DEVICE_ID_RE.test(body.deviceId)) {
      res.status(400).json({ error: 'Invalid deviceId.' });
      return;
    }
    const devices = userPushDevices.get(uid);
    devices?.delete(body.deviceId);
    res.json({ ok: true, registeredDevices: devices ? devices.size : 0 });
  });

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
    const devices = userPushDevices.get(uid);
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
  // Private Authenticated Media Endpoints (Voice, Photos, Videos, Files)
  // -------------------------------------------------------------------------
  app.post(
    '/api/media/upload',
    requireFirebaseAuth,
    express.raw({ type: '*/*', limit: '26mb' }),
    wrapAsync(async (req: AuthedRequest, res: Response) => {
      const uid = req.authUser!.uid;
      const idToken = req.authToken!;
      if (!checkMediaRateLimit(uid)) {
        res.status(429).json({ error: 'Upload rate limit exceeded. Please wait a moment.' });
        return;
      }

      const rawScopeType = String(req.headers['x-zapp-scope-type'] || '').trim();
      const scopeType = rawScopeType === 'chat' || rawScopeType === 'room' ? rawScopeType : null;
      const scopeId = String(req.headers['x-zapp-scope-id'] || '').trim();
      if (!scopeType || !VALID_ID_RE.test(scopeId)) {
        res.status(400).json({ error: 'Invalid chat or room target.' });
        return;
      }

      const fileName = sanitizeMediaFileName(req.headers['x-zapp-filename']);
      const mimeType = normalizeSafeMime(req.headers['x-zapp-mime'] || req.headers['content-type']);
      if (isDisallowedMediaFile(fileName, mimeType)) {
        res.status(400).json({ error: 'This file type is blocked for security reasons.' });
        return;
      }

      const buffer = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
      if (buffer.length === 0 || buffer.length > MAX_MEDIA_BYTES) {
        res.status(400).json({ error: 'File must be between 1 byte and 25 MB.' });
        return;
      }

      const isMember = await verifyScopeMembership(uid, idToken, scopeType, scopeId);
      if (!isMember) {
        res.status(403).json({ error: 'You do not have permission to upload media to this chat.' });
        return;
      }

      const mediaId = `zm_${Date.now().toString(36)}_${crypto.randomBytes(8).toString('hex')}`;
      const binPath = resolveConfinedMediaPath(mediaId, '.bin');
      const metaPath = resolveConfinedMediaPath(mediaId, '.json');
      if (!binPath || !metaPath) {
        res.status(500).json({ error: 'Could not allocate secure storage path.' });
        return;
      }

      const meta: PrivateMediaMeta = {
        mediaId,
        ownerUid: uid,
        scopeType,
        scopeId,
        fileName,
        mimeType,
        size: buffer.length,
        createdAtMs: Date.now(),
      };

      try {
        await fs.promises.writeFile(binPath, buffer, { mode: 0o600 });
        await fs.promises.writeFile(metaPath, JSON.stringify(meta), { mode: 0o600 });
        res.status(201).json({
          ok: true,
          mediaId,
          fileName,
          mimeType,
          size: buffer.length,
        });
      } catch {
        res.status(500).json({ error: 'Failed to save private media file.' });
      }
    }),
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
