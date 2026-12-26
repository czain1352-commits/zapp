import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  buildSharedLaunchUrl,
  getGamePublishMeta,
  isPublishedGamePlayable,
  toFutureHubListing,
  toPublishedGameRecord,
  validatePublishPatch,
  type ConnectedGameRecord,
} from '../../core/gameConnectorPolicy';
import {
  issueGameSessionToken,
  verifyGameSessionToken,
} from '../../core/gameConnectorServer';

const makeBaseGame = (overrides: Partial<ConnectedGameRecord> = {}): ConnectedGameRecord => ({
  id: 'game_test_01',
  name: 'Sky Arena',
  description: 'Fast competitive external multiplayer web game.',
  logoUrl: 'https://cdn.example.com/logo.png',
  coverImageUrl: 'https://cdn.example.com/cover.png',
  gameUrl: 'https://games.example.com/sky-arena?mode=ranked',
  integrationType: 'web',
  packageIdentifier: 'com.example.skyarena',
  version: '1.2.0',
  supportedPlatforms: ['web', 'android', 'ios'],
  connectionMethod: 'https_iframe',
  authMethod: 'signed_session_token',
  launchMode: 'iframe_sandbox',
  status: 'connected',
  active: false,
  publishedToHub: false,
  lastDiagnosticMessage: 'OK',
  lastTestedAtMs: Date.now(),
  createdByUid: 'admin_1',
  updatedByUid: 'admin_1',
  ...overrides,
});

describe('Connected Games Publishing & Policy', () => {
  it('defaults newly connected games to draft and hides them from public catalog', () => {
    const g = makeBaseGame({ status: 'pending' });
    const meta = getGamePublishMeta(g);
    assert.equal(meta.publishState, 'draft');
    assert.equal(meta.enabled, true);
    assert.equal(meta.multiplayerSupported, false);
    assert.equal(meta.featured, false);
    assert.equal(meta.maxPlayers, 4);
    assert.equal(toPublishedGameRecord(g), null);
    assert.equal(toFutureHubListing(g), null);
  });

  it('blocks publishing or scheduling unless connection test status is connected', () => {
    const pending = makeBaseGame({ status: 'pending' });
    const pubRes = validatePublishPatch({ publishState: 'published' }, pending);
    assert.equal(pubRes.ok, false);

    const schedRes = validatePublishPatch(
      { publishState: 'scheduled', scheduledPublishAtMs: Date.now() + 60_000 },
      pending,
    );
    assert.equal(schedRes.ok, false);
  });

  it('requires a valid future timestamp for scheduled publishing', () => {
    const g = makeBaseGame({ status: 'connected' });
    const res = validatePublishPatch({ publishState: 'scheduled', scheduledPublishAtMs: 0 }, g);
    assert.equal(res.ok, false);

    const futureTs = Date.now() + 3600_000;
    const okRes = validatePublishPatch({ publishState: 'scheduled', scheduledPublishAtMs: futureTs }, g);
    assert.equal(okRes.ok, true);
    if (okRes.ok) {
      assert.equal(okRes.patch.publishState, 'scheduled');
      assert.equal(okRes.patch.publishedToHub, false);
      // Future scheduled game must NOT appear yet in publishedGames
      assert.equal(toPublishedGameRecord({ ...g, ...okRes.patch }, null, Date.now()), null);
      // Once scheduled timestamp arrives, it resolves into a playable published record
      const due = toPublishedGameRecord({ ...g, ...okRes.patch }, null, futureTs + 1000);
      assert.ok(due);
      assert.equal(due.publishState, 'published');
    }
  });

  it('enforces maxPlayers bounds and cleanly toggles featured/multiplayer/disabled', () => {
    const g = makeBaseGame({ status: 'connected' });
    const badMax = validatePublishPatch({ maxPlayers: 99 }, g);
    assert.equal(badMax.ok, false);

    const pub = validatePublishPatch(
      {
        publishState: 'published',
        enabled: true,
        multiplayerSupported: true,
        featured: true,
        maxPlayers: 8,
      },
      g,
    );
    assert.equal(pub.ok, true);
    if (!pub.ok) return;
    assert.equal(pub.patch.publishedToHub, true);
    const mirror = toPublishedGameRecord({ ...g, ...pub.patch }, { allowedOrigins: ['https://games.example.com'] });
    assert.ok(mirror);
    assert.equal(mirror.multiplayerSupported, true);
    assert.equal(mirror.featured, true);
    assert.equal(mirror.maxPlayers, 8);
    assert.equal(isPublishedGamePlayable(mirror), true);

    // Disabling immediately hides the game
    const disabled = validatePublishPatch({ enabled: false }, { ...g, ...pub.patch });
    assert.equal(disabled.ok, true);
    if (disabled.ok) {
      assert.equal(disabled.patch.publishedToHub, false);
      assert.equal(toPublishedGameRecord({ ...g, ...pub.patch, ...disabled.patch }), null);
    }

    // Unpublishing immediately hides the game
    const unpub = validatePublishPatch({ publishState: 'unpublished' }, { ...g, ...pub.patch });
    assert.equal(unpub.ok, true);
    if (unpub.ok) {
      assert.equal(toPublishedGameRecord({ ...g, ...pub.patch, ...unpub.patch }), null);
    }
  });
});

describe('Shared Multiplayer Launch URLs & Session Tokens', () => {
  it('appends shared session params while preserving existing query and hash', () => {
    const url = buildSharedLaunchUrl('https://games.example.com/play?mode=duo#arena', {
      sessionId: 'cgs_shared_123',
      gameId: 'game_test_01',
      role: 'guest',
      multiplayer: true,
      launchMode: 'iframe_sandbox',
    });
    const parsed = new URL(url);
    assert.equal(parsed.searchParams.get('mode'), 'duo');
    assert.equal(parsed.searchParams.get('zappSession'), 'cgs_shared_123');
    assert.equal(parsed.searchParams.get('zappGameId'), 'game_test_01');
    assert.equal(parsed.searchParams.get('zappRole'), 'guest');
    assert.equal(parsed.searchParams.get('zappMultiplayer'), '1');
    assert.equal(parsed.hash, '#arena');
  });

  it('rejects unsafe or internal URLs in launch URL builder', () => {
    assert.equal(
      buildSharedLaunchUrl('javascript:alert(1)', {
        sessionId: 'cgs_1',
        gameId: 'g_1',
        role: 'host',
        multiplayer: false,
        launchMode: 'iframe_sandbox',
      }),
      '',
    );
    assert.equal(
      buildSharedLaunchUrl('https://127.0.0.1/game', {
        sessionId: 'cgs_1',
        gameId: 'g_1',
        role: 'host',
        multiplayer: false,
        launchMode: 'iframe_sandbox',
      }),
      '',
    );
    assert.equal(
      buildSharedLaunchUrl('mygame://open?src=zapp', {
        sessionId: 'cgs_1',
        gameId: 'g_1',
        role: 'host',
        multiplayer: false,
        launchMode: 'deep_link',
      }),
      'mygame://open?src=zapp',
    );
  });

  it('binds both host and guest tokens to the exact same shared sessionId', () => {
    const hostTok = issueGameSessionToken({
      gameId: 'game_test_01',
      sessionId: 'cgs_shared_999',
      uid: 'uid_host',
      origin: 'https://games.example.com',
      isAdminTest: false,
      role: 'host',
      multiplayer: true,
      ttlMinutes: 30,
    });
    const guestTok = issueGameSessionToken({
      gameId: 'game_test_01',
      sessionId: 'cgs_shared_999',
      uid: 'uid_guest',
      origin: 'https://games.example.com',
      isAdminTest: false,
      role: 'guest',
      multiplayer: true,
      ttlMinutes: 30,
    });
    const hv = verifyGameSessionToken(hostTok.token);
    const gv = verifyGameSessionToken(guestTok.token);
    assert.equal(hv.ok, true);
    assert.equal(gv.ok, true);
    if (hv.ok && gv.ok) {
      assert.equal(hv.claims.sessionId, gv.claims.sessionId);
      assert.equal(hv.claims.role, 'host');
      assert.equal(gv.claims.role, 'guest');
      assert.equal(hv.claims.multiplayer, true);
      assert.equal(gv.claims.multiplayer, true);
    }
    const tampered = verifyGameSessionToken(`${hostTok.token}x`);
    assert.equal(tampered.ok, false);
  });
});

describe('Security Rules, Server Routes & Rooms Preservation', () => {
  const root = process.cwd();

  it('keeps private admin collections locked and isolates public publishedGames rules', () => {
    const rules = fs.readFileSync(path.join(root, 'firestore.rules'), 'utf8');
    assert.match(rules, /match \/connectedGames\/\{gameId\}\s*\{\s*allow read, write: if isAdmin\(\);/);
    assert.match(rules, /match \/gameConfigurations\/\{gameId\}\s*\{\s*allow read, write: if isAdmin\(\);/);
    assert.match(rules, /match \/publishedGames\/\{gameId\}\s*\{\s*allow read: if isSignedIn\(\);\s*allow write: if isAdmin\(\);/);
    assert.match(rules, /match \/connectedGameSessions\/\{sessionId\}/);
    assert.match(rules, /match \/connectedGameInvites\/\{inviteId\}/);
  });

  it('protects publishing and multiplayer endpoints server-side', () => {
    const serverSrc = fs.readFileSync(path.join(root, 'server.ts'), 'utf8');
    assert.ok(serverSrc.includes("app.post('/api/admin/game-connector/games/:gameId/publish', requireFirebaseAuth"));
    assert.ok(serverSrc.includes("app.post('/api/connected-games/sessions', requireFirebaseAuth"));
    assert.ok(serverSrc.includes("app.post('/api/connected-games/sessions/:sessionId/invite', requireFirebaseAuth"));
    assert.ok(serverSrc.includes("app.post('/api/connected-games/invites/:inviteId/respond', requireFirebaseAuth"));
    assert.ok(serverSrc.includes("app.post('/api/connected-games/sessions/:sessionId/join', requireFirebaseAuth"));
    assert.ok(serverSrc.includes("app.post('/api/connected-games/sessions/:sessionId/leave', requireFirebaseAuth"));
    assert.ok(serverSrc.includes("delete: firestoreDocName(`publishedGames/${gameId}`)"));
  });

  it('preserves all existing RoomsView tabs & BrainGamesHub alongside CONNECTED GAMES', () => {
    const roomsSrc = fs.readFileSync(path.join(root, 'src/features/rooms/RoomsView.tsx'), 'utf8');
    for (const tab of ['overview', 'chat', 'hangout', 'members', 'leaderboard', 'settings']) {
      assert.ok(roomsSrc.includes(`'${tab}'`), `Missing Rooms tab: ${tab}`);
    }
    assert.ok(roomsSrc.includes('BrainGamesHub'));
    assert.ok(roomsSrc.includes('GamesPanel'));
    assert.ok(roomsSrc.includes('CONNECTED GAMES'));
    assert.ok(roomsSrc.includes('ConnectedGamesHub'));
  });
});
