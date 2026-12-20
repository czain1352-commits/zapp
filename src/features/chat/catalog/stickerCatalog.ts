import { ZAPP_BUILTIN_STICKERS, ZAPP_STICKER_PACKS } from '../zappStickers';
import { PaginatedResult } from './emojiCatalog';
import { FACTORY_GENERATED_STICKERS } from './generatedManifest';
import {
  CatalogStats,
  CharacterFamilyId,
  StickerCategoryId,
  StickerCategoryMeta,
  StickerPackManifest,
  StudioCollectionId,
  StudioStickerEntry,
} from './studioTypes';

/**
 * Complete 28-category Zapp Sticker Studio taxonomy.
 * targetCount values represent the long-term 3,000+ asset roadmap capacity —
 * actual generated counts are tracked strictly via STUDIO_STICKERS entries.
 */
export const STICKER_STUDIO_CATEGORIES: StickerCategoryMeta[] = [
  { id: 'exclusive_3d', label: 'Zapp 3D', description: 'Original sculpted 3D collectible stickers', targetCount: 220, batchGroup: 1 },
  { id: 'zappy', label: 'Zappy', description: 'Classic Zappy mascot pack', targetCount: 120, batchGroup: 1 },
  { id: 'reactions', label: 'Reactions', description: 'Fast expressive replies & vibes', targetCount: 150, batchGroup: 1 },
  { id: 'party', label: 'Party & Hype', description: 'Celebrations, GG & trophy cheer', targetCount: 130, batchGroup: 1 },
  { id: 'cozy', label: 'Cozy Care', description: 'Warm tea, hugs & daily check-ins', targetCount: 120, batchGroup: 1 },
  { id: 'greetings_daily', label: 'Greetings', description: 'Hey, welcome & everyday hellos', targetCount: 130, batchGroup: 2 },
  { id: 'good_morning', label: 'Good Morning', description: 'Sunrise coffee & morning smiles', targetCount: 110, batchGroup: 2 },
  { id: 'good_night', label: 'Good Night', description: 'Moonlight wishes & sleepy pals', targetCount: 110, batchGroup: 2 },
  { id: 'love_romance', label: 'Love & Hearts', description: 'Glowing hearts, kisses & sweet notes', targetCount: 140, batchGroup: 2 },
  { id: 'best_friends', label: 'Best Friends', description: 'Duo high-fives & squad love', targetCount: 120, batchGroup: 2 },
  { id: 'family_care', label: 'Family & Care', description: 'Take care, proud of you & warmth', targetCount: 100, batchGroup: 2 },
  { id: 'funny_memes', label: 'Funny', description: 'Playful roasts, giggles & chaos', targetCount: 150, batchGroup: 3 },
  { id: 'savage_cool', label: 'Cool & Boss', description: 'Sunglasses, confidence & sleek vibes', targetCount: 120, batchGroup: 3 },
  { id: 'sorry_oops', label: 'Oops & Sorry', description: 'Puppy eyes, apologies & forgiveness', targetCount: 90, batchGroup: 3 },
  { id: 'thanks_gratitude', label: 'Thank You', description: 'Appreciation, flowers & gratitude', targetCount: 100, batchGroup: 3 },
  { id: 'congrats_wins', label: 'Congrats', description: 'Trophies, stars & victory banners', targetCount: 100, batchGroup: 3 },
  { id: 'birthdays_gifts', label: 'Birthdays', description: 'Cakes, candles & neon gift boxes', targetCount: 110, batchGroup: 3 },
  { id: 'motivation_boss', label: 'Motivation', description: 'Keep going, focus & big energy', targetCount: 95, batchGroup: 4 },
  { id: 'gaming_squad', label: 'Gaming Squad', description: 'Clutch plays, AFK & GG WP', targetCount: 140, batchGroup: 4 },
  { id: 'music_party', label: 'Music', description: 'Headphones, DJ beats & dance', targetCount: 100, batchGroup: 4 },
  { id: 'coffee_chai', label: 'Coffee & Chai', description: 'Hot mugs, breaks & cozy sips', targetCount: 90, batchGroup: 4 },
  { id: 'foodie_snacks', label: 'Foodie', description: 'Pizza, sweets & late-night snacks', targetCount: 110, batchGroup: 4 },
  { id: 'travel_vibes', label: 'Travel', description: 'Road trips, flights & adventures', targetCount: 95, batchGroup: 5 },
  { id: 'space_scifi', label: 'Space & Sci-Fi', description: 'Nebulas, visors & cosmic drift', targetCount: 120, batchGroup: 5 },
  { id: 'magic_fantasy', label: 'Magic Fantasy', description: 'Lanterns, spells & crystal drakes', targetCount: 120, batchGroup: 5 },
  { id: 'royal_crowns', label: 'Royal', description: 'Crowns, jewels & velvet crests', targetCount: 95, batchGroup: 5 },
  { id: 'typography_badges', label: 'Text Badges', description: 'Glowing 3D expressive phrase art', targetCount: 150, batchGroup: 5 },
  { id: 'glossy_icons', label: 'Glossy Icons', description: 'Crystal paws, rockets, stars & gifts', targetCount: 120, batchGroup: 5 },
];

export const STICKER_CATEGORY_BY_ID: Record<StickerCategoryId, StickerCategoryMeta> =
  Object.fromEntries(STICKER_STUDIO_CATEGORIES.map((c) => [c.id, c])) as Record<
    StickerCategoryId,
    StickerCategoryMeta
  >;

const LEGACY_STICKERS: StudioStickerEntry[] = ZAPP_BUILTIN_STICKERS.map((s) => ({
  id: s.id,
  packId: s.packId,
  label: s.label,
  caption: s.caption,
  category: s.packId,
  family: 'zappy_classic',
  tags: Array.from(
    new Set(`${s.id.replace(/_/g, ' ')} ${s.label} ${s.caption} ${s.packId}`.toLowerCase().split(/\s+/).filter(Boolean)),
  ),
  status: 'generated',
  renderer: 'svg_legacy',
  isTrending: ['zappy_hi', 'zappy_love', 'react_fire', 'party_gg', 'cozy_tea'].includes(s.id),
  isNew: false,
  isExclusive: s.packId === 'zappy',
  batchId: 'legacy_v1',
}));

/**
 * Genuine 3D-sculpted WebP raster stickers verified by scripts/zapp-studio-factory/factory.mjs.
 * Every entry matches real WebP files under public/assets/zapp-studio/stickers/.
 * IDs match Firestore rules strictly: ^[a-zA-Z0-9_-]+$
 */
export const GENERATED_3D_STICKERS: StudioStickerEntry[] = FACTORY_GENERATED_STICKERS;

function getPackStickerIds(packId: string): string[] {
  return GENERATED_3D_STICKERS.filter((s) => s.packId === packId).map((s) => s.id);
}

function getPackCoverThumb(packId: string): string | undefined {
  return GENERATED_3D_STICKERS.find((s) => s.packId === packId && s.thumbPath)?.thumbPath;
}

export const STUDIO_STICKERS: StudioStickerEntry[] = [
  ...GENERATED_3D_STICKERS,
  ...LEGACY_STICKERS,
];

export const STUDIO_STICKER_BY_ID: Record<string, StudioStickerEntry> = Object.fromEntries(
  STUDIO_STICKERS.map((s) => [s.id, s]),
);

const LEGACY_PACK_META: Record<
  string,
  { shortDesc: string; accentFrom: string; accentTo: string; family: CharacterFamilyId; tags: string[] }
> = {
  zappy: {
    shortDesc: 'Classic Zappy mascot vector replies.',
    accentFrom: '#38BDF8',
    accentTo: '#6366F1',
    family: 'zappy_classic',
    tags: ['zappy', 'mascot', 'classic', 'legacy'],
  },
  reactions: {
    shortDesc: 'Quick bold reactions for busy chats.',
    accentFrom: '#F97316',
    accentTo: '#EC4899',
    family: 'zappy_classic',
    tags: ['vibes', 'reactions', 'fire', '100'],
  },
  party: {
    shortDesc: 'Celebrations, GG wins & music hype.',
    accentFrom: '#14B8A6',
    accentTo: '#6366F1',
    family: 'zappy_classic',
    tags: ['party', 'hype', 'gg', 'win'],
  },
  cozy: {
    shortDesc: 'Warm chai, hugs, morning & night notes.',
    accentFrom: '#EA580C',
    accentTo: '#312E81',
    family: 'zappy_classic',
    tags: ['cozy', 'chai', 'hug', 'morning', 'night'],
  },
};

export const STICKER_PACK_MANIFESTS: StickerPackManifest[] = [
  // Exclusive 3D Founders Pack (dynamically backed by verified factory stickers)
  {
    id: 'zapp_3d_founders',
    name: 'Zapp 3D Founders',
    shortDesc: 'Original sculpted 3D mascots & cozy companions with crisp transparent edges.',
    badge: '3D',
    category: 'exclusive_3d',
    family: 'astro_owl',
    accentFrom: '#6D28D9',
    accentTo: '#06B6D4',
    coverThumbPath: getPackCoverThumb('zapp_3d_founders'),
    isBuiltIn: true,
    isExclusive: true,
    isTrending: true,
    isNew: true,
    status: getPackStickerIds('zapp_3d_founders').length > 0 ? 'generated' : 'planned',
    plannedCount: 24,
    stickerIds: getPackStickerIds('zapp_3d_founders'),
    tags: ['3d', 'exclusive', 'founders', 'owl', 'turtle', 'kitty', 'otter', 'drake', 'collectible'],
    version: '1.1.0',
  },
  // Existing 4 Built-in Packs (PRESERVED)
  ...ZAPP_STICKER_PACKS.map((p): StickerPackManifest => {
    const meta = LEGACY_PACK_META[p.id];
    const ids = ZAPP_BUILTIN_STICKERS.filter((s) => s.packId === p.id).map((s) => s.id);
    return {
      id: p.id,
      name: p.name,
      shortDesc: meta.shortDesc,
      badge: p.badge,
      category: p.id,
      family: meta.family,
      accentFrom: meta.accentFrom,
      accentTo: meta.accentTo,
      isBuiltIn: true,
      isExclusive: p.id === 'zappy',
      isTrending: p.id === 'zappy' || p.id === 'reactions',
      status: 'generated',
      plannedCount: ids.length,
      stickerIds: ids,
      tags: meta.tags,
      version: '1.0.0',
    };
  }),
  // Planned Batch Packs (honestly flagged as 'planned', zero fake stickers)
  {
    id: 'spark_fox_emotions',
    name: 'Spark Fox Vol. 1',
    shortDesc: 'Sculpted Spark Fox thumbs-up, crystal love & hero motivation stickers.',
    badge: 'FX',
    category: 'greetings_daily',
    family: 'spark_fox',
    accentFrom: '#2563EB',
    accentTo: '#22D3EE',
    coverThumbPath: getPackCoverThumb('spark_fox_emotions'),
    isBuiltIn: true,
    isExclusive: true,
    isTrending: true,
    isNew: true,
    status: getPackStickerIds('spark_fox_emotions').length > 0 ? 'generated' : 'planned',
    plannedCount: 48,
    stickerIds: getPackStickerIds('spark_fox_emotions'),
    tags: ['spark', 'fox', 'mascot', 'love', 'motivation', '3d'],
    version: getPackStickerIds('spark_fox_emotions').length > 0 ? '1.0.0' : '0.0.0',
  },
  {
    id: 'glow_typography_pro',
    name: 'Zapp Glow Phrases',
    shortDesc: '3D sculpted Good Morning, Good Night, Salam!, Thanks, Congrats & Best Friends badges.',
    badge: 'TX',
    category: 'typography_badges',
    family: 'zapp_icons',
    accentFrom: '#EC4899',
    accentTo: '#F59E0B',
    coverThumbPath: getPackCoverThumb('glow_typography_pro'),
    isBuiltIn: true,
    isExclusive: true,
    isTrending: true,
    isNew: true,
    status: getPackStickerIds('glow_typography_pro').length > 0 ? 'generated' : 'planned',
    plannedCount: 64,
    stickerIds: getPackStickerIds('glow_typography_pro'),
    tags: ['greetings', 'typography', 'morning', 'night', 'salam', 'congrats', '3d'],
    version: getPackStickerIds('glow_typography_pro').length > 0 ? '1.0.0' : '0.0.0',
  },
  {
    id: 'chroma_bot_tech',
    name: 'Chroma Bot Club',
    shortDesc: 'Glass-visor sci-fi bots for parties, gaming GG squads & space adventures.',
    badge: 'CB',
    category: 'space_scifi',
    family: 'chroma_bot',
    accentFrom: '#0EA5E9',
    accentTo: '#14B8A6',
    coverThumbPath: getPackCoverThumb('chroma_bot_tech'),
    isBuiltIn: true,
    isExclusive: true,
    isTrending: true,
    isNew: true,
    status: getPackStickerIds('chroma_bot_tech').length > 0 ? 'generated' : 'planned',
    plannedCount: 40,
    stickerIds: getPackStickerIds('chroma_bot_tech'),
    tags: ['robot', 'tech', 'scifi', 'gaming', 'party', '3d'],
    version: getPackStickerIds('chroma_bot_tech').length > 0 ? '1.0.0' : '0.0.0',
  },
  {
    id: 'royal_crystal_icons',
    name: 'Royal Crystal Icons',
    shortDesc: 'Regal griffin, sapphire gifts, emerald clover, neon pizza & wizard magic.',
    badge: 'RC',
    category: 'glossy_icons',
    family: 'royal_griffin',
    accentFrom: '#D97706',
    accentTo: '#7C3AED',
    coverThumbPath: getPackCoverThumb('royal_crystal_icons'),
    isBuiltIn: true,
    isExclusive: true,
    isTrending: true,
    isNew: true,
    status: getPackStickerIds('royal_crystal_icons').length > 0 ? 'generated' : 'planned',
    plannedCount: 50,
    stickerIds: getPackStickerIds('royal_crystal_icons'),
    tags: ['royal', 'griffin', 'gift', 'clover', 'icons', '3d'],
    version: getPackStickerIds('royal_crystal_icons').length > 0 ? '1.0.0' : '0.0.0',
  },
];

export const STICKER_PACK_BY_ID: Record<string, StickerPackManifest> = Object.fromEntries(
  STICKER_PACK_MANIFESTS.map((p) => [p.id, p]),
);

export function getStickerCatalogStats(): CatalogStats {
  const generatedRasterCount = STUDIO_STICKERS.filter(
    (s) => s.status === 'generated' && s.renderer !== 'svg_legacy',
  ).length;
  const legacySvgCount = STUDIO_STICKERS.filter(
    (s) => s.status === 'generated' && s.renderer === 'svg_legacy',
  ).length;
  const totalAvailableCount = generatedRasterCount + legacySvgCount;
  const plannedCapacity = STICKER_STUDIO_CATEGORIES.reduce((sum, c) => sum + c.targetCount, 0);
  const remainingPlannedCount = Math.max(0, plannedCapacity - totalAvailableCount);
  const completionPercent =
    plannedCapacity > 0 ? Math.round((totalAvailableCount / plannedCapacity) * 1000) / 10 : 0;

  return {
    totalCategories: STICKER_STUDIO_CATEGORIES.length,
    generatedRasterCount,
    legacySvgCount,
    totalAvailableCount,
    plannedCapacity,
    remainingPlannedCount,
    completionPercent,
  };
}

export interface StickerQueryParams {
  collection?: StudioCollectionId;
  category?: StickerCategoryId | 'all';
  packId?: string | 'all';
  family?: CharacterFamilyId | 'all';
  search?: string;
  recentIds?: string[];
  favoriteIds?: string[];
  page?: number;
  pageSize?: number;
}

export function queryStudioStickers(
  params: StickerQueryParams,
): PaginatedResult<StudioStickerEntry> {
  const collection = params.collection ?? 'all';
  const category = params.category ?? 'all';
  const packId = params.packId ?? 'all';
  const family = params.family ?? 'all';
  const q = (params.search || '').trim().toLowerCase();
  const page = Math.max(1, params.page ?? 1);
  const pageSize = Math.max(1, Math.min(params.pageSize ?? 20, 48));

  let source: StudioStickerEntry[];
  if (collection === 'recent' && !q) {
    source = (params.recentIds || [])
      .map((id) => STUDIO_STICKER_BY_ID[id])
      .filter((s): s is StudioStickerEntry => Boolean(s && s.status === 'generated'));
  } else if (collection === 'favorites' && !q) {
    source = (params.favoriteIds || [])
      .map((id) => STUDIO_STICKER_BY_ID[id])
      .filter((s): s is StudioStickerEntry => Boolean(s && s.status === 'generated'));
  } else {
    source = STUDIO_STICKERS.filter((s) => s.status === 'generated');
  }

  const filtered = source.filter((s) => {
    if (collection === 'trending' && !s.isTrending) return false;
    if (collection === 'new' && !s.isNew) return false;
    if (collection === 'exclusive' && !s.isExclusive) return false;

    if (packId !== 'all' && s.packId !== packId) return false;
    if (category !== 'all' && s.category !== category) return false;
    if (family !== 'all' && s.family !== family) return false;

    if (q) {
      const hay = `${s.id} ${s.label} ${s.caption || ''} ${s.packId} ${s.category} ${s.family} ${s.tags.join(' ')}`.toLowerCase();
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
