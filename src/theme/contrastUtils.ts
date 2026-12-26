import { ChatThemePreset, ZappThemePalette } from './themeTypes';

export interface ContrastResult {
  ratio: number;
  passesAA: boolean;
  passesLargeAA: boolean;
  level: 'AAA' | 'AA' | 'Large' | 'Low';
}

export interface ContrastWarning {
  label: string;
  foreground: string;
  background: string;
  ratio: number;
  minRequired: number;
}

const HEX_RE = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

export function isValidHexColor(hex: string): boolean {
  return HEX_RE.test((hex || '').trim());
}

export function normalizeHex(hex: string, fallback = '#0F172A'): string {
  const clean = (hex || '').trim();
  if (!HEX_RE.test(clean)) return fallback;
  if (clean.length === 4) {
    return `#${clean[1]}${clean[1]}${clean[2]}${clean[2]}${clean[3]}${clean[3]}`.toUpperCase();
  }
  return clean.toUpperCase();
}

export function hexToRgb(hex: string): [number, number, number] {
  const norm = normalizeHex(hex, '#0F172A').slice(1);
  return [
    parseInt(norm.slice(0, 2), 16),
    parseInt(norm.slice(2, 4), 16),
    parseInt(norm.slice(4, 6), 16),
  ];
}

export function hexToRgbTuple(hex: string): string {
  const [r, g, b] = hexToRgb(hex);
  return `${r}, ${g}, ${b}`;
}

function channelToLinear(channel: number): number {
  const c = channel / 255;
  return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

export function getRelativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex);
  return (
    0.2126 * channelToLinear(r) +
    0.7152 * channelToLinear(g) +
    0.0722 * channelToLinear(b)
  );
}

export function getContrastRatio(foreground: string, background: string): number {
  const l1 = getRelativeLuminance(foreground);
  const l2 = getRelativeLuminance(background);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return Math.round(((lighter + 0.05) / (darker + 0.05)) * 100) / 100;
}

export function evaluateContrast(foreground: string, background: string): ContrastResult {
  const ratio = getContrastRatio(foreground, background);
  const passesAA = ratio >= 4.5;
  const passesLargeAA = ratio >= 3;
  const level: ContrastResult['level'] =
    ratio >= 7 ? 'AAA' : passesAA ? 'AA' : passesLargeAA ? 'Large' : 'Low';
  return { ratio, passesAA, passesLargeAA, level };
}

/**
 * Picks a readable foreground color for a background.
 * Keeps `preferred` when it meets WCAG AA (>= 4.5:1), otherwise returns whichever
 * of crisp white (#FFFFFF) or deep slate (#0F172A) gives the highest contrast.
 */
export function pickReadableForeground(
  background: string,
  preferred?: string,
  minRatio = 4.5,
): string {
  if (preferred && isValidHexColor(preferred)) {
    if (getContrastRatio(preferred, background) >= minRatio) {
      return normalizeHex(preferred);
    }
  }
  const whiteRatio = getContrastRatio('#FFFFFF', background);
  const darkRatio = getContrastRatio('#0F172A', background);
  return whiteRatio >= darkRatio ? '#FFFFFF' : '#0F172A';
}

export function isHexColorDark(hex: string): boolean {
  return getRelativeLuminance(hex) < 0.32;
}

export interface ThemeColorGroupMeta {
  key: keyof ZappThemePalette;
  label: string;
  description: string;
  /** Which palette key this color sits against (or is foreground for) during contrast checks. */
  contrastAgainst?: keyof ZappThemePalette;
  isBackground?: boolean;
  /** Optional fallback when optional keys are omitted on legacy saved palettes. */
  defaultForDark: string;
  defaultForLight: string;
}

/**
 * The 13 clearly labeled color customization groups shown in Zapp Theme Studio.
 * Every group explains exactly where the color appears inside the application.
 */
export const THEME_COLOR_GROUPS: ThemeColorGroupMeta[] = [
  {
    key: 'background',
    label: 'Main App Background',
    description: 'Primary canvas behind the entire app shell and screen headers',
    contrastAgainst: 'text',
    isBackground: true,
    defaultForDark: '#071420',
    defaultForLight: '#EEF6FC',
  },
  {
    key: 'surface',
    label: 'Secondary Background',
    description: 'Subtle backing for sidebars, grouped lists, and drawer sections',
    contrastAgainst: 'text',
    isBackground: true,
    defaultForDark: '#0C2030',
    defaultForLight: '#F7FBFF',
  },
  {
    key: 'chatBackground',
    label: 'Chat Background',
    description: 'Default backdrop inside conversation windows behind message bubbles',
    contrastAgainst: 'text',
    isBackground: true,
    defaultForDark: '#06111C',
    defaultForLight: '#E8F2FA',
  },
  {
    key: 'card',
    label: 'Glass Cards / Panels',
    description: 'Chat list cards, content panels, dialogs, and settings groups',
    contrastAgainst: 'text',
    isBackground: true,
    defaultForDark: '#10283A',
    defaultForLight: '#FFFFFF',
  },
  {
    key: 'navigation',
    label: 'Navigation Background',
    description: 'Top header bar, desktop sidebar, and mobile bottom navigation',
    contrastAgainst: 'text',
    isBackground: true,
    defaultForDark: '#091926',
    defaultForLight: '#FFFFFF',
  },
  {
    key: 'button',
    label: 'Primary Button',
    description: 'Main call-to-action buttons like Apply, Send, Save, and Join',
    contrastAgainst: 'buttonText',
    isBackground: true,
    defaultForDark: '#0E7490',
    defaultForLight: '#0369A1',
  },
  {
    key: 'secondary',
    label: 'Secondary Button',
    description: 'Secondary actions, button gradient stops, and supporting controls',
    contrastAgainst: 'buttonText',
    isBackground: true,
    defaultForDark: '#0284C7',
    defaultForLight: '#0284C7',
  },
  {
    key: 'text',
    label: 'Main Text',
    description: 'Headings, names, message previews, and primary body copy',
    contrastAgainst: 'card',
    defaultForDark: '#F0F9FF',
    defaultForLight: '#0C2438',
  },
  {
    key: 'mutedText',
    label: 'Secondary Text',
    description: 'Timestamps, subtitles, helper labels, and quiet metadata',
    contrastAgainst: 'card',
    defaultForDark: '#9EC8D8',
    defaultForLight: '#3A5B73',
  },
  {
    key: 'statsColor',
    label: 'Numbers and Statistics',
    description: 'Wallet balances, Zapp Points, unread totals, and room counts',
    contrastAgainst: 'card',
    defaultForDark: '#67E8F9',
    defaultForLight: '#0369A1',
  },
  {
    key: 'badgeColor',
    label: 'Notification Badges',
    description: 'Unread message pills, notification counters, and alert dots',
    defaultForDark: '#DC2626',
    defaultForLight: '#C81E1E',
  },
  {
    key: 'border',
    label: 'Borders and Dividers',
    description: 'Card outlines, hairline dividers, and input field frames',
    defaultForDark: '#1E4660',
    defaultForLight: '#C2D9EB',
  },
  {
    key: 'accent',
    label: 'Accent / Highlight Color',
    description: 'Active tab highlights, focus rings, icons, and selected states',
    contrastAgainst: 'card',
    defaultForDark: '#67E8F9',
    defaultForLight: '#0E7490',
  },
];

/**
 * Computes a safe, WCAG AA-compliant foreground color derived from `preferred`
 * by gradually nudging luminance toward white or deep navy/slate until `minRatio` is met.
 */
export function suggestSafeColor(
  preferred: string,
  background: string,
  minRatio = 4.5,
): string {
  const safeBg = isValidHexColor(background) ? normalizeHex(background) : '#0C2030';
  const start = isValidHexColor(preferred) ? normalizeHex(preferred) : '#67E8F9';
  if (getContrastRatio(start, safeBg) >= minRatio) return start;

  const [r0, g0, b0] = hexToRgb(start);
  const bgDark = getRelativeLuminance(safeBg) < 0.35;
  const target: [number, number, number] = bgDark ? [255, 255, 255] : [11, 26, 41];

  const toHex = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  for (let step = 1; step <= 20; step++) {
    const t = step / 20;
    const candidate = `#${toHex(r0 + (target[0] - r0) * t)}${toHex(g0 + (target[1] - g0) * t)}${toHex(b0 + (target[2] - b0) * t)}`.toUpperCase();
    if (getContrastRatio(candidate, safeBg) >= minRatio) {
      return candidate;
    }
  }
  return pickReadableForeground(safeBg, undefined, minRatio);
}

export function auditAppPalette(palette: ZappThemePalette): {
  minRatio: number;
  warnings: ContrastWarning[];
  overallLevel: ContrastResult['level'];
} {
  const checks: { label: string; fg: string; bg: string; min: number }[] = [
    { label: 'Body text on background', fg: palette.text, bg: palette.background, min: 4.5 },
    { label: 'Body text on cards', fg: palette.text, bg: palette.card, min: 4.5 },
    { label: 'Secondary text on cards', fg: palette.mutedText, bg: palette.card, min: 4.5 },
    { label: 'Text on navigation', fg: palette.text, bg: palette.navigation, min: 4.5 },
    { label: 'Text in inputs', fg: palette.text, bg: palette.input, min: 4.5 },
    { label: 'Button label on buttons', fg: palette.buttonText, bg: palette.button, min: 4.5 },
  ];

  if (palette.chatBackground && isValidHexColor(palette.chatBackground)) {
    checks.push({
      label: 'Body text on chat background',
      fg: palette.text,
      bg: palette.chatBackground,
      min: 4.5,
    });
  }
  if (palette.statsColor && isValidHexColor(palette.statsColor)) {
    checks.push({
      label: 'Numbers & stats on cards',
      fg: palette.statsColor,
      bg: palette.card,
      min: 4.5,
    });
  }
  if (palette.badgeColor && isValidHexColor(palette.badgeColor)) {
    const badgeFg = pickReadableForeground(palette.badgeColor, '#FFFFFF');
    checks.push({
      label: 'Notification badge counter',
      fg: badgeFg,
      bg: palette.badgeColor,
      min: 4.5,
    });
  }

  const warnings: ContrastWarning[] = [];
  let minRatio = 21;

  for (const c of checks) {
    if (!isValidHexColor(c.fg) || !isValidHexColor(c.bg)) continue;
    const ratio = getContrastRatio(c.fg, c.bg);
    if (ratio < minRatio) minRatio = ratio;
    if (ratio < c.min) {
      warnings.push({
        label: c.label,
        foreground: normalizeHex(c.fg),
        background: normalizeHex(c.bg),
        ratio,
        minRequired: c.min,
      });
    }
  }

  const overallLevel: ContrastResult['level'] =
    minRatio >= 7 ? 'AAA' : minRatio >= 4.5 ? 'AA' : minRatio >= 3 ? 'Large' : 'Low';

  return { minRatio: Math.round(minRatio * 100) / 100, warnings, overallLevel };
}

export function auditChatTheme(theme: Pick<
  ChatThemePreset,
  | 'background'
  | 'headerBg'
  | 'headerText'
  | 'inputBg'
  | 'inputText'
  | 'outgoingStart'
  | 'outgoingEnd'
  | 'outgoingText'
  | 'incomingBubble'
  | 'incomingText'
  | 'timestampColor'
>): {
  minRatio: number;
  warnings: ContrastWarning[];
  overallLevel: ContrastResult['level'];
} {
  const checks: { label: string; fg: string; bg: string; min: number }[] = [
    { label: 'Sent message text (start)', fg: theme.outgoingText, bg: theme.outgoingStart, min: 4.5 },
    { label: 'Sent message text (end)', fg: theme.outgoingText, bg: theme.outgoingEnd, min: 4.5 },
    { label: 'Received message text', fg: theme.incomingText, bg: theme.incomingBubble, min: 4.5 },
    { label: 'Chat header text', fg: theme.headerText, bg: theme.headerBg, min: 4.5 },
    { label: 'Message input text', fg: theme.inputText, bg: theme.inputBg, min: 4.5 },
    { label: 'Timestamps on chat background', fg: theme.timestampColor, bg: theme.background, min: 4.5 },
  ];

  const warnings: ContrastWarning[] = [];
  let minRatio = 21;

  for (const c of checks) {
    if (!isValidHexColor(c.fg) || !isValidHexColor(c.bg)) continue;
    const ratio = getContrastRatio(c.fg, c.bg);
    if (ratio < minRatio) minRatio = ratio;
    if (ratio < c.min) {
      warnings.push({
        label: c.label,
        foreground: normalizeHex(c.fg),
        background: normalizeHex(c.bg),
        ratio,
        minRequired: c.min,
      });
    }
  }

  const overallLevel: ContrastResult['level'] =
    minRatio >= 7 ? 'AAA' : minRatio >= 4.5 ? 'AA' : minRatio >= 3 ? 'Large' : 'Low';

  return { minRatio: Math.round(minRatio * 100) / 100, warnings, overallLevel };
}
