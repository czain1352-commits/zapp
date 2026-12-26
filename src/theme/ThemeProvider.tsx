import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { pickReadableForeground } from './contrastUtils';
import {
  DEFAULT_THEME_ID,
  getSimpleThemeById,
  resolveSimpleThemePalette,
  SIMPLE_THEMES,
  THEME_PRESETS,
} from './themePresets';
import {
  AppearanceMode,
  BackgroundConfig,
  ChatAppearanceConfig,
  ChatPatternType,
  ResolvedChatTheme,
  SimpleThemeDefinition,
  ThemeMode,
  ZappPersonalizationState,
  ZappThemePalette,
  ZappVisualSkin,
} from './themeTypes';
import {
  getMaterialThemeById,
  isMaterialSkinId,
  MaterialThemeDefinition,
} from './materialThemes';
import {
  VISUAL_SKIN_STORAGE_KEY,
  WOODEN_NATURE_COLORS,
  WOODEN_NATURE_ID,
  WOODEN_NATURE_PALETTE,
} from './woodenNatureTheme';

const STORAGE_KEY = 'zapp_simple_theme_v1';
const LEGACY_KEYS_TO_CLEAN = [
  'zapp_visual_studio_v1',
  'zapp_world_theme_active_v1',
  'zapp_world_custom_themes_v1',
];

function sanitizeVisualSkin(raw: unknown): ZappVisualSkin {
  return isMaterialSkinId(raw) ? raw : 'original';
}

function readInitialVisualSkin(): ZappVisualSkin {
  if (typeof window === 'undefined') return 'original';
  try {
    return sanitizeVisualSkin(localStorage.getItem(VISUAL_SKIN_STORAGE_KEY));
  } catch {
    return 'original';
  }
}

export const DEFAULT_BACKGROUND_CONFIG: BackgroundConfig = {
  presetId: 'bg-none',
  customImageDataUrl: null,
  brightness: 100,
  blur: 0,
  opacity: 100,
  gradientEnabled: false,
  gradientColorA: '#0077B6',
  gradientColorB: '#005F92',
};

export const DEFAULT_CHAT_APPEARANCE: ChatAppearanceConfig = {
  defaultWallpaper: { ...DEFAULT_BACKGROUND_CONFIG },
  perChatWallpapers: {},
  activeChatThemeId: null,
  useCustomBubbleColors: false,
  outgoingColor: '#0077B6',
  outgoingGradientEnd: '#005F92',
  outgoingTextColor: '#FFFFFF',
  useBubbleGradient: false,
  incomingColor: '#FFFFFF',
  incomingTextColor: '#111827',
  pattern: 'none',
};

export interface SystemColorSchemeInfo {
  supported: boolean;
  prefersDark: boolean;
}

/**
 * Safely detects the operating system appearance via `prefers-color-scheme`.
 * Falls back safely to Light Mode if detection is unavailable.
 */
export function detectSystemColorScheme(win?: {
  matchMedia?: (query: string) => MediaQueryList;
}): SystemColorSchemeInfo {
  const target = win ?? (typeof window !== 'undefined' ? window : undefined);
  if (!target || typeof target.matchMedia !== 'function') {
    return { supported: false, prefersDark: false };
  }
  try {
    const mq = target.matchMedia('(prefers-color-scheme: dark)');
    if (!mq || typeof mq.matches !== 'boolean') {
      return { supported: false, prefersDark: false };
    }
    return { supported: true, prefersDark: mq.matches };
  } catch {
    return { supported: false, prefersDark: false };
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
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return '0, 119, 182';
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  return `${r}, ${g}, ${b}`;
}

function sanitizeAppearanceMode(raw: unknown): AppearanceMode {
  if (raw === 'light' || raw === 'dark' || raw === 'system') return raw;
  return 'system';
}

function sanitizeChatPattern(raw: unknown): ChatPatternType {
  if (raw === 'dots' || raw === 'grid') return raw;
  return 'none';
}

function createInitialState(): ZappPersonalizationState {
  const fallback: ZappPersonalizationState = {
    themeMode: 'system',
    activePresetId: DEFAULT_THEME_ID,
    customThemes: [],
    appBackground: { ...DEFAULT_BACKGROUND_CONFIG },
    chatAppearance: { ...DEFAULT_CHAT_APPEARANCE },
  };

  if (typeof window === 'undefined') return fallback;

  try {
    // Clean up obsolete Visual Studio / World Theme keys left by earlier versions
    LEGACY_KEYS_TO_CLEAN.forEach((k) => {
      try {
        localStorage.removeItem(k);
      } catch {
        // ignore storage errors
      }
    });

    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<ZappPersonalizationState>;
      const theme = getSimpleThemeById(parsed.activePresetId);
      return {
        themeMode: sanitizeAppearanceMode(parsed.themeMode),
        activePresetId: theme.id,
        customThemes: [],
        appBackground: { ...DEFAULT_BACKGROUND_CONFIG },
        chatAppearance: {
          ...DEFAULT_CHAT_APPEARANCE,
          pattern: sanitizeChatPattern(parsed.chatAppearance?.pattern),
        },
      };
    }

    // One-time migration from previous storage keys
    const legacyRaw = localStorage.getItem('zapp_personalization_v1');
    if (legacyRaw) {
      const parsed = JSON.parse(legacyRaw) as {
        themeMode?: string;
        activePresetId?: string;
      };
      const theme = getSimpleThemeById(parsed.activePresetId);
      const mode = sanitizeAppearanceMode(parsed.themeMode);
      return {
        themeMode: mode,
        activePresetId: theme.id,
        customThemes: [],
        appBackground: { ...DEFAULT_BACKGROUND_CONFIG },
        chatAppearance: { ...DEFAULT_CHAT_APPEARANCE },
      };
    }

    const simpleTheme = localStorage.getItem('zapp_theme');
    if (simpleTheme === 'light' || simpleTheme === 'dark') {
      return {
        ...fallback,
        themeMode: simpleTheme,
      };
    }
  } catch {
    // Fall back safely to defaults
  }

  return fallback;
}

function resolveChatTheme(
  pattern: ChatPatternType,
  palette: ZappThemePalette,
  isDark: boolean,
): ResolvedChatTheme {
  return {
    id: null,
    name: 'Matches App Theme',
    isUsingAppTheme: true,
    isDark,
    background: palette.chatBackground,
    headerBg: palette.navigation,
    headerText: palette.text,
    headerMuted: palette.mutedText,
    inputBg: palette.input,
    inputText: palette.text,
    inputBorder: palette.border,
    outgoingStart: palette.chatBubble,
    outgoingEnd: palette.chatBubble,
    outgoingText: pickReadableForeground(palette.chatBubble, palette.buttonText),
    incomingBubble: palette.receivedBubble,
    incomingText: pickReadableForeground(palette.receivedBubble, palette.receivedText),
    timestampColor: pickReadableForeground(palette.chatBackground, palette.mutedText),
    accent: isDark ? palette.accent : palette.primary,
    border: palette.border,
    useGradient: false,
    pattern,
  };
}

interface ThemeContextValue {
  state: ZappPersonalizationState;
  palette: ZappThemePalette;
  chatTheme: ResolvedChatTheme;
  activeTheme: SimpleThemeDefinition;
  appearanceMode: AppearanceMode;
  visualSkin: ZappVisualSkin;
  isWoodenNature: boolean;
  isMaterialSkin: boolean;
  activeMaterial: MaterialThemeDefinition | null;
  isDark: boolean;
  activeThemeLabel: string;
  systemPrefersDark: boolean;
  systemThemeSupported: boolean;
  setVisualSkin: (skin: ZappVisualSkin) => void;
  applySimpleTheme: (themeId: string, mode: AppearanceMode) => void;
  setThemeMode: (mode: ThemeMode) => void;
  toggleDarkLight: () => void;
  restoreDefaultTheme: () => void;
  resetAllPersonalization: () => void;
  setChatPattern: (pattern: ChatPatternType) => void;
  clearWallpaperImages: () => void;
  importPersonalizationState: (incoming: Partial<ZappPersonalizationState>) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<ZappPersonalizationState>(createInitialState);
  const [visualSkin, setVisualSkinState] = useState<ZappVisualSkin>(readInitialVisualSkin);
  const [systemScheme, setSystemScheme] = useState<SystemColorSchemeInfo>(() =>
    detectSystemColorScheme(),
  );

  const activeMaterial = useMemo(() => getMaterialThemeById(visualSkin), [visualSkin]);
  const isMaterialSkin = activeMaterial !== null;
  const isWoodenNature = visualSkin === WOODEN_NATURE_ID;
  const appearanceMode: AppearanceMode = sanitizeAppearanceMode(state.themeMode);
  const systemPrefersDark = systemScheme.prefersDark;
  const systemThemeSupported = systemScheme.supported;

  // Listen for live OS appearance changes without restart
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      setSystemScheme({ supported: false, prefersDark: false });
      return;
    }
    try {
      const mq = window.matchMedia('(prefers-color-scheme: dark)');
      setSystemScheme({ supported: true, prefersDark: Boolean(mq.matches) });
      const listener = (e: MediaQueryListEvent) => {
        setSystemScheme({ supported: true, prefersDark: Boolean(e.matches) });
      };
      if (typeof mq.addEventListener === 'function') {
        mq.addEventListener('change', listener);
        return () => mq.removeEventListener('change', listener);
      }
      mq.addListener(listener);
      return () => mq.removeListener(listener);
    } catch {
      setSystemScheme({ supported: false, prefersDark: false });
    }
  }, []);

  const isDark = activeMaterial
    ? activeMaterial.isDark
    : appearanceMode === 'system'
      ? systemPrefersDark
      : appearanceMode === 'dark';

  const resolved = useMemo(() => {
    const base = resolveSimpleThemePalette(state.activePresetId, isDark);
    if (isWoodenNature) {
      return {
        theme: base.theme,
        palette: WOODEN_NATURE_PALETTE,
      };
    }
    if (activeMaterial) {
      return {
        theme: base.theme,
        palette: activeMaterial.palette,
      };
    }
    return base;
  }, [state.activePresetId, isDark, isWoodenNature, activeMaterial]);

  const resolvedChatTheme = useMemo(
    () => resolveChatTheme(state.chatAppearance.pattern, resolved.palette, isDark),
    [state.chatAppearance.pattern, resolved.palette, isDark],
  );

  const activeThemeLabel = activeMaterial
    ? activeMaterial.name
    : appearanceMode === 'system'
      ? `${resolved.theme.name} · System (${isDark ? 'Dark' : 'Light'})`
      : `${resolved.theme.name} · ${isDark ? 'Dark' : 'Light'}`;

  // Persist selected theme, appearance mode & visual skin cleanly
  useEffect(() => {
    try {
      localStorage.setItem(VISUAL_SKIN_STORAGE_KEY, visualSkin);
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          themeMode: appearanceMode,
          activePresetId: resolved.theme.id,
          chatAppearance: { pattern: state.chatAppearance.pattern },
        }),
      );
      localStorage.setItem('zapp_theme', isDark ? 'dark' : 'light');
      localStorage.setItem('zapp_theme_bg', resolved.palette.background);
      localStorage.setItem(
        'zapp_theme_color',
        activeMaterial ? activeMaterial.metaThemeColor : resolved.palette.primary,
      );
    } catch {
      // Ignore storage errors
    }
  }, [
    visualSkin,
    activeMaterial,
    appearanceMode,
    resolved.theme.id,
    resolved.palette.background,
    resolved.palette.primary,
    isDark,
    state.chatAppearance.pattern,
  ]);

  // Apply clean semantic CSS variables to <html>
  useEffect(() => {
    const root = document.documentElement;
    const { palette } = resolved;

    if (isDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }

    // Remove all legacy visual/glow/world/soft attributes
    [
      'data-anim',
      'data-glow',
      'data-glow-buttons',
      'data-gradient-buttons',
      'data-glow-borders',
      'data-animated-outlines',
      'data-icon-glow',
      'data-nav-glow',
      'data-world-theme',
      'data-soft-design',
      'data-visual-category',
      'data-soft-style',
      'data-soft-shape',
      'data-soft-icons',
      'data-soft-anim',
      'data-low-perf',
    ].forEach((attr) => root.removeAttribute(attr));

    root.setAttribute('data-theme', activeMaterial ? activeMaterial.id : resolved.theme.id);
    root.setAttribute('data-mode', isDark ? 'dark' : 'light');
    if (activeMaterial) {
      root.setAttribute('data-skin', activeMaterial.id);
      root.setAttribute('data-material', 'true');
    } else {
      root.removeAttribute('data-skin');
      root.removeAttribute('data-material');
    }

    const safeButtonText = pickReadableForeground(palette.button, palette.buttonText);
    const safeCardText = pickReadableForeground(palette.card, palette.text);
    const safeMutedText = pickReadableForeground(palette.card, palette.mutedText);
    const safeReceivedText = pickReadableForeground(palette.receivedBubble, palette.receivedText);
    const safeStats = pickReadableForeground(palette.card, palette.statsColor);
    const safeBadgeText = pickReadableForeground(palette.badgeColor, '#FFFFFF');
    const primaryRgb = hexToRgbTuple(palette.primary);
    const accentRgb = hexToRgbTuple(isDark ? palette.accent : palette.primary);

    const vars: Record<string, string> = {
      '--wn-dark-wood': WOODEN_NATURE_COLORS.darkWood,
      '--wn-natural-wood': WOODEN_NATURE_COLORS.naturalWood,
      '--wn-gold': WOODEN_NATURE_COLORS.goldenYellow,
      '--wn-cream': WOODEN_NATURE_COLORS.cream,
      '--wn-leaf': WOODEN_NATURE_COLORS.leafGreen,
      '--wn-deep-brown': WOODEN_NATURE_COLORS.deepBrown,
      '--zapp-primary': palette.primary,
      '--zapp-primary-rgb': primaryRgb,
      '--zapp-secondary': palette.secondary,
      '--zapp-secondary-rgb': hexToRgbTuple(palette.secondary),
      '--zapp-accent': palette.accent,
      '--zapp-bg': palette.background,
      '--zapp-surface': palette.surface,
      '--zapp-card': palette.card,
      '--zapp-card-hover': palette.cardHover,
      '--zapp-banner': palette.banner,
      // Keep glass tokens mapped cleanly to solid card surfaces & normal borders
      '--zapp-glass-bg': palette.card,
      '--zapp-glass-border': palette.border,
      '--zapp-glass-highlight': 'transparent',
      '--zapp-button': palette.button,
      '--zapp-button-text': safeButtonText,
      '--zapp-icon': palette.icon,
      '--zapp-nav': palette.navigation,
      '--zapp-border': palette.border,
      '--zapp-bubble': palette.chatBubble,
      '--zapp-input': palette.input,
      // Keep glow tokens aliased quietly to primary/accent for any legacy CSS references
      '--zapp-glow': isDark ? palette.accent : palette.primary,
      '--zapp-glow-rgb': accentRgb,
      '--zapp-text': safeCardText,
      '--zapp-muted': safeMutedText,
      '--zapp-text-muted': safeMutedText,
      '--zapp-surface-2': palette.surface,
      '--zapp-accent-soft': activeMaterial
        ? activeMaterial.accentSoft
        : `rgba(${primaryRgb}, ${isDark ? 0.18 : 0.1})`,
      '--zapp-received-bubble': palette.receivedBubble,
      '--zapp-received-text': safeReceivedText,
      '--zapp-stats': safeStats,
      '--zapp-badge': palette.badgeColor,
      '--zapp-badge-text': safeBadgeText,
      '--zapp-chat-default-bg': palette.chatBackground,
      // Chat theme tokens match the selected theme cleanly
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
    root.style.backgroundColor = palette.background;

    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute(
        'content',
        activeMaterial ? activeMaterial.metaThemeColor : palette.primary,
      );
    }
  }, [resolved, resolvedChatTheme, isDark, activeMaterial]);

  const value: ThemeContextValue = useMemo(
    () => ({
      state,
      palette: resolved.palette,
      chatTheme: resolvedChatTheme,
      activeTheme: resolved.theme,
      appearanceMode,
      visualSkin,
      isWoodenNature,
      isMaterialSkin,
      activeMaterial,
      isDark,
      activeThemeLabel,
      systemPrefersDark,
      systemThemeSupported,
      setVisualSkin: (skin) => {
        setVisualSkinState(sanitizeVisualSkin(skin));
      },
      applySimpleTheme: (themeId, mode) => {
        const theme = getSimpleThemeById(themeId);
        const safeMode = sanitizeAppearanceMode(mode);
        if (safeMode === 'system') {
          setSystemScheme(detectSystemColorScheme());
        }
        setVisualSkinState('original');
        setState((prev) => ({
          ...prev,
          activePresetId: theme.id,
          themeMode: safeMode,
        }));
      },
      setThemeMode: (mode) => {
        const safeMode = sanitizeAppearanceMode(mode);
        if (safeMode === 'system') {
          setSystemScheme(detectSystemColorScheme());
        }
        setVisualSkinState('original');
        setState((prev) => ({ ...prev, themeMode: safeMode }));
      },
      toggleDarkLight: () => {
        if (isMaterialSkin) {
          setVisualSkinState('original');
          setState((prev) => ({ ...prev, themeMode: isDark ? 'light' : 'dark' }));
          return;
        }
        setState((prev) => ({
          ...prev,
          themeMode: isDark ? 'light' : 'dark',
        }));
      },
      restoreDefaultTheme: () => {
        setSystemScheme(detectSystemColorScheme());
        setVisualSkinState('original');
        setState((prev) => ({
          ...prev,
          themeMode: 'system',
          activePresetId: DEFAULT_THEME_ID,
          chatAppearance: {
            ...prev.chatAppearance,
            pattern: 'none',
          },
        }));
      },
      resetAllPersonalization: () => {
        setSystemScheme(detectSystemColorScheme());
        setVisualSkinState('original');
        setState({
          themeMode: 'system',
          activePresetId: DEFAULT_THEME_ID,
          customThemes: [],
          appBackground: { ...DEFAULT_BACKGROUND_CONFIG },
          chatAppearance: { ...DEFAULT_CHAT_APPEARANCE },
        });
      },
      setChatPattern: (pattern) => {
        setState((prev) => ({
          ...prev,
          chatAppearance: {
            ...prev.chatAppearance,
            pattern: sanitizeChatPattern(pattern),
          },
        }));
      },
      clearWallpaperImages: () => {
        setState((prev) => ({
          ...prev,
          appBackground: { ...DEFAULT_BACKGROUND_CONFIG },
          chatAppearance: {
            ...DEFAULT_CHAT_APPEARANCE,
            pattern: prev.chatAppearance.pattern,
          },
        }));
      },
      importPersonalizationState: (incoming) => {
        const theme = getSimpleThemeById(incoming.activePresetId);
        const mode = sanitizeAppearanceMode(incoming.themeMode);
        setState((prev) => ({
          ...prev,
          themeMode: mode,
          activePresetId: theme.id,
          chatAppearance: {
            ...DEFAULT_CHAT_APPEARANCE,
            pattern: sanitizeChatPattern(incoming.chatAppearance?.pattern),
          },
        }));
      },
    }),
    [
      state,
      resolved,
      resolvedChatTheme,
      appearanceMode,
      visualSkin,
      isWoodenNature,
      isMaterialSkin,
      activeMaterial,
      isDark,
      activeThemeLabel,
      systemPrefersDark,
      systemThemeSupported,
    ],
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

export { SIMPLE_THEMES, THEME_PRESETS };
