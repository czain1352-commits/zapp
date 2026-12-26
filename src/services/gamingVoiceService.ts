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
import { COLLECTIONS } from '../core/constants';
import { db } from '../core/firebase';
import { GamingRoom, GamingRoomPlayer } from '../models/types';
import {
  acquireAudioStreamWithFallback,
  attachMediaStreamToAudio,
  classifyMediaError,
} from './mediaPermissions';
import {
  assertEncryptedSdp,
  findRtcSenderByKind,
  getRtcConfiguration,
  hasTurnConfigured,
  isRelayIceCandidate,
  stopStreamTracks,
} from './rtcConfig';

export type GamingVoiceConnectionStatus =
  | 'idle'
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'error';

export interface GamingVoiceSnapshot {
  active: boolean;
  micEnabled: boolean;
  muted: boolean;
  speaking: boolean;
  connectionStatus: GamingVoiceConnectionStatus;
  peerStates: Record<string, RTCIceConnectionState>;
  connectedPeerCount: number;
  turnConfigured: boolean;
  error: string | null;
}

export interface GamingVoiceCallbacks {
  onStateChange?: (snapshot: GamingVoiceSnapshot) => void;
}

export function formatMicrophoneError(err: unknown): string {
  return classifyMediaError(err, 'microphone').message;
}

export function aggregateGamingVoiceStatus(params: {
  active: boolean;
  error: string | null;
  peerStates: Record<string, RTCIceConnectionState>;
  isOnline?: boolean;
}): GamingVoiceConnectionStatus {
  if (!params.active) {
    return params.error ? 'error' : 'idle';
  }
  if (params.isOnline === false) {
    return 'reconnecting';
  }
  const states = Object.values(params.peerStates);
  if (states.length === 0) {
    return 'connected'; // Active in room waiting for other voice participants
  }
  if (states.some((s) => s === 'connected' || s === 'completed')) {
    return states.some((s) => s === 'disconnected' || s === 'failed')
      ? 'reconnecting'
      : 'connected';
  }
  if (states.some((s) => s === 'disconnected' || s === 'failed')) {
    return 'reconnecting';
  }
  return 'connecting';
}

/**
 * Reusable WebRTC Voice Chat engine strictly scoped to Zapp Gaming World rooms.
 * Isolated from Zapp's existing DirectCallController and VoiceCallManager:
 * uses `/gamingRooms/{roomId}/voiceSignals` and `/gamingRooms/{roomId}/players/{uid}`.
 */
export class GamingVoiceManager {
  private roomId: string;
  private myUid: string;
  private relayOnly: boolean;
  private blockedUids: Set<string>;
  private callbacks: GamingVoiceCallbacks;

  private active = false;
  private micEnabled = false;
  private muted = false;
  private speaking = false;
  private outputVolume = 0.9;
  private error: string | null = null;

  private localStream: MediaStream | null = null;
  private authorizedMembers = new Set<string>();
  private peers = new Map<string, RTCPeerConnection>();
  private peerStates = new Map<string, RTCIceConnectionState>();
  private audioElements = new Map<string, HTMLAudioElement>();
  private pendingCandidates = new Map<string, RTCIceCandidateInit[]>();
  private processedSignals = new Set<string>();
  private makingOfferPeers = new Set<string>();

  private unsubRoom: Unsubscribe | null = null;
  private unsubPlayers: Unsubscribe | null = null;
  private unsubSignals: Unsubscribe | null = null;

  private audioCtx: AudioContext | null = null;
  private speakingRaf: number | null = null;
  private onlineHandler: (() => void) | null = null;
  private offlineHandler: (() => void) | null = null;

  constructor(
    roomId: string,
    myUid: string,
    callbacks?: GamingVoiceCallbacks,
    options?: { relayOnly?: boolean; blockedUids?: Set<string> },
  ) {
    this.roomId = roomId;
    this.myUid = myUid;
    this.callbacks = callbacks || {};
    this.relayOnly = Boolean(options?.relayOnly && hasTurnConfigured());
    this.blockedUids = new Set(options?.blockedUids || []);
  }

  getSnapshot(): GamingVoiceSnapshot {
    const peerRecord: Record<string, RTCIceConnectionState> = {};
    let connectedPeerCount = 0;
    this.peerStates.forEach((st, uid) => {
      peerRecord[uid] = st;
      if (st === 'connected' || st === 'completed') {
        connectedPeerCount += 1;
      }
    });

    const isOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;
    return {
      active: this.active,
      micEnabled: this.micEnabled,
      muted: this.muted,
      speaking: this.speaking,
      connectionStatus: aggregateGamingVoiceStatus({
        active: this.active,
        error: this.error,
        peerStates: peerRecord,
        isOnline,
      }),
      peerStates: peerRecord,
      connectedPeerCount,
      turnConfigured: hasTurnConfigured(),
      error: this.error,
    };
  }

  private emit(): void {
    this.callbacks.onStateChange?.(this.getSnapshot());
  }

  updateBlockedUids(next: Set<string>): void {
    this.blockedUids = new Set(next);
    for (const uid of this.blockedUids) {
      if (this.peers.has(uid)) {
        this.closePeer(uid);
      }
    }
    this.emit();
  }

  /**
   * Adjusts playback volume (0..1) on all active and future remote peer audio elements.
   */
  setOutputVolume(volume: number): void {
    const safe = Number.isFinite(volume) ? Math.max(0, Math.min(1, volume)) : 0.9;
    this.outputVolume = safe;
    this.audioElements.forEach((audioEl) => {
      audioEl.volume = safe;
    });
  }

  async start(): Promise<{ started: boolean; error?: string }> {
    if (this.active) {
      return { started: true };
    }
    this.error = null;

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      this.error = 'Real-time voice chat is not supported in this browser.';
      this.emit();
      return { started: false, error: this.error };
    }

    // 1. Validate Gaming Room membership BEFORE accessing microphone hardware
    try {
      const roomSnap = await getDoc(doc(db, COLLECTIONS.GAMING_ROOMS, this.roomId));
      if (!roomSnap.exists()) {
        this.error = 'Gaming room no longer exists.';
        this.emit();
        return { started: false, error: this.error };
      }
      const room = roomSnap.data() as Omit<GamingRoom, 'id'>;
      if (room.status === 'closed' || !room.members.includes(this.myUid)) {
        this.error = 'Only active room members can join room voice chat.';
        this.emit();
        return { started: false, error: this.error };
      }
      this.authorizedMembers = new Set(room.members);
    } catch {
      this.error = 'Unable to verify room membership for voice chat.';
      this.emit();
      return { started: false, error: this.error };
    }

    // 2. Acquire microphone stream cleanly with constraint fallback
    try {
      this.localStream = await acquireAudioStreamWithFallback(true);
      this.micEnabled = true;
      this.muted = false;
      this.attachLocalTrackListener(this.localStream);
      this.startSpeakingMonitor(this.localStream);
    } catch (err) {
      this.error = formatMicrophoneError(err);
      this.micEnabled = false;
      this.muted = true;
      this.emit();
      return { started: false, error: this.error };
    }

    this.active = true;
    await this.syncPlayerVoiceState();
    this.emit();

    // 3. Watch room membership continuously so removed members lose voice access immediately
    this.unsubRoom = onSnapshot(
      doc(db, COLLECTIONS.GAMING_ROOMS, this.roomId),
      (snap) => {
        if (!this.active) return;
        if (!snap.exists()) {
          void this.stop();
          return;
        }
        const room = snap.data() as Omit<GamingRoom, 'id'>;
        if (room.status === 'closed' || !room.members.includes(this.myUid)) {
          void this.stop();
          return;
        }
        const memberSet = new Set(room.members);
        this.authorizedMembers = memberSet;
        for (const [peerUid] of this.peers) {
          if (!memberSet.has(peerUid) || this.blockedUids.has(peerUid)) {
            this.closePeer(peerUid);
          }
        }
        this.emit();
      },
      () => {},
    );

    // 4. Watch players with voiceActive === true to create/teardown WebRTC peers
    const playersQ = query(
      collection(db, COLLECTIONS.GAMING_ROOMS, this.roomId, COLLECTIONS.PLAYERS),
      limit(12),
    );
    this.unsubPlayers = onSnapshot(
      playersQ,
      (snap) => {
        if (!this.active) return;
        const activeVoiceUids = new Set<string>();
        snap.docs.forEach((d) => {
          const player = d.data() as GamingRoomPlayer;
          if (
            player.uid !== this.myUid &&
            player.voiceActive &&
            this.authorizedMembers.has(player.uid) &&
            !this.blockedUids.has(player.uid)
          ) {
            activeVoiceUids.add(player.uid);
            if (!this.peers.has(player.uid)) {
              const shouldOffer = this.myUid < player.uid;
              void this.createPeerConnection(player.uid, shouldOffer);
            }
          }
        });
        for (const [peerUid] of this.peers) {
          if (!activeVoiceUids.has(peerUid)) {
            this.closePeer(peerUid);
          }
        }
        this.emit();
      },
      () => {},
    );

    // 5. Watch isolated voice signals addressed to me
    const signalsQ = query(
      collection(db, COLLECTIONS.GAMING_ROOMS, this.roomId, COLLECTIONS.VOICE_SIGNALS),
      where('toUid', '==', this.myUid),
      limit(100),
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
          if (!this.authorizedMembers.has(data.fromUid) || this.blockedUids.has(data.fromUid)) {
            void deleteDoc(
              doc(db, COLLECTIONS.GAMING_ROOMS, this.roomId, COLLECTIONS.VOICE_SIGNALS, change.doc.id),
            ).catch(() => {});
            return;
          }
          void this.handleSignal(change.doc.id, data);
        });
      },
      () => {},
    );

    // 6. Network drop / reconnect handlers
    if (typeof window !== 'undefined') {
      this.onlineHandler = () => {
        if (!this.active) return;
        for (const [peerUid, pc] of this.peers) {
          if (pc.iceConnectionState === 'disconnected' || pc.iceConnectionState === 'failed') {
            try {
              pc.restartIce();
              if (this.myUid < peerUid) {
                void this.renegotiatePeer(peerUid, pc);
              }
            } catch {
              // Ignore transient restart error
            }
          }
        }
        void this.syncPlayerVoiceState();
        this.emit();
      };
      this.offlineHandler = () => {
        this.emit();
      };
      window.addEventListener('online', this.onlineHandler);
      window.addEventListener('offline', this.offlineHandler);
    }

    return { started: true };
  }

  async setMuted(muted: boolean): Promise<void> {
    this.muted = muted;
    if (this.localStream) {
      this.localStream.getAudioTracks().forEach((t) => {
        t.enabled = !muted && this.micEnabled;
      });
    }
    if (muted) {
      this.speaking = false;
    }
    await this.syncPlayerVoiceState();
    this.emit();
  }

  async setMicEnabled(enabled: boolean): Promise<{ ok: boolean; error?: string }> {
    if (!this.active) return { ok: false, error: 'Start voice chat first.' };

    if (!enabled) {
      // Stop hardware mic track cleanly while keeping remote listening active
      this.stopSpeakingMonitor();
      stopStreamTracks(this.localStream);
      this.localStream = null;
      this.micEnabled = false;
      this.muted = true;
      this.speaking = false;

      for (const [, pc] of this.peers) {
        const sender = findRtcSenderByKind(pc, 'audio');
        if (sender) {
          await sender.replaceTrack(null).catch(() => {});
        }
      }
      await this.syncPlayerVoiceState();
      this.emit();
      return { ok: true };
    }

    // Re-enable hardware mic & replaceTrack across active peers
    try {
      const nextStream = await acquireAudioStreamWithFallback(true);
      this.localStream = nextStream;
      this.micEnabled = true;
      this.muted = false;
      this.error = null;
      this.attachLocalTrackListener(nextStream);
      this.startSpeakingMonitor(nextStream);

      const newTrack = nextStream.getAudioTracks()[0];
      if (newTrack) {
        for (const [peerUid, pc] of this.peers) {
          const audioTransceiver = pc.getTransceivers?.().find(
            (t) => t.sender?.track?.kind === 'audio' || t.receiver?.track?.kind === 'audio',
          );
          if (audioTransceiver) {
            await audioTransceiver.sender.replaceTrack(newTrack).catch(() => {});
            if (audioTransceiver.direction === 'recvonly' || audioTransceiver.direction === 'inactive') {
              audioTransceiver.direction = 'sendrecv';
              await this.renegotiatePeer(peerUid, pc);
            }
          } else {
            const sender = findRtcSenderByKind(pc, 'audio');
            if (sender) {
              await sender.replaceTrack(newTrack).catch(() => {});
            } else {
              pc.addTrack(newTrack, nextStream);
              await this.renegotiatePeer(peerUid, pc);
            }
          }
        }
      }
      await this.syncPlayerVoiceState();
      this.emit();
      return { ok: true };
    } catch (err) {
      this.error = formatMicrophoneError(err);
      this.emit();
      return { ok: false, error: this.error };
    }
  }

  private attachLocalTrackListener(stream: MediaStream): void {
    stream.getAudioTracks().forEach((track) => {
      track.onended = () => {
        if (!this.active) return;
        this.micEnabled = false;
        this.muted = true;
        this.speaking = false;
        this.error = 'Microphone disconnected or permission revoked.';
        void this.syncPlayerVoiceState();
        this.emit();
      };
    });
  }

  private startSpeakingMonitor(stream: MediaStream): void {
    this.stopSpeakingMonitor();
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
      let lastSyncMs = 0;

      const tick = () => {
        if (!this.active || !this.micEnabled) return;
        analyser.getByteFrequencyData(buffer);
        let sum = 0;
        for (let i = 0; i < buffer.length; i += 1) sum += buffer[i];
        const avg = sum / buffer.length;
        const speakingNow = !this.muted && this.micEnabled && avg > 16;
        const now = Date.now();
        if (speakingNow !== this.speaking && now - lastSyncMs > 400) {
          this.speaking = speakingNow;
          lastSyncMs = now;
          void this.syncPlayerVoiceState();
          this.emit();
        }
        this.speakingRaf = requestAnimationFrame(tick);
      };
      this.speakingRaf = requestAnimationFrame(tick);
    } catch {
      // AudioContext may require gesture in some environments
    }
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

  private async createPeerConnection(
    peerUid: string,
    shouldOffer: boolean,
  ): Promise<RTCPeerConnection> {
    const pc = new RTCPeerConnection(getRtcConfiguration({ relayOnly: this.relayOnly }));
    this.peers.set(peerUid, pc);
    this.peerStates.set(peerUid, pc.iceConnectionState);
    this.emit();

    if (this.localStream) {
      this.localStream.getAudioTracks().forEach((track) => {
        pc.addTrack(track, this.localStream!);
      });
    } else {
      pc.addTransceiver('audio', { direction: 'recvonly' });
    }

    pc.onicecandidate = (event) => {
      if (!event.candidate || !this.active) return;
      const candJson = event.candidate.toJSON();
      if (this.relayOnly && !isRelayIceCandidate(candJson)) return;
      void this.sendSignal(peerUid, 'candidate', JSON.stringify(candJson));
    };

    pc.oniceconnectionstatechange = () => {
      if (!this.active) return;
      this.peerStates.set(peerUid, pc.iceConnectionState);
      if (pc.iceConnectionState === 'disconnected' || pc.iceConnectionState === 'failed') {
        try {
          pc.restartIce();
          if (this.myUid < peerUid) {
            void this.renegotiatePeer(peerUid, pc, true);
          }
        } catch {
          // Ignore transient ICE restart error
        }
      }
      this.emit();
    };

    pc.ontrack = (event) => {
      const remoteStream = event.streams?.[0] || new MediaStream([event.track]);
      let audioEl = this.audioElements.get(peerUid);
      if (!audioEl) {
        audioEl = document.createElement('audio');
        audioEl.autoplay = true;
        this.audioElements.set(peerUid, audioEl);
      }
      attachMediaStreamToAudio(audioEl, remoteStream, { volume: this.outputVolume });
    };

    if (shouldOffer) {
      await this.renegotiatePeer(peerUid, pc, false);
    }

    return pc;
  }

  private async renegotiatePeer(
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
        offerToReceiveVideo: false,
        iceRestart,
      });
      if (!this.active || pc.signalingState !== 'stable') return;
      await pc.setLocalDescription(offer);
      await this.sendSignal(peerUid, 'offer', JSON.stringify(offer));
    } catch {
      // Ignore peer disconnect race during offer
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
    const sigRef = doc(collection(db, COLLECTIONS.GAMING_ROOMS, this.roomId, COLLECTIONS.VOICE_SIGNALS));
    try {
      await setDoc(sigRef, {
        fromUid: this.myUid,
        toUid,
        type,
        payload: payload.slice(0, 16000),
        createdAt: serverTimestamp(),
      });
    } catch {
      // Non-fatal if room closed mid-signal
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
        if (pc && pc.remoteDescription?.type) {
          await pc.addIceCandidate(new RTCIceCandidate(candidate));
        } else {
          const list = this.pendingCandidates.get(data.fromUid) || [];
          list.push(candidate);
          this.pendingCandidates.set(data.fromUid, list);
        }
      }
    } catch {
      // Ignore transient signaling race
    } finally {
      void deleteDoc(
        doc(db, COLLECTIONS.GAMING_ROOMS, this.roomId, COLLECTIONS.VOICE_SIGNALS, signalId),
      ).catch(() => {});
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
      pc.getReceivers().forEach((r) => r.track?.stop());
      pc.close();
      this.peers.delete(peerUid);
    }
    this.peerStates.delete(peerUid);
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
    this.pendingCandidates.delete(peerUid);
  }

  private async syncPlayerVoiceState(): Promise<void> {
    try {
      await updateDoc(doc(db, COLLECTIONS.GAMING_ROOMS, this.roomId, COLLECTIONS.PLAYERS, this.myUid), {
        voiceActive: this.active,
        voiceMuted: this.muted || !this.micEnabled,
        voiceSpeaking: this.active && this.micEnabled && !this.muted && this.speaking,
        lastHeartbeatAt: serverTimestamp(),
      });
    } catch {
      // Ignore if player left room
    }
  }

  async stop(): Promise<void> {
    const wasActive = this.active;
    this.active = false;
    this.micEnabled = false;
    this.muted = false;
    this.speaking = false;

    this.stopSpeakingMonitor();

    if (typeof window !== 'undefined') {
      if (this.onlineHandler) {
        window.removeEventListener('online', this.onlineHandler);
        this.onlineHandler = null;
      }
      if (this.offlineHandler) {
        window.removeEventListener('offline', this.offlineHandler);
        this.offlineHandler = null;
      }
    }

    if (this.unsubRoom) {
      this.unsubRoom();
      this.unsubRoom = null;
    }
    if (this.unsubPlayers) {
      this.unsubPlayers();
      this.unsubPlayers = null;
    }
    if (this.unsubSignals) {
      this.unsubSignals();
      this.unsubSignals = null;
    }

    for (const [peerUid] of this.peers) {
      this.closePeer(peerUid);
    }

    stopStreamTracks(this.localStream);
    this.localStream = null;
    this.processedSignals.clear();

    if (wasActive) {
      await this.syncPlayerVoiceState();
      try {
        const oldSignals = await getDocs(
          query(
            collection(db, COLLECTIONS.GAMING_ROOMS, this.roomId, COLLECTIONS.VOICE_SIGNALS),
            where('fromUid', '==', this.myUid),
            limit(40),
          ),
        );
        await Promise.all(oldSignals.docs.map((d) => deleteDoc(d.ref).catch(() => {})));
      } catch {
        // Non-fatal cleanup
      }
    }

    this.emit();
  }
}
