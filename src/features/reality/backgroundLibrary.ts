import {
  REALITY_CATEGORIES,
  RealityBackgroundPreset,
  RealityCategory,
} from './realityTypes';

export const REALITY_PRESETS: RealityBackgroundPreset[] = [
  // Nature
  {
    id: 'nature_golden_meadow',
    name: 'Golden Meadow',
    category: 'Nature',
    accentHex: '#F59E0B',
    lighting: { r: 255, g: 214, b: 150, strength: 0.14, contrast: 1.04 },
  },
  {
    id: 'nature_waterfall_mist',
    name: 'Emerald Cascade',
    category: 'Nature',
    accentHex: '#10B981',
    lighting: { r: 190, g: 245, b: 225, strength: 0.12, contrast: 1.03 },
  },
  // Forest
  {
    id: 'forest_sunlit_pines',
    name: 'Sunlit Pine Forest',
    category: 'Forest',
    accentHex: '#16A34A',
    lighting: { r: 215, g: 245, b: 195, strength: 0.13, contrast: 1.04 },
  },
  {
    id: 'forest_misty_redwood',
    name: 'Misty Redwood Trail',
    category: 'Forest',
    accentHex: '#059669',
    lighting: { r: 185, g: 220, b: 205, strength: 0.12, contrast: 1.02 },
  },
  // Mountains
  {
    id: 'mountains_alpine_sunrise',
    name: 'Alpine Sunrise',
    category: 'Mountains',
    accentHex: '#FB7185',
    lighting: { r: 255, g: 210, b: 195, strength: 0.13, contrast: 1.04 },
  },
  {
    id: 'mountains_nordic_fjord',
    name: 'Nordic Fjord Peaks',
    category: 'Mountains',
    accentHex: '#38BDF8',
    lighting: { r: 195, g: 225, b: 255, strength: 0.12, contrast: 1.03 },
  },
  // Beaches
  {
    id: 'beaches_tropical_cove',
    name: 'Tropical Cove',
    category: 'Beaches',
    accentHex: '#06B6D4',
    lighting: { r: 220, g: 245, b: 255, strength: 0.12, contrast: 1.04 },
  },
  {
    id: 'beaches_sunset_shore',
    name: 'Sunset Horizon',
    category: 'Beaches',
    accentHex: '#F97316',
    lighting: { r: 255, g: 198, b: 145, strength: 0.15, contrast: 1.04 },
  },
  // Cities
  {
    id: 'cities_neon_skyline',
    name: 'Twilight Skyline',
    category: 'Cities',
    accentHex: '#8B5CF6',
    lighting: { r: 205, g: 190, b: 255, strength: 0.12, contrast: 1.05 },
  },
  {
    id: 'cities_harbor_lights',
    name: 'Harbor Downtown',
    category: 'Cities',
    accentHex: '#3B82F6',
    lighting: { r: 190, g: 215, b: 255, strength: 0.11, contrast: 1.04 },
  },
  // Paris
  {
    id: 'paris_eiffel_twilight',
    name: 'Paris Eiffel Dusk',
    category: 'Paris',
    accentHex: '#F43F5E',
    lighting: { r: 255, g: 205, b: 215, strength: 0.13, contrast: 1.04 },
  },
  // Dubai
  {
    id: 'dubai_marina_spire',
    name: 'Dubai Marina & Spire',
    category: 'Dubai',
    accentHex: '#F59E0B',
    lighting: { r: 255, g: 222, b: 165, strength: 0.14, contrast: 1.05 },
  },
  // London
  {
    id: 'london_thames_evening',
    name: 'London Thames Dusk',
    category: 'London',
    accentHex: '#0EA5E9',
    lighting: { r: 200, g: 222, b: 245, strength: 0.12, contrast: 1.03 },
  },
  // Snow World
  {
    id: 'snow_aurora_pines',
    name: 'Snow & Northern Lights',
    category: 'Snow World',
    accentHex: '#2DD4BF',
    lighting: { r: 195, g: 242, b: 248, strength: 0.13, contrast: 1.03 },
  },
  {
    id: 'snow_alpine_village',
    name: 'Snowy Chalet Dawn',
    category: 'Snow World',
    accentHex: '#93C5FD',
    lighting: { r: 230, g: 242, b: 255, strength: 0.11, contrast: 1.02 },
  },
  // Space
  {
    id: 'space_nebula_orbit',
    name: 'Deep Nebula Orbit',
    category: 'Space',
    accentHex: '#A855F7',
    lighting: { r: 205, g: 185, b: 255, strength: 0.13, contrast: 1.05 },
  },
  {
    id: 'space_lunar_horizon',
    name: 'Earthrise Horizon',
    category: 'Space',
    accentHex: '#38BDF8',
    lighting: { r: 185, g: 222, b: 255, strength: 0.12, contrast: 1.05 },
  },
  // Underwater
  {
    id: 'underwater_coral_sunbeams',
    name: 'Coral Reef Sunbeams',
    category: 'Underwater',
    accentHex: '#06B6D4',
    lighting: { r: 155, g: 235, b: 255, strength: 0.16, contrast: 1.04 },
  },
  // Luxury Interiors
  {
    id: 'luxury_penthouse_lounge',
    name: 'Penthouse Lounge',
    category: 'Luxury Interiors',
    accentHex: '#D97706',
    lighting: { r: 255, g: 224, b: 186, strength: 0.14, contrast: 1.04 },
  },
  {
    id: 'luxury_marble_atelier',
    name: 'Marble Executive Suite',
    category: 'Luxury Interiors',
    accentHex: '#FBBF24',
    lighting: { r: 255, g: 235, b: 205, strength: 0.12, contrast: 1.03 },
  },
  // Modern Architecture
  {
    id: 'modern_glass_atrium',
    name: 'Sunlit Glass Atrium',
    category: 'Modern Architecture',
    accentHex: '#6366F1',
    lighting: { r: 225, g: 236, b: 255, strength: 0.11, contrast: 1.04 },
  },
  {
    id: 'modern_concrete_courtyard',
    name: 'Minimalist Water Court',
    category: 'Modern Architecture',
    accentHex: '#14B8A6',
    lighting: { r: 220, g: 242, b: 240, strength: 0.11, contrast: 1.03 },
  },
];

export function getPresetById(id: string): RealityBackgroundPreset {
  return REALITY_PRESETS.find((p) => p.id === id) || REALITY_PRESETS[0];
}

export function getPresetsByCategory(category: RealityCategory | 'All'): RealityBackgroundPreset[] {
  if (category === 'All') return REALITY_PRESETS;
  return REALITY_PRESETS.filter((p) => p.category === category);
}

export function getAllCoveredCategories(): RealityCategory[] {
  return REALITY_CATEGORIES.filter((cat) => REALITY_PRESETS.some((p) => p.category === cat));
}

function seededRand(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

function drawSoftCloud(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  scale: number,
  alpha: number,
): void {
  ctx.save();
  ctx.fillStyle = `rgba(255,255,255,${alpha})`;
  ctx.beginPath();
  ctx.ellipse(cx, cy, 70 * scale, 22 * scale, 0, 0, Math.PI * 2);
  ctx.ellipse(cx - 32 * scale, cy + 4 * scale, 42 * scale, 17 * scale, 0, 0, Math.PI * 2);
  ctx.ellipse(cx + 36 * scale, cy + 5 * scale, 46 * scale, 16 * scale, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawMountainRange(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  baseY: number,
  peaks: number,
  amp: number,
  fill: string,
  snowColor?: string,
): void {
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(0, h);
  ctx.lineTo(0, baseY);
  const pts: Array<[number, number]> = [[0, baseY]];
  for (let i = 1; i <= peaks; i += 1) {
    const x = (i / peaks) * w;
    const ridgeOffset = (i % 2 === 1 ? -1 : 0.35) * amp * (0.7 + seededRand(i * 7) * 0.6);
    const y = baseY + ridgeOffset;
    pts.push([x, y]);
    ctx.lineTo(x, y);
  }
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();

  if (snowColor) {
    ctx.fillStyle = snowColor;
    for (let i = 1; i < pts.length - 1; i += 2) {
      const [px, py] = pts[i];
      const [lx, ly] = pts[i - 1];
      const [rx, ry] = pts[i + 1];
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px + (lx - px) * 0.36, py + (ly - py) * 0.36);
      ctx.lineTo(px - 6, py + amp * 0.28);
      ctx.lineTo(px + (rx - px) * 0.34, py + (ry - py) * 0.34);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawSkylineBuildings(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  horizonY: number,
  count: number,
  seedOffset: number,
  bodyColor: string,
  winColor: string,
  twinklePhase: number,
): void {
  const step = w / count;
  for (let i = 0; i < count; i += 1) {
    const bw = step * (0.75 + seededRand(i + seedOffset) * 0.55);
    const bh = h * (0.14 + seededRand(i * 3 + seedOffset) * 0.38);
    const bx = i * step - step * 0.1;
    const by = horizonY - bh;

    ctx.fillStyle = bodyColor;
    ctx.fillRect(bx, by, bw, bh + (h - horizonY));

    // Lit windows
    const cols = Math.max(2, Math.floor(bw / 9));
    const rows = Math.max(3, Math.floor(bh / 11));
    ctx.fillStyle = winColor;
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        const s = seededRand(i * 31 + r * 17 + c * 7 + seedOffset);
        if (s > 0.48) {
          const pulse = 0.55 + 0.45 * Math.sin(twinklePhase * 1.4 + s * 20);
          ctx.globalAlpha = pulse;
          ctx.fillRect(bx + 3 + c * 8, by + 6 + r * 10, 4, 5);
        }
      }
    }
    ctx.globalAlpha = 1;
  }
}

function drawSunRays(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  originX: number,
  originY: number,
  color: string,
  tSec: number,
): void {
  ctx.save();
  for (let i = 0; i < 6; i += 1) {
    const sway = Math.sin(tSec * 0.5 + i * 1.1) * 0.04;
    const angle = 0.25 + i * 0.22 + sway;
    const spread = 0.09;
    const len = Math.max(w, h) * 1.4;
    const grad = ctx.createLinearGradient(
      originX,
      originY,
      originX + Math.cos(angle) * len,
      originY + Math.sin(angle) * len,
    );
    grad.addColorStop(0, color);
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(originX, originY);
    ctx.lineTo(originX + Math.cos(angle - spread) * len, originY + Math.sin(angle - spread) * len);
    ctx.lineTo(originX + Math.cos(angle + spread) * len, originY + Math.sin(angle + spread) * len);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

/**
 * Renders any of the 13 curated Phase 1 virtual world environments cleanly on CPU Canvas 2D
 * with zero external network dependencies and optional 60fps ambient animation.
 */
export function renderRealityBackground(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  preset: RealityBackgroundPreset,
  timeSec: number,
  animated: boolean,
  brightnessPct = 100,
): void {
  const t = animated ? timeSec : 0;
  ctx.save();

  switch (preset.id) {
    case 'nature_golden_meadow': {
      const sky = ctx.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, '#1e3a5f');
      sky.addColorStop(0.45, '#f59e0b');
      sky.addColorStop(0.72, '#fde68a');
      sky.addColorStop(1, '#365314');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);

      drawSunRays(ctx, w, h, w * 0.2, h * 0.14, 'rgba(255, 243, 196, 0.24)', t);
      drawSoftCloud(ctx, ((w * 0.35 + t * 8) % (w + 160)) - 80, h * 0.22, w / 640, 0.25);

      // Rolling sunlit hills
      ctx.fillStyle = '#4d7c0f';
      ctx.beginPath();
      ctx.moveTo(0, h * 0.65);
      ctx.quadraticCurveTo(w * 0.35, h * 0.54, w * 0.72, h * 0.66);
      ctx.quadraticCurveTo(w * 0.9, h * 0.71, w, h * 0.63);
      ctx.lineTo(w, h);
      ctx.lineTo(0, h);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#3f6212';
      ctx.beginPath();
      ctx.moveTo(0, h * 0.78);
      ctx.quadraticCurveTo(w * 0.45, h * 0.68, w, h * 0.8);
      ctx.lineTo(w, h);
      ctx.lineTo(0, h);
      ctx.closePath();
      ctx.fill();

      // Swaying grass blades & warm pollen motes
      for (let i = 0; i < 28; i += 1) {
        const px = ((seededRand(i * 11) * w + t * 14 * (0.4 + seededRand(i))) % w + w) % w;
        const py = h * 0.45 + seededRand(i * 5) * h * 0.5 + Math.sin(t * 1.6 + i) * 6;
        ctx.fillStyle = 'rgba(254, 240, 138, 0.55)';
        ctx.beginPath();
        ctx.arc(px, py, 1.5 + seededRand(i * 9) * 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }

    case 'nature_waterfall_mist': {
      const bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, '#064e3b');
      bg.addColorStop(0.55, '#047857');
      bg.addColorStop(1, '#022c22');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // Cliff walls
      ctx.fillStyle = '#1f2937';
      ctx.fillRect(0, h * 0.15, w * 0.32, h * 0.85);
      ctx.fillRect(w * 0.68, h * 0.12, w * 0.32, h * 0.88);

      // Waterfall streaks
      const fallGrad = ctx.createLinearGradient(w * 0.36, 0, w * 0.64, h * 0.85);
      fallGrad.addColorStop(0, 'rgba(224, 242, 254, 0.88)');
      fallGrad.addColorStop(1, 'rgba(103, 232, 249, 0.35)');
      ctx.fillStyle = fallGrad;
      ctx.fillRect(w * 0.36, h * 0.08, w * 0.28, h * 0.78);

      ctx.fillStyle = 'rgba(255,255,255,0.42)';
      for (let i = 0; i < 16; i += 1) {
        const sx = w * 0.38 + seededRand(i * 3) * w * 0.24;
        const sy = ((seededRand(i * 7) * h + t * 180) % (h * 0.75)) + h * 0.08;
        ctx.fillRect(sx, sy, 2.5, 22);
      }

      // Pool & rising mist
      const mist = ctx.createRadialGradient(w * 0.5, h * 0.86, 10, w * 0.5, h * 0.86, w * 0.45);
      mist.addColorStop(0, 'rgba(236, 254, 255, 0.55)');
      mist.addColorStop(1, 'rgba(6, 78, 59, 0)');
      ctx.fillStyle = mist;
      ctx.fillRect(0, h * 0.62, w, h * 0.38);
      break;
    }

    case 'forest_sunlit_pines':
    case 'forest_misty_redwood': {
      const isMisty = preset.id === 'forest_misty_redwood';
      const sky = ctx.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, isMisty ? '#0f2926' : '#0b2e1f');
      sky.addColorStop(0.55, isMisty ? '#1f4b43' : '#14532d');
      sky.addColorStop(1, '#052e16');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);

      drawSunRays(
        ctx,
        w,
        h,
        w * 0.78,
        0,
        isMisty ? 'rgba(209, 250, 229, 0.14)' : 'rgba(254, 240, 138, 0.2)',
        t,
      );

      // Multi-depth pine tree trunks & foliage
      for (let layer = 0; layer < 3; layer += 1) {
        const count = 9 + layer * 4;
        const treeColor =
          layer === 0
            ? 'rgba(6, 40, 28, 0.65)'
            : layer === 1
              ? 'rgba(5, 34, 22, 0.82)'
              : 'rgba(2, 24, 15, 0.96)';
        ctx.fillStyle = treeColor;
        for (let i = 0; i < count; i += 1) {
          const tx = (i / (count - 1)) * w + (seededRand(i + layer * 20) - 0.5) * 40;
          const tw = (10 + layer * 8) * (w / 640);
          ctx.fillRect(tx - tw / 2, h * (0.1 + layer * 0.08), tw, h);
          // Pine boughs
          for (let b = 0; b < 4; b += 1) {
            const by = h * (0.18 + layer * 0.08 + b * 0.13);
            const bw = (38 + b * 16 + layer * 10) * (w / 640);
            ctx.beginPath();
            ctx.moveTo(tx, by - 26);
            ctx.lineTo(tx - bw, by + 24);
            ctx.lineTo(tx + bw, by + 24);
            ctx.closePath();
            ctx.fill();
          }
        }
        if (isMisty && layer < 2) {
          const fogX = Math.sin(t * 0.35 + layer) * 35;
          const fog = ctx.createLinearGradient(0, h * 0.55, 0, h);
          fog.addColorStop(0, 'rgba(209, 250, 229, 0)');
          fog.addColorStop(0.6, 'rgba(209, 250, 229, 0.14)');
          fog.addColorStop(1, 'rgba(209, 250, 229, 0.04)');
          ctx.fillStyle = fog;
          ctx.fillRect(fogX - 40, h * 0.5, w + 80, h * 0.5);
        }
      }
      break;
    }

    case 'mountains_alpine_sunrise':
    case 'mountains_nordic_fjord': {
      const isSunrise = preset.id === 'mountains_alpine_sunrise';
      const sky = ctx.createLinearGradient(0, 0, 0, h * 0.72);
      if (isSunrise) {
        sky.addColorStop(0, '#1e1b4b');
        sky.addColorStop(0.5, '#be185d');
        sky.addColorStop(1, '#fdba74');
      } else {
        sky.addColorStop(0, '#0c4a6e');
        sky.addColorStop(0.6, '#38bdf8');
        sky.addColorStop(1, '#e0f2fe');
      }
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);

      drawSoftCloud(ctx, ((w * 0.25 + t * 10) % (w + 180)) - 90, h * 0.22, w / 580, 0.35);
      drawSoftCloud(ctx, ((w * 0.75 + t * 6) % (w + 180)) - 90, h * 0.3, w / 720, 0.25);

      drawMountainRange(
        ctx,
        w,
        h,
        h * 0.54,
        7,
        h * 0.19,
        isSunrise ? '#4c1d95' : '#1e3a5f',
        isSunrise ? 'rgba(255, 228, 230, 0.78)' : 'rgba(240, 249, 255, 0.85)',
      );
      drawMountainRange(
        ctx,
        w,
        h,
        h * 0.68,
        6,
        h * 0.15,
        isSunrise ? '#1e1b4b' : '#0f172a',
        'rgba(226, 232, 240, 0.55)',
      );

      // Alpine reflection lake
      const lake = ctx.createLinearGradient(0, h * 0.76, 0, h);
      lake.addColorStop(0, isSunrise ? '#312e81' : '#0284c7');
      lake.addColorStop(1, '#090d1a');
      ctx.fillStyle = lake;
      ctx.fillRect(0, h * 0.76, w, h * 0.24);
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      for (let i = 0; i < 12; i += 1) {
        const rx = w * (0.15 + seededRand(i * 5) * 0.7) + Math.sin(t * 2 + i) * 8;
        const ry = h * (0.79 + seededRand(i * 9) * 0.18);
        ctx.fillRect(rx, ry, 28 + seededRand(i) * 35, 1.5);
      }
      break;
    }

    case 'beaches_tropical_cove':
    case 'beaches_sunset_shore': {
      const isSunset = preset.id === 'beaches_sunset_shore';
      const sky = ctx.createLinearGradient(0, 0, 0, h * 0.58);
      if (isSunset) {
        sky.addColorStop(0, '#311042');
        sky.addColorStop(0.55, '#ea580c');
        sky.addColorStop(1, '#fde047');
      } else {
        sky.addColorStop(0, '#0284c7');
        sky.addColorStop(0.6, '#38bdf8');
        sky.addColorStop(1, '#bae6fd');
      }
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h * 0.6);

      // Sun orb
      const sunX = w * 0.72;
      const sunY = isSunset ? h * 0.48 : h * 0.24;
      const sunGlow = ctx.createRadialGradient(sunX, sunY, 6, sunX, sunY, w * 0.2);
      sunGlow.addColorStop(0, '#fffbeb');
      sunGlow.addColorStop(0.35, isSunset ? 'rgba(251,146,60,0.6)' : 'rgba(254,240,138,0.45)');
      sunGlow.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = sunGlow;
      ctx.fillRect(0, 0, w, h * 0.65);

      // Ocean
      const ocean = ctx.createLinearGradient(0, h * 0.56, 0, h * 0.82);
      ocean.addColorStop(0, isSunset ? '#9a3412' : '#0891b2');
      ocean.addColorStop(1, isSunset ? '#7c2d12' : '#2dd4bf');
      ctx.fillStyle = ocean;
      ctx.fillRect(0, h * 0.56, w, h * 0.26);

      // Animated surf waves
      const waveShift = Math.sin(t * 1.4) * 6;
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.beginPath();
      ctx.moveTo(0, h * 0.8 + waveShift);
      ctx.quadraticCurveTo(w * 0.35, h * 0.77 + waveShift, w * 0.7, h * 0.81 + waveShift);
      ctx.quadraticCurveTo(w * 0.85, h * 0.83 + waveShift, w, h * 0.79 + waveShift);
      ctx.lineTo(w, h);
      ctx.lineTo(0, h);
      ctx.closePath();
      ctx.fill();

      // Golden sand
      const sand = ctx.createLinearGradient(0, h * 0.81, 0, h);
      sand.addColorStop(0, isSunset ? '#b45309' : '#fde68a');
      sand.addColorStop(1, isSunset ? '#78350f' : '#d97706');
      ctx.fillStyle = sand;
      ctx.fillRect(0, h * 0.82 + waveShift * 0.4, w, h * 0.22);

      // Palm silhouette on left edge
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = Math.max(6, w * 0.015);
      ctx.beginPath();
      ctx.moveTo(w * 0.06, h);
      ctx.quadraticCurveTo(w * 0.14, h * 0.52, w * 0.18, h * 0.24);
      ctx.stroke();
      ctx.fillStyle = '#0f172a';
      const sway = Math.sin(t * 1.3) * 0.08;
      for (let i = 0; i < 6; i += 1) {
        const ang = -2.2 + i * 0.65 + sway;
        ctx.beginPath();
        ctx.ellipse(
          w * 0.18 + Math.cos(ang) * (w * 0.09),
          h * 0.24 + Math.sin(ang) * (h * 0.07),
          w * 0.11,
          h * 0.025,
          ang,
          0,
          Math.PI * 2,
        );
        ctx.fill();
      }
      break;
    }

    case 'cities_neon_skyline':
    case 'cities_harbor_lights': {
      const isNeon = preset.id === 'cities_neon_skyline';
      const sky = ctx.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, '#090919');
      sky.addColorStop(0.55, isNeon ? '#2e1065' : '#172554');
      sky.addColorStop(1, isNeon ? '#4c1d95' : '#1e3a8a');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);

      drawSkylineBuildings(
        ctx,
        w,
        h,
        h * 0.78,
        18,
        isNeon ? 4 : 41,
        '#0f172a',
        isNeon ? '#c084fc' : '#93c5fd',
        t,
      );
      // Waterfront reflection
      const water = ctx.createLinearGradient(0, h * 0.78, 0, h);
      water.addColorStop(0, '#0b1024');
      water.addColorStop(1, '#020617');
      ctx.fillStyle = water;
      ctx.fillRect(0, h * 0.78, w, h * 0.22);
      ctx.fillStyle = isNeon ? 'rgba(216,180,254,0.22)' : 'rgba(147,197,253,0.22)';
      for (let i = 0; i < 16; i += 1) {
        const rx = seededRand(i * 9) * w;
        const ry = h * 0.8 + seededRand(i * 4) * h * 0.17;
        ctx.fillRect(rx + Math.sin(t * 2 + i) * 5, ry, 24, 2);
      }
      break;
    }

    case 'paris_eiffel_twilight': {
      const sky = ctx.createLinearGradient(0, 0, 0, h * 0.8);
      sky.addColorStop(0, '#1e1b4b');
      sky.addColorStop(0.5, '#831843');
      sky.addColorStop(0.88, '#fb923c');
      sky.addColorStop(1, '#fed7aa');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);

      // Parisian Haussmann silhouette horizon
      ctx.fillStyle = '#18181b';
      ctx.fillRect(0, h * 0.7, w, h * 0.3);
      drawSkylineBuildings(ctx, w, h, h * 0.74, 14, 73, '#1e1b2e', '#fde68a', t * 0.5);

      // Iconic Eiffel Tower center-right silhouette
      const ex = w * 0.74;
      const baseY = h * 0.76;
      const topY = h * 0.14;
      const towerH = baseY - topY;
      ctx.fillStyle = '#14111d';
      ctx.beginPath();
      ctx.moveTo(ex - w * 0.005, topY);
      ctx.lineTo(ex + w * 0.005, topY);
      ctx.quadraticCurveTo(ex + w * 0.025, topY + towerH * 0.55, ex + w * 0.085, baseY);
      ctx.lineTo(ex + w * 0.042, baseY);
      ctx.arc(ex, baseY, w * 0.042, 0, Math.PI, true);
      ctx.lineTo(ex - w * 0.085, baseY);
      ctx.quadraticCurveTo(ex - w * 0.025, topY + towerH * 0.55, ex - w * 0.005, topY);
      ctx.closePath();
      ctx.fill();

      // Tower golden sparkle & beacon
      for (let i = 0; i < 20; i += 1) {
        const ty = topY + towerH * (0.1 + seededRand(i * 13) * 0.8);
        const spread = ((ty - topY) / towerH) * w * 0.055;
        const tx = ex + (seededRand(i * 19) - 0.5) * spread;
        const alpha = 0.35 + 0.65 * Math.max(0, Math.sin(t * 4.5 + i * 2.1));
        ctx.fillStyle = `rgba(254, 240, 138, ${alpha})`;
        ctx.beginPath();
        ctx.arc(tx, ty, 1.8, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }

    case 'dubai_marina_spire': {
      const sky = ctx.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, '#0f172a');
      sky.addColorStop(0.55, '#7c2d12');
      sky.addColorStop(0.85, '#f59e0b');
      sky.addColorStop(1, '#1e293b');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);

      drawSkylineBuildings(ctx, w, h, h * 0.76, 16, 99, '#0f172a', '#fcd34d', t);

      // Iconic tapered Burj spire
      const bx = w * 0.28;
      const base = h * 0.76;
      const spireTop = h * 0.09;
      ctx.fillStyle = '#0b1120';
      ctx.beginPath();
      ctx.moveTo(bx, spireTop);
      ctx.lineTo(bx + w * 0.012, spireTop + h * 0.25);
      ctx.lineTo(bx + w * 0.024, spireTop + h * 0.42);
      ctx.lineTo(bx + w * 0.044, base);
      ctx.lineTo(bx - w * 0.044, base);
      ctx.lineTo(bx - w * 0.024, spireTop + h * 0.42);
      ctx.lineTo(bx - w * 0.012, spireTop + h * 0.25);
      ctx.closePath();
      ctx.fill();

      // Spire beacon + illuminated ledges
      ctx.fillStyle = 'rgba(253, 224, 71, 0.85)';
      ctx.fillRect(bx - 1, spireTop, 2, h * 0.65);

      // Waterfront golden shimmer
      const marina = ctx.createLinearGradient(0, h * 0.76, 0, h);
      marina.addColorStop(0, '#091529');
      marina.addColorStop(1, '#020617');
      ctx.fillStyle = marina;
      ctx.fillRect(0, h * 0.76, w, h * 0.24);
      ctx.fillStyle = 'rgba(251, 191, 36, 0.28)';
      for (let i = 0; i < 18; i += 1) {
        ctx.fillRect(
          seededRand(i * 11) * w + Math.sin(t * 2 + i) * 6,
          h * 0.79 + seededRand(i * 7) * h * 0.18,
          26,
          2,
        );
      }
      break;
    }

    case 'london_thames_evening': {
      const sky = ctx.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, '#0c192c');
      sky.addColorStop(0.55, '#1e3a5f');
      sky.addColorStop(0.8, '#38bdf8');
      sky.addColorStop(1, '#0f172a');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);

      drawSoftCloud(ctx, ((w * 0.3 + t * 7) % (w + 180)) - 90, h * 0.25, w / 620, 0.2);

      // Parliament & Elizabeth Tower (Big Ben) silhouette
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(w * 0.52, h * 0.58, w * 0.36, h * 0.2);
      const clockX = w * 0.78;
      ctx.fillRect(clockX - w * 0.025, h * 0.26, w * 0.05, h * 0.52);
      ctx.beginPath();
      ctx.moveTo(clockX - w * 0.028, h * 0.26);
      ctx.lineTo(clockX, h * 0.15);
      ctx.lineTo(clockX + w * 0.028, h * 0.26);
      ctx.closePath();
      ctx.fill();

      // Illuminated clock face
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(clockX, h * 0.33, Math.max(7, w * 0.015), 0, Math.PI * 2);
      ctx.fill();

      // Westminster Bridge & Thames lamps
      ctx.fillStyle = '#082f49';
      ctx.fillRect(0, h * 0.76, w, h * 0.24);
      for (let i = 0; i < 8; i += 1) {
        const lx = w * (0.08 + i * 0.12);
        const lampGlow = ctx.createRadialGradient(lx, h * 0.75, 1, lx, h * 0.75, 18);
        lampGlow.addColorStop(0, '#fde047');
        lampGlow.addColorStop(1, 'rgba(253,224,71,0)');
        ctx.fillStyle = lampGlow;
        ctx.fillRect(lx - 18, h * 0.72, 36, 36);
      }
      break;
    }

    case 'snow_aurora_pines':
    case 'snow_alpine_village': {
      const isAurora = preset.id === 'snow_aurora_pines';
      const sky = ctx.createLinearGradient(0, 0, 0, h);
      if (isAurora) {
        sky.addColorStop(0, '#020617');
        sky.addColorStop(0.55, '#064e3b');
        sky.addColorStop(1, '#1e293b');
      } else {
        sky.addColorStop(0, '#1e3a8a');
        sky.addColorStop(0.65, '#93c5fd');
        sky.addColorStop(1, '#f8fafc');
      }
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);

      if (isAurora) {
        // Aurora Borealis ribbon
        ctx.save();
        for (let r = 0; r < 3; r += 1) {
          const grad = ctx.createLinearGradient(0, h * 0.1, 0, h * 0.48);
          grad.addColorStop(0, 'rgba(52, 211, 153, 0)');
          grad.addColorStop(0.5, r % 2 === 0 ? 'rgba(45, 212, 191, 0.35)' : 'rgba(167, 139, 250, 0.28)');
          grad.addColorStop(1, 'rgba(52, 211, 153, 0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.moveTo(0, h * (0.28 + r * 0.04));
          for (let x = 0; x <= w; x += w / 8) {
            const wave = Math.sin(x * 0.01 + t * 1.1 + r * 1.4) * h * 0.06;
            ctx.lineTo(x, h * (0.25 + r * 0.04) + wave);
          }
          ctx.lineTo(w, h * 0.52);
          ctx.lineTo(0, h * 0.52);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
      }

      drawMountainRange(ctx, w, h, h * 0.65, 6, h * 0.16, '#334155', '#f8fafc');

      // Snow ground
      ctx.fillStyle = '#e2e8f0';
      ctx.beginPath();
      ctx.moveTo(0, h * 0.78);
      ctx.quadraticCurveTo(w * 0.5, h * 0.72, w, h * 0.8);
      ctx.lineTo(w, h);
      ctx.lineTo(0, h);
      ctx.closePath();
      ctx.fill();

      // Falling snow particles
      ctx.fillStyle = 'rgba(255,255,255,0.88)';
      for (let i = 0; i < 45; i += 1) {
        const sx = (seededRand(i * 7) * w + Math.sin(t * 1.2 + i) * 14 + w) % w;
        const sy = (seededRand(i * 13) * h + t * (28 + seededRand(i) * 35)) % h;
        const rad = 1.2 + seededRand(i * 3) * 2.2;
        ctx.beginPath();
        ctx.arc(sx, sy, rad, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }

    case 'space_nebula_orbit':
    case 'space_lunar_horizon': {
      const isNebula = preset.id === 'space_nebula_orbit';
      ctx.fillStyle = '#03010a';
      ctx.fillRect(0, 0, w, h);

      // Stars
      for (let i = 0; i < 70; i += 1) {
        const sx = seededRand(i * 11) * w;
        const sy = seededRand(i * 17) * h;
        const twinkle = 0.4 + 0.6 * Math.sin(t * 2 + i);
        ctx.fillStyle = `rgba(255,255,255,${twinkle})`;
        ctx.fillRect(sx, sy, 1.8, 1.8);
      }

      // Nebula clouds
      const neb1 = ctx.createRadialGradient(
        w * (0.28 + Math.sin(t * 0.2) * 0.03),
        h * 0.35,
        10,
        w * 0.28,
        h * 0.35,
        w * 0.45,
      );
      neb1.addColorStop(0, isNebula ? 'rgba(168, 85, 247, 0.42)' : 'rgba(56, 189, 248, 0.34)');
      neb1.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = neb1;
      ctx.fillRect(0, 0, w, h);

      const neb2 = ctx.createRadialGradient(w * 0.78, h * 0.28, 10, w * 0.78, h * 0.28, w * 0.4);
      neb2.addColorStop(0, isNebula ? 'rgba(34, 211, 238, 0.32)' : 'rgba(99, 102, 241, 0.28)');
      neb2.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = neb2;
      ctx.fillRect(0, 0, w, h);

      // Illuminated planetary limb
      const earthY = h * 1.48;
      const rad = w * 0.88;
      const limb = ctx.createRadialGradient(w * 0.5, earthY, rad * 0.88, w * 0.5, earthY, rad * 1.03);
      limb.addColorStop(0, '#091529');
      limb.addColorStop(0.92, '#1d4ed8');
      limb.addColorStop(0.97, '#38bdf8');
      limb.addColorStop(1, 'rgba(56,189,248,0)');
      ctx.fillStyle = limb;
      ctx.beginPath();
      ctx.arc(w * 0.5, earthY, rad * 1.03, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'underwater_coral_sunbeams': {
      const sea = ctx.createLinearGradient(0, 0, 0, h);
      sea.addColorStop(0, '#0891b2');
      sea.addColorStop(0.55, '#0e7490');
      sea.addColorStop(1, '#083344');
      ctx.fillStyle = sea;
      ctx.fillRect(0, 0, w, h);

      drawSunRays(ctx, w, h, w * 0.45, -20, 'rgba(165, 243, 252, 0.24)', t * 1.2);

      // Rising bubbles
      ctx.strokeStyle = 'rgba(207, 250, 254, 0.65)';
      ctx.lineWidth = 1.2;
      for (let i = 0; i < 24; i += 1) {
        const bx = seededRand(i * 19) * w + Math.sin(t * 2 + i) * 8;
        const by = ((h - (seededRand(i * 23) * h + t * 48)) % h + h) % h;
        const br = 2 + seededRand(i * 7) * 5;
        ctx.beginPath();
        ctx.arc(bx, by, br, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Reef floor silhouette
      ctx.fillStyle = '#042f2e';
      ctx.beginPath();
      ctx.moveTo(0, h * 0.88);
      for (let x = 0; x <= w; x += w / 10) {
        ctx.lineTo(x, h * 0.85 + Math.sin(x * 0.04) * h * 0.04);
      }
      ctx.lineTo(w, h);
      ctx.lineTo(0, h);
      ctx.closePath();
      ctx.fill();
      break;
    }

    case 'luxury_penthouse_lounge':
    case 'luxury_marble_atelier': {
      const isLounge = preset.id === 'luxury_penthouse_lounge';
      const wall = ctx.createLinearGradient(0, 0, w, h);
      if (isLounge) {
        wall.addColorStop(0, '#1c1512');
        wall.addColorStop(0.5, '#29201b');
        wall.addColorStop(1, '#14110f');
      } else {
        wall.addColorStop(0, '#1e293b');
        wall.addColorStop(0.5, '#334155');
        wall.addColorStop(1, '#0f172a');
      }
      ctx.fillStyle = wall;
      ctx.fillRect(0, 0, w, h);

      // Architectural slat panels left & right
      ctx.fillStyle = isLounge ? 'rgba(180, 118, 56, 0.24)' : 'rgba(226, 232, 240, 0.14)';
      for (let x = 0; x < w * 0.24; x += 14) {
        ctx.fillRect(x, 0, 5, h);
      }
      for (let x = w * 0.76; x < w; x += 14) {
        ctx.fillRect(x, 0, 5, h);
      }

      // Panoramic window frame in center with dusk skyline glow
      const winX = w * 0.26;
      const winW = w * 0.48;
      const winH = h * 0.68;
      const winGrad = ctx.createLinearGradient(0, h * 0.08, 0, h * 0.76);
      winGrad.addColorStop(0, '#0f172a');
      winGrad.addColorStop(1, isLounge ? '#78350f' : '#1e3a8a');
      ctx.fillStyle = winGrad;
      ctx.fillRect(winX, h * 0.08, winW, winH);
      ctx.strokeStyle = isLounge ? '#b45309' : '#cbd5e1';
      ctx.lineWidth = 3;
      ctx.strokeRect(winX, h * 0.08, winW, winH);

      // Warm cove LED glow
      const cove = ctx.createRadialGradient(
        w * 0.5,
        h * 0.12,
        20,
        w * 0.5,
        h * 0.12,
        w * 0.45,
      );
      const pulse = 0.24 + 0.05 * Math.sin(t * 1.5);
      cove.addColorStop(0, `rgba(251, 191, 36, ${pulse})`);
      cove.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = cove;
      ctx.fillRect(0, 0, w, h);
      break;
    }

    case 'modern_glass_atrium':
    case 'modern_concrete_courtyard':
    default: {
      const isAtrium = preset.id === 'modern_glass_atrium';
      const wall = ctx.createLinearGradient(0, 0, w, h);
      if (isAtrium) {
        wall.addColorStop(0, '#cbd5e1');
        wall.addColorStop(0.5, '#e2e8f0');
        wall.addColorStop(1, '#94a3b8');
      } else {
        wall.addColorStop(0, '#334155');
        wall.addColorStop(0.6, '#475569');
        wall.addColorStop(1, '#1e293b');
      }
      ctx.fillStyle = wall;
      ctx.fillRect(0, 0, w, h);

      // Perspective architectural ribs
      ctx.strokeStyle = isAtrium ? 'rgba(71, 85, 105, 0.35)' : 'rgba(203, 213, 225, 0.2)';
      ctx.lineWidth = 2;
      for (let i = 1; i < 9; i += 1) {
        const x = (i / 9) * w;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(w * 0.5 + (x - w * 0.5) * 0.72, h * 0.72);
        ctx.stroke();
      }

      drawSunRays(ctx, w, h, w * 0.18, 0, 'rgba(255, 255, 255, 0.25)', t * 0.6);

      // Calm reflection floor
      ctx.fillStyle = isAtrium ? 'rgba(15, 23, 42, 0.14)' : 'rgba(20, 184, 166, 0.22)';
      ctx.fillRect(0, h * 0.76, w, h * 0.24);
      break;
    }
  }

  // Apply user background brightness control (50%..150%) cleanly
  if (brightnessPct < 100) {
    const dim = clampRatio((100 - brightnessPct) / 100) * 0.78;
    ctx.fillStyle = `rgba(0, 0, 0, ${dim})`;
    ctx.fillRect(0, 0, w, h);
  } else if (brightnessPct > 100) {
    const boost = clampRatio((brightnessPct - 100) / 100) * 0.55;
    ctx.fillStyle = `rgba(255, 255, 255, ${boost})`;
    ctx.fillRect(0, 0, w, h);
  }

  ctx.restore();
}

function clampRatio(v: number): number {
  return Math.min(1, Math.max(0, v));
}

const thumbnailCache = new Map<string, string>();

/**
 * Generates and caches a crisp 160x96 preview thumbnail data URL for the Reality background picker.
 */
export function getPresetThumbnailDataUrl(preset: RealityBackgroundPreset): string {
  const cached = thumbnailCache.get(preset.id);
  if (cached) return cached;
  if (typeof document === 'undefined') return '';
  const canvas = document.createElement('canvas');
  canvas.width = 192;
  canvas.height = 112;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  renderRealityBackground(ctx, canvas.width, canvas.height, preset, 1.5, false, 100);
  const url = canvas.toDataURL('image/jpeg', 0.85);
  thumbnailCache.set(preset.id, url);
  return url;
}
