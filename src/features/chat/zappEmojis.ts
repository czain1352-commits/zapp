import { FACTORY_RASTER_EMOJI_META } from './catalog/generatedManifest';

export type ZappEmojiCategoryId = 'moods' | 'vibes' | 'love' | 'gestures' | 'fun';

export interface ZappEmojiCategory {
  id: ZappEmojiCategoryId;
  label: string;
}

export interface ZappEmojiDef {
  id: string;
  token: string;
  label: string;
  previewChar: string;
  category: ZappEmojiCategoryId;
  bgFrom: string;
  bgTo: string;
  accent: string;
  variant:
    | 'happy'
    | 'grin'
    | 'laugh'
    | 'wink'
    | 'cool'
    | 'blush'
    | 'starry'
    | 'mindblown'
    | 'thinking'
    | 'sleepy'
    | 'cry'
    | 'angry'
    | 'shock'
    | 'smirk'
    | 'party'
    | 'bolt'
    | 'fire'
    | 'sparkle'
    | 'crown'
    | 'rocket'
    | 'rainbow'
    | 'music'
    | 'trophy'
    | 'heart'
    | 'heart_fire'
    | 'heart_eyes'
    | 'kiss'
    | 'hug'
    | 'rose'
    | 'wave'
    | 'thumbs_up'
    | 'clap'
    | 'peace'
    | 'flex'
    | 'pray'
    | 'coffee'
    | 'pizza'
    | 'cake'
    | 'game'
    | 'camera'
    | 'moon'
    | 'sun';
}

export const ZAPP_EMOJI_CATEGORIES: ZappEmojiCategory[] = [
  { id: 'moods', label: 'Moods' },
  { id: 'vibes', label: 'Vibes' },
  { id: 'love', label: 'Love' },
  { id: 'gestures', label: 'Hands' },
  { id: 'fun', label: 'Fun' },
];

export const ZAPP_EMOJIS: ZappEmojiDef[] = [
  // Moods
  { id: 'happy', token: ':z_happy:', label: 'Zapp Smile', previewChar: '😊', category: 'moods', bgFrom: '#FFE566', bgTo: '#FF9F1C', accent: '#7C2D12', variant: 'happy' },
  { id: 'grin', token: ':z_grin:', label: 'Big Grin', previewChar: '😄', category: 'moods', bgFrom: '#FFEC70', bgTo: '#F59E0B', accent: '#78350F', variant: 'grin' },
  { id: 'laugh', token: ':z_laugh:', label: 'LOL Tears', previewChar: '😂', category: 'moods', bgFrom: '#FDE047', bgTo: '#FB923C', accent: '#38BDF8', variant: 'laugh' },
  { id: 'wink', token: ':z_wink:', label: 'Cheeky Wink', previewChar: '😉', category: 'moods', bgFrom: '#FDE68A', bgTo: '#F97316', accent: '#7C2D12', variant: 'wink' },
  { id: 'cool', token: ':z_cool:', label: 'Zapp Shades', previewChar: '😎', category: 'moods', bgFrom: '#7DD3FC', bgTo: '#6366F1', accent: '#0F172A', variant: 'cool' },
  { id: 'blush', token: ':z_blush:', label: 'Warm Blush', previewChar: '☺️', category: 'moods', bgFrom: '#FED7AA', bgTo: '#FB7185', accent: '#9F1239', variant: 'blush' },
  { id: 'starry', token: ':z_starry:', label: 'Star Struck', previewChar: '🤩', category: 'moods', bgFrom: '#FEF08A', bgTo: '#EC4899', accent: '#FEF9C3', variant: 'starry' },
  { id: 'mindblown', token: ':z_mindblown:', label: 'Mind Blown', previewChar: '🤯', category: 'moods', bgFrom: '#C084FC', bgTo: '#EC4899', accent: '#FEF08A', variant: 'mindblown' },
  { id: 'thinking', token: ':z_thinking:', label: 'Hmm...', previewChar: '🤔', category: 'moods', bgFrom: '#FDE047', bgTo: '#EAB308', accent: '#713F12', variant: 'thinking' },
  { id: 'sleepy', token: ':z_sleepy:', label: 'Sleepy Zzz', previewChar: '😴', category: 'moods', bgFrom: '#A5B4FC', bgTo: '#4F46E5', accent: '#E0E7FF', variant: 'sleepy' },
  { id: 'cry', token: ':z_cry:', label: 'Soft Tears', previewChar: '😢', category: 'moods', bgFrom: '#93C5FD', bgTo: '#3B82F6', accent: '#E0F2FE', variant: 'cry' },
  { id: 'angry', token: ':z_angry:', label: 'Spicy Mad', previewChar: '😠', category: 'moods', bgFrom: '#FCA5A5', bgTo: '#DC2626', accent: '#450A0A', variant: 'angry' },
  { id: 'shock', token: ':z_shock:', label: 'Whoa!', previewChar: '😮', category: 'moods', bgFrom: '#FDBA74', bgTo: '#EA580C', accent: '#431407', variant: 'shock' },
  { id: 'smirk', token: ':z_smirk:', label: 'Smooth Smirk', previewChar: '😏', category: 'moods', bgFrom: '#DDD6FE', bgTo: '#7C3AED', accent: '#2E1065', variant: 'smirk' },

  // Vibes
  { id: 'bolt', token: ':z_bolt:', label: 'Zapp Bolt', previewChar: '⚡', category: 'vibes', bgFrom: '#38BDF8', bgTo: '#6366F1', accent: '#FDE047', variant: 'bolt' },
  { id: 'fire', token: ':z_fire:', label: 'On Fire', previewChar: '🔥', category: 'vibes', bgFrom: '#FDE047', bgTo: '#EF4444', accent: '#FEF9C3', variant: 'fire' },
  { id: 'sparkle', token: ':z_sparkle:', label: 'Glow Spark', previewChar: '✨', category: 'vibes', bgFrom: '#F472B6', bgTo: '#8B5CF6', accent: '#FEF08A', variant: 'sparkle' },
  { id: 'party', token: ':z_party:', label: 'Celebrate', previewChar: '🎉', category: 'vibes', bgFrom: '#34D399', bgTo: '#0EA5E9', accent: '#FDE047', variant: 'party' },
  { id: 'crown', token: ':z_crown:', label: 'Royalty', previewChar: '👑', category: 'vibes', bgFrom: '#FDE047', bgTo: '#D97706', accent: '#FFFBEB', variant: 'crown' },
  { id: 'rocket', token: ':z_rocket:', label: 'Launch', previewChar: '🚀', category: 'vibes', bgFrom: '#60A5FA', bgTo: '#4F46E5', accent: '#F97316', variant: 'rocket' },
  { id: 'rainbow', token: ':z_rainbow:', label: 'Good Aura', previewChar: '🌈', category: 'vibes', bgFrom: '#38BDF8', bgTo: '#A855F7', accent: '#FDE047', variant: 'rainbow' },
  { id: 'music', token: ':z_music:', label: 'Music Vibe', previewChar: '🎵', category: 'vibes', bgFrom: '#EC4899', bgTo: '#6366F1', accent: '#FFFFFF', variant: 'music' },
  { id: 'trophy', token: ':z_trophy:', label: 'Champion', previewChar: '🏆', category: 'vibes', bgFrom: '#FCD34D', bgTo: '#B45309', accent: '#FEF3C7', variant: 'trophy' },

  // Love
  { id: 'heart', token: ':z_heart:', label: 'Zapp Heart', previewChar: '❤️', category: 'love', bgFrom: '#FB7185', bgTo: '#E11D48', accent: '#FFE4E6', variant: 'heart' },
  { id: 'heart_fire', token: ':z_heart_fire:', label: 'Heart Flame', previewChar: '❤️‍🔥', category: 'love', bgFrom: '#F43F5E', bgTo: '#F97316', accent: '#FEF08A', variant: 'heart_fire' },
  { id: 'heart_eyes', token: ':z_heart_eyes:', label: 'Adore', previewChar: '😍', category: 'love', bgFrom: '#FDE047', bgTo: '#F43F5E', accent: '#E11D48', variant: 'heart_eyes' },
  { id: 'kiss', token: ':z_kiss:', label: 'Sweet Kiss', previewChar: '😘', category: 'love', bgFrom: '#FBCFE8', bgTo: '#EC4899', accent: '#BE123C', variant: 'kiss' },
  { id: 'hug', token: ':z_hug:', label: 'Warm Hug', previewChar: '🤗', category: 'love', bgFrom: '#FDE68A', bgTo: '#FB923C', accent: '#F43F5E', variant: 'hug' },
  { id: 'rose', token: ':z_rose:', label: 'Bloom', previewChar: '🌹', category: 'love', bgFrom: '#FDA4AF', bgTo: '#BE123C', accent: '#34D399', variant: 'rose' },

  // Hands & Gestures
  { id: 'wave', token: ':z_wave:', label: 'Hey There', previewChar: '👋', category: 'gestures', bgFrom: '#FDE047', bgTo: '#F59E0B', accent: '#FFFBEB', variant: 'wave' },
  { id: 'thumbs_up', token: ':z_thumbs_up:', label: 'Awesome', previewChar: '👍', category: 'gestures', bgFrom: '#34D399', bgTo: '#059669', accent: '#ECFDF5', variant: 'thumbs_up' },
  { id: 'clap', token: ':z_clap:', label: 'Applause', previewChar: '👏', category: 'gestures', bgFrom: '#FCD34D', bgTo: '#EA580C', accent: '#FEF3C7', variant: 'clap' },
  { id: 'peace', token: ':z_peace:', label: 'Peace Out', previewChar: '✌️', category: 'gestures', bgFrom: '#A78BFA', bgTo: '#6D28D9', accent: '#F5F3FF', variant: 'peace' },
  { id: 'flex', token: ':z_flex:', label: 'Strong', previewChar: '💪', category: 'gestures', bgFrom: '#FB923C', bgTo: '#DC2626', accent: '#FEF08A', variant: 'flex' },
  { id: 'pray', token: ':z_pray:', label: 'Thank You', previewChar: '🙏', category: 'gestures', bgFrom: '#67E8F9', bgTo: '#0284C7', accent: '#F0F9FF', variant: 'pray' },

  // Fun & Daily
  { id: 'coffee', token: ':z_coffee:', label: 'Chai & Coffee', previewChar: '☕', category: 'fun', bgFrom: '#FDBA74', bgTo: '#9A3412', accent: '#FFF7ED', variant: 'coffee' },
  { id: 'pizza', token: ':z_pizza:', label: 'Pizza Slice', previewChar: '🍕', category: 'fun', bgFrom: '#FDE047', bgTo: '#EA580C', accent: '#DC2626', variant: 'pizza' },
  { id: 'cake', token: ':z_cake:', label: 'Sweet Cake', previewChar: '🎂', category: 'fun', bgFrom: '#F9A8D4', bgTo: '#DB2777', accent: '#FEF08A', variant: 'cake' },
  { id: 'game', token: ':z_game:', label: 'Game Time', previewChar: '🎮', category: 'fun', bgFrom: '#818CF8', bgTo: '#4338CA', accent: '#34D399', variant: 'game' },
  { id: 'camera', token: ':z_camera:', label: 'Snap Pic', previewChar: '📸', category: 'fun', bgFrom: '#64748B', bgTo: '#1E293B', accent: '#38BDF8', variant: 'camera' },
  { id: 'moon', token: ':z_moon:', label: 'Night Sky', previewChar: '🌙', category: 'fun', bgFrom: '#312E81', bgTo: '#1E1B4B', accent: '#FDE047', variant: 'moon' },
  { id: 'sun', token: ':z_sun:', label: 'Bright Day', previewChar: '☀️', category: 'fun', bgFrom: '#FEF08A', bgTo: '#F97316', accent: '#FFFFFF', variant: 'sun' },
];

export const ZAPP_EMOJI_BY_ID: Record<string, ZappEmojiDef> = Object.fromEntries(
  ZAPP_EMOJIS.map((e) => [e.id, e]),
);

export interface StudioRasterEmojiMeta {
  id: string;
  token: string;
  label: string;
  previewChar: string;
  thumbPath: string;
  fullPath: string;
}

/**
 * Lightweight zero-cycle registry of verified 3D WebP emoji tokens emitted by
 * scripts/zapp-studio-factory/factory.mjs so message parsing, previews, and
 * localStorage recent/favorites work seamlessly alongside the 42 legacy SVGs.
 */
export const STUDIO_RASTER_EMOJI_META: Record<string, StudioRasterEmojiMeta> =
  FACTORY_RASTER_EMOJI_META;

export function isKnownZappEmojiId(id: string): boolean {
  return Boolean(ZAPP_EMOJI_BY_ID[id] || STUDIO_RASTER_EMOJI_META[id]);
}

const TOKEN_REGEX = /:z_([a-z0-9_]+):/g;

export type ZappMessageSegment =
  | { type: 'text'; value: string }
  | { type: 'emoji'; emoji: ZappEmojiDef }
  | { type: 'studio_emoji'; emoji: StudioRasterEmojiMeta };

export function parseZappEmojiSegments(text: string): ZappMessageSegment[] {
  if (!text) return [];
  const segments: ZappMessageSegment[] = [];
  let lastIndex = 0;
  TOKEN_REGEX.lastIndex = 0;
  let match: RegExpExecArray | null = TOKEN_REGEX.exec(text);

  while (match !== null) {
    const id = match[1];
    const raster = STUDIO_RASTER_EMOJI_META[id];
    const legacy = ZAPP_EMOJI_BY_ID[id];
    if (raster || legacy) {
      if (match.index > lastIndex) {
        segments.push({ type: 'text', value: text.slice(lastIndex, match.index) });
      }
      if (raster) {
        segments.push({ type: 'studio_emoji', emoji: raster });
      } else if (legacy) {
        segments.push({ type: 'emoji', emoji: legacy });
      }
      lastIndex = match.index + match[0].length;
    }
    match = TOKEN_REGEX.exec(text);
  }

  if (lastIndex < text.length) {
    segments.push({ type: 'text', value: text.slice(lastIndex) });
  }
  return segments;
}

export function isZappEmojiOnlyMessage(text: string): boolean {
  const segments = parseZappEmojiSegments(text);
  if (segments.length === 0) return false;
  let emojiCount = 0;
  for (const seg of segments) {
    if (seg.type === 'emoji' || seg.type === 'studio_emoji') {
      emojiCount += 1;
    } else if (seg.value.trim().length > 0) {
      return false;
    }
  }
  return emojiCount >= 1 && emojiCount <= 3;
}

export function formatZappTextPreview(text: string): string {
  if (!text) return '';
  return text.replace(TOKEN_REGEX, (full, id: string) => {
    const raster = STUDIO_RASTER_EMOJI_META[id];
    if (raster) return raster.previewChar;
    const emoji = ZAPP_EMOJI_BY_ID[id];
    return emoji ? emoji.previewChar : full;
  });
}

const RECENT_KEY = 'zapp_custom_emojis_recent_v1';
const FAVORITES_KEY = 'zapp_custom_emojis_favs_v1';

export function loadRecentZappEmojis(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_KEY);
    if (!raw) return ['spark_fox_smile', 'volt_gem', 'happy', 'laugh', 'bolt', 'heart', 'fire', 'thumbs_up'];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((id): id is string => typeof id === 'string' && isKnownZappEmojiId(id));
  } catch {
    return ['happy', 'laugh', 'bolt', 'heart'];
  }
}

export function recordRecentZappEmoji(emojiId: string): string[] {
  if (!isKnownZappEmojiId(emojiId)) return loadRecentZappEmojis();
  const next = [emojiId, ...loadRecentZappEmojis().filter((id) => id !== emojiId)].slice(0, 24);
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors
  }
  return next;
}

export function loadFavoriteZappEmojis(): string[] {
  try {
    const raw = localStorage.getItem(FAVORITES_KEY);
    if (!raw) return ['spark_fox_smile', 'volt_gem', 'bolt', 'heart', 'laugh', 'fire'];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((id): id is string => typeof id === 'string' && isKnownZappEmojiId(id));
  } catch {
    return ['bolt', 'heart'];
  }
}

export function toggleFavoriteZappEmoji(emojiId: string): string[] {
  if (!isKnownZappEmojiId(emojiId)) return loadFavoriteZappEmojis();
  const current = loadFavoriteZappEmojis();
  const next = current.includes(emojiId)
    ? current.filter((id) => id !== emojiId)
    : [emojiId, ...current].slice(0, 48);
  try {
    localStorage.setItem(FAVORITES_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors
  }
  return next;
}
