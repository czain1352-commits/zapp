export type AssetStatus = 'generated' | 'planned';

export type AssetRendererKind =
  | 'webp_3d'
  | 'animated_webp'
  | 'gif'
  | 'svg_legacy'
  | 'planned';

export type StudioCollectionId =
  | 'all'
  | 'recent'
  | 'favorites'
  | 'trending'
  | 'new'
  | 'exclusive';

export type EmojiCategoryId =
  | 'moods'
  | 'vibes'
  | 'love'
  | 'gestures'
  | 'fun'
  | 'joy_laugh'
  | 'celebrate'
  | 'cool_hype'
  | 'sad_comfort'
  | 'angry_spicy'
  | 'shock_surprised'
  | 'thinking_curious'
  | 'sleepy_cozy'
  | 'mascots_3d'
  | 'forest_critters'
  | 'sky_birds'
  | 'ocean_friends'
  | 'space_cosmic'
  | 'fantasy_magic'
  | 'robots_tech'
  | 'royal_luxury'
  | 'music_beats'
  | 'gaming_esports'
  | 'food_drinks'
  | 'nature_weather'
  | 'travel_adventure'
  | 'sports_fitness'
  | 'study_work'
  | 'symbols_glow'
  | 'festivals_events';

export type StickerCategoryId =
  | 'zappy'
  | 'reactions'
  | 'party'
  | 'cozy'
  | 'exclusive_3d'
  | 'greetings_daily'
  | 'love_romance'
  | 'best_friends'
  | 'family_care'
  | 'funny_memes'
  | 'savage_cool'
  | 'sorry_oops'
  | 'thanks_gratitude'
  | 'congrats_wins'
  | 'birthdays_gifts'
  | 'motivation_boss'
  | 'gaming_squad'
  | 'music_party'
  | 'coffee_chai'
  | 'foodie_snacks'
  | 'good_morning'
  | 'good_night'
  | 'travel_vibes'
  | 'space_scifi'
  | 'magic_fantasy'
  | 'royal_crowns'
  | 'typography_badges'
  | 'glossy_icons';

export type CharacterFamilyId =
  | 'spark_fox'
  | 'astro_owl'
  | 'moss_turtle'
  | 'nebula_kitty'
  | 'thunder_pup'
  | 'crystal_bear'
  | 'royal_griffin'
  | 'chroma_bot'
  | 'starlight_sprite'
  | 'flare_drake'
  | 'cozy_otter'
  | 'zapp_icons'
  | 'zappy_classic';

export interface CharacterFamilyMeta {
  id: CharacterFamilyId;
  label: string;
  tagline: string;
  accentFrom: string;
  accentTo: string;
}

export interface EmojiCategoryMeta {
  id: EmojiCategoryId;
  label: string;
  description: string;
  legacyId?: 'moods' | 'vibes' | 'love' | 'gestures' | 'fun';
  targetCount: number;
  batchGroup: number;
}

export interface StickerCategoryMeta {
  id: StickerCategoryId;
  label: string;
  description: string;
  targetCount: number;
  batchGroup: number;
}

export interface StudioEmojiEntry {
  /** Unique slug matching ^[a-z0-9_]+$ for :z_<id>: token safety */
  id: string;
  token: string;
  label: string;
  previewChar: string;
  category: EmojiCategoryId;
  secondaryCategories?: EmojiCategoryId[];
  family: CharacterFamilyId;
  tags: string[];
  status: AssetStatus;
  renderer: AssetRendererKind;
  /** Relative path under public/ (resolved with import.meta.env.BASE_URL) */
  thumbPath?: string;
  fullPath?: string;
  /** Legacy gradient metadata retained for backwards compatibility */
  bgFrom?: string;
  bgTo?: string;
  accent?: string;
  isTrending?: boolean;
  isNew?: boolean;
  isExclusive?: boolean;
  batchId?: string;
  createdAt?: string;
}

export interface StudioStickerEntry {
  /** Strict Firestore rule compliance: ^[a-zA-Z0-9_-]+$, max 64 chars */
  id: string;
  packId: string;
  label: string;
  caption?: string;
  category: StickerCategoryId;
  family: CharacterFamilyId;
  tags: string[];
  status: AssetStatus;
  renderer: AssetRendererKind;
  thumbPath?: string;
  fullPath?: string;
  animated?: boolean;
  isTrending?: boolean;
  isNew?: boolean;
  isExclusive?: boolean;
  batchId?: string;
}

export interface StickerPackManifest {
  /** Strict Firestore rule compliance: ^[a-zA-Z0-9_-]+$, max 64 chars */
  id: string;
  name: string;
  shortDesc: string;
  badge: string;
  category: StickerCategoryId;
  family: CharacterFamilyId;
  accentFrom: string;
  accentTo: string;
  coverThumbPath?: string;
  isBuiltIn: boolean;
  isExclusive?: boolean;
  isTrending?: boolean;
  isNew?: boolean;
  /** Honest readiness state: never claim planned packs are generated */
  status: AssetStatus;
  /** Planned total capacity for the full batch pipeline */
  plannedCount: number;
  /** Authoritative sticker IDs currently generated and usable */
  stickerIds: string[];
  tags: string[];
  version: string;
}

export interface CatalogStats {
  totalCategories: number;
  generatedRasterCount: number;
  legacySvgCount: number;
  totalAvailableCount: number;
  plannedCapacity: number;
  remainingPlannedCount: number;
  completionPercent: number;
}
