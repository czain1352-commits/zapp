import React, { useId, useState } from 'react';
import { markAssetUrlLoaded, resolveZappAssetUrl } from './catalog/assetUrl';
import { FACTORY_RASTER_STICKER_PATHS } from './catalog/generatedManifest';

export type ZappStickerPackId = 'zappy' | 'reactions' | 'party' | 'cozy';

export interface ZappBuiltInSticker {
  id: string;
  packId: ZappStickerPackId;
  label: string;
  caption: string;
  bgFrom: string;
  bgTo: string;
  badgeColor: string;
  art:
    | 'zappy_hi'
    | 'zappy_love'
    | 'zappy_bolt'
    | 'zappy_lol'
    | 'zappy_sleep'
    | 'react_fire'
    | 'react_100'
    | 'react_wow'
    | 'react_ok'
    | 'react_sorry'
    | 'party_gg'
    | 'party_win'
    | 'party_cheer'
    | 'party_clap'
    | 'party_music'
    | 'cozy_tea'
    | 'cozy_hug'
    | 'cozy_miss'
    | 'cozy_gm'
    | 'cozy_gn';
}

export interface ZappStickerPack {
  id: ZappStickerPackId;
  name: string;
  badge: string;
}

export const ZAPP_STICKER_PACKS: ZappStickerPack[] = [
  { id: 'zappy', name: 'Zappy', badge: '⚡' },
  { id: 'reactions', name: 'Vibes', badge: '🔥' },
  { id: 'party', name: 'Hype', badge: '🎉' },
  { id: 'cozy', name: 'Cozy', badge: '☕' },
];

export const ZAPP_BUILTIN_STICKERS: ZappBuiltInSticker[] = [
  // Zappy Mascot Pack
  { id: 'zappy_hi', packId: 'zappy', label: 'Hey!', caption: 'HEY!', bgFrom: '#38BDF8', bgTo: '#6366F1', badgeColor: '#FDE047', art: 'zappy_hi' },
  { id: 'zappy_love', packId: 'zappy', label: 'Love It', caption: 'LOVE IT', bgFrom: '#FB7185', bgTo: '#EC4899', badgeColor: '#FFF1F2', art: 'zappy_love' },
  { id: 'zappy_bolt', packId: 'zappy', label: 'Zapp Fast', caption: 'ZAPP!', bgFrom: '#6366F1', bgTo: '#4338CA', badgeColor: '#FDE047', art: 'zappy_bolt' },
  { id: 'zappy_lol', packId: 'zappy', label: 'HAHA!', caption: 'HAHA!', bgFrom: '#FBBF24', bgTo: '#F97316', badgeColor: '#FFFBEB', art: 'zappy_lol' },
  { id: 'zappy_sleep', packId: 'zappy', label: 'Sleepy', caption: 'ZZZ...', bgFrom: '#4F46E5', bgTo: '#1E1B4B', badgeColor: '#E0E7FF', art: 'zappy_sleep' },

  // Quick Reactions Pack
  { id: 'react_fire', packId: 'reactions', label: 'On Fire', caption: 'ON FIRE', bgFrom: '#F97316', bgTo: '#DC2626', badgeColor: '#FEF08A', art: 'react_fire' },
  { id: 'react_100', packId: 'reactions', label: '100% Real', caption: '100%', bgFrom: '#10B981', bgTo: '#059669', badgeColor: '#ECFDF5', art: 'react_100' },
  { id: 'react_wow', packId: 'reactions', label: 'WHOA!', caption: 'WHOA!', bgFrom: '#A855F7', bgTo: '#EC4899', badgeColor: '#FEF08A', art: 'react_wow' },
  { id: 'react_ok', packId: 'reactions', label: 'Got It', caption: 'GOT IT!', bgFrom: '#0EA5E9', bgTo: '#2563EB', badgeColor: '#E0F2FE', art: 'react_ok' },
  { id: 'react_sorry', packId: 'reactions', label: 'Oops Sorry', caption: 'OOPS!', bgFrom: '#F472B6', bgTo: '#8B5CF6', badgeColor: '#FCE7F3', art: 'react_sorry' },

  // Party & Hype Pack
  { id: 'party_gg', packId: 'party', label: 'Good Game', caption: 'GG!', bgFrom: '#14B8A6', bgTo: '#0284C7', badgeColor: '#FEF08A', art: 'party_gg' },
  { id: 'party_win', packId: 'party', label: 'Champion', caption: 'CHAMP!', bgFrom: '#F59E0B', bgTo: '#B45309', badgeColor: '#FEF3C7', art: 'party_win' },
  { id: 'party_cheer', packId: 'party', label: 'Yay!', caption: 'YAY!!', bgFrom: '#EC4899', bgTo: '#F97316', badgeColor: '#FEF08A', art: 'party_cheer' },
  { id: 'party_clap', packId: 'party', label: 'Bravo', caption: 'BRAVO', bgFrom: '#8B5CF6', bgTo: '#4F46E5', badgeColor: '#FDE047', art: 'party_clap' },
  { id: 'party_music', packId: 'party', label: 'Vibing', caption: 'VIBING', bgFrom: '#06B6D4', bgTo: '#6366F1', badgeColor: '#FFFFFF', art: 'party_music' },

  // Cozy & Care Pack
  { id: 'cozy_tea', packId: 'cozy', label: 'Chai Time', caption: 'CHAI?', bgFrom: '#EA580C', bgTo: '#9A3412', badgeColor: '#FFEDD5', art: 'cozy_tea' },
  { id: 'cozy_hug', packId: 'cozy', label: 'Big Hug', caption: 'BIG HUG', bgFrom: '#FB923C', bgTo: '#F43F5E', badgeColor: '#FFF1F2', art: 'cozy_hug' },
  { id: 'cozy_miss', packId: 'cozy', label: 'Miss You', caption: 'MISS U', bgFrom: '#F43F5E', bgTo: '#9333EA', badgeColor: '#FFE4E6', art: 'cozy_miss' },
  { id: 'cozy_gm', packId: 'cozy', label: 'Good Morning', caption: 'MORNING!', bgFrom: '#FACC15', bgTo: '#F97316', badgeColor: '#FFFBEB', art: 'cozy_gm' },
  { id: 'cozy_gn', packId: 'cozy', label: 'Good Night', caption: 'NIGHT!', bgFrom: '#312E81', bgTo: '#0F172A', badgeColor: '#FDE047', art: 'cozy_gn' },
];

export const ZAPP_STICKER_BY_ID: Record<string, ZappBuiltInSticker> = Object.fromEntries(
  ZAPP_BUILTIN_STICKERS.map((s) => [s.id, s]),
);

const FAV_STICKERS_KEY = 'zapp_stickers_favs_v1';
const RECENT_STICKERS_KEY = 'zapp_stickers_recent_v1';

export const STUDIO_RASTER_STICKER_PATHS: Record<
  string,
  { thumbPath: string; fullPath: string; label: string; packId: string }
> = FACTORY_RASTER_STICKER_PATHS;

export function loadFavoriteStickerIds(): string[] {
  try {
    const raw = localStorage.getItem(FAV_STICKERS_KEY);
    if (!raw) return ['astro_owl_wave', 'moss_turtle_wink', 'zappy_hi', 'zappy_love', 'react_fire'];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return ['zappy_hi', 'zappy_love'];
  }
}

export function toggleFavoriteStickerId(stickerId: string): string[] {
  const cur = loadFavoriteStickerIds();
  const next = cur.includes(stickerId)
    ? cur.filter((id) => id !== stickerId)
    : [stickerId, ...cur].slice(0, 64);
  try {
    localStorage.setItem(FAV_STICKERS_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors
  }
  return next;
}

export function loadRecentStickerIds(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_STICKERS_KEY);
    if (!raw) return ['astro_owl_wave', 'moss_turtle_wink', 'zappy_hi', 'zappy_lol', 'react_fire', 'cozy_tea'];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return ['zappy_hi', 'zappy_lol'];
  }
}

export function recordRecentStickerId(stickerId: string): string[] {
  const next = [stickerId, ...loadRecentStickerIds().filter((id) => id !== stickerId)].slice(0, 32);
  try {
    localStorage.setItem(RECENT_STICKERS_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors
  }
  return next;
}

interface ZappStickerArtProps {
  stickerId: string;
  customImageUrl?: string;
  label?: string;
  size?: number;
  className?: string;
  preferFullRes?: boolean;
}

function renderStickerGlyph(sticker: ZappBuiltInSticker): React.ReactNode {
  switch (sticker.art) {
    case 'zappy_hi':
      return (
        <>
          <circle cx="60" cy="48" r="24" fill="#FFFFFF" opacity="0.96" />
          <path d="M52 24l8-11 2 9 8-4-4 10" fill="#FDE047" stroke="#0F172A" strokeWidth="2.2" strokeLinejoin="round" />
          <circle cx="51" cy="46" r="3.4" fill="#0F172A" />
          <circle cx="69" cy="46" r="3.4" fill="#0F172A" />
          <path d="M51 56c3.5 5 14.5 5 18 0" stroke="#0F172A" strokeWidth="3.2" strokeLinecap="round" fill="none" />
          <ellipse cx="44" cy="52" rx="4" ry="2.2" fill="#FB7185" opacity="0.65" />
          <ellipse cx="76" cy="52" rx="4" ry="2.2" fill="#FB7185" opacity="0.65" />
        </>
      );
    case 'zappy_love':
      return (
        <>
          <path d="M60 72l-4-3.6C40 54 32 46 32 36c0-8 6.2-14 14-14 4.8 0 9.4 2.3 12 6l2 2.8 2-2.8c2.6-3.7 7.2-6 12-6 7.8 0 14 6 14 14 0 10-8 18-24 32.4L60 72z" fill="#FFFFFF" />
          <path d="M60 63l-2.6-2.3C47 51.4 42 46.2 42 39.8c0-5 3.8-8.8 8.8-8.8 3 0 5.8 1.5 7.4 3.8l1.8 2.4 1.8-2.4c1.6-2.3 4.4-3.8 7.4-3.8 5 0 8.8 3.8 8.8 8.8 0 6.4-5 11.6-15.4 20.9L60 63z" fill="#F43F5E" />
        </>
      );
    case 'zappy_bolt':
      return (
        <path
          d="M67 16L37 54h19l-6 24 33-38H63l4-24z"
          fill="#FDE047"
          stroke="#FFFFFF"
          strokeWidth="3.5"
          strokeLinejoin="round"
        />
      );
    case 'zappy_lol':
      return (
        <>
          <circle cx="60" cy="48" r="24" fill="#FFFBEB" />
          <path d="M44 45l8-4-8-4" stroke="#78350F" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" fill="none" />
          <path d="M76 45l-8-4 8-4" stroke="#78350F" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" fill="none" />
          <path d="M45 53h30c0 10-6.5 14-15 14s-15-4-15-14z" fill="#78350F" />
          <path d="M49 55h22v4H49z" fill="#FFFFFF" />
          <circle cx="34" cy="52" r="4.5" fill="#38BDF8" />
          <circle cx="86" cy="52" r="4.5" fill="#38BDF8" />
        </>
      );
    case 'zappy_sleep':
      return (
        <>
          <path d="M64 22a22 22 0 1014 39A17 17 0 1164 22z" fill="#FDE047" />
          <text x="64" y="42" fontSize="18" fontWeight="900" fill="#E0E7FF">Z</text>
          <text x="78" y="30" fontSize="13" fontWeight="900" fill="#C7D2FE">z</text>
        </>
      );
    case 'react_fire':
      return (
        <>
          <path d="M60 15c10 12 22 21 22 37a22 22 0 11-44 0c0-10 4.5-17 10-23 1 6 4 9 7 10 0-10 2.5-17 5-24z" fill="#FEF08A" />
          <path d="M60 35c5 6 11 11 11 19a11 11 0 11-22 0c0-6 3.5-12 11-19z" fill="#FFFFFF" />
        </>
      );
    case 'react_100':
      return (
        <>
          <text x="60" y="55" textAnchor="middle" fontSize="34" fontWeight="900" fill="#FFFFFF">100</text>
          <path d="M30 63h60M34 70h52" stroke="#FDE047" strokeWidth="4.5" strokeLinecap="round" />
        </>
      );
    case 'react_wow':
      return (
        <>
          <path d="M60 16l6 17 18 1-14 11 5 18-15-10-15 10 5-18-14-11 18-1z" fill="#FEF08A" />
          <circle cx="60" cy="47" r="7" fill="#EC4899" />
        </>
      );
    case 'react_ok':
      return (
        <>
          <circle cx="60" cy="48" r="24" fill="#FFFFFF" />
          <path d="M47 48l9 9 18-19" stroke="#0284C7" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" fill="none" />
        </>
      );
    case 'react_sorry':
      return (
        <>
          <circle cx="60" cy="48" r="23" fill="#FFF1F2" />
          <circle cx="51" cy="44" r="3.4" fill="#6B21A8" />
          <circle cx="69" cy="44" r="3.4" fill="#6B21A8" />
          <path d="M51 58c3-4 15-4 18 0" stroke="#6B21A8" strokeWidth="3.2" strokeLinecap="round" fill="none" />
          <path d="M77 32c0 5 4 7 6 4 2-2 0-7-3-8-1.5 1-3 2-3 4z" fill="#38BDF8" />
        </>
      );
    case 'party_gg':
      return (
        <>
          <rect x="30" y="31" width="60" height="32" rx="16" fill="#FFFFFF" />
          <path d="M46 41v12M40 47h12" stroke="#0284C7" strokeWidth="4.5" strokeLinecap="round" />
          <circle cx="71" cy="43" r="3.5" fill="#10B981" />
          <circle cx="77" cy="51" r="3.5" fill="#F43F5E" />
        </>
      );
    case 'party_win':
      return (
        <>
          <path d="M41 24h38v18a19 19 0 01-38 0V24z" fill="#FEF08A" />
          <path d="M52 59h16v8h8v7H44v-7h8v-8z" fill="#FEF08A" />
          <path d="M41 30H30a8 8 0 008 8M79 30h11a8 8 0 01-8 8" stroke="#FEF08A" strokeWidth="4.5" fill="none" />
        </>
      );
    case 'party_cheer':
      return (
        <>
          <path d="M35 71l14-38 26 24z" fill="#FEF08A" />
          <circle cx="65" cy="27" r="4.5" fill="#FFFFFF" />
          <circle cx="82" cy="39" r="4" fill="#38BDF8" />
          <circle cx="75" cy="21" r="3.5" fill="#34D399" />
          <path d="M56 26l6-8M74 44l10-3" stroke="#FFFFFF" strokeWidth="3.5" strokeLinecap="round" />
        </>
      );
    case 'party_clap':
      return (
        <>
          <path d="M60 15v9M42 22l5 6M78 22l-5 6" stroke="#FDE047" strokeWidth="4" strokeLinecap="round" />
          <path d="M38 62l14-26 11 7-13 27z" fill="#FDE047" />
          <path d="M82 62L68 36l-11 7 13 27z" fill="#FFFFFF" />
        </>
      );
    case 'party_music':
      return (
        <path d="M49 67a9 9 0 11-5-8V31l32-8v31a9 9 0 11-5-8V32l-22 5.5V67z" fill="#FFFFFF" />
      );
    case 'cozy_tea':
      return (
        <>
          <rect x="34" y="38" width="42" height="31" rx="9" fill="#FFF7ED" />
          <path d="M76 44h7a7 7 0 010 14h-7" stroke="#FFF7ED" strokeWidth="5.5" fill="none" />
          <path d="M46 28c0-4 4-5 4-9M59 28c0-4 4-5 4-9" stroke="#FDE68A" strokeWidth="3.8" strokeLinecap="round" fill="none" />
        </>
      );
    case 'cozy_hug':
      return (
        <>
          <circle cx="60" cy="47" r="22" fill="#FFFBEB" />
          <circle cx="52" cy="44" r="3" fill="#9A3412" />
          <circle cx="68" cy="44" r="3" fill="#9A3412" />
          <path d="M52 53c3 4 13 4 16 0" stroke="#9A3412" strokeWidth="3" strokeLinecap="round" fill="none" />
          <circle cx="37" cy="58" r="9" fill="#FDE047" />
          <circle cx="83" cy="58" r="9" fill="#FDE047" />
        </>
      );
    case 'cozy_miss':
      return (
        <>
          <path d="M60 66l-3-2.6C44 52 38 46 38 38c0-6 4.8-11 11-11 3.7 0 7.2 1.8 9.4 4.6L60 33.8l1.6-2.2c2.2-2.8 5.7-4.6 9.4-4.6 6.2 0 11 5 11 11 0 8-6 14-19 25.4L60 66z" fill="#FFE4E6" />
          <circle cx="48" cy="24" r="3" fill="#FDE047" />
          <circle cx="76" cy="26" r="2.5" fill="#FDE047" />
        </>
      );
    case 'cozy_gm':
      return (
        <>
          <circle cx="60" cy="47" r="16" fill="#FFFFFF" />
          <path d="M60 19v8M60 67v8M32 47h8M80 47h8M40 27l6 6M74 61l6 6M80 27l-6 6M46 61l-6 6" stroke="#FFFFFF" strokeWidth="4.2" strokeLinecap="round" />
        </>
      );
    case 'cozy_gn':
      return (
        <>
          <path d="M65 21a21 21 0 1013 38A16 16 0 1165 21z" fill="#FDE047" />
          <path d="M78 24l2 5 5 2-5 2-2 5-2-5-5-2 5-2z" fill="#FFFFFF" />
          <circle cx="40" cy="29" r="2.6" fill="#E0E7FF" />
        </>
      );
  }
}

export const ZappStickerArt: React.FC<ZappStickerArtProps> = React.memo(
  ({ stickerId, customImageUrl, label = 'Sticker', size = 120, className = '', preferFullRes = false }) => {
    const uid = useId().replace(/:/g, '');
    const [failedSrc, setFailedSrc] = useState<string | null>(null);

    if (customImageUrl) {
      return (
        <img
          src={customImageUrl}
          alt={label}
          width={size}
          height={size}
          loading="lazy"
          decoding="async"
          className={`object-contain rounded-2xl select-none drop-shadow-md ${className}`}
          style={{ width: size, height: size }}
        />
      );
    }

    const raster = STUDIO_RASTER_STICKER_PATHS[stickerId];
    if (raster) {
      const useFull = preferFullRes || size > 96;
      const src = resolveZappAssetUrl(useFull ? raster.fullPath : raster.thumbPath);
      if (failedSrc === src) {
        return (
          <div
            role="img"
            aria-label={label || raster.label}
            className={`flex items-center justify-center rounded-2xl border border-[var(--zapp-border)] bg-[var(--zapp-surface-2)] p-1.5 text-center text-[10px] font-semibold text-[var(--zapp-text-muted)] ${className}`}
            style={{ width: size, height: size }}
          >
            {label || raster.label}
          </div>
        );
      }
      return (
        <img
          src={src}
          alt={label || raster.label}
          width={size}
          height={size}
          loading="lazy"
          decoding="async"
          onLoad={() => markAssetUrlLoaded(src)}
          onError={() => setFailedSrc(src)}
          className={`object-contain select-none drop-shadow-lg ${className}`}
          style={{ width: size, height: size }}
        />
      );
    }

    const sticker = ZAPP_STICKER_BY_ID[stickerId];
    if (!sticker) {
      return (
        <div
          className={`flex items-center justify-center rounded-2xl bg-[var(--zapp-surface-2)] text-xs font-semibold text-[var(--zapp-text-muted)] ${className}`}
          style={{ width: size, height: size }}
        >
          {label}
        </div>
      );
    }

    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 120 120"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={`select-none drop-shadow-md ${className}`}
        role="img"
        aria-label={sticker.label}
      >
        <defs>
          <linearGradient id={`zst-${uid}`} x1="8" y1="8" x2="112" y2="112" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor={sticker.bgFrom} />
            <stop offset="100%" stopColor={sticker.bgTo} />
          </linearGradient>
        </defs>
        {/* Crisp white die-cut sticker border */}
        <rect x="4" y="4" width="112" height="112" rx="30" fill="#FFFFFF" />
        <rect x="9" y="9" width="102" height="102" rx="25" fill={`url(#zst-${uid})`} />
        <ellipse cx="42" cy="24" rx="22" ry="9" fill="#FFFFFF" opacity="0.2" transform="rotate(-12 42 24)" />
        {renderStickerGlyph(sticker)}
        {/* Bottom sticker caption pill */}
        <rect x="20" y="83" width="80" height="22" rx="11" fill="#0F172A" fillOpacity="0.72" />
        <text
          x="60"
          y="98"
          textAnchor="middle"
          fontSize="12.5"
          fontWeight="900"
          letterSpacing="0.8"
          fill={sticker.badgeColor}
          fontFamily="system-ui, -apple-system, sans-serif"
        >
          {sticker.caption}
        </text>
      </svg>
    );
  },
);

ZappStickerArt.displayName = 'ZappStickerArt';
