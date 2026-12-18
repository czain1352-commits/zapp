import type React from 'react';
import {
  AppUser,
  GamingCategoryId,
  GamingRoom,
  GamingRoomPlayer,
  GamingRoomState,
} from '../../models/types';
import type { GamingVoiceSnapshot } from '../../services/gamingVoiceService';
import { JigsawMultiplayerSession } from './jigsaw/JigsawMultiplayerSession';
import { PictureRevealMultiplayerSession } from './pictureReveal/PictureRevealMultiplayerSession';

export type GamingGameStatus = 'playable' | 'coming_soon';

export interface GamingSessionVoiceControls {
  snapshot: GamingVoiceSnapshot;
  busy: boolean;
  hasActiveZappCall: boolean;
  onStartVoice: () => Promise<void>;
  onStopVoice: () => Promise<void>;
  onToggleMute: () => Promise<void>;
  onToggleMic: () => Promise<void>;
  onSetVoiceVolume: (volumePct: number) => void;
}

export interface GamingSessionComponentProps {
  room: GamingRoom;
  players: GamingRoomPlayer[];
  roomState: GamingRoomState | null;
  currentUser: AppUser;
  isHost: boolean;
  networkOnline?: boolean;
  voiceControls?: GamingSessionVoiceControls;
  onOpenInviteModal?: () => void;
  onSyncState: (patch: {
    phase?: GamingRoomState['phase'];
    payload: Record<string, unknown>;
  }) => Promise<void>;
}

export interface GamingCategoryDefinition {
  id: GamingCategoryId;
  title: string;
  shortTitle: string;
  tagline: string;
  description: string;
  accentFrom: string;
  accentTo: string;
  iconKey: 'puzzle' | 'compass' | 'gauge' | 'chess' | 'flame';
}

export interface GamingGameDefinition {
  id: string;
  categoryId: GamingCategoryId;
  name: string;
  description: string;
  iconKey:
    | 'grid'
    | 'blocks'
    | 'link'
    | 'map'
    | 'mountain'
    | 'car'
    | 'flag'
    | 'shield'
    | 'crown'
    | 'bolt'
    | 'target';
  minPlayers: number;
  maxPlayers: number;
  multiplayerLabel: string;
  supportsQuickMatch: boolean;
  supportsVoiceChat: boolean;
  status: GamingGameStatus;
  implemented: boolean;
  /**
   * Future game modules plug in their live interactive component here
   * without modifying Gaming World's shared dashboard, invite, room, or voice systems.
   */
  component?: React.ComponentType<GamingSessionComponentProps>;
}

export const GAMING_CATEGORIES: readonly GamingCategoryDefinition[] = [
  {
    id: 'puzzle',
    title: 'Puzzle Games',
    shortTitle: 'Puzzle',
    tagline: 'Pattern logic, brain teasers, and head-to-head deduction.',
    description:
      'Sharpen logic and solve synchronized board puzzles solo or side-by-side with friends.',
    accentFrom: '#6366f1',
    accentTo: '#06b6d4',
    iconKey: 'puzzle',
  },
  {
    id: 'adventure',
    title: 'Adventure Games',
    shortTitle: 'Adventure',
    tagline: 'Cooperative quests, exploration, and shared world stories.',
    description:
      'Team up with friends in real-time voice-enabled expeditions and mystery quests.',
    accentFrom: '#10b981',
    accentTo: '#0ea5e9',
    iconKey: 'compass',
  },
  {
    id: 'racing',
    title: 'Racing Games',
    shortTitle: 'Racing',
    tagline: 'High-speed circuits, drift duels, and photo-finish sprints.',
    description:
      'Compete wheel-to-wheel across quick-match tracks or private friend tournaments.',
    accentFrom: '#f97316',
    accentTo: '#ef4444',
    iconKey: 'gauge',
  },
  {
    id: 'strategy',
    title: 'Strategy Games',
    shortTitle: 'Strategy',
    tagline: 'Tactical territory control, turn-based duels, and outsmarting rivals.',
    description:
      'Plan moves, capture zones, and outthink opponents in structured competitive rooms.',
    accentFrom: '#8b5cf6',
    accentTo: '#ec4899',
    iconKey: 'chess',
  },
  {
    id: 'challenge',
    title: 'Challenge Games',
    shortTitle: 'Challenge',
    tagline: 'Fast reflexes, party showdowns, and timed skill gauntlets.',
    description:
      'Jump into rapid-fire multiplayer rounds built for voice banter and instant rematches.',
    accentFrom: '#eab308',
    accentTo: '#f97316',
    iconKey: 'flame',
  },
] as const;

/**
 * Scalable Game Catalog Registry.
 * Only genuinely implemented game modules with live interactive components are
 * marked `status: 'playable'` and `implemented: true`. All remaining titles stay
 * explicitly `coming_soon` until built.
 */
export const GAMING_CATALOG: readonly GamingGameDefinition[] = [
  // Zapp Puzzle World (10-title collection — Jigsaw & Picture Reveal playable now)
  {
    id: 'puzzle_jigsaw_battle',
    categoryId: 'puzzle',
    name: 'Jigsaw Puzzle',
    description:
      'Authentic interlocking nature photography jigsaw puzzles with 12 to 150 pieces — play Solo, Friend Battle, or live Co-op with voice chat.',
    iconKey: 'blocks',
    minPlayers: 1,
    maxPlayers: 4,
    multiplayerLabel: 'Solo · Friend Battle · Co-op',
    supportsQuickMatch: true,
    supportsVoiceChat: true,
    status: 'playable',
    implemented: true,
    component: JigsawMultiplayerSession,
  },
  {
    id: 'puzzle_pattern_match',
    categoryId: 'puzzle',
    name: 'Pattern & Tile Connect',
    description:
      'Link matching visual tiles and clear layered puzzle boards in timed Solo and Friend Battle runs.',
    iconKey: 'link',
    minPlayers: 1,
    maxPlayers: 4,
    multiplayerLabel: 'Solo · Friend Battle · Co-op',
    supportsQuickMatch: true,
    supportsVoiceChat: true,
    status: 'coming_soon',
    implemented: false,
  },
  {
    id: 'puzzle_sliding_picture',
    categoryId: 'puzzle',
    name: 'Sliding Picture Puzzle',
    description: 'Classic sliding tile restoration puzzles with synchronized move counters and timed friend sprints.',
    iconKey: 'grid',
    minPlayers: 1,
    maxPlayers: 4,
    multiplayerLabel: 'Solo · Friend Sprint',
    supportsQuickMatch: true,
    supportsVoiceChat: true,
    status: 'coming_soon',
    implemented: false,
  },
  {
    id: 'puzzle_picture_swap',
    categoryId: 'puzzle',
    name: 'Picture Swap',
    description: 'Swap scrambled photographic tiles back into crisp alignment in the fewest turns.',
    iconKey: 'link',
    minPlayers: 1,
    maxPlayers: 4,
    multiplayerLabel: 'Solo · 2–4 Players',
    supportsQuickMatch: true,
    supportsVoiceChat: true,
    status: 'coming_soon',
    implemented: false,
  },
  {
    id: 'puzzle_block_puzzle',
    categoryId: 'puzzle',
    name: 'Block Puzzle',
    description: 'Fit geometric blocks onto precision boards and clear lines in head-to-head score battles.',
    iconKey: 'blocks',
    minPlayers: 1,
    maxPlayers: 4,
    multiplayerLabel: 'Solo · Score Battle',
    supportsQuickMatch: true,
    supportsVoiceChat: true,
    status: 'coming_soon',
    implemented: false,
  },
  {
    id: 'puzzle_rotate_puzzle',
    categoryId: 'puzzle',
    name: 'Rotate Puzzle',
    description: 'Rotate split photographic and geometric tiles until every edge locks seamlessly together.',
    iconKey: 'target',
    minPlayers: 1,
    maxPlayers: 4,
    multiplayerLabel: 'Solo · Co-op',
    supportsQuickMatch: true,
    supportsVoiceChat: true,
    status: 'coming_soon',
    implemented: false,
  },
  {
    id: 'puzzle_hidden_object',
    categoryId: 'puzzle',
    name: 'Hidden Object',
    description: 'Spot subtle details hidden inside high-resolution photography scenes with friends.',
    iconKey: 'map',
    minPlayers: 1,
    maxPlayers: 4,
    multiplayerLabel: 'Solo · Co-op Search',
    supportsQuickMatch: true,
    supportsVoiceChat: true,
    status: 'coming_soon',
    implemented: false,
  },
  {
    id: 'puzzle_shape_puzzle',
    categoryId: 'puzzle',
    name: 'Shape Puzzle',
    description: 'Assemble clean tangram and Islamic geometric pattern boards against the clock.',
    iconKey: 'shield',
    minPlayers: 1,
    maxPlayers: 4,
    multiplayerLabel: 'Solo · Friend Battle',
    supportsQuickMatch: true,
    supportsVoiceChat: true,
    status: 'coming_soon',
    implemented: false,
  },
  {
    id: 'puzzle_memory_match',
    categoryId: 'puzzle',
    name: 'Memory Match',
    description: 'Flip high-resolution nature and architecture cards in turn-based multiplayer memory duels.',
    iconKey: 'crown',
    minPlayers: 1,
    maxPlayers: 4,
    multiplayerLabel: 'Solo · 2–4 Players',
    supportsQuickMatch: true,
    supportsVoiceChat: true,
    status: 'coming_soon',
    implemented: false,
  },
  {
    id: 'puzzle_image_mosaic',
    categoryId: 'puzzle',
    name: 'Image Mosaic',
    description: 'Reconstruct multi-layer photographic mosaics with collaborative board hints.',
    iconKey: 'grid',
    minPlayers: 1,
    maxPlayers: 4,
    multiplayerLabel: 'Solo · Co-op',
    supportsQuickMatch: true,
    supportsVoiceChat: true,
    status: 'coming_soon',
    implemented: false,
  },
  // Adventure Games
  {
    id: 'adventure_relic_trail',
    categoryId: 'adventure',
    name: 'Relic Trail Co-op',
    description: 'Navigate branching ruins together using live voice callouts and shared clues.',
    iconKey: 'map',
    minPlayers: 2,
    maxPlayers: 4,
    multiplayerLabel: '2–4 Players · Co-op',
    supportsQuickMatch: false,
    supportsVoiceChat: true,
    status: 'coming_soon',
    implemented: false,
  },
  {
    id: 'adventure_summit_escape',
    categoryId: 'adventure',
    name: 'Summit Escape',
    description: 'Coordinate gear, routes, and rescue decisions across shifting mountain terrain.',
    iconKey: 'mountain',
    minPlayers: 2,
    maxPlayers: 6,
    multiplayerLabel: '2–6 Players · Squad Co-op',
    supportsQuickMatch: true,
    supportsVoiceChat: true,
    status: 'coming_soon',
    implemented: false,
  },
  // Racing Games
  {
    id: 'racing_neon_circuit',
    categoryId: 'racing',
    name: 'Neon Circuit GP',
    description: 'Top-down precision drift racing with live lap sync and private lobbies.',
    iconKey: 'car',
    minPlayers: 2,
    maxPlayers: 6,
    multiplayerLabel: '2–6 Players · Live Race',
    supportsQuickMatch: true,
    supportsVoiceChat: true,
    status: 'coming_soon',
    implemented: false,
  },
  {
    id: 'racing_turbo_sprint',
    categoryId: 'racing',
    name: 'Turbo Sprint 1v1',
    description: 'Head-to-head drag timing and boost management on urban night strips.',
    iconKey: 'flag',
    minPlayers: 2,
    maxPlayers: 2,
    multiplayerLabel: '2 Players · 1v1 Duel',
    supportsQuickMatch: true,
    supportsVoiceChat: true,
    status: 'coming_soon',
    implemented: false,
  },
  // Strategy Games
  {
    id: 'strategy_hex_dominion',
    categoryId: 'strategy',
    name: 'Hex Dominion',
    description: 'Turn-based territory expansion and tactical supply line defense.',
    iconKey: 'shield',
    minPlayers: 2,
    maxPlayers: 4,
    multiplayerLabel: '2–4 Players · Turn Strategy',
    supportsQuickMatch: true,
    supportsVoiceChat: true,
    status: 'coming_soon',
    implemented: false,
  },
  {
    id: 'strategy_crown_gambit',
    categoryId: 'strategy',
    name: 'Crown Gambit',
    description: 'Compact tactical board duels with synchronized timers and rematch ladders.',
    iconKey: 'crown',
    minPlayers: 2,
    maxPlayers: 2,
    multiplayerLabel: '2 Players · 1v1 Tactical',
    supportsQuickMatch: true,
    supportsVoiceChat: true,
    status: 'coming_soon',
    implemented: false,
  },
  // Challenge Games
  {
    id: 'challenge_picture_reveal',
    categoryId: 'challenge',
    name: 'Picture Reveal Challenge',
    description:
      'Uncover a hidden picture tile by tile and guess it using as few tiles as possible — solo, head-to-head Friend Battle, or voice-enabled Co-op.',
    iconKey: 'grid',
    minPlayers: 1,
    maxPlayers: 6,
    multiplayerLabel: 'Solo · Friend Battle · Co-op',
    supportsQuickMatch: true,
    supportsVoiceChat: true,
    status: 'playable',
    implemented: true,
    component: PictureRevealMultiplayerSession,
  },
  {
    id: 'challenge_reflex_clash',
    categoryId: 'challenge',
    name: 'Reflex Clash',
    description: 'Split-second reaction gauntlets where every millisecond decides the round.',
    iconKey: 'bolt',
    minPlayers: 2,
    maxPlayers: 8,
    multiplayerLabel: '2–8 Players · Party Arena',
    supportsQuickMatch: true,
    supportsVoiceChat: true,
    status: 'coming_soon',
    implemented: false,
  },
  {
    id: 'challenge_precision_strike',
    categoryId: 'challenge',
    name: 'Precision Strike',
    description: 'Timed accuracy trials and knockout rounds for friend groups.',
    iconKey: 'target',
    minPlayers: 2,
    maxPlayers: 6,
    multiplayerLabel: '2–6 Players · Knockout',
    supportsQuickMatch: true,
    supportsVoiceChat: true,
    status: 'coming_soon',
    implemented: false,
  },
] as const;

export function getCategoryById(id: GamingCategoryId): GamingCategoryDefinition {
  return GAMING_CATEGORIES.find((c) => c.id === id) || GAMING_CATEGORIES[0];
}

export function getGamesByCategory(categoryId: GamingCategoryId): GamingGameDefinition[] {
  return GAMING_CATALOG.filter((g) => g.categoryId === categoryId);
}

export function getGameById(gameId: string): GamingGameDefinition | null {
  return GAMING_CATALOG.find((g) => g.id === gameId) || null;
}

export function isGamePlayable(game: GamingGameDefinition | null | undefined): boolean {
  return Boolean(game && game.implemented && game.status === 'playable' && game.component);
}
