import React from 'react';
import {
  ALPHABET_TILE_TOKENS,
  SHAPE_TILE_SPECS,
} from './woodenPuzzleCatalog';
import type { WoodenPuzzleCategoryId } from './woodenPuzzleTypes';

const SHAPE_PATH = (kind: string): React.ReactNode => {
  switch (kind) {
    case 'circle':
      return <circle cx="50" cy="44" r="24" />;
    case 'square':
      return <rect x="28" y="22" width="44" height="44" rx="4" />;
    case 'triangle':
      return <polygon points="50,18 76,66 24,66" />;
    case 'diamond':
      return <polygon points="50,16 74,44 50,72 26,44" />;
    case 'pentagon':
      return <polygon points="50,18 75,36 66,65 34,65 25,36" />;
    case 'hexagon':
      return <polygon points="50,18 74,31 74,57 50,70 26,57 26,31" />;
    case 'oval':
      return <ellipse cx="50" cy="44" rx="28" ry="18" />;
    case 'rect':
      return <rect x="20" y="28" width="60" height="32" rx="4" />;
    case 'star':
      return (
        <polygon points="50,16 58,34 78,36 63,49 67,68 50,58 33,68 37,49 22,36 42,34" />
      );
    case 'heart':
      return (
        <path d="M50 68 C50 68 24 51 24 34 C24 25 32 19 40 22 C45 24 48 28 50 32 C52 28 55 24 60 22 C68 19 76 25 76 34 C76 51 50 68 50 68 Z" />
      );
    case 'crescent':
      return (
        <path d="M60 20 A24 24 0 1 0 60 68 A19 19 0 1 1 60 20 Z" />
      );
    case 'octagon':
      return <polygon points="39,20 61,20 75,34 75,54 61,68 39,68 25,54 25,34" />;
    case 'cross':
      return (
        <polygon points="40,18 60,18 60,34 76,34 76,54 60,54 60,70 40,70 40,54 24,54 24,34 40,34" />
      );
    case 'ring':
      return (
        <circle cx="50" cy="44" r="21" fill="none" stroke="currentColor" strokeWidth="9" />
      );
    case 'trapezoid':
      return <polygon points="32,26 68,26 78,62 22,62" />;
    case 'parallelogram':
      return <polygon points="34,26 78,26 66,62 22,62" />;
    case 'heptagon':
      return <polygon points="50,18 70,27 75,49 61,67 39,67 25,49 30,27" />;
    case 'arrow_up':
      return <polygon points="50,16 74,42 59,42 59,68 41,68 41,42 26,42" />;
    case 'arrow_right':
      return <polygon points="78,44 52,20 52,35 24,35 24,53 52,53 52,68" />;
    case 'semicircle':
      return <path d="M22 56 A28 28 0 0 1 78 56 Z" />;
    case 'kite':
      return <polygon points="50,16 70,38 50,70 30,38" />;
    case 'hourglass':
      return <polygon points="26,20 74,20 56,44 74,68 26,68 44,44" />;
    case 'shield':
      return <path d="M50 18 L74 26 L70 50 Q62 64 50 70 Q38 64 30 50 L26 26 Z" />;
    case 'pill':
      return <rect x="20" y="30" width="60" height="28" rx="14" />;
    case 'chevron':
      return <polygon points="50,20 76,46 66,56 50,40 34,56 24,46" />;
    case 'trefoil':
      return (
        <g>
          <circle cx="50" cy="30" r="13" />
          <circle cx="38" cy="52" r="13" />
          <circle cx="62" cy="52" r="13" />
        </g>
      );
    case 'quatrefoil':
      return (
        <g>
          <circle cx="50" cy="28" r="12" />
          <circle cx="50" cy="60" r="12" />
          <circle cx="34" cy="44" r="12" />
          <circle cx="66" cy="44" r="12" />
        </g>
      );
    case 'arch':
      return <path d="M26 66 L26 42 A24 24 0 0 1 74 42 L74 66 L58 66 L58 44 A8 8 0 0 0 42 44 L42 66 Z" />;
    case 'frame':
      return (
        <rect x="26" y="20" width="48" height="48" rx="4" fill="none" stroke="currentColor" strokeWidth="9" />
      );
    default:
      return (
        <g>
          <polygon points="50,16 58,36 78,44 58,52 50,72 42,52 22,44 42,36" />
          <circle cx="50" cy="44" r="6" fill="#f7e7c8" />
        </g>
      );
  }
};

export const EducationalDiagramSvg: React.FC<{
  itemId: string;
  viewBox?: string;
  className?: string;
}> = ({ itemId, viewBox = '0 0 600 480', className = 'w-full h-full' }) => {
  if (itemId === 'diag_water_cycle') {
    return (
      <svg viewBox={viewBox} preserveAspectRatio="none" className={className}>
        <defs>
          <linearGradient id="wcSky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#264b68" />
            <stop offset="62%" stopColor="#4f85a6" />
            <stop offset="100%" stopColor="#8bbbd1" />
          </linearGradient>
          <linearGradient id="wcWater" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#1e607a" />
            <stop offset="100%" stopColor="#103647" />
          </linearGradient>
        </defs>
        <rect width="600" height="480" fill="url(#wcSky)" />
        {/* Sun */}
        <circle cx="510" cy="82" r="46" fill="#e8b84b" stroke="#f6dfa0" strokeWidth="6" />
        {/* Mountains */}
        <polygon points="0,330 115,175 230,330" fill="#5e4b3c" />
        <polygon points="75,228 115,175 155,228" fill="#efeae1" />
        <polygon points="150,340 285,155 415,340" fill="#4b3c31" />
        <polygon points="242,213 285,155 327,213" fill="#f4efe6" />
        {/* Land & Sea */}
        <rect x="0" y="325" width="320" height="155" fill="#4e6b44" />
        <path d="M270 330 Q390 318 600 330 L600 480 L270 480 Z" fill="url(#wcWater)" />
        {/* Clouds */}
        <g fill="#f0ece3" stroke="#cbd6de" strokeWidth="3">
          <circle cx="130" cy="95" r="30" />
          <circle cx="165" cy="84" r="36" />
          <circle cx="205" cy="96" r="28" />
          <circle cx="295" cy="90" r="26" />
          <circle cx="330" cy="82" r="32" />
          <circle cx="364" cy="94" r="24" />
        </g>
        {/* Rain */}
        <g stroke="#d2eefa" strokeWidth="4" strokeLinecap="round">
          <line x1="130" y1="134" x2="120" y2="162" />
          <line x1="168" y1="134" x2="158" y2="162" />
          <line x1="204" y1="134" x2="194" y2="162" />
          <line x1="312" y1="130" x2="302" y2="158" />
          <line x1="346" y1="130" x2="336" y2="158" />
        </g>
        {/* Evaporation waves */}
        <g stroke="#f5d98e" strokeWidth="4" fill="none" strokeLinecap="round">
          <path d="M445 310 Q435 280 450 250 Q462 220 448 190" />
          <path d="M495 310 Q485 280 500 250 Q512 220 498 190" />
          <path d="M545 310 Q535 280 550 250 Q562 220 548 190" />
        </g>
        {/* Labels */}
        <g fontFamily="Georgia, serif" fontWeight="700" fontSize="22" fill="#fbf5e6" textAnchor="middle">
          <text x="235" y="42">CONDENSATION</text>
          <text x="120" y="255">PRECIPITATION</text>
          <text x="495" y="170">EVAPORATION</text>
          <text x="445" y="418">COLLECTION</text>
          <text x="135" y="418">RUNOFF</text>
        </g>
        {/* Directional arrows */}
        <g stroke="#f8e3b0" strokeWidth="5" fill="none">
          <path d="M420 96 L385 96" />
          <path d="M225 322 Q290 295 320 355" />
        </g>
      </svg>
    );
  }

  if (itemId === 'diag_fractions_wheel') {
    const slices = [
      { label: '1/2', start: 0, end: 180, color: '#9f3f36' },
      { label: '1/4', start: 180, end: 270, color: '#2c5f78' },
      { label: '1/8', start: 270, end: 315, color: '#b87d2c' },
      { label: '1/8', start: 315, end: 360, color: '#3f6e4b' },
    ];
    const cx = 300;
    const cy = 240;
    const r = 175;
    const polar = (deg: number) => {
      const rad = ((deg - 90) * Math.PI) / 180;
      return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
    };

    return (
      <svg viewBox={viewBox} preserveAspectRatio="none" className={className}>
        <rect width="600" height="480" fill="#efe2c6" />
        <rect x="18" y="18" width="564" height="444" rx="18" fill="none" stroke="#6b4226" strokeWidth="6" />
        <text x="300" y="54" textAnchor="middle" fontFamily="Georgia, serif" fontWeight="700" fontSize="26" fill="#462b19">
          FRACTIONS &amp; ANGLES
        </text>
        <circle cx={cx} cy={cy} r={r + 8} fill="#5c3a21" />
        {slices.map((s, idx) => {
          const a = polar(s.start);
          const b = polar(s.end);
          const mid = (s.start + s.end) / 2;
          const mRad = ((mid - 90) * Math.PI) / 180;
          const tx = cx + r * 0.56 * Math.cos(mRad);
          const ty = cy + r * 0.56 * Math.sin(mRad) + 8;
          const large = s.end - s.start > 180 ? 1 : 0;
          return (
            <g key={idx}>
              <path
                d={`M ${cx} ${cy} L ${a.x} ${a.y} A ${r} ${r} 0 ${large} 1 ${b.x} ${b.y} Z`}
                fill={s.color}
                stroke="#f5ebd6"
                strokeWidth="4"
              />
              <text
                x={tx}
                y={ty}
                textAnchor="middle"
                fontFamily="Georgia, serif"
                fontWeight="700"
                fontSize={s.label === '1/2' ? '34' : '24'}
                fill="#fff9eb"
              >
                {s.label}
              </text>
            </g>
          );
        })}
        <text x="300" y="446" textAnchor="middle" fontFamily="Georgia, serif" fontWeight="700" fontSize="20" fill="#462b19">
          180° + 90° + 45° + 45° = 360°
        </text>
      </svg>
    );
  }

  // Default: Solar System Orbit Map
  const planets = [
    { name: 'Mercury', r: 92, ang: -35, size: 7, color: '#b4a592' },
    { name: 'Venus', r: 125, ang: 40, size: 11, color: '#d7a968' },
    { name: 'Earth', r: 162, ang: 150, size: 12, color: '#4f90c4' },
    { name: 'Mars', r: 198, ang: 215, size: 9, color: '#c45e43' },
    { name: 'Jupiter', r: 244, ang: 12, size: 22, color: '#c7976b' },
    { name: 'Saturn', r: 292, ang: 192, size: 18, color: '#d6be8a', ring: true },
  ];
  return (
    <svg viewBox={viewBox} preserveAspectRatio="none" className={className}>
      <defs>
        <radialGradient id="ssBg" cx="25%" cy="50%" r="85%">
          <stop offset="0%" stopColor="#263554" />
          <stop offset="100%" stopColor="#121826" />
        </radialGradient>
        <radialGradient id="ssSun" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#fff0a6" />
          <stop offset="65%" stopColor="#e6a336" />
          <stop offset="100%" stopColor="#b85b1b" />
        </radialGradient>
      </defs>
      <rect width="600" height="480" fill="url(#ssBg)" />
      {/* Stars */}
      {[
        [45, 52], [115, 36], [190, 72], [320, 44], [430, 58], [545, 38],
        [520, 145], [568, 250], [510, 395], [400, 440], [260, 430], [72, 412],
      ].map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r={i % 2 === 0 ? 2.2 : 1.5} fill="#f7eed3" opacity="0.85" />
      ))}
      <text x="300" y="42" textAnchor="middle" fontFamily="Georgia, serif" fontWeight="700" fontSize="26" fill="#f5e7c4">
        THE SOLAR SYSTEM
      </text>
      {/* Orbits */}
      {planets.map((p) => (
        <ellipse
          key={p.name}
          cx="185"
          cy="255"
          rx={p.r}
          ry={p.r * 0.56}
          fill="none"
          stroke="#7e8ea8"
          strokeOpacity="0.45"
          strokeWidth="2"
          strokeDasharray="6 5"
        />
      ))}
      {/* Sun */}
      <circle cx="185" cy="255" r="48" fill="url(#ssSun)" />
      <text x="185" y="262" textAnchor="middle" fontFamily="Georgia, serif" fontWeight="700" fontSize="18" fill="#4f2506">
        SUN
      </text>
      {/* Planets */}
      {planets.map((p) => {
        const rad = (p.ang * Math.PI) / 180;
        const px = 185 + p.r * Math.cos(rad);
        const py = 255 + p.r * 0.56 * Math.sin(rad);
        return (
          <g key={p.name}>
            {p.ring && (
              <ellipse
                cx={px}
                cy={py}
                rx={p.size + 13}
                ry={7}
                fill="none"
                stroke="#e8d4a2"
                strokeWidth="3.5"
                transform={`rotate(-18 ${px} ${py})`}
              />
            )}
            <circle cx={px} cy={py} r={p.size} fill={p.color} stroke="#f5ebd6" strokeWidth="1.5" />
            <text
              x={px}
              y={py + p.size + 17}
              textAnchor="middle"
              fontFamily="Georgia, serif"
              fontWeight="600"
              fontSize="14"
              fill="#f3e9d2"
            >
              {p.name}
            </text>
          </g>
        );
      })}
    </svg>
  );
};

export const WoodenTileGraphicContent: React.FC<{
  categoryId: WoodenPuzzleCategoryId;
  itemId: string;
  tileId: number;
  cols: number;
  rows: number;
  puzzleSize: number;
  pictureSrc: string | null;
}> = ({ categoryId, itemId, tileId, cols, rows, puzzleSize, pictureSrc }) => {
  const homeCol = tileId % cols;
  const homeRow = Math.floor(tileId / cols);

  if (categoryId === 'pictures' && pictureSrc) {
    const bgX = cols > 1 ? (homeCol / (cols - 1)) * 100 : 0;
    const bgY = rows > 1 ? (homeRow / (rows - 1)) * 100 : 0;
    return (
      <div
        className="w-full h-full bg-no-repeat"
        style={{
          backgroundImage: `url("${pictureSrc}")`,
          backgroundSize: `${cols * 100}% ${rows * 100}%`,
          backgroundPosition: `${bgX}% ${bgY}%`,
        }}
      />
    );
  }

  if (categoryId === 'diagrams') {
    const sliceW = 600 / cols;
    const sliceH = 480 / rows;
    const vx = homeCol * sliceW;
    const vy = homeRow * sliceH;
    return (
      <EducationalDiagramSvg
        itemId={itemId}
        viewBox={`${vx} ${vy} ${sliceW} ${sliceH}`}
        className="w-full h-full block"
      />
    );
  }

  if (categoryId === 'numbers') {
    const num = tileId + 1;
    const orderPct = Math.round(((tileId + 1) / Math.max(1, puzzleSize)) * 100);
    return (
      <div className="w-full h-full flex flex-col items-center justify-center p-1 select-none">
        <span
          className="font-serif font-bold leading-none text-[#3d2312] drop-shadow-[0_1px_0_rgba(255,245,220,0.65)]"
          style={{ fontSize: puzzleSize >= 30 ? 'clamp(1.1rem, 3.2vw, 1.85rem)' : 'clamp(1.35rem, 4vw, 2.35rem)' }}
        >
          {num}
        </span>
        <div className="w-2/3 h-1 rounded-full bg-[#4a2b16]/20 mt-1.5 overflow-hidden">
          <div className="h-full bg-[#6b4226]/70" style={{ width: `${orderPct}%` }} />
        </div>
      </div>
    );
  }

  if (categoryId === 'alphabet') {
    const token = ALPHABET_TILE_TOKENS[tileId] || String(tileId + 1);
    return (
      <div className="w-full h-full flex flex-col items-center justify-center p-1 select-none">
        <span
          className="font-serif font-bold leading-none text-[#3d2312] drop-shadow-[0_1px_0_rgba(255,245,220,0.65)]"
          style={{
            fontSize: token.length > 1
              ? 'clamp(0.9rem, 2.6vw, 1.45rem)'
              : puzzleSize >= 30
                ? 'clamp(1.1rem, 3.2vw, 1.8rem)'
                : 'clamp(1.35rem, 4vw, 2.3rem)',
          }}
        >
          {token}
        </span>
        <span className="text-[9px] font-semibold text-[#5b3821]/75 tabular-nums mt-1">
          {tileId + 1}
        </span>
      </div>
    );
  }

  // Basic Shapes
  const spec = SHAPE_TILE_SPECS[tileId % SHAPE_TILE_SPECS.length];
  return (
    <div className="w-full h-full flex flex-col items-center justify-center p-1 select-none">
      <svg
        viewBox="0 0 100 84"
        className="w-[74%] h-[70%] drop-shadow-[0_1px_1px_rgba(0,0,0,0.28)]"
        style={{ color: spec.fill, fill: spec.fill }}
      >
        {SHAPE_PATH(spec.kind)}
      </svg>
      <span className="text-[9px] sm:text-[10px] font-semibold text-[#3d2312]/90 leading-tight truncate max-w-full px-0.5">
        {spec.label}
      </span>
    </div>
  );
};
