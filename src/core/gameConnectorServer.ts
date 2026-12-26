/**
 * Zapp Universal Game Connector — Server-Only Crypto, Token & Probe Engine
 *
 * Uses Node.js built-in crypto, dns, and net modules exclusively.
 * Never imported by client-side bundles.
 */

import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import net from 'node:net';
import {
  evaluateIframeHeaders,
  type GameDiagnosticResult,
  isBlockedInternalHostname,
  validateDeepLinkUri,
  validateExternalHttpsUrl,
  type GameIntegrationType,
  type GameLaunchMode,
} from './gameConnectorPolicy.ts';

// Secret read from server environment; ephemeral CSPRNG fallback for local dev when unset.
// Never hardcoded and never exposed to clients.
let cachedSigningSecret: string | null = null;
function getGameTokenSecret(): string {
  if (cachedSigningSecret) return cachedSigningSecret;
  const fromEnv = process.env.GAME_CONNECTOR_TOKEN_SECRET?.trim();
  if (fromEnv && fromEnv.length >= 16) {
    cachedSigningSecret = fromEnv;
    return cachedSigningSecret;
  }
  cachedSigningSecret = crypto.randomBytes(32).toString('hex');
  return cachedSigningSecret;
}

export interface SignedGameSessionClaims {
  v: 1;
  jti: string;
  gameId: string;
  sessionId: string;
  uid: string;
  origin: string;
  isAdminTest: boolean;
  role?: 'host' | 'guest';
  multiplayer?: boolean;
  iat: number;
  exp: number;
}

function base64UrlEncode(input: Buffer | string): string {
  return Buffer.from(input).toString('base64url');
}

function signDataHmac(data: string, secret: string): string {
  return crypto.createHmac('sha256', secret).update(data).digest('base64url');
}

export function timingSafeHexEqual(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(a, 'utf8'), Buffer.from(b, 'utf8'));
  } catch {
    return false;
  }
}

export function issueGameSessionToken(params: {
  gameId: string;
  sessionId: string;
  uid: string;
  origin: string;
  isAdminTest: boolean;
  ttlMinutes?: number;
  role?: 'host' | 'guest';
  multiplayer?: boolean;
}): { token: string; claims: SignedGameSessionClaims } {
  const ttlMin = Math.max(5, Math.min(180, Math.round(params.ttlMinutes || 15)));
  const nowMs = Date.now();
  const claims: SignedGameSessionClaims = {
    v: 1,
    jti: `jti_${crypto.randomBytes(12).toString('hex')}`,
    gameId: params.gameId,
    sessionId: params.sessionId,
    uid: params.uid,
    origin: params.origin,
    isAdminTest: params.isAdminTest,
    ...(params.role ? { role: params.role } : {}),
    ...(params.multiplayer !== undefined ? { multiplayer: Boolean(params.multiplayer) } : {}),
    iat: nowMs,
    exp: nowMs + ttlMin * 60 * 1000,
  };
  const payloadB64 = base64UrlEncode(JSON.stringify(claims));
  const sig = signDataHmac(payloadB64, getGameTokenSecret());
  return {
    token: `${payloadB64}.${sig}`,
    claims,
  };
}

export function verifyGameSessionToken(
  token: string,
): { ok: true; claims: SignedGameSessionClaims } | { ok: false; error: string } {
  if (!token || typeof token !== 'string') {
    return { ok: false, error: 'Missing game session token.' };
  }
  const parts = token.trim().split('.');
  if (parts.length !== 2) {
    return { ok: false, error: 'Malformed game session token.' };
  }
  const [payloadB64, providedSig] = parts;
  const expectedSig = signDataHmac(payloadB64, getGameTokenSecret());
  if (!timingSafeHexEqual(providedSig, expectedSig)) {
    return { ok: false, error: 'Invalid game session token signature.' };
  }
  let parsed: SignedGameSessionClaims;
  try {
    parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as SignedGameSessionClaims;
  } catch {
    return { ok: false, error: 'Invalid game session token payload.' };
  }
  if (parsed.v !== 1 || !parsed.jti || !parsed.gameId || !parsed.sessionId || !parsed.uid) {
    return { ok: false, error: 'Incomplete game session token claims.' };
  }
  if (typeof parsed.exp !== 'number' || Date.now() > parsed.exp) {
    return { ok: false, error: 'Game session token has expired.' };
  }
  return { ok: true, claims: parsed };
}

/**
 * Generates a high-entropy API secret for an external game backend.
 * Plaintext is returned once to the Super Admin; only the salted scrypt hash is stored.
 */
export function generateConnectorApiSecret(): {
  plaintextSecret: string;
  keyPrefix: string;
  secretHash: string;
  secretSalt: string;
} {
  const randomPart = crypto.randomBytes(24).toString('base64url');
  const plaintextSecret = `zapp_gk_${randomPart}`;
  const keyPrefix = plaintextSecret.slice(0, 14);
  const { salt, hash } = hashConnectorSecret(plaintextSecret);
  return { plaintextSecret, keyPrefix, secretHash: hash, secretSalt: salt };
}

export function hashConnectorSecret(secret: string): { salt: string; hash: string } {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(secret, salt, 32).toString('hex');
  return { salt, hash: derived };
}

export function verifyConnectorApiSignature(params: {
  timestamp: string;
  nonce: string;
  rawBody: string;
  providedSignature: string;
  apiSecretPlaintext?: string;
}): boolean {
  const tsNum = Number(params.timestamp);
  if (!Number.isFinite(tsNum) || Math.abs(Date.now() - tsNum) > 5 * 60 * 1000) {
    return false;
  }
  if (!params.nonce || params.nonce.length < 8 || params.nonce.length > 128) {
    return false;
  }
  if (!params.apiSecretPlaintext || !params.providedSignature) {
    return false;
  }
  const signingPayload = `${params.timestamp}.${params.nonce}.${params.rawBody}`;
  const expected = crypto
    .createHmac('sha256', params.apiSecretPlaintext)
    .update(signingPayload)
    .digest('hex');
  return timingSafeHexEqual(params.providedSignature.trim().toLowerCase(), expected.toLowerCase());
}

/**
 * Computes an HMAC-SHA256 fingerprint using the server's ephemeral/env secret
 * so API connector secrets can be stored in memory/encrypted without persisting plaintext in Firestore.
 */
export function encryptSecretEnvelope(plaintext: string): string {
  const key = crypto.createHash('sha256').update(getGameTokenSecret()).digest();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('base64url')}.${tag.toString('base64url')}.${encrypted.toString('base64url')}`;
}

export function decryptSecretEnvelope(envelope: string): string | null {
  try {
    const parts = envelope.split('.');
    if (parts.length !== 3) return null;
    const [ivB64, tagB64, dataB64] = parts;
    const key = crypto.createHash('sha256').update(getGameTokenSecret()).digest();
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(ivB64, 'base64url'));
    decipher.setAuthTag(Buffer.from(tagB64, 'base64url'));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(dataB64, 'base64url')),
      decipher.final(),
    ]);
    return decrypted.toString('utf8');
  } catch {
    return null;
  }
}

/**
 * Checks whether a hostname resolves exclusively to public, non-reserved IP addresses.
 */
async function assertPublicDnsResolution(hostname: string): Promise<{ ok: true } | { ok: false; reason: string }> {
  if (isBlockedInternalHostname(hostname)) {
    return { ok: false, reason: 'Target host is blocked (localhost, private network, or internal metadata).' };
  }
  if (net.isIP(hostname) !== 0) {
    return { ok: true };
  }
  try {
    const records = await dns.lookup(hostname, { all: true });
    if (!records.length) {
      return { ok: false, reason: `DNS lookup returned no addresses for ${hostname}.` };
    }
    for (const rec of records) {
      if (isBlockedInternalHostname(rec.address)) {
        return {
          ok: false,
          reason: `DNS resolved ${hostname} to a blocked private/internal IP address.`,
        };
      }
    }
    return { ok: true };
  } catch {
    return { ok: false, reason: `Could not resolve DNS for ${hostname}. Check the game domain.` };
  }
}

/**
 * SSRF-safe server-side connectivity probe for an external game URL.
 * Validates HTTPS scheme, blocks internal IPs & DNS rebinding, disables redirects,
 * enforces a 4.5s timeout, and inspects iframe embedding headers honestly.
 */
export async function runServerConnectionProbe(params: {
  gameUrl: string;
  integrationType: GameIntegrationType;
  launchMode: GameLaunchMode;
  fallbackUrl?: string;
  hostOrigin?: string;
}): Promise<GameDiagnosticResult> {
  const started = Date.now();
  const warnings: string[] = [];

  if (params.integrationType === 'deep_link') {
    const dlCheck = validateDeepLinkUri(params.gameUrl, { fieldName: 'Deep link URI' });
    if (!dlCheck.ok) {
      return {
        status: 'error',
        compatible: false,
        iframeCompatible: false,
        httpStatus: 0,
        latencyMs: Date.now() - started,
        framePolicyHeader: 'N/A (native deep link)',
        message: dlCheck.error,
        warnings,
      };
    }
    if (!params.fallbackUrl) {
      warnings.push('No fallback HTTPS URL configured — users without the native app will only see the fallback message.');
    }
    return {
      status: 'connected',
      compatible: true,
      iframeCompatible: false,
      httpStatus: 0,
      latencyMs: Date.now() - started,
      framePolicyHeader: 'N/A (native deep link)',
      message: 'Deep link scheme syntax validated. Native app availability can only be confirmed on a user device.',
      warnings,
    };
  }

  const urlCheck = validateExternalHttpsUrl(params.gameUrl, { fieldName: 'Game URL' });
  if (!urlCheck.ok) {
    return {
      status: 'error',
      compatible: false,
      iframeCompatible: false,
      httpStatus: 0,
      latencyMs: Date.now() - started,
      framePolicyHeader: 'N/A',
      message: urlCheck.error,
      warnings,
    };
  }

  const parsed = new URL(urlCheck.url);
  const dnsCheck = await assertPublicDnsResolution(parsed.hostname);
  if (!dnsCheck.ok) {
    return {
      status: 'error',
      compatible: false,
      iframeCompatible: false,
      httpStatus: 0,
      latencyMs: Date.now() - started,
      framePolicyHeader: 'Blocked',
      message: dnsCheck.reason,
      warnings,
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4500);
  try {
    let resp: globalThis.Response;
    try {
      resp = await fetch(urlCheck.url, {
        method: 'HEAD',
        redirect: 'manual',
        signal: controller.signal,
        headers: { 'User-Agent': 'ZappGameConnectorProbe/1.0' },
      });
    } catch {
      resp = await fetch(urlCheck.url, {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: { 'User-Agent': 'ZappGameConnectorProbe/1.0', Range: 'bytes=0-0' },
      });
    }
    // Cancel body to avoid buffering external payload.
    await resp.body?.cancel().catch(() => {});

    const latencyMs = Date.now() - started;
    const xfo = resp.headers.get('x-frame-options');
    const csp = resp.headers.get('content-security-policy');
    const frameEval = evaluateIframeHeaders(xfo, csp, params.hostOrigin || '');

    if (resp.status >= 300 && resp.status < 400) {
      const location = resp.headers.get('location') || '';
      warnings.push(`Endpoint returned redirect (${resp.status})${location ? ` to ${location.slice(0, 120)}` : ''}.`);
    }

    if (resp.status >= 400) {
      return {
        status: 'error',
        compatible: false,
        iframeCompatible: frameEval.allowed,
        httpStatus: resp.status,
        latencyMs,
        framePolicyHeader: frameEval.headerSummary,
        message: `Remote endpoint responded with HTTP ${resp.status}. Verify the game URL is publicly reachable.`,
        warnings,
      };
    }

    if (params.launchMode === 'iframe_sandbox' && !frameEval.allowed) {
      return {
        status: 'error',
        compatible: false,
        iframeCompatible: false,
        httpStatus: resp.status,
        latencyMs,
        framePolicyHeader: frameEval.headerSummary,
        message: frameEval.reason,
        warnings,
      };
    }

    if (!frameEval.allowed && params.launchMode !== 'iframe_sandbox') {
      warnings.push('Note: remote server forbids iframe embedding, which is compatible with your current non-iframe launch mode.');
    }

    return {
      status: 'connected',
      compatible: true,
      iframeCompatible: frameEval.allowed,
      httpStatus: resp.status,
      latencyMs,
      framePolicyHeader: frameEval.headerSummary,
      message: `Reachable (HTTP ${resp.status} in ${latencyMs}ms). ${frameEval.reason}`,
      warnings,
    };
  } catch (err) {
    const latencyMs = Date.now() - started;
    const isAbort = err instanceof Error && err.name === 'AbortError';
    return {
      status: 'error',
      compatible: false,
      iframeCompatible: false,
      httpStatus: 0,
      latencyMs,
      framePolicyHeader: 'Unavailable',
      message: isAbort
        ? 'Connection test timed out after 4.5s. The external game server did not respond in time.'
        : 'Could not reach the external game server over HTTPS.',
      warnings,
    };
  } finally {
    clearTimeout(timer);
  }
}
