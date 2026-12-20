import React, { useEffect, useRef, useState } from 'react';
import {
  Lock,
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  Phone,
  PhoneOff,
  Sparkles,
  SwitchCamera,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { UserAvatar } from '../../components/UserAvatar';
import { CALL_LIMITS } from '../../core/constants';
import { AppUser, CallParticipant } from '../../models/types';
import {
  attachMediaStreamToVideo,
  canOpenAndroidAppSettings,
  openAndroidAppSettings,
} from '../../services/mediaPermissions';
const RealityStudioSheet = React.lazy(() =>
  import('../reality/RealityStudioSheet').then((m) => ({ default: m.RealityStudioSheet })),
);
import { RealityRuntimeStats, RealitySettings } from '../reality/realityTypes';
import {
  SharedWorldBanner,
  SharedWorldControllerProps,
} from './SharedWorldControls';

const VideoStreamTile: React.FC<{
  stream: MediaStream | null | undefined;
  user?: AppUser;
  label: string;
  muted: boolean;
  speaking: boolean;
  videoEnabled: boolean;
  mirror?: boolean;
}> = ({ stream, user, label, muted, speaking, videoEnabled, mirror }) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const hasLiveVideo = Boolean(
    videoEnabled && stream?.getVideoTracks().some((t) => t.readyState === 'live' && t.enabled),
  );

  useEffect(() => {
    if (!hasLiveVideo) return;
    return attachMediaStreamToVideo(videoRef.current, stream, { muted: true });
  }, [stream, hasLiveVideo]);

  return (
    <div
      className={`relative rounded-2xl overflow-hidden border aspect-video flex flex-col items-center justify-center transition-all ${
        speaking
          ? 'border-[var(--zapp-primary)] zapp-speaking-ring bg-[var(--zapp-surface)]'
          : 'border-[var(--zapp-border)] bg-[var(--zapp-surface)]/80'
      }`}
    >
      {hasLiveVideo ? (
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className={`w-full h-full object-cover ${mirror ? '-scale-x-100' : ''}`}
        />
      ) : (
        <div className="flex flex-col items-center gap-2 p-4">
          <div className={`rounded-full p-0.5 ${speaking ? 'zapp-speaking-ring' : ''}`}>
            <UserAvatar photoUrl={user?.photoUrl} name={label} size="md" />
          </div>
          <span className="text-[11px] font-medium text-[var(--zapp-muted)]">
            {muted ? 'Muted' : speaking ? 'Speaking' : 'Listening'}
          </span>
        </div>
      )}

      {/* Bottom Nameplate Overlay */}
      <div className="absolute inset-x-2 bottom-2 flex items-center justify-between gap-2 px-2.5 py-1 rounded-xl bg-black/55 backdrop-blur-md text-white">
        <span className="text-[11px] font-semibold truncate">{label}</span>
        <div className="flex items-center gap-1 shrink-0">
          {videoEnabled && <Video className="w-3 h-3 text-emerald-400" />}
          {muted ? (
            <MicOff className="w-3 h-3 text-amber-400" />
          ) : (
            <Mic className={`w-3 h-3 ${speaking ? 'text-emerald-400' : 'text-white/80'}`} />
          )}
        </div>
      </div>
    </div>
  );
};

export const ActiveCallStrip: React.FC<{
  roomName: string;
  participants: CallParticipant[];
  isMuted: boolean;
  isVideoOn?: boolean;
  onToggleMute: () => void;
  onToggleVideo?: () => void;
  onLeave: () => void;
}> = ({ roomName, participants, isMuted, isVideoOn, onToggleMute, onToggleVideo, onLeave }) => {
  const speakingCount = participants.filter((p) => p.speaking && !p.muted).length;
  const anyVideo = participants.some((p) => p.videoEnabled);

  return (
    <div
      style={{
        background: 'linear-gradient(135deg, var(--zapp-primary), var(--zapp-secondary))',
        color: 'var(--zapp-button-text)',
        boxShadow: '0 8px 24px -10px rgba(var(--zapp-glow-rgb), 0.7)',
      }}
      className="relative z-20 px-4 py-2.5 flex items-center justify-between gap-4 border-b border-white/20"
    >
      <div className="flex items-center gap-3 min-w-0">
        <div className="w-8 h-8 rounded-lg bg-white/15 flex items-center justify-center shrink-0">
          {anyVideo ? <Video className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
        </div>
        <div className="min-w-0">
          <p className="text-xs font-semibold truncate">
            {anyVideo ? 'Group Video Call' : 'Group Voice Call'} · {roomName}
          </p>
          <p className="text-[11px] opacity-85 truncate">
            {participants.length}/{CALL_LIMITS.MAX_GROUP_CALL_PARTICIPANTS} in call
            {speakingCount > 0 ? ` · ${speakingCount} speaking` : ''}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={onToggleMute}
          className="h-9 px-3 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-semibold inline-flex items-center gap-1.5 transition-all active:scale-95"
        >
          {isMuted ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
          <span className="hidden sm:inline">{isMuted ? 'Unmute' : 'Mute'}</span>
        </button>
        {onToggleVideo && (
          <button
            type="button"
            onClick={onToggleVideo}
            className="h-9 px-3 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-semibold inline-flex items-center gap-1.5 transition-all active:scale-95"
          >
            {isVideoOn ? <Video className="w-3.5 h-3.5" /> : <VideoOff className="w-3.5 h-3.5" />}
            <span className="hidden sm:inline">{isVideoOn ? 'Cam On' : 'Cam Off'}</span>
          </button>
        )}
        <button
          type="button"
          onClick={onLeave}
          className="h-9 px-3 rounded-lg bg-rose-500 hover:bg-rose-600 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-all active:scale-95 shadow-sm"
        >
          <PhoneOff className="w-3.5 h-3.5" />
          <span>Leave</span>
        </button>
      </div>
    </div>
  );
};

export const CallPanel: React.FC<{
  myUid: string;
  participants: CallParticipant[];
  usersMap: Record<string, AppUser>;
  inThisRoomCall: boolean;
  isJoining: boolean;
  isMuted: boolean;
  isVideoOn: boolean;
  isSpeakerOn: boolean;
  facingMode: 'user' | 'environment';
  localStream: MediaStream | null;
  remoteStreams: Record<string, MediaStream>;
  micNotice: string;
  onJoinVoice: () => void;
  onJoinVideo: () => void;
  onLeave: () => void;
  onToggleMute: () => void;
  onToggleVideo: () => void;
  onSwitchCamera: () => void;
  onToggleSpeaker: () => void;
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
  myUid,
  participants,
  usersMap,
  inThisRoomCall,
  isJoining,
  isMuted,
  isVideoOn,
  isSpeakerOn,
  facingMode,
  localStream,
  remoteStreams,
  micNotice,
  onJoinVoice,
  onJoinVideo,
  onLeave,
  onToggleMute,
  onToggleVideo,
  onSwitchCamera,
  onToggleSpeaker,
  reality,
  sharedWorld,
}) => {
  const [expanded, setExpanded] = useState(false);
  const [showRealitySheet, setShowRealitySheet] = useState(false);
  const atLimit = !inThisRoomCall && participants.length >= CALL_LIMITS.MAX_GROUP_CALL_PARTICIPANTS;
  const hasAnyVideo =
    inThisRoomCall && (isVideoOn || participants.some((p) => Boolean(p.videoEnabled)));

  const body = (
    <div
      className={`${
        expanded
          ? 'fixed inset-0 z-[80] bg-[var(--zapp-bg)] p-4 sm:p-6 flex flex-col justify-between overflow-y-auto'
          : 'zapp-card rounded-2xl p-5 space-y-4 zapp-enter'
      }`}
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-base font-bold tracking-tight">Group Voice &amp; Video Call</h3>
            <span className="text-[11px] font-semibold px-2 py-0.5 rounded-lg bg-[var(--zapp-surface)] border border-[var(--zapp-border)] text-[var(--zapp-muted)]">
              {participants.length}/{CALL_LIMITS.MAX_GROUP_CALL_PARTICIPANTS} active
            </span>
            <span className="text-[11px] font-semibold px-2 py-0.5 rounded-lg bg-emerald-500/15 border border-emerald-400/30 text-emerald-400 inline-flex items-center gap-1">
              <Lock className="w-3 h-3" />
              Private · Members Only
            </span>
            {inThisRoomCall && (
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-lg bg-[var(--zapp-surface)] border border-[var(--zapp-border)] inline-flex items-center gap-2">
                <span className="inline-flex items-center gap-1">
                  <span className={`w-2 h-2 rounded-full ${!isMuted ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'}`} />
                  {isMuted ? 'Mic Off' : 'Mic On'}
                </span>
                {isVideoOn && (
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-rose-400 animate-pulse" />
                    Cam On
                  </span>
                )}
              </span>
            )}
          </div>
          <p className="text-xs text-[var(--zapp-muted)] mt-0.5">
            Private call for room members only
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {inThisRoomCall ? (
            <>
              <button
                type="button"
                onClick={onToggleMute}
                className={`min-h-[40px] px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 border transition-all active:scale-[0.97] ${
                  isMuted
                    ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-800/70 text-amber-800 dark:text-amber-300'
                    : 'zapp-btn-secondary'
                }`}
              >
                {isMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4 zapp-icon-accent" />}
                <span>{isMuted ? 'Muted' : 'Mic On'}</span>
              </button>

              <button
                type="button"
                onClick={onToggleVideo}
                className={`min-h-[40px] px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-all active:scale-[0.97] ${
                  isVideoOn ? 'zapp-btn-primary' : 'zapp-btn-secondary'
                }`}
              >
                {isVideoOn ? <Video className="w-4 h-4" /> : <VideoOff className="w-4 h-4" />}
                <span>{isVideoOn ? 'Video On' : 'Video Off'}</span>
              </button>

              {isVideoOn && (
                <button
                  type="button"
                  onClick={onSwitchCamera}
                  aria-label="Flip camera"
                  className="zapp-btn-secondary min-h-[40px] min-w-[40px] px-3 rounded-xl text-xs font-semibold inline-flex items-center justify-center"
                >
                  <SwitchCamera className="w-4 h-4 zapp-icon-accent" />
                </button>
              )}

              {reality && (
                <button
                  type="button"
                  onClick={() => setShowRealitySheet(true)}
                  aria-label="Open Reality backgrounds"
                  className={`min-h-[40px] px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 ${
                    reality.appliedSettings.mode !== 'normal' ? 'zapp-btn-primary' : 'zapp-btn-secondary'
                  }`}
                >
                  <Sparkles className="w-4 h-4" />
                  <span>Reality</span>
                </button>
              )}

              <button
                type="button"
                onClick={onToggleSpeaker}
                aria-label={isSpeakerOn ? 'Speaker On' : 'Speaker Off'}
                className={`min-h-[40px] min-w-[40px] px-3 rounded-xl text-xs font-semibold inline-flex items-center justify-center ${
                  isSpeakerOn ? 'zapp-btn-secondary' : 'zapp-btn-secondary opacity-70'
                }`}
              >
                {isSpeakerOn ? (
                  <Volume2 className="w-4 h-4 zapp-icon-accent" />
                ) : (
                  <VolumeX className="w-4 h-4" />
                )}
              </button>

              {hasAnyVideo && (
                <button
                  type="button"
                  onClick={() => setExpanded((v) => !v)}
                  aria-label={expanded ? 'Exit fullscreen' : 'Fullscreen video grid'}
                  className="zapp-btn-secondary min-h-[40px] min-w-[40px] px-3 rounded-xl inline-flex items-center justify-center"
                >
                  {expanded ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setExpanded(false);
                  onLeave();
                }}
                className="min-h-[40px] px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-sm transition-all active:scale-[0.97]"
              >
                <PhoneOff className="w-4 h-4" />
                <span>Leave</span>
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                disabled={isJoining || atLimit}
                onClick={onJoinVoice}
                className="zapp-btn-secondary min-h-[42px] px-4 rounded-xl disabled:opacity-50 text-xs font-semibold inline-flex items-center gap-2"
              >
                <Phone className="w-4 h-4 zapp-icon-accent" />
                <span>{isJoining ? 'Joining...' : 'Join Voice'}</span>
              </button>
              <button
                type="button"
                disabled={isJoining || atLimit}
                onClick={onJoinVideo}
                className="zapp-btn-primary min-h-[42px] px-4 rounded-xl disabled:opacity-50 text-xs font-semibold inline-flex items-center gap-2"
              >
                <Video className="w-4 h-4" />
                <span>{isJoining ? 'Joining...' : 'Join Video'}</span>
              </button>
            </>
          )}
        </div>
      </div>

      {atLimit && (
        <p className="text-xs text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 px-3.5 py-2 rounded-xl">
          Call is full ({CALL_LIMITS.MAX_GROUP_CALL_PARTICIPANTS} people max).
        </p>
      )}

      {micNotice && (
        <div className="text-xs text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 px-3.5 py-2.5 rounded-xl flex flex-wrap items-center justify-between gap-2">
          <span>{micNotice}</span>
          {canOpenAndroidAppSettings() && /settings|permission/i.test(micNotice) && (
            <button
              type="button"
              onClick={() => openAndroidAppSettings()}
              className="px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-[11px] font-semibold shrink-0"
            >
              Open App Settings
            </button>
          )}
        </div>
      )}

      {sharedWorld && inThisRoomCall && (
        <SharedWorldBanner controller={sharedWorld} />
      )}

      {participants.length === 0 ? (
        <div className="zapp-surface py-6 text-center text-xs text-[var(--zapp-muted)] border border-dashed rounded-xl">
          No one is on the call yet. Tap Join Voice or Join Video to start.
        </div>
      ) : hasAnyVideo ? (
        <div
          className={`grid gap-3 ${
            expanded
              ? 'flex-1 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 auto-rows-fr my-4'
              : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
          }`}
        >
          {participants.map((p) => {
            const u = usersMap[p.uid];
            const isMe = p.uid === myUid;
            const stream = isMe ? localStream : remoteStreams[p.uid];
            const videoActive = isMe ? isVideoOn : Boolean(p.videoEnabled);
            return (
              <VideoStreamTile
                key={p.uid}
                stream={stream}
                user={u}
                label={`${u?.displayName || 'Member'}${isMe ? ' (You)' : ''}`}
                muted={isMe ? isMuted : p.muted}
                speaking={p.speaking && !(isMe ? isMuted : p.muted)}
                videoEnabled={videoActive}
                mirror={isMe && facingMode === 'user'}
              />
            );
          })}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
          {participants.map((p) => {
            const u = usersMap[p.uid];
            const speaking = p.speaking && !p.muted;
            return (
              <div
                key={p.uid}
                className={`p-3 rounded-xl border flex items-center justify-between gap-3 transition-all ${
                  speaking
                    ? 'border-[var(--zapp-primary)] bg-[var(--zapp-surface)]'
                    : 'border-[var(--zapp-border)] bg-[var(--zapp-surface)]/70'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className={`rounded-full p-0.5 transition-shadow ${speaking ? 'zapp-speaking-ring' : ''}`}>
                    <UserAvatar photoUrl={u?.photoUrl} name={u?.displayName || 'Member'} size="sm" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold truncate">
                      {u?.displayName || 'Member'}
                      {p.uid === myUid ? ' (You)' : ''}
                    </p>
                    <p className={`text-[11px] ${speaking ? 'text-[var(--zapp-accent)] font-medium' : 'text-[var(--zapp-muted)]'}`}>
                      {p.muted ? 'Muted' : speaking ? 'Speaking' : 'Listening'}
                    </p>
                  </div>
                </div>
                {p.muted ? (
                  <MicOff className="w-4 h-4 text-[var(--zapp-muted)] shrink-0" />
                ) : (
                  <Mic className={`w-4 h-4 shrink-0 ${speaking ? 'zapp-icon-accent' : 'text-[var(--zapp-muted)]'}`} />
                )}
              </div>
            );
          })}
        </div>
      )}
      {reality && inThisRoomCall && showRealitySheet && (
        <React.Suspense fallback={null}>
          <RealityStudioSheet
            open={showRealitySheet}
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
    </div>
  );

  return body;
};
