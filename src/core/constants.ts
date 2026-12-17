export const APP_NAME = 'Zapp';

export const COLLECTIONS = {
  USERS: 'users',
  USERNAMES: 'usernames',
  FRIEND_REQUESTS: 'friendRequests',
  FRIENDS: 'friends',
  PRIVATE: 'private',
  PRIVACY: 'privacy',
  PRESENCE: 'presence',
  BLOCKED: 'blocked',
  REPORTS: 'reports',
  CHATS: 'chats',
  MESSAGES: 'messages',
  TYPING: 'typing',
  ROOMS: 'rooms',
  CALL: 'call',
  SIGNALS: 'signals',
  DIRECT_CALLS: 'directCalls',
  GAMES: 'games',
  SCORES: 'scores',
  PLAYERS: 'players',
  WEEKLY_SUMMARIES: 'weeklySummaries',
  LOSER_TASKS: 'loserTasks',
  SHARED_WORLD: 'sharedWorld',
  GAMING_ROOMS: 'gamingRooms',
  GAMING_INVITES: 'gamingInvites',
  VOICE_SIGNALS: 'voiceSignals',
  STATE: 'state',
  JIGSAW_MATCH: 'jigsawMatch',
  JIGSAW_PROGRESS: 'jigsawProgress',
  JIGSAW_BOARD: 'jigsawBoard',
  PICTURE_REVEAL_MATCH: 'pictureRevealMatch',
  PICTURE_REVEAL_GUESSES: 'pictureRevealGuesses',
} as const;

export const SHARED_WORLD_SESSION_ID = 'session';

export const REACTION_EMOJIS = ['😂', '❤️', '🔥', '👏', '😮', '👍'] as const;

export const LAUGH_EMOJI = '😂';

export const ROOM_ICONS = [
  { id: 'sparkles', label: 'Lounge', bg: 'bg-violet-600' },
  { id: 'gamepad', label: 'Arcade', bg: 'bg-purple-600' },
  { id: 'music', label: 'Jukebox', bg: 'bg-fuchsia-600' },
  { id: 'coffee', label: 'Cafe', bg: 'bg-indigo-600' },
  { id: 'flame', label: 'Squad', bg: 'bg-violet-700' },
  { id: 'trophy', label: 'Arena', bg: 'bg-purple-700' },
] as const;

export const AVATAR_PRESETS = [
  'avatar:violet-bolt',
  'avatar:indigo-wave',
  'avatar:plum-star',
  'avatar:orchid-moon',
  'avatar:iris-orbit',
  'avatar:amethyst-leaf',
] as const;

export const GAME_TIMERS = {
  ANTAKSHARI_SECONDS: 20,
  QUIZ_SECONDS: 15,
  TRUTH_DARE_SECONDS: 30,
} as const;

export const CALL_LIMITS = {
  MAX_GROUP_CALL_PARTICIPANTS: 6,
  RING_TIMEOUT_MS: 35000,
  MAX_REPEATED_ATTEMPTS_WINDOW_MS: 120000,
  MAX_REPEATED_ATTEMPTS: 3,
  OUTGOING_COOLDOWN_MS: 4000,
} as const;
