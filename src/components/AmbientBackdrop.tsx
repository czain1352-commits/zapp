import React from 'react';
import { CHAT_PATTERNS } from '../theme/backgroundPresets';
import { BackgroundConfig, ChatPatternType } from '../theme/themeTypes';

/**
 * Clean, subtle chat background pattern layer (Plain, Dots, or Grid).
 * No uploaded wallpapers, aurora ribbons, animations, or heavy blur effects.
 */
export const WallpaperCanvas: React.FC<{
  config?: BackgroundConfig;
  pattern?: ChatPatternType;
  scope?: 'fixed' | 'absolute';
}> = ({ pattern = 'none', scope = 'absolute' }) => {
  const patternEntry = CHAT_PATTERNS.find((p) => p.id === pattern);
  if (!patternEntry || patternEntry.id === 'none') {
    return null;
  }

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none ${scope} inset-0 overflow-hidden z-0 select-none`}
      style={{
        color: 'var(--zapp-chat-accent, var(--zapp-primary))',
        opacity: 0.08,
        backgroundImage: patternEntry.css,
        backgroundSize: patternEntry.id === 'dots' ? '18px 18px' : '24px 24px',
      }}
    />
  );
};

/**
 * Clean solid app background layer with zero glow, aurora, or animated particles.
 */
export const AmbientBackdrop: React.FC<{ variant?: 'app' | 'hero' }> = () => {
  return null;
};
