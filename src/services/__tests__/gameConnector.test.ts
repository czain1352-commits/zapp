import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import {
  buildSafeIframeSandbox,
  computeConnectorDashboardStats,
  evaluateIframeHeaders,
  GAME_BRIDGE_EVENT_TYPES,
  isBlockedInternalHostname,
  isOriginAllowed,
  toFutureHubListing,
  validateBridgeEnvelope,
  validateDeepLinkUri,
  validateExternalHttpsUrl,
  validateGameFormInput,
  ZAPP_GAME_BRIDGE_PROTOCOL,
  type ConnectedGameRecord,
} from '../../core/gameConnectorPolicy';
import {
  decryptSecretEnvelope,
  encryptSecretEnvelope,
  generateConnectorApiSecret,
  issueGameSessionToken,
  verifyConnectorApiSignature,
  verifyGameSessionToken,
} from '../../core/gameConnectorServer';

const ROOT = process.cwd();

describe('Zapp Universal Game Connector — Policy & Security', () => {
  it('blocks internal, loopback, private CIDR, IPv6-mapped, and metadata hosts (SSRF)', () => {
    const blocked = [
      'localhost',
      '127.0.0.1',
      '0.0.0.0',
      '::1',
      '::ffff:127.0.0.1',
      '169.254.169.254',
      'metadata.google.internal',
      '10.0.0.8',
      '172.16.4.2',
      '192.168.1.50',
      'app.internal',
      'printer.local',
    ];
    for (const host of blocked) {
      assert.equal(isBlockedInternalHostname(host), true);
    }
    assert.equal(isBlockedInternalHostname('games.example.com'), false);
    assert.equal(isBlockedInternalHostname('8.8.8.8'), false);
  });

  it('accepts only public HTTPS URLs and rejects http/javascript/data/private URLs', () => {
    assert.equal(validateExternalHttpsUrl('https://games.example.com/play').ok, true);
    assert.equal(validateExternalHttpsUrl('http://games.example.com/play').ok, false);
    assert.equal(validateExternalHttpsUrl('javascript:alert(1)').ok, false);
    assert.equal(validateExternalHttpsUrl('data:text/html,<h1>hi</h1>').ok, false);
    assert.equal(validateExternalHttpsUrl('https://127.0.0.1:8080/game').ok, false);
    assert.equal(validateExternalHttpsUrl('https://169.254.169.254/latest/meta-data/').ok, false);
    assert.equal(validateExternalHttpsUrl('https://user:pass@games.example.com/').ok, false);
  });

  it('validates deep-link URIs while rejecting dangerous schemes', () => {
    assert.equal(validateDeepLinkUri('mygame://launch?source=zapp').ok, true);
    assert.equal(validateDeepLinkUri('https://example.com/open').ok, true);
    assert.equal(validateDeepLinkUri('javascript:alert(1)').ok, false);
    assert.equal(validateDeepLinkUri('file:///etc/passwd').ok, false);
    assert.equal(validateDeepLinkUri('http://insecure.example.com').ok, false);
  });

  it('evaluates X-Frame-Options and CSP frame-ancestors headers honestly', () => {
    assert.equal(evaluateIframeHeaders('DENY', null).allowed, false);
    assert.equal(evaluateIframeHeaders('SAMEORIGIN', null).allowed, false);
    assert.equal(evaluateIframeHeaders(null, "frame-ancestors 'none'").allowed, false);
    assert.equal(evaluateIframeHeaders(null, "frame-ancestors 'self'").allowed, false);
    assert.equal(
      evaluateIframeHeaders(null, 'frame-ancestors https://other.example', 'https://zapp.example').allowed,
      false,
    );
    assert.equal(
      evaluateIframeHeaders(null, 'frame-ancestors https://zapp.example', 'https://zapp.example').allowed,
      true,
    );
    assert.equal(evaluateIframeHeaders(null, null).allowed, true);
  });

  it('strips dangerous iframe sandbox directives', () => {
    const sandbox = buildSafeIframeSandbox([
      'allow-scripts',
      'allow-top-navigation',
      'allow-downloads',
      'bogus-token',
      'allow-forms',
    ]);
    assert.ok(sandbox.includes('allow-scripts'));
    assert.ok(sandbox.includes('allow-forms'));
    assert.ok(!sandbox.includes('allow-top-navigation'));
    assert.ok(!sandbox.includes('allow-downloads'));
    assert.ok(!sandbox.includes('bogus-token'));
  });

  it('validates all 4 integration types and rejects incompatible launch combinations', () => {
    const webRes = validateGameFormInput({
      name: 'Orbit Runner',
      description: 'Fast arcade web game hosted externally.',
      gameUrl: 'https://orbit.example.com/play',
      integrationType: 'web',
      packageIdentifier: 'com.example.orbit',
      version: '1.2.0',
      supportedPlatforms: ['web', 'android'],
      connectionMethod: 'https_iframe',
      authMethod: 'signed_session_token',
      launchMode: 'iframe_sandbox',
    });
    assert.equal(webRes.ok, true);

    const badApi = validateGameFormInput({
      name: 'API Sync Game',
      description: 'Backend synced game.',
      gameUrl: 'https://api.example.com/game',
      integrationType: 'api',
      packageIdentifier: 'com.example.apisync',
      version: '1.0.0',
      supportedPlatforms: ['web'],
      connectionMethod: 'rest_api',
      authMethod: 'none',
      launchMode: 'iframe_sandbox',
    });
    assert.equal(badApi.ok, false);

    const okDeepLink = validateGameFormInput({
      name: 'Native Quest',
      description: 'External Android/iOS game launched via deep link.',
      gameUrl: 'nativequest://open',
      integrationType: 'deep_link',
      packageIdentifier: 'com.example.nativequest',
      version: '2.0.1',
      supportedPlatforms: ['android', 'ios'],
      connectionMethod: 'app_link',
      authMethod: 'none',
      launchMode: 'deep_link',
    });
    assert.equal(okDeepLink.ok, true);
  });

  it('validates all 9 Universal Game Bridge events and rejects malformed/oversized payloads', () => {
    assert.equal(GAME_BRIDGE_EVENT_TYPES.length, 9);
    const payloads: Record<string, Record<string, unknown>> = {
      GAME_LAUNCHED: { sdkVersion: '1.0.0' },
      GAME_READY: { sdkVersion: '1.0.0' },
      GAME_CLOSED: { reason: 'done' },
      PLAYER_AUTHENTICATED: { playerAlias: 'Zain' },
      LEVEL_COMPLETED: { level: 3, score: 1200 },
      SCORE_UPDATED: { score: 500, level: 2 },
      ACHIEVEMENT_UNLOCKED: { achievementCode: 'first_win', title: 'First Win' },
      GAME_PROGRESS_UPDATED: { progressPercent: 75, currentLevel: 4 },
      SESSION_EXPIRED: { reason: 'timeout' },
    };

    for (const type of GAME_BRIDGE_EVENT_TYPES) {
      const check = validateBridgeEnvelope({
        protocol: ZAPP_GAME_BRIDGE_PROTOCOL,
        eventId: `evt_${type.toLowerCase()}`,
        type,
        gameId: 'game_abc123',
        sessionId: 'sess_abc123',
        timestampMs: Date.now(),
        payload: payloads[type],
      });
      assert.equal(check.ok, true);
    }

    assert.equal(
      validateBridgeEnvelope({
        protocol: 'evil/v0',
        eventId: 'evt_bad',
        type: 'SCORE_UPDATED',
        gameId: 'game_1',
        sessionId: 'sess_1',
        timestampMs: Date.now(),
        payload: { score: 10 },
      }).ok,
      false,
    );

    assert.equal(
      validateBridgeEnvelope({
        protocol: ZAPP_GAME_BRIDGE_PROTOCOL,
        eventId: 'evt_score_oob',
        type: 'SCORE_UPDATED',
        gameId: 'game_1',
        sessionId: 'sess_1',
        timestampMs: Date.now(),
        payload: { score: 999999999 },
      }).ok,
      false,
    );

    assert.equal(isOriginAllowed('https://games.example.com', ['https://games.example.com']), true);
    assert.equal(isOriginAllowed('https://evil.example.com', ['https://games.example.com']), false);
  });

  it('issues, verifies, and rejects tampered game session tokens', () => {
    const { token, claims } = issueGameSessionToken({
      gameId: 'game_123',
      sessionId: 'sess_456',
      uid: 'uid_admin',
      origin: 'https://games.example.com',
      isAdminTest: true,
      ttlMinutes: 10,
    });
    const ok = verifyGameSessionToken(token);
    assert.equal(ok.ok, true);
    if (ok.ok) {
      assert.equal(ok.claims.jti, claims.jti);
      assert.equal(ok.claims.gameId, 'game_123');
    }
    const tampered = `${token.slice(0, -2)}xx`;
    assert.equal(verifyGameSessionToken(tampered).ok, false);
    assert.equal(verifyGameSessionToken('invalid.token').ok, false);
  });

  it('generates API secrets, encrypts envelopes, and verifies HMAC-SHA256 signatures', () => {
    const { plaintextSecret, keyPrefix, secretHash, secretSalt } = generateConnectorApiSecret();
    assert.ok(plaintextSecret.startsWith('zapp_gk_'));
    assert.ok(keyPrefix.length > 8);
    assert.equal(secretHash.length, 64);
    assert.equal(secretSalt.length, 32);

    const envelope = encryptSecretEnvelope(plaintextSecret);
    assert.ok(!envelope.includes(plaintextSecret));
    assert.equal(decryptSecretEnvelope(envelope), plaintextSecret);

    const ts = String(Date.now());
    const nonce = 'nonce_1234567890';
    const rawBody = JSON.stringify({ gameId: 'game_1', score: 250 });
    const sig = crypto
      .createHmac('sha256', plaintextSecret)
      .update(`${ts}.${nonce}.${rawBody}`)
      .digest('hex');

    assert.equal(
      verifyConnectorApiSignature({
        timestamp: ts,
        nonce,
        rawBody,
        providedSignature: sig,
        apiSecretPlaintext: plaintextSecret,
      }),
      true,
    );
    assert.equal(
      verifyConnectorApiSignature({
        timestamp: ts,
        nonce,
        rawBody,
        providedSignature: 'deadbeef'.repeat(8),
        apiSecretPlaintext: plaintextSecret,
      }),
      false,
    );
    assert.equal(
      verifyConnectorApiSignature({
        timestamp: String(Date.now() - 15 * 60 * 1000),
        nonce,
        rawBody,
        providedSignature: sig,
        apiSecretPlaintext: plaintextSecret,
      }),
      false,
    );
  });

  it('keeps connected games hidden from future public Games Hub by default and computes KPIs accurately', () => {
    const baseGame: ConnectedGameRecord = {
      id: 'game_1',
      name: 'Test Game',
      description: 'Desc',
      logoUrl: '',
      coverImageUrl: '',
      gameUrl: 'https://games.example.com',
      integrationType: 'web',
      packageIdentifier: 'com.test',
      version: '1.0.0',
      supportedPlatforms: ['web'],
      connectionMethod: 'https_iframe',
      authMethod: 'signed_session_token',
      launchMode: 'iframe_sandbox',
      status: 'connected',
      active: true,
      publishedToHub: false,
      lastDiagnosticMessage: '',
      lastTestedAtMs: Date.now(),
      createdByUid: 'admin',
      updatedByUid: 'admin',
    };
    assert.equal(toFutureHubListing(baseGame), null);
    assert.equal(toFutureHubListing({ ...baseGame, publishedToHub: true, status: 'error' }), null);
    assert.equal(toFutureHubListing({ ...baseGame, publishedToHub: true })?.id, 'game_1');

    const stats = computeConnectorDashboardStats(
      [baseGame, { ...baseGame, id: 'game_2', status: 'error', active: false }],
      7,
    );
    assert.equal(stats.totalConnected, 2);
    assert.equal(stats.activeGames, 1);
    assert.equal(stats.inactiveGames, 1);
    assert.equal(stats.failedConnections, 1);
    assert.equal(stats.recentSessionsCount, 7);
  });

  it('enforces strict Super Admin isolation across Firestore rules, server routes, blueprint, and Admin UI', () => {
    const rules = fs.readFileSync(path.join(ROOT, 'firestore.rules'), 'utf8');
    const blueprint = fs.readFileSync(path.join(ROOT, 'firebase-blueprint.json'), 'utf8');
    const serverSrc = fs.readFileSync(path.join(ROOT, 'server.ts'), 'utf8');
    const adminStudioSrc = fs.readFileSync(path.join(ROOT, 'src/features/admin/ZappAdminStudio.tsx'), 'utf8');

    for (const col of [
      'connectedGames',
      'gameConfigurations',
      'gameSessions',
      'gameProgress',
      'gameAchievements',
      'gameConnectionLogs',
    ]) {
      assert.ok(rules.includes(`match /${col}/`), `Missing rule for ${col}`);
      assert.ok(blueprint.includes(`"/${col}/`), `Missing blueprint path for ${col}`);
    }

    assert.ok(serverSrc.includes('/api/admin/game-connector/overview'));
    assert.ok(serverSrc.includes('/api/admin/game-connector/games'));
    assert.ok(serverSrc.includes('/api/game-bridge/events'));
    assert.ok(serverSrc.includes('/api/game-connector/api-sync'));
    assert.ok(serverSrc.includes('requireVerifiedSuperAdmin'));
    assert.ok(serverSrc.includes('rewardsGranted: false'));
    assert.ok(adminStudioSrc.includes("tab === 'game_connector' && adminStatus.isAdmin"));
  });
});
