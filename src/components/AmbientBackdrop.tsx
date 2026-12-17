import React from 'react';
import { CHAT_PATTERNS, getBackgroundPresetById } from '../theme/backgroundPresets';
import { useZappTheme } from '../theme/ThemeProvider';
import { BackgroundConfig, ChatPatternType } from '../theme/themeTypes';
import { VisualStudioBackdrop } from './VisualStudioBackdrop';

/**
 * Reusable wallpaper & pattern layer usable either full-screen (app background)
 * or inside a conversation container (per-chat or default chat wallpaper).
 */
export const WallpaperCanvas: React.FC<{
  config: BackgroundConfig;
  pattern?: ChatPatternType;
  scope?: 'fixed' | 'absolute';
}> = ({ config, pattern = 'none', scope = 'absolute' }) => {
  const { state } = useZappTheme();
  const preset = getBackgroundPresetById(config.presetId);
  const patternEntry = CHAT_PATTERNS.find((p) => p.id === pattern);

  const hasImage = Boolean(config.customImageDataUrl);
  const hasGradient = config.gradientEnabled;
  const hasPreset = Boolean(preset && preset.cssBackground !== 'transparent');
  const isAnimated = Boolean(preset?.isAnimated && state.animationIntensity !== 'off');

  const baseBackground = hasGradient
    ? `linear-gradient(135deg, ${config.gradientColorA}, ${config.gradientColorB})`
    : hasPreset && preset
      ? preset.cssBackground
      : 'transparent';

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none ${scope} inset-0 overflow-hidden z-0 select-none`}
    >
      {/* Uploaded Custom Wallpaper Image */}
      {hasImage && config.customImageDataUrl && (
        <img
          src={config.customImageDataUrl}
          alt=""
          className="w-full h-full object-cover"
          style={{
            opacity: config.opacity / 100,
            filter: `brightness(${config.brightness}%) blur(${config.blur}px)`,
          }}
        />
      )}

      {/* Preset or Gradient Background */}
      {!hasImage && baseBackground !== 'transparent' && (
        <div
          className={`absolute inset-0 ${isAnimated ? 'zapp-bg-animated' : ''}`}
          style={{
            background: baseBackground,
            opacity: config.opacity / 100,
            filter: `brightness(${config.brightness}%)${config.blur > 0 ? ` blur(${config.blur}px)` : ''}`,
          }}
        />
      )}

      {/* Optional Preset Pattern Overlay */}
      {!hasImage && preset?.patternCss && (
        <div
          className="absolute inset-0"
          style={{
            backgroundImage: preset.patternCss,
            backgroundSize: preset.id === 'bg-geo-grid' ? '32px 32px' : '24px 24px',
            opacity: (config.opacity / 100) * 0.9,
          }}
        />
      )}

      {/* Optional Chat Pattern Overlay */}
      {patternEntry && patternEntry.id !== 'none' && (
        <div
          className="absolute inset-0"
          style={{
            color: 'var(--zapp-accent)',
            opacity: 0.14,
            backgroundImage: patternEntry.css,
            backgroundSize:
              patternEntry.id === 'dots'
                ? '18px 18px'
                : patternEntry.id === 'grid'
                  ? '26px 26px'
                  : patternEntry.id === 'stars'
                    ? '48px 48px'
                    : undefined,
          }}
        />
      )}
    </div>
  );
};

/**
 * Lightweight, GPU-composited ambient lighting and subtle floating particles.
 * Respects user's Background Studio, Glow Studio, and Animation Intensity preferences.
 */
export const AmbientBackdrop: React.FC<{ variant?: 'app' | 'hero' }> = ({ variant = 'app' }) => {
  const { state, visualStudio, isDark } = useZappTheme();
  const useVisualStudioBg =
    visualStudio.enabled && visualStudio.background.source !== 'none';
  const showAmbient =
    !useVisualStudioBg && state.glow.enabled && state.glow.ambientLighting;
  const showParticles =
    !useVisualStudioBg &&
    !visualStudio.lowPerformanceMode &&
    state.animationIntensity !== 'off';

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 overflow-hidden z-0 select-none"
    >
      {useVisualStudioBg ? (
        <VisualStudioBackdrop
          config={visualStudio.background}
          isDark={isDark}
          animationSpeed={visualStudio.animationSpeed}
          lowPerformanceMode={visualStudio.lowPerformanceMode}
          scope="fixed"
        />
      ) : (
        <WallpaperCanvas config={state.appBackground} scope="fixed" />
      )}

      {showAmbient && (
        <>
          <div
            className="zapp-glow-drift absolute -top-32 -right-24 rounded-full blur-3xl"
            style={{
              width: variant === 'hero' ? '440px' : '380px',
              height: variant === 'hero' ? '440px' : '380px',
              background: 'rgba(var(--zapp-glow-rgb), 0.22)',
              opacity: Math.max(0.2, state.glow.intensity / 100),
            }}
          />
          <div
            className="absolute -bottom-36 -left-24 rounded-full blur-3xl"
            style={{
              width: variant === 'hero' ? '400px' : '350px',
              height: variant === 'hero' ? '400px' : '350px',
              background: 'rgba(var(--zapp-secondary-rgb), 0.16)',
              opacity: Math.max(0.15, state.glow.intensity / 110),
            }}
          />
        </>
      )}

      {showParticles && (
        <>
          <span
            className="zapp-float absolute top-[18%] left-[12%] w-1.5 h-1.5 rounded-full"
            style={{ background: 'var(--zapp-accent)', opacity: 0.35, animationDelay: '0s' }}
          />
          <span
            className="zapp-float absolute top-[62%] left-[22%] w-1 h-1 rounded-full"
            style={{ background: 'var(--zapp-secondary)', opacity: 0.4, animationDelay: '2.5s' }}
          />
          <span
            className="zapp-float absolute top-[28%] right-[16%] w-2 h-2 rounded-full"
            style={{ background: 'var(--zapp-glow)', opacity: 0.25, animationDelay: '4s' }}
          />
          <span
            className="zapp-float absolute bottom-[22%] right-[24%] w-1.5 h-1.5 rounded-full"
            style={{ background: 'var(--zapp-accent)', opacity: 0.3, animationDelay: '1.5s' }}
          />
        </>
      )}
    </div>
  );
};
