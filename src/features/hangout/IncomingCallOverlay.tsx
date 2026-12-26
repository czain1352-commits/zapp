import React from 'react';
import { Lock, Phone, PhoneOff, ShieldAlert, Video, VideoOff, VolumeX } from 'lucide-react';
import { AmbientBackdrop } from '../../components/AmbientBackdrop';
import { AvatarHalo, NeonPillButton } from '../../components/ui';
import { WoodenLeafCorner } from '../../components/WoodenNatureDecor';
import { MaterialDecorCorner } from '../../components/MaterialDecor';
import { AppUser, DirectCall } from '../../models/types';
import { useZappTheme } from '../../theme/ThemeProvider';

export const IncomingCallOverlay: React.FC<{
  call: DirectCall;
  caller?: AppUser;
  silenced?: boolean;
  onAccept: () => void;
  onDecline: () => void;
  onBlockAndReport?: () => void;
}> = ({ call, caller, silenced, onAccept, onDecline, onBlockAndReport }) => {
  const { isWoodenNature, isMaterialSkin, visualSkin, activeMaterial } = useZappTheme();
  const isVideo = call.callType === 'video';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Incoming ${isVideo ? 'video' : 'voice'} call from ${caller?.displayName || 'Friend'}`}
      className={`fixed inset-0 z-[90] flex flex-col items-center justify-between px-6 py-12 overflow-hidden zapp-enter ${
        isMaterialSkin
          ? 'wn-parchment'
          : 'bg-[var(--zapp-bg)] text-[var(--zapp-text)]'
      }`}
      style={{ paddingTop: 'max(3rem, env(safe-area-inset-top))', paddingBottom: 'max(2.5rem, env(safe-area-inset-bottom))' }}
    >
      {isWoodenNature ? (
        <>
          <WoodenLeafCorner position="tl" size="lg" />
          <WoodenLeafCorner position="tr" size="lg" />
          <WoodenLeafCorner position="bl" size="lg" />
          <WoodenLeafCorner position="br" size="lg" />
        </>
      ) : visualSkin !== 'original' ? (
        <>
          <MaterialDecorCorner skin={visualSkin} position="tl" size="lg" />
          <MaterialDecorCorner skin={visualSkin} position="tr" size="lg" />
          <MaterialDecorCorner skin={visualSkin} position="bl" size="lg" />
          <MaterialDecorCorner skin={visualSkin} position="br" size="lg" />
        </>
      ) : (
        <>
          <AmbientBackdrop variant="hero" />

          {/* Subtle cyan/teal aurora ribbons */}
          <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden">
            <div
              className="zapp-aurora-ribbon absolute -top-24 left-1/2 -translate-x-1/2 w-[140vw] h-[42vh] rounded-full opacity-55"
              style={{
                background:
                  'radial-gradient(ellipse at center, rgba(34,211,238,0.28) 0%, rgba(20,184,166,0.12) 45%, transparent 72%)',
              }}
            />
            <div
              className="absolute -bottom-32 left-1/2 -translate-x-1/2 w-[120vw] h-[38vh] rounded-full blur-3xl opacity-40"
              style={{
                background:
                  'radial-gradient(ellipse at center, rgba(6,182,212,0.25) 0%, rgba(14,116,144,0.1) 55%, transparent 75%)',
              }}
            />
          </div>
        </>
      )}

      {/* Top Encryption & Privacy Badges */}
      <div className="relative z-10 flex flex-col items-center gap-2.5 text-center">
        <div
          className={`px-4 py-1.5 rounded-full inline-flex items-center gap-2 text-xs font-semibold shadow-lg ${
            isMaterialSkin
              ? 'wn-wood-plank border-2'
              : 'zapp-glass-elevated'
          }`}
          style={
            activeMaterial
              ? {
                  borderColor: activeMaterial.preview.barBorder,
                  color: activeMaterial.preview.barText,
                }
              : undefined
          }
        >
          {isVideo ? (
            <Video
              className="w-4 h-4"
              style={{ color: activeMaterial ? activeMaterial.preview.highlightColor : '#67e8f9' }}
            />
          ) : (
            <Phone
              className="w-4 h-4"
              style={{ color: activeMaterial ? activeMaterial.preview.highlightColor : '#67e8f9' }}
            />
          )}
          <span>{isVideo ? 'Incoming HD Video Call' : 'Incoming Voice Call'}</span>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2">
          <span
            className={`px-3 py-1 rounded-full text-[11px] font-semibold inline-flex items-center gap-1.5 ${
              isMaterialSkin
                ? 'wn-unread-badge'
                : 'bg-emerald-500/15 border border-emerald-400/35 text-emerald-300 backdrop-blur-md'
            }`}
          >
            <Lock className="w-3 h-3" />
            Private Call
          </span>
          {isVideo && (
            <span className="zapp-glass px-3 py-1 rounded-full text-[var(--zapp-muted)] text-[11px] font-semibold inline-flex items-center gap-1.5">
              <VideoOff className="w-3 h-3" />
              Camera starts off
            </span>
          )}
          {silenced && (
            <span
              className={`px-3 py-1 rounded-full text-[11px] font-semibold inline-flex items-center gap-1.5 ${
                isMaterialSkin
                  ? 'wn-gold-btn'
                  : 'bg-amber-500/20 border border-amber-400/40 text-amber-200 backdrop-blur-md'
              }`}
            >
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
            className="zapp-splash-ring absolute w-40 h-40 rounded-full border-2"
            style={{
              borderColor: activeMaterial ? activeMaterial.accentColor : 'rgba(34,211,238,0.5)',
            }}
          />
          <span
            aria-hidden="true"
            className="zapp-splash-ring absolute w-40 h-40 rounded-full border"
            style={{
              borderColor: activeMaterial ? activeMaterial.palette.border : 'rgba(45,212,191,0.35)',
              animationDelay: '0.85s',
            }}
          />
          <div
            aria-hidden="true"
            className="absolute w-48 h-48 rounded-full blur-2xl opacity-55"
            style={{
              background: activeMaterial
                ? `radial-gradient(circle, ${activeMaterial.accentSoft} 0%, transparent 72%)`
                : 'radial-gradient(circle, rgba(34,211,238,0.4) 0%, rgba(20,184,166,0.12) 48%, transparent 72%)',
            }}
          />
          <div className="relative">
            <AvatarHalo
              photoUrl={caller?.photoUrl}
              name={caller?.displayName || 'Friend'}
              size="xl"
              ring="cyan"
              glow
            />
          </div>
        </div>

        <h2
          className={`font-display text-3xl sm:text-4xl font-extrabold tracking-tight ${
            isMaterialSkin ? 'text-[var(--zapp-text)]' : 'zapp-title-glow'
          }`}
        >
          {caller?.displayName || 'Zapp User'}
        </h2>
        <p className="mt-2 text-sm font-medium text-[var(--zapp-muted)]">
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
              className="w-[68px] h-[68px] rounded-full bg-rose-600/95 hover:bg-rose-500 active:scale-95 text-white border border-rose-300/35 flex items-center justify-center shadow-[0_0_28px_rgba(244,63,94,0.45)] transition-all"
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
              className="w-[68px] h-[68px] rounded-full bg-emerald-600 hover:bg-emerald-500 active:scale-95 text-white border-2 border-emerald-200/60 flex items-center justify-center shadow-[0_0_32px_rgba(16,185,129,0.55)] transition-all animate-pulse"
            >
              <Phone className="w-7 h-7" />
            </button>
            <span className="text-xs font-semibold text-[var(--zapp-text)]">
              {isVideo ? 'Accept (Cam Off)' : 'Accept'}
            </span>
          </div>
        </div>

        {onBlockAndReport && (
          <NeonPillButton
            variant="secondary"
            size="sm"
            onClick={onBlockAndReport}
            leadingIcon={
              <ShieldAlert className={`w-3.5 h-3.5 ${isWoodenNature ? 'text-rose-700' : 'text-rose-400'}`} />
            }
            className={
              isWoodenNature
                ? 'text-rose-800 border-rose-700/35'
                : 'text-rose-300 hover:text-rose-200 border-rose-400/25'
            }
          >
            Block or Report Caller
          </NeonPillButton>
        )}
      </div>
    </div>
  );
};
