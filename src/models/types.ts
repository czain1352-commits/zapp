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
export interface ChatMessage {
  id: string;
  text: string;
  senderUid: string;
  time?: Timestamp;
  seenBy: string[];
  reactions: Record<string, string>;
  deleted: boolean;
  isSystem?: boolean;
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
 * Extensible call participant schema ready for future video & group video calls.
 */
export interface CallParticipant {
  uid: string;
  joinedAt?: Timestamp;
  muted: boolean;
  speaking: boolean;
  videoEnabled?: boolean;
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
