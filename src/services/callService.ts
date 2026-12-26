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
  Unsubscribe,
} from 'firebase/firestore';
import { CALL_LIMITS, COLLECTIONS } from '../core/constants';
import { db, handleFirestoreError, OperationType } from '../core/firebase';
import { CallKind, CallParticipant, HangoutRoom } from '../models/types';
import {
  applyAdaptiveVideoQuality,
  assertEncryptedSdp,
  evaluateNetworkQualityTier,
  findRtcSenderByKind,
  getRtcConfiguration,
  hasTurnConfigured,
  isRelayIceCandidate,
  stopStreamTracks,
  VideoQualityTier,
} from './rtcConfig';
import {
  acquireAudioStreamWithFallback,
  acquireCallMedia,
  acquireCameraStreamWithFallback,
  attachMediaStreamToAudio,
  classifyMediaError,
} from './mediaPermissions';

export function subscribeCallParticipants(
  roomId: string,
  onData: (participants: CallParticipant[]) => void,
): Unsubscribe {
  const path = `${COLLECTIONS.ROOMS}/${roomId}/${COLLECTIONS.CALL}`;
  const q = query(collection(db, COLLECTIONS.ROOMS, roomId, COLLECTIONS.CALL), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => d.data() as CallParticipant));
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path),
  );
}

export interface GroupCallCallbacks {
  onLocalStream?: (stream: MediaStream | null) => void;
  onRemoteStreams?: (streams: Record<string, MediaStream>) => void;
  onRawVideoTrackChange?: (track: MediaStreamTrack | null) => void;
  onUnauthorized?: (reason: string) => void;
  onError?: (msg: string) => void;
}

/**
 * Hardened WebRTC mesh Voice & Video group call controller using Firestore signalling.
 * Enforces room membership validation before joining and continuously while connected,
 * rejects blocked peers, verifies DTLS SDP fingerprints, stops hardware camera tracks immediately
 * when disabled, and supports TURN relay-only IP hiding when configured.
 */
export class VoiceCallManager {
  private roomId: string;
  private myUid: string;
  private localStream: MediaStream | null = null;
  private rawVideoTrack: MediaStreamTrack | null = null;
  private peers = new Map<string, RTCPeerConnection>();
  private remoteStreams = new Map<string, MediaStream>();
  private audioElements = new Map<string, HTMLAudioElement>();
  private pendingCandidates = new Map<string, RTCIceCandidateInit[]>();
  private authorizedMembers = new Set<string>();
  private blockedUids: Set<string>;
  private relayOnly: boolean;
  private unsubCall: Unsubscribe | null = null;
  private unsubSignals: Unsubscribe | null = null;
  private unsubRoom: Unsubscribe | null = null;
  private processedSignals = new Set<string>();
  private audioCtx: AudioContext | null = null;
  private speakingRaf: number | null = null;
  private statsTimer: ReturnType<typeof setInterval> | null = null;
  private makingOfferPeers = new Set<string>();
  private lastSpeaking = false;
  private isMuted = false;
  private videoEnabled = false;
  private callMode: CallKind = 'voice';
  private facingMode: 'user' | 'environment' = 'user';
  private active = false;
  private speakerOn = true;
  private callbacks: GroupCallCallbacks;

  constructor(
    roomId: string,
    myUid: string,
    callbacks?: GroupCallCallbacks,
    securityOptions?: { relayOnly?: boolean; blockedUids?: Set<string> },
  ) {
    this.roomId = roomId;
    this.myUid = myUid;
    this.callbacks = callbacks || {};
    this.relayOnly = Boolean(securityOptions?.relayOnly && hasTurnConfigured());
    this.blockedUids = new Set(securityOptions?.blockedUids || []);
  }

  updateBlockedUids(nextBlocked: Set<string>): void {
    this.blockedUids = new Set(nextBlocked);
    for (const uid of this.blockedUids) {
      if (this.peers.has(uid)) {
        this.closePeer(uid);
      }
    }
  }

  async join(options?: {
    video?: boolean;
  }): Promise<{
    micGranted: boolean;
    camGranted: boolean;
    limitReached?: boolean;
    unauthorized?: boolean;
  }> {
    // 1. Validate room membership BEFORE accessing any hardware camera/microphone
    try {
      const roomSnap = await getDoc(doc(db, COLLECTIONS.ROOMS, this.roomId));
      if (!roomSnap.exists()) {
        return { micGranted: false, camGranted: false, unauthorized: true };
      }
      const roomData = roomSnap.data() as Omit<HangoutRoom, 'id'>;
      if (!Array.isArray(roomData.members) || !roomData.members.includes(this.myUid)) {
        return { micGranted: false, camGranted: false, unauthorized: true };
      }
      if (this.blockedUids.has(roomData.adminUid)) {
        return { micGranted: false, camGranted: false, unauthorized: true };
      }
      this.authorizedMembers = new Set(roomData.members);
    } catch {
      return { micGranted: false, camGranted: false, unauthorized: true };
    }

    const wantVideo = Boolean(options?.video);
    this.callMode = wantVideo ? 'video' : 'voice';

    // 2. Check active call participant limit
    try {
      const existingSnap = await getDocs(
        query(collection(db, COLLECTIONS.ROOMS, this.roomId, COLLECTIONS.CALL), limit(20)),
      );
      const others = existingSnap.docs.filter((d) => d.id !== this.myUid);
      if (others.length >= CALL_LIMITS.MAX_GROUP_CALL_PARTICIPANTS) {
        return { micGranted: false, camGranted: false, limitReached: true };
      }
    } catch {
      return { micGranted: false, camGranted: false, unauthorized: true };
    }

    this.active = true;
    let micGranted = true;
    let camGranted = wantVideo;

    const mediaResult = await acquireCallMedia({
      wantVideo,
      facingMode: this.facingMode,
      hdAudio: true,
      lowData: false,
    });
    if (!this.active) {
      stopStreamTracks(mediaResult.stream);
      return { micGranted: false, camGranted: false };
    }

    this.localStream = mediaResult.stream;
    micGranted = mediaResult.micGranted;
    camGranted = mediaResult.camGranted;

    if (this.localStream) {
      this.rawVideoTrack = this.localStream.getVideoTracks()[0] || null;
      this.videoEnabled = wantVideo && Boolean(this.rawVideoTrack);
      this.attachTrackRevocationListeners(this.localStream);
      this.startSpeakingMonitor(this.localStream);
    } else {
      this.rawVideoTrack = null;
      this.videoEnabled = false;
      this.isMuted = true;
    }

    if (mediaResult.error) {
      this.callbacks.onError?.(mediaResult.error.message);
    }

    this.callbacks.onLocalStream?.(this.localStream);
    this.callbacks.onRawVideoTrackChange?.(this.rawVideoTrack);

    const callDocRef = doc(db, COLLECTIONS.ROOMS, this.roomId, COLLECTIONS.CALL, this.myUid);
    try {
      await setDoc(callDocRef, {
        uid: this.myUid,
        joinedAt: serverTimestamp(),
        muted: this.isMuted,
        speaking: false,
        videoEnabled: this.videoEnabled,
        callMode: this.callMode,
      });
    } catch (error) {
      await this.leave();
      handleFirestoreError(
        error,
        OperationType.CREATE,
        `${COLLECTIONS.ROOMS}/${this.roomId}/${COLLECTIONS.CALL}/${this.myUid}`,
      );
    }

    // 3. Continuously recheck room membership so removed/revoked members lose call access immediately
    this.unsubRoom = onSnapshot(
      doc(db, COLLECTIONS.ROOMS, this.roomId),
      (snap) => {
        if (!this.active) return;
        if (!snap.exists()) {
          this.callbacks.onUnauthorized?.('This hangout room is no longer available.');
          void this.leave();
          return;
        }
        const roomData = snap.data() as Omit<HangoutRoom, 'id'>;
        const memberSet = new Set(roomData.members || []);
        this.authorizedMembers = memberSet;

        if (!memberSet.has(this.myUid) || this.blockedUids.has(roomData.adminUid)) {
          this.callbacks.onUnauthorized?.('Room membership changed — disconnected from group call.');
          void this.leave();
          return;
        }

        // Disconnect any peer whose room membership was revoked
        for (const [peerUid] of this.peers) {
          if (!memberSet.has(peerUid) || this.blockedUids.has(peerUid)) {
            this.closePeer(peerUid);
          }
        }
      },
      () => {},
    );

    // 4. Watch call participants to open/close WebRTC peer connections
    const callQuery = query(collection(db, COLLECTIONS.ROOMS, this.roomId, COLLECTIONS.CALL), limit(20));
    this.unsubCall = onSnapshot(
      callQuery,
      (snap) => {
        if (!this.active) return;
        const activeUids = new Set<string>();
        snap.docs.forEach((d) => {
          const p = d.data() as CallParticipant;
          if (
            p.uid !== this.myUid &&
            this.authorizedMembers.has(p.uid) &&
            !this.blockedUids.has(p.uid)
          ) {
            activeUids.add(p.uid);
            if (!this.peers.has(p.uid)) {
              const shouldOffer = this.myUid < p.uid;
              void this.createPeerConnection(p.uid, shouldOffer);
            }
          }
        });
        for (const [peerUid] of this.peers) {
          if (!activeUids.has(peerUid)) {
            this.closePeer(peerUid);
          }
        }
      },
      (error) =>
        handleFirestoreError(
          error,
          OperationType.LIST,
          `${COLLECTIONS.ROOMS}/${this.roomId}/${COLLECTIONS.CALL}`,
        ),
    );

    // 5. Watch incoming WebRTC signals addressed to me
    const signalsQuery = query(
      collection(db, COLLECTIONS.ROOMS, this.roomId, COLLECTIONS.SIGNALS),
      where('toUid', '==', this.myUid),
      limit(120),
    );
    this.unsubSignals = onSnapshot(
      signalsQuery,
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
          if (!this.authorizedMembers.has(data.fromUid) || this.blockedUids.has(data.fromUid)) {
            void deleteDoc(
              doc(db, COLLECTIONS.ROOMS, this.roomId, COLLECTIONS.SIGNALS, change.doc.id),
            ).catch(() => {});
            return;
          }
          void this.handleSignal(change.doc.id, data);
        });
      },
      (error) =>
        handleFirestoreError(
          error,
          OperationType.LIST,
          `${COLLECTIONS.ROOMS}/${this.roomId}/${COLLECTIONS.SIGNALS}`,
        ),
    );

    // Adaptive bitrate monitor across peers when video is active
    this.statsTimer = setInterval(() => {
      if (!this.active) return;
      const defaultTier: VideoQualityTier = this.peers.size > 2 ? 'balanced' : 'hd';
      for (const [, pc] of this.peers) {
        void evaluateNetworkQualityTier(pc, defaultTier).then((tier) => {
          void applyAdaptiveVideoQuality(pc, tier);
        });
      }
    }, 4500);

    return { micGranted, camGranted };
  }

  private attachTrackRevocationListeners(stream: MediaStream): void {
    stream.getAudioTracks().forEach((t) => {
      t.onended = () => {
        if (!this.active) return;
        this.isMuted = true;
        this.callbacks.onError?.('Microphone disconnected or permission revoked.');
        void updateDoc(doc(db, COLLECTIONS.ROOMS, this.roomId, COLLECTIONS.CALL, this.myUid), {
          muted: true,
          speaking: false,
        }).catch(() => {});
      };
    });
    if (this.rawVideoTrack) {
      this.rawVideoTrack.onended = () => {
        if (!this.active) return;
        this.videoEnabled = false;
        this.rawVideoTrack = null;
        this.callbacks.onRawVideoTrackChange?.(null);
        void this.syncParticipantMedia();
      };
    }
  }

  private emitRemoteStreams(): void {
    const record: Record<string, MediaStream> = {};
    this.remoteStreams.forEach((stream, uid) => {
      record[uid] = stream;
    });
    this.callbacks.onRemoteStreams?.(record);
  }

  private stopSpeakingMonitor(): void {
    if (this.speakingRaf !== null) {
      cancelAnimationFrame(this.speakingRaf);
      this.speakingRaf = null;
    }
    if (this.audioCtx) {
      void this.audioCtx.close().catch(() => {});
      this.audioCtx = null;
    }
  }

  private startSpeakingMonitor(stream: MediaStream): void {
    this.stopSpeakingMonitor();
    if (stream.getAudioTracks().length === 0) return;
    try {
      this.audioCtx = new AudioContext();
      if (this.audioCtx.state === 'suspended') {
        void this.audioCtx.resume().catch(() => {});
      }
      const source = this.audioCtx.createMediaStreamSource(stream);
      const analyser = this.audioCtx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      const buffer = new Uint8Array(analyser.frequencyBinCount);
      let lastUpdateMs = 0;

      const tick = () => {
        if (!this.active) return;
        analyser.getByteFrequencyData(buffer);
        let sum = 0;
        for (let i = 0; i < buffer.length; i += 1) sum += buffer[i];
        const avg = sum / buffer.length;
        const speakingNow = !this.isMuted && avg > 16;
        const now = Date.now();
        if (speakingNow !== this.lastSpeaking && now - lastUpdateMs > 350) {
          this.lastSpeaking = speakingNow;
          lastUpdateMs = now;
          void updateDoc(doc(db, COLLECTIONS.ROOMS, this.roomId, COLLECTIONS.CALL, this.myUid), {
            speaking: speakingNow,
          }).catch(() => {});
        }
        this.speakingRaf = requestAnimationFrame(tick);
      };
      this.speakingRaf = requestAnimationFrame(tick);
    } catch {
      // Ignore AudioContext restriction if browser blocks until gesture
    }
  }

  private async createPeerConnection(peerUid: string, shouldOffer: boolean): Promise<RTCPeerConnection> {
    const pc = new RTCPeerConnection(getRtcConfiguration({ relayOnly: this.relayOnly }));
    this.peers.set(peerUid, pc);

    if (this.localStream) {
      this.localStream.getTracks().forEach((track) => {
        pc.addTrack(track, this.localStream!);
      });
    }

    if (shouldOffer && typeof pc.addTransceiver === 'function') {
      const hasAudio = Boolean(this.localStream?.getAudioTracks().length);
      const hasVideo = Boolean(this.localStream?.getVideoTracks().length);
      try {
        if (!hasAudio) {
          pc.addTransceiver('audio', { direction: 'recvonly' });
        }
        if (!hasVideo && this.callMode === 'video') {
          pc.addTransceiver('video', { direction: 'recvonly' });
        }
      } catch {
        // Fallback to offerToReceiveAudio/Video flags
      }
    }

    pc.onicecandidate = (event) => {
      if (!event.candidate || !this.active) return;
      const candJson = event.candidate.toJSON();
      if (this.relayOnly && !isRelayIceCandidate(candJson)) return;
      void this.sendSignal(peerUid, 'candidate', JSON.stringify(candJson));
    };

    pc.oniceconnectionstatechange = () => {
      if (!this.active) return;
      const st = pc.iceConnectionState;
      if (st === 'disconnected' || st === 'failed') {
        try {
          pc.restartIce();
        } catch {
          // Ignore unsupported restartIce
        }
        if (this.myUid < peerUid) {
          void this.sendPeerOffer(peerUid, pc, true);
        }
      } else if (st === 'connected' || st === 'completed') {
        void applyAdaptiveVideoQuality(pc, this.peers.size > 2 ? 'balanced' : 'hd');
      }
    };

    pc.ontrack = (event) => {
      let stream = this.remoteStreams.get(peerUid);
      if (!stream) {
        stream = new MediaStream();
      }
      if (event.streams && event.streams[0]) {
        event.streams[0].getTracks().forEach((track) => {
          if (!stream!.getTracks().some((t) => t.id === track.id)) {
            stream!.addTrack(track);
          }
        });
      } else if (event.track) {
        if (!stream.getTracks().some((t) => t.id === event.track.id)) {
          stream.addTrack(event.track);
        }
      }
      const freshStream = new MediaStream(stream.getTracks());
      this.remoteStreams.set(peerUid, freshStream);
      this.emitRemoteStreams();

      let audioEl = this.audioElements.get(peerUid);
      if (!audioEl) {
        audioEl = document.createElement('audio');
        audioEl.autoplay = true;
        this.audioElements.set(peerUid, audioEl);
      }
      attachMediaStreamToAudio(audioEl, freshStream, {
        volume: this.speakerOn ? 1.0 : 0.72,
      });
    };

    if (shouldOffer) {
      await this.sendPeerOffer(peerUid, pc, false);
    }

    return pc;
  }

  private async sendPeerOffer(
    peerUid: string,
    pc: RTCPeerConnection,
    iceRestart = false,
  ): Promise<void> {
    if (!this.active || pc.signalingState !== 'stable' || this.makingOfferPeers.has(peerUid)) {
      return;
    }
    this.makingOfferPeers.add(peerUid);
    try {
      const offer = await pc.createOffer({
        offerToReceiveAudio: true,
        offerToReceiveVideo: true,
        iceRestart,
      });
      if (!this.active || pc.signalingState !== 'stable') return;
      await pc.setLocalDescription(offer);
      await this.sendSignal(peerUid, 'offer', JSON.stringify(offer));
    } catch {
      // Peer disconnected before offer completed
    } finally {
      this.makingOfferPeers.delete(peerUid);
    }
  }

  private async sendSignal(
    toUid: string,
    type: 'offer' | 'answer' | 'candidate',
    payload: string,
  ): Promise<void> {
    if (!this.authorizedMembers.has(toUid) || this.blockedUids.has(toUid)) return;
    const sigRef = doc(collection(db, COLLECTIONS.ROOMS, this.roomId, COLLECTIONS.SIGNALS));
    try {
      await setDoc(sigRef, {
        fromUid: this.myUid,
        toUid,
        type,
        payload: payload.slice(0, 16000),
        createdAt: serverTimestamp(),
      });
    } catch {
      // Best-effort signal cleanup if call ended
    }
  }

  private async handleSignal(
    signalId: string,
    data: { fromUid: string; type: 'offer' | 'answer' | 'candidate'; payload: string },
  ): Promise<void> {
    if (!this.active) return;
    let pc = this.peers.get(data.fromUid);
    try {
      if (data.type === 'offer') {
        if (!pc) {
          pc = await this.createPeerConnection(data.fromUid, false);
        }
        if (pc.signalingState === 'closed') return;
        const offer = JSON.parse(data.payload) as RTCSessionDescriptionInit;
        assertEncryptedSdp(offer.sdp);
        const polite = this.myUid > data.fromUid;
        const offerCollision =
          this.makingOfferPeers.has(data.fromUid) || pc.signalingState !== 'stable';
        if (offerCollision && !polite) {
          return;
        }
        if (offerCollision && polite && pc.signalingState === 'have-local-offer') {
          try {
            await pc.setLocalDescription({ type: 'rollback' });
          } catch {
            // Fall through for browsers handling implicit rollback
          }
        }
        await pc.setRemoteDescription(new RTCSessionDescription(offer));
        await this.flushCandidates(data.fromUid, pc);
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        await this.sendSignal(data.fromUid, 'answer', JSON.stringify(answer));
      } else if (data.type === 'answer' && pc) {
        if (pc.signalingState === 'closed') return;
        const answer = JSON.parse(data.payload) as RTCSessionDescriptionInit;
        assertEncryptedSdp(answer.sdp);
        if (pc.signalingState === 'have-local-offer') {
          await pc.setRemoteDescription(new RTCSessionDescription(answer));
          await this.flushCandidates(data.fromUid, pc);
        }
      } else if (data.type === 'candidate') {
        const candidate = JSON.parse(data.payload) as RTCIceCandidateInit;
        if (!candidate || typeof candidate.candidate !== 'string') return;
        if (this.relayOnly && !isRelayIceCandidate(candidate)) return;
        if (pc && pc.remoteDescription && pc.remoteDescription.type) {
          await pc.addIceCandidate(new RTCIceCandidate(candidate));
        } else {
          const list = this.pendingCandidates.get(data.fromUid) || [];
          list.push(candidate);
          this.pendingCandidates.set(data.fromUid, list);
        }
      }
    } catch {
      // Ignore stale SDP/ICE race
    } finally {
      void deleteDoc(doc(db, COLLECTIONS.ROOMS, this.roomId, COLLECTIONS.SIGNALS, signalId)).catch(() => {});
    }
  }

  private async flushCandidates(peerUid: string, pc: RTCPeerConnection): Promise<void> {
    const queue = this.pendingCandidates.get(peerUid);
    if (!queue || queue.length === 0) return;
    this.pendingCandidates.delete(peerUid);
    for (const c of queue) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(c));
      } catch {
        // Ignore stale candidate
      }
    }
  }

  private closePeer(peerUid: string): void {
    this.makingOfferPeers.delete(peerUid);
    const pc = this.peers.get(peerUid);
    if (pc) {
      pc.onicecandidate = null;
      pc.ontrack = null;
      pc.oniceconnectionstatechange = null;
      pc.getSenders().forEach((s) => {
        if (s.track && s.track !== this.localStream?.getAudioTracks()[0] && s.track !== this.localStream?.getVideoTracks()[0]) {
          s.track.stop();
        }
      });
      pc.getReceivers().forEach((r) => r.track?.stop());
      pc.close();
      this.peers.delete(peerUid);
    }
    const audio = this.audioElements.get(peerUid);
    if (audio) {
      try {
        audio.pause();
      } catch {
        // Ignore pause error
      }
      audio.srcObject = null;
      this.audioElements.delete(peerUid);
    }
    if (this.remoteStreams.has(peerUid)) {
      stopStreamTracks(this.remoteStreams.get(peerUid));
      this.remoteStreams.delete(peerUid);
      this.emitRemoteStreams();
    }
    this.pendingCandidates.delete(peerUid);
  }

  async setMuted(muted: boolean): Promise<boolean> {
    if (muted) {
      this.isMuted = true;
      if (this.localStream) {
        this.localStream.getAudioTracks().forEach((t) => {
          t.enabled = false;
        });
      }
      try {
        await updateDoc(doc(db, COLLECTIONS.ROOMS, this.roomId, COLLECTIONS.CALL, this.myUid), {
          muted: true,
          speaking: false,
        });
      } catch (error) {
        handleFirestoreError(
          error,
          OperationType.UPDATE,
          `${COLLECTIONS.ROOMS}/${this.roomId}/${COLLECTIONS.CALL}/${this.myUid}`,
        );
      }
      return true;
    }

    const liveAudioTracks = this.localStream
      ? this.localStream.getAudioTracks().filter((t) => t.readyState === 'live')
      : [];
    if (liveAudioTracks.length > 0) {
      this.isMuted = false;
      liveAudioTracks.forEach((t) => {
        t.enabled = true;
      });
    } else {
      try {
        const audioStream = await acquireAudioStreamWithFallback(true);
        if (!this.active) {
          stopStreamTracks(audioStream);
          return true;
        }
        const newTrack = audioStream.getAudioTracks()[0];
        if (!newTrack) {
          this.callbacks.onError?.('No usable microphone was found on this device.');
          return true;
        }
        if (!this.localStream) {
          this.localStream = new MediaStream();
        }
        this.localStream.getAudioTracks().forEach((t) => {
          this.localStream?.removeTrack(t);
          t.stop();
        });
        this.localStream.addTrack(newTrack);
        this.attachTrackRevocationListeners(this.localStream);
        this.startSpeakingMonitor(this.localStream);

        for (const [peerUid, pc] of this.peers) {
          const audioTransceiver = pc.getTransceivers?.().find(
            (t) => t.sender?.track?.kind === 'audio' || t.receiver?.track?.kind === 'audio',
          );
          if (audioTransceiver) {
            await audioTransceiver.sender.replaceTrack(newTrack).catch(() => {});
            if (audioTransceiver.direction === 'recvonly' || audioTransceiver.direction === 'inactive') {
              audioTransceiver.direction = 'sendrecv';
              await this.sendPeerOffer(peerUid, pc, false);
            }
          } else {
            const sender = findRtcSenderByKind(pc, 'audio');
            if (sender) {
              await sender.replaceTrack(newTrack).catch(() => {});
            } else {
              pc.addTrack(newTrack, this.localStream);
              await this.sendPeerOffer(peerUid, pc, false);
            }
          }
        }
        this.isMuted = false;
        this.callbacks.onError?.('');
        this.callbacks.onLocalStream?.(new MediaStream(this.localStream.getTracks()));
      } catch (err) {
        const classified = classifyMediaError(err, 'microphone');
        this.callbacks.onError?.(classified.message);
        this.isMuted = true;
        return true;
      }
    }

    try {
      await updateDoc(doc(db, COLLECTIONS.ROOMS, this.roomId, COLLECTIONS.CALL, this.myUid), {
        muted: this.isMuted,
        speaking: this.isMuted ? false : this.lastSpeaking,
      });
    } catch (error) {
      handleFirestoreError(
        error,
        OperationType.UPDATE,
        `${COLLECTIONS.ROOMS}/${this.roomId}/${COLLECTIONS.CALL}/${this.myUid}`,
      );
    }
    return this.isMuted;
  }

  async setVideoEnabled(enabled: boolean): Promise<boolean> {
    if (!this.localStream) {
      this.localStream = new MediaStream();
    }
    const existingTrack = this.localStream.getVideoTracks()[0];

    if (!enabled) {
      // Immediately stop hardware camera track so indicator LED shuts off
      this.callbacks.onRawVideoTrackChange?.(null);
      if (this.rawVideoTrack) {
        this.rawVideoTrack.stop();
        this.rawVideoTrack = null;
      }
      if (existingTrack) {
        existingTrack.stop();
        this.localStream.removeTrack(existingTrack);
      }
      for (const [, pc] of this.peers) {
        const videoSender = findRtcSenderByKind(pc, 'video');
        if (videoSender) {
          try {
            await videoSender.replaceTrack(null);
          } catch {
            // Ignore transient sender error
          }
        }
      }
      this.videoEnabled = false;
      this.callbacks.onLocalStream?.(new MediaStream(this.localStream.getTracks()));
      await this.syncParticipantMedia();
      return false;
    }

    if (this.rawVideoTrack && this.rawVideoTrack.readyState === 'live') {
      this.rawVideoTrack.enabled = true;
      this.videoEnabled = true;
      this.callbacks.onRawVideoTrackChange?.(this.rawVideoTrack);
      this.callbacks.onLocalStream?.(new MediaStream(this.localStream.getTracks()));
      await this.syncParticipantMedia();
      return true;
    }

    try {
      const camStream = await acquireCameraStreamWithFallback({
        facingMode: this.facingMode,
        maxWidth: 960,
        maxHeight: 540,
        maxFps: 24,
      });
      if (!this.active) {
        stopStreamTracks(camStream);
        return false;
      }
      const newTrack = camStream.getVideoTracks()[0];
      if (!newTrack) {
        this.callbacks.onError?.('No usable camera was found on this device.');
        return false;
      }

      if (existingTrack && existingTrack !== this.rawVideoTrack) {
        this.localStream.removeTrack(existingTrack);
        existingTrack.stop();
      }
      if (this.rawVideoTrack) {
        this.localStream.removeTrack(this.rawVideoTrack);
        this.rawVideoTrack.stop();
      }
      this.rawVideoTrack = newTrack;
      this.localStream.addTrack(newTrack);
      this.attachTrackRevocationListeners(this.localStream);
      this.videoEnabled = true;
      this.callMode = 'video';

      for (const [peerUid, pc] of this.peers) {
        const videoTransceiver = pc.getTransceivers?.().find(
          (t) => t.sender?.track?.kind === 'video' || t.receiver?.track?.kind === 'video',
        );
        if (videoTransceiver) {
          await videoTransceiver.sender.replaceTrack(newTrack).catch(() => {});
          if (videoTransceiver.direction === 'recvonly' || videoTransceiver.direction === 'inactive') {
            videoTransceiver.direction = 'sendrecv';
            await this.sendPeerOffer(peerUid, pc, false);
          }
        } else {
          const videoSender = findRtcSenderByKind(pc, 'video');
          if (videoSender) {
            await videoSender.replaceTrack(newTrack).catch(() => {});
          } else {
            pc.addTrack(newTrack, this.localStream);
            await this.sendPeerOffer(peerUid, pc, false);
          }
        }
      }

      this.callbacks.onError?.('');
      this.callbacks.onLocalStream?.(new MediaStream(this.localStream.getTracks()));
      this.callbacks.onRawVideoTrackChange?.(newTrack);
      await this.syncParticipantMedia();
      return true;
    } catch (err) {
      this.callbacks.onError?.(classifyMediaError(err, 'camera').message);
      return false;
    }
  }

  /**
   * Swaps outgoing group call video track between raw camera and Zapp Reality canvas.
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

    for (const [, pc] of this.peers) {
      const sender = findRtcSenderByKind(pc, 'video');
      if (sender) {
        try {
          await sender.replaceTrack(effectiveTrack && effectiveTrack.readyState === 'live' ? effectiveTrack : null);
        } catch {
          // Ignore transient sender error
        }
      }
    }
    this.callbacks.onLocalStream?.(new MediaStream(this.localStream.getTracks()));
  }

  async switchCamera(): Promise<'user' | 'environment'> {
    const prevFacing = this.facingMode;
    const targetFacing: 'user' | 'environment' = prevFacing === 'user' ? 'environment' : 'user';
    if (!this.localStream) {
      this.facingMode = targetFacing;
      return this.facingMode;
    }

    const oldRawTrack = this.rawVideoTrack;
    const oldVisibleTrack = this.localStream.getVideoTracks()[0] || null;
    let releasedOldTrack = false;
    let nextStream: MediaStream | null = null;

    const releaseOldTrack = () => {
      if (releasedOldTrack) return;
      releasedOldTrack = true;
      this.callbacks.onRawVideoTrackChange?.(null);
      if (oldVisibleTrack && oldVisibleTrack !== oldRawTrack) {
        this.localStream?.removeTrack(oldVisibleTrack);
      }
      if (oldRawTrack) {
        oldRawTrack.stop();
        this.localStream?.removeTrack(oldRawTrack);
      }
      this.rawVideoTrack = null;
    };

    try {
      try {
        nextStream = await acquireCameraStreamWithFallback({
          facingMode: targetFacing,
          maxWidth: 960,
          maxHeight: 540,
          maxFps: 24,
          skipGenericFallback: true,
        });
      } catch (firstErr) {
        const firstClass = classifyMediaError(firstErr, 'camera');
        if (firstClass.isBusy || firstClass.code === 'unknown') {
          releaseOldTrack();
          await new Promise((r) => setTimeout(r, 120));
          nextStream = await acquireCameraStreamWithFallback({
            facingMode: targetFacing,
            maxWidth: 960,
            maxHeight: 540,
            maxFps: 24,
            skipGenericFallback: true,
          });
        } else {
          throw firstErr;
        }
      }

      const nextTrack = nextStream.getVideoTracks()[0];
      if (!nextTrack) {
        throw new Error('Target camera returned no video track.');
      }
      releaseOldTrack();
      this.facingMode = targetFacing;
      this.rawVideoTrack = nextTrack;
      this.localStream.addTrack(nextTrack);
      this.attachTrackRevocationListeners(this.localStream);
      for (const [, pc] of this.peers) {
        const sender = findRtcSenderByKind(pc, 'video');
        if (sender) await sender.replaceTrack(nextTrack);
      }
      this.callbacks.onRawVideoTrackChange?.(nextTrack);
      this.callbacks.onLocalStream?.(new MediaStream(this.localStream.getTracks()));
      return this.facingMode;
    } catch (err) {
      if (nextStream) stopStreamTracks(nextStream);
      this.facingMode = prevFacing;
      const classified = classifyMediaError(err, 'camera');

      if (releasedOldTrack && this.active) {
        try {
          const restored = await acquireCameraStreamWithFallback({
            facingMode: prevFacing,
            maxWidth: 960,
            maxHeight: 540,
            maxFps: 24,
          });
          const restoredTrack = restored.getVideoTracks()[0];
          if (restoredTrack) {
            this.rawVideoTrack = restoredTrack;
            this.localStream.addTrack(restoredTrack);
            this.attachTrackRevocationListeners(this.localStream);
            for (const [, pc] of this.peers) {
              const sender = findRtcSenderByKind(pc, 'video');
              if (sender) await sender.replaceTrack(restoredTrack);
            }
            this.callbacks.onRawVideoTrackChange?.(restoredTrack);
            this.callbacks.onLocalStream?.(new MediaStream(this.localStream.getTracks()));
          }
        } catch {
          this.callbacks.onLocalStream?.(new MediaStream(this.localStream.getTracks()));
        }
      }

      this.callbacks.onError?.(
        classified.isPermissionDenied || classified.isInsecure
          ? classified.message
          : 'Unable to switch camera on this device — kept current camera.',
      );
      return this.facingMode;
    }
  }

  setSpeaker(speakerOn: boolean): void {
    this.speakerOn = speakerOn;
    for (const [, el] of this.audioElements) {
      el.volume = speakerOn ? 1.0 : 0.72;
    }
  }

  private async syncParticipantMedia(): Promise<void> {
    try {
      await updateDoc(doc(db, COLLECTIONS.ROOMS, this.roomId, COLLECTIONS.CALL, this.myUid), {
        videoEnabled: this.videoEnabled,
        callMode: this.videoEnabled ? 'video' : this.callMode,
      });
    } catch {
      // Ignore if left call
    }
  }

  async leave(): Promise<void> {
    this.active = false;
    this.callbacks.onRawVideoTrackChange?.(null);
    if (this.statsTimer) {
      clearInterval(this.statsTimer);
      this.statsTimer = null;
    }
    this.stopSpeakingMonitor();
    if (this.unsubRoom) {
      this.unsubRoom();
      this.unsubRoom = null;
    }
    if (this.unsubCall) {
      this.unsubCall();
      this.unsubCall = null;
    }
    if (this.unsubSignals) {
      this.unsubSignals();
      this.unsubSignals = null;
    }
    for (const [peerUid] of this.peers) {
      this.closePeer(peerUid);
    }
    if (this.rawVideoTrack) {
      this.rawVideoTrack.stop();
      this.rawVideoTrack = null;
    }
    stopStreamTracks(this.localStream);
    this.localStream = null;
    this.callbacks.onLocalStream?.(null);
    this.callbacks.onRemoteStreams?.({});

    try {
      await deleteDoc(doc(db, COLLECTIONS.ROOMS, this.roomId, COLLECTIONS.CALL, this.myUid));
      const oldSignals = await getDocs(
        query(
          collection(db, COLLECTIONS.ROOMS, this.roomId, COLLECTIONS.SIGNALS),
          where('fromUid', '==', this.myUid),
          limit(50),
        ),
      );
      await Promise.all(oldSignals.docs.map((d) => deleteDoc(d.ref).catch(() => {})));
    } catch {
      // Ignore if already removed
    }
  }
}
