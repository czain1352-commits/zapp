import React, { useId, useState } from 'react';
import { markAssetUrlLoaded, resolveZappAssetUrl } from './catalog/assetUrl';
import {
  isZappEmojiOnlyMessage,
  parseZappEmojiSegments,
  STUDIO_RASTER_EMOJI_META,
  ZAPP_EMOJI_BY_ID,
  ZappEmojiDef,
} from './zappEmojis';

interface ZappEmojiIconProps {
  emojiId: string;
  size?: number;
  className?: string;
  preferFullRes?: boolean;
}

function renderVariantArtwork(emoji: ZappEmojiDef): React.ReactNode {
  const c = emoji.accent;
  switch (emoji.variant) {
    case 'happy':
      return (
        <>
          <circle cx="14" cy="17" r="2.2" fill={c} />
          <circle cx="26" cy="17" r="2.2" fill={c} />
          <ellipse cx="10.5" cy="21" rx="2.6" ry="1.5" fill="#FB7185" opacity="0.55" />
          <ellipse cx="29.5" cy="21" rx="2.6" ry="1.5" fill="#FB7185" opacity="0.55" />
          <path d="M13.5 23.5c2 3.8 11 3.8 13 0" stroke={c} strokeWidth="2.4" strokeLinecap="round" fill="none" />
        </>
      );
    case 'grin':
      return (
        <>
          <path d="M11.5 16.5c1.2-2.2 3.8-2.2 5 0" stroke={c} strokeWidth="2.3" strokeLinecap="round" fill="none" />
          <path d="M23.5 16.5c1.2-2.2 3.8-2.2 5 0" stroke={c} strokeWidth="2.3" strokeLinecap="round" fill="none" />
          <path d="M12 22h16c0 5.5-3.5 8.5-8 8.5s-8-3-8-8.5z" fill={c} />
          <path d="M14 23.5h12c-.4 2.2-2.2 3.2-6 3.2s-5.6-1-6-3.2z" fill="#FFFFFF" />
        </>
      );
    case 'laugh':
      return (
        <>
          <path d="M11 16.5l4-2.5-4-2" stroke="#7C2D12" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
          <path d="M29 16.5l-4-2.5 4-2" stroke="#7C2D12" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
          <path d="M12 22.5h16c0 5.8-3.6 8.5-8 8.5s-8-2.7-8-8.5z" fill="#7C2D12" />
          <path d="M14.5 23.8h11v2.6h-11z" fill="#FFFFFF" />
          <path d="M7.5 21.5c0 2.4 2.2 3.8 3.6 2.4 1.1-1.1.2-3.5-1.6-4.4-.8.5-2 1-2 2z" fill={c} />
          <path d="M32.5 21.5c0 2.4-2.2 3.8-3.6 2.4-1.1-1.1-.2-3.5 1.6-4.4.8.5 2 1 2 2z" fill={c} />
        </>
      );
    case 'wink':
      return (
        <>
          <circle cx="14.5" cy="17" r="2.3" fill={c} />
          <path d="M23 17.5c1.5-2 4.2-2 5.7 0" stroke={c} strokeWidth="2.4" strokeLinecap="round" fill="none" />
          <path d="M13.5 24c2.4 3.4 9.5 3.6 12.5-.5" stroke={c} strokeWidth="2.4" strokeLinecap="round" fill="none" />
        </>
      );
    case 'cool':
      return (
        <>
          <rect x="7" y="13.5" width="11.5" height="7" rx="2.8" fill={c} />
          <rect x="21.5" y="13.5" width="11.5" height="7" rx="2.8" fill={c} />
          <path d="M18.5 16h3" stroke={c} strokeWidth="2.4" />
          <path d="M9.5 15.5l4 3" stroke="#38BDF8" strokeWidth="1.3" strokeLinecap="round" opacity="0.8" />
          <path d="M24 15.5l4 3" stroke="#38BDF8" strokeWidth="1.3" strokeLinecap="round" opacity="0.8" />
          <path d="M15 26c2.2 2 7.8 2 10 0" stroke="#0F172A" strokeWidth="2.3" strokeLinecap="round" fill="none" />
        </>
      );
    case 'blush':
      return (
        <>
          <path d="M11.5 17.5c1.2-1.8 3.6-1.8 4.8 0" stroke={c} strokeWidth="2.2" strokeLinecap="round" fill="none" />
          <path d="M23.7 17.5c1.2-1.8 3.6-1.8 4.8 0" stroke={c} strokeWidth="2.2" strokeLinecap="round" fill="none" />
          <circle cx="11" cy="22" r="3.2" fill="#F43F5E" opacity="0.45" />
          <circle cx="29" cy="22" r="3.2" fill="#F43F5E" opacity="0.45" />
          <path d="M16 24c1.4 2.2 6.6 2.2 8 0" stroke={c} strokeWidth="2.2" strokeLinecap="round" fill="none" />
        </>
      );
    case 'starry':
      return (
        <>
          <path d="M14 11.5l1.5 3.2 3.5.4-2.6 2.4.7 3.5-3.1-1.7-3.1 1.7.7-3.5-2.6-2.4 3.5-.4z" fill={c} />
          <path d="M26 11.5l1.5 3.2 3.5.4-2.6 2.4.7 3.5-3.1-1.7-3.1 1.7.7-3.5-2.6-2.4 3.5-.4z" fill={c} />
          <path d="M14 25c2.2 3.8 9.8 3.8 12 0z" fill="#701A75" />
        </>
      );
    case 'mindblown':
      return (
        <>
          <circle cx="14.5" cy="19" r="2.2" fill="#FFFFFF" />
          <circle cx="25.5" cy="19" r="2.2" fill="#FFFFFF" />
          <circle cx="20" cy="27" r="3.5" fill="#4A044E" />
          <path d="M12 9l2-4m6 3V3m8 6l2-4" stroke={c} strokeWidth="2.3" strokeLinecap="round" />
        </>
      );
    case 'thinking':
      return (
        <>
          <path d="M11 13.5l5-1" stroke={c} strokeWidth="2" strokeLinecap="round" />
          <path d="M24 14.5l5 .5" stroke={c} strokeWidth="2" strokeLinecap="round" />
          <circle cx="14.5" cy="18" r="2" fill={c} />
          <circle cx="25.5" cy="18" r="2" fill={c} />
          <path d="M15.5 26.5c2-1.2 6.5-.8 8.5.5" stroke={c} strokeWidth="2.2" strokeLinecap="round" fill="none" />
        </>
      );
    case 'sleepy':
      return (
        <>
          <path d="M11.5 19c1.5 1.6 3.5 1.6 5 0" stroke={c} strokeWidth="2.2" strokeLinecap="round" fill="none" />
          <path d="M23.5 19c1.5 1.6 3.5 1.6 5 0" stroke={c} strokeWidth="2.2" strokeLinecap="round" fill="none" />
          <circle cx="20" cy="26.5" r="2.4" fill={c} />
          <text x="24" y="13" fontSize="8" fontWeight="800" fill={c}>Z</text>
          <text x="29.5" y="9.5" fontSize="6" fontWeight="800" fill={c}>z</text>
        </>
      );
    case 'cry':
      return (
        <>
          <circle cx="14.5" cy="17.5" r="2.1" fill="#1E3A8A" />
          <circle cx="25.5" cy="17.5" r="2.1" fill="#1E3A8A" />
          <path d="M14.5 27.5c2-2.6 9-2.6 11 0" stroke="#1E3A8A" strokeWidth="2.2" strokeLinecap="round" fill="none" />
          <path d="M27.5 21.5c0 2 1.8 3.2 2.8 2s-.2-3-1.4-3.7c-.6.5-1.4 1-1.4 1.7z" fill={c} />
        </>
      );
    case 'angry':
      return (
        <>
          <path d="M10.5 14l6 2.5" stroke={c} strokeWidth="2.4" strokeLinecap="round" />
          <path d="M29.5 14l-6 2.5" stroke={c} strokeWidth="2.4" strokeLinecap="round" />
          <circle cx="14.5" cy="19" r="2" fill={c} />
          <circle cx="25.5" cy="19" r="2" fill={c} />
          <path d="M14 27.5c2.2-2.4 9.8-2.4 12 0" stroke={c} strokeWidth="2.4" strokeLinecap="round" fill="none" />
        </>
      );
    case 'shock':
      return (
        <>
          <circle cx="14" cy="16.5" r="2.4" fill={c} />
          <circle cx="26" cy="16.5" r="2.4" fill={c} />
          <ellipse cx="20" cy="26.5" rx="3.8" ry="4.6" fill={c} />
        </>
      );
    case 'smirk':
      return (
        <>
          <circle cx="14.5" cy="17.5" r="2.1" fill={c} />
          <circle cx="25.5" cy="17.5" r="2.1" fill={c} />
          <path d="M15 26c4 .5 8.5-.5 11-3.2" stroke={c} strokeWidth="2.3" strokeLinecap="round" fill="none" />
        </>
      );
    case 'bolt':
      return (
        <path
          d="M22.5 7L11.5 21.5h7.2L16.5 33l12-15.2h-7.2L22.5 7z"
          fill={c}
          stroke="#FFFFFF"
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
      );
    case 'fire':
      return (
        <>
          <path d="M20 7c3.5 5 8.5 8.5 8.5 15.5a8.5 8.5 0 11-17 0c0-3.8 1.8-7 3.8-9.5.4 2.2 1.6 3.5 2.7 4 0-4.2 1-7.2 2-10z" fill="#FFEDD5" />
          <path d="M20 15.5c2 2.6 4.4 4.8 4.4 8a4.4 4.4 0 11-8.8 0c0-2.5 1.5-5 4.4-8z" fill={c} />
        </>
      );
    case 'sparkle':
      return (
        <>
          <path d="M20 7l2.8 9.2L32 19l-9.2 2.8L20 31l-2.8-9.2L8 19l9.2-2.8z" fill={c} />
          <circle cx="11" cy="11" r="2" fill="#FFFFFF" />
          <circle cx="30" cy="29" r="1.8" fill="#FFFFFF" />
        </>
      );
    case 'party':
      return (
        <>
          <path d="M11 29l5.5-15.5L27 24z" fill={c} />
          <path d="M22 10l3-2m4 6l3-1m-9 1l2-3" stroke="#FFFFFF" strokeWidth="2.2" strokeLinecap="round" />
          <circle cx="29" cy="18" r="2" fill="#F43F5E" />
          <circle cx="17" cy="9" r="1.8" fill="#FDE047" />
        </>
      );
    case 'crown':
      return (
        <>
          <path d="M9 27l2-13 6 5 3-7 3 7 6-5 2 13z" fill={c} stroke="#92400E" strokeWidth="1.4" strokeLinejoin="round" />
          <circle cx="20" cy="22" r="2" fill="#F43F5E" />
        </>
      );
    case 'rocket':
      return (
        <>
          <path d="M20 8c4.5 3 6.5 8 6.5 14l-6.5 4-6.5-4c0-6 2-11 6.5-14z" fill="#FFFFFF" />
          <circle cx="20" cy="17.5" r="2.7" fill="#38BDF8" />
          <path d="M17.5 27l2.5 5 2.5-5z" fill={c} />
        </>
      );
    case 'rainbow':
      return (
        <>
          <path d="M9 26a11 11 0 0122 0" stroke="#F43F5E" strokeWidth="3" fill="none" strokeLinecap="round" />
          <path d="M12.5 26a7.5 7.5 0 0115 0" stroke="#FDE047" strokeWidth="3" fill="none" strokeLinecap="round" />
          <path d="M16 26a4 4 0 018 0" stroke="#34D399" strokeWidth="3" fill="none" strokeLinecap="round" />
        </>
      );
    case 'music':
      return (
        <path d="M17 26.5a3.5 3.5 0 11-2-3.1V13l12-3v12.5a3.5 3.5 0 11-2-3.1v-6l-8 2v11.1z" fill={c} />
      );
    case 'trophy':
      return (
        <>
          <path d="M13 11h14v7a7 7 0 01-14 0v-7z" fill={c} />
          <path d="M17 25h6v3h3v3H14v-3h3v-3z" fill={c} />
          <path d="M13 13H9.5a3 3 0 003 3M27 13h3.5a3 3 0 01-3 3" stroke={c} strokeWidth="2" fill="none" />
        </>
      );
    case 'heart':
      return (
        <path
          d="M20 30.5l-1.5-1.4C12.2 23.5 9 20.4 9 16.4 9 13.2 11.4 11 14.5 11c1.8 0 3.6.9 4.7 2.3L20 14.4l.8-1.1c1.1-1.4 2.9-2.3 4.7-2.3 3.1 0 5.5 2.2 5.5 5.4 0 4-3.2 7.1-9.5 12.7L20 30.5z"
          fill={c}
        />
      );
    case 'heart_fire':
      return (
        <>
          <path d="M20 31l-1.5-1.3C12.4 24.4 9.5 21.5 9.5 17.6 9.5 14.7 11.7 12.5 14.5 12.5c1.7 0 3.3.8 4.4 2.1l1.1 1.2 1.1-1.2c1.1-1.3 2.7-2.1 4.4-2.1 2.8 0 5 2.2 5 5.1 0 3.9-2.9 6.8-9 12.1L20 31z" fill="#FFE4E6" />
          <path d="M20 12c1.5 2.4 3.5 4.2 3.5 7.2a3.5 3.5 0 11-7 0c0-2.5 1.5-4.7 3.5-7.2z" fill={c} />
        </>
      );
    case 'heart_eyes':
      return (
        <>
          <path d="M14 19.5l-3.4-3.2a2.2 2.2 0 013.4-2.6 2.2 2.2 0 013.4 2.6L14 19.5z" fill={c} />
          <path d="M26 19.5l-3.4-3.2a2.2 2.2 0 013.4-2.6 2.2 2.2 0 013.4 2.6L26 19.5z" fill={c} />
          <path d="M14 24.5c2 3.5 10 3.5 12 0" stroke="#7C2D12" strokeWidth="2.4" strokeLinecap="round" fill="none" />
        </>
      );
    case 'kiss':
      return (
        <>
          <circle cx="14" cy="16.5" r="2.1" fill={c} />
          <path d="M23 17c1.4-1.8 3.8-1.8 5.2 0" stroke={c} strokeWidth="2.2" strokeLinecap="round" fill="none" />
          <path d="M18.5 23c1.8-.8 2.8.4 1.2 1.5 1.8.8.8 2.4-1.2 1.6" stroke={c} strokeWidth="2" strokeLinecap="round" fill="none" />
          <path d="M28.5 27.5l-2.2-2.1a1.5 1.5 0 012.2-1.8 1.5 1.5 0 012.2 1.8l-2.2 2.1z" fill="#E11D48" />
        </>
      );
    case 'hug':
      return (
        <>
          <circle cx="15" cy="16.5" r="2" fill="#7C2D12" />
          <circle cx="25" cy="16.5" r="2" fill="#7C2D12" />
          <path d="M15.5 22.5c1.8 2.6 7.2 2.6 9 0" stroke="#7C2D12" strokeWidth="2.1" strokeLinecap="round" fill="none" />
          <circle cx="11.5" cy="25.5" r="3.4" fill={c} />
          <circle cx="28.5" cy="25.5" r="3.4" fill={c} />
        </>
      );
    case 'rose':
      return (
        <>
          <circle cx="20" cy="16" r="6.5" fill="#FFF1F2" />
          <path d="M17 16c0-2 2-3.5 3.5-2.5s1 3.5-1 4" stroke="#E11D48" strokeWidth="2" fill="none" strokeLinecap="round" />
          <path d="M20 22.5V31" stroke={c} strokeWidth="2.6" strokeLinecap="round" />
          <path d="M20 27c3-1 5-3 5.5-5" stroke={c} strokeWidth="2.2" strokeLinecap="round" fill="none" />
        </>
      );
    case 'wave':
      return (
        <>
          <path d="M15 28v-9.5a1.8 1.8 0 013.6 0V14a1.8 1.8 0 013.6 0v1.5a1.8 1.8 0 013.6 0V24c0 4.5-3 6.5-6 6.5-3.2 0-4.8-1-4.8-2.5z" fill={c} />
          <path d="M10 14c1-2 2.5-3.5 4.5-4.5" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" fill="none" />
        </>
      );
    case 'thumbs_up':
      return (
        <>
          <rect x="10" y="19" width="5" height="10" rx="2" fill={c} />
          <path d="M16.5 19l3.2-7.5a2.1 2.1 0 013.8 1.3l-.8 5.2h4.6a2.3 2.3 0 012.2 2.9l-1.5 6.2A2.8 2.8 0 0125.3 29H16.5V19z" fill={c} />
        </>
      );
    case 'clap':
      return (
        <>
          <path d="M11 24l6-10 4 3-5 11z" fill={c} />
          <path d="M29 24l-6-10-4 3 5 11z" fill="#FFFFFF" opacity="0.92" />
          <path d="M20 8V5m-6 5l-2-2m14 2l2-2" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" />
        </>
      );
    case 'peace':
      return (
        <>
          <path d="M16 28v-14a2 2 0 014 0v6" stroke={c} strokeWidth="3.6" strokeLinecap="round" fill="none" />
          <path d="M24 28l1-13a2 2 0 00-4 0" stroke={c} strokeWidth="3.6" strokeLinecap="round" fill="none" />
          <rect x="14" y="21" width="12" height="9" rx="4.5" fill={c} />
        </>
      );
    case 'flex':
      return (
        <path d="M12 27c1-7 4-13 9-14 2-.4 4 .8 4 2.8 0 1.4-1 2.4-2.5 2.8 3.5.4 6.5 2.5 6.5 5.4 0 3-3.5 4.5-8.5 4.5H12z" fill={c} />
      );
    case 'pray':
      return (
        <>
          <path d="M19.2 10l-7.2 17h7.2V10z" fill={c} />
          <path d="M20.8 10l7.2 17h-7.2V10z" fill="#E0F2FE" />
        </>
      );
    case 'coffee':
      return (
        <>
          <rect x="11" y="16" width="15" height="12" rx="3.5" fill={c} />
          <path d="M26 18.5h2.5a2.5 2.5 0 010 5H26" stroke={c} strokeWidth="2.2" fill="none" />
          <path d="M15.5 12c0-1.5 1.5-2 1.5-3.5M20.5 12c0-1.5 1.5-2 1.5-3.5" stroke={c} strokeWidth="1.8" strokeLinecap="round" fill="none" />
        </>
      );
    case 'pizza':
      return (
        <>
          <path d="M20 9l10 21H10z" fill="#FEF08A" />
          <path d="M10 30h20" stroke="#9A3412" strokeWidth="3.5" strokeLinecap="round" />
          <circle cx="20" cy="18" r="2.2" fill={c} />
          <circle cx="16.5" cy="24.5" r="2" fill={c} />
          <circle cx="23.5" cy="24.5" r="2" fill={c} />
        </>
      );
    case 'cake':
      return (
        <>
          <rect x="10" y="19" width="20" height="11" rx="3" fill="#FFF1F2" />
          <path d="M10 23h20" stroke="#EC4899" strokeWidth="2.4" />
          <rect x="18.6" y="13" width="2.8" height="6" rx="1" fill="#38BDF8" />
          <circle cx="20" cy="10.5" r="2.3" fill={c} />
        </>
      );
    case 'game':
      return (
        <>
          <rect x="9" y="15" width="22" height="12" rx="6" fill="#FFFFFF" />
          <path d="M15 18.5v5m-2.5-2.5h5" stroke="#4338CA" strokeWidth="2" strokeLinecap="round" />
          <circle cx="25.5" cy="19.5" r="1.4" fill={c} />
          <circle cx="27.5" cy="22.5" r="1.4" fill="#F43F5E" />
        </>
      );
    case 'camera':
      return (
        <>
          <rect x="9" y="14" width="22" height="15" rx="3.5" fill="#F8FAFC" />
          <circle cx="20" cy="21.5" r="4.5" fill={c} />
          <circle cx="20" cy="21.5" r="2" fill="#0F172A" />
          <rect x="14" y="11" width="6" height="3" rx="1" fill="#F8FAFC" />
        </>
      );
    case 'moon':
      return (
        <>
          <path d="M24 10a10 10 0 105.5 18.2A8 8 0 1124 10z" fill={c} />
          <circle cx="28" cy="13" r="1.5" fill="#FFFFFF" />
        </>
      );
    case 'sun':
      return (
        <>
          <circle cx="20" cy="20" r="6.8" fill={c} />
          <path d="M20 8v3M20 29v3M8 20h3M29 20h3M11.5 11.5l2.2 2.2M26.3 26.3l2.2 2.2M28.5 11.5l-2.2 2.2M13.7 26.3l-2.2 2.2" stroke={c} strokeWidth="2.2" strokeLinecap="round" />
        </>
      );
  }
}

export const ZappEmojiIcon: React.FC<ZappEmojiIconProps> = React.memo(
  ({ emojiId, size = 24, className = '', preferFullRes = false }) => {
    const uid = useId().replace(/:/g, '');
    const [failedSrc, setFailedSrc] = useState<string | null>(null);
    const raster = STUDIO_RASTER_EMOJI_META[emojiId];
    if (raster) {
      const useFull = preferFullRes || size > 48;
      const src = resolveZappAssetUrl(useFull ? raster.fullPath : raster.thumbPath);
      if (failedSrc === src) {
        return (
          <span
            role="img"
            aria-label={raster.label}
            className={`inline-flex shrink-0 items-center justify-center align-middle select-none rounded-lg bg-[var(--zapp-surface-2)] ${className}`}
            style={{ width: size, height: size, fontSize: Math.max(12, Math.round(size * 0.68)) }}
          >
            {raster.previewChar}
          </span>
        );
      }
      return (
        <img
          src={src}
          alt={raster.label}
          width={size}
          height={size}
          loading="lazy"
          decoding="async"
          onLoad={() => markAssetUrlLoaded(src)}
          onError={() => setFailedSrc(src)}
          className={`inline-block shrink-0 align-middle object-contain select-none ${className}`}
          style={{ width: size, height: size }}
        />
      );
    }

    const emoji = ZAPP_EMOJI_BY_ID[emojiId];
    if (!emoji) return null;

    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 40 40"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={`inline-block shrink-0 align-middle select-none ${className}`}
        role="img"
        aria-label={emoji.label}
      >
        <defs>
          <linearGradient id={`zg-${uid}`} x1="4" y1="3" x2="36" y2="37" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor={emoji.bgFrom} />
            <stop offset="100%" stopColor={emoji.bgTo} />
          </linearGradient>
        </defs>
        <rect x="2" y="2" width="36" height="36" rx="14" fill={`url(#zg-${uid})`} />
        <ellipse cx="14" cy="9" rx="7" ry="3.2" fill="#FFFFFF" opacity="0.28" transform="rotate(-14 14 9)" />
        {renderVariantArtwork(emoji)}
      </svg>
    );
  },
);

ZappEmojiIcon.displayName = 'ZappEmojiIcon';

interface ZappMessageTextProps {
  text: string;
  className?: string;
}

export const ZappMessageText: React.FC<ZappMessageTextProps> = ({ text, className = '' }) => {
  const segments = parseZappEmojiSegments(text);
  const emojiOnly = isZappEmojiOnlyMessage(text);

  if (segments.length === 0) return null;

  if (emojiOnly) {
    return (
      <span className={`inline-flex flex-wrap items-center gap-1.5 py-0.5 ${className}`}>
        {segments.map((seg, idx) =>
          seg.type === 'studio_emoji' ? (
            <ZappEmojiIcon
              key={`${seg.emoji.id}-${idx}`}
              emojiId={seg.emoji.id}
              size={52}
              preferFullRes
              className="drop-shadow-md"
            />
          ) : seg.type === 'emoji' ? (
            <ZappEmojiIcon
              key={`${seg.emoji.id}-${idx}`}
              emojiId={seg.emoji.id}
              size={38}
              className="drop-shadow-sm"
            />
          ) : null,
        )}
      </span>
    );
  }

  return (
    <span className={`whitespace-pre-wrap break-words ${className}`}>
      {segments.map((seg, idx) =>
        seg.type === 'studio_emoji' ? (
          <ZappEmojiIcon
            key={`${seg.emoji.id}-${idx}`}
            emojiId={seg.emoji.id}
            size={24}
            className="mx-0.5 -mt-0.5"
          />
        ) : seg.type === 'emoji' ? (
          <ZappEmojiIcon
            key={`${seg.emoji.id}-${idx}`}
            emojiId={seg.emoji.id}
            size={21}
            className="mx-0.5 -mt-0.5"
          />
        ) : (
          <React.Fragment key={idx}>{seg.value}</React.Fragment>
        ),
      )}
    </span>
  );
};
