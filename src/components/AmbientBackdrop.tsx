import React, { Suspense } from 'react';
import { CHAT_PATTERNS, getBackgroundPresetById } from '../theme/backgroundPresets';
import { useZappTheme } from '../theme/ThemeProvider';
import { BackgroundConfig, ChatPatternType } from '../theme/themeTypes';

const LazyVisualStudioBackdrop = React.lazy(() =>
  import('./VisualStudioBackdrop').then((m) => ({ default: m.VisualStudioBackdrop })),
);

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
  const hasPattern = Boolean(patternEntry && patternEntry.id !== 'none');
  const hasPresetPattern = Boolean(!hasImage && preset?.patternCss);

  if (!hasImage && !hasGradient && !hasPreset && !hasPattern && !hasPresetPattern) {
    return null;
  }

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
          loading="lazy"
          decoding="async"
          className="w-full h-full object-cover"
          style={{
            opacity: config.opacity / 100,
            filter:
              config.brightness !== 100 || config.blur > 0
                ? `brightness(${config.brightness}%)${config.blur > 0 ? ` blur(${config.blur}px)` : ''}`
                : undefined,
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
            filter:
              config.brightness !== 100 || config.blur > 0
                ? `brightness(${config.brightness}%)${config.blur > 0 ? ` blur(${config.blur}px)` : ''}`
                : undefined,
          }}
        />
      )}

      {/* Optional Preset Pattern Overlay */}
      {hasPresetPattern && preset?.patternCss && (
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
      {hasPattern && patternEntry && (
        <div
          className="absolute inset-0"
          style={{
            color: 'var(--zapp-chat-accent, var(--zapp-accent))',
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
 * Zero-blur, pure CSS radial-gradient ambient lighting layer.
 * Respects user's Background Studio and Glow Studio preferences without GPU stalls.
 */
export const AmbientBackdrop: React.FC<{ variant?: 'app' | 'hero' }> = ({ variant = 'app' }) => {
  const { state, visualStudio, isDark } = useZappTheme();
  const useVisualStudioBg =
    visualStudio.enabled && visualStudio.background.source !== 'none';
  const showAmbient =
    !useVisualStudioBg && state.glow.enabled && state.glow.ambientLighting;

  const ambientBg = showAmbient
    ? variant === 'hero'
      ? `radial-gradient(640px circle at 88% 8%, rgba(var(--zapp-primary-rgb), ${isDark ? 0.16 : 0.08}), transparent 62%), radial-gradient(560px circle at 10% 92%, rgba(var(--zapp-glow-rgb), ${isDark ? 0.1 : 0.06}), transparent 60%)`
      : `radial-gradient(560px circle at 92% 4%, rgba(var(--zapp-primary-rgb), ${isDark ? 0.1 : 0.05}), transparent 60%), radial-gradient(480px circle at 8% 96%, rgba(var(--zapp-glow-rgb), ${isDark ? 0.07 : 0.04}), transparent 58%)`
    : undefined;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 overflow-hidden z-0 select-none"
      style={ambientBg ? { backgroundImage: ambientBg } : undefined}
    >
      {useVisualStudioBg ? (
        <Suspense fallback={null}>
          <LazyVisualStudioBackdrop
            config={visualStudio.background}
            isDark={isDark}
            animationSpeed={visualStudio.animationSpeed}
            lowPerformanceMode={visualStudio.lowPerformanceMode}
            scope="fixed"
          />
        </Suspense>
      ) : (
        <WallpaperCanvas config={state.appBackground} scope="fixed" />
      )}
    </div>
  );
};
