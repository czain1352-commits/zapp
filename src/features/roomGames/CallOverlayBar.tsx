import React, { useEffect, useRef, useState } from 'react';
import {
  Eye,
  EyeOff,
  Mic,
  MicOff,
  Phone,
  PhoneOff,
  Video,
  VideoOff,
} from 'lucide-react';
import { UserAvatar } from '../../components/UserAvatar';
import type { AppUser, CallParticipant } from '../../models/types';
import { attachMediaStreamToVideo } from '../../services/mediaPermissions';

export interface CallOverlayBarProps {
  participants: CallParticipant[];
  usersMap: Record<string, AppUser>;
  myUid: string;
  isMuted: boolean;
  isVideoOn: boolean;
  localStream?: MediaStream | null;
  remoteStreams?: Record<string, MediaStream>;
  micNotice?: string;
  onJoinVoice?: () => void;
  onJoinVideo?: () => void;
  onToggleMute: () => void;
  onToggleVideo: () => void;
  onLeave: () => void;
  maxVisible?: number;
  showCircularVideo?: boolean;
}

const CircularVideoBubble: React.FC<{
  stream: MediaStream | null | undefined;
  user?: AppUser;
  name: string;
  isMe: boolean;
  muted: boolean;
  speaking: boolean;
  videoEnabled: boolean;
  compact: boolean;
}> = ({ stream, user, name, isMe, muted, speaking, videoEnabled, compact }) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const hasLiveVideo = Boolean(
    videoEnabled &&
      stream?.getVideoTracks().some((t) => t.readyState === 'live' && t.enabled),
  );

  useEffect(() => {
    if (!hasLiveVideo || compact) return;
    return attachMediaStreamToVideo(videoRef.current, stream, { muted: true });
  }, [stream, hasLiveVideo, compact]);

  if (compact) {
    return (
      <div
        className={`flex items-center gap-1.5 pr-2.5 pl-1 py-1 rounded-full border shrink-0 transition-all motion-reduce:transition-none ${
          speaking
            ? 'border-[var(--zapp-primary)] bg-[var(--zapp-surface)]'
            : 'border-[var(--zapp-border)] bg-[var(--zapp-surface)]/60'
        }`}
      >
        <div className={`rounded-full p-0.5 ${speaking ? 'zapp-speaking-ring' : ''}`}>
          <UserAvatar photoUrl={user?.photoUrl} name={name} size="xs" />
        </div>
        <span className="text-[11px] font-semibold max-w-[68px] truncate">
          {isMe ? 'You' : name.split(' ')[0]}
        </span>
        {muted ? (
          <MicOff className="w-3 h-3 text-amber-400 shrink-0" />
        ) : (
          <Mic
            className={`w-3 h-3 shrink-0 ${
              speaking ? 'text-emerald-400' : 'text-[var(--zapp-muted)]'
            }`}
          />
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center gap-1 shrink-0">
      <div
        className={`relative w-12 h-12 sm:w-14 sm:h-14 rounded-full overflow-hidden border-2 transition-all motion-reduce:transition-none ${
          speaking
            ? 'border-emerald-400 zapp-speaking-ring'
            : 'border-[var(--zapp-border)]'
        } bg-[var(--zapp-surface)] flex items-center justify-center`}
      >
        {hasLiveVideo ? (
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className={`w-full h-full object-cover ${isMe ? '-scale-x-100' : ''}`}
          />
        ) : (
          <UserAvatar photoUrl={user?.photoUrl} name={name} size="sm" />
        )}
        <span
          aria-hidden="true"
          className="absolute bottom-0 right-0 w-4 h-4 rounded-full bg-black/70 text-white flex items-center justify-center"
        >
          {muted ? (
            <MicOff className="w-2.5 h-2.5 text-amber-400" />
          ) : (
            <Mic
              className={`w-2.5 h-2.5 ${
                speaking ? 'text-emerald-400' : 'text-white/80'
              }`}
            />
          )}
        </span>
      </div>
      <span className="text-[10px] font-semibold max-w-[56px] truncate text-[var(--zapp-text)]">
        {isMe ? 'You' : name.split(' ')[0]}
      </span>
    </div>
  );
};

/**
 * Compact 4-player floating voice/video strip for active Brain Games sessions.
 * Reuses the existing VoiceCallManager in App.tsx so streams never drop or duplicate.
 */
export const CallOverlayBar: React.FC<CallOverlayBarProps> = ({
  participants,
  usersMap,
  myUid,
  isMuted,
  isVideoOn,
  localStream = null,
  remoteStreams = {},
  micNotice = '',
  onJoinVoice,
  onJoinVideo,
  onToggleMute,
  onToggleVideo,
  onLeave,
  maxVisible = 4,
  showCircularVideo = false,
}) => {
  const [videoMinimized, setVideoMinimized] = useState(false);
  const capped = participants.slice(0, Math.min(4, Math.max(1, maxVisible)));
  const overflow = Math.max(0, participants.length - capped.length);

  if (participants.length === 0) {
    if (!onJoinVoice && !onJoinVideo) return null;
    return (
      <div className="zapp-card rounded-2xl px-3.5 py-2.5 border border-[var(--zapp-border)] flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs text-[var(--zapp-muted)]">
          Talk or share video while playing (uses room call)
        </span>
        <div className="flex items-center gap-2">
          {onJoinVoice && (
            <button
              type="button"
              onClick={onJoinVoice}
              className="zapp-btn-secondary min-h-[44px] px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Phone className="w-3.5 h-3.5" />
              Voice
            </button>
          )}
          {onJoinVideo && (
            <button
              type="button"
              onClick={onJoinVideo}
              className="zapp-btn-primary min-h-[44px] px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Video className="w-3.5 h-3.5" />
              Video
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div
      className="zapp-card rounded-2xl px-3 py-2 border border-[var(--zapp-border)] space-y-1.5"
      style={{ paddingBottom: 'max(0.5rem, env(safe-area-inset-bottom))' }}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 overflow-x-auto min-w-0">
          {capped.map((p) => {
            const user = usersMap[p.uid];
            const isMe = p.uid === myUid;
            const muted = isMe ? isMuted : p.muted;
            const speaking = p.speaking && !muted;
            const videoEnabled = isMe ? isVideoOn : Boolean(p.videoEnabled);
            const stream = isMe ? localStream : remoteStreams[p.uid];
            return (
              <CircularVideoBubble
                key={p.uid}
                stream={stream}
                user={user}
                name={user?.displayName || 'Player'}
                isMe={isMe}
                muted={muted}
                speaking={speaking}
                videoEnabled={videoEnabled}
                compact={!showCircularVideo || videoMinimized}
              />
            );
          })}
          {overflow > 0 && (
            <span className="text-[11px] font-semibold text-[var(--zapp-muted)] shrink-0 px-1.5">
              +{overflow}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {showCircularVideo && (
            <button
              type="button"
              onClick={() => setVideoMinimized((v) => !v)}
              aria-label={videoMinimized ? 'Show video bubbles' : 'Hide video bubbles'}
              className="zapp-btn-secondary min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center"
            >
              {videoMinimized ? (
                <Eye className="w-4 h-4" />
              ) : (
                <EyeOff className="w-4 h-4" />
              )}
            </button>
          )}

          <button
            type="button"
            onClick={onToggleMute}
            aria-label={isMuted ? 'Unmute microphone' : 'Mute microphone'}
            className={`min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center border transition-colors ${
              isMuted
                ? 'border-amber-400/50 bg-amber-500/12 text-amber-500 dark:text-amber-300'
                : 'zapp-btn-secondary'
            }`}
          >
            {isMuted ? (
              <MicOff className="w-4 h-4" />
            ) : (
              <Mic className="w-4 h-4 zapp-icon-accent" />
            )}
          </button>

          <button
            type="button"
            onClick={onToggleVideo}
            aria-label={isVideoOn ? 'Turn camera off' : 'Turn camera on'}
            className={`min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center transition-colors ${
              isVideoOn ? 'zapp-btn-primary' : 'zapp-btn-secondary'
            }`}
          >
            {isVideoOn ? (
              <Video className="w-4 h-4" />
            ) : (
              <VideoOff className="w-4 h-4" />
            )}
          </button>

          <button
            type="button"
            onClick={onLeave}
            aria-label="Leave voice call"
            className="min-h-[44px] min-w-[44px] rounded-xl bg-rose-600 hover:bg-rose-700 text-white flex items-center justify-center transition-colors"
          >
            <PhoneOff className="w-4 h-4" />
          </button>
        </div>
      </div>

      {micNotice && (
        <p className="text-[11px] text-amber-600 dark:text-amber-300 leading-snug px-1">
          {micNotice}
        </p>
      )}
    </div>
  );
};

