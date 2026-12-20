import { ZAPP_EMOJIS, ZappEmojiDef } from '../zappEmojis';
import { FACTORY_GENERATED_EMOJIS } from './generatedManifest';
import {
  CatalogStats,
  CharacterFamilyId,
  CharacterFamilyMeta,
  EmojiCategoryId,
  EmojiCategoryMeta,
  StudioCollectionId,
  StudioEmojiEntry,
} from './studioTypes';

export const CHARACTER_FAMILIES: CharacterFamilyMeta[] = [
  { id: 'spark_fox', label: 'Spark Fox', tagline: 'Electric cobalt & coral Zapp mascot', accentFrom: '#2563EB', accentTo: '#22D3EE' },
  { id: 'astro_owl', label: 'Astro Owl', tagline: 'Violet sky navigator with star lantern', accentFrom: '#7C3AED', accentTo: '#F59E0B' },
  { id: 'moss_turtle', label: 'Moss Turtle', tagline: 'Turquoise turtle with crystal shell', accentFrom: '#06B6D4', accentTo: '#10B981' },
  { id: 'nebula_kitty', label: 'Nebula Kitty', tagline: 'Dreamy cosmic lavender feline', accentFrom: '#6366F1', accentTo: '#EC4899' },
  { id: 'thunder_pup', label: 'Thunder Pup', tagline: 'High-energy loyal cobalt pup', accentFrom: '#0EA5E9', accentTo: '#FACC15' },
  { id: 'crystal_bear', label: 'Crystal Bear', tagline: 'Warm translucent prism bear cub', accentFrom: '#38BDF8', accentTo: '#A855F7' },
  { id: 'royal_griffin', label: 'Royal Griffin', tagline: 'Obsidian & gold crest guardian', accentFrom: '#D97706', accentTo: '#7C3AED' },
  { id: 'chroma_bot', label: 'Chroma Bot', tagline: 'Sleek glass-visor sci-fi droid', accentFrom: '#3B82F6', accentTo: '#14B8A6' },
  { id: 'starlight_sprite', label: 'Starlight Sprite', tagline: 'Luminous aurora star spirit', accentFrom: '#F472B6', accentTo: '#818CF8' },
  { id: 'flare_drake', label: 'Flare Drake', tagline: 'Sapphire & ember pocket dragon', accentFrom: '#F97316', accentTo: '#E11D48' },
  { id: 'cozy_otter', label: 'Cozy Otter', tagline: 'Playful chai-loving river buddy', accentFrom: '#0D9488', accentTo: '#F59E0B' },
  { id: 'zapp_icons', label: 'Zapp Icons', tagline: 'Sculpted crystal & metallic emblems', accentFrom: '#2563EB', accentTo: '#F59E0B' },
  { id: 'zappy_classic', label: 'Zappy Classic', tagline: 'Legacy inline Zapp vector badges', accentFrom: '#6366F1', accentTo: '#38BDF8' },
];

export const CHARACTER_FAMILY_BY_ID: Record<CharacterFamilyId, CharacterFamilyMeta> =
  Object.fromEntries(CHARACTER_FAMILIES.map((f) => [f.id, f])) as Record<
    CharacterFamilyId,
    CharacterFamilyMeta
  >;

/**
 * Complete 30-category Zapp Emoji Studio taxonomy.
 * targetCount values represent the long-term 2,000+ asset roadmap capacity —
 * actual generated counts are tracked strictly via STUDIO_EMOJIS entries.
 */
export const EMOJI_STUDIO_CATEGORIES: EmojiCategoryMeta[] = [
  { id: 'mascots_3d', label: '3D Mascots', description: 'Original sculpted Zapp characters', targetCount: 160, batchGroup: 1 },
  { id: 'moods', label: 'Moods', description: 'Everyday faces & classic Zapp moods', legacyId: 'moods', targetCount: 140, batchGroup: 1 },
  { id: 'vibes', label: 'Vibes', description: 'High-energy lightning, fire & hype', legacyId: 'vibes', targetCount: 110, batchGroup: 1 },
  { id: 'love', label: 'Love', description: 'Hearts, romance & warm affection', legacyId: 'love', targetCount: 100, batchGroup: 1 },
  { id: 'gestures', label: 'Hands', description: 'Waves, thumbs, applause & signs', legacyId: 'gestures', targetCount: 90, batchGroup: 1 },
  { id: 'fun', label: 'Fun', description: 'Food, games, coffee & daily life', legacyId: 'fun', targetCount: 80, batchGroup: 1 },
  { id: 'joy_laugh', label: 'Laugh & Joy', description: 'ROFL, giggles & bright grins', targetCount: 80, batchGroup: 2 },
  { id: 'celebrate', label: 'Celebrate', description: 'Confetti, trophies & milestone cheer', targetCount: 70, batchGroup: 2 },
  { id: 'cool_hype', label: 'Cool & Hype', description: 'Shades, swagger & confident smirks', targetCount: 70, batchGroup: 2 },
  { id: 'sad_comfort', label: 'Sad & Care', description: 'Soft tears, comfort & gentle hugs', targetCount: 65, batchGroup: 2 },
  { id: 'angry_spicy', label: 'Spicy & Mad', description: 'Steam, dramatic glare & bold reactions', targetCount: 60, batchGroup: 2 },
  { id: 'shock_surprised', label: 'Shock & Wow', description: 'Mind blown, gasps & jaw drops', targetCount: 60, batchGroup: 2 },
  { id: 'thinking_curious', label: 'Thinking', description: 'Hmm, puzzled & clever lightbulb', targetCount: 55, batchGroup: 2 },
  { id: 'sleepy_cozy', label: 'Sleepy Cozy', description: 'Yawns, Zzz & bedtime vibes', targetCount: 55, batchGroup: 2 },
  { id: 'forest_critters', label: 'Forest Friends', description: 'Foxes, otters, cubs & woodland pals', targetCount: 85, batchGroup: 3 },
  { id: 'sky_birds', label: 'Sky & Birds', description: 'Owls, falcons & feathered fliers', targetCount: 65, batchGroup: 3 },
  { id: 'ocean_friends', label: 'Ocean Crew', description: 'Crystal turtles, dolphins & reef life', targetCount: 65, batchGroup: 3 },
  { id: 'space_cosmic', label: 'Space & Cosmic', description: 'Galaxies, planets & star voyagers', targetCount: 70, batchGroup: 3 },
  { id: 'fantasy_magic', label: 'Fantasy Magic', description: 'Potions, crystals, runes & drakes', targetCount: 75, batchGroup: 3 },
  { id: 'robots_tech', label: 'Robots & Tech', description: 'Visor bots, circuits & neon gear', targetCount: 75, batchGroup: 3 },
  { id: 'royal_luxury', label: 'Royal Luxury', description: 'Crowns, jewels, crests & gilded gold', targetCount: 60, batchGroup: 4 },
  { id: 'music_beats', label: 'Music & Beats', description: 'Headphones, vinyl & synth waves', targetCount: 60, batchGroup: 4 },
  { id: 'gaming_esports', label: 'Gaming', description: 'Controllers, loot & victory badges', targetCount: 75, batchGroup: 4 },
  { id: 'food_drinks', label: 'Food & Drinks', description: 'Chai, coffee, treats & street bites', targetCount: 70, batchGroup: 4 },
  { id: 'nature_weather', label: 'Nature', description: 'Blossoms, clouds, storms & seasons', targetCount: 60, batchGroup: 4 },
  { id: 'travel_adventure', label: 'Travel', description: 'Maps, planes, compasses & peaks', targetCount: 55, batchGroup: 4 },
  { id: 'sports_fitness', label: 'Sports', description: 'Balls, medals, energy & workouts', targetCount: 55, batchGroup: 4 },
  { id: 'study_work', label: 'Study & Work', description: 'Notebooks, focus & ship-it marks', targetCount: 50, batchGroup: 5 },
  { id: 'symbols_glow', label: 'Glow Symbols', description: '3D bolts, rings, hearts & gems', targetCount: 75, batchGroup: 5 },
  { id: 'festivals_events', label: 'Festivals', description: 'Lanterns, Eid, Diwali & New Year', targetCount: 65, batchGroup: 5 },
];

export const EMOJI_CATEGORY_BY_ID: Record<EmojiCategoryId, EmojiCategoryMeta> =
  Object.fromEntries(EMOJI_STUDIO_CATEGORIES.map((c) => [c.id, c])) as Record<
    EmojiCategoryId,
    EmojiCategoryMeta
  >;

const LEGACY_TRENDING_IDS = new Set([
  'happy',
  'laugh',
  'cool',
  'bolt',
  'fire',
  'heart',
  'heart_eyes',
  'thumbs_up',
  'party',
]);

const LEGACY_EXCLUSIVE_IDS = new Set(['bolt', 'crown', 'starry', 'mindblown', 'rocket', 'heart_fire']);

function deriveTagsFromLegacy(e: ZappEmojiDef): string[] {
  const words = `${e.id.replace(/_/g, ' ')} ${e.label} ${e.category}`.toLowerCase().split(/\s+/);
  return Array.from(new Set(words.filter(Boolean)));
}

const LEGACY_EMOJI_ENTRIES: StudioEmojiEntry[] = ZAPP_EMOJIS.map((e) => ({
  id: e.id,
  token: e.token,
  label: e.label,
  previewChar: e.previewChar,
  category: e.category,
  family: 'zappy_classic',
  tags: deriveTagsFromLegacy(e),
  status: 'generated',
  renderer: 'svg_legacy',
  bgFrom: e.bgFrom,
  bgTo: e.bgTo,
  accent: e.accent,
  isTrending: LEGACY_TRENDING_IDS.has(e.id),
  isNew: false,
  isExclusive: LEGACY_EXCLUSIVE_IDS.has(e.id),
  batchId: 'legacy_v1',
}));

/**
 * Genuine 3D-sculpted WebP raster emojis verified by scripts/zapp-studio-factory/factory.mjs.
 * Every entry corresponds 1:1 with real WebP files under public/assets/zapp-studio/emojis/.
 */
export const GENERATED_3D_EMOJIS: StudioEmojiEntry[] = FACTORY_GENERATED_EMOJIS;

export const STUDIO_EMOJIS: StudioEmojiEntry[] = [
  ...GENERATED_3D_EMOJIS,
  ...LEGACY_EMOJI_ENTRIES,
];

export const STUDIO_EMOJI_BY_ID: Record<string, StudioEmojiEntry> = Object.fromEntries(
  STUDIO_EMOJIS.map((e) => [e.id, e]),
);

export function getEmojiCatalogStats(): CatalogStats {
  const generatedRasterCount = STUDIO_EMOJIS.filter(
    (e) => e.status === 'generated' && e.renderer !== 'svg_legacy',
  ).length;
  const legacySvgCount = STUDIO_EMOJIS.filter(
    (e) => e.status === 'generated' && e.renderer === 'svg_legacy',
  ).length;
  const totalAvailableCount = generatedRasterCount + legacySvgCount;
  const plannedCapacity = EMOJI_STUDIO_CATEGORIES.reduce((sum, c) => sum + c.targetCount, 0);
  const remainingPlannedCount = Math.max(0, plannedCapacity - totalAvailableCount);
  const completionPercent =
    plannedCapacity > 0 ? Math.round((totalAvailableCount / plannedCapacity) * 1000) / 10 : 0;

  return {
    totalCategories: EMOJI_STUDIO_CATEGORIES.length,
    generatedRasterCount,
    legacySvgCount,
    totalAvailableCount,
    plannedCapacity,
    remainingPlannedCount,
    completionPercent,
  };
}

export interface EmojiQueryParams {
  collection?: StudioCollectionId;
  category?: EmojiCategoryId | 'all';
  family?: CharacterFamilyId | 'all';
  search?: string;
  recentIds?: string[];
  favoriteIds?: string[];
  page?: number;
  pageSize?: number;
}

export interface PaginatedResult<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  hasMore: boolean;
}

export function queryStudioEmojis(params: EmojiQueryParams): PaginatedResult<StudioEmojiEntry> {
  const collection = params.collection ?? 'all';
  const category = params.category ?? 'all';
  const family = params.family ?? 'all';
  const q = (params.search || '').trim().toLowerCase();
  const page = Math.max(1, params.page ?? 1);
  const pageSize = Math.max(1, Math.min(params.pageSize ?? 24, 60));

  let source: StudioEmojiEntry[];
  if (collection === 'recent' && !q) {
    source = (params.recentIds || [])
      .map((id) => STUDIO_EMOJI_BY_ID[id])
      .filter((e): e is StudioEmojiEntry => Boolean(e && e.status === 'generated'));
  } else if (collection === 'favorites' && !q) {
    source = (params.favoriteIds || [])
      .map((id) => STUDIO_EMOJI_BY_ID[id])
      .filter((e): e is StudioEmojiEntry => Boolean(e && e.status === 'generated'));
  } else {
    source = STUDIO_EMOJIS.filter((e) => e.status === 'generated');
  }

  const filtered = source.filter((e) => {
    if (collection === 'trending' && !e.isTrending) return false;
    if (collection === 'new' && !e.isNew) return false;
    if (collection === 'exclusive' && !e.isExclusive) return false;

    if (category !== 'all') {
      const inPrimary = e.category === category;
      const inSecondary = Boolean(e.secondaryCategories?.includes(category));
      if (!inPrimary && !inSecondary) return false;
    }
    if (family !== 'all' && e.family !== family) return false;

    if (q) {
      const hay = `${e.id} ${e.label} ${e.category} ${e.family} ${e.tags.join(' ')}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const end = page * pageSize;
  const items = filtered.slice(0, end);
  return {
    items,
    total: filtered.length,
    page,
    pageSize,
    hasMore: end < filtered.length,
  };
}
