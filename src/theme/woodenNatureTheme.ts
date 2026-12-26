import { ZappThemePalette } from './themeTypes';

export const WOODEN_NATURE_ID = 'wooden-nature';
export const VISUAL_SKIN_STORAGE_KEY = 'zapp_visual_skin_v1';

/**
 * Exact signature palette specified for the Wooden Nature theme.
 */
export const WOODEN_NATURE_COLORS = {
  darkWood: '#663515',
  naturalWood: '#A85D22',
  goldenYellow: '#FFCA45',
  cream: '#FFF0D2',
  leafGreen: '#398B36',
  deepBrown: '#382013',
  /** WCAG AA accessible deep leaf green for white unread badge text. */
  leafGreenBadge: '#2E732C',
  /** Soft ivory card fill derived from cream parchment. */
  ivoryCream: '#FFF7E6',
  /** Warm parchment divider / panel tone. */
  warmCreamPanel: '#F6E2BA',
  warmAmberHover: '#FCE9BE',
  warmWoodBorder: '#C79B67',
} as const;

export const WOODEN_NATURE_META = {
  id: WOODEN_NATURE_ID,
  name: 'Wooden Nature',
  tagline: 'Carved wood planks, warm cream parchment, golden 3D buttons & crisp leaves',
  swatches: [
    { label: 'Dark Wood', hex: WOODEN_NATURE_COLORS.darkWood },
    { label: 'Natural Wood', hex: WOODEN_NATURE_COLORS.naturalWood },
    { label: 'Golden Yellow', hex: WOODEN_NATURE_COLORS.goldenYellow },
    { label: 'Cream', hex: WOODEN_NATURE_COLORS.cream },
    { label: 'Leaf Green', hex: WOODEN_NATURE_COLORS.leafGreen },
    { label: 'Deep Brown', hex: WOODEN_NATURE_COLORS.deepBrown },
  ],
} as const;

/**
 * WCAG AA-compliant palette tokens applied on `:root` when Wooden Nature is active.
 * Wood plank dark headers, carved 3D golden buttons, parchment watermarks, and
 * leaf decorations are layered cleanly via `[data-skin="wooden-nature"]` CSS.
 */
export const WOODEN_NATURE_PALETTE: ZappThemePalette = {
  primary: WOODEN_NATURE_COLORS.naturalWood,
  secondary: WOODEN_NATURE_COLORS.darkWood,
  accent: WOODEN_NATURE_COLORS.darkWood,
  background: WOODEN_NATURE_COLORS.cream,
  surface: WOODEN_NATURE_COLORS.warmCreamPanel,
  card: WOODEN_NATURE_COLORS.ivoryCream,
  cardHover: WOODEN_NATURE_COLORS.warmAmberHover,
  banner: WOODEN_NATURE_COLORS.darkWood,
  button: WOODEN_NATURE_COLORS.goldenYellow,
  buttonText: WOODEN_NATURE_COLORS.deepBrown,
  icon: WOODEN_NATURE_COLORS.darkWood,
  navigation: WOODEN_NATURE_COLORS.warmCreamPanel,
  border: WOODEN_NATURE_COLORS.warmWoodBorder,
  chatBubble: WOODEN_NATURE_COLORS.darkWood,
  input: '#FFFDF7',
  text: WOODEN_NATURE_COLORS.deepBrown,
  mutedText: WOODEN_NATURE_COLORS.darkWood,
  receivedBubble: WOODEN_NATURE_COLORS.ivoryCream,
  receivedText: WOODEN_NATURE_COLORS.deepBrown,
  chatBackground: WOODEN_NATURE_COLORS.cream,
  statsColor: WOODEN_NATURE_COLORS.darkWood,
  badgeColor: WOODEN_NATURE_COLORS.leafGreenBadge,
};
