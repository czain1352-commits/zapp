import React from 'react';
import { Zap } from 'lucide-react';
import { AmbientBackdrop } from './AmbientBackdrop';

interface SplashScreenProps {
  exiting: boolean;
}

/**
 * WhatsApp / Telegram style app launch demo overlay displaying the Zapp icon,
 * name, and smooth reveal transition into the app.
 */
export const SplashScreen: React.FC<SplashScreenProps> = ({ exiting }) => {
  return (
    <div
      role="status"
      aria-label="Opening Zapp"
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-between px-6 py-12 bg-[var(--zapp-bg)] text-[var(--zapp-text)] overflow-hidden transition-all duration-300 ease-out ${
        exiting ? 'opacity-0 scale-[1.03] pointer-events-none' : 'opacity-100 scale-100'
      }`}
    >
      <AmbientBackdrop variant="hero" />

      {/* Top spacer for vertical optical centering */}
      <div className="h-10" aria-hidden="true" />

      {/* Centerpiece App Icon + Wordmark */}
      <div className="relative z-10 flex flex-col items-center text-center">
        <div className="relative flex items-center justify-center mb-6">
          {/* Concentric soft pulse rings */}
          <span
            aria-hidden="true"
            className="zapp-splash-ring absolute w-24 h-24 rounded-[28px] border"
            style={{
              borderColor: 'rgba(var(--zapp-glow-rgb), 0.45)',
            }}
          />
          <span
            aria-hidden="true"
            className="zapp-splash-ring absolute w-24 h-24 rounded-[28px] border"
            style={{
              borderColor: 'rgba(var(--zapp-primary-rgb), 0.35)',
              animationDelay: '0.7s',
            }}
          />

          {/* Ambient spotlight */}
          <div
            aria-hidden="true"
            className="absolute w-36 h-36 rounded-full blur-2xl"
            style={{
              background:
                'radial-gradient(circle, rgba(var(--zapp-glow-rgb), 0.45) 0%, transparent 70%)',
            }}
          />

          {/* Zapp App Icon Squircle */}
          <div
            className="zapp-splash-icon relative w-24 h-24 rounded-[28px] flex items-center justify-center border border-white/20"
            style={{
              background: 'linear-gradient(140deg, var(--zapp-primary) 0%, var(--zapp-secondary) 100%)',
              boxShadow:
                '0 20px 50px -10px rgba(var(--zapp-glow-rgb), 0.72), inset 0 1px 1px rgba(255,255,255,0.35)',
            }}
          >
            <Zap className="w-12 h-12 text-white fill-white drop-shadow-md" />
          </div>
        </div>

        {/* App Name */}
        <h1 className="zapp-splash-text font-display text-4xl sm:text-5xl font-extrabold tracking-tight">
          Zapp
        </h1>

        {/* Short clean tagline */}
        <p className="zapp-splash-sub mt-2 text-sm font-medium text-[var(--zapp-muted)] tracking-wide">
          Messenger &amp; Hangout Rooms
        </p>
      </div>

      {/* Bottom Launch Footer (WhatsApp / Telegram style) */}
      <div className="relative z-10 zapp-splash-sub flex flex-col items-center gap-3 pb-2">
        <div
          className="w-24 h-1 rounded-full overflow-hidden"
          style={{ backgroundColor: 'rgba(var(--zapp-primary-rgb), 0.2)' }}
        >
          <div
            className="zapp-splash-bar h-full w-1/2 rounded-full"
            style={{
              background: 'linear-gradient(90deg, var(--zapp-primary), var(--zapp-secondary))',
            }}
          />
        </div>
        <div className="flex flex-col items-center gap-0.5">
          <span className="text-[10px] uppercase tracking-[0.22em] text-[var(--zapp-muted)] font-semibold">
            Fast • Private • Real-time
          </span>
        </div>
      </div>
    </div>
  );
};
