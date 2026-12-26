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
import { AvatarHalo, GlassSurface, NeonPillButton } from '../../components/ui';
import { CALL_LIMITS } from '../../core/constants';
import { AppUser, CallParticipant } from '../../models/types';
import {
  attachMediaStreamToVideo,
  canOpenAndroidAppSettings,
  openAndroidAppSettings,
} from '../../services/mediaPermissions';
import { useZappTheme } from '../../theme/ThemeProvider';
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
          ? 'border-cyan-400/75 zapp-speaking-ring bg-[#071929]/90 shadow-[0_0_24px_rgba(34,211,238,0.28)]'
          : 'border-[var(--zapp-border)] bg-[var(--zapp-surface)]/75'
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
          <div className={`rounded-full ${speaking ? 'zapp-speaking-ring' : ''}`}>
            <AvatarHalo
              photoUrl={user?.photoUrl}
              name={label}
              size="md"
              ring={speaking ? 'cyan' : 'muted'}
              glow={speaking}
            />
          </div>
          <span className="text-[11px] font-medium text-[var(--zapp-muted)]">
            {muted ? 'Muted' : speaking ? 'Speaking' : 'Listening'}
          </span>
        </div>
      )}

      {/* Bottom Nameplate Overlay */}
      <div className="absolute inset-x-2 bottom-2 flex items-center justify-between gap-2 px-3 py-1 rounded-full bg-[#041220]/75 border border-white/10 backdrop-blur-md text-white">
        <span className="text-[11px] font-semibold truncate">{label}</span>
        <div className="flex items-center gap-1 shrink-0">
          {videoEnabled && <Video className="w-3 h-3 text-emerald-400" />}
          {muted ? (
            <MicOff className="w-3 h-3 text-amber-400" />
          ) : (
            <Mic className={`w-3 h-3 ${speaking ? 'text-cyan-300' : 'text-white/80'}`} />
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
  const { isMaterialSkin, activeMaterial } = useZappTheme();
  const speakingCount = participants.filter((p) => p.speaking && !p.muted).length;
  const anyVideo = participants.some((p) => p.videoEnabled);

  return (
    <div
      className={`relative z-20 px-4 py-2.5 flex items-center justify-between gap-3 border-b ${
        isMaterialSkin
          ? 'wn-wood-plank'
          : 'border-cyan-400/25 backdrop-blur-xl'
      }`}
      style={
        isMaterialSkin
          ? undefined
          : {
              background:
                'linear-gradient(90deg, rgba(8,47,73,0.92) 0%, rgba(14,116,144,0.88) 55%, rgba(15,118,110,0.88) 100%)',
              boxShadow: '0 8px 26px -12px rgba(34,211,238,0.5)',
            }
      }
    >
      <div
        className="flex items-center gap-3 min-w-0"
        style={{ color: activeMaterial ? activeMaterial.preview.barText : '#ffffff' }}
      >
        <div
          className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 border ${
            isMaterialSkin
              ? ''
              : 'bg-cyan-400/20 border-cyan-300/35'
          }`}
          style={
            activeMaterial
              ? {
                  backgroundColor: 'var(--mat-socket-bg, #4f260d)',
                  borderColor: activeMaterial.preview.highlightColor,
                  color: activeMaterial.preview.highlightColor,
                }
              : undefined
          }
        >
          {anyVideo ? (
            <Video className="w-4 h-4" />
          ) : (
            <Volume2 className="w-4 h-4" />
          )}
        </div>
        <div className="min-w-0">
          <p className="text-xs font-bold truncate">
            {anyVideo ? 'Group Video Call' : 'Group Voice Call'} · {roomName}
          </p>
          <p
            className="text-[11px] truncate tabular-nums opacity-90"
            style={
              activeMaterial
                ? { color: activeMaterial.preview.highlightColor }
                : { color: 'rgba(207,250,254,0.85)' }
            }
          >
            {participants.length}/{CALL_LIMITS.MAX_GROUP_CALL_PARTICIPANTS} in call
            {speakingCount > 0 ? ` · ${speakingCount} speaking` : ''}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={onToggleMute}
          className={`h-9 px-3 rounded-full border text-xs font-semibold inline-flex items-center gap-1.5 transition-all active:scale-95 ${
            isMuted
              ? 'bg-amber-500/90 border-amber-300/50 text-white'
              : 'bg-white/12 hover:bg-white/22 border-white/20 text-white'
          }`}
        >
          {isMuted ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
          <span className="hidden sm:inline">{isMuted ? 'Unmute' : 'Mute'}</span>
        </button>
        {onToggleVideo && (
          <button
            type="button"
            onClick={onToggleVideo}
            className={`h-9 px-3 rounded-full border text-xs font-semibold inline-flex items-center gap-1.5 transition-all active:scale-95 ${
              isVideoOn
                ? 'bg-cyan-400/30 border-cyan-200/50 text-white'
                : 'bg-white/12 hover:bg-white/22 border-white/20 text-white'
            }`}
          >
            {isVideoOn ? <Video className="w-3.5 h-3.5" /> : <VideoOff className="w-3.5 h-3.5" />}
            <span className="hidden sm:inline">{isVideoOn ? 'Cam On' : 'Cam Off'}</span>
          </button>
        )}
        <NeonPillButton
          variant="danger"
          size="sm"
          onClick={onLeave}
          leadingIcon={<PhoneOff className="w-3.5 h-3.5" />}
        >
          Leave
        </NeonPillButton>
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

  const panelContent = (
    <>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-base font-bold font-display tracking-tight">Group Voice &amp; Video Call</h3>
            <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-[var(--zapp-surface)] border border-[var(--zapp-border)] text-[var(--zapp-muted)] tabular-nums">
              {participants.length}/{CALL_LIMITS.MAX_GROUP_CALL_PARTICIPANTS} active
            </span>
            <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/35 text-emerald-400 inline-flex items-center gap-1">
              <Lock className="w-3 h-3" />
              Private · Members Only
            </span>
            {inThisRoomCall && (
              <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-[var(--zapp-surface)] border border-[var(--zapp-border)] inline-flex items-center gap-2">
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
          <p className="text-xs text-[var(--zapp-muted)] mt-1">
            Private call for room members only
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {inThisRoomCall ? (
            <>
              <NeonPillButton
                variant="secondary"
                size="sm"
                onClick={onToggleMute}
                leadingIcon={isMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4 text-cyan-300" />}
                className={
                  isMuted
                    ? 'bg-amber-500/20 border-amber-400/45 text-amber-200 hover:bg-amber-500/30'
                    : ''
                }
              >
                {isMuted ? 'Muted' : 'Mic On'}
              </NeonPillButton>

              <NeonPillButton
                variant={isVideoOn ? 'primary' : 'secondary'}
                size="sm"
                onClick={onToggleVideo}
                leadingIcon={isVideoOn ? <Video className="w-4 h-4" /> : <VideoOff className="w-4 h-4" />}
              >
                {isVideoOn ? 'Video On' : 'Video Off'}
              </NeonPillButton>

              {isVideoOn && (
                <NeonPillButton
                  variant="icon"
                  size="sm"
                  onClick={onSwitchCamera}
                  aria-label="Flip camera"
                >
                  <SwitchCamera className="w-4 h-4 text-cyan-300" />
                </NeonPillButton>
              )}

              {reality && (
                <NeonPillButton
                  variant={reality.appliedSettings.mode !== 'normal' ? 'primary' : 'secondary'}
                  size="sm"
                  onClick={() => setShowRealitySheet(true)}
                  aria-label="Open Reality backgrounds"
                  leadingIcon={<Sparkles className="w-4 h-4" />}
                >
                  Reality
                </NeonPillButton>
              )}

              <NeonPillButton
                variant="icon"
                size="sm"
                onClick={onToggleSpeaker}
                aria-label={isSpeakerOn ? 'Speaker On' : 'Speaker Off'}
                className={isSpeakerOn ? '' : 'opacity-65'}
              >
                {isSpeakerOn ? (
                  <Volume2 className="w-4 h-4 text-cyan-300" />
                ) : (
                  <VolumeX className="w-4 h-4" />
                )}
              </NeonPillButton>

              {hasAnyVideo && (
                <NeonPillButton
                  variant="icon"
                  size="sm"
                  onClick={() => setExpanded((v) => !v)}
                  aria-label={expanded ? 'Exit fullscreen' : 'Fullscreen video grid'}
                >
                  {expanded ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
                </NeonPillButton>
              )}

              <NeonPillButton
                variant="danger"
                size="sm"
                onClick={() => {
                  setExpanded(false);
                  onLeave();
                }}
                leadingIcon={<PhoneOff className="w-4 h-4" />}
              >
                Leave
              </NeonPillButton>
            </>
          ) : (
            <>
              <NeonPillButton
                variant="secondary"
                size="sm"
                disabled={isJoining || atLimit}
                loading={isJoining}
                onClick={onJoinVoice}
                leadingIcon={<Phone className="w-4 h-4 text-cyan-300" />}
              >
                {isJoining ? 'Joining...' : 'Join Voice'}
              </NeonPillButton>
              <NeonPillButton
                variant="primary"
                size="sm"
                disabled={isJoining || atLimit}
                loading={isJoining}
                onClick={onJoinVideo}
                leadingIcon={<Video className="w-4 h-4" />}
              >
                {isJoining ? 'Joining...' : 'Join Video'}
              </NeonPillButton>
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
        <div className="py-7 text-center text-xs text-[var(--zapp-muted)] border border-dashed border-[var(--zapp-border)] rounded-2xl bg-[var(--zapp-surface)]/40">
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
              <GlassSurface
                key={p.uid}
                variant={speaking ? 'elevated' : 'subtle'}
                radius="2xl"
                padding="sm"
                featured={speaking}
                className="flex items-center justify-between gap-3 transition-all"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className={`rounded-full transition-shadow ${speaking ? 'zapp-speaking-ring' : ''}`}>
                    <AvatarHalo
                      photoUrl={u?.photoUrl}
                      name={u?.displayName || 'Member'}
                      size="sm"
                      ring={speaking ? 'cyan' : 'muted'}
                      glow={speaking}
                    />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold truncate">
                      {u?.displayName || 'Member'}
                      {p.uid === myUid ? ' (You)' : ''}
                    </p>
                    <p className={`text-[11px] ${speaking ? 'text-cyan-300 font-medium' : 'text-[var(--zapp-muted)]'}`}>
                      {p.muted ? 'Muted' : speaking ? 'Speaking' : 'Listening'}
                    </p>
                  </div>
                </div>
                {p.muted ? (
                  <MicOff className="w-4 h-4 text-[var(--zapp-muted)] shrink-0" />
                ) : (
                  <Mic className={`w-4 h-4 shrink-0 ${speaking ? 'text-cyan-300' : 'text-[var(--zapp-muted)]'}`} />
                )}
              </GlassSurface>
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
    </>
  );

  if (expanded) {
    return (
      <div className="fixed inset-0 z-[80] bg-[var(--zapp-bg)] p-4 sm:p-6 flex flex-col justify-between gap-4 overflow-y-auto zapp-enter">
        {panelContent}
      </div>
    );
  }

  return (
    <GlassSurface variant="base" radius="3xl" padding="md" className="space-y-4 zapp-enter">
      {panelContent}
    </GlassSurface>
  );
};
