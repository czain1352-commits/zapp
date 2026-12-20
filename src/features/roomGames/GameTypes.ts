/**
 * Zapp Rooms — Multiplayer Brain Games Hub
 * Exact catalog types for the 16 approved Brain Games (Stage 0 Foundation).
 * Completely isolated from Gaming World.
 */

export type BrainGameId =
  | 'wooden_puzzle'
  | 'memory_master'
  | 'word_builder'
  | 'math_battle'
  | 'hidden_object'
  | 'pattern_master'
  | 'shape_builder'
  | 'detective_challenge'
  | 'geography_challenge'
  | 'scientific_challenge'
  | 'tower_builder'
  | 'route_master'
  | 'chess_strategy'
  | 'build_the_machine'
  | 'observation_master'
  | 'emergency_decision_challenge';

export type BrainGameCategoryId =
  | 'memory_observation'
  | 'logic_spatial'
  | 'language_knowledge'
  | 'math_engineering'
  | 'strategy_decision';

export type BrainGameMode = '1v1' | '2v2' | 'ffa';

export type BrainGameDifficulty = 'easy' | 'medium' | 'hard' | 'expert';

export type BrainGameImplementationStatus = 'planned' | 'playable';

export type BrainGameIconKey =
  | 'blocks'
  | 'brain'
  | 'type'
  | 'calculator'
  | 'search'
  | 'grid'
  | 'shapes'
  | 'fingerprint'
  | 'globe'
  | 'flask'
  | 'layers'
  | 'route'
  | 'crown'
  | 'cog'
  | 'eye'
  | 'shield_alert';

export interface BrainGameCategoryDefinition {
  id: BrainGameCategoryId;
  label: string;
  shortLabel: string;
  description: string;
  accentFrom: string;
  accentTo: string;
}

export interface BrainGameDefinition {
  id: BrainGameId;
  order: number;
  title: string;
  shortDescription: string;
  skillFocus: string;
  categoryId: BrainGameCategoryId;
  iconKey: BrainGameIconKey;
  minPlayers: 2 | 3 | 4;
  maxPlayers: 2 | 3 | 4;
  supportedModes: readonly BrainGameMode[];
  supportedDifficulties: readonly BrainGameDifficulty[];
  estimatedMinutes: number;
  supportsVoiceVideo: boolean;
  supportsTurns: boolean;
  modulePath: string;
  status: BrainGameImplementationStatus;
  implemented: boolean;
}

export const BRAIN_GAME_PLAYER_LIMITS = {
  MIN_PLAYERS: 2,
  MAX_PLAYERS: 4,
  MAX_TEAM_SIZE: 2,
} as const;

export const BRAIN_GAME_IDS: readonly BrainGameId[] = [
  'wooden_puzzle',
  'memory_master',
  'word_builder',
  'math_battle',
  'hidden_object',
  'pattern_master',
  'shape_builder',
  'detective_challenge',
  'geography_challenge',
  'scientific_challenge',
  'tower_builder',
  'route_master',
  'chess_strategy',
  'build_the_machine',
  'observation_master',
  'emergency_decision_challenge',
] as const;

export const BRAIN_GAME_CATEGORIES: readonly BrainGameCategoryDefinition[] = [
  {
    id: 'memory_observation',
    label: 'Memory & Observation',
    shortLabel: 'Memory',
    description: 'Recall patterns, spot hidden clues, and train focused visual attention.',
    accentFrom: '#6366f1',
    accentTo: '#8b5cf6',
  },
  {
    id: 'logic_spatial',
    label: 'Logic & Spatial',
    shortLabel: 'Logic',
    description: 'Solve geometric assemblies, sequences, and route optimization puzzles.',
    accentFrom: '#0ea5e9',
    accentTo: '#6366f1',
  },
  {
    id: 'language_knowledge',
    label: 'Language & Knowledge',
    shortLabel: 'Knowledge',
    description: 'Expand vocabulary, world geography, and scientific reasoning together.',
    accentFrom: '#10b981',
    accentTo: '#06b6d4',
  },
  {
    id: 'math_engineering',
    label: 'Math & Engineering',
    shortLabel: 'STEM',
    description: 'Rapid arithmetic, structural balance, and mechanical problem solving.',
    accentFrom: '#f59e0b',
    accentTo: '#ef4444',
  },
  {
    id: 'strategy_decision',
    label: 'Strategy & Decision',
    shortLabel: 'Strategy',
    description: 'Outthink opponents in tactical duels, mysteries, and high-stakes choices.',
    accentFrom: '#a855f7',
    accentTo: '#ec4899',
  },
] as const;
