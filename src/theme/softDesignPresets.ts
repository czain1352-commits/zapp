import {
  SoftAnimationLevel,
  SoftButtonShape,
  SoftColorPaletteOption,
  SoftDesignConfig,
  SoftDesignStyleDefinition,
  SoftDesignStyleId,
  SoftIconStyle,
} from './softDesignTypes';

export const SOFT_DESIGN_STORAGE_KEY = 'zapp_soft_design_v1';

function encodeSvg(svg: string): string {
  return `url("data:image/svg+xml,${encodeURIComponent(svg.replace(/\s+/g, ' ').trim())}")`;
}

export const SOFT_DESIGN_STYLES: SoftDesignStyleDefinition[] = [
  {
    id: 'plush',
    name: 'Plush Mode',
    shortLabel: 'Plush',
    tagline: 'Fluffy fabric & furry cushioned buttons',
    materialNote: 'Microfiber plush weave with puffed pillow lighting & soft fuzz edges',
    defaultPrimary: '#E879A9',
    defaultSecondary: '#A78BFA',
    darkCanvas: '#171121',
    darkSurface: '#21182F',
    darkCard: '#291E3A',
    darkNav: '#1B1427',
    darkInput: '#1D152B',
    darkBorder: '#4C3966',
    lightCanvas: '#FDF6F9',
    lightSurface: '#FFF9FC',
    lightCard: '#FFFFFF',
    lightNav: '#FFF6FA',
    lightInput: '#F9EDF4',
    lightBorder: '#F2D6E4',
    recommendedShape: 'pill',
    recommendedSoftness: 88,
    recommendedRadius: 26,
    recommendedDepth: 78,
    recommendedTexture: 76,
    recommendedAnimation: 'bouncy',
    recommendedIconStyle: 'plush-badge',
    textureDataUri: encodeSvg(
      `<svg xmlns='http://www.w3.org/2000/svg' width='24' height='24' viewBox='0 0 24 24'>
        <path d='M2 5c2-1.5 3.5 1.5 5.5 0M11 3c1.8-1.4 3.2 1.4 5 0M18 7c1.8-1.2 3.2 1.2 5 0M1 14c2-1.5 3.8 1.5 5.8 0M9 12c2-1.6 3.6 1.6 5.6 0M17 16c2-1.5 3.6 1.5 5.6 0M4 21c2-1.5 3.5 1.5 5.5 0M13 20c2-1.5 3.5 1.5 5.5 0' fill='none' stroke='white' stroke-opacity='0.24' stroke-width='1.3' stroke-linecap='round'/>
        <circle cx='5' cy='9' r='1.1' fill='white' fill-opacity='0.14'/>
        <circle cx='16' cy='10' r='1.2' fill='white' fill-opacity='0.12'/>
        <circle cx='11' cy='17' r='1.1' fill='white' fill-opacity='0.15'/>
        <circle cx='21' cy='21' r='1' fill='white' fill-opacity='0.13'/>
      </svg>`,
    ),
    textureSize: '24px 24px',
  },
  {
    id: 'cotton',
    name: 'Cotton Mode',
    shortLabel: 'Cotton',
    tagline: 'Soft padded cotton & quilted comfort',
    materialNote: 'Breathable woven cotton cloth grain with cloud-soft matte cushions',
    defaultPrimary: '#5B9BF3',
    defaultSecondary: '#8B9CF7',
    darkCanvas: '#111622',
    darkSurface: '#182030',
    darkCard: '#1F293D',
    darkNav: '#141B29',
    darkInput: '#161D2C',
    darkBorder: '#354563',
    lightCanvas: '#F5F8FC',
    lightSurface: '#FAFCFF',
    lightCard: '#FFFFFF',
    lightNav: '#F8FBFF',
    lightInput: '#EDF3FA',
    lightBorder: '#D8E3F2',
    recommendedShape: 'cushion',
    recommendedSoftness: 76,
    recommendedRadius: 24,
    recommendedDepth: 62,
    recommendedTexture: 65,
    recommendedAnimation: 'gentle',
    recommendedIconStyle: 'soft-filled',
    textureDataUri: encodeSvg(
      `<svg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 16 16'>
        <path d='M0 4h16M0 12h16M4 0v16M12 0v16' stroke='white' stroke-opacity='0.11' stroke-width='0.9'/>
        <path d='M0 0l16 16M16 0L0 16' stroke='white' stroke-opacity='0.06' stroke-width='0.7'/>
      </svg>`,
    ),
    textureSize: '16px 16px',
  },
  {
    id: 'velvet',
    name: 'Velvet Mode',
    shortLabel: 'Velvet',
    tagline: 'Premium velvet sheen & deep plush luster',
    materialNote: 'Brushed directional velvet pile with satin edge highlights',
    defaultPrimary: '#C026D3',
    defaultSecondary: '#7C3AED',
    darkCanvas: '#140B1C',
    darkSurface: '#1E1129',
    darkCard: '#261535',
    darkNav: '#180E22',
    darkInput: '#190F23',
    darkBorder: '#4D2B66',
    lightCanvas: '#FAF4FC',
    lightSurface: '#FDF9FF',
    lightCard: '#FFFFFF',
    lightNav: '#FBF5FE',
    lightInput: '#F3E7F8',
    lightBorder: '#E5CDF0',
    recommendedShape: 'squircle',
    recommendedSoftness: 70,
    recommendedRadius: 22,
    recommendedDepth: 80,
    recommendedTexture: 68,
    recommendedAnimation: 'gentle',
    recommendedIconStyle: 'embossed',
    textureDataUri: encodeSvg(
      `<svg xmlns='http://www.w3.org/2000/svg' width='20' height='20' viewBox='0 0 20 20'>
        <path d='M0 2l20-2M0 7l20-2M0 12l20-2M0 17l20-2' stroke='white' stroke-opacity='0.12' stroke-width='1.1'/>
        <path d='M0 5l20 1M0 15l20 1' stroke='black' stroke-opacity='0.12' stroke-width='0.8'/>
      </svg>`,
    ),
    textureSize: '20px 20px',
  },
  {
    id: 'wool',
    name: 'Wool Mode',
    shortLabel: 'Wool',
    tagline: 'Cozy knitted wool & warm yarn weave',
    materialNote: 'Ribbed knit-stitch yarn pattern with handcrafted tactile warmth',
    defaultPrimary: '#E07A5F',
    defaultSecondary: '#F2B880',
    darkCanvas: '#1A1412',
    darkSurface: '#241C19',
    darkCard: '#2D231F',
    darkNav: '#1E1715',
    darkInput: '#201816',
    darkBorder: '#524038',
    lightCanvas: '#FBF7F2',
    lightSurface: '#FFFBF7',
    lightCard: '#FFFFFF',
    lightNav: '#FCF7F1',
    lightInput: '#F4ECE2',
    lightBorder: '#E6D6C5',
    recommendedShape: 'cushion',
    recommendedSoftness: 74,
    recommendedRadius: 22,
    recommendedDepth: 68,
    recommendedTexture: 82,
    recommendedAnimation: 'gentle',
    recommendedIconStyle: 'plush-badge',
    textureDataUri: encodeSvg(
      `<svg xmlns='http://www.w3.org/2000/svg' width='18' height='18' viewBox='0 0 18 18'>
        <path d='M2 3l4 5 4-5M10 3l4 5 4-5M2 12l4 5 4-5M10 12l4 5 4-5' fill='none' stroke='white' stroke-opacity='0.17' stroke-width='1.4' stroke-linecap='round' stroke-linejoin='round'/>
        <path d='M6 0v18M14 0v18' stroke='black' stroke-opacity='0.09' stroke-width='0.7'/>
      </svg>`,
    ),
    textureSize: '18px 18px',
  },
  {
    id: 'sponge',
    name: 'Sponge Mode',
    shortLabel: 'Sponge',
    tagline: 'Airy soft foam & bouncy press feel',
    materialNote: 'Cellular micro-pore foam texture with springy cushion compression',
    defaultPrimary: '#10B981',
    defaultSecondary: '#38BDF8',
    darkCanvas: '#0E1918',
    darkSurface: '#142422',
    darkCard: '#1A2F2C',
    darkNav: '#111E1D',
    darkInput: '#132220',
    darkBorder: '#2D524C',
    lightCanvas: '#F2FBF8',
    lightSurface: '#F9FFFD',
    lightCard: '#FFFFFF',
    lightNav: '#F4FCF9',
    lightInput: '#E6F5F0',
    lightBorder: '#C9E9DE',
    recommendedShape: 'cushion',
    recommendedSoftness: 84,
    recommendedRadius: 24,
    recommendedDepth: 72,
    recommendedTexture: 78,
    recommendedAnimation: 'bouncy',
    recommendedIconStyle: 'soft-filled',
    textureDataUri: encodeSvg(
      `<svg xmlns='http://www.w3.org/2000/svg' width='22' height='22' viewBox='0 0 22 22'>
        <circle cx='4' cy='5' r='1.6' fill='black' fill-opacity='0.12'/>
        <circle cx='14' cy='4' r='1.1' fill='white' fill-opacity='0.14'/>
        <circle cx='18' cy='11' r='1.8' fill='black' fill-opacity='0.11'/>
        <circle cx='8' cy='13' r='1.4' fill='white' fill-opacity='0.13'/>
        <circle cx='4' cy='19' r='1.2' fill='white' fill-opacity='0.12'/>
        <circle cx='15' cy='18' r='1.5' fill='black' fill-opacity='0.12'/>
      </svg>`,
    ),
    textureSize: '22px 22px',
  },
  {
    id: 'clay',
    name: 'Clay Mode',
    shortLabel: 'Clay',
    tagline: 'Colorful sculpted 3D matte clay',
    materialNote: 'Inflated 3D claymorphism with crisp inner highlights & deep soft lift',
    defaultPrimary: '#F43F5E',
    defaultSecondary: '#FB923C',
    darkCanvas: '#151324',
    darkSurface: '#1E1B33',
    darkCard: '#262240',
    darkNav: '#19162B',
    darkInput: '#1C1930',
    darkBorder: '#433C6B',
    lightCanvas: '#FDF4F5',
    lightSurface: '#FFF9FA',
    lightCard: '#FFFFFF',
    lightNav: '#FFF5F7',
    lightInput: '#F9EBEF',
    lightBorder: '#F3D4DC',
    recommendedShape: 'squircle',
    recommendedSoftness: 82,
    recommendedRadius: 28,
    recommendedDepth: 92,
    recommendedTexture: 35,
    recommendedAnimation: 'bouncy',
    recommendedIconStyle: 'embossed',
    textureDataUri: encodeSvg(
      `<svg xmlns='http://www.w3.org/2000/svg' width='28' height='28' viewBox='0 0 28 28'>
        <circle cx='7' cy='7' r='0.9' fill='white' fill-opacity='0.14'/>
        <circle cx='21' cy='12' r='0.8' fill='white' fill-opacity='0.11'/>
        <circle cx='12' cy='22' r='0.9' fill='black' fill-opacity='0.09'/>
        <circle cx='24' cy='24' r='0.7' fill='white' fill-opacity='0.12'/>
      </svg>`,
    ),
    textureSize: '28px 28px',
  },
  {
    id: 'jelly',
    name: 'Jelly Mode',
    shortLabel: 'Jelly',
    tagline: 'Glossy squishy candy-gel buttons',
    materialNote: 'Translucent gel sheen with specular glass highlights & squishy bounce',
    defaultPrimary: '#EC4899',
    defaultSecondary: '#06B6D4',
    darkCanvas: '#120E24',
    darkSurface: '#1B1536',
    darkCard: '#231B45',
    darkNav: '#15102B',
    darkInput: '#181230',
    darkBorder: '#49377D',
    lightCanvas: '#FBF3FA',
    lightSurface: '#FFF8FE',
    lightCard: '#FFFFFF',
    lightNav: '#FCF4FB',
    lightInput: '#F5E7F5',
    lightBorder: '#ECCEEB',
    recommendedShape: 'pill',
    recommendedSoftness: 92,
    recommendedRadius: 28,
    recommendedDepth: 86,
    recommendedTexture: 48,
    recommendedAnimation: 'playful',
    recommendedIconStyle: 'embossed',
    textureDataUri: encodeSvg(
      `<svg xmlns='http://www.w3.org/2000/svg' width='32' height='32' viewBox='0 0 32 32'>
        <ellipse cx='10' cy='8' rx='6' ry='2.2' fill='white' fill-opacity='0.14'/>
        <ellipse cx='24' cy='22' rx='5' ry='1.8' fill='white' fill-opacity='0.11'/>
      </svg>`,
    ),
    textureSize: '32px 32px',
  },
  {
    id: 'feather',
    name: 'Feather Mode',
    shortLabel: 'Feather',
    tagline: 'Weightless silky feather surfaces',
    materialNote: 'Airy down-plume curves with cloud-diffused shadows & silk sheen',
    defaultPrimary: '#38BDF8',
    defaultSecondary: '#C084FC',
    darkCanvas: '#0F1422',
    darkSurface: '#161D30',
    darkCard: '#1C253D',
    darkNav: '#121828',
    darkInput: '#151C2E',
    darkBorder: '#34446B',
    lightCanvas: '#F6F9FE',
    lightSurface: '#FBFDFF',
    lightCard: '#FFFFFF',
    lightNav: '#F8FBFF',
    lightInput: '#EEF4FC',
    lightBorder: '#DCE8F7',
    recommendedShape: 'pill',
    recommendedSoftness: 94,
    recommendedRadius: 30,
    recommendedDepth: 58,
    recommendedTexture: 52,
    recommendedAnimation: 'gentle',
    recommendedIconStyle: 'minimal',
    textureDataUri: encodeSvg(
      `<svg xmlns='http://www.w3.org/2000/svg' width='36' height='36' viewBox='0 0 36 36'>
        <path d='M2 30Q18 14 34 4M6 34Q20 20 34 12M0 18Q12 8 24 0' fill='none' stroke='white' stroke-opacity='0.11' stroke-width='1.1' stroke-linecap='round'/>
      </svg>`,
    ),
    textureSize: '36px 36px',
  },
];

export const SOFT_COLOR_PALETTES: SoftColorPaletteOption[] = [
  {
    id: 'pastel-rose',
    name: 'Rose Plush',
    primary: '#E879A9',
    secondary: '#A78BFA',
    darkSurfaceTint: '#261A36',
    lightSurfaceTint: '#FFF5FA',
  },
  {
    id: 'cloud-sky',
    name: 'Cloud Sky',
    primary: '#5B9BF3',
    secondary: '#7DD3FC',
    darkSurfaceTint: '#182438',
    lightSurfaceTint: '#F4F9FF',
  },
  {
    id: 'peach-clay',
    name: 'Peach Clay',
    primary: '#FB7185',
    secondary: '#FDBA74',
    darkSurfaceTint: '#2B1B24',
    lightSurfaceTint: '#FFF6F4',
  },
  {
    id: 'mint-foam',
    name: 'Mint Foam',
    primary: '#10B981',
    secondary: '#2DD4BF',
    darkSurfaceTint: '#142925',
    lightSurfaceTint: '#F2FCF8',
  },
  {
    id: 'royal-velvet',
    name: 'Berry Velvet',
    primary: '#C026D3',
    secondary: '#7C3AED',
    darkSurfaceTint: '#251436',
    lightSurfaceTint: '#FAF3FE',
  },
  {
    id: 'warm-oat',
    name: 'Honey Wool',
    primary: '#EA7C4D',
    secondary: '#F5B971',
    darkSurfaceTint: '#2A1F1A',
    lightSurfaceTint: '#FDF7F0',
  },
  {
    id: 'candy-jelly',
    name: 'Candy Jelly',
    primary: '#EC4899',
    secondary: '#06B6D4',
    darkSurfaceTint: '#1E1538',
    lightSurfaceTint: '#FDF3FA',
  },
  {
    id: 'lavender-mist',
    name: 'Lavender Silk',
    primary: '#8B5CF6',
    secondary: '#38BDF8',
    darkSurfaceTint: '#1B1A34',
    lightSurfaceTint: '#F6F5FF',
  },
];

export const DEFAULT_SOFT_DESIGN_CONFIG: SoftDesignConfig = {
  enabled: false,
  styleId: 'plush',
  buttonShape: 'pill',
  buttonSoftness: 88,
  cornerRadius: 26,
  depth3d: 78,
  textureIntensity: 76,
  animationLevel: 'bouncy',
  iconStyle: 'plush-badge',
  useGradient: true,
  paletteId: 'style',
  primaryColor: '#E879A9',
  secondaryColor: '#A78BFA',
  surfaceTint: '#261A36',
  useCustomColors: false,
};

const VALID_STYLES: SoftDesignStyleId[] = [
  'plush',
  'cotton',
  'velvet',
  'wool',
  'sponge',
  'clay',
  'jelly',
  'feather',
];

const VALID_SHAPES: SoftButtonShape[] = ['pill', 'cushion', 'squircle', 'classic'];
const VALID_ICONS: SoftIconStyle[] = ['soft-filled', 'embossed', 'plush-badge', 'minimal'];
const VALID_ANIMS: SoftAnimationLevel[] = ['off', 'gentle', 'bouncy', 'playful'];

export function getSoftDesignStyleById(id: SoftDesignStyleId): SoftDesignStyleDefinition {
  return SOFT_DESIGN_STYLES.find((s) => s.id === id) ?? SOFT_DESIGN_STYLES[0];
}

export function isValidHexColor(val: string | undefined | null): val is string {
  return typeof val === 'string' && /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(val.trim());
}

export function hexToRgbString(hex: string): string {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return '232, 121, 169';
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  return `${r}, ${g}, ${b}`;
}

function clamp(n: number, min: number, max: number): number {
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, Math.round(n)));
}

export function createConfigForStyle(
  styleId: SoftDesignStyleId,
  base?: Partial<SoftDesignConfig>,
): SoftDesignConfig {
  const def = getSoftDesignStyleById(styleId);
  return clampSoftDesignConfig({
    ...DEFAULT_SOFT_DESIGN_CONFIG,
    buttonShape: def.recommendedShape,
    buttonSoftness: def.recommendedSoftness,
    cornerRadius: def.recommendedRadius,
    depth3d: def.recommendedDepth,
    textureIntensity: def.recommendedTexture,
    animationLevel: def.recommendedAnimation,
    iconStyle: def.recommendedIconStyle,
    paletteId: 'style',
    useCustomColors: false,
    primaryColor: def.defaultPrimary,
    secondaryColor: def.defaultSecondary,
    surfaceTint: def.darkCard,
    ...base,
    styleId: def.id,
  });
}

export function clampSoftDesignConfig(raw: Partial<SoftDesignConfig>): SoftDesignConfig {
  const styleId: SoftDesignStyleId =
    raw.styleId && VALID_STYLES.includes(raw.styleId) ? raw.styleId : 'plush';
  const def = getSoftDesignStyleById(styleId);

  const buttonShape: SoftButtonShape =
    raw.buttonShape && VALID_SHAPES.includes(raw.buttonShape)
      ? raw.buttonShape
      : def.recommendedShape;

  const iconStyle: SoftIconStyle =
    raw.iconStyle && VALID_ICONS.includes(raw.iconStyle)
      ? raw.iconStyle
      : def.recommendedIconStyle;

  const animationLevel: SoftAnimationLevel =
    raw.animationLevel && VALID_ANIMS.includes(raw.animationLevel)
      ? raw.animationLevel
      : def.recommendedAnimation;

  return {
    enabled: Boolean(raw.enabled),
    styleId,
    buttonShape,
    buttonSoftness: clamp(raw.buttonSoftness ?? def.recommendedSoftness, 0, 100),
    cornerRadius: clamp(raw.cornerRadius ?? def.recommendedRadius, 8, 32),
    depth3d: clamp(raw.depth3d ?? def.recommendedDepth, 0, 100),
    textureIntensity: clamp(raw.textureIntensity ?? def.recommendedTexture, 0, 100),
    animationLevel,
    iconStyle,
    useGradient: raw.useGradient ?? true,
    paletteId: typeof raw.paletteId === 'string' && raw.paletteId ? raw.paletteId : 'style',
    primaryColor: isValidHexColor(raw.primaryColor) ? raw.primaryColor : def.defaultPrimary,
    secondaryColor: isValidHexColor(raw.secondaryColor) ? raw.secondaryColor : def.defaultSecondary,
    surfaceTint: isValidHexColor(raw.surfaceTint) ? raw.surfaceTint : def.darkCard,
    useCustomColors: Boolean(raw.useCustomColors),
  };
}

export function loadSoftDesignConfig(): SoftDesignConfig {
  if (typeof window === 'undefined') {
    return { ...DEFAULT_SOFT_DESIGN_CONFIG };
  }
  try {
    const raw = window.localStorage.getItem(SOFT_DESIGN_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SOFT_DESIGN_CONFIG };
    const parsed = JSON.parse(raw) as Partial<SoftDesignConfig>;
    return clampSoftDesignConfig(parsed);
  } catch {
    return { ...DEFAULT_SOFT_DESIGN_CONFIG };
  }
}

export function saveSoftDesignConfig(config: SoftDesignConfig): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      SOFT_DESIGN_STORAGE_KEY,
      JSON.stringify(clampSoftDesignConfig(config)),
    );
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function resolveSoftDesignColors(
  config: SoftDesignConfig,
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
  const def = getSoftDesignStyleById(config.styleId);

  let primary = def.defaultPrimary;
  let secondary = def.defaultSecondary;
  let card = isDark ? def.darkCard : def.lightCard;
  let surface = isDark ? def.darkSurface : def.lightSurface;

  if (config.useCustomColors) {
    primary = config.primaryColor;
    secondary = config.secondaryColor;
    if (isValidHexColor(config.surfaceTint)) {
      card = config.surfaceTint;
    }
  } else if (config.paletteId !== 'style') {
    const pal = SOFT_COLOR_PALETTES.find((p) => p.id === config.paletteId);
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
    surface,
    card,
    nav: isDark ? def.darkNav : def.lightNav,
    input: isDark ? def.darkInput : def.lightInput,
    border: isDark ? def.darkBorder : def.lightBorder,
  };
}

function scaleTextureDataUri(dataUri: string, intensityPct: number, isDark: boolean): string {
  if (intensityPct <= 0) return 'none';
  const mult = (intensityPct / 100) * (isDark ? 1.15 : 0.95);
  return dataUri.replace(
    /(stroke-opacity|fill-opacity)%3D'([0-9.]+)'/g,
    (_m, attr: string, num: string) => {
      const scaled = Math.min(0.45, Math.max(0.02, parseFloat(num) * mult));
      return `${attr}%3D'${scaled.toFixed(3)}'`;
    },
  );
}

/**
 * Pure helper computing all CSS variables for Soft Design Studio.
 * Used both when hydrating <html> (when enabled) and inside the scoped Live Preview
 * without mutating the live app until the user clicks Apply Theme.
 */
export function buildSoftDesignCssVars(
  config: SoftDesignConfig,
  isDark: boolean,
): Record<string, string> {
  const safe = clampSoftDesignConfig(config);
  const def = getSoftDesignStyleById(safe.styleId);
  const colors = resolveSoftDesignColors(safe, isDark);

  const depthFactor = safe.depth3d / 100;
  const softnessFactor = safe.buttonSoftness / 100;
  const textureAlpha = Number(((safe.textureIntensity / 100) * (isDark ? 0.85 : 0.72)).toFixed(3));
  const textureImage = scaleTextureDataUri(def.textureDataUri, safe.textureIntensity, isDark);

  const btnRadius =
    safe.buttonShape === 'pill'
      ? '9999px'
      : safe.buttonShape === 'cushion'
        ? `${Math.round(14 + softnessFactor * 14)}px`
        : safe.buttonShape === 'squircle'
          ? `${Math.round(12 + softnessFactor * 8)}px`
          : `${Math.round(8 + softnessFactor * 4)}px`;

  const cardRadius = `${safe.cornerRadius}px`;
  const inputRadius = `${Math.max(10, Math.round(safe.cornerRadius * 0.72))}px`;

  const primaryRgb = hexToRgbString(colors.primary);
  const secondaryRgb = hexToRgbString(colors.secondary);

  const elevY = `${Math.round(4 + depthFactor * 14)}px`;
  const elevBlur = `${Math.round(10 + depthFactor * 26)}px`;
  const elevSpread = `${Math.round(-4 - depthFactor * 4)}px`;
  const insetTop = `${Math.round(2 + softnessFactor * 6)}px`;
  const insetBottom = `${Math.round(2 + depthFactor * 7)}px`;

  const btnBg = safe.useGradient
    ? `linear-gradient(135deg, ${colors.primary} 0%, ${colors.secondary} 100%)`
    : `linear-gradient(135deg, ${colors.primary} 0%, ${colors.primary} 100%)`;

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
    '--soft-radius': cardRadius,
    '--soft-btn-radius': btnRadius,
    '--soft-input-radius': inputRadius,
    '--soft-depth': depthFactor.toFixed(2),
    '--soft-softness': softnessFactor.toFixed(2),
    '--soft-texture-opacity': String(textureAlpha),
    '--soft-texture-image': textureImage,
    '--soft-texture-size': def.textureSize,
    '--soft-elev-y': elevY,
    '--soft-elev-blur': elevBlur,
    '--soft-elev-spread': elevSpread,
    '--soft-inset-top': insetTop,
    '--soft-inset-bottom': insetBottom,
    '--soft-btn-bg': btnBg,
    '--soft-highlight': isDark ? 'rgba(255, 255, 255, 0.22)' : 'rgba(255, 255, 255, 0.88)',
    '--soft-shade': isDark ? 'rgba(0, 0, 0, 0.48)' : `rgba(${primaryRgb}, 0.22)`,
    '--soft-drop-shadow': isDark
      ? `0 ${elevY} ${elevBlur} ${elevSpread} rgba(0, 0, 0, ${(0.45 + depthFactor * 0.35).toFixed(2)}), 0 4px 16px -6px rgba(${primaryRgb}, ${(0.22 + depthFactor * 0.26).toFixed(2)})`
      : `0 ${elevY} ${elevBlur} ${elevSpread} rgba(${primaryRgb}, ${(0.18 + depthFactor * 0.22).toFixed(2)}), 0 4px 14px -6px rgba(15, 23, 42, ${(0.08 + depthFactor * 0.08).toFixed(2)})`,
  };
}
