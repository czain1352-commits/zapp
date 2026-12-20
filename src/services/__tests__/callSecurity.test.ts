import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { CALL_LIMITS } from '../../core/constants';
import {
  assertEncryptedSdp,
  deriveCallSafetyCode,
  extractSdpDtlsFingerprint,
  getRtcConfiguration,
  isRelayIceCandidate,
  stopStreamTracks,
} from '../rtcConfig';
import {
  canJoinGroupCall,
  DEFAULT_CALL_PRIVACY,
  evaluateIncomingCallPolicy,
  evaluateOutgoingCallPolicy,
} from '../safetyService';

const SAMPLE_DTLS_OFFER_SDP = [
  'v=0',
  'o=- 123456 2 IN IP4 127.0.0.1',
  's=-',
  't=0 0',
  'm=audio 9 UDP/TLS/RTP/SAVPF 111',
  'a=fingerprint:sha-256 AB:CD:EF:01:23:45:67:89:AB:CD:EF:01:23:45:67:89:AB:CD:EF:01:23:45:67:89:AB:CD:EF:01:23:45:67:89',
  'a=setup:actpass',
].join('\r\n');

const SAMPLE_DTLS_ANSWER_SDP = [
  'v=0',
  'o=- 999888 2 IN IP4 127.0.0.1',
  's=-',
  't=0 0',
  'm=audio 9 UDP/TLS/RTP/SAVPF 111',
  'a=fingerprint:sha-256 11:22:33:44:55:66:77:88:99:00:AA:BB:CC:DD:EE:FF:11:22:33:44:55:66:77:88:99:00:AA:BB:CC:DD:EE:FF',
  'a=setup:active',
].join('\r\n');

describe('Zapp Voice & Video Call Security Layer', () => {
  it('1. Default privacy is Friends Only and rejects non-friends', () => {
    assert.equal(DEFAULT_CALL_PRIVACY.callPrivacy, 'friends');
    assert.equal(DEFAULT_CALL_PRIVACY.silenceUnknownCallers, true);

    const nonFriendResult = evaluateIncomingCallPolicy({
      callerUid: 'stranger_uid',
      calleeUid: 'user_a',
      privacy: DEFAULT_CALL_PRIVACY,
      blockedUids: new Set(),
      friendUids: new Set(['friend_uid']),
    });
    assert.equal(nonFriendResult.allowed, false);
    assert.equal(nonFriendResult.rejectReason, 'non_friend');

    const friendResult = evaluateIncomingCallPolicy({
      callerUid: 'friend_uid',
      calleeUid: 'user_a',
      privacy: DEFAULT_CALL_PRIVACY,
      blockedUids: new Set(),
      friendUids: new Set(['friend_uid']),
    });
    assert.equal(friendResult.allowed, true);
    assert.equal(friendResult.silenced, false);
  });

  it('2. Rejects unauthorized incoming calls when Nobody mode is enabled & silences unknown callers in Everyone mode', () => {
    const nobodyResult = evaluateIncomingCallPolicy({
      callerUid: 'friend_uid',
      calleeUid: 'user_a',
      privacy: { callPrivacy: 'nobody', silenceUnknownCallers: true, relayOnlyIce: false },
      blockedUids: new Set(),
      friendUids: new Set(['friend_uid']),
    });
    assert.equal(nobodyResult.allowed, false);
    assert.equal(nobodyResult.rejectReason, 'privacy_nobody');

    const unknownSilencedResult = evaluateIncomingCallPolicy({
      callerUid: 'stranger_uid',
      calleeUid: 'user_a',
      privacy: { callPrivacy: 'everyone', silenceUnknownCallers: true, relayOnlyIce: false },
      blockedUids: new Set(),
      friendUids: new Set(['friend_uid']),
    });
    assert.equal(unknownSilencedResult.allowed, true);
    assert.equal(unknownSilencedResult.silenced, true);
  });

  it('3. Blocks all incoming and outgoing calls from/to blocked users', () => {
    const blockedIncoming = evaluateIncomingCallPolicy({
      callerUid: 'blocked_uid',
      calleeUid: 'user_a',
      privacy: { callPrivacy: 'everyone', silenceUnknownCallers: false, relayOnlyIce: false },
      blockedUids: new Set(['blocked_uid']),
      friendUids: new Set(['blocked_uid']),
    });
    assert.equal(blockedIncoming.allowed, false);
    assert.equal(blockedIncoming.rejectReason, 'blocked');

    const blockedOutgoing = evaluateOutgoingCallPolicy({
      callerUid: 'user_a',
      calleeUid: 'blocked_uid',
      blockedUids: new Set(['blocked_uid']),
    });
    assert.equal(blockedOutgoing.allowed, false);
  });

  it('4. Rate-limits repeated unwanted call attempts within 60-second window', () => {
    const now = 1_700_000_000_000;
    const recent = Array.from({ length: CALL_LIMITS.MAX_REPEATED_ATTEMPTS }, (_, i) => now - i * 5000);
    const rateLimited = evaluateIncomingCallPolicy({
      callerUid: 'spammer_uid',
      calleeUid: 'user_a',
      privacy: { callPrivacy: 'everyone', silenceUnknownCallers: true, relayOnlyIce: false },
      blockedUids: new Set(),
      friendUids: new Set(),
      recentAttemptTimestamps: recent,
      nowMs: now,
    });
    assert.equal(rateLimited.allowed, false);
    assert.equal(rateLimited.rejectReason, 'rate_limited');
  });

  it('5. Rejects unauthorized group call joining and blocked hosts', () => {
    const nonMember = canJoinGroupCall({
      uid: 'intruder_uid',
      roomMembers: ['host_uid', 'member_1'],
      roomAdminUid: 'host_uid',
      blockedUids: new Set(),
    });
    assert.equal(nonMember.allowed, false);

    const blockedHost = canJoinGroupCall({
      uid: 'member_1',
      roomMembers: ['host_uid', 'member_1'],
      roomAdminUid: 'host_uid',
      blockedUids: new Set(['host_uid']),
    });
    assert.equal(blockedHost.allowed, false);

    const validMember = canJoinGroupCall({
      uid: 'member_1',
      roomMembers: ['host_uid', 'member_1'],
      roomAdminUid: 'host_uid',
      blockedUids: new Set(),
    });
    assert.equal(validMember.allowed, true);
  });

  it('6. Enforces DTLS-SRTP SDP fingerprints and derives symmetric 12-digit safety code', async () => {
    const plainSdp = 'v=0\r\nm=audio 9 RTP/AVP 0\r\n';
    assert.equal(extractSdpDtlsFingerprint(plainSdp), null);
    assert.throws(() => assertEncryptedSdp(plainSdp), /Rejected unencrypted signaling SDP/);

    const fpA = assertEncryptedSdp(SAMPLE_DTLS_OFFER_SDP);
    const fpB = assertEncryptedSdp(SAMPLE_DTLS_ANSWER_SDP);
    assert.ok(fpA.startsWith('sha-256:'));
    assert.ok(fpB.startsWith('sha-256:'));

    const codeAB = await deriveCallSafetyCode(fpA, fpB);
    const codeBA = await deriveCallSafetyCode(fpB, fpA);
    assert.match(codeAB, /^\d{4} \d{4} \d{4}$/);
    assert.equal(codeAB, codeBA);
  });

  it('7. Filters non-relay ICE candidates for IP privacy and validates RTC config', () => {
    assert.equal(
      isRelayIceCandidate({
        candidate: 'candidate:1 1 udp 2122260223 192.168.1.42 54321 typ host',
      }),
      false,
    );
    assert.equal(
      isRelayIceCandidate({
        candidate: 'candidate:2 1 udp 1686052607 203.0.113.5 54321 typ srflx raddr 192.168.1.42',
      }),
      false,
    );
    assert.equal(
      isRelayIceCandidate({
        candidate: 'candidate:3 1 udp 41885439 198.51.100.2 3478 typ relay raddr 203.0.113.5',
      }),
      true,
    );
    const cfg = getRtcConfiguration({ relayOnly: false });
    assert.ok(Array.isArray(cfg.iceServers) && cfg.iceServers.length > 0);
  });

  it('8. Stops all hardware media tracks cleanly on call termination or camera-off', () => {
    let audioStopped = 0;
    let videoStopped = 0;
    const mockStream = {
      getTracks: () => [
        { stop: () => { audioStopped += 1; } },
        { stop: () => { videoStopped += 1; } },
      ],
    } as unknown as MediaStream;

    stopStreamTracks(mockStream);
    assert.equal(audioStopped, 1);
    assert.equal(videoStopped, 1);
  });

  it('9. Firestore security rules enforce privacy, blocked isolation, and anti-cross-user access', () => {
    const rules = readFileSync(join(process.cwd(), 'firestore.rules'), 'utf8');
    // Private call preferences & blocked lists locked to owner
    assert.match(rules, /match \/privacy\/\{docId\}[\s\S]*allow get:\s*if isOwner\(userId\)/);
    assert.match(rules, /match \/blocked\/\{blockedUid\}[\s\S]*allow get:\s*if isOwner\(userId\)/);
    // Direct calls require calleeAllowsCall + !isBlockedEither + isChatMember
    assert.match(rules, /match \/directCalls\/\{callId\}[\s\S]*calleeAllowsCall/);
    assert.match(rules, /match \/directCalls\/\{callId\}[\s\S]*!isBlockedEither/);
    // Group calls verify membership + not blocked by admin
    assert.match(rules, /match \/call\/\{uid\}[\s\S]*isRoomMember\(roomId\)[\s\S]*isNotBlockedByRoomAdmin\(roomId\)/);
    // Reports are reporter-only readable (or admin), admin-only updatable, and never deletable
    assert.match(rules, /match \/reports\/\{reportId\}[\s\S]*allow update:\s*if isAdmin\(\)/);
    assert.match(rules, /match \/reports\/\{reportId\}[\s\S]*allow delete:\s*if false/);
  });

  it('10. Call recording protection: zero MediaRecorder or call media uploads in app source', () => {
    const directSvc = readFileSync(join(process.cwd(), 'src/services/directCallService.ts'), 'utf8');
    const groupSvc = readFileSync(join(process.cwd(), 'src/services/callService.ts'), 'utf8');
    assert.equal(/MediaRecorder/i.test(directSvc), false);
    assert.equal(/MediaRecorder/i.test(groupSvc), false);
    assert.equal(/firebase\/storage/i.test(directSvc), false);
    assert.equal(/firebase\/storage/i.test(groupSvc), false);
  });
});
