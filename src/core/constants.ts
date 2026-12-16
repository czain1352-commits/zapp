export const APP_NAME = 'Zapp';

export const COLLECTIONS = {
  USERS: 'users',
  USERNAMES: 'usernames',
  FRIEND_REQUESTS: 'friendRequests',
  FRIENDS: 'friends',
  PRIVATE: 'private',
  CHATS: 'chats',
  MESSAGES: 'messages',
  TYPING: 'typing',
  ROOMS: 'rooms',
  CALL: 'call',
  SIGNALS: 'signals',
  GAMES: 'games',
  SCORES: 'scores',
  PLAYERS: 'players',
  WEEKLY_SUMMARIES: 'weeklySummaries',
  LOSER_TASKS: 'loserTasks',
} as const;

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
