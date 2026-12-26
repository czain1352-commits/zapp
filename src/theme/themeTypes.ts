export type AppearanceMode = 'light' | 'dark' | 'system';

export type MaterialSkinId =
  | 'wooden-nature'
  | 'ocean-material'
  | 'cloud-material'
  | 'fire-material'
  | 'ice-material'
  | 'crystal-material'
  | 'galaxy-material'
  | 'royal-gold'
  | 'enchanted-forest'
  | 'marble-material'
  | 'electric-material';

export type ZappVisualSkin = 'original' | MaterialSkinId;

export type MaterialThemeCategory = 'all' | 'natural' | 'elemental' | 'luxury' | 'cosmic';

/** Legacy alias kept for backup archive compatibility. */
export type ThemeMode = AppearanceMode | 'custom';

export type ChatPatternType = 'none' | 'dots' | 'grid';

export interface ZappThemePalette {
  primary: string;
  secondary: string;
  accent: string;
  background: string;
  surface: string;
  card: string;
  cardHover: string;
  banner: string;
  button: string;
  buttonText: string;
  icon: string;
  navigation: string;
  border: string;
  chatBubble: string;
  input: string;
  text: string;
  mutedText: string;
  receivedBubble: string;
  receivedText: string;
  chatBackground: string;
  statsColor: string;
  badgeColor: string;
}

export interface SimpleThemeDefinition {
  id: string;
  name: string;
  description: string;
  swatch: string;
  light: ZappThemePalette;
  dark: ZappThemePalette;
}

/** Compatibility shape for code that references flat preset entries. */
export interface ZappThemePreset {
  id: string;
  name: string;
  tagline: string;
  isDark: boolean;
  palette: ZappThemePalette;
}

export interface BackgroundConfig {
  presetId: string | null;
  customImageDataUrl: string | null;
  brightness: number;
  blur: number;
  opacity: number;
  gradientEnabled: boolean;
  gradientColorA: string;
  gradientColorB: string;
}

export interface ChatThemePreset {
  id: string;
  name: string;
  tagline: string;
  isDark: boolean;
  background: string;
  headerBg: string;
  headerText: string;
  headerMuted: string;
  inputBg: string;
  inputText: string;
  inputBorder: string;
  outgoingStart: string;
  outgoingEnd: string;
  outgoingText: string;
  incomingBubble: string;
  incomingText: string;
  timestampColor: string;
  accent: string;
  border: string;
  pattern: ChatPatternType;
}

export interface ResolvedChatTheme {
  id: string | null;
  name: string;
  isUsingAppTheme: boolean;
  isDark: boolean;
  background: string;
  headerBg: string;
  headerText: string;
  headerMuted: string;
  inputBg: string;
  inputText: string;
  inputBorder: string;
  outgoingStart: string;
  outgoingEnd: string;
  outgoingText: string;
  incomingBubble: string;
  incomingText: string;
  timestampColor: string;
  accent: string;
  border: string;
  useGradient: boolean;
  pattern: ChatPatternType;
}

export interface ChatAppearanceConfig {
  defaultWallpaper: BackgroundConfig;
  perChatWallpapers: Record<string, BackgroundConfig>;
  activeChatThemeId?: string | null;
  useCustomBubbleColors: boolean;
  outgoingColor: string;
  outgoingGradientEnd: string;
  outgoingTextColor?: string;
  useBubbleGradient: boolean;
  incomingColor: string;
  incomingTextColor: string;
  chatBackgroundColor?: string;
  headerBg?: string;
  headerText?: string;
  inputBg?: string;
  inputText?: string;
  timestampColor?: string;
  accentColor?: string;
  pattern: ChatPatternType;
}

export interface ZappPersonalizationState {
  themeMode: ThemeMode;
  activePresetId: string;
  customThemes: Array<{ id: string; name: string }>;
  appBackground: BackgroundConfig;
  chatAppearance: ChatAppearanceConfig;
}
