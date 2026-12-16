import React from 'react';
import { Lock, Phone, PhoneOff, ShieldAlert, Video, VideoOff, VolumeX } from 'lucide-react';
import { AmbientBackdrop } from '../../components/AmbientBackdrop';
import { UserAvatar } from '../../components/UserAvatar';
import { AppUser, DirectCall } from '../../models/types';

export const IncomingCallOverlay: React.FC<{
  call: DirectCall;
  caller?: AppUser;
  silenced?: boolean;
  onAccept: () => void;
  onDecline: () => void;
  onBlockAndReport?: () => void;
}> = ({ call, caller, silenced, onAccept, onDecline, onBlockAndReport }) => {
  const isVideo = call.callType === 'video';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Incoming ${isVideo ? 'video' : 'voice'} call from ${caller?.displayName || 'Friend'}`}
      className="fixed inset-0 z-[90] flex flex-col items-center justify-between px-6 py-12 bg-[var(--zapp-bg)] text-[var(--zapp-text)] overflow-hidden zapp-enter"
    >
      <AmbientBackdrop variant="hero" />

      {/* Top Encryption & Privacy Badges */}
      <div className="relative z-10 flex flex-col items-center gap-2 text-center">
        <div className="zapp-card px-4 py-1.5 rounded-xl backdrop-blur-md inline-flex items-center gap-2 text-xs font-semibold shadow-lg">
          {isVideo ? (
            <Video className="w-4 h-4 zapp-icon-accent animate-pulse" />
          ) : (
            <Phone className="w-4 h-4 zapp-icon-accent animate-pulse" />
          )}
          <span>{isVideo ? 'Incoming HD Video Call' : 'Incoming Voice Call'}</span>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2">
          <span className="px-3 py-1 rounded-xl bg-emerald-500/15 border border-emerald-400/30 text-emerald-300 text-[11px] font-semibold inline-flex items-center gap-1.5 backdrop-blur-md">
            <Lock className="w-3 h-3" />
            Private Call
          </span>
          {isVideo && (
            <span className="px-3 py-1 rounded-xl bg-[var(--zapp-surface)]/80 border border-[var(--zapp-border)] text-[var(--zapp-muted)] text-[11px] font-semibold inline-flex items-center gap-1.5 backdrop-blur-md">
              <VideoOff className="w-3 h-3" />
              Camera starts off
            </span>
          )}
          {silenced && (
            <span className="px-3 py-1 rounded-xl bg-amber-500/20 border border-amber-400/40 text-amber-200 text-[11px] font-semibold inline-flex items-center gap-1.5 backdrop-blur-md">
              <VolumeX className="w-3 h-3" />
              Silenced
            </span>
          )}
        </div>
      </div>

      {/* Center Caller Info */}
      <div className="relative z-10 flex flex-col items-center text-center">
        <div className="relative flex items-center justify-center mb-8">
          <span
            aria-hidden="true"
            className="zapp-splash-ring absolute w-36 h-36 rounded-full border"
            style={{ borderColor: 'rgba(var(--zapp-glow-rgb), 0.5)' }}
          />
          <span
            aria-hidden="true"
            className="zapp-splash-ring absolute w-36 h-36 rounded-full border"
            style={{ borderColor: 'rgba(var(--zapp-primary-rgb), 0.35)', animationDelay: '0.8s' }}
          />
          <div
            aria-hidden="true"
            className="absolute w-44 h-44 rounded-full blur-2xl"
            style={{
              background:
                'radial-gradient(circle, rgba(var(--zapp-glow-rgb), 0.45) 0%, transparent 70%)',
            }}
          />
          <div
            className="relative rounded-full p-1.5 border-2"
            style={{
              borderColor: 'var(--zapp-primary)',
              boxShadow: '0 18px 48px -10px rgba(var(--zapp-glow-rgb), 0.75)',
            }}
          >
            <UserAvatar
              photoUrl={caller?.photoUrl}
              name={caller?.displayName || 'Friend'}
              size="xl"
            />
          </div>
        </div>

        <h2 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight">
          {caller?.displayName || 'Zapp User'}
        </h2>
        <p className="mt-1.5 text-sm font-medium text-[var(--zapp-muted)]">
          @{caller?.username || 'zapp'} · Ringing...
        </p>
      </div>

      {/* Bottom Controls + Block/Report */}
      <div className="relative z-10 w-full max-w-xs flex flex-col items-center gap-6 pb-2">
        <div className="w-full flex items-center justify-around gap-8">
          <div className="flex flex-col items-center gap-2.5">
            <button
              type="button"
              onClick={onDecline}
              aria-label="Decline call"
              className="w-16 h-16 rounded-full bg-rose-600 hover:bg-rose-500 active:scale-95 text-white flex items-center justify-center shadow-xl shadow-rose-600/35 transition-all"
            >
              <PhoneOff className="w-7 h-7" />
            </button>
            <span className="text-xs font-semibold text-[var(--zapp-muted)]">Decline</span>
          </div>

          <div className="flex flex-col items-center gap-2.5">
            <button
              type="button"
              onClick={onAccept}
              aria-label="Accept call"
              className="w-16 h-16 rounded-full bg-emerald-500 hover:bg-emerald-400 active:scale-95 text-white flex items-center justify-center shadow-xl shadow-emerald-500/40 transition-all animate-pulse"
            >
              <Phone className="w-7 h-7" />
            </button>
            <span className="text-xs font-semibold text-[var(--zapp-text)]">
              {isVideo ? 'Accept (Cam Off)' : 'Accept'}
            </span>
          </div>
        </div>

        {onBlockAndReport && (
          <button
            type="button"
            onClick={onBlockAndReport}
            className="zapp-btn-secondary h-9 px-3.5 rounded-xl text-xs font-semibold text-rose-400 inline-flex items-center gap-1.5"
          >
            <ShieldAlert className="w-3.5 h-3.5" />
            Block or Report Caller
          </button>
        )}
      </div>
    </div>
  );
};
