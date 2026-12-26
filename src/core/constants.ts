export const APP_NAME = 'Zapp';

export const COLLECTIONS = {
  USERS: 'users',
  USERNAMES: 'usernames',
  FRIEND_REQUESTS: 'friendRequests',
  FRIENDS: 'friends',
  PRIVATE: 'private',
  PRIVACY: 'privacy',
  PRESENCE: 'presence',
  NOTIFICATIONS: 'notifications',
  STICKERS: 'stickers',
  MEDIA: 'media',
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
  BRAIN_GAMES: 'brainGames',
  PLAYER_STATES: 'playerStates',
  EVENTS: 'events',
  BOARDS: 'boards',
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
  ADMINS: 'admins',
  ADMIN_AUDIT_LOGS: 'adminAuditLogs',
  ANALYTICS_EVENTS: 'analyticsEvents',
  SHOP_PRODUCTS: 'shopProducts',
  AFFILIATE_CLICKS: 'affiliateClicks',
  AFFILIATE_POSTBACKS: 'affiliatePostbacks',
  AFFILIATE_TRANSACTIONS: 'affiliateTransactions',
  AFFILIATE_POSTBACK_LOGS: 'affiliatePostbackLogs',
  POINT_WALLETS: 'pointWallets',
  POINT_TRANSACTIONS: 'pointTransactions',
  REWARD_CATALOG: 'rewardCatalog',
  REWARD_REDEMPTIONS: 'rewardRedemptions',
  REFERRAL_OWNERS: 'referralOwners',
  REFERRAL_CODES: 'referralCodes',
  REFERRALS: 'referrals',
  APP_CONFIG: 'appConfig',
  VR_ACCESS: 'vrAccess',
  STATUSES: 'statuses',
  STATUS_VIEWS: 'views',
  STATUS_INTERACTIONS: 'interactions',
  STATUS: 'status',
  CONNECTED_GAMES: 'connectedGames',
  GAME_CONFIGURATIONS: 'gameConfigurations',
  GAME_SESSIONS: 'gameSessions',
  GAME_PROGRESS: 'gameProgress',
  GAME_ACHIEVEMENTS: 'gameAchievements',
  GAME_CONNECTION_LOGS: 'gameConnectionLogs',
  PUBLISHED_GAMES: 'publishedGames',
  CONNECTED_GAME_SESSIONS: 'connectedGameSessions',
  CONNECTED_GAME_INVITES: 'connectedGameInvites',
} as const;

export const SUPER_ADMIN_EMAIL = 'czain1352@gmail.com';
export const VR_CONFIG_DOC_ID = 'vrRealityCall';
export const VR_WORKSPACE_CONFIG_DOC_ID = 'vrWorkspace';

export const SHARED_WORLD_SESSION_ID = 'session';

export const REACTION_EMOJIS = ['😂', '❤️', '🔥', '👏', '😮', '👍'] as const;

export const LAUGH_EMOJI = '😂';

export const ROOM_ICONS = [
  { id: 'sparkles', label: 'Lounge', bg: 'bg-cyan-600' },
  { id: 'gamepad', label: 'Arcade', bg: 'bg-sky-600' },
  { id: 'music', label: 'Jukebox', bg: 'bg-teal-600' },
  { id: 'coffee', label: 'Cafe', bg: 'bg-blue-600' },
  { id: 'flame', label: 'Squad', bg: 'bg-cyan-700' },
  { id: 'trophy', label: 'Arena', bg: 'bg-emerald-600' },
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
  MAX_REPEATED_ATTEMPTS: 5,
  OUTGOING_COOLDOWN_MS: 1200,
} as const;
