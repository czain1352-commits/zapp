import React from 'react';
import { MaterialSkinId } from '../theme/themeTypes';
import { WoodenLeafCorner } from './WoodenNatureDecor';

type CornerPosition = 'tl' | 'tr' | 'bl' | 'br';

const POSITION_CLASSES: Record<CornerPosition, string> = {
  tl: 'top-0 left-0',
  tr: 'top-0 right-0 -scale-x-100',
  bl: 'bottom-0 left-0 -scale-y-100',
  br: 'bottom-0 right-0 -scale-x-100 -scale-y-100',
};

const SIZE_CLASSES = {
  sm: 'w-9 h-7',
  md: 'w-12 h-9',
  lg: 'w-16 h-12',
} as const;

/**
 * Hand-crafted inline SVG corner ornament unique to each Material Theme skin.
 * Zero network assets, pointer-events disabled, retina crisp.
 */
export const MaterialDecorCorner: React.FC<{
  skin: MaterialSkinId;
  position: CornerPosition;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}> = ({ skin, position, size = 'md', className = '' }) => {
  if (skin === 'wooden-nature') {
    return <WoodenLeafCorner position={position} size={size} className={className} />;
  }

  const baseClass = `pointer-events-none select-none absolute z-10 ${POSITION_CLASSES[position]} ${SIZE_CLASSES[size]} ${className}`;

  if (skin === 'ocean-material') {
    return (
      <svg viewBox="0 0 64 48" fill="none" aria-hidden="true" className={baseClass}>
        <path
          d="M-2 -2 C10 8, 16 14, 18 26 C12 22, 6 20, -2 28 Z"
          fill="#E87461"
          opacity="0.92"
        />
        <path
          d="M4 -2 C14 4, 24 2, 34 8 C26 14, 18 12, 12 20 C8 12, 4 6, 4 -2 Z"
          fill="#19B8CC"
          opacity="0.88"
        />
        <path
          d="M0 14 C8 18, 12 26, 12 36 C4 30, 0 24, 0 14 Z"
          fill="#0F8AA3"
          opacity="0.82"
        />
        <circle cx="24" cy="14" r="3.4" fill="#FFFFFF" opacity="0.9" />
        <circle cx="23" cy="13" r="1.2" fill="#E0FBFF" />
        <circle cx="34" cy="7" r="2.1" fill="#A5F3FC" opacity="0.8" />
        <circle cx="14" cy="27" r="2.2" fill="#FFFFFF" opacity="0.72" />
      </svg>
    );
  }

  if (skin === 'cloud-material') {
    return (
      <svg viewBox="0 0 64 48" fill="none" aria-hidden="true" className={baseClass}>
        <ellipse cx="10" cy="4" rx="18" ry="12" fill="#FFFFFF" opacity="0.94" />
        <ellipse cx="32" cy="2" rx="14" ry="9" fill="#F0F8FF" opacity="0.92" />
        <ellipse cx="6" cy="18" rx="11" ry="9" fill="#E6F3FF" opacity="0.86" />
        <circle cx="22" cy="12" r="7" fill="#FFFFFF" opacity="0.92" />
        <ellipse cx="14" cy="9" rx="11" ry="4" fill="#FFFFFF" />
      </svg>
    );
  }

  if (skin === 'fire-material') {
    return (
      <svg viewBox="0 0 64 48" fill="none" aria-hidden="true" className={baseClass}>
        <path
          d="M-2 -2 L30 -2 L18 14 L26 22 L10 26 L6 38 L-2 28 Z"
          fill="#4A1A0A"
          opacity="0.85"
        />
        <path
          d="M0 0 C12 2, 22 6, 36 3 C24 12, 16 12, 8 24 C4 14, 2 8, 0 0 Z"
          fill="#FF5E14"
          opacity="0.88"
        />
        <path
          d="M2 0 C12 2, 18 5, 25 4 C16 9, 10 11, 6 18 Z"
          fill="#FFD166"
          opacity="0.92"
        />
        <circle cx="30" cy="14" r="2" fill="#FF9E44" />
        <circle cx="20" cy="24" r="1.5" fill="#FFE082" />
        <circle cx="39" cy="8" r="1.3" fill="#FF7A18" />
      </svg>
    );
  }

  if (skin === 'ice-material') {
    return (
      <svg viewBox="0 0 64 48" fill="none" aria-hidden="true" className={baseClass}>
        <polygon points="0,0 38,0 24,11 10,8" fill="#FFFFFF" opacity="0.88" />
        <polygon points="0,0 14,12 8,36 0,24" fill="#B5ECFF" opacity="0.82" />
        <polygon points="10,8 28,10 18,22 6,18" fill="#7DD3FC" opacity="0.72" />
        <g stroke="#FFFFFF" strokeWidth="1.2" strokeLinecap="round" opacity="0.9">
          <line x1="22" y1="16" x2="22" y2="28" />
          <line x1="16" y1="22" x2="28" y2="22" />
          <line x1="18" y1="18" x2="26" y2="26" />
          <line x1="26" y1="18" x2="18" y2="26" />
        </g>
      </svg>
    );
  }

  if (skin === 'crystal-material') {
    return (
      <svg viewBox="0 0 64 48" fill="none" aria-hidden="true" className={baseClass}>
        <polygon points="0,0 34,0 22,12 6,10" fill="#34D399" opacity="0.88" />
        <polygon points="0,0 16,10 10,32 0,22" fill="#2563EB" opacity="0.82" />
        <polygon points="16,10 34,0 28,16 14,20" fill="#059669" opacity="0.78" />
        <polygon points="8,14 18,16 14,27 6,22" fill="#A7F3D0" opacity="0.82" />
        <polygon points="24,6 29,11 24,16 19,11" fill="#FFFFFF" opacity="0.88" />
      </svg>
    );
  }

  if (skin === 'galaxy-material') {
    return (
      <svg viewBox="0 0 64 48" fill="none" aria-hidden="true" className={baseClass}>
        <path
          d="M-2 22 C10 12, 22 4, 42 0"
          stroke="#93C5FD"
          strokeWidth="1.2"
          strokeOpacity="0.65"
        />
        <path
          d="M12 2 L14 8 L20 10 L14 12 L12 18 L10 12 L4 10 L10 8 Z"
          fill="#FDE68A"
        />
        <path
          d="M32 6 L33.2 9.5 L36.8 10.6 L33.2 11.8 L32 15.2 L30.8 11.8 L27.2 10.6 L30.8 9.5 Z"
          fill="#C4B5FD"
        />
        <circle cx="22" cy="22" r="2.2" fill="#7DD3FC" opacity="0.85" />
        <circle cx="6" cy="28" r="1.5" fill="#FFFFFF" opacity="0.8" />
        <circle cx="42" cy="7" r="1.3" fill="#FFFFFF" opacity="0.75" />
      </svg>
    );
  }

  if (skin === 'royal-gold') {
    return (
      <svg viewBox="0 0 64 48" fill="none" aria-hidden="true" className={baseClass}>
        <path
          d="M2 38 V6 H48"
          stroke="#F5C451"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        <path
          d="M7 26 V11 H34"
          stroke="#FFE799"
          strokeWidth="1.2"
          strokeOpacity="0.82"
        />
        <polygon points="11,11 16,6 21,11 16,16" fill="#F5C451" stroke="#FFF4C2" strokeWidth="0.8" />
        <circle cx="30" cy="6" r="2.2" fill="#FFE799" />
        <circle cx="7" cy="22" r="2" fill="#FFE799" />
      </svg>
    );
  }

  if (skin === 'enchanted-forest') {
    return (
      <svg viewBox="0 0 64 48" fill="none" aria-hidden="true" className={baseClass}>
        <path
          d="M-2 -2 C14 4, 24 14, 30 30"
          stroke="#3E2A1A"
          strokeWidth="2.6"
          strokeLinecap="round"
        />
        <path
          d="M4 2 C18 2, 34 4, 46 14 C30 18, 16 14, 4 2 Z"
          fill="#4A9E3C"
        />
        <path
          d="M6 12 C12 20, 16 30, 18 42 C6 34, 2 22, 6 12 Z"
          fill="#2D752A"
        />
        <path
          d="M12 4 C22 10, 26 20, 28 30 C18 24, 10 14, 12 4 Z"
          fill="#7ED957"
          opacity="0.92"
        />
        <circle cx="20" cy="6" r="1.8" fill="#E8FF9E" />
      </svg>
    );
  }

  if (skin === 'marble-material') {
    return (
      <svg viewBox="0 0 64 48" fill="none" aria-hidden="true" className={baseClass}>
        <path
          d="M3 34 V5 H44"
          stroke="#B8A068"
          strokeWidth="1.8"
        />
        <path
          d="M7 22 V9 H30"
          stroke="#D6C494"
          strokeWidth="1"
        />
        <rect x="7" y="9" width="6" height="6" fill="#C4AE76" opacity="0.85" />
        <path d="M18 9 C20 14, 24 15, 29 14" stroke="#B8A068" strokeWidth="1" opacity="0.7" />
      </svg>
    );
  }

  if (skin === 'electric-material') {
    return (
      <svg viewBox="0 0 64 48" fill="none" aria-hidden="true" className={baseClass}>
        <path d="M2 34 V6 H44" stroke="#00B4FF" strokeWidth="2" />
        <path d="M8 22 V12 H28" stroke="#7DD3FC" strokeWidth="1" strokeOpacity="0.8" />
        <polygon
          points="20,4 11,17 17,17 14,28 27,13 20,13"
          fill="#38BDF8"
          stroke="#E0F7FF"
          strokeWidth="0.8"
        />
        <circle cx="38" cy="6" r="2.2" fill="#BAE6FD" />
        <circle cx="2" cy="28" r="2" fill="#00B4FF" />
      </svg>
    );
  }

  return null;
};
