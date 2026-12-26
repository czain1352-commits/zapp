import { ChatPatternType } from './themeTypes';

/**
 * Minimal, subtle chat background pattern options.
 * Keeps chat backgrounds clean with no heavy effects, uploads, or animations.
 */
export const CHAT_PATTERNS: Array<{
  id: ChatPatternType;
  label: string;
  css: string;
}> = [
  { id: 'none', label: 'Plain', css: 'none' },
  {
    id: 'dots',
    label: 'Dots',
    css: 'radial-gradient(currentColor 1px, transparent 1px)',
  },
  {
    id: 'grid',
    label: 'Grid',
    css: 'linear-gradient(to right, currentColor 1px, transparent 1px), linear-gradient(to bottom, currentColor 1px, transparent 1px)',
  },
];
