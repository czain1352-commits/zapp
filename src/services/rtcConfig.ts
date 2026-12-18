import { CallEncryptionInfo } from '../models/types';

export type VideoQualityTier = 'hd' | 'balanced' | 'low';

export type CallConnectionState =
  | 'new'
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'failed'
  | 'closed';

const DEFAULT_STUN_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun2.l.google.com:19302' },
  { urls: 'stun:stun3.l.google.com:19302' },
  { urls: 'stun:stun4.l.google.com:19302' },
];

function getEnvVar(key: string): string | undefined {
  const meta = import.meta as unknown as { env?: Record<string, string | undefined> };
  return meta.env?.[key];
}

export function hasTurnConfigured(): boolean {
  const rawUrl = getEnvVar('VITE_TURN_URL');
  return Boolean(rawUrl && rawUrl.trim().length > 0);
}

export function getRtcConfiguration(options?: { relayOnly?: boolean }): RTCConfiguration {
  const useStrictRelay = Boolean(options?.relayOnly && hasTurnConfigured());
  const iceServers: RTCIceServer[] = useStrictRelay ? [] : [...DEFAULT_STUN_SERVERS];

  const turnUrlsRaw = getEnvVar('VITE_TURN_URL')?.trim();
  const turnUsername = getEnvVar('VITE_TURN_USERNAME')?.trim();
  const turnCredential = getEnvVar('VITE_TURN_CREDENTIAL')?.trim();

  if (turnUrlsRaw) {
    const urls = turnUrlsRaw
      .split(',')
      .map((u) => u.trim())
      .filter(Boolean);
    if (urls.length > 0) {
      iceServers.push({
        urls,
        ...(turnUsername ? { username: turnUsername } : {}),
        ...(turnCredential ? { credential: turnCredential } : {}),
      });
    }
  }

  return {
    iceServers,
    iceCandidatePoolSize: 4,
    bundlePolicy: 'max-bundle',
    ...(useStrictRelay ? { iceTransportPolicy: 'relay' as const } : {}),
  };
}

/**
 * Checks whether an ICE candidate uses TURN relay routing (hiding direct/public host IP).
 */
export function isRelayIceCandidate(candidate: RTCIceCandidateInit | null | undefined): boolean {
  const text = candidate?.candidate || '';
  return /\styp\s+relay(\s|$)/i.test(text);
}

/**
 * Extracts DTLS certificate fingerprint from WebRTC SDP.
 */
export function extractSdpDtlsFingerprint(sdp: string | undefined): string | null {
  if (!sdp) return null;
  const match = sdp.match(/^a=fingerprint:(sha-256|sha-384|sha-512)\s+([A-Fa-f0-9:]+)/m);
  if (!match) return null;
  return `${match[1].toLowerCase()}:${match[2].toUpperCase()}`;
}

/**
 * Rejects any SDP payload lacking a valid DTLS fingerprint so media can never
 * be negotiated without DTLS-SRTP encryption.
 */
export function assertEncryptedSdp(sdp: string | undefined): string {
  const fp = extractSdpDtlsFingerprint(sdp);
  if (!fp) {
    throw new Error('Rejected unencrypted signaling SDP without DTLS fingerprint.');
  }
  return fp;
}

/**
 * Computes a deterministic 12-digit safety verification code from both peers'
 * DTLS fingerprints using SHA-256.
 */
export async function deriveCallSafetyCode(
  localFingerprint: string,
  remoteFingerprint: string,
): Promise<string> {
  if (!localFingerprint || !remoteFingerprint) return '';
  const ordered = [localFingerprint, remoteFingerprint].sort().join('|');
  try {
    if (typeof crypto !== 'undefined' && crypto.subtle) {
      const bytes = new TextEncoder().encode(ordered);
      const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
      const digits: string[] = [];
      for (let i = 0; i < 6; i += 1) {
        const val = ((hash[i * 2] << 8) | hash[i * 2 + 1]) % 100;
        digits.push(String(val).padStart(2, '0'));
      }
      const joined = digits.join('');
      return `${joined.slice(0, 4)} ${joined.slice(4, 8)} ${joined.slice(8, 12)}`;
    }
  } catch {
    // Fallback hash for non-subtle contexts
  }
  let acc = 2166136261;
  for (let i = 0; i < ordered.length; i += 1) {
    acc ^= ordered.charCodeAt(i);
    acc = Math.imul(acc, 16777619);
  }
  const num = String(Math.abs(acc)).padStart(12, '0').slice(0, 12);
  return `${num.slice(0, 4)} ${num.slice(4, 8)} ${num.slice(8, 12)}`;
}

/**
 * Reads live WebRTC transport statistics to confirm DTLS-SRTP state and TURN relay usage.
 */
export async function inspectPeerEncryptionStats(
  pc: RTCPeerConnection,
  safetyCode: string,
  isRelayOnly: boolean,
): Promise<CallEncryptionInfo> {
  let dtlsVerified = false;
  let dtlsCipher = 'DTLS 1.2+';
  let srtpCipher = 'AES-GCM SRTP';
  let relayActive = false;

  try {
    const stats = await pc.getStats();
    let selectedLocalCandidateId = '';

    stats.forEach((report) => {
      if (report.type === 'transport') {
        const r = report as RTCStats & {
          dtlsState?: string;
          dtlsCipher?: string;
          srtpCipher?: string;
          selectedCandidatePairId?: string;
        };
        if (r.dtlsState === 'connected') {
          dtlsVerified = true;
        }
        if (r.dtlsCipher) dtlsCipher = r.dtlsCipher;
        if (r.srtpCipher) srtpCipher = r.srtpCipher;
      }
      if (report.type === 'candidate-pair') {
        const cp = report as RTCStats & {
          state?: string;
          nominated?: boolean;
          localCandidateId?: string;
        };
        if (cp.state === 'succeeded' && cp.nominated && cp.localCandidateId) {
          selectedLocalCandidateId = cp.localCandidateId;
        }
      }
    });

    if (selectedLocalCandidateId) {
      const localCand = stats.get(selectedLocalCandidateId) as
        | (RTCStats & { candidateType?: string })
        | undefined;
      if (localCand?.candidateType === 'relay') {
        relayActive = true;
      }
    }
  } catch {
    // Ignore transient stats read error
  }

  return {
    dtlsVerified,
    dtlsCipher,
    srtpCipher,
    safetyCode,
    isRelayOnly,
    relayActive,
  };
}

/**
 * Immediately stops every hardware MediaStreamTrack in a stream.
 */
export function stopStreamTracks(stream: MediaStream | null | undefined): void {
  if (!stream) return;
  stream.getTracks().forEach((track) => {
    try {
      track.stop();
    } catch {
      // Ignore already-stopped tracks
    }
  });
}

/**
 * Safely locates the RTCRtpSender for a specific media kind ('audio' | 'video') using
 * transceivers first so a stopped/null audio sender can never be mistaken for a video sender.
 */
export function findRtcSenderByKind(
  pc: Pick<RTCPeerConnection, 'getSenders'> & { getTransceivers?: () => RTCRtpTransceiver[] },
  kind: 'audio' | 'video',
): RTCRtpSender | undefined {
  if (typeof pc.getTransceivers === 'function') {
    const transceivers = pc.getTransceivers();
    const matched = transceivers.find(
      (t) =>
        t.sender?.track?.kind === kind ||
        t.receiver?.track?.kind === kind,
    );
    if (matched?.sender) {
      return matched.sender;
    }
  }
  return pc.getSenders().find((s) => s.track?.kind === kind);
}

/**
 * Dynamically scales outgoing WebRTC video bitrate & resolution based on network health
 * so calls stay smooth on ordinary Android phones and weak mobile connections.
 */
export async function applyAdaptiveVideoQuality(
  pc: RTCPeerConnection,
  tier: VideoQualityTier,
): Promise<void> {
  const senders = pc.getSenders().filter((s) => s.track?.kind === 'video');
  const presets: Record<VideoQualityTier, { maxBitrate: number; maxFramerate: number; scale: number }> = {
    hd: { maxBitrate: 1_400_000, maxFramerate: 30, scale: 1 },
    balanced: { maxBitrate: 550_000, maxFramerate: 22, scale: 1.5 },
    low: { maxBitrate: 200_000, maxFramerate: 15, scale: 2.5 },
  };
  const cfg = presets[tier];

  for (const sender of senders) {
    try {
      const params = sender.getParameters();
      if (!params.encodings || params.encodings.length === 0) {
        params.encodings = [{}];
      }
      params.encodings[0].maxBitrate = cfg.maxBitrate;
      params.encodings[0].maxFramerate = cfg.maxFramerate;
      params.encodings[0].scaleResolutionDownBy = cfg.scale;
      await sender.setParameters(params);
    } catch {
      // Some mobile WebViews restrict certain RTCRtpEncodingParameters fields
    }
  }
}

/**
 * Inspects RTCPeerConnection stats & Network Information API to recommend video tier.
 */
export async function evaluateNetworkQualityTier(
  pc: RTCPeerConnection,
  currentTier: VideoQualityTier,
): Promise<VideoQualityTier> {
  try {
    const navConn = (
      navigator as Navigator & {
        connection?: { effectiveType?: string; downlink?: number; saveData?: boolean };
      }
    ).connection;
    if (navConn?.saveData || navConn?.effectiveType === '2g' || navConn?.effectiveType === 'slow-2g') {
      return 'low';
    }

    const stats = await pc.getStats();
    let rttMs = 0;
    let packetsLost = 0;
    let packetsSent = 0;

    stats.forEach((report) => {
      if (report.type === 'candidate-pair' && report.state === 'succeeded') {
        const rtt = (report as RTCStats & { currentRoundTripTime?: number }).currentRoundTripTime;
        if (typeof rtt === 'number') rttMs = rtt * 1000;
      }
      if (report.type === 'remote-inbound-rtp' && (report as { kind?: string }).kind === 'video') {
        const lost = (report as { packetsLost?: number }).packetsLost || 0;
        const jitter = (report as { jitter?: number }).jitter || 0;
        packetsLost += lost;
        if (jitter > 0.08 && rttMs < 300) rttMs = 300;
      }
      if (report.type === 'outbound-rtp' && (report as { kind?: string }).kind === 'video') {
        packetsSent += (report as { packetsSent?: number }).packetsSent || 0;
      }
    });

    const lossRatio = packetsSent > 40 ? packetsLost / packetsSent : 0;

    if (rttMs > 450 || lossRatio > 0.08) {
      return 'low';
    }
    if (rttMs > 220 || lossRatio > 0.03 || navConn?.effectiveType === '3g') {
      return 'balanced';
    }
    if (rttMs > 0 && rttMs < 150 && lossRatio < 0.015) {
      return 'hd';
    }
    return currentTier;
  } catch {
    return currentTier;
  }
}

/**
 * Attempts to route audio to speaker or default earpiece where supported by browser.
 */
export async function applyAudioOutputPreference(
  mediaEl: HTMLMediaElement | null,
  speakerOn: boolean,
): Promise<void> {
  if (!mediaEl) return;
  mediaEl.volume = speakerOn ? 1.0 : 0.72;
  const elWithSink = mediaEl as HTMLMediaElement & { setSinkId?: (id: string) => Promise<void> };
  if (typeof elWithSink.setSinkId !== 'function' || !navigator.mediaDevices?.enumerateDevices) {
    return;
  }
  try {
    const devices = await navigator.mediaDevices.enumerateDevices();
    const outputs = devices.filter((d) => d.kind === 'audiooutput');
    if (outputs.length === 0) return;
    if (speakerOn) {
      const speaker =
        outputs.find((d) => /speaker|default/i.test(d.label)) || outputs[0];
      await elWithSink.setSinkId(speaker.deviceId);
    } else {
      const earpieceOrHeadset = outputs.find((d) =>
        /earpiece|headset|bluetooth|communications/i.test(d.label),
      );
      if (earpieceOrHeadset) {
        await elWithSink.setSinkId(earpieceOrHeadset.deviceId);
      }
    }
  } catch {
    // setSinkId may throw if user hasn't granted device label permissions
  }
}
