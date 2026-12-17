import {
  buildSoftDesignCssVars,
  clampSoftDesignConfig,
  getSoftDesignStyleById,
  hexToRgbString,
  isValidHexColor,
  SOFT_COLOR_PALETTES,
  SOFT_DESIGN_STORAGE_KEY,
  SOFT_DESIGN_STYLES,
} from './softDesignPresets';
import {
  SoftAnimationLevel,
  SoftButtonShape,
  SoftDesignStyleId,
  SoftIconStyle,
} from './softDesignTypes';
import {
  GlassDesignStyleDefinition,
  GlassDesignStyleId,
  SavedVisualCombination,
  VisualAnimationSpeed,
  VisualBackgroundConfig,
  VisualBackgroundEffectDefinition,
  VisualBackgroundEffectId,
  VisualBackgroundSource,
  VisualStudioCategory,
  VisualStudioConfig,
  VisualStudioStyleId,
} from './visualStudioTypes';

export const VISUAL_STUDIO_STORAGE_KEY = 'zapp_visual_studio_v1';

function encodeSvg(svg: string): string {
  return `url("data:image/svg+xml,${encodeURIComponent(svg.replace(/\s+/g, ' ').trim())}")`;
}

export const GLASS_DESIGN_STYLES: GlassDesignStyleDefinition[] = [
  {
    id: 'liquid-glass',
    category: 'glass',
    name: 'Liquid Glass',
    shortLabel: 'Liquid',
    tagline: 'Premium fluid transparent glass panels',
    materialNote: 'Smooth refractive liquid rim with luminous specular edge & high clarity',
    defaultPrimary: '#38BDF8',
    defaultSecondary: '#818CF8',
    accentGradient: 'linear-gradient(135deg, #38BDF8 0%, #818CF8 100%)',
    darkGlassTint: '#0F1B33',
    lightGlassTint: '#F2F8FF',
    darkBorderColor: 'rgba(255, 255, 255, 0.28)',
    lightBorderColor: 'rgba(255, 255, 255, 0.78)',
    recommendedTransparency: 66,
    recommendedBlur: 18,
    recommendedRadius: 26,
    recommendedDepth: 74,
    recommendedShape: 'pill',
    recommendedIconStyle: 'embossed',
    recommendedBackground: 'ocean',
    textureDataUri: encodeSvg(
      `<svg xmlns='http://www.w3.org/2000/svg' width='64' height='64' viewBox='0 0 64 64'>
        <path d='M0 24C16 14 32 34 64 18M0 50C20 40 38 58 64 44' fill='none' stroke='white' stroke-opacity='0.14' stroke-width='1.2'/>
      </svg>`,
    ),
    textureSize: '64px 64px',
  },
  {
    id: 'frosted-glass',
    category: 'glass',
    name: 'Frosted Glass',
    shortLabel: 'Frosted',
    tagline: 'Blurred translucent matte-satin glass',
    materialNote: 'Rich diffused frost blur with soft satin micro-grain for easy readability',
    defaultPrimary: '#6366F1',
    defaultSecondary: '#A855F7',
    accentGradient: 'linear-gradient(135deg, #6366F1 0%, #A855F7 100%)',
    darkGlassTint: '#16162A',
    lightGlassTint: '#FFFFFF',
    darkBorderColor: 'rgba(255, 255, 255, 0.22)',
    lightBorderColor: 'rgba(255, 255, 255, 0.72)',
    recommendedTransparency: 52,
    recommendedBlur: 24,
    recommendedRadius: 24,
    recommendedDepth: 62,
    recommendedShape: 'squircle',
    recommendedIconStyle: 'soft-filled',
    recommendedBackground: 'clouds',
    textureDataUri: encodeSvg(
      `<svg xmlns='http://www.w3.org/2000/svg' width='20' height='20' viewBox='0 0 20 20'>
        <circle cx='3' cy='4' r='0.7' fill='white' fill-opacity='0.14'/>
        <circle cx='12' cy='7' r='0.6' fill='white' fill-opacity='0.11'/>
        <circle cx='8' cy='15' r='0.8' fill='white' fill-opacity='0.12'/>
        <circle cx='17' cy='16' r='0.6' fill='white' fill-opacity='0.1'/>
      </svg>`,
    ),
    textureSize: '20px 20px',
  },
  {
    id: 'crystal-glass',
    category: 'glass',
    name: 'Crystal Glass',
    shortLabel: 'Crystal',
    tagline: 'Clear crystal surfaces with crisp reflections',
    materialNote: 'Ultra-clear crystal sheen with sharp diamond-cut specular highlights',
    defaultPrimary: '#06B6D4',
    defaultSecondary: '#60A5FA',
    accentGradient: 'linear-gradient(135deg, #06B6D4 0%, #60A5FA 100%)',
    darkGlassTint: '#0D1C2E',
    lightGlassTint: '#F4FCFF',
    darkBorderColor: 'rgba(224, 247, 255, 0.36)',
    lightBorderColor: 'rgba(255, 255, 255, 0.88)',
    recommendedTransparency: 74,
    recommendedBlur: 12,
    recommendedRadius: 20,
    recommendedDepth: 82,
    recommendedShape: 'squircle',
    recommendedIconStyle: 'embossed',
    recommendedBackground: 'rain',
    textureDataUri: encodeSvg(
      `<svg xmlns='http://www.w3.org/2000/svg' width='48' height='48' viewBox='0 0 48 48'>
        <path d='M0 48L48 0M-12 24L24-12M24 60L60 24' stroke='white' stroke-opacity='0.13' stroke-width='1.1'/>
      </svg>`,
    ),
    textureSize: '48px 48px',
  },
  {
    id: 'aurora-glass',
    category: 'glass',
    name: 'Aurora Glass',
    shortLabel: 'Aurora',
    tagline: 'Glass kissed with flowing northern gradients',
    materialNote: 'Translucent glass infused with emerald, cyan & violet aurora glow',
    defaultPrimary: '#2DD4BF',
    defaultSecondary: '#A855F7',
    accentGradient: 'linear-gradient(135deg, #2DD4BF 0%, #38BDF8 50%, #A855F7 100%)',
    darkGlassTint: '#111F2D',
    lightGlassTint: '#F3FCFB',
    darkBorderColor: 'rgba(94, 234, 212, 0.32)',
    lightBorderColor: 'rgba(255, 255, 255, 0.78)',
    recommendedTransparency: 60,
    recommendedBlur: 20,
    recommendedRadius: 24,
    recommendedDepth: 72,
    recommendedShape: 'pill',
    recommendedIconStyle: 'plush-badge',
    recommendedBackground: 'aurora',
    textureDataUri: encodeSvg(
      `<svg xmlns='http://www.w3.org/2000/svg' width='40' height='40' viewBox='0 0 40 40'>
        <path d='M0 30Q20 10 40 26' fill='none' stroke='white' stroke-opacity='0.14' stroke-width='1.3'/>
      </svg>`,
    ),
    textureSize: '40px 40px',
  },
  {
    id: 'rainbow-glass',
    category: 'glass',
    name: 'Rainbow Glass',
    shortLabel: 'Rainbow',
    tagline: 'Colorful iridescent translucent glass',
    materialNote: 'Prismatic pastel spectrum sheen over crystal-clear translucent panels',
    defaultPrimary: '#F472B6',
    defaultSecondary: '#38BDF8',
    accentGradient: 'linear-gradient(135deg, #F472B6 0%, #FBBF24 38%, #34D399 68%, #60A5FA 100%)',
    darkGlassTint: '#1C1430',
    lightGlassTint: '#FFF7FC',
    darkBorderColor: 'rgba(249, 168, 212, 0.34)',
    lightBorderColor: 'rgba(255, 255, 255, 0.82)',
    recommendedTransparency: 62,
    recommendedBlur: 18,
    recommendedRadius: 26,
    recommendedDepth: 76,
    recommendedShape: 'pill',
    recommendedIconStyle: 'plush-badge',
    recommendedBackground: 'fireflies',
    textureDataUri: encodeSvg(
      `<svg xmlns='http://www.w3.org/2000/svg' width='36' height='36' viewBox='0 0 36 36'>
        <circle cx='10' cy='10' r='5' fill='none' stroke='white' stroke-opacity='0.12' stroke-width='0.9'/>
        <circle cx='28' cy='26' r='4' fill='none' stroke='white' stroke-opacity='0.1' stroke-width='0.9'/>
      </svg>`,
    ),
    textureSize: '36px 36px',
  },
  {
    id: 'dark-glass',
    category: 'glass',
    name: 'Dark Glass',
    shortLabel: 'Dark Glass',
    tagline: 'Elegant smoked obsidian transparent panels',
    materialNote: 'Deep architectural smoked glass with crisp silver hairline borders',
    defaultPrimary: '#94A3B8',
    defaultSecondary: '#6366F1',
    accentGradient: 'linear-gradient(135deg, #475569 0%, #6366F1 100%)',
    darkGlassTint: '#090B14',
    lightGlassTint: '#1E2433',
    darkBorderColor: 'rgba(255, 255, 255, 0.16)',
    lightBorderColor: 'rgba(255, 255, 255, 0.24)',
    recommendedTransparency: 46,
    recommendedBlur: 20,
    recommendedRadius: 22,
    recommendedDepth: 84,
    recommendedShape: 'squircle',
    recommendedIconStyle: 'minimal',
    recommendedBackground: 'rain',
    textureDataUri: encodeSvg(
      `<svg xmlns='http://www.w3.org/2000/svg' width='24' height='24' viewBox='0 0 24 24'>
        <path d='M0 12h24' stroke='white' stroke-opacity='0.06' stroke-width='0.8'/>
      </svg>`,
    ),
    textureSize: '24px 24px',
  },
  {
    id: 'ice-glass',
    category: 'glass',
    name: 'Ice Glass',
    shortLabel: 'Ice',
    tagline: 'Cool icy frosted glacial surfaces',
    materialNote: 'Arctic blue-white frosted crystal lattice with crisp winter rim glow',
    defaultPrimary: '#38BDF8',
    defaultSecondary: '#BAE6FD',
    accentGradient: 'linear-gradient(135deg, #0EA5E9 0%, #7DD3FC 100%)',
    darkGlassTint: '#0D2236',
    lightGlassTint: '#EDF8FF',
    darkBorderColor: 'rgba(186, 230, 253, 0.36)',
    lightBorderColor: 'rgba(255, 255, 255, 0.86)',
    recommendedTransparency: 58,
    recommendedBlur: 22,
    recommendedRadius: 22,
    recommendedDepth: 70,
    recommendedShape: 'cushion',
    recommendedIconStyle: 'embossed',
    recommendedBackground: 'snowfall',
    textureDataUri: encodeSvg(
      `<svg xmlns='http://www.w3.org/2000/svg' width='28' height='28' viewBox='0 0 28 28'>
        <path d='M14 4v20M4 14h20M7 7l14 14M21 7L7 21' stroke='white' stroke-opacity='0.14' stroke-width='0.9'/>
      </svg>`,
    ),
    textureSize: '28px 28px',
  },
  {
    id: 'soft-glass',
    category: 'glass',
    name: 'Soft Glass',
    shortLabel: 'Soft Glass',
    tagline: 'Rounded pillowy glass with gentle shadows',
    materialNote: 'Warm rounded glassmorphism blending pillow softness with gentle blur',
    defaultPrimary: '#C084FC',
    defaultSecondary: '#F472B6',
    accentGradient: 'linear-gradient(135deg, #C084FC 0%, #F472B6 100%)',
    darkGlassTint: '#1D1530',
    lightGlassTint: '#FCF7FF',
    darkBorderColor: 'rgba(255, 255, 255, 0.24)',
    lightBorderColor: 'rgba(255, 255, 255, 0.8)',
    recommendedTransparency: 56,
    recommendedBlur: 18,
    recommendedRadius: 30,
    recommendedDepth: 66,
    recommendedShape: 'pill',
    recommendedIconStyle: 'soft-filled',
    recommendedBackground: 'nature',
    textureDataUri: encodeSvg(
      `<svg xmlns='http://www.w3.org/2000/svg' width='32' height='32' viewBox='0 0 32 32'>
        <circle cx='16' cy='16' r='10' fill='white' fill-opacity='0.05'/>
      </svg>`,
    ),
    textureSize: '32px 32px',
  },
];

export const VISUAL_BACKGROUND_EFFECTS: VisualBackgroundEffectDefinition[] = [
  {
    id: 'none',
    name: 'Clean Surface',
    subtitle: 'Pure theme backdrop',
    gradientDark: 'linear-gradient(135deg, #0E101E 0%, #1B1633 100%)',
    gradientLight: 'linear-gradient(135deg, #F5F7FD 0%, #ECE9FB 100%)',
    accentColor: '#A78BFA',
  },
  {
    id: 'nature',
    name: 'Nature Forest',
    subtitle: 'Sunlit foliage & warm breeze',
    gradientDark: 'linear-gradient(160deg, #081C15 0%, #1B4332 52%, #0D2818 100%)',
    gradientLight: 'linear-gradient(160deg, #D8F3DC 0%, #95D5B2 52%, #B7E4C7 100%)',
    accentColor: '#34D399',
  },
  {
    id: 'ocean',
    name: 'Ocean Waves',
    subtitle: 'Rolling sea waves & shimmer',
    gradientDark: 'linear-gradient(170deg, #041C32 0%, #064663 50%, #0A2E4D 100%)',
    gradientLight: 'linear-gradient(170deg, #BAE6FD 0%, #38BDF8 55%, #0284C7 100%)',
    accentColor: '#38BDF8',
  },
  {
    id: 'clouds',
    name: 'Drifting Clouds',
    subtitle: 'Soft sky clouds in motion',
    gradientDark: 'linear-gradient(180deg, #172554 0%, #312E81 55%, #1E1B4B 100%)',
    gradientLight: 'linear-gradient(180deg, #93C5FD 0%, #DBEAFE 60%, #F0F9FF 100%)',
    accentColor: '#93C5FD',
  },
  {
    id: 'rain',
    name: 'Gentle Rain',
    subtitle: 'Calm rainfall & window mist',
    gradientDark: 'linear-gradient(180deg, #0F172A 0%, #1E293B 55%, #0B1320 100%)',
    gradientLight: 'linear-gradient(180deg, #CBD5E1 0%, #94A3B8 55%, #E2E8F0 100%)',
    accentColor: '#60A5FA',
  },
  {
    id: 'leaves',
    name: 'Falling Leaves',
    subtitle: 'Drifting autumn foliage',
    gradientDark: 'linear-gradient(160deg, #2A1610 0%, #5C2C16 50%, #1F120D 100%)',
    gradientLight: 'linear-gradient(160deg, #FFEDD5 0%, #FED7AA 52%, #FDE68A 100%)',
    accentColor: '#FB923C',
  },
  {
    id: 'snowfall',
    name: 'Snowfall',
    subtitle: 'Soft drifting winter snow',
    gradientDark: 'linear-gradient(180deg, #0B192C 0%, #1E3A5F 52%, #0F253D 100%)',
    gradientLight: 'linear-gradient(180deg, #E0F2FE 0%, #BAE6FD 55%, #F8FAFC 100%)',
    accentColor: '#7DD3FC',
  },
  {
    id: 'aurora',
    name: 'Aurora Sky',
    subtitle: 'Flowing northern light ribbons',
    gradientDark: 'linear-gradient(155deg, #071324 0%, #0E3B43 45%, #2E1065 100%)',
    gradientLight: 'linear-gradient(155deg, #CCFBF1 0%, #BAE6FD 48%, #E9D5FF 100%)',
    accentColor: '#2DD4BF',
  },
  {
    id: 'fireflies',
    name: 'Twilight Fireflies',
    subtitle: 'Warm glowing dusk embers',
    gradientDark: 'linear-gradient(165deg, #140D24 0%, #241645 55%, #0D1B2A 100%)',
    gradientLight: 'linear-gradient(165deg, #FEF3C7 0%, #FDE68A 48%, #DDD6FE 100%)',
    accentColor: '#FBBF24',
  },
];

export const DEFAULT_VISUAL_BACKGROUND: VisualBackgroundConfig = {
  source: 'animated',
  effectId: 'ocean',
  imageDataUrl: null,
  mediaId: null,
  mediaLabel: null,
  brightness: 92,
  blur: 0,
};

export const DEFAULT_VISUAL_STUDIO_CONFIG: VisualStudioConfig = {
  enabled: false,
  category: 'soft',
  styleId: 'plush',
  buttonShape: 'pill',
  buttonSoftness: 88,
  cornerRadius: 26,
  depth3d: 78,
  textureIntensity: 76,
  glassTransparency: 60,
  glassBlur: 18,
  animationLevel: 'bouncy',
  animationSpeed: 'normal',
  iconStyle: 'plush-badge',
  useGradient: true,
  paletteId: 'style',
  primaryColor: '#E879A9',
  secondaryColor: '#A78BFA',
  surfaceTint: '#291E3A',
  useCustomColors: false,
  lowPerformanceMode: false,
  background: {
    source: 'none',
    effectId: 'none',
    imageDataUrl: null,
    mediaId: null,
    mediaLabel: null,
    brightness: 100,
    blur: 0,
  },
  savedCombinations: [],
};

const SOFT_IDS: SoftDesignStyleId[] = SOFT_DESIGN_STYLES.map((s) => s.id);
const GLASS_IDS: GlassDesignStyleId[] = GLASS_DESIGN_STYLES.map((s) => s.id);
const VALID_EFFECTS: VisualBackgroundEffectId[] = VISUAL_BACKGROUND_EFFECTS.map((e) => e.id);
const VALID_SOURCES: VisualBackgroundSource[] = ['none', 'animated', 'image', 'video'];
const VALID_SPEEDS: VisualAnimationSpeed[] = ['off', 'slow', 'normal', 'lively'];
const VALID_SHAPES: SoftButtonShape[] = ['pill', 'cushion', 'squircle', 'classic'];
const VALID_ICONS: SoftIconStyle[] = ['soft-filled', 'embossed', 'plush-badge', 'minimal'];
const VALID_ANIMS: SoftAnimationLevel[] = ['off', 'gentle', 'bouncy', 'playful'];

export function isGlassStyleId(id: string): id is GlassDesignStyleId {
  return (GLASS_IDS as string[]).includes(id);
}

export function isSoftStyleId(id: string): id is SoftDesignStyleId {
  return (SOFT_IDS as string[]).includes(id);
}

export function getGlassDesignStyleById(id: GlassDesignStyleId): GlassDesignStyleDefinition {
  return GLASS_DESIGN_STYLES.find((s) => s.id === id) ?? GLASS_DESIGN_STYLES[0];
}

export function getVisualStyleMeta(id: VisualStudioStyleId): {
  id: VisualStudioStyleId;
  category: VisualStudioCategory;
  name: string;
  shortLabel: string;
  tagline: string;
  materialNote: string;
  defaultPrimary: string;
  defaultSecondary: string;
} {
  if (isGlassStyleId(id)) {
    const g = getGlassDesignStyleById(id);
    return {
      id: g.id,
      category: 'glass',
      name: g.name,
      shortLabel: g.shortLabel,
      tagline: g.tagline,
      materialNote: g.materialNote,
      defaultPrimary: g.defaultPrimary,
      defaultSecondary: g.defaultSecondary,
    };
  }
  const s = getSoftDesignStyleById(id);
  return {
    id: s.id,
    category: 'soft',
    name: s.name,
    shortLabel: s.shortLabel,
    tagline: s.tagline,
    materialNote: s.materialNote,
    defaultPrimary: s.defaultPrimary,
    defaultSecondary: s.defaultSecondary,
  };
}

export function getVisualBackgroundEffectById(
  id: VisualBackgroundEffectId,
): VisualBackgroundEffectDefinition {
  return VISUAL_BACKGROUND_EFFECTS.find((e) => e.id === id) ?? VISUAL_BACKGROUND_EFFECTS[0];
}

function clamp(n: number, min: number, max: number): number {
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, Math.round(n)));
}

function scaleGlassTexture(dataUri: string, intensityPct: number): string {
  if (intensityPct <= 0) return 'none';
  const mult = intensityPct / 100;
  return dataUri.replace(
    /(stroke-opacity|fill-opacity)%3D'([0-9.]+)'/g,
    (_m, attr: string, num: string) => {
      const scaled = Math.min(0.4, Math.max(0.02, parseFloat(num) * mult));
      return `${attr}%3D'${scaled.toFixed(3)}'`;
    },
  );
}

export function clampBackgroundConfig(
  raw?: Partial<VisualBackgroundConfig>,
): VisualBackgroundConfig {
  const source: VisualBackgroundSource =
    raw?.source && VALID_SOURCES.includes(raw.source) ? raw.source : 'none';
  const effectId: VisualBackgroundEffectId =
    raw?.effectId && VALID_EFFECTS.includes(raw.effectId) ? raw.effectId : 'none';

  return {
    source,
    effectId,
    imageDataUrl: typeof raw?.imageDataUrl === 'string' ? raw.imageDataUrl : null,
    mediaId: typeof raw?.mediaId === 'string' ? raw.mediaId : null,
    mediaLabel: typeof raw?.mediaLabel === 'string' ? raw.mediaLabel : null,
    brightness: clamp(raw?.brightness ?? 100, 30, 140),
    blur: clamp(raw?.blur ?? 0, 0, 24),
  };
}

export function createConfigForVisualStyle(
  styleId: VisualStudioStyleId,
  base?: Partial<VisualStudioConfig>,
): VisualStudioConfig {
  if (isGlassStyleId(styleId)) {
    const g = getGlassDesignStyleById(styleId);
    const keepCustomBg =
      base?.background &&
      (base.background.source === 'image' ||
        base.background.source === 'video' ||
        (base.background.source === 'animated' && base.background.effectId !== 'none'));

    const defaultGlassBg: VisualBackgroundConfig = {
      source: 'animated',
      effectId: g.recommendedBackground,
      imageDataUrl: null,
      mediaId: null,
      mediaLabel: null,
      brightness: 92,
      blur: 0,
    };

    return clampVisualStudioConfig({
      ...DEFAULT_VISUAL_STUDIO_CONFIG,
      ...base,
      category: 'glass',
      styleId: g.id,
      buttonShape: g.recommendedShape,
      buttonSoftness: g.id === 'soft-glass' ? 86 : 72,
      cornerRadius: g.recommendedRadius,
      depth3d: g.recommendedDepth,
      textureIntensity: 55,
      glassTransparency: g.recommendedTransparency,
      glassBlur: g.recommendedBlur,
      iconStyle: g.recommendedIconStyle,
      animationLevel: g.id === 'soft-glass' ? 'bouncy' : 'gentle',
      animationSpeed: base?.animationSpeed ?? 'normal',
      paletteId: 'style',
      useCustomColors: false,
      primaryColor: g.defaultPrimary,
      secondaryColor: g.defaultSecondary,
      surfaceTint: g.darkGlassTint,
      background: keepCustomBg ? clampBackgroundConfig(base?.background) : defaultGlassBg,
    });
  }

  const s = getSoftDesignStyleById(styleId);
  return clampVisualStudioConfig({
    ...DEFAULT_VISUAL_STUDIO_CONFIG,
    ...base,
    category: 'soft',
    styleId: s.id,
    buttonShape: s.recommendedShape,
    buttonSoftness: s.recommendedSoftness,
    cornerRadius: s.recommendedRadius,
    depth3d: s.recommendedDepth,
    textureIntensity: s.recommendedTexture,
    iconStyle: s.recommendedIconStyle,
    animationLevel: s.recommendedAnimation,
    animationSpeed: base?.animationSpeed ?? 'normal',
    paletteId: 'style',
    useCustomColors: false,
    primaryColor: s.defaultPrimary,
    secondaryColor: s.defaultSecondary,
    surfaceTint: s.darkCard,
    background: base?.background
      ? clampBackgroundConfig(base.background)
      : { ...DEFAULT_VISUAL_STUDIO_CONFIG.background },
  });
}

export function clampVisualStudioConfig(raw: Partial<VisualStudioConfig>): VisualStudioConfig {
  const incomingStyle = raw.styleId;
  const styleId: VisualStudioStyleId =
    incomingStyle && (isGlassStyleId(incomingStyle) || isSoftStyleId(incomingStyle))
      ? incomingStyle
      : raw.category === 'glass'
        ? 'liquid-glass'
        : 'plush';

  const category: VisualStudioCategory = isGlassStyleId(styleId) ? 'glass' : 'soft';
  const meta = getVisualStyleMeta(styleId);

  const buttonShape: SoftButtonShape =
    raw.buttonShape && VALID_SHAPES.includes(raw.buttonShape) ? raw.buttonShape : 'pill';
  const iconStyle: SoftIconStyle =
    raw.iconStyle && VALID_ICONS.includes(raw.iconStyle) ? raw.iconStyle : 'soft-filled';
  const animationLevel: SoftAnimationLevel =
    raw.animationLevel && VALID_ANIMS.includes(raw.animationLevel) ? raw.animationLevel : 'gentle';
  const animationSpeed: VisualAnimationSpeed =
    raw.animationSpeed && VALID_SPEEDS.includes(raw.animationSpeed) ? raw.animationSpeed : 'normal';

  const savedCombinations: SavedVisualCombination[] = Array.isArray(raw.savedCombinations)
    ? raw.savedCombinations
        .filter((c) => c && typeof c.id === 'string' && typeof c.name === 'string')
        .slice(0, 16)
        .map((c) => ({
          id: c.id,
          name: c.name.trim().slice(0, 48) || 'Saved Style',
          createdAt: Number.isFinite(c.createdAt) ? c.createdAt : Date.now(),
          category: isGlassStyleId(c.styleId) ? 'glass' : 'soft',
          styleId:
            isGlassStyleId(c.styleId) || isSoftStyleId(c.styleId) ? c.styleId : 'liquid-glass',
          glassTransparency: clamp(c.glassTransparency ?? 60, 10, 90),
          glassBlur: clamp(c.glassBlur ?? 18, 0, 28),
          background: clampBackgroundConfig(c.background),
          paletteId: typeof c.paletteId === 'string' ? c.paletteId : 'style',
          primaryColor: isValidHexColor(c.primaryColor) ? c.primaryColor : meta.defaultPrimary,
          secondaryColor: isValidHexColor(c.secondaryColor)
            ? c.secondaryColor
            : meta.defaultSecondary,
          useCustomColors: Boolean(c.useCustomColors),
        }))
    : [];

  return {
    enabled: Boolean(raw.enabled),
    category,
    styleId,
    buttonShape,
    buttonSoftness: clamp(raw.buttonSoftness ?? 80, 0, 100),
    cornerRadius: clamp(raw.cornerRadius ?? 24, 8, 32),
    depth3d: clamp(raw.depth3d ?? 74, 0, 100),
    textureIntensity: clamp(raw.textureIntensity ?? 68, 0, 100),
    glassTransparency: clamp(raw.glassTransparency ?? 60, 10, 90),
    glassBlur: clamp(raw.glassBlur ?? 18, 0, 28),
    animationLevel,
    animationSpeed,
    iconStyle,
    useGradient: raw.useGradient ?? true,
    paletteId: typeof raw.paletteId === 'string' && raw.paletteId ? raw.paletteId : 'style',
    primaryColor: isValidHexColor(raw.primaryColor) ? raw.primaryColor : meta.defaultPrimary,
    secondaryColor: isValidHexColor(raw.secondaryColor)
      ? raw.secondaryColor
      : meta.defaultSecondary,
    surfaceTint: isValidHexColor(raw.surfaceTint) ? raw.surfaceTint : '#1D1530',
    useCustomColors: Boolean(raw.useCustomColors),
    lowPerformanceMode: Boolean(raw.lowPerformanceMode),
    background: clampBackgroundConfig(raw.background),
    savedCombinations,
  };
}

export function loadVisualStudioConfig(): VisualStudioConfig {
  if (typeof window === 'undefined') {
    return { ...DEFAULT_VISUAL_STUDIO_CONFIG };
  }
  try {
    const raw = window.localStorage.getItem(VISUAL_STUDIO_STORAGE_KEY);
    if (raw) {
      return clampVisualStudioConfig(JSON.parse(raw) as Partial<VisualStudioConfig>);
    }
    // Seamless migration if user previously configured Soft Design Studio
    const legacy = window.localStorage.getItem(SOFT_DESIGN_STORAGE_KEY);
    if (legacy) {
      const parsedLegacy = JSON.parse(legacy) as Partial<VisualStudioConfig>;
      return clampVisualStudioConfig({ ...parsedLegacy, category: 'soft' });
    }
    return { ...DEFAULT_VISUAL_STUDIO_CONFIG };
  } catch {
    return { ...DEFAULT_VISUAL_STUDIO_CONFIG };
  }
}

export function saveVisualStudioConfig(config: VisualStudioConfig): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      VISUAL_STUDIO_STORAGE_KEY,
      JSON.stringify(clampVisualStudioConfig(config)),
    );
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function resolveVisualStudioColors(
  config: VisualStudioConfig,
  isDark: boolean,
): {
  primary: string;
  secondary: string;
  canvas: string;
  surface: string;
  card: string;
  nav: string;
  input: string;
  border: string;
} {
  const safe = clampVisualStudioConfig(config);
  if (safe.category === 'soft' && isSoftStyleId(safe.styleId)) {
    const def = getSoftDesignStyleById(safe.styleId);
    let primary = def.defaultPrimary;
    let secondary = def.defaultSecondary;
    let card = isDark ? def.darkCard : def.lightCard;
    if (safe.useCustomColors) {
      primary = safe.primaryColor;
      secondary = safe.secondaryColor;
      card = safe.surfaceTint;
    } else if (safe.paletteId !== 'style') {
      const pal = SOFT_COLOR_PALETTES.find((p) => p.id === safe.paletteId);
      if (pal) {
        primary = pal.primary;
        secondary = pal.secondary;
        card = isDark ? pal.darkSurfaceTint : pal.lightSurfaceTint;
      }
    }
    return {
      primary,
      secondary,
      canvas: isDark ? def.darkCanvas : def.lightCanvas,
      surface: isDark ? def.darkSurface : def.lightSurface,
      card,
      nav: isDark ? def.darkNav : def.lightNav,
      input: isDark ? def.darkInput : def.lightInput,
      border: isDark ? def.darkBorder : def.lightBorder,
    };
  }

  const g = getGlassDesignStyleById(isGlassStyleId(safe.styleId) ? safe.styleId : 'liquid-glass');
  let primary = g.defaultPrimary;
  let secondary = g.defaultSecondary;
  let tintHex = isDark ? g.darkGlassTint : g.lightGlassTint;

  if (safe.useCustomColors) {
    primary = safe.primaryColor;
    secondary = safe.secondaryColor;
    tintHex = safe.surfaceTint;
  } else if (safe.paletteId !== 'style') {
    const pal = SOFT_COLOR_PALETTES.find((p) => p.id === safe.paletteId);
    if (pal) {
      primary = pal.primary;
      secondary = pal.secondary;
      tintHex = isDark ? pal.darkSurfaceTint : pal.lightSurfaceTint;
    }
  }

  // Dark Glass stays sleek dark smoked glass even in light mode for its signature aesthetic
  const forceDarkTint = g.id === 'dark-glass';
  const tintRgb = hexToRgbString(forceDarkTint ? g.darkGlassTint : tintHex);

  // Higher glassTransparency (10..90) => lower surface alpha so background shines through
  // Keep safe minimum alpha for text readability over vivid backgrounds
  const cardAlpha = Number(
    Math.max(0.14, Math.min(0.84, 1 - safe.glassTransparency / 105)).toFixed(3),
  );
  const surfaceAlpha = Number(Math.max(0.12, cardAlpha - 0.06).toFixed(3));
  const navAlpha = Number(Math.min(0.86, cardAlpha + 0.1).toFixed(3));
  const inputAlpha = Number(Math.min(0.82, cardAlpha + 0.04).toFixed(3));

  return {
    primary,
    secondary,
    canvas: isDark || forceDarkTint ? '#070B16' : '#EDF4FC',
    surface: `rgba(${tintRgb}, ${surfaceAlpha})`,
    card: `rgba(${tintRgb}, ${cardAlpha})`,
    nav: `rgba(${tintRgb}, ${navAlpha})`,
    input: `rgba(${tintRgb}, ${inputAlpha})`,
    border: isDark || forceDarkTint ? g.darkBorderColor : g.lightBorderColor,
  };
}

export function buildVisualStudioCssVars(
  config: VisualStudioConfig,
  isDark: boolean,
): Record<string, string> {
  const safe = clampVisualStudioConfig(config);

  if (safe.category === 'soft' && isSoftStyleId(safe.styleId)) {
    const softBase = buildSoftDesignCssVars(
      clampSoftDesignConfig({
        enabled: safe.enabled,
        styleId: safe.styleId,
        buttonShape: safe.buttonShape,
        buttonSoftness: safe.buttonSoftness,
        cornerRadius: safe.cornerRadius,
        depth3d: safe.lowPerformanceMode ? Math.min(safe.depth3d, 45) : safe.depth3d,
        textureIntensity: safe.textureIntensity,
        animationLevel: safe.lowPerformanceMode ? 'off' : safe.animationLevel,
        iconStyle: safe.iconStyle,
        useGradient: safe.useGradient,
        paletteId: safe.paletteId,
        primaryColor: safe.primaryColor,
        secondaryColor: safe.secondaryColor,
        surfaceTint: safe.surfaceTint,
        useCustomColors: safe.useCustomColors,
      }),
      isDark,
    );

    return {
      ...softBase,
      '--vs-glass-blur': '0px',
      '--vs-glass-saturate': '100%',
      '--vs-glass-border': softBase['--soft-border'],
      '--vs-glass-sheen': 'none',
      '--vs-anim-duration':
        safe.lowPerformanceMode || safe.animationSpeed === 'off'
          ? '0ms'
          : safe.animationSpeed === 'slow'
            ? '320ms'
            : safe.animationSpeed === 'lively'
              ? '140ms'
              : '200ms',
    };
  }

  // Glass & Transparent Design CSS Tokens
  const g = getGlassDesignStyleById(isGlassStyleId(safe.styleId) ? safe.styleId : 'liquid-glass');
  const colors = resolveVisualStudioColors(safe, isDark);
  const depthFactor = (safe.lowPerformanceMode ? Math.min(safe.depth3d, 40) : safe.depth3d) / 100;
  const softnessFactor = safe.buttonSoftness / 100;
  const effectiveBlur = safe.lowPerformanceMode
    ? Math.min(8, safe.glassBlur)
    : safe.glassBlur;

  const btnRadius =
    safe.buttonShape === 'pill'
      ? '9999px'
      : safe.buttonShape === 'cushion'
        ? `${Math.round(14 + softnessFactor * 14)}px`
        : safe.buttonShape === 'squircle'
          ? `${Math.round(12 + softnessFactor * 8)}px`
          : `${Math.round(8 + softnessFactor * 4)}px`;

  const primaryRgb = hexToRgbString(colors.primary);
  const secondaryRgb = hexToRgbString(colors.secondary);

  const elevY = `${Math.round(4 + depthFactor * 14)}px`;
  const elevBlur = `${Math.round(12 + depthFactor * 26)}px`;
  const elevSpread = `${Math.round(-4 - depthFactor * 4)}px`;

  const btnBg = safe.useGradient
    ? g.id === 'rainbow-glass' && safe.paletteId === 'style' && !safe.useCustomColors
      ? g.accentGradient
      : `linear-gradient(135deg, rgba(${primaryRgb}, 0.82) 0%, rgba(${secondaryRgb}, 0.76) 100%)`
    : `linear-gradient(135deg, rgba(${primaryRgb}, 0.84) 0%, rgba(${primaryRgb}, 0.78) 100%)`;

  const glassSheen =
    g.id === 'aurora-glass'
      ? `linear-gradient(135deg, rgba(${primaryRgb}, 0.22) 0%, rgba(255,255,255,0.06) 45%, rgba(${secondaryRgb}, 0.22) 100%)`
      : g.id === 'rainbow-glass'
        ? 'linear-gradient(130deg, rgba(244,114,182,0.2) 0%, rgba(251,191,36,0.14) 35%, rgba(52,211,153,0.16) 68%, rgba(96,165,250,0.2) 100%)'
        : g.id === 'crystal-glass'
          ? 'linear-gradient(135deg, rgba(255,255,255,0.28) 0%, rgba(255,255,255,0.03) 38%, rgba(255,255,255,0.16) 100%)'
          : g.id === 'ice-glass'
            ? 'linear-gradient(155deg, rgba(224,242,254,0.26) 0%, rgba(125,211,252,0.08) 55%, rgba(255,255,255,0.16) 100%)'
            : 'linear-gradient(150deg, rgba(255,255,255,0.18) 0%, rgba(255,255,255,0.02) 52%, rgba(255,255,255,0.09) 100%)';

  return {
    '--soft-primary': colors.primary,
    '--soft-primary-rgb': primaryRgb,
    '--soft-secondary': colors.secondary,
    '--soft-secondary-rgb': secondaryRgb,
    '--soft-canvas': colors.canvas,
    '--soft-surface': colors.surface,
    '--soft-card': colors.card,
    '--soft-nav': colors.nav,
    '--soft-input': colors.input,
    '--soft-border': colors.border,
    '--soft-radius': `${safe.cornerRadius}px`,
    '--soft-btn-radius': btnRadius,
    '--soft-input-radius': `${Math.max(10, Math.round(safe.cornerRadius * 0.72))}px`,
    '--soft-depth': depthFactor.toFixed(2),
    '--soft-softness': softnessFactor.toFixed(2),
    '--soft-texture-opacity': String(Number((safe.textureIntensity / 100).toFixed(2))),
    '--soft-texture-image': scaleGlassTexture(g.textureDataUri, safe.textureIntensity),
    '--soft-texture-size': g.textureSize,
    '--soft-elev-y': elevY,
    '--soft-elev-blur': elevBlur,
    '--soft-elev-spread': elevSpread,
    '--soft-inset-top': '2px',
    '--soft-inset-bottom': '3px',
    '--soft-btn-bg': btnBg,
    '--soft-highlight': isDark ? 'rgba(255, 255, 255, 0.34)' : 'rgba(255, 255, 255, 0.9)',
    '--soft-shade': isDark ? 'rgba(0, 0, 0, 0.36)' : `rgba(${primaryRgb}, 0.16)`,
    '--soft-drop-shadow': `0 ${elevY} ${elevBlur} ${elevSpread} rgba(0, 0, 0, ${(0.22 + depthFactor * 0.24).toFixed(2)}), 0 4px 18px -6px rgba(${primaryRgb}, ${(0.18 + depthFactor * 0.22).toFixed(2)})`,
    '--vs-glass-blur': `${effectiveBlur}px`,
    '--vs-glass-saturate': safe.lowPerformanceMode ? '120%' : '165%',
    '--vs-glass-border': colors.border,
    '--vs-glass-sheen': glassSheen,
    '--vs-anim-duration':
      safe.lowPerformanceMode || safe.animationSpeed === 'off'
        ? '0ms'
        : safe.animationSpeed === 'slow'
          ? '320ms'
          : safe.animationSpeed === 'lively'
            ? '140ms'
            : '200ms',
  };
}

export function createSavedVisualCombination(
  name: string,
  config: VisualStudioConfig,
): SavedVisualCombination {
  const safe = clampVisualStudioConfig(config);
  const meta = getVisualStyleMeta(safe.styleId);
  return {
    id: `vs-combo-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: name.trim().slice(0, 48) || `${meta.shortLabel} Mix`,
    createdAt: Date.now(),
    category: safe.category,
    styleId: safe.styleId,
    glassTransparency: safe.glassTransparency,
    glassBlur: safe.glassBlur,
    background: { ...safe.background },
    paletteId: safe.paletteId,
    primaryColor: safe.primaryColor,
    secondaryColor: safe.secondaryColor,
    useCustomColors: safe.useCustomColors,
  };
}
