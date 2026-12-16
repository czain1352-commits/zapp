import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { DEFAULT_REALITY_SETTINGS, RealitySettings } from '../../features/reality/realityTypes';
import { SharedWorldSession } from '../../models/types';
import {
  applySharedWorldToRealitySettings,
  buildSharedWorldEndPayload,
  buildSharedWorldInvitePayload,
  buildSharedWorldLeavePayload,
  buildSharedWorldRespondPayload,
  buildSharedWorldStartPayload,
  clampSharedWorldSelection,
  getSharedWorldDocPath,
  getSharedWorldLabel,
  getSharedWorldParticipantSummary,
  isUserInvitedToSharedWorld,
  isUserJoinedInSharedWorld,
  restoreNormalRealitySettings,
  shouldAutoSyncSharedWorld,
} from '../sharedWorldService';

describe('Zapp Reality Call — Phase 5 (Shared Virtual World Calling)', () => {
  it('1. Sanitizes and bounds Shared World environment payloads without transferring heavy assets', () => {
    const clean = clampSharedWorldSelection({
      environmentKind: 'world3d',
      world3dId: 'world3d_paris_evening',
      presetId: 'paris_eiffel_twilight',
      world3dCamera: { yaw: 215, pitch: 99, zoom: 5 },
      bgBrightness: 300,
      naturalLighting: -20,
    });

    assert.equal(clean.environmentKind, 'world3d');
    assert.equal(clean.world3dId, 'world3d_paris_evening');
    assert.equal(clean.presetId, 'paris_eiffel_twilight');
    assert.equal(clean.world3dCamera.yaw, -145);
    assert.equal(clean.world3dCamera.pitch, 38);
    assert.equal(clean.world3dCamera.zoom, 1.65);
    assert.equal(clean.bgBrightness, 150);
    assert.equal(clean.naturalLighting, 0);

    const payload = buildSharedWorldStartPayload({
      myUid: 'alice',
      inviteTargetUids: ['bob', 'alice', 'bob', 'charlie'],
      selection: clean,
      existingSession: null,
    });

    // Payload is compact JSON (~300B) with zero uploaded images or 3D textures
    const serialized = JSON.stringify(payload);
    assert.ok(serialized.length < 700, `Unexpected heavy payload size: ${serialized.length}`);
    assert.equal('customImageDataUrl' in payload, false);
    assert.equal(payload.hostUid, 'alice');
    assert.equal(payload.status, 'active');
    assert.deepEqual(payload.pendingInviteTargetUids, ['bob', 'charlie']);
    assert.deepEqual(payload.participantStates, {
      alice: 'joined',
      bob: 'invited',
      charlie: 'invited',
    });
  });

  it('2. Supports Accept / Decline invitation workflow and late-joining group participants', () => {
    const start = buildSharedWorldStartPayload({
      myUid: 'alice',
      inviteTargetUids: ['bob'],
      selection: clampSharedWorldSelection({
        environmentKind: 'world3d',
        world3dId: 'world3d_tropical_forest',
      }),
      existingSession: null,
    });

    const session: SharedWorldSession = {
      id: 'session',
      ...start,
    };

    assert.equal(isUserJoinedInSharedWorld(session, 'alice'), true);
    assert.equal(isUserInvitedToSharedWorld(session, 'bob', true), true);
    // Late joiner 'dave' who enters an active room call sees join invitation automatically
    assert.equal(isUserInvitedToSharedWorld(session, 'dave', true), true);
    assert.equal(isUserInvitedToSharedWorld(session, 'dave', false), false);

    // Bob accepts
    const acceptPatch = buildSharedWorldRespondPayload({
      myUid: 'bob',
      decision: 'accept',
      existingSession: session,
    });
    const acceptedSession: SharedWorldSession = { ...session, ...acceptPatch };
    assert.equal(isUserJoinedInSharedWorld(acceptedSession, 'bob'), true);
    assert.equal(isUserInvitedToSharedWorld(acceptedSession, 'bob', true), false);

    // Dave declines
    const declinePatch = buildSharedWorldRespondPayload({
      myUid: 'dave',
      decision: 'decline',
      existingSession: acceptedSession,
    });
    const afterDecline: SharedWorldSession = { ...acceptedSession, ...declinePatch };
    assert.equal(isUserJoinedInSharedWorld(afterDecline, 'dave'), false);
    assert.equal(isUserInvitedToSharedWorld(afterDecline, 'dave', true), false);
    assert.equal(afterDecline.participantStates.dave, 'declined');
  });

  it('3. Synchronizes environment changes seamlessly and preserves local device quality/AR/vlog settings', () => {
    const start = buildSharedWorldStartPayload({
      myUid: 'alice',
      inviteTargetUids: ['bob'],
      selection: clampSharedWorldSelection({
        environmentKind: 'world3d',
        world3dId: 'world3d_dubai_skyline',
        bgBrightness: 115,
        naturalLighting: 70,
        world3dCamera: { yaw: 12, pitch: 8, zoom: 1.05 },
      }),
      existingSession: null,
    });
    const session: SharedWorldSession = {
      id: 'session',
      ...start,
      participantStates: { alice: 'joined', bob: 'joined' },
    };

    // Bob has custom local quality='low', vlog enabled, and AR lights enabled
    const bobLocal: RealitySettings = {
      ...DEFAULT_REALITY_SETTINGS,
      mode: 'normal',
      quality: 'low',
      vlog: { enabled: true, smoothMovement: true, sensitivity: 95 },
      ar: {
        ...DEFAULT_REALITY_SETTINGS.ar,
        intensity: 80,
      },
    };

    assert.equal(shouldAutoSyncSharedWorld(session, 'bob', bobLocal), true);
    const syncedBob = applySharedWorldToRealitySettings(session, bobLocal);

    assert.equal(syncedBob.mode, 'world3d');
    assert.equal(syncedBob.world3dId, 'world3d_dubai_skyline');
    assert.equal(syncedBob.bgBrightness, 115);
    assert.equal(syncedBob.naturalLighting, 70);
    // Preserved local device settings
    assert.equal(syncedBob.quality, 'low');
    assert.equal(syncedBob.vlog.enabled, true);
    assert.equal(syncedBob.vlog.sensitivity, 95);
    // Once synced, shouldAutoSyncSharedWorld returns false to prevent feedback loops
    assert.equal(shouldAutoSyncSharedWorld(session, 'bob', syncedBob), false);

    // Host changes world -> joined peer bob stays joined & detects new sync
    const changed = buildSharedWorldStartPayload({
      myUid: 'alice',
      inviteTargetUids: ['bob'],
      selection: clampSharedWorldSelection({
        environmentKind: 'animated',
        presetId: 'beaches_sunset_shore',
        bgBrightness: 105,
        naturalLighting: 60,
      }),
      existingSession: session,
    });
    const changedSession: SharedWorldSession = { ...session, ...changed };
    assert.equal(changedSession.participantStates.bob, 'joined');
    assert.equal(changedSession.revision, 2);
    assert.equal(shouldAutoSyncSharedWorld(changedSession, 'bob', syncedBob), true);
  });

  it('4. Handles Leave Shared World, Invite Friend, Rejoin, and Return to Normal Call cleanly', () => {
    const start = buildSharedWorldStartPayload({
      myUid: 'alice',
      inviteTargetUids: ['bob'],
      selection: clampSharedWorldSelection({
        environmentKind: 'world3d',
        world3dId: 'world3d_space_environment',
      }),
      existingSession: null,
    });
    const session: SharedWorldSession = {
      id: 'session',
      ...start,
      participantStates: { alice: 'joined', bob: 'declined' },
    };

    // Invite Friend re-invites Bob after declining
    const reinvite = buildSharedWorldInvitePayload({
      myUid: 'alice',
      peerUids: ['bob', 'charlie'],
      existingSession: session,
    });
    assert.equal(reinvite.participantStates.bob, 'invited');
    assert.equal(reinvite.participantStates.charlie, 'invited');
    assert.equal(reinvite.participantStates.alice, 'joined');

    // Leave Shared World keeps session alive for peers while restoring normal view locally
    const sessionBoth: SharedWorldSession = {
      ...session,
      ...reinvite,
      participantStates: { alice: 'joined', bob: 'joined' },
    };
    const bobLeft = buildSharedWorldLeavePayload({
      myUid: 'bob',
      existingSession: sessionBoth,
    });
    assert.equal(bobLeft.participantStates.bob, 'left');
    assert.equal(bobLeft.participantStates.alice, 'joined');

    const reverted = restoreNormalRealitySettings({
      ...DEFAULT_REALITY_SETTINGS,
      mode: 'world3d',
      world3dId: 'world3d_space_environment',
    });
    assert.equal(reverted.mode, 'normal');

    // Return to Normal Call ends session cleanly for call
    const ended = buildSharedWorldEndPayload({
      myUid: 'alice',
      existingSession: { ...sessionBoth, ...bobLeft },
    });
    assert.equal(ended.status, 'ended');
    assert.equal(ended.participantStates.alice, 'left');

    const summary = getSharedWorldParticipantSummary(
      { ...sessionBoth, ...bobLeft },
      ['alice', 'bob', 'dave'],
    );
    assert.deepEqual(summary, [
      { uid: 'alice', status: 'joined' },
      { uid: 'bob', status: 'left' },
      { uid: 'dave', status: 'normal' },
    ]);

    const label = getSharedWorldLabel(session);
    assert.equal(label.title, 'Space Environment');
    assert.equal(
      getSharedWorldDocPath({ kind: 'direct', id: 'dc_123' }),
      'directCalls/dc_123/sharedWorld/session',
    );
    assert.equal(
      getSharedWorldDocPath({ kind: 'room', id: 'room_abc' }),
      'rooms/room_abc/sharedWorld/session',
    );
  });

  it('5. Enforces server-side Firestore security rules & blueprint parity with zero media capture', () => {
    const rules = readFileSync(join(process.cwd(), 'firestore.rules'), 'utf8');
    const blueprint = readFileSync(join(process.cwd(), 'firebase-blueprint.json'), 'utf8');
    const sharedWorldSrc = readFileSync(
      join(process.cwd(), 'src/services/sharedWorldService.ts'),
      'utf8',
    );

    assert.ok(rules.includes('function isValidSharedWorldSession(data)'));
    assert.ok(rules.includes('match /sharedWorld/{sessionId}'));
    assert.ok(rules.includes('isDirectCallMember(callId)'));
    assert.ok(rules.includes('isRoomMember(roomId)'));
    assert.ok(rules.includes('isNotBlockedByRoomAdmin(roomId)'));

    assert.ok(blueprint.includes('"SharedWorldSession"'));
    assert.ok(blueprint.includes('/directCalls/{callId}/sharedWorld/{sessionId}'));
    assert.ok(blueprint.includes('/rooms/{roomId}/sharedWorld/{sessionId}'));

    assert.equal(sharedWorldSrc.includes('MediaRecorder'), false);
    assert.equal(sharedWorldSrc.includes('firebase/storage'), false);
    assert.equal(sharedWorldSrc.includes('uploadBytes'), false);
  });
});
