import { PictureRevealDifficultyId } from '../../../models/types';

export type PictureRevealCategoryId =
  | 'animals'
  | 'birds'
  | 'nature'
  | 'famous_places'
  | 'architecture'
  | 'food'
  | 'objects'
  | 'science'
  | 'space'
  | 'islamic_architecture'
  | 'general_knowledge';

export interface PictureRevealCategoryDef {
  id: PictureRevealCategoryId;
  label: string;
  accent: string;
}

export interface PictureRevealItem {
  id: string;
  categoryId: PictureRevealCategoryId;
  answer: string;
  acceptedAliases: string[];
  distractors: [string, string, string];
  tier: PictureRevealDifficultyId;
  clue: string;
}

/**
 * Scalable category registry.
 * New categories can be added here alongside items in PICTURE_REVEAL_ITEMS
 * without changing any gameplay, multiplayer, or scoring logic.
 */
export const PICTURE_REVEAL_CATEGORIES: readonly PictureRevealCategoryDef[] = [
  { id: 'animals', label: 'Animals', accent: '#f59e0b' },
  { id: 'birds', label: 'Birds', accent: '#ec4899' },
  { id: 'nature', label: 'Nature', accent: '#10b981' },
  { id: 'famous_places', label: 'Famous Places', accent: '#6366f1' },
  { id: 'architecture', label: 'Architecture', accent: '#ef4444' },
  { id: 'food', label: 'Food', accent: '#f97316' },
  { id: 'objects', label: 'Objects', accent: '#eab308' },
  { id: 'science', label: 'Science', accent: '#06b6d4' },
  { id: 'space', label: 'Space', accent: '#8b5cf6' },
  { id: 'islamic_architecture', label: 'Islamic Architecture', accent: '#0ea5e9' },
  { id: 'general_knowledge', label: 'General Knowledge', accent: '#14b8a6' },
] as const;

export const PICTURE_REVEAL_ITEMS: readonly PictureRevealItem[] = [
  // 1. Animals
  {
    id: 'animals_panda',
    categoryId: 'animals',
    answer: 'Giant Panda',
    acceptedAliases: ['panda', 'panda bear', 'giant panda bear'],
    distractors: ['Polar Bear', 'Koala', 'Raccoon'],
    tier: 'easy',
    clue: 'A black-and-white bamboo-loving bear native to China.',
  },
  {
    id: 'animals_elephant',
    categoryId: 'animals',
    answer: 'Elephant',
    acceptedAliases: ['african elephant', 'asian elephant'],
    distractors: ['Rhinoceros', 'Hippopotamus', 'Giraffe'],
    tier: 'normal',
    clue: 'The largest land mammal, known for its trunk and tusks.',
  },
  // 2. Birds
  {
    id: 'birds_macaw',
    categoryId: 'birds',
    answer: 'Parrot',
    acceptedAliases: ['scarlet macaw', 'macaw', 'macaw parrot'],
    distractors: ['Toucan', 'Flamingo', 'Peacock'],
    tier: 'easy',
    clue: 'A vibrant red, blue, and gold tropical rainforest bird.',
  },
  {
    id: 'birds_owl',
    categoryId: 'birds',
    answer: 'Snowy Owl',
    acceptedAliases: ['owl', 'white owl', 'arctic owl'],
    distractors: ['Bald Eagle', 'Falcon', 'Pigeon'],
    tier: 'hard',
    clue: 'A nocturnal white bird of prey with bright golden eyes.',
  },
  // 3. Nature
  {
    id: 'nature_waterfall',
    categoryId: 'nature',
    answer: 'Waterfall',
    acceptedAliases: ['cascade', 'waterfalls', 'jungle waterfall'],
    distractors: ['Glacier', 'Canyon', 'Coral Reef'],
    tier: 'easy',
    clue: 'Water plunging dramatically down mossy cliff walls.',
  },
  {
    id: 'nature_volcano',
    categoryId: 'nature',
    answer: 'Volcano',
    acceptedAliases: ['erupting volcano', 'lava mountain', 'volcanic peak'],
    distractors: ['Iceberg', 'Sand Dune', 'Tornado'],
    tier: 'normal',
    clue: 'A conical peak releasing glowing lava and ash clouds.',
  },
  // 4. Famous Places
  {
    id: 'places_eiffel',
    categoryId: 'famous_places',
    answer: 'Eiffel Tower',
    acceptedAliases: ['eiffel', 'paris tower'],
    distractors: ['Big Ben', 'Statue of Liberty', 'CN Tower'],
    tier: 'easy',
    clue: 'Paris’s world-famous wrought-iron lattice landmark.',
  },
  {
    id: 'places_pyramids',
    categoryId: 'famous_places',
    answer: 'Pyramids of Giza',
    acceptedAliases: ['pyramids', 'great pyramid', 'egyptian pyramids', 'giza pyramids', 'pyramid'],
    distractors: ['Stonehenge', 'Machu Picchu', 'Petra'],
    tier: 'normal',
    clue: 'Ancient triangular desert monuments standing near Cairo.',
  },
  // 5. Architecture
  {
    id: 'arch_bridge',
    categoryId: 'architecture',
    answer: 'Golden Gate Bridge',
    acceptedAliases: ['suspension bridge', 'golden gate', 'red bridge'],
    distractors: ['Tower Bridge', 'Brooklyn Bridge', 'Sydney Harbour Bridge'],
    tier: 'normal',
    clue: 'Iconic red-orange suspension towers spanning a coastal bay.',
  },
  {
    id: 'arch_colosseum',
    categoryId: 'architecture',
    answer: 'Colosseum',
    acceptedAliases: ['roman colosseum', 'coliseum', 'amphitheatre'],
    distractors: ['Parthenon', 'Pantheon', 'Leaning Tower of Pisa'],
    tier: 'hard',
    clue: 'Multi-tiered arched stone amphitheatre from ancient Rome.',
  },
  // 6. Food
  {
    id: 'food_pizza',
    categoryId: 'food',
    answer: 'Pizza',
    acceptedAliases: ['pepperoni pizza', 'cheese pizza', 'italian pizza'],
    distractors: ['Burger', 'Lasagna', 'Tacos'],
    tier: 'easy',
    clue: 'Round baked flatbread topped with tomato, melted cheese, and basil.',
  },
  {
    id: 'food_sushi',
    categoryId: 'food',
    answer: 'Sushi',
    acceptedAliases: ['sushi roll', 'maki', 'sushi platter', 'nigiri'],
    distractors: ['Ramen', 'Dumplings', 'Biryani'],
    tier: 'normal',
    clue: 'Vinegared rice rolls wrapped in nori served with chopsticks.',
  },
  // 7. Objects
  {
    id: 'objects_guitar',
    categoryId: 'objects',
    answer: 'Acoustic Guitar',
    acceptedAliases: ['guitar', 'classic guitar', 'wooden guitar'],
    distractors: ['Violin', 'Piano', 'Saxophone'],
    tier: 'easy',
    clue: 'A six-stringed wooden musical instrument with a round sound hole.',
  },
  {
    id: 'objects_compass',
    categoryId: 'objects',
    answer: 'Compass',
    acceptedAliases: ['magnetic compass', 'brass compass', 'navigation compass'],
    distractors: ['Pocket Watch', 'Hourglass', 'Telescope'],
    tier: 'hard',
    clue: 'A round directional instrument with a red needle pointing North.',
  },
  // 8. Science
  {
    id: 'science_dna',
    categoryId: 'science',
    answer: 'DNA Helix',
    acceptedAliases: ['dna', 'double helix', 'dna double helix', 'genetics'],
    distractors: ['Atom Model', 'Solar Cell', 'Magnetic Field'],
    tier: 'hard',
    clue: 'Twisted double-stranded ladder carrying genetic instructions.',
  },
  {
    id: 'science_microscope',
    categoryId: 'science',
    answer: 'Microscope',
    acceptedAliases: ['lab microscope', 'optical microscope', 'light microscope'],
    distractors: ['Telescope', 'Stethoscope', 'Test Tube'],
    tier: 'expert',
    clue: 'Precision laboratory optical instrument used to magnify tiny cells.',
  },
  // 9. Space
  {
    id: 'space_saturn',
    categoryId: 'space',
    answer: 'Saturn',
    acceptedAliases: ['planet saturn', 'ringed planet'],
    distractors: ['Jupiter', 'Mars', 'Neptune'],
    tier: 'normal',
    clue: 'The sixth planet from the Sun, encircled by luminous icy rings.',
  },
  {
    id: 'space_rocket',
    categoryId: 'space',
    answer: 'Space Rocket',
    acceptedAliases: ['rocket', 'rocket launch', 'spaceship', 'spacecraft'],
    distractors: ['Satellite', 'Meteor', 'Space Station'],
    tier: 'easy',
    clue: 'A launch vehicle climbing through clouds on a pillar of fire.',
  },
  // 10. Islamic Architecture
  {
    id: 'islamic_mosque',
    categoryId: 'islamic_architecture',
    answer: 'Blue Mosque',
    acceptedAliases: ['mosque', 'sultan ahmed mosque', 'masjid'],
    distractors: ['Alhambra', 'Dome of the Rock', 'Hagia Sophia'],
    tier: 'normal',
    clue: 'Cascading sapphire domes and slender minarets glowing at dusk.',
  },
  {
    id: 'islamic_taj_mahal',
    categoryId: 'islamic_architecture',
    answer: 'Taj Mahal',
    acceptedAliases: ['the taj mahal', 'taj'],
    distractors: ['Badshahi Mosque', 'Faisal Mosque', 'Red Fort'],
    tier: 'hard',
    clue: 'Ivory-white marble mausoleum framed by four minarets and a reflecting pool.',
  },
  // 11. General Knowledge
  {
    id: 'gk_globe',
    categoryId: 'general_knowledge',
    answer: 'World Globe',
    acceptedAliases: ['globe', 'earth globe', 'planet earth', 'earth'],
    distractors: ['Atlas Book', 'Sundial', 'Astrolabe'],
    tier: 'normal',
    clue: 'A tilted spherical scale model of Earth’s continents and oceans.',
  },
  {
    id: 'gk_chess',
    categoryId: 'general_knowledge',
    answer: 'Chess',
    acceptedAliases: ['chess king', 'chessboard', 'chess piece', 'chess game'],
    distractors: ['Checkers', 'Dominoes', 'Backgammon'],
    tier: 'expert',
    clue: 'Classic strategy board game with checkered squares and a crowned king.',
  },
] as const;

export function getPictureRevealCategory(categoryId: string): PictureRevealCategoryDef | null {
  return PICTURE_REVEAL_CATEGORIES.find((c) => c.id === categoryId) || null;
}

export function getPictureRevealItem(itemId: string): PictureRevealItem {
  return PICTURE_REVEAL_ITEMS.find((item) => item.id === itemId) || PICTURE_REVEAL_ITEMS[0];
}

// ---------------------------------------------------------------------------
// High-Resolution Procedural Canvas Illustration Renderer (960 x 720, 4:3)
// Zero external URLs, zero copyright issues, instant loading on all devices.
// ---------------------------------------------------------------------------

const renderedDataUrlCache = new Map<string, string>();

export function renderPictureRevealItemToDataUrl(itemId: string): string {
  const cached = renderedDataUrlCache.get(itemId);
  if (cached) return cached;
  if (typeof document === 'undefined') return '';

  const canvas = document.createElement('canvas');
  canvas.width = 960;
  canvas.height = 720;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  paintSubject(ctx, itemId);
  const url = canvas.toDataURL('image/jpeg', 0.88);
  renderedDataUrlCache.set(itemId, url);
  return url;
}

function fillGradientBg(ctx: CanvasRenderingContext2D, c1: string, c2: string, c3?: string) {
  const g = ctx.createLinearGradient(0, 0, 0, 720);
  g.addColorStop(0, c1);
  if (c3) {
    g.addColorStop(0.55, c2);
    g.addColorStop(1, c3);
  } else {
    g.addColorStop(1, c2);
  }
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 960, 720);
}

function paintSubject(ctx: CanvasRenderingContext2D, itemId: string) {
  switch (itemId) {
    case 'animals_panda': {
      fillGradientBg(ctx, '#ecfdf5', '#a7f3d0', '#065f46');
      // Bamboo stalks
      ctx.fillStyle = '#15803d';
      for (const bx of [95, 165, 795, 865]) {
        ctx.fillRect(bx, 0, 26, 720);
        ctx.fillStyle = '#bbf7d0';
        for (let y = 90; y < 700; y += 110) ctx.fillRect(bx - 2, y, 30, 6);
        ctx.fillStyle = '#15803d';
      }
      // Panda body
      ctx.fillStyle = '#111827';
      ctx.beginPath();
      ctx.ellipse(480, 560, 170, 145, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.ellipse(480, 550, 118, 108, 0, 0, Math.PI * 2);
      ctx.fill();
      // Ears
      ctx.fillStyle = '#111827';
      ctx.beginPath();
      ctx.arc(345, 200, 56, 0, Math.PI * 2);
      ctx.arc(615, 200, 56, 0, Math.PI * 2);
      ctx.fill();
      // Head
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(480, 325, 168, 145, 0, 0, Math.PI * 2);
      ctx.fill();
      // Eye patches
      ctx.fillStyle = '#111827';
      ctx.beginPath();
      ctx.ellipse(412, 325, 44, 54, -0.25, 0, Math.PI * 2);
      ctx.ellipse(548, 325, 44, 54, 0.25, 0, Math.PI * 2);
      ctx.fill();
      // Eyes
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(420, 318, 12, 0, Math.PI * 2);
      ctx.arc(540, 318, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(422, 318, 6, 0, Math.PI * 2);
      ctx.arc(538, 318, 6, 0, Math.PI * 2);
      ctx.fill();
      // Nose & smile
      ctx.fillStyle = '#111827';
      ctx.beginPath();
      ctx.ellipse(480, 385, 28, 18, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#111827';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(462, 412, 18, 0, Math.PI);
      ctx.arc(498, 412, 18, 0, Math.PI);
      ctx.stroke();
      // Bamboo shoot in paws
      ctx.strokeStyle = '#22c55e';
      ctx.lineWidth = 18;
      ctx.beginPath();
      ctx.moveTo(310, 535);
      ctx.lineTo(660, 485);
      ctx.stroke();
      break;
    }

    case 'animals_elephant': {
      fillGradientBg(ctx, '#7c2d12', '#f97316', '#fde047');
      // Savanna ground
      ctx.fillStyle = '#92400e';
      ctx.fillRect(0, 530, 960, 190);
      // Huge Sun
      ctx.fillStyle = 'rgba(254, 249, 195, 0.9)';
      ctx.beginPath();
      ctx.arc(720, 200, 95, 0, Math.PI * 2);
      ctx.fill();
      // Elephant body
      ctx.fillStyle = '#475569';
      ctx.beginPath();
      ctx.ellipse(420, 400, 205, 138, 0, 0, Math.PI * 2);
      ctx.fill();
      // Legs
      ctx.fillRect(255, 470, 58, 155);
      ctx.fillRect(350, 480, 56, 145);
      ctx.fillRect(468, 480, 56, 145);
      ctx.fillRect(545, 465, 58, 160);
      // Head
      ctx.beginPath();
      ctx.arc(620, 325, 108, 0, Math.PI * 2);
      ctx.fill();
      // Big African Ear
      ctx.fillStyle = '#334155';
      ctx.beginPath();
      ctx.ellipse(545, 330, 74, 105, -0.18, 0, Math.PI * 2);
      ctx.fill();
      // Curving Trunk
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 42;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(705, 345);
      ctx.quadraticCurveTo(785, 455, 710, 565);
      ctx.stroke();
      // Ivory Tusk
      ctx.strokeStyle = '#fef9c3';
      ctx.lineWidth = 18;
      ctx.beginPath();
      ctx.moveTo(680, 392);
      ctx.quadraticCurveTo(790, 425, 845, 360);
      ctx.stroke();
      // Eye
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(655, 305, 10, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'birds_macaw': {
      fillGradientBg(ctx, '#064e3b', '#059669', '#022c22');
      // Branch
      ctx.strokeStyle = '#78350f';
      ctx.lineWidth = 26;
      ctx.beginPath();
      ctx.moveTo(140, 570);
      ctx.quadraticCurveTo(480, 515, 820, 555);
      ctx.stroke();
      // Long blue/red tail
      ctx.fillStyle = '#2563eb';
      ctx.beginPath();
      ctx.moveTo(430, 470);
      ctx.lineTo(310, 710);
      ctx.lineTo(415, 710);
      ctx.lineTo(490, 480);
      ctx.closePath();
      ctx.fill();
      // Scarlet body
      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.ellipse(485, 365, 115, 175, 0.2, 0, Math.PI * 2);
      ctx.fill();
      // Gold & royal blue wing layers
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.ellipse(445, 385, 78, 120, 0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1d4ed8';
      ctx.beginPath();
      ctx.ellipse(420, 445, 62, 105, 0.32, 0, Math.PI * 2);
      ctx.fill();
      // Head
      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.arc(540, 200, 82, 0, Math.PI * 2);
      ctx.fill();
      // White cheek patch
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.ellipse(570, 200, 48, 34, 0, 0, Math.PI * 2);
      ctx.fill();
      // Hooked beak
      ctx.fillStyle = '#fef3c7';
      ctx.beginPath();
      ctx.moveTo(610, 175);
      ctx.quadraticCurveTo(695, 185, 675, 275);
      ctx.quadraticCurveTo(628, 240, 608, 228);
      ctx.closePath();
      ctx.fill();
      // Eye
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(565, 195, 11, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'birds_owl': {
      fillGradientBg(ctx, '#0f172a', '#1e3a8a', '#38bdf8');
      // Full moon behind owl
      ctx.fillStyle = '#e0f2fe';
      ctx.beginPath();
      ctx.arc(480, 250, 185, 0, Math.PI * 2);
      ctx.fill();
      // Pine branch
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 22;
      ctx.beginPath();
      ctx.moveTo(140, 610);
      ctx.lineTo(820, 585);
      ctx.stroke();
      // Snowy Owl body
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.ellipse(480, 445, 148, 175, 0, 0, Math.PI * 2);
      ctx.fill();
      // Subtle grey feather speckles
      ctx.fillStyle = '#94a3b8';
      for (let r = 0; r < 5; r++) {
        for (let c = 0; c < 5; c++) {
          ctx.beginPath();
          ctx.ellipse(395 + c * 42, 370 + r * 42, 12, 5, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      // Head
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(480, 255, 118, 96, 0, 0, Math.PI * 2);
      ctx.fill();
      // Big golden owl eyes
      for (const ex of [432, 528]) {
        ctx.fillStyle = '#facc15';
        ctx.beginPath();
        ctx.arc(ex, 248, 34, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.arc(ex, 248, 16, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(ex - 6, 240, 5, 0, Math.PI * 2);
        ctx.fill();
      }
      // Sharp black beak
      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.moveTo(462, 275);
      ctx.lineTo(498, 275);
      ctx.lineTo(480, 315);
      ctx.closePath();
      ctx.fill();
      break;
    }

    case 'nature_waterfall': {
      fillGradientBg(ctx, '#0ea5e9', '#7dd3fc', '#0d9488');
      ctx.fillStyle = '#14532d';
      ctx.fillRect(0, 160, 355, 420);
      ctx.fillRect(605, 150, 355, 430);
      // Plunging waterfall
      const wf = ctx.createLinearGradient(355, 160, 605, 580);
      wf.addColorStop(0, '#f0f9ff');
      wf.addColorStop(0.5, '#67e8f9');
      wf.addColorStop(1, '#e0f2fe');
      ctx.fillStyle = wf;
      ctx.fillRect(355, 165, 250, 415);
      ctx.strokeStyle = 'rgba(255,255,255,0.8)';
      ctx.lineWidth = 6;
      for (let x = 375; x < 595; x += 26) {
        ctx.beginPath();
        ctx.moveTo(x, 170);
        ctx.lineTo(x, 575);
        ctx.stroke();
      }
      // Pool
      ctx.fillStyle = '#0891b2';
      ctx.fillRect(0, 555, 960, 165);
      // Mist clouds
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      for (const [mx, my, r] of [[370, 555, 58], [450, 565, 68], [530, 555, 64], [595, 565, 50]]) {
        ctx.beginPath();
        ctx.arc(mx, my, r, 0, Math.PI * 2);
        ctx.fill();
      }
      // Lush canopy
      ctx.fillStyle = '#10b981';
      for (const [fx, fy, r] of [[80, 155, 90], [220, 145, 95], [320, 160, 70], [640, 155, 75], [760, 140, 95], [890, 165, 85]]) {
        ctx.beginPath();
        ctx.arc(fx, fy, r, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }

    case 'nature_volcano': {
      fillGradientBg(ctx, '#1e1b4b', '#7c2d12', '#f97316');
      // Ash plume
      ctx.fillStyle = '#334155';
      for (const [px, py, r] of [[480, 175, 95], [385, 130, 82], [580, 125, 88], [480, 95, 96], [295, 110, 62], [670, 105, 65]]) {
        ctx.beginPath();
        ctx.arc(px, py, r, 0, Math.PI * 2);
        ctx.fill();
      }
      // Lava fountain burst
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.moveTo(410, 270);
      ctx.lineTo(480, 120);
      ctx.lineTo(550, 270);
      ctx.closePath();
      ctx.fill();
      // Volcanic mountain cone
      ctx.fillStyle = '#1c1917';
      ctx.beginPath();
      ctx.moveTo(40, 720);
      ctx.lineTo(395, 255);
      ctx.lineTo(565, 255);
      ctx.lineTo(920, 720);
      ctx.closePath();
      ctx.fill();
      // Glowing lava rivers running down slope
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 24;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(475, 260);
      ctx.quadraticCurveTo(435, 420, 350, 680);
      ctx.moveTo(500, 260);
      ctx.quadraticCurveTo(565, 410, 625, 675);
      ctx.stroke();
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 10;
      ctx.stroke();
      break;
    }

    case 'places_eiffel': {
      fillGradientBg(ctx, '#1d4ed8', '#fb923c', '#fde68a');
      // Park lawn
      ctx.fillStyle = '#15803d';
      ctx.fillRect(0, 610, 960, 110);
      // Iconic wrought-iron Eiffel Tower silhouette
      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.moveTo(480, 48);
      ctx.lineTo(494, 48);
      ctx.quadraticCurveTo(525, 405, 680, 635);
      ctx.lineTo(605, 635);
      ctx.quadraticCurveTo(480, 470, 355, 635);
      ctx.lineTo(280, 635);
      ctx.quadraticCurveTo(435, 405, 466, 48);
      ctx.closePath();
      ctx.fill();
      // Observation decks
      ctx.fillRect(365, 468, 230, 20);
      ctx.fillRect(410, 330, 140, 16);
      ctx.fillRect(452, 130, 56, 12);
      // Lattice cutout windows
      ctx.fillStyle = '#fdba74';
      ctx.beginPath();
      ctx.moveTo(480, 155);
      ctx.lineTo(506, 322);
      ctx.lineTo(454, 322);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(428, 356);
      ctx.lineTo(532, 356);
      ctx.lineTo(560, 460);
      ctx.lineTo(400, 460);
      ctx.closePath();
      ctx.fill();
      // Spire tip
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(475, 22, 10, 35);
      break;
    }

    case 'places_pyramids': {
      fillGradientBg(ctx, '#0284c7', '#fb923c', '#fde68a');
      // Desert sand floor
      ctx.fillStyle = '#d97706';
      ctx.fillRect(0, 515, 960, 205);
      // Sun
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(170, 155, 68, 0, Math.PI * 2);
      ctx.fill();
      // Back & Front Pyramids (lit left face + shaded right face)
      const drawPyr = (cx: number, baseY: number, halfW: number, h: number) => {
        ctx.fillStyle = '#f59e0b';
        ctx.beginPath();
        ctx.moveTo(cx, baseY - h);
        ctx.lineTo(cx - halfW, baseY);
        ctx.lineTo(cx + halfW * 0.28, baseY);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#92400e';
        ctx.beginPath();
        ctx.moveTo(cx, baseY - h);
        ctx.lineTo(cx + halfW * 0.28, baseY);
        ctx.lineTo(cx + halfW, baseY);
        ctx.closePath();
        ctx.fill();
      };
      drawPyr(250, 535, 195, 240);
      drawPyr(575, 555, 275, 345);
      drawPyr(810, 575, 130, 155);
      break;
    }

    case 'arch_bridge': {
      fillGradientBg(ctx, '#0369a1', '#fb923c', '#fef08a');
      ctx.fillStyle = '#0c4a6e';
      ctx.fillRect(0, 505, 960, 215);
      // Twin Crimson Towers
      const tower = (x: number) => {
        ctx.fillStyle = '#b91c1c';
        ctx.fillRect(x - 32, 110, 20, 415);
        ctx.fillRect(x + 12, 110, 20, 415);
        for (const y of [155, 235, 315, 395]) {
          ctx.fillRect(x - 32, y, 64, 15);
        }
      };
      tower(275);
      tower(685);
      // Deck
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(0, 435, 960, 22);
      // Suspension Cables
      ctx.strokeStyle = '#991b1b';
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.moveTo(0, 415);
      ctx.quadraticCurveTo(150, 365, 275, 120);
      ctx.quadraticCurveTo(480, 425, 685, 120);
      ctx.quadraticCurveTo(810, 365, 960, 415);
      ctx.stroke();
      ctx.lineWidth = 3;
      for (let x = 40; x < 940; x += 32) {
        ctx.beginPath();
        ctx.moveTo(x, 300);
        ctx.lineTo(x, 435);
        ctx.stroke();
      }
      break;
    }

    case 'arch_colosseum': {
      fillGradientBg(ctx, '#1d4ed8', '#60a5fa', '#fed7aa');
      ctx.fillStyle = '#78716c';
      ctx.fillRect(0, 560, 960, 160);
      // Curved Roman stone amphitheatre silhouette
      ctx.fillStyle = '#d6d3d1';
      ctx.beginPath();
      ctx.moveTo(110, 575);
      ctx.lineTo(110, 240);
      ctx.lineTo(540, 240);
      ctx.lineTo(580, 345);
      ctx.lineTo(850, 345);
      ctx.lineTo(850, 575);
      ctx.closePath();
      ctx.fill();
      // Multi-tiered dark arches
      ctx.fillStyle = '#44403c';
      for (let row = 0; row < 3; row++) {
        const y = 275 + row * 95;
        const maxCol = row === 0 ? 6 : 10;
        for (let c = 0; c < maxCol; c++) {
          const ax = 135 + c * 68;
          ctx.beginPath();
          ctx.arc(ax + 22, y + 22, 22, Math.PI, 0);
          ctx.lineTo(ax + 44, y + 66);
          ctx.lineTo(ax, y + 66);
          ctx.closePath();
          ctx.fill();
        }
      }
      break;
    }

    case 'food_pizza': {
      fillGradientBg(ctx, '#78350f', '#451a03');
      // Wooden pizza peel shadow
      ctx.fillStyle = '#92400e';
      ctx.beginPath();
      ctx.arc(480, 360, 285, 0, Math.PI * 2);
      ctx.fill();
      // Golden crust
      ctx.fillStyle = '#d97706';
      ctx.beginPath();
      ctx.arc(480, 360, 255, 0, Math.PI * 2);
      ctx.fill();
      // Tomato sauce
      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.arc(480, 360, 218, 0, Math.PI * 2);
      ctx.fill();
      // Melted mozzarella cheese
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(480, 360, 206, 0, Math.PI * 2);
      ctx.fill();
      // Slice lines
      ctx.strokeStyle = 'rgba(180, 83, 9, 0.55)';
      ctx.lineWidth = 4;
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 4;
        ctx.beginPath();
        ctx.moveTo(480 - Math.cos(a) * 255, 360 - Math.sin(a) * 255);
        ctx.lineTo(480 + Math.cos(a) * 255, 360 + Math.sin(a) * 255);
        ctx.stroke();
      }
      // Pepperoni & fresh basil leaves
      const peps: Array<[number, number]> = [
        [390, 260], [545, 245], [610, 355], [560, 465],
        [430, 495], [335, 390], [475, 355], [495, 290],
      ];
      for (const [px, py] of peps) {
        ctx.fillStyle = '#b91c1c';
        ctx.beginPath();
        ctx.arc(px, py, 32, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#15803d';
      for (const [bx, by] of [[445, 275], [565, 325], [495, 455], [375, 340]]) {
        ctx.beginPath();
        ctx.ellipse(bx, by, 24, 12, 0.5, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }

    case 'food_sushi': {
      fillGradientBg(ctx, '#1e293b', '#0f172a');
      // Slate serving board
      ctx.fillStyle = '#334155';
      ctx.fillRect(110, 155, 740, 410);
      // 3 Maki Rolls
      const drawMaki = (cx: number, cy: number, coreCol: string) => {
        ctx.fillStyle = '#020617';
        ctx.beginPath();
        ctx.arc(cx, cy, 78, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#f8fafc';
        ctx.beginPath();
        ctx.arc(cx, cy, 66, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = coreCol;
        ctx.beginPath();
        ctx.arc(cx - 12, cy, 24, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#22c55e';
        ctx.beginPath();
        ctx.arc(cx + 18, cy + 8, 18, 0, Math.PI * 2);
        ctx.fill();
      };
      drawMaki(275, 290, '#fb923c');
      drawMaki(480, 290, '#ef4444');
      drawMaki(685, 290, '#fb923c');
      // 2 Salmon Nigiri
      for (const nx of [350, 610]) {
        ctx.fillStyle = '#f8fafc';
        ctx.beginPath();
        ctx.roundRect(nx - 85, 425, 170, 72, 28);
        ctx.fill();
        ctx.fillStyle = '#fb923c';
        ctx.beginPath();
        ctx.roundRect(nx - 95, 410, 190, 56, 26);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.6)';
        ctx.lineWidth = 4;
        for (let s = -60; s <= 60; s += 30) {
          ctx.beginPath();
          ctx.moveTo(nx + s, 412);
          ctx.lineTo(nx + s + 16, 464);
          ctx.stroke();
        }
      }
      // Chopsticks
      ctx.strokeStyle = '#d97706';
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.moveTo(150, 625);
      ctx.lineTo(810, 605);
      ctx.moveTo(150, 650);
      ctx.lineTo(810, 635);
      ctx.stroke();
      break;
    }

    case 'objects_guitar': {
      fillGradientBg(ctx, '#1e1b4b', '#312e81', '#0f172a');
      ctx.save();
      ctx.translate(480, 385);
      ctx.rotate(-0.42);
      // Neck & headstock
      ctx.fillStyle = '#78350f';
      ctx.fillRect(-24, -340, 48, 300);
      ctx.fillStyle = '#451a03';
      ctx.fillRect(-34, -395, 68, 75);
      // Guitar body figure-8
      ctx.fillStyle = '#d97706';
      ctx.beginPath();
      ctx.arc(0, -15, 102, 0, Math.PI * 2);
      ctx.arc(0, 128, 142, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#fef3c7';
      ctx.lineWidth = 7;
      ctx.stroke();
      // Sound hole & bridge
      ctx.fillStyle = '#1c1917';
      ctx.beginPath();
      ctx.arc(0, 12, 46, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(-58, 122, 116, 22);
      // 6 Strings
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 2;
      for (let i = -15; i <= 15; i += 6) {
        ctx.beginPath();
        ctx.moveTo(i, -345);
        ctx.lineTo(i, 128);
        ctx.stroke();
      }
      ctx.restore();
      break;
    }

    case 'objects_compass': {
      fillGradientBg(ctx, '#0f172a', '#1e293b');
      // Brass outer bezel
      ctx.fillStyle = '#b45309';
      ctx.beginPath();
      ctx.arc(480, 380, 240, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.arc(480, 380, 215, 0, Math.PI * 2);
      ctx.fill();
      // Top ring loop
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 18;
      ctx.beginPath();
      ctx.arc(480, 105, 42, 0, Math.PI * 2);
      ctx.stroke();
      // Ivory compass dial
      ctx.fillStyle = '#fefce8';
      ctx.beginPath();
      ctx.arc(480, 380, 192, 0, Math.PI * 2);
      ctx.fill();
      // Cardinal Letters
      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 42px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('N', 480, 228);
      ctx.fillText('S', 480, 532);
      ctx.fillText('E', 632, 380);
      ctx.fillText('W', 328, 380);
      // Red/Slate Needle
      ctx.save();
      ctx.translate(480, 380);
      ctx.rotate(0.45);
      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.moveTo(0, -145);
      ctx.lineTo(24, 0);
      ctx.lineTo(-24, 0);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#334155';
      ctx.beginPath();
      ctx.moveTo(0, 145);
      ctx.lineTo(24, 0);
      ctx.lineTo(-24, 0);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.arc(0, 0, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      break;
    }

    case 'science_dna': {
      fillGradientBg(ctx, '#020617', '#0f172a', '#083344');
      const rungColors = ['#38bdf8', '#f43f5e', '#10b981', '#facc15'];
      // Horizontal base-pair rungs
      for (let i = 0; i < 16; i++) {
        const y = 75 + i * 38;
        const phase = i * 0.45;
        const x1 = 480 + Math.sin(phase) * 185;
        const x2 = 480 - Math.sin(phase) * 185;
        ctx.strokeStyle = rungColors[i % rungColors.length];
        ctx.lineWidth = 12;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(x1, y);
        ctx.lineTo(x2, y);
        ctx.stroke();
      }
      // Two helical sugar-phosphate backbones
      const drawStrand = (sign: number, col: string) => {
        ctx.strokeStyle = col;
        ctx.lineWidth = 22;
        ctx.beginPath();
        for (let y = 55; y <= 665; y += 8) {
          const phase = ((y - 75) / 38) * 0.45;
          const x = 480 + sign * Math.sin(phase) * 185;
          if (y === 55) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      };
      drawStrand(1, '#06b6d4');
      drawStrand(-1, '#a855f7');
      break;
    }

    case 'science_microscope': {
      fillGradientBg(ctx, '#0f172a', '#1e3a8a', '#0f172a');
      // Heavy base
      ctx.fillStyle = '#e2e8f0';
      ctx.beginPath();
      ctx.roundRect(240, 585, 480, 62, 18);
      ctx.fill();
      // Curved C-arm
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 48;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(540, 415, 165, -Math.PI * 0.55, Math.PI * 0.48);
      ctx.stroke();
      // Specimen stage & glowing slide
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(285, 455, 250, 24);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(350, 443, 120, 12);
      // Light source illuminator
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(410, 565, 30, 0, Math.PI * 2);
      ctx.fill();
      // Tilted Optical Tube & Eyepiece
      ctx.save();
      ctx.translate(430, 260);
      ctx.rotate(-0.28);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(-38, -125, 76, 225);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(-32, -165, 64, 44);
      // Objective turret
      ctx.fillStyle = '#475569';
      ctx.fillRect(-48, 95, 96, 36);
      ctx.fillStyle = '#0ea5e9';
      ctx.fillRect(-16, 130, 32, 42);
      ctx.restore();
      // Focus knob
      ctx.fillStyle = '#0ea5e9';
      ctx.beginPath();
      ctx.arc(680, 440, 34, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'space_saturn': {
      fillGradientBg(ctx, '#020617', '#0f172a', '#1e1b4b');
      // Stars
      ctx.fillStyle = '#ffffff';
      for (let i = 0; i < 65; i++) {
        const sx = ((i * 137) % 940) + 10;
        const sy = ((i * 89) % 700) + 10;
        ctx.beginPath();
        ctx.arc(sx, sy, (i % 3) + 1, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.save();
      ctx.translate(480, 360);
      ctx.rotate(-0.26);
      // Back rings
      for (const [rx, w, col] of [[350, 28, '#fde68a'], [302, 22, '#f59e0b'], [258, 18, '#93c5fd']] as const) {
        ctx.strokeStyle = col;
        ctx.lineWidth = w;
        ctx.beginPath();
        ctx.ellipse(0, 0, rx, rx * 0.28, 0, Math.PI, Math.PI * 2);
        ctx.stroke();
      }
      // Planet sphere
      const pl = ctx.createLinearGradient(-165, -165, 165, 165);
      pl.addColorStop(0, '#fef3c7');
      pl.addColorStop(0.5, '#f59e0b');
      pl.addColorStop(1, '#7c2d12');
      ctx.fillStyle = pl;
      ctx.beginPath();
      ctx.arc(0, 0, 165, 0, Math.PI * 2);
      ctx.fill();
      // Front rings
      for (const [rx, w, col] of [[350, 28, '#fde68a'], [302, 22, '#f59e0b'], [258, 18, '#93c5fd']] as const) {
        ctx.strokeStyle = col;
        ctx.lineWidth = w;
        ctx.beginPath();
        ctx.ellipse(0, 0, rx, rx * 0.28, 0, 0, Math.PI);
        ctx.stroke();
      }
      ctx.restore();
      break;
    }

    case 'space_rocket': {
      fillGradientBg(ctx, '#020617', '#1e3a8a', '#38bdf8');
      // Exhaust fire plume
      ctx.fillStyle = '#f97316';
      ctx.beginPath();
      ctx.moveTo(420, 495);
      ctx.lineTo(480, 705);
      ctx.lineTo(540, 495);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.moveTo(445, 495);
      ctx.lineTo(480, 645);
      ctx.lineTo(515, 495);
      ctx.closePath();
      ctx.fill();
      // Launch smoke clouds
      ctx.fillStyle = 'rgba(241, 245, 249, 0.9)';
      for (const [cx, cy, r] of [[240, 680, 95], [360, 695, 85], [600, 695, 85], [720, 680, 95]]) {
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fill();
      }
      // Red Side Fins
      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.moveTo(405, 385);
      ctx.lineTo(325, 510);
      ctx.lineTo(410, 485);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(555, 385);
      ctx.lineTo(635, 510);
      ctx.lineTo(550, 485);
      ctx.closePath();
      ctx.fill();
      // Rocket fuselage
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.moveTo(480, 70);
      ctx.quadraticCurveTo(565, 210, 555, 495);
      ctx.lineTo(405, 495);
      ctx.quadraticCurveTo(395, 210, 480, 70);
      ctx.closePath();
      ctx.fill();
      // Red Nose Cone
      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.moveTo(480, 70);
      ctx.quadraticCurveTo(532, 145, 540, 195);
      ctx.lineTo(420, 195);
      ctx.quadraticCurveTo(428, 145, 480, 70);
      ctx.closePath();
      ctx.fill();
      // Round Porthole Window
      ctx.fillStyle = '#0ea5e9';
      ctx.beginPath();
      ctx.arc(480, 290, 46, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 12;
      ctx.stroke();
      break;
    }

    case 'islamic_mosque': {
      fillGradientBg(ctx, '#0f172a', '#1e3a8a', '#fbbf24');
      // Crescent moon
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(170, 130, 38, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#172554';
      ctx.beginPath();
      ctx.arc(186, 120, 34, 0, Math.PI * 2);
      ctx.fill();
      // Slender Minarets
      for (const [mx, topY] of [[155, 135], [290, 185], [670, 185], [805, 135]]) {
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(mx - 12, topY + 50, 24, 480 - topY);
        ctx.fillStyle = '#0ea5e9';
        ctx.beginPath();
        ctx.moveTo(mx, topY);
        ctx.lineTo(mx - 14, topY + 54);
        ctx.lineTo(mx + 14, topY + 54);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#fbbf24';
        ctx.fillRect(mx - 18, topY + 115, 36, 9);
      }
      // Cascading Sapphire Domes
      const dome = (cx: number, cy: number, r: number, col: string) => {
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(cx, cy, r, Math.PI, 0);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(cx, cy - r);
        ctx.lineTo(cx, cy - r - 28);
        ctx.stroke();
      };
      dome(480, 380, 145, '#1d4ed8');
      dome(345, 435, 88, '#1e40af');
      dome(615, 435, 88, '#1e40af');
      // Facade & Illuminated Arches
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(210, 440, 540, 145);
      for (let i = 0; i < 5; i++) {
        const ax = 248 + i * 98;
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.arc(ax + 26, 505, 24, Math.PI, 0);
        ctx.lineTo(ax + 50, 575);
        ctx.lineTo(ax + 2, 575);
        ctx.closePath();
        ctx.fill();
      }
      // Reflecting Plaza Pool
      ctx.fillStyle = '#0c4a6e';
      ctx.fillRect(0, 580, 960, 140);
      break;
    }

    case 'islamic_taj_mahal': {
      fillGradientBg(ctx, '#0284c7', '#fda4af', '#fef3c7');
      // Reflecting pool & cypress garden
      ctx.fillStyle = '#15803d';
      ctx.fillRect(0, 520, 960, 200);
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.moveTo(410, 525);
      ctx.lineTo(550, 525);
      ctx.lineTo(650, 720);
      ctx.lineTo(310, 720);
      ctx.closePath();
      ctx.fill();
      // White marble plinth
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(150, 480, 660, 45);
      // Four slender corner minarets
      for (const mx of [175, 245, 715, 785]) {
        ctx.fillStyle = '#f1f5f9';
        ctx.fillRect(mx - 10, 265, 20, 218);
        ctx.fillStyle = '#cbd5e1';
        ctx.beginPath();
        ctx.arc(mx, 265, 12, Math.PI, 0);
        ctx.fill();
      }
      // Central Ivory Marble Mausoleum
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(305, 315, 350, 170);
      // Iconic Onion Dome
      ctx.beginPath();
      ctx.moveTo(395, 315);
      ctx.bezierCurveTo(375, 220, 435, 165, 480, 128);
      ctx.bezierCurveTo(525, 165, 585, 220, 565, 315);
      ctx.closePath();
      ctx.fill();
      // Side chhatri domes
      ctx.beginPath();
      ctx.arc(355, 315, 36, Math.PI, 0);
      ctx.arc(605, 315, 36, Math.PI, 0);
      ctx.fill();
      // Grand Iwan Central Arch
      ctx.fillStyle = '#94a3b8';
      ctx.beginPath();
      ctx.arc(480, 395, 48, Math.PI, 0);
      ctx.lineTo(528, 482);
      ctx.lineTo(432, 482);
      ctx.closePath();
      ctx.fill();
      break;
    }

    case 'gk_globe': {
      fillGradientBg(ctx, '#0f172a', '#1e293b');
      // Brass stand base
      ctx.fillStyle = '#b45309';
      ctx.fillRect(365, 620, 230, 36);
      ctx.fillRect(462, 555, 36, 68);
      // Brass meridian arc
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 18;
      ctx.beginPath();
      ctx.arc(480, 330, 240, -Math.PI * 0.42, Math.PI * 0.65);
      ctx.stroke();
      // Ocean sphere
      const ocean = ctx.createRadialGradient(410, 255, 30, 480, 330, 215);
      ocean.addColorStop(0, '#38bdf8');
      ocean.addColorStop(0.65, '#0284c7');
      ocean.addColorStop(1, '#1e3a8a');
      ctx.fillStyle = ocean;
      ctx.beginPath();
      ctx.arc(480, 330, 212, 0, Math.PI * 2);
      ctx.fill();
      // Stylized Continents clipped inside globe
      ctx.save();
      ctx.beginPath();
      ctx.arc(480, 330, 212, 0, Math.PI * 2);
      ctx.clip();
      ctx.fillStyle = '#22c55e';
      // Americas / Eurasia / Africa stylized masses
      ctx.beginPath();
      ctx.ellipse(355, 250, 72, 95, -0.3, 0, Math.PI * 2);
      ctx.ellipse(395, 430, 48, 82, 0.2, 0, Math.PI * 2);
      ctx.ellipse(575, 255, 105, 68, 0.15, 0, Math.PI * 2);
      ctx.ellipse(560, 395, 62, 90, -0.1, 0, Math.PI * 2);
      ctx.fill();
      // Latitude / Longitude lines
      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(260, 330);
      ctx.lineTo(700, 330);
      ctx.moveTo(480, 110);
      ctx.lineTo(480, 550);
      ctx.stroke();
      ctx.restore();
      break;
    }

    case 'gk_chess': {
      fillGradientBg(ctx, '#1e1b4b', '#0f172a');
      // Perspective Checkered Chessboard
      for (let r = 0; r < 4; r++) {
        for (let c = 0; c < 8; c++) {
          ctx.fillStyle = (r + c) % 2 === 0 ? '#f8fafc' : '#1e293b';
          ctx.fillRect(80 + c * 100, 440 + r * 68, 100, 68);
        }
      }
      // Regal Golden Chess King Silhouette Centerpiece
      ctx.fillStyle = '#f59e0b';
      // Cross finial on crown
      ctx.fillRect(468, 72, 24, 88);
      ctx.fillRect(442, 98, 76, 24);
      // Crown dome
      ctx.beginPath();
      ctx.moveTo(415, 235);
      ctx.quadraticCurveTo(400, 155, 480, 155);
      ctx.quadraticCurveTo(560, 155, 545, 235);
      ctx.closePath();
      ctx.fill();
      // Collar ring
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.roundRect(395, 232, 170, 28, 12);
      ctx.fill();
      // Tall sculpted stem
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      ctx.moveTo(428, 260);
      ctx.quadraticCurveTo(435, 395, 375, 495);
      ctx.lineTo(585, 495);
      ctx.quadraticCurveTo(525, 395, 532, 260);
      ctx.closePath();
      ctx.fill();
      // Broad pedestal base
      ctx.fillStyle = '#d97706';
      ctx.beginPath();
      ctx.roundRect(350, 485, 260, 48, 16);
      ctx.fill();
      break;
    }

    default: {
      fillGradientBg(ctx, '#312e81', '#0ea5e9');
      break;
    }
  }
}
