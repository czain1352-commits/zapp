import React, { useEffect, useRef, useState } from 'react';
import {
  Lock,
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  PhoneOff,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  SwitchCamera,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { AmbientBackdrop } from '../../components/AmbientBackdrop';
import { UserAvatar } from '../../components/UserAvatar';
import { AppUser, CallEncryptionInfo, DirectCall } from '../../models/types';
import {
  attachMediaStreamToAudio,
  attachMediaStreamToVideo,
  canOpenAndroidAppSettings,
  openAndroidAppSettings,
} from '../../services/mediaPermissions';
import { applyAudioOutputPreference, CallConnectionState, VideoQualityTier } from '../../services/rtcConfig';
const RealityStudioSheet = React.lazy(() =>
  import('../reality/RealityStudioSheet').then((m) => ({ default: m.RealityStudioSheet })),
);
import { RealityRuntimeStats, RealitySettings } from '../reality/realityTypes';
import {
  SharedWorldBanner,
  SharedWorldControllerProps,
} from './SharedWorldControls';

function formatDuration(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const ActiveDirectCallModal: React.FC<{
  call: DirectCall;
  peer?: AppUser;
  myUid: string;
  localStream: MediaStream | null;
  remoteStream: MediaStream | null;
  connectionState: CallConnectionState;
  qualityTier: VideoQualityTier;
  encryptionInfo: CallEncryptionInfo | null;
  facingMode: 'user' | 'environment';
  isMuted: boolean;
  isVideoOn: boolean;
  isSpeakerOn: boolean;
  durationSec: number;
  statusBanner: string;
  onToggleMute: () => void;
  onToggleVideo: () => void;
  onSwitchCamera: () => void;
  onToggleSpeaker: () => void;
  onBlockAndReport?: () => void;
  onEndCall: () => void;
  reality?: {
    appliedSettings: RealitySettings;
    stats: RealityRuntimeStats;
    onApplySettings: (next: RealitySettings) => void;
    onBindPreview: (canvas: HTMLCanvasElement | null, settings: RealitySettings | null) => void;
    onRequestVlogPermission?: () => Promise<'granted' | 'denied'>;
    onResetVlogView?: () => void;
  };
  sharedWorld?: SharedWorldControllerProps;
}> = ({
  call,
  peer,
  myUid,
  localStream,
  remoteStream,
  connectionState,
  qualityTier,
  encryptionInfo,
  facingMode,
  isMuted,
  isVideoOn,
  isSpeakerOn,
  durationSec,
  statusBanner,
  onToggleMute,
  onToggleVideo,
  onSwitchCamera,
  onToggleSpeaker,
  onBlockAndReport,
  onEndCall,
  reality,
  sharedWorld,
}) => {
  const [minimized, setMinimized] = useState(false);
  const [swapPreview, setSwapPreview] = useState(false);
  const [showSecuritySheet, setShowSecuritySheet] = useState(false);
  const [showRealitySheet, setShowRealitySheet] = useState(false);

  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteAudioRef = useRef<HTMLAudioElement>(null);

  const isCaller = call.callerUid === myUid;
  const peerMuted = isCaller ? call.calleeMuted : call.callerMuted;
  const peerVideoFlag = isCaller ? call.calleeVideo : call.callerVideo;
  const hasRemoteVideoTrack = Boolean(
    remoteStream?.getVideoTracks().some((t) => t.readyState === 'live' && t.enabled),
  );
  const hasLocalVideoTrack = Boolean(
    isVideoOn && localStream?.getVideoTracks().some((t) => t.readyState === 'live' && t.enabled),
  );
  const hasLiveMicTrack = Boolean(
    !isMuted && localStream?.getAudioTracks().some((t) => t.readyState === 'live' && t.enabled),
  );
  const showVideoLayout =
    call.callType === 'video' || isVideoOn || (peerVideoFlag && hasRemoteVideoTrack);

  useEffect(() => {
    const audioEl = remoteAudioRef.current;
    if (!audioEl) return;
    const cleanup = attachMediaStreamToAudio(audioEl, remoteStream, {
      volume: isSpeakerOn ? 1.0 : 0.72,
    });
    void applyAudioOutputPreference(audioEl, isSpeakerOn);
    return cleanup;
  }, [remoteStream, isSpeakerOn]);

  useEffect(() => {
    const cleanMain = attachMediaStreamToVideo(
      remoteVideoRef.current,
      swapPreview ? localStream : remoteStream,
      { muted: true },
    );
    const cleanPip = attachMediaStreamToVideo(
      localVideoRef.current,
      swapPreview ? remoteStream : localStream,
      { muted: true },
    );
    return () => {
      cleanMain();
      cleanPip();
    };
  }, [remoteStream, localStream, swapPreview, minimized, showVideoLayout, isVideoOn, peerVideoFlag]);

  const statusLabel = (() => {
    if (call.status === 'ringing') return isCaller ? 'Calling...' : 'Ringing...';
    if (call.status === 'accepted' && connectionState !== 'connected') return 'Connecting...';
    if (connectionState === 'reconnecting') return 'Reconnecting...';
    if (connectionState === 'failed') return 'Connection lost';
    if (call.status === 'connected' || connectionState === 'connected') {
      return formatDuration(durationSec);
    }
    if (call.status === 'busy') return 'User is busy';
    if (call.status === 'missed') return 'No answer';
    if (call.status === 'declined') return 'Call declined';
    if (call.status === 'ended') return 'Call ended';
    return 'Connecting...';
  })();

  const qualityBadge =
    qualityTier === 'hd'
      ? { label: 'HD', tone: 'text-emerald-400' }
      : qualityTier === 'balanced'
        ? { label: 'SD', tone: 'text-amber-300' }
        : { label: 'Low', tone: 'text-rose-300' };

  return (
    <>
      <audio ref={remoteAudioRef} autoPlay playsInline className="hidden" />

      {minimized ? (
        <div
          style={{
            background: 'linear-gradient(135deg, var(--zapp-primary), var(--zapp-secondary))',
            color: 'var(--zapp-button-text)',
            boxShadow: '0 16px 36px -10px rgba(var(--zapp-glow-rgb), 0.75)',
          }}
          className="fixed top-20 right-4 z-[85] rounded-2xl px-3.5 py-2.5 border border-white/25 backdrop-blur-xl flex items-center gap-3 max-w-[90vw] zapp-enter"
        >
          <UserAvatar photoUrl={peer?.photoUrl} name={peer?.displayName || 'Friend'} size="xs" />
          <div className="min-w-0">
            <p className="text-xs font-bold truncate max-w-[130px]">{peer?.displayName || 'Friend'}</p>
            <p className="text-[11px] opacity-90 font-mono flex items-center gap-1">
              <Lock className="w-2.5 h-2.5" />
              {statusLabel}
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onToggleMute}
              aria-label={isMuted ? 'Unmute microphone' : 'Mute microphone'}
              className="w-8 h-8 rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center"
            >
              {isMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => setMinimized(false)}
              aria-label="Expand call"
              className="w-8 h-8 rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center"
            >
              <Maximize2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onEndCall}
              aria-label="End call"
              className="w-8 h-8 rounded-xl bg-rose-500 hover:bg-rose-600 text-white flex items-center justify-center"
            >
              <PhoneOff className="w-4 h-4" />
            </button>
          </div>
        </div>
      ) : (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Active call"
          className="fixed inset-0 z-[85] flex flex-col justify-between bg-[var(--zapp-bg)] text-[var(--zapp-text)] overflow-hidden zapp-enter"
        >
          {showVideoLayout ? (
            <>
              <div className="absolute inset-0 bg-[#07060f]">
                <video
                  ref={remoteVideoRef}
                  autoPlay
                  playsInline
                  muted
                  className={`w-full h-full object-cover transition-opacity duration-300 ${
                    (swapPreview ? hasLocalVideoTrack : peerVideoFlag && hasRemoteVideoTrack)
                      ? 'opacity-100'
                      : 'opacity-0'
                  } ${swapPreview && facingMode === 'user' ? '-scale-x-100' : ''}`}
                />

                {!(swapPreview ? hasLocalVideoTrack : peerVideoFlag && hasRemoteVideoTrack) && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center">
                    <AmbientBackdrop variant="hero" />
                    <div className="relative z-10 flex flex-col items-center text-center px-6">
                      <div
                        className="rounded-full p-1.5 border-2 mb-5"
                        style={{
                          borderColor: 'var(--zapp-primary)',
                          boxShadow: '0 18px 46px -10px rgba(var(--zapp-glow-rgb), 0.65)',
                        }}
                      >
                        <UserAvatar
                          photoUrl={peer?.photoUrl}
                          name={peer?.displayName || 'Friend'}
                          size="xl"
                        />
                      </div>
                      <h2 className="font-display text-2xl font-extrabold">
                        {peer?.displayName || 'Friend'}
                      </h2>
                      <p className="mt-1 text-sm text-[var(--zapp-muted)]">
                        {call.status === 'connected' || connectionState === 'connected'
                          ? peerVideoFlag
                            ? 'Connecting video...'
                            : 'Camera is turned off'
                          : statusLabel}
                      </p>
                    </div>
                  </div>
                )}

                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-black/70 to-transparent"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 bottom-0 h-44 bg-gradient-to-t from-black/80 via-black/40 to-transparent"
                />
              </div>

              <button
                type="button"
                onClick={() => setSwapPreview((v) => !v)}
                aria-label="Swap video view"
                className="absolute bottom-24 right-3 sm:bottom-32 sm:right-6 landscape:bottom-20 landscape:right-4 landscape:w-32 landscape:h-24 z-20 w-24 h-36 sm:w-36 sm:h-52 rounded-2xl overflow-hidden border border-white/25 bg-[#120e22] shadow-2xl transition-transform active:scale-95"
              >
                <video
                  ref={localVideoRef}
                  autoPlay
                  playsInline
                  muted
                  className={`w-full h-full object-cover ${
                    (swapPreview ? peerVideoFlag && hasRemoteVideoTrack : hasLocalVideoTrack)
                      ? 'opacity-100'
                      : 'opacity-0'
                  } ${!swapPreview && facingMode === 'user' ? '-scale-x-100' : ''}`}
                />
                {!(swapPreview ? peerVideoFlag && hasRemoteVideoTrack : hasLocalVideoTrack) && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 text-white/80">
                    <VideoOff className="w-5 h-5" />
                    <span className="text-[10px] font-semibold">Camera Off</span>
                  </div>
                )}
              </button>
            </>
          ) : (
            <AmbientBackdrop variant="hero" />
          )}

          {/* Top Bar */}
          <header className="relative z-20 px-4 sm:px-6 pt-5 pb-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0 flex-wrap">
              <div
                className={`px-3 py-1.5 rounded-xl backdrop-blur-md border flex items-center gap-2 ${
                  showVideoLayout
                    ? 'bg-black/45 border-white/15 text-white'
                    : 'zapp-card'
                }`}
              >
                {connectionState === 'reconnecting' || connectionState === 'failed' ? (
                  <WifiOff className="w-3.5 h-3.5 text-amber-400" />
                ) : (
                  <Wifi className={`w-3.5 h-3.5 ${showVideoLayout ? qualityBadge.tone : 'text-emerald-500'}`} />
                )}
                <span className="text-xs font-semibold truncate max-w-[120px]">
                  {peer?.displayName || 'Friend'}
                </span>
                <span className="text-xs font-mono opacity-85">{statusLabel}</span>
                {showVideoLayout && connectionState === 'connected' && (
                  <span className={`text-[10px] font-bold uppercase ${qualityBadge.tone}`}>
                    · {qualityBadge.label}
                  </span>
                )}
              </div>

              {/* Real-time DTLS-SRTP Encryption Pill */}
              <button
                type="button"
                onClick={() => setShowSecuritySheet((v) => !v)}
                className={`px-2.5 py-1.5 rounded-xl backdrop-blur-md border text-[11px] font-semibold inline-flex items-center gap-1.5 transition-all ${
                  encryptionInfo?.dtlsVerified
                    ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-300'
                    : showVideoLayout
                      ? 'bg-black/45 border-white/15 text-white/85'
                      : 'zapp-card text-[var(--zapp-muted)]'
                }`}
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>{encryptionInfo?.dtlsVerified ? 'Encrypted' : 'Securing...'}</span>
              </button>

              {/* Hardware Mic & Cam Live Indicators */}
              <div
                className={`px-2.5 py-1.5 rounded-xl backdrop-blur-md border text-[11px] font-semibold inline-flex items-center gap-2 ${
                  showVideoLayout
                    ? 'bg-black/45 border-white/15 text-white'
                    : 'zapp-card'
                }`}
              >
                <span className="inline-flex items-center gap-1">
                  <span
                    className={`w-2 h-2 rounded-full ${
                      hasLiveMicTrack ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'
                    }`}
                  />
                  {hasLiveMicTrack ? 'Mic LIVE' : 'Mic Off'}
                </span>
                {hasLocalVideoTrack && (
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-rose-400 animate-pulse" />
                    Cam LIVE
                  </span>
                )}
              </div>

              {peerMuted && (
                <span className="px-2.5 py-1 rounded-xl bg-amber-500/20 border border-amber-400/40 text-amber-200 text-[11px] font-semibold inline-flex items-center gap-1 backdrop-blur-md">
                  <MicOff className="w-3 h-3" /> Peer Muted
                </span>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {onBlockAndReport && (
                <button
                  type="button"
                  onClick={onBlockAndReport}
                  aria-label="Block or report caller"
                  className={`min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center backdrop-blur-md border transition-transform active:scale-95 ${
                    showVideoLayout
                      ? 'bg-black/45 border-white/15 text-rose-300 hover:bg-black/60'
                      : 'zapp-btn-secondary text-rose-400'
                  }`}
                >
                  <ShieldAlert className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setMinimized(true)}
                aria-label="Minimize call"
                className={`min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center backdrop-blur-md border transition-transform active:scale-95 ${
                  showVideoLayout
                    ? 'bg-black/45 border-white/15 text-white hover:bg-black/60'
                    : 'zapp-btn-secondary'
                }`}
              >
                <Minimize2 className="w-4 h-4" />
              </button>
            </div>
          </header>

          {/* Expandable DTLS-SRTP Verification & Privacy Sheet */}
          {showSecuritySheet && (
            <div className="relative z-30 mx-auto w-[92%] max-w-md zapp-card rounded-2xl p-4 space-y-2.5 shadow-2xl border backdrop-blur-xl zapp-enter">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Lock className="w-4 h-4 text-emerald-400" />
                  <span className="text-xs font-bold">Call Security</span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowSecuritySheet(false)}
                  className="w-7 h-7 rounded-lg zapp-btn-secondary flex items-center justify-center"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="space-y-1.5 text-[11px]">
                <div className="flex justify-between gap-2">
                  <span className="text-[var(--zapp-muted)]">Encryption:</span>
                  <span className="font-semibold text-emerald-400">
                    {encryptionInfo?.dtlsVerified ? 'Active' : 'Connecting'}
                  </span>
                </div>
                {encryptionInfo?.safetyCode && (
                  <div className="flex justify-between gap-2">
                    <span className="text-[var(--zapp-muted)]">Safety Code:</span>
                    <span className="font-mono font-bold tracking-wider">
                      {encryptionInfo.safetyCode}
                    </span>
                  </div>
                )}
                <div className="flex justify-between gap-2">
                  <span className="text-[var(--zapp-muted)]">Connection:</span>
                  <span className="font-semibold">
                    {encryptionInfo?.relayActive || encryptionInfo?.isRelayOnly
                      ? 'Private Server'
                      : 'Direct'}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[var(--zapp-muted)]">Recording:</span>
                  <span className="font-semibold">Off · Never saved</span>
                </div>
              </div>
            </div>
          )}

          {/* Status / Error Banner */}
          {statusBanner && (
            <div className="relative z-20 mx-auto px-4 max-w-md w-full">
              <div className="px-4 py-2.5 rounded-xl bg-amber-600/95 text-white text-xs font-semibold shadow-lg backdrop-blur-md text-center flex flex-col items-center gap-2">
                <span>{statusBanner}</span>
                {canOpenAndroidAppSettings() && /settings|permission/i.test(statusBanner) && (
                  <button
                    type="button"
                    onClick={() => openAndroidAppSettings()}
                    className="px-3 py-1 rounded-lg bg-white/20 hover:bg-white/30 text-[11px] font-bold transition-colors"
                  >
                    Open App Settings
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Phase 5: Shared Virtual World Invite, Sync & Controls */}
          {sharedWorld &&
            (call.status === 'accepted' ||
              call.status === 'connected' ||
              connectionState === 'connected') && (
              <div className="relative z-20 mx-auto w-[94%] max-w-xl px-1">
                <SharedWorldBanner
                  controller={sharedWorld}
                  darkSurface={showVideoLayout}
                />
              </div>
            )}

          {!showVideoLayout && (
            <div className="relative z-10 flex-1 flex flex-col items-center justify-center px-6 text-center">
              <div className="relative flex items-center justify-center mb-7">
                {(call.status === 'ringing' || connectionState === 'connecting') && (
                  <span
                    aria-hidden="true"
                    className="zapp-splash-ring absolute w-36 h-36 rounded-full border"
                    style={{ borderColor: 'rgba(var(--zapp-glow-rgb), 0.45)' }}
                  />
                )}
                <div
                  aria-hidden="true"
                  className="absolute w-44 h-44 rounded-full blur-2xl"
                  style={{
                    background:
                      'radial-gradient(circle, rgba(var(--zapp-glow-rgb), 0.36) 0%, transparent 70%)',
                  }}
                />
                <div
                  className={`relative rounded-full p-1.5 border-2 transition-shadow ${
                    connectionState === 'connected' && !peerMuted ? 'zapp-speaking-ring' : ''
                  }`}
                  style={{ borderColor: 'var(--zapp-primary)' }}
                >
                  <UserAvatar
                    photoUrl={peer?.photoUrl}
                    name={peer?.displayName || 'Friend'}
                    size="xl"
                  />
                </div>
              </div>

              <h2 className="font-display text-3xl font-extrabold tracking-tight">
                {peer?.displayName || 'Zapp Friend'}
              </h2>
              <p className="mt-1.5 text-sm font-medium text-[var(--zapp-muted)] font-mono">
                {statusLabel}
              </p>
              <p className="mt-2 text-xs text-[var(--zapp-muted)]">
                {call.callType === 'voice' ? 'Voice Call' : 'Video Call · Camera Off'}
              </p>
            </div>
          )}

          {showVideoLayout && <div className="flex-1" />}

          {/* Bottom Glassmorphic Control Dock */}
          <footer className="relative z-20 px-4 pb-6 pt-3 landscape:pb-3 landscape:pt-2 sm:pb-8 sm:pt-4 flex justify-center">
            <div
              className={`px-4 py-3.5 rounded-3xl backdrop-blur-xl border flex items-center gap-3 sm:gap-4 shadow-2xl ${
                showVideoLayout
                  ? 'bg-black/55 border-white/15 text-white'
                  : 'zapp-card'
              }`}
            >
              <button
                type="button"
                onClick={onToggleMute}
                aria-label={isMuted ? 'Unmute microphone' : 'Mute microphone'}
                className={`w-12 h-12 sm:w-13 sm:h-13 rounded-2xl flex items-center justify-center transition-all active:scale-95 ${
                  isMuted
                    ? 'bg-amber-500 text-white shadow-lg shadow-amber-500/30'
                    : showVideoLayout
                      ? 'bg-white/15 hover:bg-white/25 text-white'
                      : 'zapp-btn-secondary'
                }`}
              >
                {isMuted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
              </button>

              <button
                type="button"
                onClick={onToggleVideo}
                aria-label={isVideoOn ? 'Turn camera off' : 'Turn camera on'}
                className={`w-12 h-12 sm:w-13 sm:h-13 rounded-2xl flex items-center justify-center transition-all active:scale-95 ${
                  isVideoOn
                    ? 'zapp-btn-primary'
                    : showVideoLayout
                      ? 'bg-white/15 hover:bg-white/25 text-white'
                      : 'zapp-btn-secondary'
                }`}
              >
                {isVideoOn ? <Video className="w-5 h-5" /> : <VideoOff className="w-5 h-5" />}
              </button>

              {isVideoOn && (
                <button
                  type="button"
                  onClick={onSwitchCamera}
                  aria-label="Switch front and back camera"
                  className={`w-12 h-12 sm:w-13 sm:h-13 rounded-2xl flex items-center justify-center transition-all active:scale-95 ${
                    showVideoLayout
                      ? 'bg-white/15 hover:bg-white/25 text-white'
                      : 'zapp-btn-secondary'
                  }`}
                >
                  <SwitchCamera className="w-5 h-5" />
                </button>
              )}

              {reality && (
                <button
                  type="button"
                  onClick={() => setShowRealitySheet(true)}
                  aria-label="Open Reality backgrounds"
                  className={`h-12 sm:h-13 px-3.5 rounded-2xl flex items-center justify-center gap-1.5 text-xs font-semibold transition-all active:scale-95 ${
                    reality.appliedSettings.mode !== 'normal'
                      ? 'zapp-btn-primary'
                      : showVideoLayout
                        ? 'bg-white/15 hover:bg-white/25 text-white'
                        : 'zapp-btn-secondary'
                  }`}
                >
                  <Sparkles className="w-4 h-4 shrink-0" />
                  <span className="hidden sm:inline">Reality</span>
                </button>
              )}

              <button
                type="button"
                onClick={onToggleSpeaker}
                aria-label={isSpeakerOn ? 'Turn speaker off' : 'Turn speaker on'}
                className={`w-12 h-12 sm:w-13 sm:h-13 rounded-2xl flex items-center justify-center transition-all active:scale-95 ${
                  isSpeakerOn
                    ? showVideoLayout
                      ? 'bg-white/25 text-white'
                      : 'zapp-btn-primary'
                    : showVideoLayout
                      ? 'bg-white/10 hover:bg-white/20 text-white/75'
                      : 'zapp-btn-secondary'
                }`}
              >
                {isSpeakerOn ? <Volume2 className="w-5 h-5" /> : <VolumeX className="w-5 h-5" />}
              </button>

              <button
                type="button"
                onClick={onEndCall}
                aria-label="End call"
                className="w-14 h-12 sm:w-16 sm:h-13 rounded-2xl bg-rose-600 hover:bg-rose-500 text-white flex items-center justify-center shadow-lg shadow-rose-600/40 transition-all active:scale-95"
              >
                <PhoneOff className="w-5 h-5" />
              </button>
            </div>
          </footer>
        </div>
      )}

      {reality && showRealitySheet && !minimized && (
        <React.Suspense fallback={null}>
          <RealityStudioSheet
            open={showRealitySheet && !minimized}
            isVideoOn={isVideoOn}
            facingMode={facingMode}
            appliedSettings={reality.appliedSettings}
            stats={reality.stats}
            onApplySettings={reality.onApplySettings}
            onBindPreview={reality.onBindPreview}
            onRequestVlogPermission={reality.onRequestVlogPermission}
            onResetVlogView={reality.onResetVlogView}
            onEnableCamera={isVideoOn ? undefined : onToggleVideo}
            onClose={() => setShowRealitySheet(false)}
          />
        </React.Suspense>
      )}
    </>
  );
};
