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
import { AvatarHalo } from '../../components/ui';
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
          className="zapp-glass-elevated fixed top-20 right-4 z-[85] rounded-full pl-2 pr-2.5 py-1.5 flex items-center gap-2.5 max-w-[92vw] shadow-[0_14px_38px_-10px_rgba(34,211,238,0.45)] zapp-enter"
        >
          <AvatarHalo
            photoUrl={peer?.photoUrl}
            name={peer?.displayName || 'Friend'}
            size="xs"
            ring="cyan"
            glow={connectionState === 'connected'}
          />
          <div className="min-w-0">
            <p className="text-xs font-bold truncate max-w-[120px]">{peer?.displayName || 'Friend'}</p>
            <p className="text-[11px] text-cyan-300/90 font-mono tabular-nums flex items-center gap-1">
              <Lock className="w-2.5 h-2.5" />
              {statusLabel}
            </p>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={onToggleMute}
              aria-label={isMuted ? 'Unmute microphone' : 'Mute microphone'}
              className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors ${
                isMuted ? 'bg-amber-500 text-white' : 'zapp-icon-circle'
              }`}
            >
              {isMuted ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
            </button>
            <button
              type="button"
              onClick={() => setMinimized(false)}
              aria-label="Expand call"
              className="zapp-icon-circle w-8 h-8 rounded-full flex items-center justify-center"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onEndCall}
              aria-label="End call"
              className="w-8 h-8 rounded-full bg-rose-600 hover:bg-rose-500 text-white border border-rose-300/35 flex items-center justify-center shadow-[0_0_16px_rgba(244,63,94,0.4)]"
            >
              <PhoneOff className="w-3.5 h-3.5" />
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
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute w-72 h-72 rounded-full blur-3xl opacity-45"
                      style={{
                        background:
                          'radial-gradient(circle, rgba(34,211,238,0.35) 0%, rgba(20,184,166,0.1) 55%, transparent 75%)',
                      }}
                    />
                    <div className="relative z-10 flex flex-col items-center text-center px-6">
                      <div className="mb-5">
                        <AvatarHalo
                          photoUrl={peer?.photoUrl}
                          name={peer?.displayName || 'Friend'}
                          size="xl"
                          ring="cyan"
                          glow
                        />
                      </div>
                      <h2 className="font-display text-2xl font-extrabold zapp-title-glow">
                        {peer?.displayName || 'Friend'}
                      </h2>
                      <p className="mt-1.5 text-sm text-cyan-200/80">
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
                  className="pointer-events-none absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-[#04101c]/85 to-transparent"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 bottom-0 h-44 bg-gradient-to-t from-[#04101c]/90 via-[#04101c]/45 to-transparent"
                />
              </div>

              <button
                type="button"
                onClick={() => setSwapPreview((v) => !v)}
                aria-label="Swap video view"
                className="absolute bottom-24 right-3 sm:bottom-32 sm:right-6 landscape:bottom-20 landscape:right-4 landscape:w-32 landscape:h-24 z-20 w-24 h-36 sm:w-36 sm:h-52 rounded-2xl overflow-hidden border border-cyan-400/35 bg-[#061522] shadow-[0_14px_34px_-8px_rgba(0,0,0,0.65)] transition-transform active:scale-95"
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
          <header
            className="relative z-20 px-4 sm:px-6 pt-5 pb-3 flex items-center justify-between gap-2"
            style={{ paddingTop: 'max(1.25rem, env(safe-area-inset-top))' }}
          >
            <div className="flex items-center gap-2 min-w-0 flex-wrap">
              <div
                className={`px-3.5 py-1.5 rounded-full backdrop-blur-xl border flex items-center gap-2 ${
                  showVideoLayout
                    ? 'bg-[#051524]/70 border-cyan-400/25 text-white'
                    : 'zapp-glass-elevated'
                }`}
              >
                {connectionState === 'reconnecting' || connectionState === 'failed' ? (
                  <WifiOff className="w-3.5 h-3.5 text-amber-400" />
                ) : (
                  <Wifi className={`w-3.5 h-3.5 ${showVideoLayout ? qualityBadge.tone : 'text-emerald-400'}`} />
                )}
                <span className="text-xs font-semibold truncate max-w-[120px]">
                  {peer?.displayName || 'Friend'}
                </span>
                <span className="text-xs font-mono tabular-nums text-cyan-200/90">{statusLabel}</span>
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
                className={`px-3 py-1.5 rounded-full backdrop-blur-xl border text-[11px] font-semibold inline-flex items-center gap-1.5 transition-all ${
                  encryptionInfo?.dtlsVerified
                    ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-300 shadow-[0_0_16px_rgba(16,185,129,0.2)]'
                    : showVideoLayout
                      ? 'bg-[#051524]/70 border-white/15 text-white/85'
                      : 'zapp-glass text-[var(--zapp-muted)]'
                }`}
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>{encryptionInfo?.dtlsVerified ? 'Encrypted' : 'Securing...'}</span>
              </button>

              {/* Hardware Mic & Cam Live Indicators */}
              <div
                className={`px-3 py-1.5 rounded-full backdrop-blur-xl border text-[11px] font-semibold inline-flex items-center gap-2 ${
                  showVideoLayout
                    ? 'bg-[#051524]/70 border-white/15 text-white'
                    : 'zapp-glass'
                }`}
              >
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className={`w-2 h-2 rounded-full ${
                      hasLiveMicTrack ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'
                    }`}
                  />
                  {hasLiveMicTrack ? 'Mic LIVE' : 'Mic Off'}
                </span>
                {hasLocalVideoTrack && (
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-rose-400 animate-pulse" />
                    Cam LIVE
                  </span>
                )}
              </div>

              {peerMuted && (
                <span className="px-3 py-1 rounded-full bg-amber-500/20 border border-amber-400/40 text-amber-200 text-[11px] font-semibold inline-flex items-center gap-1 backdrop-blur-md">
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
                  className={`min-h-[40px] min-w-[40px] rounded-full flex items-center justify-center backdrop-blur-xl border transition-transform active:scale-95 ${
                    showVideoLayout
                      ? 'bg-[#051524]/70 border-rose-400/30 text-rose-300 hover:bg-rose-500/20'
                      : 'zapp-icon-circle text-rose-400'
                  }`}
                >
                  <ShieldAlert className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setMinimized(true)}
                aria-label="Minimize call"
                className={`min-h-[40px] min-w-[40px] rounded-full flex items-center justify-center backdrop-blur-xl border transition-transform active:scale-95 ${
                  showVideoLayout
                    ? 'bg-[#051524]/70 border-cyan-400/25 text-white hover:bg-cyan-500/20'
                    : 'zapp-icon-circle'
                }`}
              >
                <Minimize2 className="w-4 h-4" />
              </button>
            </div>
          </header>

          {/* Expandable DTLS-SRTP Verification & Privacy Sheet */}
          {showSecuritySheet && (
            <div className="relative z-30 mx-auto w-[92%] max-w-md zapp-glass-elevated rounded-3xl p-4 space-y-2.5 shadow-2xl zapp-enter">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Lock className="w-4 h-4 text-emerald-400" />
                  <span className="text-xs font-bold font-display">Call Security</span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowSecuritySheet(false)}
                  aria-label="Close call security sheet"
                  className="w-7 h-7 rounded-full zapp-icon-circle flex items-center justify-center"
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
                <div className="flex items-center justify-center gap-2 flex-wrap">
                  {canOpenAndroidAppSettings() && /settings|permission/i.test(statusBanner) && (
                    <button
                      type="button"
                      onClick={() => openAndroidAppSettings()}
                      className="px-3 py-1 rounded-lg bg-white/20 hover:bg-white/30 text-[11px] font-bold transition-colors"
                    >
                      Open App Settings
                    </button>
                  )}
                  {/camera/i.test(statusBanner) && (
                    <button
                      type="button"
                      onClick={onToggleVideo}
                      className="px-3 py-1 rounded-lg bg-white text-amber-900 hover:bg-white/90 text-[11px] font-bold transition-colors"
                    >
                      Retry Camera
                    </button>
                  )}
                </div>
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
                    className="zapp-splash-ring absolute w-40 h-40 rounded-full border border-cyan-400/45"
                  />
                )}
                <div
                  aria-hidden="true"
                  className="absolute w-48 h-48 rounded-full blur-3xl opacity-70"
                  style={{
                    background:
                      'radial-gradient(circle, rgba(34,211,238,0.34) 0%, rgba(20,184,166,0.12) 50%, transparent 72%)',
                  }}
                />
                <div
                  className={`relative rounded-full transition-shadow ${
                    connectionState === 'connected' && !peerMuted ? 'zapp-speaking-ring' : ''
                  }`}
                >
                  <AvatarHalo
                    photoUrl={peer?.photoUrl}
                    name={peer?.displayName || 'Friend'}
                    size="xl"
                    ring="cyan"
                    glow={connectionState === 'connected' || call.status === 'ringing'}
                  />
                </div>
              </div>

              <h2 className="font-display text-3xl font-extrabold tracking-tight zapp-title-glow">
                {peer?.displayName || 'Zapp Friend'}
              </h2>
              <p className="mt-2 text-sm font-medium text-cyan-200/85 font-mono tabular-nums">
                {statusLabel}
              </p>
              <p className="mt-1.5 text-xs text-[var(--zapp-muted)]">
                {call.callType === 'voice' ? 'Voice Call' : 'Video Call · Camera Off'}
              </p>
            </div>
          )}

          {showVideoLayout && <div className="flex-1" />}

          {/* Bottom Glassmorphic Control Dock */}
          <footer
            className="relative z-20 px-4 pb-6 pt-3 landscape:pb-3 landscape:pt-2 sm:pb-8 sm:pt-4 flex justify-center"
            style={{ paddingBottom: 'max(1.5rem, env(safe-area-inset-bottom))' }}
          >
            <div
              className={`px-3.5 py-2.5 sm:px-4 sm:py-3 rounded-full backdrop-blur-2xl border flex items-center gap-2.5 sm:gap-3.5 shadow-[0_18px_46px_-12px_rgba(0,0,0,0.65)] ${
                showVideoLayout
                  ? 'bg-[#041422]/75 border-cyan-400/25 text-white'
                  : 'zapp-glass-elevated'
              }`}
            >
              <button
                type="button"
                onClick={onToggleMute}
                aria-label={isMuted ? 'Unmute microphone' : 'Mute microphone'}
                className={`w-12 h-12 sm:w-13 sm:h-13 rounded-full flex items-center justify-center transition-all active:scale-95 ${
                  isMuted
                    ? 'bg-amber-500 text-white shadow-[0_0_20px_rgba(245,158,11,0.45)]'
                    : showVideoLayout
                      ? 'bg-white/12 hover:bg-cyan-400/20 border border-white/15 text-white'
                      : 'zapp-icon-circle'
                }`}
              >
                {isMuted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
              </button>

              <button
                type="button"
                onClick={onToggleVideo}
                aria-label={isVideoOn ? 'Turn camera off' : 'Turn camera on'}
                className={`w-12 h-12 sm:w-13 sm:h-13 rounded-full flex items-center justify-center transition-all active:scale-95 ${
                  isVideoOn
                    ? 'zapp-pill-primary'
                    : showVideoLayout
                      ? 'bg-white/12 hover:bg-cyan-400/20 border border-white/15 text-white'
                      : 'zapp-icon-circle'
                }`}
              >
                {isVideoOn ? <Video className="w-5 h-5" /> : <VideoOff className="w-5 h-5" />}
              </button>

              {isVideoOn && (
                <button
                  type="button"
                  onClick={onSwitchCamera}
                  aria-label="Switch front and back camera"
                  className={`w-12 h-12 sm:w-13 sm:h-13 rounded-full flex items-center justify-center transition-all active:scale-95 ${
                    showVideoLayout
                      ? 'bg-white/12 hover:bg-cyan-400/20 border border-white/15 text-white'
                      : 'zapp-icon-circle'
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
                  className={`h-12 sm:h-13 px-3.5 rounded-full flex items-center justify-center gap-1.5 text-xs font-semibold transition-all active:scale-95 ${
                    reality.appliedSettings.mode !== 'normal'
                      ? 'zapp-pill-primary'
                      : showVideoLayout
                        ? 'bg-white/12 hover:bg-cyan-400/20 border border-white/15 text-white'
                        : 'zapp-pill-secondary'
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
                className={`w-12 h-12 sm:w-13 sm:h-13 rounded-full flex items-center justify-center transition-all active:scale-95 ${
                  isSpeakerOn
                    ? showVideoLayout
                      ? 'bg-cyan-400/25 border border-cyan-300/40 text-cyan-100'
                      : 'zapp-pill-primary'
                    : showVideoLayout
                      ? 'bg-white/10 hover:bg-white/20 border border-white/10 text-white/75'
                      : 'zapp-icon-circle opacity-80'
                }`}
              >
                {isSpeakerOn ? <Volume2 className="w-5 h-5" /> : <VolumeX className="w-5 h-5" />}
              </button>

              <button
                type="button"
                onClick={onEndCall}
                aria-label="End call"
                className="w-14 h-12 sm:w-16 sm:h-13 rounded-full bg-rose-600/95 hover:bg-rose-500 border border-rose-300/40 text-white flex items-center justify-center shadow-[0_0_24px_rgba(244,63,94,0.5)] transition-all active:scale-95"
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
