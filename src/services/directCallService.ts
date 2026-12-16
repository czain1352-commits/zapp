import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  Unsubscribe,
} from 'firebase/firestore';
import { COLLECTIONS } from '../core/constants';
import { db, handleFirestoreError, OperationType } from '../core/firebase';
import {
  CallEncryptionInfo,
  CallHistoryMeta,
  CallKind,
  DirectCall,
  DirectCallStatus,
} from '../models/types';
import {
  applyAdaptiveVideoQuality,
  assertEncryptedSdp,
  CallConnectionState,
  deriveCallSafetyCode,
  evaluateNetworkQualityTier,
  extractSdpDtlsFingerprint,
  getRtcConfiguration,
  hasTurnConfigured,
  inspectPeerEncryptionStats,
  isRelayIceCandidate,
  stopStreamTracks,
  VideoQualityTier,
} from './rtcConfig';

export function subscribeMyDirectCalls(
  myUid: string,
  onData: (calls: DirectCall[]) => void,
): Unsubscribe {
  const path = COLLECTIONS.DIRECT_CALLS;
  const q = query(
    collection(db, COLLECTIONS.DIRECT_CALLS),
    where('members', 'array-contains', myUid),
    limit(20),
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<DirectCall, 'id'>),
      }));
      list.sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
      onData(list);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path),
  );
}

export async function initiateDirectCall(params: {
  chatId: string;
  callerUid: string;
  calleeUid: string;
  callType: CallKind;
}): Promise<DirectCall> {
  const callId = `dc_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const members =
    params.callerUid < params.calleeUid
      ? [params.callerUid, params.calleeUid]
      : [params.calleeUid, params.callerUid];

  const payload = {
    chatId: params.chatId,
    callerUid: params.callerUid,
    calleeUid: params.calleeUid,
    members,
    callType: params.callType,
    status: 'ringing' as DirectCallStatus,
    callerMuted: false,
    calleeMuted: false,
    callerVideo: params.callType === 'video',
    calleeVideo: false,
    durationSec: 0,
    endedByUid: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, COLLECTIONS.DIRECT_CALLS, callId), payload);
    return {
      id: callId,
      chatId: params.chatId,
      callerUid: params.callerUid,
      calleeUid: params.calleeUid,
      members,
      callType: params.callType,
      status: 'ringing',
      callerMuted: false,
      calleeMuted: false,
      callerVideo: params.callType === 'video',
      calleeVideo: false,
      durationSec: 0,
      endedByUid: '',
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `${COLLECTIONS.DIRECT_CALLS}/${callId}`);
  }
}

export async function updateDirectCallStatus(
  callId: string,
  patch: Partial<
    Pick<
      DirectCall,
      | 'status'
      | 'callerMuted'
      | 'calleeMuted'
      | 'callerVideo'
      | 'calleeVideo'
      | 'durationSec'
      | 'endedByUid'
    >
  >,
): Promise<void> {
  try {
    await updateDoc(doc(db, COLLECTIONS.DIRECT_CALLS, callId), {
      ...patch,
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Ignore if call already reached a terminal locked state
  }
}

function formatCallSummaryLabel(meta: CallHistoryMeta): string {
  const kind = meta.callType === 'video' ? 'Video call' : 'Voice call';
  if (meta.status === 'missed') return `Missed ${kind.toLowerCase()}`;
  if (meta.status === 'declined') return `${kind} declined`;
  if (meta.status === 'busy') return `${kind} · Busy`;
  if (meta.status === 'failed') return `${kind} failed`;
  const mins = Math.floor(meta.durationSec / 60);
  const secs = meta.durationSec % 60;
  const dur = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  return `${kind} · ${dur}`;
}

export async function recordDirectCallHistory(params: {
  callId: string;
  chatId: string;
  senderUid: string;
  meta: CallHistoryMeta;
}): Promise<void> {
  const msgId = `call_${params.callId}`;
  const msgRef = doc(db, COLLECTIONS.CHATS, params.chatId, COLLECTIONS.MESSAGES, msgId);
  try {
    const existing = await getDoc(msgRef);
    if (existing.exists()) return;

    const summary = formatCallSummaryLabel(params.meta);
    const batch = writeBatch(db);
    const now = serverTimestamp();

    batch.set(msgRef, {
      text: summary,
      senderUid: params.senderUid,
      time: now,
      seenBy: [params.senderUid],
      reactions: {},
      deleted: false,
      messageType: 'call',
      callMeta: params.meta,
    });

    batch.update(doc(db, COLLECTIONS.CHATS, params.chatId), {
      lastMessage: `${params.meta.callType === 'video' ? '📹' : '📞'} ${summary}`,
      lastTime: now,
    });

    await batch.commit();
  } catch {
    // Non-fatal if chat log already exists or permission check fails on cleanup
  }
}

export interface DirectCallControllerCallbacks {
  onLocalStream?: (stream: MediaStream | null) => void;
  onRemoteStream?: (stream: MediaStream | null) => void;
  onRawVideoTrackChange?: (track: MediaStreamTrack | null) => void;
  onConnectionState?: (state: CallConnectionState) => void;
  onQualityChange?: (tier: VideoQualityTier) => void;
  onEncryptionInfo?: (info: CallEncryptionInfo) => void;
  onPermissionRevoked?: (kind: 'mic' | 'cam') => void;
  onError?: (message: string) => void;
}

/**
 * Full-duplex WebRTC peer-to-peer Voice & HD Video call engine for 1-to-1 friend calls.
 * Enforces DTLS-SRTP verification, TURN relay-only IP protection when configured,
 * strict camera-off-until-opted-in privacy, hardware track shutdown, and permission revocation handling.
 */
export class DirectCallController {
  readonly callId: string;
  readonly myUid: string;
  readonly peerUid: string;
  readonly isCaller: boolean;
  readonly callType: CallKind;
  readonly startWithVideo: boolean;
  readonly relayOnly: boolean;

  private pc: RTCPeerConnection | null = null;
  private localStream: MediaStream | null = null;
  private rawVideoTrack: MediaStreamTrack | null = null;
  private remoteStream: MediaStream = new MediaStream();
  private unsubSignals: Unsubscribe | null = null;
  private processedSignals = new Set<string>();
  private pendingCandidates: RTCIceCandidateInit[] = [];
  private facingMode: 'user' | 'environment' = 'user';
  private qualityTier: VideoQualityTier = 'hd';
  private statsTimer: ReturnType<typeof setInterval> | null = null;
  private active = false;
  private makingOffer = false;
  private onlineHandler: (() => void) | null = null;
  private localFingerprint = '';
  private remoteFingerprint = '';
  private safetyCode = '';
  private permissionCleanups: (() => void)[] = [];
  private callbacks: DirectCallControllerCallbacks;

  constructor(params: {
    callId: string;
    myUid: string;
    peerUid: string;
    isCaller: boolean;
    callType: CallKind;
    startWithVideo?: boolean;
    relayOnly?: boolean;
    callbacks?: DirectCallControllerCallbacks;
  }) {
    this.callId = params.callId;
    this.myUid = params.myUid;
    this.peerUid = params.peerUid;
    this.isCaller = params.isCaller;
    this.callType = params.callType;
    this.startWithVideo = Boolean(params.startWithVideo);
    this.relayOnly = Boolean(params.relayOnly && hasTurnConfigured());
    this.callbacks = params.callbacks || {};
  }

  private watchTrackRevocation(track: MediaStreamTrack, kind: 'mic' | 'cam'): void {
    track.onended = () => {
      if (!this.active) return;
      this.callbacks.onPermissionRevoked?.(kind);
      if (kind === 'mic') {
        this.callbacks.onError?.('Microphone access ended or was revoked by your browser.');
      } else {
        this.callbacks.onError?.('Camera stopped or permission was revoked.');
      }
    };
  }

  private watchBrowserPermissions(): void {
    if (typeof navigator === 'undefined' || !navigator.permissions?.query) return;
    (['microphone', 'camera'] as const).forEach((permName) => {
      void navigator.permissions
        .query({ name: permName as PermissionName })
        .then((status) => {
          const onChange = () => {
            if (!this.active) return;
            if (status.state === 'denied') {
              const kind = permName === 'microphone' ? 'mic' : 'cam';
              if (this.localStream) {
                const tracks =
                  kind === 'mic'
                    ? this.localStream.getAudioTracks()
                    : this.localStream.getVideoTracks();
                tracks.forEach((t) => {
                  t.stop();
                  this.localStream?.removeTrack(t);
                });
                this.callbacks.onLocalStream?.(new MediaStream(this.localStream.getTracks()));
              }
              this.callbacks.onPermissionRevoked?.(kind);
            }
          };
          status.addEventListener('change', onChange);
          this.permissionCleanups.push(() => status.removeEventListener('change', onChange));
        })
        .catch(() => {});
    });
  }

  async start(): Promise<{ micGranted: boolean; camGranted: boolean }> {
    this.active = true;
    this.callbacks.onConnectionState?.('connecting');
    this.watchBrowserPermissions();

    let micGranted = true;
    let camGranted = this.startWithVideo;

    try {
      this.localStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
        video: this.startWithVideo
          ? {
              facingMode: this.facingMode,
              width: { ideal: 1280, max: 1920 },
              height: { ideal: 720, max: 1080 },
              frameRate: { ideal: 30, max: 30 },
            }
          : false,
      });
      this.rawVideoTrack = this.localStream.getVideoTracks()[0] || null;
      this.localStream.getAudioTracks().forEach((t) => this.watchTrackRevocation(t, 'mic'));
      if (this.rawVideoTrack) {
        this.watchTrackRevocation(this.rawVideoTrack, 'cam');
      }
    } catch {
      if (this.startWithVideo) {
        camGranted = false;
        try {
          this.localStream = await navigator.mediaDevices.getUserMedia({
            audio: {
              echoCancellation: true,
              noiseSuppression: true,
              autoGainControl: true,
            },
            video: false,
          });
          this.localStream.getAudioTracks().forEach((t) => this.watchTrackRevocation(t, 'mic'));
          this.callbacks.onError?.('Camera unavailable — continuing with voice audio.');
        } catch {
          micGranted = false;
          this.callbacks.onError?.('Microphone permission denied. Enable mic access to talk.');
        }
      } else {
        micGranted = false;
        this.callbacks.onError?.('Microphone permission denied. Enable mic access to talk.');
      }
    }

    this.callbacks.onLocalStream?.(this.localStream);
    this.callbacks.onRawVideoTrackChange?.(this.rawVideoTrack);
    this.setupPeerConnection();

    // Subscribe to signals addressed to me inside this call
    const signalsQ = query(
      collection(db, COLLECTIONS.DIRECT_CALLS, this.callId, COLLECTIONS.SIGNALS),
      where('toUid', '==', this.myUid),
      limit(120),
    );

    this.unsubSignals = onSnapshot(
      signalsQ,
      (snap) => {
        if (!this.active) return;
        snap.docChanges().forEach((change) => {
          if (change.type !== 'added') return;
          if (this.processedSignals.has(change.doc.id)) return;
          this.processedSignals.add(change.doc.id);
          const data = change.doc.data() as {
            fromUid: string;
            toUid: string;
            type: 'offer' | 'answer' | 'candidate';
            payload: string;
          };
          // Reject any spoofed signal from an unexpected sender
          if (data.fromUid !== this.peerUid) return;
          void this.handleSignal(change.doc.id, data);
        });
      },
      () => {},
    );

    if (this.isCaller) {
      await this.createAndSendOffer();
    }

    this.onlineHandler = () => {
      if (this.active && this.pc && this.pc.iceConnectionState !== 'connected') {
        this.callbacks.onConnectionState?.('reconnecting');
        this.pc.restartIce();
        if (this.isCaller) {
          void this.createAndSendOffer(true);
        }
      }
    };
    window.addEventListener('online', this.onlineHandler);

    this.statsTimer = setInterval(() => {
      if (!this.active || !this.pc) return;
      void inspectPeerEncryptionStats(this.pc, this.safetyCode, this.relayOnly).then((enc) => {
        if (this.active) this.callbacks.onEncryptionInfo?.(enc);
      });
      if (this.callType === 'video') {
        void evaluateNetworkQualityTier(this.pc, this.qualityTier).then((nextTier) => {
          if (nextTier !== this.qualityTier && this.pc) {
            this.qualityTier = nextTier;
            this.callbacks.onQualityChange?.(nextTier);
            void applyAdaptiveVideoQuality(this.pc, nextTier);
          }
        });
      }
    }, 3000);

    return { micGranted, camGranted };
  }

  private setupPeerConnection(): void {
    const pc = new RTCPeerConnection(getRtcConfiguration({ relayOnly: this.relayOnly }));
    this.pc = pc;

    if (this.localStream) {
      this.localStream.getTracks().forEach((track) => {
        pc.addTrack(track, this.localStream!);
      });
    }

    pc.onicecandidate = (event) => {
      if (!event.candidate || !this.active) return;
      const candJson = event.candidate.toJSON();
      if (this.relayOnly && !isRelayIceCandidate(candJson)) {
        return;
      }
      void this.sendSignal('candidate', JSON.stringify(candJson));
    };

    pc.ontrack = (event) => {
      if (event.streams && event.streams[0]) {
        event.streams[0].getTracks().forEach((track) => {
          if (!this.remoteStream.getTracks().some((t) => t.id === track.id)) {
            this.remoteStream.addTrack(track);
          }
        });
      } else if (event.track) {
        if (!this.remoteStream.getTracks().some((t) => t.id === event.track.id)) {
          this.remoteStream.addTrack(event.track);
        }
      }
      const updated = new MediaStream(this.remoteStream.getTracks());
      this.remoteStream = updated;
      this.callbacks.onRemoteStream?.(updated);
    };

    pc.oniceconnectionstatechange = () => {
      if (!this.active) return;
      const st = pc.iceConnectionState;
      if (st === 'connected' || st === 'completed') {
        this.callbacks.onConnectionState?.('connected');
        void inspectPeerEncryptionStats(pc, this.safetyCode, this.relayOnly).then((enc) => {
          if (this.active) this.callbacks.onEncryptionInfo?.(enc);
        });
        if (this.callType === 'video') {
          void applyAdaptiveVideoQuality(pc, this.qualityTier);
        }
      } else if (st === 'disconnected') {
        this.callbacks.onConnectionState?.('reconnecting');
        pc.restartIce();
      } else if (st === 'failed') {
        this.callbacks.onConnectionState?.('reconnecting');
        pc.restartIce();
        if (this.isCaller) {
          void this.createAndSendOffer(true);
        }
      }
    };

    pc.onconnectionstatechange = () => {
      if (!this.active) return;
      if (pc.connectionState === 'connected') {
        this.callbacks.onConnectionState?.('connected');
        void inspectPeerEncryptionStats(pc, this.safetyCode, this.relayOnly).then((enc) => {
          if (this.active) this.callbacks.onEncryptionInfo?.(enc);
        });
      } else if (pc.connectionState === 'failed') {
        this.callbacks.onConnectionState?.('failed');
      }
    };
  }

  private async updateSafetyCode(): Promise<void> {
    if (!this.localFingerprint || !this.remoteFingerprint) return;
    this.safetyCode = await deriveCallSafetyCode(this.localFingerprint, this.remoteFingerprint);
    if (this.pc && this.active) {
      const info = await inspectPeerEncryptionStats(this.pc, this.safetyCode, this.relayOnly);
      if (this.active) this.callbacks.onEncryptionInfo?.(info);
    }
  }

  private async createAndSendOffer(iceRestart = false): Promise<void> {
    if (!this.pc || !this.active || this.makingOffer) return;
    try {
      this.makingOffer = true;
      const offer = await this.pc.createOffer({
        offerToReceiveAudio: true,
        offerToReceiveVideo: true,
        iceRestart,
      });
      this.localFingerprint = extractSdpDtlsFingerprint(offer.sdp) || this.localFingerprint;
      await this.pc.setLocalDescription(offer);
      await this.sendSignal('offer', JSON.stringify(offer));
      void this.updateSafetyCode();
    } catch {
      // Ignore transient signaling error
    } finally {
      this.makingOffer = false;
    }
  }

  private async sendSignal(type: 'offer' | 'answer' | 'candidate', payload: string): Promise<void> {
    if (!this.active) return;
    const sigRef = doc(collection(db, COLLECTIONS.DIRECT_CALLS, this.callId, COLLECTIONS.SIGNALS));
    try {
      await setDoc(sigRef, {
        fromUid: this.myUid,
        toUid: this.peerUid,
        type,
        payload: payload.slice(0, 16000),
        createdAt: serverTimestamp(),
      });
    } catch {
      // Call ended or cleaned up
    }
  }

  private async handleSignal(
    signalId: string,
    data: { fromUid: string; type: 'offer' | 'answer' | 'candidate'; payload: string },
  ): Promise<void> {
    if (!this.pc || !this.active) return;
    try {
      if (data.type === 'offer') {
        const offer = JSON.parse(data.payload) as RTCSessionDescriptionInit;
        this.remoteFingerprint = assertEncryptedSdp(offer.sdp);
        const polite = !this.isCaller;
        const offerCollision = this.makingOffer || this.pc.signalingState !== 'stable';
        if (offerCollision && !polite) {
          return;
        }
        await this.pc.setRemoteDescription(new RTCSessionDescription(offer));
        await this.flushPendingCandidates();
        const answer = await this.pc.createAnswer();
        this.localFingerprint = extractSdpDtlsFingerprint(answer.sdp) || this.localFingerprint;
        await this.pc.setLocalDescription(answer);
        await this.sendSignal('answer', JSON.stringify(answer));
        void this.updateSafetyCode();
      } else if (data.type === 'answer') {
        const answer = JSON.parse(data.payload) as RTCSessionDescriptionInit;
        this.remoteFingerprint = assertEncryptedSdp(answer.sdp);
        if (this.pc.signalingState === 'have-local-offer') {
          await this.pc.setRemoteDescription(new RTCSessionDescription(answer));
          await this.flushPendingCandidates();
          void this.updateSafetyCode();
        }
      } else if (data.type === 'candidate') {
        const candidate = JSON.parse(data.payload) as RTCIceCandidateInit;
        if (this.relayOnly && !isRelayIceCandidate(candidate)) {
          return;
        }
        if (this.pc.remoteDescription && this.pc.remoteDescription.type) {
          await this.pc.addIceCandidate(new RTCIceCandidate(candidate));
        } else {
          this.pendingCandidates.push(candidate);
        }
      }
    } catch (err) {
      if (err instanceof Error && err.message.includes('unencrypted')) {
        this.callbacks.onError?.('Security alert: Rejected unencrypted peer signaling.');
      }
    } finally {
      void deleteDoc(
        doc(db, COLLECTIONS.DIRECT_CALLS, this.callId, COLLECTIONS.SIGNALS, signalId),
      ).catch(() => {});
    }
  }

  private async flushPendingCandidates(): Promise<void> {
    if (!this.pc || this.pendingCandidates.length === 0) return;
    const queue = [...this.pendingCandidates];
    this.pendingCandidates = [];
    for (const c of queue) {
      try {
        await this.pc.addIceCandidate(new RTCIceCandidate(c));
      } catch {
        // Ignore stale candidate
      }
    }
  }

  setMuted(muted: boolean): void {
    if (this.localStream) {
      this.localStream.getAudioTracks().forEach((t) => {
        t.enabled = !muted;
      });
    }
  }

  async setVideoEnabled(enabled: boolean): Promise<boolean> {
    if (!this.localStream) {
      this.localStream = new MediaStream();
    }
    const existingVideo = this.localStream.getVideoTracks()[0];

    if (!enabled) {
      // Immediately stop hardware camera track so camera indicator LED turns off
      this.callbacks.onRawVideoTrackChange?.(null);
      if (this.rawVideoTrack) {
        this.rawVideoTrack.stop();
        this.rawVideoTrack = null;
      }
      if (existingVideo) {
        existingVideo.stop();
        this.localStream.removeTrack(existingVideo);
      }
      if (this.pc) {
        const videoSender = this.pc.getSenders().find((s) => s.track?.kind === 'video');
        if (videoSender) {
          try {
            await videoSender.replaceTrack(null);
          } catch {
            // Ignore sender replace errors on teardown
          }
        }
      }
      this.callbacks.onLocalStream?.(new MediaStream(this.localStream.getTracks()));
      return false;
    }

    if (this.rawVideoTrack && this.rawVideoTrack.readyState === 'live') {
      this.rawVideoTrack.enabled = true;
      this.callbacks.onRawVideoTrackChange?.(this.rawVideoTrack);
      this.callbacks.onLocalStream?.(new MediaStream(this.localStream.getTracks()));
      return true;
    }

    try {
      const camStream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: this.facingMode,
          width: { ideal: 1280, max: 1920 },
          height: { ideal: 720, max: 1080 },
          frameRate: { ideal: 30, max: 30 },
        },
      });
      const newTrack = camStream.getVideoTracks()[0];
      if (!newTrack) return false;
      this.watchTrackRevocation(newTrack, 'cam');

      if (existingVideo && existingVideo !== this.rawVideoTrack) {
        this.localStream.removeTrack(existingVideo);
        existingVideo.stop();
      }
      if (this.rawVideoTrack) {
        this.localStream.removeTrack(this.rawVideoTrack);
        this.rawVideoTrack.stop();
      }
      this.rawVideoTrack = newTrack;
      this.localStream.addTrack(newTrack);

      if (this.pc) {
        const videoSender = this.pc.getSenders().find((s) => s.track?.kind === 'video' || s.track === null);
        if (videoSender) {
          await videoSender.replaceTrack(newTrack);
        } else {
          this.pc.addTrack(newTrack, this.localStream);
          await this.createAndSendOffer();
        }
      }
      this.callbacks.onLocalStream?.(new MediaStream(this.localStream.getTracks()));
      this.callbacks.onRawVideoTrackChange?.(newTrack);
      return true;
    } catch {
      this.callbacks.onError?.('Could not access camera — check browser permissions.');
      return false;
    }
  }

  /**
   * Swaps the outgoing WebRTC video track between raw camera and Zapp Reality processed canvas
   * without interrupting the ongoing DTLS-SRTP call.
   */
  async setOutgoingVideoTrack(nextTrack: MediaStreamTrack | null): Promise<void> {
    if (!this.active || !this.localStream) return;
    const effectiveTrack = nextTrack || this.rawVideoTrack;
    const currentVideo = this.localStream.getVideoTracks()[0] || null;
    if (currentVideo === effectiveTrack) return;

    if (currentVideo) {
      this.localStream.removeTrack(currentVideo);
    }
    if (effectiveTrack && effectiveTrack.readyState === 'live') {
      this.localStream.addTrack(effectiveTrack);
    }

    if (this.pc) {
      const sender = this.pc
        .getSenders()
        .find((s) => s.track?.kind === 'video' || (s.track === null && effectiveTrack !== null));
      if (sender) {
        try {
          await sender.replaceTrack(effectiveTrack && effectiveTrack.readyState === 'live' ? effectiveTrack : null);
        } catch {
          // Ignore transient replace error
        }
      }
    }
    this.callbacks.onLocalStream?.(new MediaStream(this.localStream.getTracks()));
  }

  async switchCamera(): Promise<'user' | 'environment'> {
    this.facingMode = this.facingMode === 'user' ? 'environment' : 'user';
    if (!this.localStream) return this.facingMode;

    this.callbacks.onRawVideoTrackChange?.(null);
    const oldVideo = this.localStream.getVideoTracks()[0];
    if (oldVideo && oldVideo !== this.rawVideoTrack) {
      this.localStream.removeTrack(oldVideo);
    }
    if (this.rawVideoTrack) {
      this.rawVideoTrack.stop();
      this.localStream.removeTrack(this.rawVideoTrack);
      this.rawVideoTrack = null;
    }

    try {
      const nextStream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: this.facingMode,
          width: { ideal: 1280, max: 1920 },
          height: { ideal: 720, max: 1080 },
          frameRate: { ideal: 30, max: 30 },
        },
      });
      const nextTrack = nextStream.getVideoTracks()[0];
      if (nextTrack) {
        this.watchTrackRevocation(nextTrack, 'cam');
        this.rawVideoTrack = nextTrack;
        this.localStream.addTrack(nextTrack);
        if (this.pc) {
          const sender = this.pc.getSenders().find((s) => s.track?.kind === 'video' || s.track === null);
          if (sender) {
            await sender.replaceTrack(nextTrack);
          } else {
            this.pc.addTrack(nextTrack, this.localStream);
            await this.createAndSendOffer();
          }
        }
        this.callbacks.onRawVideoTrackChange?.(nextTrack);
      }
      this.callbacks.onLocalStream?.(new MediaStream(this.localStream.getTracks()));
    } catch {
      this.facingMode = this.facingMode === 'user' ? 'environment' : 'user';
      this.callbacks.onError?.('Secondary camera is not available on this device.');
    }
    return this.facingMode;
  }

  getFacingMode(): 'user' | 'environment' {
    return this.facingMode;
  }

  async destroy(): Promise<void> {
    this.active = false;
    this.callbacks.onRawVideoTrackChange?.(null);
    this.permissionCleanups.forEach((fn) => fn());
    this.permissionCleanups = [];

    if (this.statsTimer) {
      clearInterval(this.statsTimer);
      this.statsTimer = null;
    }
    if (this.onlineHandler) {
      window.removeEventListener('online', this.onlineHandler);
      this.onlineHandler = null;
    }
    if (this.unsubSignals) {
      this.unsubSignals();
      this.unsubSignals = null;
    }
    if (this.pc) {
      this.pc.getSenders().forEach((s) => s.track?.stop());
      this.pc.getReceivers().forEach((r) => r.track?.stop());
      this.pc.close();
      this.pc = null;
    }
    if (this.rawVideoTrack) {
      this.rawVideoTrack.stop();
      this.rawVideoTrack = null;
    }
    stopStreamTracks(this.localStream);
    this.localStream = null;
    stopStreamTracks(this.remoteStream);
    this.callbacks.onLocalStream?.(null);
    this.callbacks.onRemoteStream?.(null);
    this.callbacks.onConnectionState?.('closed');

    // Clean up our sent signals
    try {
      const old = await getDocs(
        query(
          collection(db, COLLECTIONS.DIRECT_CALLS, this.callId, COLLECTIONS.SIGNALS),
          where('fromUid', '==', this.myUid),
          limit(50),
        ),
      );
      await Promise.all(old.docs.map((d) => deleteDoc(d.ref).catch(() => {})));
    } catch {
      // Ignore cleanup errors
    }
  }
}
