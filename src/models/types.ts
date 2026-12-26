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

export type ChatMessageType = 'text' | 'call' | 'voice' | 'sticker' | 'media' | 'file';

export type ChatAttachmentKind = 'image' | 'video' | 'audio' | 'file';

export interface VoiceMessageMeta {
  mediaId: string;
  mimeType: string;
  size: number;
  durationSec: number;
  waveform: number[];
}

export interface StickerMessageMeta {
  stickerId: string;
  packId: string;
  label: string;
  isCustom?: boolean;
  imageDataUrl?: string;
}

export interface ChatAttachment {
  mediaId: string;
  kind: ChatAttachmentKind;
  fileName: string;
  mimeType: string;
  size: number;
  width?: number;
  height?: number;
  durationSec?: number;
  thumbnailDataUrl?: string;
}

export interface CustomSticker {
  id: string;
  ownerUid: string;
  label: string;
  imageDataUrl: string;
  createdAt?: Timestamp;
}

export interface ChatMediaBackupDoc {
  mediaId: string;
  ownerUid: string;
  fileName: string;
  mimeType: string;
  size: number;
  dataUrl?: string;
  storagePath?: string;
  storageBackend?: 'firebase_storage' | 'firestore_legacy';
  createdAt?: Timestamp;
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
  messageType?: ChatMessageType;
  callMeta?: CallHistoryMeta;
  voiceMeta?: VoiceMessageMeta;
  stickerMeta?: StickerMessageMeta;
  attachments?: ChatAttachment[];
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

export type UserNotificationKind =
  | 'message'
  | 'room_message'
  | 'call'
  | 'missed_call'
  | 'group_call'
  | 'friend_request'
  | 'friend_accepted'
  | 'game_invite'
  | 'shared_world'
  | 'status_reply'
  | 'status_reaction';

export type UserNotificationTargetType = 'chat' | 'room' | 'call' | 'friends' | 'gaming' | 'status';

export type NotificationSoundProfile = 'zapp_classic' | 'crystal' | 'soft_bell' | 'arcade';

export interface UserNotification {
  id: string;
  senderUid: string;
  senderName: string;
  kind: UserNotificationKind;
  title: string;
  body: string;
  tag: string;
  targetType: UserNotificationTargetType;
  targetId: string;
  read: boolean;
  createdAt?: Timestamp;
}

export interface NotificationPreferences {
  enabled: boolean;
  soundEnabled: boolean;
  vibrationEnabled: boolean;
  soundProfile: NotificationSoundProfile;
  messages: boolean;
  rooms: boolean;
  calls: boolean;
  friends: boolean;
  gaming: boolean;
}

export interface InAppNotification {
  id: string;
  title: string;
  body: string;
  kind: UserNotificationKind | 'friend' | 'game';
  senderUid?: string;
  senderName?: string;
  targetType?: UserNotificationTargetType;
  targetId?: string;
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

export type StatusType = 'photo' | 'video' | 'text' | 'gradient' | 'emoji' | 'sticker';

export type StatusPrivacyMode = 'contacts' | 'except' | 'only';

export type StatusTextStyle = 'bold' | 'italic' | 'neon' | 'serif' | 'minimal';

export type StatusStorageBackend = 'none' | 'firebase_storage' | 'firestore_inline';

export interface StatusCropConfig {
  x: number; // 0..100 focal point X percent
  y: number; // 0..100 focal point Y percent
  scale: number; // 0.5..3
}

export interface StatusPrivacySettings {
  mode: StatusPrivacyMode;
  excludedUids: string[];
  allowedUids: string[];
  updatedAt?: Timestamp;
}

export interface StatusItem {
  id: string;
  ownerUid: string;
  type: StatusType;
  caption: string;
  text: string;
  textStyle: StatusTextStyle;
  background: string;
  emojiId: string;
  stickerId: string;
  stickerLabel: string;
  overlayEmojiIds: string[];
  overlayStickerIds: string[];
  mediaStoragePath: string;
  mediaMimeType: string;
  mediaFileName: string;
  mediaSizeBytes: number;
  mediaDurationSec: number;
  inlineDataUrl: string;
  storageBackend: StatusStorageBackend;
  cropX: number;
  cropY: number;
  cropScale: number;
  privacyMode: StatusPrivacyMode;
  audienceUids: string[];
  createdAt?: Timestamp;
  expiresAt?: Timestamp;
  createdAtMs?: number;
  expiresAtMs?: number;
}

export interface StatusViewRecord {
  viewerUid: string;
  viewerName: string;
  viewerPhotoUrl: string;
  viewedAt?: Timestamp;
  viewedAtMs?: number;
}

export interface StatusInteraction {
  id: string;
  statusId: string;
  ownerUid: string;
  actorUid: string;
  actorName: string;
  kind: 'reaction' | 'reply';
  emoji: string;
  text: string;
  createdAt?: Timestamp;
  createdAtMs?: number;
}

export interface StatusAuthorGroup {
  ownerUid: string;
  author: AppUser;
  items: StatusItem[];
  isOwn: boolean;
  hasUnseen: boolean;
  unseenCount: number;
  latestCreatedAtMs: number;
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

export type AbuseReportStatus = 'submitted' | 'reviewing' | 'resolved' | 'dismissed';

export interface AbuseReport {
  id: string;
  reporterUid: string;
  reportedUid: string;
  contextType: AbuseReportContext;
  contextId: string;
  reason: ReportReason;
  details: string;
  blockRequested: boolean;
  status: AbuseReportStatus;
  resolutionNote?: string;
  reviewedByUid?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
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

// ---------------------------------------------------------------------------
// Super Admin, Analytics Studio & Audit Logging
// ---------------------------------------------------------------------------
export interface AdminAuditLog {
  id: string;
  adminUid: string;
  adminEmail: string;
  action: string;
  targetType: 'product' | 'affiliate' | 'points' | 'reward' | 'referral' | 'vr_config' | 'game_connector' | 'analytics' | 'admin' | 'report' | 'room';
  targetId: string;
  summary: string;
  createdAt?: Timestamp;
}

export type AnalyticsEventType =
  | 'session_start'
  | 'message_sent'
  | 'voice_call'
  | 'video_call'
  | 'game_session'
  | 'vr_session'
  | 'invite_sent'
  | 'reward_earned'
  | 'shop_click'
  | 'purchase_verified'
  | 'client_error';

export type AnalyticsPlatform = 'android' | 'ios' | 'windows' | 'macos' | 'linux' | 'other';

export interface AnalyticsEventDoc {
  id: string;
  actorUid: string;
  eventType: AnalyticsEventType;
  platform: AnalyticsPlatform;
  countryCode: string;
  dayKey: string;
  metaLabel: string;
  createdAt?: Timestamp;
}

// ---------------------------------------------------------------------------
// Zapp Shopping Store (Affiliate Marketplace)
// ---------------------------------------------------------------------------
export type ShopCategoryId =
  | 'mobile_accessories'
  | 'vr_headsets'
  | 'technology'
  | 'computer_accessories'
  | 'gaming_accessories'
  | 'smart_devices'
  | 'everyday'
  | 'other';

export type ShopAvailability = 'in_stock' | 'limited' | 'out_of_stock';

export interface ShopProduct {
  id: string;
  name: string;
  description: string;
  category: ShopCategoryId;
  price: number;
  currency: string;
  availability: ShopAvailability;
  deliveryInfo: string;
  imageUrl: string;
  retailerName: string;
  affiliateNetwork: string;
  affiliateUrl: string;
  subIdParam: string;
  rewardPoints: number;
  published: boolean;
  featured: boolean;
  createdByUid: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type AffiliateClickStatus = 'clicked' | 'pending_verification' | 'verified' | 'rejected';

export interface AffiliateClickRecord {
  id: string;
  userUid: string;
  productId: string;
  productName: string;
  retailerName: string;
  affiliateNetwork: string;
  subId: string;
  expectedPoints: number;
  orderReference: string;
  purchaseAmount: number;
  status: AffiliateClickStatus;
  adminNote: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface AffiliatePostbackRecord {
  id: string;
  postbackId: string;
  transactionId: string;
  network: string;
  subId: string;
  orderReference: string;
  amount: number;
  currency: string;
  rawStatus: string;
  purchaseState: 'pending' | 'approved' | 'rejected' | 'failed';
  settlementStatus:
    | 'pending_purchase'
    | 'settled'
    | 'rejected_no_reward'
    | 'duplicate'
    | 'needs_review'
    | 'failed'
    | 'ignored_test';
  clickId: string;
  userUid: string;
  productId: string;
  awardedPoints: number;
  isTest: boolean;
  failureReason: string;
  source: 'webhook_postback' | 'admin_manual';
  receivedAt?: Timestamp;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface AffiliateTransactionLock {
  id: string;
  txLockId: string;
  postbackId: string;
  transactionId: string;
  network: string;
  clickId: string;
  userUid: string;
  outcome: 'settled' | 'rejected_no_reward';
  awardedPoints: number;
  createdAt?: Timestamp;
}

export interface AffiliatePostbackLog {
  id: string;
  postbackId: string;
  transactionId: string;
  network: string;
  subId: string;
  level: 'info' | 'warn' | 'error';
  event: string;
  message: string;
  createdAt?: Timestamp;
}

// ---------------------------------------------------------------------------
// Zapp Points & Rewards
// ---------------------------------------------------------------------------
export interface PointWallet {
  uid: string;
  totalEarned: number;
  pendingPoints: number;
  approvedPoints: number;
  redeemedPoints: number;
  invitePoints: number;
  redeemedVrTrials: number;
  updatedAt?: Timestamp;
}

export type PointSourceType =
  | 'affiliate_purchase'
  | 'referral_invite'
  | 'promo'
  | 'redemption'
  | 'admin_adjustment';

export type PointTxStatus = 'pending' | 'approved' | 'redeemed' | 'rejected';

export interface PointTransaction {
  id: string;
  userUid: string;
  sourceType: PointSourceType;
  sourceId: string;
  points: number;
  invitePointsDelta: number;
  status: PointTxStatus;
  title: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type RewardCategoryId =
  | 'vr_trial'
  | 'vr_access'
  | 'premium_theme'
  | 'digital_feature'
  | 'gaming_reward'
  | 'zapp_benefit';

export interface RewardCatalogItem {
  id: string;
  title: string;
  description: string;
  category: RewardCategoryId;
  costPoints: number;
  costInvitePoints: number;
  requiresVrEnabled: boolean;
  active: boolean;
  terms: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type RewardRedemptionStatus = 'pending' | 'approved' | 'fulfilled' | 'rejected';

export interface RewardRedemption {
  id: string;
  userUid: string;
  rewardId: string;
  rewardTitle: string;
  category: RewardCategoryId;
  costPoints: number;
  costInvitePoints: number;
  status: RewardRedemptionStatus;
  adminNote: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

// ---------------------------------------------------------------------------
// Zapp Invite & Earn (Referral System)
// ---------------------------------------------------------------------------
export type ReferralStatus = 'pending' | 'verified' | 'rejected' | 'flagged';

export interface ReferralCodeClaim {
  code: string;
  uid: string;
  createdAt?: Timestamp;
}

export interface ReferralRecord {
  id: string; // equals inviteeUid to prevent duplicate referral claims
  inviterUid: string;
  inviteeUid: string;
  inviteeName: string;
  code: string;
  status: ReferralStatus;
  invitePointAwarded: boolean;
  fraudFlags: string[];
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

// ---------------------------------------------------------------------------
// Zapp VR Reality Call (Future Feature — Locked & Hidden by Default)
// ---------------------------------------------------------------------------
export type VrHeadsetTierId = 'vr_lite' | 'vr_plus' | 'vr_ultimate';

export type VrEligibilityMode =
  | 'none'
  | 'admins_only'
  | 'allowlist'
  | 'trial_or_paid'
  | 'all_users';

export interface VrPackageOption {
  id: string;
  name: string;
  tier: VrHeadsetTierId;
  priceUsd: number;
  durationDays: number;
  features: string[];
  active: boolean;
}

export interface VrRealityConfig {
  enabled: boolean;
  showComingSoonPreview: boolean;
  freeAccessEnabled: boolean;
  trialEnabled?: boolean;
  rewardAccessEnabled?: boolean;
  eligibilityMode?: VrEligibilityMode;
  allowedUids?: string[];
  trialDurationDays: number;
  invitePointsForTrial: number;
  zappPointsForTrial: number;
  enabledTiers: VrHeadsetTierId[];
  availableEnvironments: string[];
  packages: VrPackageOption[];
  paymentProviderReady: boolean;
  updatedByUid: string;
  updatedAt?: Timestamp;
}

export interface VrWorkspaceConfig {
  enabled: boolean;
  showComingSoonPreview: boolean;
  freeAccessEnabled: boolean;
  trialEnabled: boolean;
  rewardAccessEnabled: boolean;
  eligibilityMode: VrEligibilityMode;
  allowedUids: string[];
  trialDurationDays: number;
  invitePointsForWorkspace: number;
  zappPointsForWorkspace: number;
  screenSharingEnabled: boolean;
  spatialAudioEnabled: boolean;
  webXrRequired: boolean;
  maxParticipants: number;
  enabledTiers: VrHeadsetTierId[];
  availableEnvironments: string[];
  packages: VrPackageOption[];
  paymentProviderReady: boolean;
  updatedByUid: string;
  updatedAt?: Timestamp;
}

export interface VrUserAccess {
  uid: string;
  trialStatus: 'eligible' | 'active' | 'used';
  activePackageId: string;
  activePackageName: string;
  tier: VrHeadsetTierId | 'none';
  expiresAtMs: number;
  renewalStatus: 'manual_only' | 'expired' | 'none';
  purchaseHistoryCount: number;
  updatedAt?: Timestamp;
}




