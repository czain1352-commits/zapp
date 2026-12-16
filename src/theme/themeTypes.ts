export type ThemeMode = 'dark' | 'light' | 'system' | 'custom';

export type AnimationIntensity = 'off' | 'subtle' | 'normal' | 'ultra';

export type GlowSpeed = 'slow' | 'normal' | 'fast';

export type ChatPatternType = 'none' | 'dots' | 'grid' | 'diagonal' | 'waves' | 'stars';

export interface ZappThemePalette {
  primary: string;
  secondary: string;
  accent: string;
  background: string;
  surface: string;
  card: string;
  button: string;
  buttonText: string;
  icon: string;
  navigation: string;
  border: string;
  chatBubble: string;
  input: string;
  glow: string;
  text: string;
  mutedText: string;
  receivedBubble: string;
  receivedText: string;
}

export interface ZappThemePreset {
  id: string;
  name: string;
  tagline: string;
  isDark: boolean;
  palette: ZappThemePalette;
}

export interface CustomTheme {
  id: string;
  name: string;
  isDark: boolean;
  palette: ZappThemePalette;
  createdAt: number;
  updatedAt: number;
}

export type BackgroundCategory =
  | 'Premium Abstract'
  | 'Galaxy and Space'
  | 'Aurora and Northern Lights'
  | 'Liquid Gradients'
  | 'Colorful Waves'
  | 'Glassmorphism'
  | 'Dark Luxury'
  | 'Geometric Patterns'
  | 'Nature Inspired'
  | 'Animated Backgrounds'
  | 'Minimal Premium'
  | 'Custom Wallpapers';

export interface BackgroundPreset {
  id: string;
  name: string;
  category: BackgroundCategory;
  cssBackground: string;
  patternCss?: string;
  isAnimated?: boolean;
  isDark: boolean;
}

export interface BackgroundConfig {
  presetId: string | null;
  customImageDataUrl: string | null;
  brightness: number; // 40..150
  blur: number; // 0..24
  opacity: number; // 10..100
  gradientEnabled: boolean;
  gradientColorA: string;
  gradientColorB: string;
}

export interface GlowConfig {
  enabled: boolean;
  color: string;
  intensity: number; // 0..100
  size: number; // 4..36
  speed: GlowSpeed;
  neonButtons: boolean;
  gradientButtons: boolean;
  glowingBorders: boolean;
  animatedOutlines: boolean;
  ambientLighting: boolean;
  iconLighting: boolean;
  illuminatedNav: boolean;
}

export interface ChatAppearanceConfig {
  defaultWallpaper: BackgroundConfig;
  perChatWallpapers: Record<string, BackgroundConfig>;
  useCustomBubbleColors: boolean;
  outgoingColor: string;
  outgoingGradientEnd: string;
  useBubbleGradient: boolean;
  incomingColor: string;
  incomingTextColor: string;
  pattern: ChatPatternType;
}

export interface ZappPersonalizationState {
  themeMode: ThemeMode;
  activePresetId: string;
  activeCustomThemeId: string | null;
  favoriteThemeIds: string[];
  customThemes: CustomTheme[];
  draftCustomPalette: ZappThemePalette;
  appBackground: BackgroundConfig;
  favoriteBackgroundIds: string[];
  glow: GlowConfig;
  animationIntensity: AnimationIntensity;
  chatAppearance: ChatAppearanceConfig;
}
