import {
  SoftAnimationLevel,
  SoftButtonShape,
  SoftDesignStyleId,
  SoftIconStyle,
} from './softDesignTypes';

export type VisualStudioCategory = 'soft' | 'glass';

export type GlassDesignStyleId =
  | 'liquid-glass'
  | 'frosted-glass'
  | 'crystal-glass'
  | 'aurora-glass'
  | 'rainbow-glass'
  | 'dark-glass'
  | 'ice-glass'
  | 'soft-glass';

export type VisualStudioStyleId = SoftDesignStyleId | GlassDesignStyleId;

export type VisualBackgroundSource = 'none' | 'animated' | 'image' | 'video';

export type VisualBackgroundEffectId =
  | 'none'
  | 'nature'
  | 'ocean'
  | 'clouds'
  | 'rain'
  | 'leaves'
  | 'snowfall'
  | 'aurora'
  | 'fireflies';

export type VisualAnimationSpeed = 'off' | 'slow' | 'normal' | 'lively';

export interface GlassDesignStyleDefinition {
  id: GlassDesignStyleId;
  category: 'glass';
  name: string;
  shortLabel: string;
  tagline: string;
  materialNote: string;
  defaultPrimary: string;
  defaultSecondary: string;
  accentGradient: string;
  darkGlassTint: string;
  lightGlassTint: string;
  darkBorderColor: string;
  lightBorderColor: string;
  recommendedTransparency: number; // 10..90 (higher = more transparent)
  recommendedBlur: number; // 0..28 px
  recommendedRadius: number; // 8..32 px
  recommendedDepth: number; // 0..100
  recommendedShape: SoftButtonShape;
  recommendedIconStyle: SoftIconStyle;
  recommendedBackground: VisualBackgroundEffectId;
  /** Optional subtle frost/prism micro-pattern */
  textureDataUri: string;
  textureSize: string;
}

export interface VisualBackgroundEffectDefinition {
  id: VisualBackgroundEffectId;
  name: string;
  subtitle: string;
  gradientDark: string;
  gradientLight: string;
  accentColor: string;
}

export interface VisualBackgroundConfig {
  source: VisualBackgroundSource;
  effectId: VisualBackgroundEffectId;
  /** Compressed data URL for uploaded gallery image (or null if stored in IndexedDB) */
  imageDataUrl: string | null;
  /** IndexedDB key for uploaded video or large image */
  mediaId: string | null;
  mediaLabel: string | null;
  /** 30..140 (%) */
  brightness: number;
  /** 0..24 (px) */
  blur: number;
}

export interface SavedVisualCombination {
  id: string;
  name: string;
  createdAt: number;
  category: VisualStudioCategory;
  styleId: VisualStudioStyleId;
  glassTransparency: number;
  glassBlur: number;
  background: VisualBackgroundConfig;
  paletteId: string;
  primaryColor: string;
  secondaryColor: string;
  useCustomColors: boolean;
}

export interface VisualStudioConfig {
  /** Strictly false by default so original Zapp design is 100% untouched. */
  enabled: boolean;
  category: VisualStudioCategory;
  styleId: VisualStudioStyleId;
  buttonShape: SoftButtonShape;
  buttonSoftness: number; // 0..100
  cornerRadius: number; // 8..32 px
  depth3d: number; // 0..100
  textureIntensity: number; // 0..100
  /** 10..90% — how see-through glass panels are (higher = more transparent) */
  glassTransparency: number;
  /** 0..28 px backdrop blur strength for glass surfaces */
  glassBlur: number;
  animationLevel: SoftAnimationLevel;
  animationSpeed: VisualAnimationSpeed;
  iconStyle: SoftIconStyle;
  useGradient: boolean;
  paletteId: string;
  primaryColor: string;
  secondaryColor: string;
  surfaceTint: string;
  useCustomColors: boolean;
  /** Reduces animations, pauses video backgrounds, and lowers blur cost on weaker devices */
  lowPerformanceMode: boolean;
  background: VisualBackgroundConfig;
  savedCombinations: SavedVisualCombination[];
}
