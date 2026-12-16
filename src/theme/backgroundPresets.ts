import { BackgroundCategory, BackgroundPreset, ChatPatternType } from './themeTypes';

export const BACKGROUND_CATEGORIES: BackgroundCategory[] = [
  'Premium Abstract',
  'Galaxy and Space',
  'Aurora and Northern Lights',
  'Liquid Gradients',
  'Colorful Waves',
  'Glassmorphism',
  'Dark Luxury',
  'Geometric Patterns',
  'Nature Inspired',
  'Animated Backgrounds',
  'Minimal Premium',
  'Custom Wallpapers',
];

export const BACKGROUND_PRESETS: BackgroundPreset[] = [
  {
    id: 'bg-none',
    name: 'Theme Default Canvas',
    category: 'Minimal Premium',
    cssBackground: 'transparent',
    isDark: true,
  },
  {
    id: 'bg-abstract-prism',
    name: 'Violet Prism Silk',
    category: 'Premium Abstract',
    cssBackground:
      'radial-gradient(circle at 18% 20%, rgba(168,85,247,0.42), transparent 45%), radial-gradient(circle at 82% 75%, rgba(56,189,248,0.34), transparent 48%), linear-gradient(135deg, #090812 0%, #1b1035 52%, #0e1736 100%)',
    isDark: true,
  },
  {
    id: 'bg-abstract-coral',
    name: 'Coral Silk Abstract',
    category: 'Premium Abstract',
    cssBackground:
      'radial-gradient(circle at 80% 18%, rgba(244,63,94,0.36), transparent 45%), radial-gradient(circle at 15% 80%, rgba(249,115,22,0.34), transparent 46%), linear-gradient(135deg, #170913 0%, #2c1021 50%, #1c100b 100%)',
    isDark: true,
  },
  {
    id: 'bg-galaxy-nebula',
    name: 'Andromeda Nebula',
    category: 'Galaxy and Space',
    cssBackground:
      'radial-gradient(ellipse at 25% 25%, rgba(147,51,234,0.45), transparent 50%), radial-gradient(ellipse at 75% 70%, rgba(236,72,153,0.32), transparent 52%), radial-gradient(circle at 50% 50%, rgba(59,130,246,0.2), transparent 65%), #05030d',
    patternCss:
      'radial-gradient(1px 1px at 20% 30%, rgba(255,255,255,0.65) 50%, transparent 100%), radial-gradient(1.5px 1.5px at 72% 18%, rgba(216,196,255,0.7) 50%, transparent 100%), radial-gradient(1px 1px at 44% 78%, rgba(255,255,255,0.55) 50%, transparent 100%)',
    isDark: true,
  },
  {
    id: 'bg-galaxy-supernova',
    name: 'Deep Space Supernova',
    category: 'Galaxy and Space',
    cssBackground:
      'radial-gradient(circle at 60% 30%, rgba(56,189,248,0.36), transparent 44%), radial-gradient(circle at 22% 72%, rgba(99,102,241,0.42), transparent 50%), linear-gradient(160deg, #02030a 0%, #0b0e26 55%, #16092b 100%)',
    isDark: true,
  },
  {
    id: 'bg-aurora-polar',
    name: 'Polar Emerald Ribbon',
    category: 'Aurora and Northern Lights',
    cssBackground:
      'radial-gradient(ellipse at 20% 15%, rgba(20,184,166,0.42), transparent 55%), radial-gradient(ellipse at 80% 30%, rgba(139,92,246,0.35), transparent 52%), linear-gradient(180deg, #041019 0%, #07222c 60%, #070e1c 100%)',
    isDark: true,
  },
  {
    id: 'bg-aurora-magenta',
    name: 'Arctic Borealis Dusk',
    category: 'Aurora and Northern Lights',
    cssBackground:
      'radial-gradient(ellipse at 70% 20%, rgba(236,72,153,0.35), transparent 50%), radial-gradient(ellipse at 25% 65%, rgba(45,212,191,0.34), transparent 55%), linear-gradient(145deg, #050817 0%, #0f1b33 55%, #190d29 100%)',
    isDark: true,
  },
  {
    id: 'bg-liquid-chrome',
    name: 'Liquid Berry & Indigo',
    category: 'Liquid Gradients',
    cssBackground:
      'radial-gradient(circle at 12% 85%, rgba(236,72,153,0.42), transparent 48%), radial-gradient(circle at 86% 14%, rgba(99,102,241,0.44), transparent 48%), linear-gradient(125deg, #0e0a24 0%, #24103a 48%, #101d3b 100%)',
    isDark: true,
  },
  {
    id: 'bg-liquid-pastel',
    name: 'Pearlescent Silk',
    category: 'Liquid Gradients',
    cssBackground:
      'radial-gradient(circle at 18% 22%, rgba(167,139,250,0.35), transparent 46%), radial-gradient(circle at 85% 78%, rgba(56,189,248,0.32), transparent 48%), linear-gradient(135deg, #f8f7ff 0%, #eef2ff 52%, #fdf2f8 100%)',
    isDark: false,
  },
  {
    id: 'bg-waves-sunset',
    name: 'Tidal Sunset Waves',
    category: 'Colorful Waves',
    cssBackground:
      'repeating-radial-gradient(circle at 0% 100%, rgba(249,115,22,0.16) 0px, rgba(249,115,22,0.16) 28px, transparent 28px, transparent 58px), linear-gradient(135deg, #1b0a14 0%, #381326 48%, #2d140a 100%)',
    isDark: true,
  },
  {
    id: 'bg-waves-lagoon',
    name: 'Lagoon Ripple',
    category: 'Colorful Waves',
    cssBackground:
      'repeating-radial-gradient(circle at 100% 0%, rgba(45,212,191,0.15) 0px, rgba(45,212,191,0.15) 32px, transparent 32px, transparent 64px), linear-gradient(145deg, #041820 0%, #0b2d38 50%, #091d36 100%)',
    isDark: true,
  },
  {
    id: 'bg-glass-frosted',
    name: 'Frosted Opal Mesh',
    category: 'Glassmorphism',
    cssBackground:
      'radial-gradient(circle at 30% 25%, rgba(168,85,247,0.28), transparent 46%), radial-gradient(circle at 75% 70%, rgba(6,182,212,0.26), transparent 46%), linear-gradient(135deg, rgba(255,255,255,0.92) 0%, rgba(238,242,255,0.95) 100%)',
    isDark: false,
  },
  {
    id: 'bg-glass-obsidian',
    name: 'Smoked Quartz Glass',
    category: 'Glassmorphism',
    cssBackground:
      'radial-gradient(circle at 25% 20%, rgba(255,255,255,0.09), transparent 42%), radial-gradient(circle at 75% 80%, rgba(139,92,246,0.28), transparent 48%), linear-gradient(140deg, #0a0912 0%, #161327 55%, #0c1021 100%)',
    isDark: true,
  },
  {
    id: 'bg-luxury-gold',
    name: 'Obsidian & Gold Leaf',
    category: 'Dark Luxury',
    cssBackground:
      'radial-gradient(circle at 80% 20%, rgba(251,191,36,0.24), transparent 45%), radial-gradient(circle at 15% 85%, rgba(217,119,6,0.18), transparent 48%), linear-gradient(145deg, #080705 0%, #15120c 55%, #0c0a07 100%)',
    isDark: true,
  },
  {
    id: 'bg-luxury-velvet',
    name: 'Midnight Velvet',
    category: 'Dark Luxury',
    cssBackground:
      'radial-gradient(circle at 50% 0%, rgba(225,29,72,0.24), transparent 55%), linear-gradient(180deg, #0c0408 0%, #190910 60%, #09050b 100%)',
    isDark: true,
  },
  {
    id: 'bg-geo-grid',
    name: 'Cyber Lattice Grid',
    category: 'Geometric Patterns',
    cssBackground:
      'linear-gradient(135deg, #070b18 0%, #121531 100%)',
    patternCss:
      'linear-gradient(to right, rgba(99,102,241,0.16) 1px, transparent 1px), linear-gradient(to bottom, rgba(99,102,241,0.16) 1px, transparent 1px)',
    isDark: true,
  },
  {
    id: 'bg-geo-diamonds',
    name: 'Soft Facet Geometry',
    category: 'Geometric Patterns',
    cssBackground: 'linear-gradient(135deg, #f3f0ff 0%, #e0f2fe 100%)',
    patternCss:
      'radial-gradient(circle at 12px 12px, rgba(113,56,232,0.12) 2px, transparent 2.5px)',
    isDark: false,
  },
  {
    id: 'bg-nature-forest',
    name: 'Emerald Canopy Mist',
    category: 'Nature Inspired',
    cssBackground:
      'radial-gradient(circle at 25% 20%, rgba(16,185,129,0.34), transparent 50%), radial-gradient(circle at 80% 78%, rgba(132,204,22,0.2), transparent 52%), linear-gradient(160deg, #04130d 0%, #0b291d 55%, #071913 100%)',
    isDark: true,
  },
  {
    id: 'bg-nature-sky',
    name: 'Morning Horizon',
    category: 'Nature Inspired',
    cssBackground:
      'radial-gradient(circle at 75% 15%, rgba(251,191,36,0.28), transparent 45%), linear-gradient(180deg, #e0f2fe 0%, #f0f9ff 55%, #fff7ed 100%)',
    isDark: false,
  },
  {
    id: 'bg-animated-nebula',
    name: 'Live Prism Drift',
    category: 'Animated Backgrounds',
    cssBackground:
      'linear-gradient(125deg, #1b0b3b 0%, #0f2e59 35%, #3d0f4a 70%, #0c3b3e 100%)',
    isAnimated: true,
    isDark: true,
  },
  {
    id: 'bg-animated-sunset',
    name: 'Live Sunset Pulse',
    category: 'Animated Backgrounds',
    cssBackground:
      'linear-gradient(130deg, #3b0a2a 0%, #7c2d12 38%, #4c1d95 72%, #831843 100%)',
    isAnimated: true,
    isDark: true,
  },
  {
    id: 'bg-minimal-ivory',
    name: 'Warm Alabaster',
    category: 'Minimal Premium',
    cssBackground: 'linear-gradient(180deg, #faf9fc 0%, #f1eef8 100%)',
    isDark: false,
  },
  {
    id: 'bg-minimal-slate',
    name: 'Deep Slate Matte',
    category: 'Minimal Premium',
    cssBackground: 'linear-gradient(180deg, #0a0b12 0%, #121320 100%)',
    isDark: true,
  },
];

export const CHAT_PATTERNS: { id: ChatPatternType; label: string; css: string }[] = [
  { id: 'none', label: 'Clean', css: 'none' },
  {
    id: 'dots',
    label: 'Soft Dots',
    css: 'radial-gradient(circle, currentColor 1.25px, transparent 1.25px)',
  },
  {
    id: 'grid',
    label: 'Fine Grid',
    css: 'linear-gradient(to right, currentColor 1px, transparent 1px), linear-gradient(to bottom, currentColor 1px, transparent 1px)',
  },
  {
    id: 'diagonal',
    label: 'Diagonal Lines',
    css: 'repeating-linear-gradient(45deg, currentColor 0, currentColor 1px, transparent 1px, transparent 16px)',
  },
  {
    id: 'waves',
    label: 'Ripple Rings',
    css: 'repeating-radial-gradient(circle at 0 0, transparent 0, transparent 18px, currentColor 18px, currentColor 19px)',
  },
  {
    id: 'stars',
    label: 'Starlight',
    css: 'radial-gradient(1.5px 1.5px at 24px 24px, currentColor 50%, transparent 100%), radial-gradient(1px 1px at 8px 12px, currentColor 50%, transparent 100%)',
  },
];

export const getBackgroundPresetById = (id: string | null): BackgroundPreset | null => {
  if (!id) return null;
  return BACKGROUND_PRESETS.find((b) => b.id === id) || null;
};

/**
 * Compresses a user-selected wallpaper image in browser memory (no backend/API needed)
 * so it stays fast on ordinary Android phones and fits cleanly in localStorage.
 */
export async function compressBackgroundImage(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const maxWidth = 1280;
  const maxHeight = 1280;
  const scale = Math.min(1, maxWidth / bitmap.width, maxHeight / bitmap.height);
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Unable to process background image.');
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  return canvas.toDataURL('image/jpeg', 0.78);
}
