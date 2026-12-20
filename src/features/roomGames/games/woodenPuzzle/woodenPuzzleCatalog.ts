import type {
  WoodenPuzzleCategoryId,
  WoodenPuzzleGridDims,
  WoodenPuzzleItem,
  WoodenPuzzleSize,
} from './woodenPuzzleTypes';

export const WOODEN_PUZZLE_SIZES: Readonly<Record<WoodenPuzzleSize, WoodenPuzzleGridDims>> = {
  16: {
    size: 16,
    cols: 4,
    rows: 4,
    aspectRatio: '1 / 1',
    label: '16 Pieces (4×4)',
    recommendedSeconds: 180,
  },
  24: {
    size: 24,
    cols: 6,
    rows: 4,
    aspectRatio: '3 / 2',
    label: '24 Pieces (6×4)',
    recommendedSeconds: 270,
  },
  30: {
    size: 30,
    cols: 6,
    rows: 5,
    aspectRatio: '6 / 5',
    label: '30 Pieces (6×5)',
    recommendedSeconds: 360,
  },
} as const;

export const WOODEN_PUZZLE_SIZE_LIST: readonly WoodenPuzzleSize[] = [16, 24, 30] as const;

export interface WoodenPuzzleCategoryMeta {
  id: WoodenPuzzleCategoryId;
  label: string;
  shortLabel: string;
  description: string;
}

export const WOODEN_PUZZLE_CATEGORIES: readonly WoodenPuzzleCategoryMeta[] = [
  {
    id: 'pictures',
    label: 'Pictures',
    shortLabel: 'Pictures',
    description: 'Fine art, landscapes, wildlife, and architecture cut into maple tiles.',
  },
  {
    id: 'numbers',
    label: 'Numbers',
    shortLabel: 'Numbers',
    description: 'Sequential engraved walnut numerals from 1 up to 30.',
  },
  {
    id: 'alphabet',
    label: 'English Alphabet',
    shortLabel: 'Alphabet',
    description: 'Upper-case wooden letter blocks with phonics digraphs for 30-piece boards.',
  },
  {
    id: 'shapes',
    label: 'Basic Shapes',
    shortLabel: 'Shapes',
    description: 'Color-stained geometric marquetry tiles with shape names.',
  },
  {
    id: 'diagrams',
    label: 'Educational Diagrams',
    shortLabel: 'Diagrams',
    description: 'Full science and math diagrams sliced cleanly across the puzzle frame.',
  },
] as const;

export const WOODEN_PUZZLE_ITEMS: readonly WoodenPuzzleItem[] = [
  // Pictures (mapped to local ES-imported bundled images in woodenPuzzleAssets.ts)
  {
    id: 'pic_alpine_lake',
    categoryId: 'pictures',
    title: 'Alpine Lake',
    subtitle: 'Mountain reflection & pines',
    accentHex: '#2e6f7e',
  },
  {
    id: 'pic_forest_waterfall',
    categoryId: 'pictures',
    title: 'Forest Waterfall',
    subtitle: 'Sunlit mossy cascade',
    accentHex: '#3f6e4b',
  },
  {
    id: 'pic_geometric_mosaic',
    categoryId: 'pictures',
    title: 'Artisan Mosaic',
    subtitle: 'Hand-laid geometric inlay',
    accentHex: '#8a5a3c',
  },
  {
    id: 'pic_courtyard_arch',
    categoryId: 'pictures',
    title: 'Courtyard Arch',
    subtitle: 'Symmetrical stonework',
    accentHex: '#9a7144',
  },
  {
    id: 'pic_space_cosmos',
    categoryId: 'pictures',
    title: 'Deep Cosmos',
    subtitle: 'Nebula & distant stars',
    accentHex: '#3c4d8a',
  },
  {
    id: 'pic_vintage_train',
    categoryId: 'pictures',
    title: 'Highland Express',
    subtitle: 'Classic viaduct railway',
    accentHex: '#7d4d3e',
  },
  {
    id: 'pic_wild_leopard',
    categoryId: 'pictures',
    title: 'Wild Leopard',
    subtitle: 'Golden savanna portrait',
    accentHex: '#9b7438',
  },

  // Numbers
  {
    id: 'num_classic_walnut',
    categoryId: 'numbers',
    title: 'Classic Numerals',
    subtitle: 'Engraved order 1 to 30',
    accentHex: '#6b4226',
  },

  // English Alphabet
  {
    id: 'alpha_english_blocks',
    categoryId: 'alphabet',
    title: 'English Letter Blocks',
    subtitle: 'A–Z plus CH, SH, TH, WH',
    accentHex: '#5c4033',
  },

  // Basic Shapes
  {
    id: 'shape_marquetry',
    categoryId: 'shapes',
    title: 'Geometric Marquetry',
    subtitle: 'Classic inlaid wood shapes',
    accentHex: '#7a5230',
  },

  // Educational Diagrams
  {
    id: 'diag_solar_system',
    categoryId: 'diagrams',
    title: 'Solar System',
    subtitle: 'Planetary orbit map',
    accentHex: '#25395c',
    diagramKind: 'solar_system',
  },
  {
    id: 'diag_water_cycle',
    categoryId: 'diagrams',
    title: 'Water Cycle',
    subtitle: 'Earth hydrology stages',
    accentHex: '#285d72',
    diagramKind: 'water_cycle',
  },
  {
    id: 'diag_fractions_wheel',
    categoryId: 'diagrams',
    title: 'Fractions & Angles',
    subtitle: 'Circle division chart',
    accentHex: '#6d4c33',
    diagramKind: 'fractions_wheel',
  },
] as const;

export const ALPHABET_TILE_TOKENS: readonly string[] = [
  'A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J',
  'K', 'L', 'M', 'N', 'O', 'P', 'Q', 'R', 'S', 'T',
  'U', 'V', 'W', 'X', 'Y', 'Z', 'CH', 'SH', 'TH', 'WH',
] as const;

export const SHAPE_TILE_SPECS: readonly { label: string; kind: string; fill: string }[] = [
  { label: 'Circle', kind: 'circle', fill: '#9f3f36' },
  { label: 'Square', kind: 'square', fill: '#2c5f78' },
  { label: 'Triangle', kind: 'triangle', fill: '#b87d2c' },
  { label: 'Diamond', kind: 'diamond', fill: '#3f6e4b' },
  { label: 'Pentagon', kind: 'pentagon', fill: '#6c4f7a' },
  { label: 'Hexagon', kind: 'hexagon', fill: '#7f4d32' },
  { label: 'Oval', kind: 'oval', fill: '#355c7d' },
  { label: 'Rectangle', kind: 'rect', fill: '#8a5a3c' },
  { label: 'Star', kind: 'star', fill: '#b5842e' },
  { label: 'Heart', kind: 'heart', fill: '#963d4a' },
  { label: 'Crescent', kind: 'crescent', fill: '#3e5c76' },
  { label: 'Octagon', kind: 'octagon', fill: '#5b6b43' },
  { label: 'Cross', kind: 'cross', fill: '#78423f' },
  { label: 'Ring', kind: 'ring', fill: '#2f6a6a' },
  { label: 'Trapezoid', kind: 'trapezoid', fill: '#8c6239' },
  { label: 'Parallelogram', kind: 'parallelogram', fill: '#4e5d73' },
  { label: 'Heptagon', kind: 'heptagon', fill: '#6c5a3e' },
  { label: 'Arrow Up', kind: 'arrow_up', fill: '#3a6b54' },
  { label: 'Arrow Right', kind: 'arrow_right', fill: '#7c4c63' },
  { label: 'Semicircle', kind: 'semicircle', fill: '#a6683a' },
  { label: 'Kite', kind: 'kite', fill: '#3c5f80' },
  { label: 'Hourglass', kind: 'hourglass', fill: '#7f5539' },
  { label: 'Shield', kind: 'shield', fill: '#445d48' },
  { label: 'Pill', kind: 'pill', fill: '#6f4e68' },
  { label: 'Chevron', kind: 'chevron', fill: '#9c6c2d' },
  { label: 'Trefoil', kind: 'trefoil', fill: '#406b5c' },
  { label: 'Quatrefoil', kind: 'quatrefoil', fill: '#6e473b' },
  { label: 'Arch', kind: 'arch', fill: '#4f5d75' },
  { label: 'Frame', kind: 'frame', fill: '#7a5934' },
  { label: 'Compass', kind: 'compass', fill: '#8c3b36' },
] as const;

export function getWoodenPuzzleItemsByCategory(
  categoryId: WoodenPuzzleCategoryId,
): WoodenPuzzleItem[] {
  return WOODEN_PUZZLE_ITEMS.filter((item) => item.categoryId === categoryId);
}

export function getWoodenPuzzleItemById(itemId: string): WoodenPuzzleItem | null {
  return WOODEN_PUZZLE_ITEMS.find((item) => item.id === itemId) || null;
}

export function getWoodenPuzzleDefaultItem(
  categoryId: WoodenPuzzleCategoryId,
): WoodenPuzzleItem {
  return getWoodenPuzzleItemsByCategory(categoryId)[0] || WOODEN_PUZZLE_ITEMS[0];
}

export function getWoodenPuzzleDims(size: WoodenPuzzleSize): WoodenPuzzleGridDims {
  return WOODEN_PUZZLE_SIZES[size] || WOODEN_PUZZLE_SIZES[16];
}
