import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { CHAT_THEME_PRESETS, getChatThemePresetById } from './chatThemePresets';
import { isHexColorDark, pickReadableForeground } from './contrastUtils';
import {
  clonePalette,
  DEFAULT_LIGHT_PRESET_ID,
  DEFAULT_THEME_ID,
  getPresetById,
  THEME_PRESETS,
} from './themePresets';
import {
  AnimationIntensity,
  BackgroundConfig,
  ChatAppearanceConfig,
  CustomTheme,
  GlowConfig,
  ResolvedChatTheme,
  ThemeMode,
  ZappPersonalizationState,
  ZappThemePalette,
} from './themeTypes';
import {
  buildVisualStudioCssVars,
  clampVisualStudioConfig,
  createSavedVisualCombination,
  DEFAULT_VISUAL_STUDIO_CONFIG,
  loadVisualStudioConfig,
  resolveVisualStudioColors,
  saveVisualStudioConfig,
} from './visualStudioPresets';
import { SavedVisualCombination, VisualStudioConfig } from './visualStudioTypes';

const STORAGE_KEY = 'zapp_personalization_v1';

export const DEFAULT_BACKGROUND_CONFIG: BackgroundConfig = {
  presetId: 'bg-none',
  customImageDataUrl: null,
  brightness: 100,
  blur: 0,
  opacity: 90,
  gradientEnabled: false,
  gradientColorA: '#7138E8',
  gradientColorB: '#06B6D4',
};

export const DEFAULT_GLOW_CONFIG: GlowConfig = {
  enabled: true,
  color: '#38BDF8',
  intensity: 34,
  size: 16,
  speed: 'normal',
  neonButtons: false,
  gradientButtons: true,
  glowingBorders: true,
  animatedOutlines: false,
  ambientLighting: true,
  iconLighting: false,
  illuminatedNav: false,
};

export const DEFAULT_CHAT_APPEARANCE: ChatAppearanceConfig = {
  defaultWallpaper: { ...DEFAULT_BACKGROUND_CONFIG },
  perChatWallpapers: {},
  activeChatThemeId: null,
  useCustomBubbleColors: false,
  outgoingColor: '#2563EB',
  outgoingGradientEnd: '#4338CA',
  outgoingTextColor: '#FFFFFF',
  useBubbleGradient: true,
  incomingColor: '#192542',
  incomingTextColor: '#F1F5F9',
  pattern: 'none',
};

function createInitialState(): ZappPersonalizationState {
  const defaultPreset = getPresetById(DEFAULT_THEME_ID);
  const legacyDark =
    typeof window !== 'undefined' && localStorage.getItem('zapp_theme') === 'light'
      ? false
      : true;

  const baseState: ZappPersonalizationState = {
    themeMode: legacyDark ? 'dark' : 'light',
    activePresetId: legacyDark ? DEFAULT_THEME_ID : DEFAULT_LIGHT_PRESET_ID,
    activeCustomThemeId: null,
    favoriteThemeIds: ['midnight-sapphire', 'royal-violet', 'aurora'],
    customThemes: [],
    draftCustomPalette: clonePalette(defaultPreset.palette),
    appBackground: { ...DEFAULT_BACKGROUND_CONFIG },
    favoriteBackgroundIds: ['bg-abstract-prism', 'bg-aurora-polar'],
    glow: { ...DEFAULT_GLOW_CONFIG },
    animationIntensity: 'normal',
    chatAppearance: { ...DEFAULT_CHAT_APPEARANCE },
  };

  if (typeof window === 'undefined') return baseState;

  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return baseState;
    const parsed = JSON.parse(raw) as Partial<ZappPersonalizationState>;
    return {
      ...baseState,
      ...parsed,
      draftCustomPalette: {
        ...baseState.draftCustomPalette,
        ...(parsed.draftCustomPalette || {}),
      },
      appBackground: {
        ...baseState.appBackground,
        ...(parsed.appBackground || {}),
      },
      glow: {
        ...baseState.glow,
        ...(parsed.glow || {}),
      },
      chatAppearance: {
        ...baseState.chatAppearance,
        ...(parsed.chatAppearance || {}),
        defaultWallpaper: {
          ...baseState.chatAppearance.defaultWallpaper,
          ...(parsed.chatAppearance?.defaultWallpaper || {}),
        },
        perChatWallpapers: {
          ...(parsed.chatAppearance?.perChatWallpapers || {}),
        },
      },
    };
  } catch {
    return baseState;
  }
}

function hexToRgbTuple(hex: string): string {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return '113, 56, 232';
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  return `${r}, ${g}, ${b}`;
}

function resolvePaletteForMode(
  state: ZappPersonalizationState,
  systemPrefersDark: boolean,
): { palette: ZappThemePalette; isDark: boolean; activeLabel: string } {
  if (state.themeMode === 'custom') {
    const selectedCustom = state.customThemes.find((t) => t.id === state.activeCustomThemeId);
    const palette = selectedCustom ? selectedCustom.palette : state.draftCustomPalette;
    const isDark = selectedCustom ? selectedCustom.isDark : isHexDark(palette.background);
    return {
      palette,
      isDark,
      activeLabel: selectedCustom ? selectedCustom.name : 'Custom Studio Theme',
    };
  }

  const preset = getPresetById(state.activePresetId);
  const wantDark =
    state.themeMode === 'system'
      ? systemPrefersDark
      : state.themeMode === 'dark';

  if (preset.isDark === wantDark) {
    return { palette: preset.palette, isDark: preset.isDark, activeLabel: preset.name };
  }

  // If user keeps a dark preset while choosing Light mode (or vice-versa), preserve their
  // chosen primary/secondary/glow brand colors while adapting canvas & surface contrast cleanly.
  if (!wantDark) {
    return {
      isDark: false,
      activeLabel: `${preset.name} (Light)`,
      palette: {
        ...preset.palette,
        background: '#F6F5FB',
        surface: '#FFFFFF',
        card: '#FFFFFF',
        navigation: '#FFFFFF',
        input: '#F1EFF9',
        border: '#E2DDF3',
        text: '#120D21',
        mutedText: '#5E547A',
        receivedBubble: '#EFEBF9',
        receivedText: '#120D21',
        buttonText: '#FFFFFF',
      },
    };
  }

  return {
    isDark: true,
    activeLabel: `${preset.name} (Dark)`,
    palette: {
      ...preset.palette,
      background: '#090812',
      surface: '#110C1F',
      card: '#171027',
      navigation: '#0D0919',
      input: '#0C0917',
      border: '#322456',
      text: '#FFFFFF',
      mutedText: '#C2B4EA',
      receivedBubble: '#1D1433',
      receivedText: '#FFFFFF',
      buttonText: '#FFFFFF',
    },
  };
}

export function isHexDark(hex: string): boolean {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return true;
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance < 0.55;
}

function resolveChatTheme(
  chatAppearance: ChatAppearanceConfig,
  appPalette: ZappThemePalette,
  appIsDark: boolean,
): ResolvedChatTheme {
  const preset = getChatThemePresetById(chatAppearance.activeChatThemeId);
  const base: Omit<ResolvedChatTheme, 'useGradient' | 'pattern'> = preset
    ? {
        id: preset.id,
        name: preset.name,
        isUsingAppTheme: false,
        isDark: preset.isDark,
        background: preset.background,
        headerBg: preset.headerBg,
        headerText: preset.headerText,
        headerMuted: preset.headerMuted,
        inputBg: preset.inputBg,
        inputText: preset.inputText,
        inputBorder: preset.inputBorder,
        outgoingStart: preset.outgoingStart,
        outgoingEnd: preset.outgoingEnd,
        outgoingText: preset.outgoingText,
        incomingBubble: preset.incomingBubble,
        incomingText: preset.incomingText,
        timestampColor: preset.timestampColor,
        accent: preset.accent,
        border: preset.border,
      }
    : {
        id: null,
        name: 'Matches App Theme',
        isUsingAppTheme: true,
        isDark: appIsDark,
        background: appPalette.background,
        headerBg: appPalette.surface,
        headerText: appPalette.text,
        headerMuted: appPalette.mutedText,
        inputBg: appPalette.input,
        inputText: appPalette.text,
        inputBorder: appPalette.border,
        outgoingStart: appPalette.chatBubble,
        outgoingEnd: appPalette.secondary,
        outgoingText: pickReadableForeground(appPalette.chatBubble, appPalette.buttonText),
        incomingBubble: appPalette.receivedBubble,
        incomingText: pickReadableForeground(appPalette.receivedBubble, appPalette.receivedText),
        timestampColor: pickReadableForeground(appPalette.background, appPalette.mutedText),
        accent: appIsDark ? appPalette.accent : appPalette.primary,
        border: appPalette.border,
      };

  const hasCustom = chatAppearance.useCustomBubbleColors;
  const background =
    hasCustom && chatAppearance.chatBackgroundColor ? chatAppearance.chatBackgroundColor : base.background;
  const headerBg =
    hasCustom && chatAppearance.headerBg ? chatAppearance.headerBg : base.headerBg;
  const inputBg =
    hasCustom && chatAppearance.inputBg ? chatAppearance.inputBg : base.inputBg;
  const outgoingStart =
    hasCustom && chatAppearance.outgoingColor ? chatAppearance.outgoingColor : base.outgoingStart;
  const outgoingEnd =
    hasCustom && chatAppearance.outgoingGradientEnd
      ? chatAppearance.outgoingGradientEnd
      : base.outgoingEnd;
  const incomingBubble =
    hasCustom && chatAppearance.incomingColor ? chatAppearance.incomingColor : base.incomingBubble;

  const headerText = pickReadableForeground(
    headerBg,
    hasCustom && chatAppearance.headerText ? chatAppearance.headerText : base.headerText,
  );
  const inputText = pickReadableForeground(
    inputBg,
    hasCustom && chatAppearance.inputText ? chatAppearance.inputText : base.inputText,
  );
  const outgoingText = pickReadableForeground(
    outgoingStart,
    hasCustom && chatAppearance.outgoingTextColor
      ? chatAppearance.outgoingTextColor
      : base.outgoingText,
  );
  const incomingText = pickReadableForeground(
    incomingBubble,
    hasCustom && chatAppearance.incomingTextColor
      ? chatAppearance.incomingTextColor
      : base.incomingText,
  );
  const timestampColor = pickReadableForeground(
    background,
    hasCustom && chatAppearance.timestampColor
      ? chatAppearance.timestampColor
      : base.timestampColor,
  );
  const accent =
    hasCustom && chatAppearance.accentColor ? chatAppearance.accentColor : base.accent;
  const isDark = isHexColorDark(background);

  return {
    ...base,
    isDark,
    background,
    headerBg,
    headerText,
    headerMuted: pickReadableForeground(headerBg, base.headerMuted),
    inputBg,
    inputText,
    outgoingStart,
    outgoingEnd,
    outgoingText,
    incomingBubble,
    incomingText,
    timestampColor,
    accent,
    useGradient: chatAppearance.useBubbleGradient,
    pattern: chatAppearance.pattern,
  };
}

interface ThemeContextValue {
  state: ZappPersonalizationState;
  palette: ZappThemePalette;
  chatTheme: ResolvedChatTheme;
  isDark: boolean;
  activeThemeLabel: string;
  systemPrefersDark: boolean;
  setThemeMode: (mode: ThemeMode) => void;
  toggleDarkLight: () => void;
  applyThemePreset: (presetId: string) => void;
  toggleFavoriteTheme: (presetId: string) => void;
  restoreDefaultTheme: () => void;
  updateDraftPalette: (patch: Partial<ZappThemePalette>) => void;
  loadPresetIntoCustomStudio: (presetId: string) => void;
  saveCustomTheme: (name: string) => CustomTheme;
  applyCustomTheme: (id: string) => void;
  updateCustomTheme: (id: string, name: string, palette: ZappThemePalette) => void;
  renameCustomTheme: (id: string, name: string) => void;
  deleteCustomTheme: (id: string) => void;
  setAppBackground: (patch: Partial<BackgroundConfig>) => void;
  toggleFavoriteBackground: (bgId: string) => void;
  resetAppBackground: () => void;
  updateGlow: (patch: Partial<GlowConfig>) => void;
  setAnimationIntensity: (intensity: AnimationIntensity) => void;
  updateChatAppearance: (patch: Partial<ChatAppearanceConfig>) => void;
  applyChatThemePreset: (presetId: string) => void;
  resetChatThemeToApp: () => void;
  setChatWallpaper: (chatId: string, config: BackgroundConfig) => void;
  resetChatWallpaper: (chatId: string) => void;
  clearWallpaperImages: () => void;
  importPersonalizationState: (incoming: Partial<ZappPersonalizationState>) => void;
  resetAllPersonalization: () => void;
  visualStudio: VisualStudioConfig;
  applyVisualStudio: (config: VisualStudioConfig) => void;
  setVisualStudioEnabled: (enabled: boolean) => void;
  saveVisualCombination: (name: string, config: VisualStudioConfig) => SavedVisualCombination;
  deleteVisualCombination: (id: string) => void;
  restoreOriginalDesign: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<ZappPersonalizationState>(createInitialState);
  const [visualStudio, setVisualStudio] = useState<VisualStudioConfig>(loadVisualStudioConfig);
  const [systemPrefersDark, setSystemPrefersDark] = useState<boolean>(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(prefers-color-scheme: dark)').matches
      : true,
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const listener = (e: MediaQueryListEvent) => setSystemPrefersDark(e.matches);
    mq.addEventListener('change', listener);
    return () => mq.removeEventListener('change', listener);
  }, []);

  const resolved = useMemo(
    () => resolvePaletteForMode(state, systemPrefersDark),
    [state, systemPrefersDark],
  );

  const resolvedChatTheme = useMemo(
    () => resolveChatTheme(state.chatAppearance, resolved.palette, resolved.isDark),
    [state.chatAppearance, resolved.palette, resolved.isDark],
  );

  // Persist personalization to localStorage safely (debounced to avoid main-thread stalls)
  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const activeBg = visualStudio.enabled
          ? resolveVisualStudioColors(visualStudio, resolved.isDark).canvas
          : resolved.palette.background;
        const activeThemeColor = visualStudio.enabled
          ? resolveVisualStudioColors(visualStudio, resolved.isDark).primary
          : resolved.palette.primary;
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
        localStorage.setItem('zapp_theme', resolved.isDark ? 'dark' : 'light');
        localStorage.setItem('zapp_theme_bg', activeBg);
        localStorage.setItem('zapp_theme_color', activeThemeColor);
      } catch {
        // Ignore quota errors if user uploads an oversized image; core app continues working
      }
    }, 250);
    return () => window.clearTimeout(timer);
  }, [state, resolved.isDark, resolved.palette.background, resolved.palette.primary, visualStudio]);

  // Persist independent Zapp Visual Studio settings separately
  useEffect(() => {
    saveVisualStudioConfig(visualStudio);
  }, [visualStudio]);

  // Apply semantic CSS variables, dark class, animation mode, and glow flags to <html>
  useEffect(() => {
    const root = document.documentElement;
    const { palette, isDark } = resolved;
    const { glow, animationIntensity } = state;

    if (isDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }

    root.setAttribute('data-anim', animationIntensity);
    root.setAttribute('data-glow', glow.enabled ? 'on' : 'off');
    root.setAttribute('data-glow-buttons', glow.enabled && glow.neonButtons ? 'on' : 'off');
    root.setAttribute('data-gradient-buttons', glow.gradientButtons ? 'on' : 'off');
    root.setAttribute('data-glow-borders', glow.enabled && glow.glowingBorders ? 'on' : 'off');
    root.setAttribute('data-animated-outlines', glow.enabled && glow.animatedOutlines ? 'on' : 'off');
    root.setAttribute('data-icon-glow', glow.enabled && glow.iconLighting ? 'on' : 'off');
    root.setAttribute('data-nav-glow', glow.enabled && glow.illuminatedNav ? 'on' : 'off');

    const glowOpacity = glow.enabled ? Math.max(0.08, Math.min(0.85, glow.intensity / 100)) : 0;
    const glowSpeedSec = glow.speed === 'fast' ? '2.4s' : glow.speed === 'slow' ? '7s' : '4.2s';
    const animScale =
      animationIntensity === 'off'
        ? '0'
        : animationIntensity === 'subtle'
          ? '0.65'
          : animationIntensity === 'ultra'
            ? '1.35'
            : '1';

    const safeButtonText = pickReadableForeground(palette.button, palette.buttonText);
    const safeCardText = pickReadableForeground(palette.card, palette.text);
    const safeReceivedText = pickReadableForeground(palette.receivedBubble, palette.receivedText);

    const vars: Record<string, string> = {
      '--zapp-primary': palette.primary,
      '--zapp-primary-rgb': hexToRgbTuple(palette.primary),
      '--zapp-secondary': palette.secondary,
      '--zapp-secondary-rgb': hexToRgbTuple(palette.secondary),
      '--zapp-accent': palette.accent,
      '--zapp-bg': palette.background,
      '--zapp-surface': palette.surface,
      '--zapp-card': palette.card,
      '--zapp-button': palette.button,
      '--zapp-button-text': safeButtonText,
      '--zapp-icon': palette.icon,
      '--zapp-nav': palette.navigation,
      '--zapp-border': palette.border,
      '--zapp-bubble': palette.chatBubble,
      '--zapp-input': palette.input,
      '--zapp-glow': glow.color || palette.glow,
      '--zapp-glow-rgb': hexToRgbTuple(glow.color || palette.glow),
      '--zapp-text': safeCardText,
      '--zapp-muted': palette.mutedText,
      '--zapp-received-bubble': palette.receivedBubble,
      '--zapp-received-text': safeReceivedText,
      '--zapp-glow-size': `${glow.size}px`,
      '--zapp-glow-opacity': String(glowOpacity),
      '--zapp-glow-speed': glowSpeedSec,
      '--zapp-anim-scale': animScale,
      // Scoped Chat Theme CSS Variables (independent from main App theme)
      '--zapp-chat-bg': resolvedChatTheme.background,
      '--zapp-chat-header': resolvedChatTheme.headerBg,
      '--zapp-chat-header-text': resolvedChatTheme.headerText,
      '--zapp-chat-header-muted': resolvedChatTheme.headerMuted,
      '--zapp-chat-input': resolvedChatTheme.inputBg,
      '--zapp-chat-input-text': resolvedChatTheme.inputText,
      '--zapp-chat-input-border': resolvedChatTheme.inputBorder,
      '--zapp-chat-border': resolvedChatTheme.border,
      '--zapp-chat-accent': resolvedChatTheme.accent,
      '--zapp-chat-timestamp': resolvedChatTheme.timestampColor,
      '--zapp-chat-out-start': resolvedChatTheme.outgoingStart,
      '--zapp-chat-out-end': resolvedChatTheme.outgoingEnd,
      '--zapp-chat-out-text': resolvedChatTheme.outgoingText,
      '--zapp-chat-in-bg': resolvedChatTheme.incomingBubble,
      '--zapp-chat-in-text': resolvedChatTheme.incomingText,
    };

    Object.entries(vars).forEach(([k, v]) => root.style.setProperty(k, v));

    // Independent Zapp Visual Studio layer — strictly inactive unless manually enabled
    if (visualStudio.enabled) {
      const vsVars = buildVisualStudioCssVars(visualStudio, isDark);
      const vsColors = resolveVisualStudioColors(visualStudio, isDark);

      root.setAttribute('data-soft-design', 'on');
      root.setAttribute('data-visual-category', visualStudio.category);
      root.setAttribute('data-soft-style', visualStudio.styleId);
      root.setAttribute('data-soft-shape', visualStudio.buttonShape);
      root.setAttribute('data-soft-icons', visualStudio.iconStyle);
      root.setAttribute(
        'data-soft-anim',
        visualStudio.lowPerformanceMode ? 'off' : visualStudio.animationLevel,
      );
      root.setAttribute('data-low-perf', visualStudio.lowPerformanceMode ? 'on' : 'off');

      Object.entries(vsVars).forEach(([k, v]) => root.style.setProperty(k, v));

      // Harmonize semantic palette tokens while preserving readable text contrast
      root.style.setProperty('--zapp-primary', vsColors.primary);
      root.style.setProperty('--zapp-primary-rgb', hexToRgbTuple(vsColors.primary));
      root.style.setProperty('--zapp-secondary', vsColors.secondary);
      root.style.setProperty('--zapp-secondary-rgb', hexToRgbTuple(vsColors.secondary));
      root.style.setProperty('--zapp-button', vsColors.primary);
      root.style.setProperty('--zapp-bubble', vsColors.primary);
      root.style.setProperty('--zapp-glow', vsColors.primary);
      root.style.setProperty('--zapp-glow-rgb', hexToRgbTuple(vsColors.primary));
      root.style.setProperty('--zapp-bg', vsColors.canvas);
      root.style.setProperty('--zapp-surface', vsColors.surface);
      root.style.setProperty('--zapp-card', vsColors.card);
      root.style.setProperty('--zapp-nav', vsColors.nav);
      root.style.setProperty('--zapp-input', vsColors.input);
      root.style.setProperty('--zapp-border', vsColors.border);

      // Dark Glass keeps crisp light text even if user was in light mode
      if (visualStudio.styleId === 'dark-glass') {
        root.style.setProperty('--zapp-text', '#F8FAFC');
        root.style.setProperty('--zapp-muted', '#CBD5E1');
        root.style.setProperty('--zapp-received-bubble', 'rgba(15, 23, 42, 0.56)');
        root.style.setProperty('--zapp-received-text', '#F8FAFC');
      }
    } else {
      root.removeAttribute('data-soft-design');
      root.removeAttribute('data-visual-category');
      root.removeAttribute('data-soft-style');
      root.removeAttribute('data-soft-shape');
      root.removeAttribute('data-soft-icons');
      root.removeAttribute('data-soft-anim');
      root.removeAttribute('data-low-perf');
      const cleanupKeys = Object.keys(
        buildVisualStudioCssVars(DEFAULT_VISUAL_STUDIO_CONFIG, isDark),
      );
      cleanupKeys.forEach((k) => root.style.removeProperty(k));
    }

    const activeCanvasBg = visualStudio.enabled
      ? resolveVisualStudioColors(visualStudio, isDark).canvas
      : palette.background;
    root.style.backgroundColor = activeCanvasBg;

    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute(
        'content',
        visualStudio.enabled
          ? resolveVisualStudioColors(visualStudio, isDark).primary
          : palette.primary,
      );
    }
  }, [resolved, resolvedChatTheme, state, visualStudio]);

  const value: ThemeContextValue = useMemo(
    () => ({
      state,
      palette: resolved.palette,
      chatTheme: resolvedChatTheme,
      isDark: resolved.isDark,
      activeThemeLabel: resolved.activeLabel,
      systemPrefersDark,
      setThemeMode: (themeMode) => {
        setState((prev) => ({ ...prev, themeMode }));
      },
      toggleDarkLight: () => {
        setState((prev) => {
          const nextIsDark = !resolved.isDark;
          return {
            ...prev,
            themeMode: nextIsDark ? 'dark' : 'light',
          };
        });
      },
      applyThemePreset: (presetId) => {
        const preset = getPresetById(presetId);
        setState((prev) => ({
          ...prev,
          activePresetId: preset.id,
          themeMode: preset.isDark ? 'dark' : 'light',
          glow: {
            ...prev.glow,
            color: preset.palette.glow,
          },
        }));
      },
      toggleFavoriteTheme: (presetId) => {
        setState((prev) => {
          const exists = prev.favoriteThemeIds.includes(presetId);
          return {
            ...prev,
            favoriteThemeIds: exists
              ? prev.favoriteThemeIds.filter((id) => id !== presetId)
              : [...prev.favoriteThemeIds, presetId],
          };
        });
      },
      restoreDefaultTheme: () => {
        const def = getPresetById(DEFAULT_THEME_ID);
        setState((prev) => ({
          ...prev,
          themeMode: 'dark',
          activePresetId: def.id,
          activeCustomThemeId: null,
          glow: { ...DEFAULT_GLOW_CONFIG, color: def.palette.glow },
        }));
      },
      updateDraftPalette: (patch) => {
        setState((prev) => ({
          ...prev,
          themeMode: 'custom',
          activeCustomThemeId: null,
          draftCustomPalette: {
            ...prev.draftCustomPalette,
            ...patch,
          },
          glow: patch.glow ? { ...prev.glow, color: patch.glow } : prev.glow,
        }));
      },
      loadPresetIntoCustomStudio: (presetId) => {
        const preset = getPresetById(presetId);
        setState((prev) => ({
          ...prev,
          themeMode: 'custom',
          activeCustomThemeId: null,
          draftCustomPalette: clonePalette(preset.palette),
          glow: { ...prev.glow, color: preset.palette.glow },
        }));
      },
      saveCustomTheme: (name) => {
        const trimmed = name.trim() || `My Theme ${state.customThemes.length + 1}`;
        const now = Date.now();
        const created: CustomTheme = {
          id: `custom-${now}`,
          name: trimmed,
          isDark: isHexDark(state.draftCustomPalette.background),
          palette: clonePalette(state.draftCustomPalette),
          createdAt: now,
          updatedAt: now,
        };
        setState((prev) => ({
          ...prev,
          themeMode: 'custom',
          activeCustomThemeId: created.id,
          customThemes: [created, ...prev.customThemes],
        }));
        return created;
      },
      applyCustomTheme: (id) => {
        setState((prev) => {
          const found = prev.customThemes.find((t) => t.id === id);
          if (!found) return prev;
          return {
            ...prev,
            themeMode: 'custom',
            activeCustomThemeId: found.id,
            draftCustomPalette: clonePalette(found.palette),
            glow: { ...prev.glow, color: found.palette.glow },
          };
        });
      },
      updateCustomTheme: (id, name, palette) => {
        setState((prev) => ({
          ...prev,
          customThemes: prev.customThemes.map((t) =>
            t.id === id
              ? {
                  ...t,
                  name: name.trim() || t.name,
                  isDark: isHexDark(palette.background),
                  palette: clonePalette(palette),
                  updatedAt: Date.now(),
                }
              : t,
          ),
        }));
      },
      renameCustomTheme: (id, name) => {
        const trimmed = name.trim();
        if (!trimmed) return;
        setState((prev) => ({
          ...prev,
          customThemes: prev.customThemes.map((t) =>
            t.id === id ? { ...t, name: trimmed, updatedAt: Date.now() } : t,
          ),
        }));
      },
      deleteCustomTheme: (id) => {
        setState((prev) => ({
          ...prev,
          customThemes: prev.customThemes.filter((t) => t.id !== id),
          activeCustomThemeId: prev.activeCustomThemeId === id ? null : prev.activeCustomThemeId,
          themeMode: prev.activeCustomThemeId === id ? 'dark' : prev.themeMode,
        }));
      },
      setAppBackground: (patch) => {
        setState((prev) => ({
          ...prev,
          appBackground: {
            ...prev.appBackground,
            ...patch,
          },
        }));
      },
      toggleFavoriteBackground: (bgId) => {
        setState((prev) => {
          const exists = prev.favoriteBackgroundIds.includes(bgId);
          return {
            ...prev,
            favoriteBackgroundIds: exists
              ? prev.favoriteBackgroundIds.filter((id) => id !== bgId)
              : [...prev.favoriteBackgroundIds, bgId],
          };
        });
      },
      resetAppBackground: () => {
        setState((prev) => ({
          ...prev,
          appBackground: { ...DEFAULT_BACKGROUND_CONFIG },
        }));
      },
      updateGlow: (patch) => {
        setState((prev) => ({
          ...prev,
          glow: {
            ...prev.glow,
            ...patch,
          },
        }));
      },
      setAnimationIntensity: (animationIntensity) => {
        setState((prev) => ({ ...prev, animationIntensity }));
      },
      updateChatAppearance: (patch) => {
        setState((prev) => ({
          ...prev,
          chatAppearance: {
            ...prev.chatAppearance,
            ...patch,
          },
        }));
      },
      applyChatThemePreset: (presetId) => {
        const preset = getChatThemePresetById(presetId);
        if (!preset) return;
        setState((prev) => ({
          ...prev,
          chatAppearance: {
            ...prev.chatAppearance,
            activeChatThemeId: preset.id,
            useCustomBubbleColors: false,
            outgoingColor: preset.outgoingStart,
            outgoingGradientEnd: preset.outgoingEnd,
            outgoingTextColor: preset.outgoingText,
            incomingColor: preset.incomingBubble,
            incomingTextColor: preset.incomingText,
            chatBackgroundColor: preset.background,
            headerBg: preset.headerBg,
            headerText: preset.headerText,
            inputBg: preset.inputBg,
            inputText: preset.inputText,
            timestampColor: preset.timestampColor,
            accentColor: preset.accent,
            pattern: preset.pattern,
          },
        }));
      },
      resetChatThemeToApp: () => {
        setState((prev) => ({
          ...prev,
          chatAppearance: {
            ...prev.chatAppearance,
            activeChatThemeId: null,
            useCustomBubbleColors: false,
            chatBackgroundColor: undefined,
            headerBg: undefined,
            headerText: undefined,
            inputBg: undefined,
            inputText: undefined,
            outgoingTextColor: undefined,
            timestampColor: undefined,
            accentColor: undefined,
            pattern: 'none',
          },
        }));
      },
      setChatWallpaper: (chatId, config) => {
        setState((prev) => ({
          ...prev,
          chatAppearance: {
            ...prev.chatAppearance,
            perChatWallpapers: {
              ...prev.chatAppearance.perChatWallpapers,
              [chatId]: { ...config },
            },
          },
        }));
      },
      resetChatWallpaper: (chatId) => {
        setState((prev) => {
          const next = { ...prev.chatAppearance.perChatWallpapers };
          delete next[chatId];
          return {
            ...prev,
            chatAppearance: {
              ...prev.chatAppearance,
              perChatWallpapers: next,
            },
          };
        });
      },
      clearWallpaperImages: () => {
        setState((prev) => {
          const cleanedPerChat: Record<string, BackgroundConfig> = {};
          Object.entries(prev.chatAppearance.perChatWallpapers).forEach(([id, cfg]) => {
            cleanedPerChat[id] = { ...cfg, customImageDataUrl: null };
          });
          return {
            ...prev,
            appBackground: { ...prev.appBackground, customImageDataUrl: null },
            chatAppearance: {
              ...prev.chatAppearance,
              defaultWallpaper: {
                ...prev.chatAppearance.defaultWallpaper,
                customImageDataUrl: null,
              },
              perChatWallpapers: cleanedPerChat,
            },
          };
        });
      },
      importPersonalizationState: (incoming) => {
        setState((prev) => ({
          ...prev,
          ...incoming,
          draftCustomPalette: {
            ...prev.draftCustomPalette,
            ...(incoming.draftCustomPalette || {}),
          },
          appBackground: {
            ...prev.appBackground,
            ...(incoming.appBackground || {}),
          },
          glow: {
            ...prev.glow,
            ...(incoming.glow || {}),
          },
          chatAppearance: {
            ...prev.chatAppearance,
            ...(incoming.chatAppearance || {}),
            defaultWallpaper: {
              ...prev.chatAppearance.defaultWallpaper,
              ...(incoming.chatAppearance?.defaultWallpaper || {}),
            },
            perChatWallpapers: {
              ...(incoming.chatAppearance?.perChatWallpapers || prev.chatAppearance.perChatWallpapers),
            },
          },
        }));
      },
      resetAllPersonalization: () => {
        const def = getPresetById(DEFAULT_THEME_ID);
        setState({
          themeMode: 'dark',
          activePresetId: def.id,
          activeCustomThemeId: null,
          favoriteThemeIds: ['midnight-sapphire', 'royal-violet', 'aurora'],
          customThemes: [],
          draftCustomPalette: clonePalette(def.palette),
          appBackground: { ...DEFAULT_BACKGROUND_CONFIG },
          favoriteBackgroundIds: ['bg-abstract-prism', 'bg-aurora-polar'],
          glow: { ...DEFAULT_GLOW_CONFIG },
          animationIntensity: 'normal',
          chatAppearance: { ...DEFAULT_CHAT_APPEARANCE },
        });
      },
      visualStudio,
      applyVisualStudio: (nextConfig) => {
        setVisualStudio((prev) =>
          clampVisualStudioConfig({
            ...nextConfig,
            savedCombinations: nextConfig.savedCombinations ?? prev.savedCombinations,
            enabled: true,
          }),
        );
      },
      setVisualStudioEnabled: (enabled) => {
        setVisualStudio((prev) => clampVisualStudioConfig({ ...prev, enabled }));
      },
      saveVisualCombination: (name, config) => {
        const created = createSavedVisualCombination(name, config);
        setVisualStudio((prev) =>
          clampVisualStudioConfig({
            ...prev,
            savedCombinations: [created, ...prev.savedCombinations].slice(0, 16),
          }),
        );
        return created;
      },
      deleteVisualCombination: (id) => {
        setVisualStudio((prev) =>
          clampVisualStudioConfig({
            ...prev,
            savedCombinations: prev.savedCombinations.filter((c) => c.id !== id),
          }),
        );
      },
      restoreOriginalDesign: () => {
        setVisualStudio((prev) => clampVisualStudioConfig({ ...prev, enabled: false }));
      },
    }),
    [state, resolved, resolvedChatTheme, systemPrefersDark, visualStudio],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
};

export function useZappTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useZappTheme must be used inside ThemeProvider');
  }
  return ctx;
}

export { THEME_PRESETS, CHAT_THEME_PRESETS };
