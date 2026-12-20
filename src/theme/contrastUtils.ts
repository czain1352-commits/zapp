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
