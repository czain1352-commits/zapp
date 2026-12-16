import {
  collection,
  deleteDoc,
  doc,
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
import { db, handleFirestoreError, OperationType } from '../core/firebase';
import { CallParticipant } from '../models/types';

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
};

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

/**
 * Real WebRTC mesh voice call controller using Firestore signalling.
 * Survives tab switches inside a room and can be extended to video tracks later.
 */
export class VoiceCallManager {
  private roomId: string;
  private myUid: string;
  private localStream: MediaStream | null = null;
  private peers = new Map<string, RTCPeerConnection>();
  private audioElements = new Map<string, HTMLAudioElement>();
  private unsubCall: Unsubscribe | null = null;
  private unsubSignals: Unsubscribe | null = null;
  private processedSignals = new Set<string>();
  private audioCtx: AudioContext | null = null;
  private speakingRaf: number | null = null;
  private lastSpeaking = false;
  private isMuted = false;
  private active = false;

  constructor(roomId: string, myUid: string) {
    this.roomId = roomId;
    this.myUid = myUid;
  }

  async join(): Promise<{ micGranted: boolean }> {
    this.active = true;
    let micGranted = true;
    try {
      this.localStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
      this.startSpeakingMonitor(this.localStream);
    } catch {
      micGranted = false;
      this.isMuted = true;
    }

    const callDocRef = doc(db, COLLECTIONS.ROOMS, this.roomId, COLLECTIONS.CALL, this.myUid);
    try {
      await setDoc(callDocRef, {
        uid: this.myUid,
        joinedAt: serverTimestamp(),
        muted: this.isMuted,
        speaking: false,
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `${COLLECTIONS.ROOMS}/${this.roomId}/${COLLECTIONS.CALL}/${this.myUid}`);
    }

    // Watch call participants to open/close WebRTC peer connections
    const callQuery = query(collection(db, COLLECTIONS.ROOMS, this.roomId, COLLECTIONS.CALL), limit(50));
    this.unsubCall = onSnapshot(
      callQuery,
      (snap) => {
        if (!this.active) return;
        const activeUids = new Set<string>();
        snap.docs.forEach((d) => {
          const p = d.data() as CallParticipant;
          if (p.uid !== this.myUid) {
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
      (error) => handleFirestoreError(error, OperationType.LIST, `${COLLECTIONS.ROOMS}/${this.roomId}/${COLLECTIONS.CALL}`),
    );

    // Watch incoming WebRTC signals addressed to me
    const signalsQuery = query(
      collection(db, COLLECTIONS.ROOMS, this.roomId, COLLECTIONS.SIGNALS),
      where('toUid', '==', this.myUid),
      limit(100),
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
          void this.handleSignal(change.doc.id, data);
        });
      },
      (error) => handleFirestoreError(error, OperationType.LIST, `${COLLECTIONS.ROOMS}/${this.roomId}/${COLLECTIONS.SIGNALS}`),
    );

    return { micGranted };
  }

  private startSpeakingMonitor(stream: MediaStream): void {
    try {
      this.audioCtx = new AudioContext();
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
    const pc = new RTCPeerConnection(RTC_CONFIG);
    this.peers.set(peerUid, pc);

    if (this.localStream) {
      this.localStream.getTracks().forEach((track) => {
        pc.addTrack(track, this.localStream!);
      });
    }

    pc.onicecandidate = (event) => {
      if (event.candidate && this.active) {
        void this.sendSignal(peerUid, 'candidate', JSON.stringify(event.candidate.toJSON()));
      }
    };

    pc.ontrack = (event) => {
      const [remoteStream] = event.streams;
      if (!remoteStream) return;
      let audioEl = this.audioElements.get(peerUid);
      if (!audioEl) {
        audioEl = document.createElement('audio');
        audioEl.autoplay = true;
        this.audioElements.set(peerUid, audioEl);
      }
      audioEl.srcObject = remoteStream;
      void audioEl.play().catch(() => {});
    };

    if (shouldOffer) {
      try {
        const offer = await pc.createOffer({ offerToReceiveAudio: true });
        await pc.setLocalDescription(offer);
        await this.sendSignal(peerUid, 'offer', JSON.stringify(offer));
      } catch {
        // Peer disconnected before offer completed
      }
    }

    return pc;
  }

  private async sendSignal(
    toUid: string,
    type: 'offer' | 'answer' | 'candidate',
    payload: string,
  ): Promise<void> {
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
    let pc = this.peers.get(data.fromUid);
    try {
      if (data.type === 'offer') {
        if (!pc) {
          pc = await this.createPeerConnection(data.fromUid, false);
        }
        const offer = JSON.parse(data.payload) as RTCSessionDescriptionInit;
        await pc.setRemoteDescription(new RTCSessionDescription(offer));
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        await this.sendSignal(data.fromUid, 'answer', JSON.stringify(answer));
      } else if (data.type === 'answer' && pc) {
        const answer = JSON.parse(data.payload) as RTCSessionDescriptionInit;
        if (pc.signalingState === 'have-local-offer') {
          await pc.setRemoteDescription(new RTCSessionDescription(answer));
        }
      } else if (data.type === 'candidate' && pc) {
        const candidate = JSON.parse(data.payload) as RTCIceCandidateInit;
        await pc.addIceCandidate(new RTCIceCandidate(candidate));
      }
    } catch {
      // Ignore stale SDP/ICE race
    } finally {
      void deleteDoc(doc(db, COLLECTIONS.ROOMS, this.roomId, COLLECTIONS.SIGNALS, signalId)).catch(() => {});
    }
  }

  private closePeer(peerUid: string): void {
    const pc = this.peers.get(peerUid);
    if (pc) {
      pc.close();
      this.peers.delete(peerUid);
    }
    const audio = this.audioElements.get(peerUid);
    if (audio) {
      audio.srcObject = null;
      this.audioElements.delete(peerUid);
    }
  }

  async setMuted(muted: boolean): Promise<void> {
    this.isMuted = muted;
    if (this.localStream) {
      this.localStream.getAudioTracks().forEach((t) => {
        t.enabled = !muted;
      });
    }
    try {
      await updateDoc(doc(db, COLLECTIONS.ROOMS, this.roomId, COLLECTIONS.CALL, this.myUid), {
        muted,
        speaking: muted ? false : this.lastSpeaking,
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `${COLLECTIONS.ROOMS}/${this.roomId}/${COLLECTIONS.CALL}/${this.myUid}`);
    }
  }

  async leave(): Promise<void> {
    this.active = false;
    if (this.speakingRaf !== null) {
      cancelAnimationFrame(this.speakingRaf);
      this.speakingRaf = null;
    }
    if (this.audioCtx) {
      void this.audioCtx.close().catch(() => {});
      this.audioCtx = null;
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
    if (this.localStream) {
      this.localStream.getTracks().forEach((t) => t.stop());
      this.localStream = null;
    }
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
