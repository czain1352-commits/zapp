export type SoftDesignStyleId =
  | 'plush'
  | 'cotton'
  | 'velvet'
  | 'wool'
  | 'sponge'
  | 'clay'
  | 'jelly'
  | 'feather';

export type SoftButtonShape = 'pill' | 'cushion' | 'squircle' | 'classic';

export type SoftIconStyle = 'soft-filled' | 'embossed' | 'plush-badge' | 'minimal';

export type SoftAnimationLevel = 'off' | 'gentle' | 'bouncy' | 'playful';

export interface SoftDesignStyleDefinition {
  id: SoftDesignStyleId;
  name: string;
  shortLabel: string;
  tagline: string;
  materialNote: string;
  defaultPrimary: string;
  defaultSecondary: string;
  darkCanvas: string;
  darkSurface: string;
  darkCard: string;
  darkNav: string;
  darkInput: string;
  darkBorder: string;
  lightCanvas: string;
  lightSurface: string;
  lightCard: string;
  lightNav: string;
  lightInput: string;
  lightBorder: string;
  recommendedShape: SoftButtonShape;
  recommendedSoftness: number;
  recommendedRadius: number;
  recommendedDepth: number;
  recommendedTexture: number;
  recommendedAnimation: SoftAnimationLevel;
  recommendedIconStyle: SoftIconStyle;
  /** Lightweight inline SVG data-URI micro-pattern (no external network requests). */
  textureDataUri: string;
  textureSize: string;
}

export interface SoftColorPaletteOption {
  id: string;
  name: string;
  primary: string;
  secondary: string;
  darkSurfaceTint: string;
  lightSurfaceTint: string;
}

export interface SoftDesignConfig {
  /** Independent master toggle — strictly false by default so original Zapp design is untouched. */
  enabled: boolean;
  styleId: SoftDesignStyleId;
  buttonShape: SoftButtonShape;
  /** 0..100 softness of button edges, padding cushion & hover rebound */
  buttonSoftness: number;
  /** 8..32 px card/container corner roundness */
  cornerRadius: number;
  /** 0..100 3D shadow and pillow depth */
  depth3d: number;
  /** 0..100 tactile surface texture intensity */
  textureIntensity: number;
  animationLevel: SoftAnimationLevel;
  iconStyle: SoftIconStyle;
  useGradient: boolean;
  /** 'style' uses the selected tactile style's signature colors, or a palette id from SOFT_COLOR_PALETTES, or 'custom' */
  paletteId: string;
  primaryColor: string;
  secondaryColor: string;
  surfaceTint: string;
  useCustomColors: boolean;
}
