import { Timestamp } from 'firebase/firestore';

export interface AppUser {
  uid: string;
  displayName: string;
  username: string;
  bio: string;
  photoUrl: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface UserPrivate {
  email: string;
  fcmToken: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface UserPresence {
  online: boolean;
  lastSeen?: Timestamp;
}

export type FriendRequestStatus = 'pending' | 'accepted' | 'declined';

export interface FriendRequest {
  id: string;
  fromUid: string;
  toUid: string;
  status: FriendRequestStatus;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface FriendLink {
  friendUid: string;
  since?: Timestamp;
}

export interface ChatThread {
  id: string;
  members: string[];
  lastMessage: string;
  lastTime?: Timestamp;
  createdAt?: Timestamp;
}

/**
 * Extensible message schema ready for future features:
 * - expiresAt?: Timestamp (disappearing messages)
 * - unlockAt?: Timestamp (time capsule messages)
 * - immutable?: boolean (messages that cannot be edited after sending)
 * - translations?: Record<string, string> (live translation cache)
 */
export type CallKind = 'voice' | 'video';

export type DirectCallStatus =
  | 'ringing'
  | 'accepted'
  | 'connected'
  | 'declined'
  | 'missed'
  | 'busy'
  | 'ended'
  | 'failed';

export type CallHistoryStatus = 'completed' | 'missed' | 'declined' | 'busy' | 'failed';

export interface CallHistoryMeta {
  callType: CallKind;
  status: CallHistoryStatus;
  durationSec: number;
  callerUid: string;
  calleeUid: string;
}

export interface DirectCall {
  id: string;
  chatId: string;
  callerUid: string;
  calleeUid: string;
  members: string[];
  callType: CallKind;
  status: DirectCallStatus;
  callerMuted: boolean;
  calleeMuted: boolean;
  callerVideo: boolean;
  calleeVideo: boolean;
  durationSec: number;
  endedByUid: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface ChatMessage {
  id: string;
  text: string;
  senderUid: string;
  time?: Timestamp;
  seenBy: string[];
  reactions: Record<string, string>;
  deleted: boolean;
  deletedFor?: string[];
  isSystem?: boolean;
  messageType?: 'text' | 'call';
  callMeta?: CallHistoryMeta;
  expiresAt?: Timestamp;
  unlockAt?: Timestamp;
  immutable?: boolean;
  translations?: Record<string, string>;
}

export interface TypingState {
  uid: string;
  isTyping: boolean;
  time?: Timestamp;
}

export interface HangoutRoom {
  id: string;
  name: string;
  icon: string;
  adminUid: string;
  members: string[];
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

/**
 * Call participant schema supporting both room voice and HD video group calls.
 */
export interface CallParticipant {
  uid: string;
  joinedAt?: Timestamp;
  muted: boolean;
  speaking: boolean;
  videoEnabled?: boolean;
  callMode?: CallKind;
}

export type GameType = 'antakshari' | 'quiz' | 'truthdare';
export type GameStatus = 'lobby' | 'active' | 'finished';

export interface GameSession {
  id: string;
  type: GameType;
  status: GameStatus;
  hostUid: string;
  players: string[];
  eliminated: string[];
  currentTurnUid: string;
  turnEndsAt: number;
  currentPrompt: string;
  currentOptions: string[];
  correctIndex: number;
  words: string[];
  questionIndex: number;
  roundAnswers: Record<string, { optionIndex: number; points: number }>;
  scores: Record<string, number>;
  loserUid: string;
  loserTask: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface PlayerWeeklyScore {
  uid: string;
  points: number;
  laughReactionsReceived: number;
  messagesSent: number;
  updatedAt?: Timestamp;
}

export interface WeeklySummary {
  weekId: string;
  championUid: string;
  funniestUid: string;
  mostActiveUid: string;
  postedAt?: Timestamp;
}

export interface CustomLoserTask {
  id: string;
  text: string;
  createdByUid: string;
  createdAt?: Timestamp;
}

export interface InAppNotification {
  id: string;
  title: string;
  body: string;
  kind: 'message' | 'friend' | 'game';
  createdAt: number;
  read: boolean;
}

export type CallPrivacyMode = 'everyone' | 'friends' | 'nobody';

export interface CallPrivacySettings {
  callPrivacy: CallPrivacyMode;
  silenceUnknownCallers: boolean;
  relayOnlyIce: boolean;
  updatedAt?: Timestamp;
}

export interface BlockedUserLink {
  blockedUid: string;
  reason: string;
  createdAt?: Timestamp;
}

export type ReportReason =
  | 'harassment'
  | 'spam_calls'
  | 'inappropriate_media'
  | 'impersonation'
  | 'other';

export type AbuseReportContext = 'direct_call' | 'group_call' | 'chat' | 'profile';

export interface AbuseReport {
  id: string;
  reporterUid: string;
  reportedUid: string;
  contextType: AbuseReportContext;
  contextId: string;
  reason: ReportReason;
  details: string;
  blockRequested: boolean;
  status: 'submitted';
  createdAt?: Timestamp;
}

export interface CallEncryptionInfo {
  dtlsVerified: boolean;
  dtlsCipher: string;
  srtpCipher: string;
  safetyCode: string;
  isRelayOnly: boolean;
  relayActive: boolean;
}

export type SharedWorldEnvironmentKind = 'world3d' | 'replace' | 'animated';

export type SharedWorldParticipantStatus = 'joined' | 'invited' | 'declined' | 'left';

export type SharedWorldSessionStatus = 'active' | 'ended';

export interface SharedWorldCameraPose {
  yaw: number;
  pitch: number;
  zoom: number;
}

export interface SharedWorldEnvironmentSelection {
  environmentKind: SharedWorldEnvironmentKind;
  world3dId: string;
  presetId: string;
  world3dCamera: SharedWorldCameraPose;
  bgBrightness: number;
  naturalLighting: number;
}

export interface SharedWorldSession extends SharedWorldEnvironmentSelection {
  id: string;
  status: SharedWorldSessionStatus;
  hostUid: string;
  pendingInviteFromUid: string;
  pendingInviteTargetUids: string[];
  participantStates: Record<string, SharedWorldParticipantStatus>;
  revision: number;
  updatedByUid: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type SharedWorldCallTarget =
  | { kind: 'direct'; id: string }
  | { kind: 'room'; id: string };

// ---------------------------------------------------------------------------
// Zapp Gaming World (Step 1 Shared Multiplayer & Voice Infrastructure)
// ---------------------------------------------------------------------------
export type GamingCategoryId =
  | 'puzzle'
  | 'adventure'
  | 'racing'
  | 'strategy'
  | 'challenge';

export type GamingRoomMode = 'private' | 'quick_match';
export type GamingRoomStatus = 'lobby' | 'playing' | 'closed';
export type GamingConnectionStatus = 'connected' | 'reconnecting' | 'offline';
export type GamingInviteStatus = 'pending' | 'accepted' | 'declined' | 'cancelled' | 'expired';
export type GamingStatePhase = 'waiting' | 'ready' | 'in_progress' | 'completed';

export interface GamingRoom {
  id: string;
  code: string;
  name: string;
  categoryId: GamingCategoryId;
  gameId: string;
  mode: GamingRoomMode;
  status: GamingRoomStatus;
  hostUid: string;
  members: string[];
  invitedUids: string[];
  maxPlayers: number;
  expiresAtMs: number;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface GamingRoomPlayer {
  uid: string;
  displayName: string;
  photoUrl: string;
  ready: boolean;
  connectionStatus: GamingConnectionStatus;
  voiceActive: boolean;
  voiceMuted: boolean;
  voiceSpeaking: boolean;
  joinedAt?: Timestamp;
  lastHeartbeatAt?: Timestamp;
}

export interface GamingRoomState {
  id: string;
  roomId: string;
  gameId: string;
  phase: GamingStatePhase;
  revision: number;
  payloadJson: string;
  updatedByUid: string;
  updatedAt?: Timestamp;
}

export interface GamingInvite {
  id: string;
  roomId: string;
  roomName: string;
  roomCode: string;
  categoryId: GamingCategoryId;
  gameId: string;
  fromUid: string;
  toUid: string;
  status: GamingInviteStatus;
  expiresAtMs: number;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

// ---------------------------------------------------------------------------
// Jigsaw Puzzle Battle (Gaming World — Puzzle Module)
// ---------------------------------------------------------------------------
export type JigsawDifficultyId = 'easy' | 'normal' | 'medium' | 'hard' | 'expert';
export type JigsawMultiplayerMode = 'battle' | 'coop';
export type JigsawMatchStatus = 'configuring' | 'playing' | 'paused' | 'completed';

export interface JigsawMatchDoc {
  matchId: string;
  roomId: string;
  mode: JigsawMultiplayerMode;
  status: JigsawMatchStatus;
  difficulty: JigsawDifficultyId;
  cols: number;
  rows: number;
  totalPieces: number;
  imageId: string;
  imageTitle: string;
  customImageDataUrl: string;
  rotationEnabled: boolean;
  seed: number;
  hostUid: string;
  playerUids: string[];
  startedAtMs: number;
  endedAtMs: number;
  winnerUid: string;
  revision: number;
  updatedByUid: string;
  updatedAt?: Timestamp;
}

export interface JigsawPlayerProgressDoc {
  uid: string;
  matchId: string;
  placedPieceIds: number[];
  placedCount: number;
  comboCount: number;
  hintsUsed: number;
  score: number;
  completed: boolean;
  completedAtMs: number;
  lastActionAt?: Timestamp;
}

export interface JigsawCoopPieceDoc {
  pieceIndex: number;
  matchId: string;
  x: number;
  y: number;
  rotation: number;
  groupId: number;
  locked: boolean;
  placedByUid: string;
  heldByUid: string;
  heldExpiresAtMs: number;
  updatedByUid: string;
  updatedAt?: Timestamp;
}

// ---------------------------------------------------------------------------
// Picture Reveal Challenge (Gaming World — Challenge Module)
// ---------------------------------------------------------------------------
export type PictureRevealDifficultyId = 'easy' | 'normal' | 'hard' | 'expert';
export type PictureRevealMultiplayerMode = 'battle' | 'coop';
export type PictureRevealMatchStatus = 'configuring' | 'playing' | 'round_summary' | 'completed';
export type PictureRevealRoundOutcome = 'none' | 'guessed' | 'exhausted';

export interface PictureRevealMatchDoc {
  matchId: string;
  roomId: string;
  mode: PictureRevealMultiplayerMode;
  status: PictureRevealMatchStatus;
  difficulty: PictureRevealDifficultyId;
  categoryFilter: string;
  multipleChoice: boolean;
  gridCols: number;
  gridRows: number;
  totalTiles: number;
  roundCount: number;
  roundIndex: number;
  roundItemIds: string[];
  revealedTiles: number[];
  turnOrder: string[];
  turnIndex: number;
  turnUid: string;
  turnHasRevealed: boolean;
  turnStartedAtMs: number;
  roundStartedAtMs: number;
  attemptsRemaining: number;
  hintsUsed: number;
  hintCategoryShown: boolean;
  hintFirstLetterShown: boolean;
  eliminatedOptionIndexes: number[];
  playerScores: Record<string, number>;
  playerTilesRevealed: Record<string, number>;
  playerCorrectCount: Record<string, number>;
  teamScore: number;
  lastRoundWinnerUid: string;
  lastRoundPoints: number;
  lastRoundOutcome: PictureRevealRoundOutcome;
  lastActionLabel: string;
  winnerUid: string;
  hostUid: string;
  revision: number;
  updatedByUid: string;
  updatedAt?: Timestamp;
}

export interface PictureRevealGuessDoc {
  id?: string;
  matchId: string;
  roundIndex: number;
  uid: string;
  displayName: string;
  guessText: string;
  isCorrect: boolean;
  revealedCount: number;
  pointsAwarded: number;
  createdAt?: Timestamp;
}



