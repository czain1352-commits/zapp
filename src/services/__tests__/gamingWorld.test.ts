import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { Timestamp } from 'firebase/firestore';
import {
  GAMING_CATEGORIES,
  GAMING_CATALOG,
  getCategoryById,
  getGamesByCategory,
  isGamePlayable,
} from '../../features/gaming/gameRegistry';
import { GamingRoom } from '../../models/types';
import {
  canUserJoinGamingRoom,
  computeNextHostAfterLeave,
  GAMING_PLAYER_RECONNECT_MS,
  GAMING_PLAYER_STALE_MS,
  generateRoomCode,
  isGamingInviteExpired,
  isGamingRoomExpired,
  resolveGamingPlayerConnection,
} from '../gamingRoomService';
import {
  aggregateGamingVoiceStatus,
  formatMicrophoneError,
} from '../gamingVoiceService';

const makeTs = (ms: number): Timestamp =>
  ({
    toMillis: () => ms,
    seconds: Math.floor(ms / 1000),
    nanoseconds: 0,
  }) as unknown as Timestamp;

describe('Zapp Gaming World — Step 1 Foundation', () => {
  it('1. Registers all 5 required game categories with honest playable vs Coming Soon status (zero fake playable games)', () => {
    const ids = GAMING_CATEGORIES.map((c) => c.id);
    assert.deepEqual(ids, ['puzzle', 'adventure', 'racing', 'strategy', 'challenge']);

    for (const cat of GAMING_CATEGORIES) {
      assert.equal(getCategoryById(cat.id).id, cat.id);
      const games = getGamesByCategory(cat.id);
      assert.ok(games.length >= 2, `Expected at least 2 game cards in ${cat.id}`);
      for (const game of games) {
        if (game.implemented) {
          assert.equal(game.status, 'playable');
          assert.ok(game.component, `Implemented game ${game.id} must attach a live component`);
          assert.equal(isGamePlayable(game), true);
        } else {
          assert.equal(game.status, 'coming_soon');
          assert.equal(isGamePlayable(game), false);
        }
      }
    }
    assert.ok(GAMING_CATALOG.length >= 10);
  });

  it('2. Enforces private room access, invite authorization, quick match, capacity, and block isolation', () => {
    const now = 1_750_000_000_000;
    const privateRoom: GamingRoom = {
      id: 'room_1',
      code: generateRoomCode(),
      name: 'Private Arena',
      categoryId: 'strategy',
      gameId: 'lobby',
      mode: 'private',
      status: 'lobby',
      hostUid: 'alice',
      members: ['alice'],
      invitedUids: ['bob'],
      maxPlayers: 2,
      expiresAtMs: now + 60_000,
    };

    assert.match(privateRoom.code, /^ZAP-[A-Z0-9]{4}$/);

    // Invited friend Bob is allowed
    assert.equal(canUserJoinGamingRoom(privateRoom, 'bob', new Set(), now).allowed, true);

    // Uninvited stranger Eve is blocked from private room
    const eveRes = canUserJoinGamingRoom(privateRoom, 'eve', new Set(), now);
    assert.equal(eveRes.allowed, false);
    assert.ok(eveRes.reason?.toLowerCase().includes('private'));

    // Blocked host prevents joining even if invited
    assert.equal(canUserJoinGamingRoom(privateRoom, 'bob', new Set(['alice']), now).allowed, false);

    // Full room rejects extra joins
    const fullRoom: GamingRoom = { ...privateRoom, members: ['alice', 'bob'], invitedUids: ['charlie'] };
    assert.equal(canUserJoinGamingRoom(fullRoom, 'charlie', new Set(), now).allowed, false);

    // Open quick match lobby allows non-blocked player
    const quickRoom: GamingRoom = { ...privateRoom, mode: 'quick_match', invitedUids: [] };
    assert.equal(canUserJoinGamingRoom(quickRoom, 'charlie', new Set(), now).allowed, true);
  });

  it('3. Handles safe room leave, host handoff, expiry checks, and player reconnection status', () => {
    const now = 1_750_000_000_000;

    // Host leaving hands off host role cleanly
    const handoff = computeNextHostAfterLeave(['alice', 'bob', 'charlie'], 'alice', 'alice');
    assert.deepEqual(handoff, {
      nextMembers: ['bob', 'charlie'],
      nextHostUid: 'bob',
      nextStatus: 'keep',
    });

    // Last player leaving closes room cleanly
    const closed = computeNextHostAfterLeave(['bob'], 'bob', 'bob');
    assert.deepEqual(closed, {
      nextMembers: [],
      nextHostUid: 'bob',
      nextStatus: 'closed',
    });

    // Invite & room expiry checks
    assert.equal(isGamingInviteExpired({ status: 'pending', expiresAtMs: now - 1 }, now), true);
    assert.equal(isGamingInviteExpired({ status: 'pending', expiresAtMs: now + 5000 }, now), false);
    assert.equal(isGamingInviteExpired({ status: 'accepted', expiresAtMs: now - 1 }, now), false);
    assert.equal(isGamingRoomExpired({ status: 'closed', expiresAtMs: now + 99999 }, now), true);
    assert.equal(isGamingRoomExpired({ status: 'lobby', expiresAtMs: now - 1 }, now), true);

    // Reconnection & staleness detection
    assert.equal(
      resolveGamingPlayerConnection({ connectionStatus: 'connected', lastHeartbeatAt: makeTs(now - 5_000) }, now),
      'connected',
    );
    assert.equal(
      resolveGamingPlayerConnection(
        { connectionStatus: 'connected', lastHeartbeatAt: makeTs(now - GAMING_PLAYER_RECONNECT_MS - 1_000) },
        now,
      ),
      'reconnecting',
    );
    assert.equal(
      resolveGamingPlayerConnection(
        { connectionStatus: 'connected', lastHeartbeatAt: makeTs(now - GAMING_PLAYER_STALE_MS - 1_000) },
        now,
      ),
      'offline',
    );
  });

  it('4. Aggregates WebRTC voice states, formats mic errors, and stays isolated from existing Zapp calls', () => {
    assert.equal(
      aggregateGamingVoiceStatus({ active: false, error: null, peerStates: {} }),
      'idle',
    );
    assert.equal(
      aggregateGamingVoiceStatus({ active: true, error: null, peerStates: {}, isOnline: false }),
      'reconnecting',
    );
    assert.equal(
      aggregateGamingVoiceStatus({
        active: true,
        error: null,
        peerStates: { peer1: 'checking' },
      }),
      'connecting',
    );
    assert.equal(
      aggregateGamingVoiceStatus({
        active: true,
        error: null,
        peerStates: { peer1: 'connected' },
      }),
      'connected',
    );
    assert.equal(
      aggregateGamingVoiceStatus({
        active: true,
        error: null,
        peerStates: { peer1: 'disconnected' },
      }),
      'reconnecting',
    );

    assert.ok(formatMicrophoneError({ name: 'NotAllowedError' }).toLowerCase().includes('permission'));
    assert.ok(formatMicrophoneError({ name: 'NotFoundError' }).toLowerCase().includes('microphone'));

    const voiceSrc = readFileSync(join(process.cwd(), 'src/services/gamingVoiceService.ts'), 'utf8');
    assert.equal(voiceSrc.includes('COLLECTIONS.DIRECT_CALLS'), false);
    assert.equal(voiceSrc.includes('COLLECTIONS.CALL'), false);
    assert.equal(voiceSrc.includes('MediaRecorder'), false);
    assert.ok(voiceSrc.includes('COLLECTIONS.VOICE_SIGNALS'));
    assert.ok(voiceSrc.includes('getRtcConfiguration'));
  });

  it('5. Enforces Zero-Trust Firestore security rules and blueprint coverage for all Gaming World collections', () => {
    const root = process.cwd();
    const rules = readFileSync(join(root, 'firestore.rules'), 'utf8');
    const blueprint = JSON.parse(readFileSync(join(root, 'firebase-blueprint.json'), 'utf8'));

    assert.ok(rules.includes('function isValidGamingRoom(data)'));
    assert.ok(rules.includes('function isValidGamingRoomPlayer(data, uid)'));
    assert.ok(rules.includes('function isValidGamingRoomState(data, roomId)'));
    assert.ok(rules.includes('function isValidGamingInvite(data)'));
    assert.ok(rules.includes('match /gamingRooms/{roomId}'));
    assert.ok(rules.includes('match /voiceSignals/{signalId}'));
    assert.ok(rules.includes('match /gamingInvites/{inviteId}'));
    assert.ok(rules.includes('isAcceptedFriend(incoming().toUid, request.auth.uid)'));

    assert.ok(blueprint.entities.GamingRoom);
    assert.ok(blueprint.entities.GamingRoomPlayer);
    assert.ok(blueprint.entities.GamingRoomState);
    assert.ok(blueprint.entities.GamingInvite);
    assert.ok(blueprint.firestore['/gamingRooms/{roomId}']);
    assert.ok(blueprint.firestore['/gamingRooms/{roomId}/players/{uid}']);
    assert.ok(blueprint.firestore['/gamingRooms/{roomId}/voiceSignals/{signalId}']);
    assert.ok(blueprint.firestore['/gamingRooms/{roomId}/state/{stateId}']);
    assert.ok(blueprint.firestore['/gamingInvites/{inviteId}']);
  });
});
