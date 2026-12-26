import React from 'react';

type LeafCornerPosition = 'tl' | 'tr' | 'bl' | 'br';

const POSITION_CLASSES: Record<LeafCornerPosition, string> = {
  tl: 'top-0 left-0',
  tr: 'top-0 right-0 -scale-x-100',
  bl: 'bottom-0 left-0 -scale-y-100',
  br: 'bottom-0 right-0 -scale-x-100 -scale-y-100',
};

/**
 * Crisp inline SVG botanical green leaf cluster rendered only when Wooden Nature
 * skin is active. Zero network requests, retina sharp, pointer-events disabled.
 */
export const WoodenLeafCorner: React.FC<{
  position: LeafCornerPosition;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}> = ({ position, size = 'md', className = '' }) => {
  const sizeClass =
    size === 'sm'
      ? 'w-9 h-7'
      : size === 'lg'
        ? 'w-16 h-12'
        : 'w-12 h-9';

  return (
    <svg
      viewBox="0 0 64 48"
      fill="none"
      aria-hidden="true"
      className={`pointer-events-none select-none absolute z-10 ${POSITION_CLASSES[position]} ${sizeClass} ${className}`}
    >
      {/* Back shaded leaf */}
      <path
        d="M-2 -2 C12 2, 26 8, 34 22 C18 22, 6 14, -2 -2 Z"
        fill="#246123"
        opacity="0.92"
      />
      {/* Lower sweeping leaf */}
      <path
        d="M-2 10 C8 16, 16 26, 20 42 C6 34, -2 24, -2 10 Z"
        fill="#398B36"
      />
      <path
        d="M1 14 C7 21, 13 28, 16 37"
        stroke="#7DD956"
        strokeWidth="1.2"
        strokeLinecap="round"
        opacity="0.7"
      />
      {/* Main hero upper sunlit leaf */}
      <path
        d="M2 -2 C18 0, 38 2, 50 10 C35 16, 18 14, 2 -2 Z"
        fill="#398B36"
      />
      <path
        d="M4 0 C18 3, 33 5, 44 9"
        stroke="#9BE85C"
        strokeWidth="1.3"
        strokeLinecap="round"
        opacity="0.85"
      />
      {/* Accent bright leaflet */}
      <path
        d="M8 2 C16 8, 22 18, 26 30 C14 26, 6 18, 8 2 Z"
        fill="#4EA83B"
      />
      <path
        d="M10 6 C15 13, 20 20, 23 26"
        stroke="#C5F57D"
        strokeWidth="1.1"
        strokeLinecap="round"
        opacity="0.8"
      />
      {/* Tiny top highlight glint */}
      <ellipse cx="26" cy="5" rx="7" ry="1.8" transform="rotate(14 26 5)" fill="#B5F26B" opacity="0.35" />
    </svg>
  );
};

/**
 * Glossy golden lightning bolt Zapp mark faithfully styled after the Wooden Nature reference.
 */
export const WoodenZappLogoMark: React.FC<{
  size?: 'sm' | 'md' | 'lg';
  showWordmark?: boolean;
  className?: string;
}> = ({ size = 'md', showWordmark = true, className = '' }) => {
  const iconSize = size === 'sm' ? 'w-7 h-7' : size === 'lg' ? 'w-10 h-10' : 'w-8 h-8';
  const textSize = size === 'sm' ? 'text-base' : size === 'lg' ? 'text-2xl' : 'text-lg';

  return (
    <span className={`inline-flex items-center gap-1.5 select-none shrink-0 ${className}`}>
      <svg
        viewBox="0 0 40 44"
        fill="none"
        aria-hidden="true"
        className={`${iconSize} shrink-0 drop-shadow-[0_2px_2px_rgba(56,32,19,0.75)]`}
      >
        <defs>
          <linearGradient id="wnBoltFill" x1="10" y1="2" x2="28" y2="40" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFF08A" />
            <stop offset="38%" stopColor="#FFCA45" />
            <stop offset="100%" stopColor="#E08A0B" />
          </linearGradient>
        </defs>
        {/* Outer carved deep-brown outline */}
        <path
          d="M23 2 L7 23 H18 L14 42 L33 18 H21.5 L26 2 H23 Z"
          fill="#382013"
          stroke="#382013"
          strokeWidth="3.2"
          strokeLinejoin="round"
        />
        {/* Golden glossy bolt body */}
        <path
          d="M23 3 L9 22.5 H19.2 L15.5 39.5 L31.2 19 H20.2 L24.5 3 Z"
          fill="url(#wnBoltFill)"
          stroke="#FFF7CC"
          strokeWidth="1"
          strokeLinejoin="round"
        />
        {/* Specular highlight slash */}
        <path
          d="M22.5 5.5 L12.5 19.5 H19 L21.2 5.5 Z"
          fill="#FFFFFF"
          opacity="0.48"
        />
      </svg>
      {showWordmark && (
        <span
          className={`${textSize} font-extrabold tracking-tight font-display leading-none`}
          style={{
            color: '#FFFDF7',
            textShadow: '0 2px 0 #382013, 0 3px 6px rgba(56, 32, 19, 0.55)',
          }}
        >
          Zapp
        </span>
      )}
    </span>
  );
};
