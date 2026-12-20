import React, { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import {
  Gamepad2,
  MessageSquare,
  Moon,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Sun,
  Users,
  UsersRound,
  Zap,
} from 'lucide-react';
import { AmbientBackdrop } from './components/AmbientBackdrop';
import {
  NotificationBanner,
  NotificationBellButton,
  NotificationPermissionPrompt,
} from './components/NotificationCenter';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { UserAvatar } from './components/UserAvatar';
import { CALL_LIMITS } from './core/constants';
import { auth } from './core/firebase';
import { AuthScreens } from './features/auth/AuthScreens';
import { ActiveCallStrip } from './features/hangout/CallPanel';
import { IncomingCallOverlay } from './features/hangout/IncomingCallOverlay';
import { SharedWorldControllerProps } from './features/hangout/SharedWorldControls';
import type { StudioSection } from './features/personalization/PersonalizationHub';
import {
  DEFAULT_REALITY_SETTINGS,
  RealityRuntimeStats,
  RealitySettings,
} from './features/reality/realityTypes';

const RoomsView = lazy(() =>
  import('./features/rooms/RoomsView').then((m) => ({ default: m.RoomsView })),
);
const ChatView = lazy(() =>
  import('./features/chat/ChatView').then((m) => ({ default: m.ChatView })),
);
const FriendsView = lazy(() =>
  import('./features/friends/FriendsView').then((m) => ({ default: m.FriendsView })),
);
const ActiveDirectCallModal = lazy(() =>
  import('./features/hangout/ActiveDirectCallModal').then((m) => ({
    default: m.ActiveDirectCallModal,
  })),
);
const BlockReportModal = lazy(() =>
  import('./components/BlockReportModal').then((m) => ({ default: m.BlockReportModal })),
);
const GamingWorldView = lazy(() =>
  import('./features/gaming/GamingWorldView').then((m) => ({ default: m.GamingWorldView })),
);
const ZappStoreRewardsHub = lazy(() =>
  import('./features/ecosystem/ZappStoreRewardsHub').then((m) => ({ default: m.ZappStoreRewardsHub })),
);
const ZappAdminStudio = lazy(() =>
  import('./features/admin/ZappAdminStudio').then((m) => ({ default: m.ZappAdminStudio })),
);
const ProfileView = lazy(() =>
  import('./features/profile/ProfileView').then((m) => ({ default: m.ProfileView })),
);
import {
  AbuseReport,
  AbuseReportContext,
  AppUser,
  BlockedUserLink,
  CallEncryptionInfo,
  CallHistoryStatus,
  CallKind,
  CallParticipant,
  CallPrivacySettings,
  ChatThread,
  DirectCall,
  FriendLink,
  FriendRequest,
  GamingInvite,
  HangoutRoom,
  SharedWorldCallTarget,
  SharedWorldEnvironmentSelection,
  SharedWorldSession,
  UserNotification,
  VrRealityConfig,
} from './models/types';
import { subscribeCallParticipants, VoiceCallManager } from './services/callService';
import { getOrCreateDirectChat, subscribeUserChats } from './services/chatService';
import {
  evaluateCallStartEligibility,
  findFreshIncomingCall,
  findStaleDirectCalls,
  isCallTerminalStatus,
  resolveActiveDirectCallState,
  TERMINAL_CALL_STATUSES,
} from './services/callStateManager';
import {
  DirectCallController,
  initiateDirectCall,
  recordDirectCallHistory,
  subscribeDirectCallById,
  subscribeMyDirectCalls,
  updateDirectCallStatus,
} from './services/directCallService';
import {
  subscribeFriends,
  subscribeIncomingRequests,
  subscribeOutgoingRequests,
} from './services/friendService';
import { subscribeIncomingGamingInvites } from './services/gamingRoomService';
import {
  deleteUserNotification,
  dismissIncomingCallNotification,
  dispatchCrossDeviceNotification,
  getNotificationPermissionState,
  isCategoryEnabledForKind,
  loadNotificationPrefs,
  markAllNotificationsRead,
  markNotificationRead,
  registerWebPushSubscription,
  requestCallNotificationPermission,
  showIncomingCallNotification,
  showSystemNotification,
  subscribeNotificationEvents,
  subscribeUserNotifications,
  syncFcmPushToken,
  unregisterWebPushSubscription,
  wasNotificationTagHandled,
} from './services/notificationService';
import type { RealityStreamProcessor } from './services/realityStreamProcessor';
import { applyChatFontScaleToDom, loadCommSettings } from './services/commSettingsService';
import { ringtoneService } from './services/ringtoneService';
import { subscribeUserRooms } from './services/roomService';
import { CallConnectionState, VideoQualityTier } from './services/rtcConfig';
import {
  DEFAULT_CALL_PRIVACY,
  evaluateIncomingCallPolicy,
  evaluateOutgoingCallPolicy,
  saveCallPrivacySettings,
  subscribeBlockedUsers,
  subscribeCallPrivacySettings,
  subscribeMyReports,
  unblockUser,
} from './services/safetyService';
import {
  applySharedWorldToRealitySettings,
  clampSharedWorldSelection,
  invitePeersToSharedWorld,
  isUserInvitedToSharedWorld,
  isUserJoinedInSharedWorld,
  leaveSharedWorldSession,
  respondToSharedWorldInvite,
  restoreNormalRealitySettings,
  returnCallToNormalMode,
  selectionFromRealitySettings,
  shouldAutoSyncSharedWorld,
  startOrChangeSharedWorld,
  subscribeSharedWorldSession,
  updateSharedWorldEnvironmentSettings,
} from './services/sharedWorldService';
import { AdminVerifyResult, verifySuperAdminStatus } from './services/adminAuthService';
import { trackAnalyticsEvent } from './services/analyticsService';
import {
  buildOfflineFallbackProfile,
  clearCachedUserProfile,
  loadCachedUserProfile,
  saveCachedUserProfile,
} from './services/authService';
import { capturePendingReferralFromUrl } from './services/referralService';
import {
  fetchUsersMap,
  setUserPresence,
  subscribeUserProfileWithMeta,
} from './services/userService';
import { DEFAULT_VR_REALITY_CONFIG, subscribeVrRealityConfig } from './services/vrConfigService';
import { useZappTheme } from './theme/ThemeProvider';

type MainNav = 'chats' | 'rooms' | 'gaming' | 'store' | 'friends' | 'profile' | 'admin';

export default function App() {
  const { isDark, toggleDarkLight } = useZappTheme();

  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [currentUser, setCurrentUser] = useState<AppUser | null>(null);
  const currentUserUid = currentUser?.uid ?? '';
  const trackedSessionUidRef = useRef<string>('');

  const [nav, setNav] = useState<MainNav>('rooms');
  const [activeChatId, setActiveChatId] = useState<string | null>(null);
  const [activeRoomId, setActiveRoomId] = useState<string | null>(null);
  const [settingsInitialSection, setSettingsInitialSection] = useState<StudioSection | undefined>(undefined);

  const [friendLinks, setFriendLinks] = useState<FriendLink[]>([]);
  const [incomingRequests, setIncomingRequests] = useState<FriendRequest[]>([]);
  const [outgoingRequests, setOutgoingRequests] = useState<FriendRequest[]>([]);
  const [incomingGamingInvites, setIncomingGamingInvites] = useState<GamingInvite[]>([]);
  const [chats, setChats] = useState<ChatThread[]>([]);
  const [rooms, setRooms] = useState<HangoutRoom[]>([]);
  const [usersMap, setUsersMap] = useState<Record<string, AppUser>>({});
  const [adminStatus, setAdminStatus] = useState<AdminVerifyResult>({
    isAdmin: false,
    verifiedBy: 'none',
    uid: '',
    email: '',
  });
  const [vrConfig, setVrConfig] = useState<VrRealityConfig>(DEFAULT_VR_REALITY_CONFIG);

  // Cross-device notifications & mobile sound state
  const [notifications, setNotifications] = useState<UserNotification[]>([]);
  const [bannerNotification, setBannerNotification] = useState<UserNotification | null>(null);
  const [notifPermission, setNotifPermission] = useState<string>(() =>
    getNotificationPermissionState(),
  );
  const [notifPromptDismissed, setNotifPromptDismissed] = useState<boolean>(() => {
    try {
      return typeof sessionStorage !== 'undefined' && sessionStorage.getItem('zapp_notif_prompt_dismissed') === '1';
    } catch {
      return false;
    }
  });
  const notifInitializedRef = useRef(false);
  const seenNotifIdsRef = useRef<Set<string>>(new Set());
  const bannerTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activeNavRef = useRef<MainNav>(nav);
  const activeChatIdRef = useRef<string | null>(activeChatId);
  const activeRoomIdRef = useRef<string | null>(activeRoomId);
  activeNavRef.current = nav;
  activeChatIdRef.current = activeChatId;
  activeRoomIdRef.current = activeRoomId;

  // Persistent group voice & video call state
  const callManagerRef = useRef<VoiceCallManager | null>(null);
  const [activeCallRoomId, setActiveCallRoomId] = useState<string | null>(null);
  const [callParticipants, setCallParticipants] = useState<CallParticipant[]>([]);
  const [isJoiningCall, setIsJoiningCall] = useState(false);
  const [isCallMuted, setIsCallMuted] = useState(false);
  const [isCallVideoOn, setIsCallVideoOn] = useState(false);
  const [isCallSpeakerOn, setIsCallSpeakerOn] = useState(true);
  const [callFacingMode, setCallFacingMode] = useState<'user' | 'environment'>('user');
  const [localCallStream, setLocalCallStream] = useState<MediaStream | null>(null);
  const [remoteCallStreams, setRemoteCallStreams] = useState<Record<string, MediaStream>>({});
  const [micNotice, setMicNotice] = useState('');

  // 1-to-1 Direct Voice & Video Calling state
  const [directCalls, setDirectCalls] = useState<DirectCall[]>([]);
  const [activeDirectCallId, setActiveDirectCallId] = useState<string | null>(null);
  const [activeDirectCallDoc, setActiveDirectCallDoc] = useState<DirectCall | null>(null);
  const [incomingCallId, setIncomingCallId] = useState<string | null>(null);
  const directControllerRef = useRef<DirectCallController | null>(null);
  const isStartingDirectCallRef = useRef(false);
  const cleanedStaleCallIdsRef = useRef<Set<string>>(new Set());
  const activeDirectCallRef = useRef<DirectCall | null>(null);
  const activeDirectCallIdRef = useRef<string | null>(null);
  const directDurationSecRef = useRef(0);
  const [directLocalStream, setDirectLocalStream] = useState<MediaStream | null>(null);
  const [directRemoteStream, setDirectRemoteStream] = useState<MediaStream | null>(null);
  const [directConnState, setDirectConnState] = useState<CallConnectionState>('new');
  const [directQualityTier, setDirectQualityTier] = useState<VideoQualityTier>('hd');
  const [directFacingMode, setDirectFacingMode] = useState<'user' | 'environment'>('user');
  const [directMuted, setDirectMuted] = useState(false);
  const [directVideoOn, setDirectVideoOn] = useState(false);
  const [directSpeakerOn, setDirectSpeakerOn] = useState(true);
  const [directDurationSec, setDirectDurationSec] = useState(0);
  const [directStatusBanner, setDirectStatusBanner] = useState('');
  const [directEncryptionInfo, setDirectEncryptionInfo] = useState<CallEncryptionInfo | null>(null);
  const [incomingSilenced, setIncomingSilenced] = useState(false);
  const [callPrivacy, setCallPrivacy] = useState<CallPrivacySettings>(DEFAULT_CALL_PRIVACY);
  const [blockedUsers, setBlockedUsers] = useState<BlockedUserLink[]>([]);
  const [myReports, setMyReports] = useState<AbuseReport[]>([]);
  const [callBlockReportTarget, setCallBlockReportTarget] = useState<{
    uid: string;
    contextType: AbuseReportContext;
    contextId: string;
  } | null>(null);
  const [callToast, setCallToast] = useState('');
  const handledBusyCallIdsRef = useRef<Set<string>>(new Set());
  const loggedHistoryCallIdsRef = useRef<Set<string>>(new Set());
  const playedConnectedChimeIdsRef = useRef<Set<string>>(new Set());
  const seenIncomingCallIdsRef = useRef<Set<string>>(new Set());
  const rejectedIncomingIdsRef = useRef<Set<string>>(new Set());
  const callAttemptsRef = useRef<Map<string, number[]>>(new Map());
  const lastOutgoingCallRef = useRef<Map<string, number>>(new Map());
  const pendingDeepLinkCallRef = useRef<{
    callId: string;
    action: 'accept' | 'decline';
    expiresAt: number;
  } | null>(null);

  // Zapp Reality Call (Phase 1-5) processor & live state (lazy-loaded on demand)
  const realityProcessorRef = useRef<RealityStreamProcessor | null>(null);
  const realityProcessorPromiseRef = useRef<Promise<RealityStreamProcessor | null> | null>(null);
  const latestRawTrackRef = useRef<MediaStreamTrack | null>(null);
  const realityMountedRef = useRef(true);
  const [realitySettings, setRealitySettings] = useState<RealitySettings>(DEFAULT_REALITY_SETTINGS);
  const [realityStats, setRealityStats] = useState<RealityRuntimeStats>({
    status: 'idle',
    resolvedQuality: 'high',
    fps: 0,
    processMs: 0,
  });

  // Phase 5 Shared Virtual World Calling state
  const [sharedWorldSession, setSharedWorldSession] = useState<SharedWorldSession | null>(null);
  const [previousSharedWorld, setPreviousSharedWorld] =
    useState<SharedWorldEnvironmentSelection | null>(null);
  const [sharedWorldBusy, setSharedWorldBusy] = useState(false);
  const sharedWorldSessionRef = useRef<SharedWorldSession | null>(null);
  const sharedWorldTargetRef = useRef<SharedWorldCallTarget | null>(null);
  const sharedWorldSyncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const wasJoinedSharedWorldRef = useRef(false);

  const ensureRealityProcessor = useCallback((): Promise<RealityStreamProcessor | null> => {
    if (realityProcessorRef.current) {
      return Promise.resolve(realityProcessorRef.current);
    }
    if (!realityProcessorPromiseRef.current) {
      realityProcessorPromiseRef.current = import('./services/realityStreamProcessor')
        .then(({ RealityStreamProcessor: ProcessorCtor }) => {
          if (!realityMountedRef.current) {
            return null;
          }
          const inst = new ProcessorCtor({
            onOutgoingTrack: (track) => {
              if (directControllerRef.current) {
                void directControllerRef.current.setOutgoingVideoTrack(track);
              } else if (callManagerRef.current) {
                void callManagerRef.current.setOutgoingVideoTrack(track);
              }
            },
            onStats: setRealityStats,
          });
          realityProcessorRef.current = inst;
          if (latestRawTrackRef.current) {
            inst.setRawTrack(latestRawTrackRef.current);
          }
          return inst;
        })
        .catch(() => {
          realityProcessorPromiseRef.current = null;
          return null;
        });
    }
    return realityProcessorPromiseRef.current;
  }, []);

  const handleApplyRealitySettings = useCallback(
    (next: RealitySettings) => {
      setRealitySettings(next);
      if (realityProcessorRef.current) {
        void realityProcessorRef.current.setAppliedSettings(next);
      } else if (next.mode !== 'normal') {
        void ensureRealityProcessor().then((proc) => proc?.setAppliedSettings(next));
      }

      const session = sharedWorldSessionRef.current;
      const target = sharedWorldTargetRef.current;
      const uid = currentUser?.uid;
      if (!session || !target || !uid || !isUserJoinedInSharedWorld(session, uid)) {
        return;
      }

      if (next.mode === 'normal') {
        wasJoinedSharedWorldRef.current = false;
        setPreviousSharedWorld(clampSharedWorldSelection(session));
        void leaveSharedWorldSession({
          target,
          myUid: uid,
          existingSession: session,
        });
        return;
      }

      if (next.mode === 'world3d' || next.mode === 'replace' || next.mode === 'animated') {
        if (sharedWorldSyncTimerRef.current) {
          clearTimeout(sharedWorldSyncTimerRef.current);
        }
        sharedWorldSyncTimerRef.current = setTimeout(() => {
          const latestSession = sharedWorldSessionRef.current;
          const latestTarget = sharedWorldTargetRef.current;
          if (!latestSession || !latestTarget || !isUserJoinedInSharedWorld(latestSession, uid)) {
            return;
          }
          const selection = selectionFromRealitySettings(next);
          void updateSharedWorldEnvironmentSettings({
            target: latestTarget,
            myUid: uid,
            selection,
            existingSession: latestSession,
          });
        }, 220);
      }
    },
    [ensureRealityProcessor, currentUser],
  );

  const handleBindRealityPreview = useCallback(
    (canvas: HTMLCanvasElement | null, settings: RealitySettings | null) => {
      if (realityProcessorRef.current) {
        realityProcessorRef.current.setPreviewTarget(canvas, settings);
        return;
      }
      if (!canvas) return;
      void ensureRealityProcessor().then((proc) => {
        proc?.setPreviewTarget(canvas, settings);
      });
    },
    [ensureRealityProcessor],
  );

  const handleRequestVlogPermission = useCallback(async (): Promise<'granted' | 'denied'> => {
    const proc = await ensureRealityProcessor();
    if (!proc) return 'denied';
    return proc.requestVlogSensorPermission();
  }, [ensureRealityProcessor]);

  const handleResetVlogView = useCallback(() => {
    realityProcessorRef.current?.resetVlogView();
  }, []);

  useEffect(() => {
    realityMountedRef.current = true;
    return () => {
      realityMountedRef.current = false;
      if (sharedWorldSyncTimerRef.current) {
        clearTimeout(sharedWorldSyncTimerRef.current);
      }
      latestRawTrackRef.current = null;
      realityProcessorPromiseRef.current = null;
      realityProcessorRef.current?.dispose();
      realityProcessorRef.current = null;
    };
  }, []);

  const showToast = useCallback((msg: string) => {
    setCallToast(msg);
  }, []);

  useEffect(() => {
    if (!callToast) return;
    const t = setTimeout(() => setCallToast(''), 4200);
    return () => clearTimeout(t);
  }, [callToast]);

  useEffect(() => {
    capturePendingReferralFromUrl();
  }, []);

  useEffect(() => {
    if (!authReady || profileLoading) return;
    const w = window as Window & { __ZAPP_SPLASH_READY__?: () => void };
    if (typeof w.__ZAPP_SPLASH_READY__ === 'function') {
      w.__ZAPP_SPLASH_READY__();
    }
  }, [authReady, profileLoading]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (!user) {
        trackedSessionUidRef.current = '';
        clearCachedUserProfile();
        setCurrentUser(null);
        setProfileLoading(false);
        return;
      }
      const cached = loadCachedUserProfile(user.uid);
      const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
      if (cached) {
        setCurrentUser(cached);
        setUsersMap((prev) => ({ ...prev, [cached.uid]: cached }));
        setProfileLoading(false);
      } else if (isOffline) {
        const fallback = buildOfflineFallbackProfile(user);
        setCurrentUser(fallback);
        setUsersMap((prev) => ({ ...prev, [fallback.uid]: fallback }));
        setProfileLoading(false);
      } else {
        setProfileLoading(true);
      }
    });
    return unsub;
  }, []);

  useEffect(() => {
    if (!authReady || !firebaseUser) {
      setAdminStatus({ isAdmin: false, verifiedBy: 'none', uid: '', email: '' });
      setVrConfig(DEFAULT_VR_REALITY_CONFIG);
      setNav((prev) => (prev === 'admin' ? 'rooms' : prev));
      return;
    }
    let cancelled = false;
    void verifySuperAdminStatus(firebaseUser)
      .then((res) => {
        if (!cancelled) {
          setAdminStatus(res);
          if (!res.isAdmin) {
            setNav((prev) => (prev === 'admin' ? 'rooms' : prev));
          }
        }
      })
      .catch(() => {
        // Non-fatal while offline
      });
    const unsubVr = subscribeVrRealityConfig(setVrConfig);
    const unsub = subscribeUserProfileWithMeta(
      firebaseUser.uid,
      (profile, meta) => {
        if (profile) {
          saveCachedUserProfile(profile);
          setCurrentUser((prev) => {
            if (
              prev &&
              prev.uid === profile.uid &&
              prev.displayName === profile.displayName &&
              prev.username === profile.username &&
              prev.photoUrl === profile.photoUrl &&
              prev.bio === profile.bio
            ) {
              return prev;
            }
            return profile;
          });
          setUsersMap((prev) => {
            const existing = prev[profile.uid];
            if (
              existing &&
              existing.displayName === profile.displayName &&
              existing.username === profile.username &&
              existing.photoUrl === profile.photoUrl &&
              existing.bio === profile.bio
            ) {
              return prev;
            }
            return { ...prev, [profile.uid]: profile };
          });
          setProfileLoading(false);
          if (!meta.fromCache && trackedSessionUidRef.current !== profile.uid) {
            trackedSessionUidRef.current = profile.uid;
            void trackAnalyticsEvent('session_start', 'web_app');
          }
          return;
        }
        const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
        if (meta.fromCache || isOffline) {
          const cached =
            loadCachedUserProfile(firebaseUser.uid) || buildOfflineFallbackProfile(firebaseUser);
          setCurrentUser((prev) => prev || cached);
          setUsersMap((prev) => (prev[cached.uid] ? prev : { ...prev, [cached.uid]: cached }));
          setProfileLoading(false);
          return;
        }
        // Server explicitly confirmed the user has not completed profile onboarding yet
        clearCachedUserProfile();
        setCurrentUser(null);
        setProfileLoading(false);
      },
      () => {
        const cached =
          loadCachedUserProfile(firebaseUser.uid) || buildOfflineFallbackProfile(firebaseUser);
        setCurrentUser((prev) => prev || cached);
        setUsersMap((prev) => (prev[cached.uid] ? prev : { ...prev, [cached.uid]: cached }));
        setProfileLoading(false);
      },
    );
    return () => {
      cancelled = true;
      unsubVr();
      unsub();
    };
  }, [authReady, firebaseUser]);

  // Real-time online presence heartbeat & visibility tracking
  useEffect(() => {
    const uid = firebaseUser?.uid;
    if (!authReady || !uid) return;

    const publishOnline = () => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        void setUserPresence(uid, true);
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void setUserPresence(uid, true);
      } else {
        void setUserPresence(uid, false);
      }
    };

    const handlePageHide = () => {
      void setUserPresence(uid, false);
    };

    publishOnline();
    const heartbeat = setInterval(publishOnline, 60_000);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pagehide', handlePageHide);

    return () => {
      clearInterval(heartbeat);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pagehide', handlePageHide);
      if (auth.currentUser?.uid === uid) {
        void setUserPresence(uid, false);
      }
    };
  }, [authReady, firebaseUser?.uid]);

  // Core authenticated real-time subscriptions (keyed strictly by uid so profile refreshes never tear down listeners)
  useEffect(() => {
    if (!authReady || !currentUserUid) return;
    const uid = currentUserUid;
    notifInitializedRef.current = false;
    seenNotifIdsRef.current.clear();

    const unsubFriends = subscribeFriends(uid, setFriendLinks);
    const unsubIn = subscribeIncomingRequests(uid, setIncomingRequests);
    const unsubOut = subscribeOutgoingRequests(uid, setOutgoingRequests);
    const unsubChats = subscribeUserChats(uid, setChats);
    const unsubRooms = subscribeUserRooms(uid, setRooms);
    const unsubDirectCalls = subscribeMyDirectCalls(uid, setDirectCalls);
    const unsubCallPrivacy = subscribeCallPrivacySettings(uid, setCallPrivacy);
    const unsubBlocked = subscribeBlockedUsers(uid, setBlockedUsers);
    const unsubReports = subscribeMyReports(uid, setMyReports);
    const unsubGamingInvites = subscribeIncomingGamingInvites(uid, setIncomingGamingInvites);
    const unsubNotifications = subscribeUserNotifications(uid, setNotifications);

    const syncPushIfGranted = () => {
      const perm = getNotificationPermissionState();
      setNotifPermission(perm);
      if (perm === 'granted') {
        void syncFcmPushToken(uid);
      }
    };
    syncPushIfGranted();

    const onVisibilitySync = () => {
      if (document.visibilityState === 'visible') {
        syncPushIfGranted();
      }
    };
    document.addEventListener('visibilitychange', onVisibilitySync);

    return () => {
      unsubFriends();
      unsubIn();
      unsubOut();
      unsubChats();
      unsubRooms();
      unsubDirectCalls();
      unsubCallPrivacy();
      unsubBlocked();
      unsubReports();
      unsubGamingInvites();
      unsubNotifications();
      document.removeEventListener('visibilitychange', onVisibilitySync);
    };
  }, [authReady, currentUserUid]);

  // Trigger sound, vibration, in-app banner, or OS alert for newly arrived cross-device notifications
  useEffect(() => {
    if (!currentUser) return;
    if (!notifInitializedRef.current) {
      notifications.forEach((n) => seenNotifIdsRef.current.add(n.id));
      notifInitializedRef.current = true;
      return;
    }

    const newlyArrived = notifications.filter((n) => !seenNotifIdsRef.current.has(n.id) && !n.read);
    if (newlyArrived.length === 0) return;

    newlyArrived.forEach((n) => seenNotifIdsRef.current.add(n.id));
    const latest = newlyArrived[0];
    if (!latest || latest.senderUid === currentUser.uid) return;

    const prefs = loadNotificationPrefs();
    if (!isCategoryEnabledForKind(prefs, latest.kind)) return;

    const isHidden = typeof document !== 'undefined' && document.hidden;
    const isViewingSameTarget =
      !isHidden &&
      ((latest.targetType === 'chat' &&
        activeNavRef.current === 'chats' &&
        activeChatIdRef.current === latest.targetId) ||
        (latest.targetType === 'room' &&
          activeNavRef.current === 'rooms' &&
          activeRoomIdRef.current === latest.targetId));

    // Play Zapp sound & vibration unless silenced in user preferences
    if (prefs.soundEnabled) {
      ringtoneService.playNotificationSound(latest.kind, prefs.soundProfile, {
        vibrate: !isViewingSameTarget && prefs.vibrationEnabled,
      });
    } else if (prefs.vibrationEnabled && !isViewingSameTarget) {
      ringtoneService.vibratePattern([140, 70, 140]);
    }

    const commSettings = loadCommSettings();
    const isChatMsg = latest.kind === 'message' || latest.kind === 'room_message';
    const safeBody =
      isChatMsg && !commSettings.showMessagePreviewInAlerts ? 'New message' : latest.body;

    if (isHidden) {
      if (!wasNotificationTagHandled(latest.tag)) {
        void showSystemNotification({
          kind: latest.kind,
          title: latest.title,
          body: safeBody,
          tag: latest.tag,
          targetType: latest.targetType,
          targetId: latest.targetId,
        });
      }
    } else if (!isViewingSameTarget) {
      setBannerNotification({ ...latest, body: safeBody });
      if (bannerTimerRef.current) clearTimeout(bannerTimerRef.current);
      bannerTimerRef.current = setTimeout(() => {
        setBannerNotification((curr) => (curr?.id === latest.id ? null : curr));
      }, 5500);
    } else {
      // Already looking at this exact thread — mark read smoothly
      void markNotificationRead(currentUser.uid, latest.id);
    }
  }, [notifications, currentUser]);

  const handleEnableNotificationsQuick = useCallback(async () => {
    if (!currentUser) return;
    const perm = await requestCallNotificationPermission();
    setNotifPermission(perm);
    if (perm === 'granted') {
      const reg = await registerWebPushSubscription(currentUser.uid);
      void syncFcmPushToken(currentUser.uid);
      const prefs = loadNotificationPrefs();
      if (prefs.soundEnabled) {
        ringtoneService.playNotificationSound('test', prefs.soundProfile, {
          vibrate: prefs.vibrationEnabled,
          bypassThrottle: true,
        });
      }
      showToast(
        reg.ok
          ? 'Mobile notifications with sound enabled!'
          : 'Notifications enabled! Install Zapp to Home Screen for lock-screen push.',
      );
    } else if (perm === 'denied') {
      showToast('Notifications blocked in browser settings.');
    }
  }, [currentUser, showToast]);

  const handleNavigateNotificationTarget = useCallback(
    (targetType: string, targetId: string) => {
      if (targetType === 'chat') {
        if (targetId) setActiveChatId(targetId);
        setNav('chats');
      } else if (targetType === 'room') {
        if (targetId) setActiveRoomId(targetId);
        setNav('rooms');
      } else if (targetType === 'friends') {
        setNav('friends');
      } else if (targetType === 'gaming') {
        setNav('gaming');
      } else if (targetType === 'settings') {
        setSettingsInitialSection('display');
        setNav('profile');
      }
    },
    [],
  );

  const handleOpenNotificationItem = useCallback(
    (item: UserNotification) => {
      setBannerNotification(null);
      if (currentUser && !item.read) {
        void markNotificationRead(currentUser.uid, item.id);
      }
      handleNavigateNotificationTarget(item.targetType, item.targetId);
    },
    [currentUser, handleNavigateNotificationTarget],
  );

  // Resolve profiles for all UIDs referenced in friends, requests, chats, rooms, calls, gaming invites, notifications, and safety lists
  const referencedUidsKey = useMemo(() => {
    const set = new Set<string>();
    if (currentUser) set.add(currentUser.uid);
    friendLinks.forEach((f) => set.add(f.friendUid));
    incomingRequests.forEach((r) => set.add(r.fromUid));
    outgoingRequests.forEach((r) => set.add(r.toUid));
    incomingGamingInvites.forEach((inv) => set.add(inv.fromUid));
    notifications.forEach((n) => set.add(n.senderUid));
    chats.forEach((c) => c.members.forEach((m) => set.add(m)));
    rooms.forEach((r) => r.members.forEach((m) => set.add(m)));
    directCalls.forEach((dc) => dc.members.forEach((m) => set.add(m)));
    blockedUsers.forEach((b) => set.add(b.blockedUid));
    myReports.forEach((r) => set.add(r.reportedUid));
    return Array.from(set).sort().join(',');
  }, [
    currentUser,
    friendLinks,
    incomingRequests,
    outgoingRequests,
    incomingGamingInvites,
    notifications,
    chats,
    rooms,
    directCalls,
    blockedUsers,
    myReports,
  ]);

  const usersMapRef = useRef(usersMap);
  usersMapRef.current = usersMap;
  const attemptedUserFetchUidsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (!currentUserUid || !referencedUidsKey) return;
    const needed = referencedUidsKey
      .split(',')
      .filter((uid) => uid && !usersMapRef.current[uid] && !attemptedUserFetchUidsRef.current.has(uid));
    if (needed.length === 0) return;
    needed.forEach((uid) => attemptedUserFetchUidsRef.current.add(uid));
    void fetchUsersMap(needed)
      .then((fetched) => {
        if (Object.keys(fetched).length > 0) {
          setUsersMap((prev) => ({ ...prev, ...fetched }));
        }
      })
      .catch(() => {
        needed.forEach((uid) => attemptedUserFetchUidsRef.current.delete(uid));
      });
  }, [referencedUidsKey, currentUserUid]);

  const blockedUidSet = useMemo(
    () => new Set(blockedUsers.map((b) => b.blockedUid)),
    [blockedUsers],
  );

  const friendUidSet = useMemo(
    () => new Set(friendLinks.map((f) => f.friendUid)),
    [friendLinks],
  );

  useEffect(() => {
    callManagerRef.current?.updateBlockedUids(blockedUidSet);
  }, [blockedUidSet]);

  // Subscribe to call participants while connected to a room call
  useEffect(() => {
    if (!activeCallRoomId) {
      setCallParticipants([]);
      return;
    }
    return subscribeCallParticipants(activeCallRoomId, setCallParticipants);
  }, [activeCallRoomId]);

  const handleLeaveCall = useCallback(async () => {
    if (
      activeCallRoomId &&
      currentUser &&
      sharedWorldSessionRef.current?.status === 'active'
    ) {
      void leaveSharedWorldSession({
        target: { kind: 'room', id: activeCallRoomId },
        myUid: currentUser.uid,
        existingSession: sharedWorldSessionRef.current,
      }).catch(() => {});
    }
    wasJoinedSharedWorldRef.current = false;
    setSharedWorldSession(null);
    setPreviousSharedWorld(null);
    setRealitySettings((prev) => {
      if (prev.mode === 'normal') return prev;
      const normal = restoreNormalRealitySettings(prev);
      void realityProcessorRef.current?.setAppliedSettings(normal);
      return normal;
    });

    realityProcessorRef.current?.setRawTrack(null);
    if (callManagerRef.current) {
      await callManagerRef.current.leave();
      callManagerRef.current = null;
    }
    setActiveCallRoomId(null);
    setIsCallMuted(false);
    setIsCallVideoOn(false);
    setLocalCallStream(null);
    setRemoteCallStreams({});
    setMicNotice('');
  }, [activeCallRoomId, currentUser]);

  // Clean up active calls on sign out or unmount
  useEffect(() => {
    if (!currentUser) {
      if (callManagerRef.current) {
        void handleLeaveCall();
      }
      if (directControllerRef.current) {
        void directControllerRef.current.destroy();
        directControllerRef.current = null;
      }
      realityProcessorRef.current?.setRawTrack(null);
      ringtoneService.stopAll();
      void unregisterWebPushSubscription();
      setNotifications([]);
      setBannerNotification(null);
      setActiveDirectCallId(null);
      setActiveDirectCallDoc(null);
      setIncomingCallId(null);
      isStartingDirectCallRef.current = false;
    }
  }, [currentUser, handleLeaveCall]);

  // Helper to tear down direct WebRTC controller cleanly (never blocks new call starts)
  const teardownDirectController = useCallback(async () => {
    ringtoneService.stopAll();
    realityProcessorRef.current?.setRawTrack(null);
    const ctrl = directControllerRef.current;
    directControllerRef.current = null;
    setDirectLocalStream(null);
    setDirectRemoteStream(null);
    setDirectConnState('new');
    setDirectQualityTier('hd');
    setDirectDurationSec(0);
    setDirectStatusBanner('');
    setDirectEncryptionInfo(null);
    if (ctrl) {
      await ctrl.destroy().catch(() => {});
    }
  }, []);

  const cleanupDirectCallRef = useRef(teardownDirectController);
  cleanupDirectCallRef.current = teardownDirectController;

  // Subscribe directly to the active call document so collection query limits never orphan an active call
  useEffect(() => {
    if (!authReady || !currentUserUid || !activeDirectCallId) {
      setActiveDirectCallDoc(null);
      return;
    }
    return subscribeDirectCallById(activeDirectCallId, (docData) => {
      if (docData) {
        setActiveDirectCallDoc(docData);
      } else if (!isStartingDirectCallRef.current) {
        setActiveDirectCallDoc(null);
        setActiveDirectCallId((prev) => (prev === activeDirectCallId ? null : prev));
      }
    });
  }, [authReady, currentUserUid, activeDirectCallId]);

  const activeDirectCallRaw = useMemo(() => {
    if (!activeDirectCallId) return null;
    if (activeDirectCallDoc && activeDirectCallDoc.id === activeDirectCallId) {
      return activeDirectCallDoc;
    }
    return directCalls.find((c) => c.id === activeDirectCallId) || null;
  }, [activeDirectCallId, activeDirectCallDoc, directCalls]);

  const effectiveDirectCallState = useMemo(
    () =>
      resolveActiveDirectCallState({
        activeCallId: activeDirectCallId,
        activeCallDoc: activeDirectCallDoc,
        directCalls,
        hasLiveController: Boolean(directControllerRef.current?.isActive()),
        liveControllerCallId: directControllerRef.current?.isActive() ? activeDirectCallId : null,
        connState: directConnState,
      }),
    [activeDirectCallId, activeDirectCallDoc, directCalls, directConnState],
  );

  const isTrulyOnDirectCall = effectiveDirectCallState.isTrulyActive;

  const activeDirectCall = useMemo(
    () => (effectiveDirectCallState.isTrulyActive ? effectiveDirectCallState.activeCall : null),
    [effectiveDirectCallState],
  );

  activeDirectCallRef.current = activeDirectCall;
  activeDirectCallIdRef.current = activeDirectCallId;
  directDurationSecRef.current = directDurationSec;

  const incomingCall = useMemo(
    () => directCalls.find((c) => c.id === incomingCallId) || null,
    [directCalls, incomingCallId],
  );

  // Auto-reset any stale or ghost activeDirectCallId so the Call button never gets stuck
  useEffect(() => {
    if (!activeDirectCallId || isStartingDirectCallRef.current) return;
    if (!effectiveDirectCallState.needsReset) return;
    const staleDoc = activeDirectCallRaw;
    setActiveDirectCallId(null);
    setActiveDirectCallDoc(null);
    void cleanupDirectCallRef.current();
    if (staleDoc && currentUser && !isCallTerminalStatus(staleDoc.status)) {
      const nextStatus = staleDoc.status === 'ringing' ? 'missed' : 'ended';
      void updateDirectCallStatus(staleDoc.id, {
        status: nextStatus,
        endedByUid: currentUser.uid,
      }).catch(() => {});
    }
  }, [activeDirectCallId, effectiveDirectCallState.needsReset, activeDirectCallRaw, currentUser]);

  // Periodically sweep stale non-terminal Firestore call documents (abandoned tabs / dropped networks)
  useEffect(() => {
    if (!currentUser) return;
    const sweepStale = () => {
      const live = Boolean(directControllerRef.current?.isActive());
      const stale = findStaleDirectCalls(
        directCalls,
        currentUser.uid,
        live ? activeDirectCallIdRef.current : null,
        live,
        Date.now(),
      );
      for (const { call, nextStatus } of stale) {
        if (cleanedStaleCallIdsRef.current.has(call.id)) continue;
        cleanedStaleCallIdsRef.current.add(call.id);
        void updateDirectCallStatus(call.id, {
          status: nextStatus,
          endedByUid: currentUser.uid,
        }).catch(() => {});
      }
    };
    sweepStale();
    const hasNonTerminal = directCalls.some((c) => !isCallTerminalStatus(c.status));
    if (!hasNonTerminal) return;
    const timer = setInterval(sweepStale, 15_000);
    return () => clearInterval(timer);
  }, [currentUser, directCalls]);

  // Best-effort cleanup if the browser tab is closed mid-call
  useEffect(() => {
    if (!currentUser) return;
    const handleBeforeLeave = () => {
      const active = activeDirectCallRef.current;
      if (active && !isCallTerminalStatus(active.status)) {
        const nextStatus = active.status === 'ringing' ? 'missed' : 'ended';
        void updateDirectCallStatus(active.id, {
          status: nextStatus,
          durationSec: directDurationSecRef.current,
          endedByUid: currentUser.uid,
        }).catch(() => {});
      }
    };
    window.addEventListener('pagehide', handleBeforeLeave);
    return () => window.removeEventListener('pagehide', handleBeforeLeave);
  }, [currentUser]);

  const activeSharedTarget: SharedWorldCallTarget | null = useMemo(() => {
    if (
      activeDirectCall &&
      !TERMINAL_CALL_STATUSES.has(activeDirectCall.status)
    ) {
      return { kind: 'direct', id: activeDirectCall.id };
    }
    if (activeCallRoomId) {
      return { kind: 'room', id: activeCallRoomId };
    }
    return null;
  }, [activeDirectCallId, activeDirectCall, activeCallRoomId]);

  useEffect(() => {
    sharedWorldSessionRef.current = sharedWorldSession;
  }, [sharedWorldSession]);

  useEffect(() => {
    sharedWorldTargetRef.current = activeSharedTarget;
  }, [activeSharedTarget]);

  // Real-time Firestore listener for the active 1-to-1 or Group Call Shared World
  useEffect(() => {
    if (!authReady || !currentUserUid || !activeSharedTarget) {
      setSharedWorldSession(null);
      wasJoinedSharedWorldRef.current = false;
      return;
    }
    return subscribeSharedWorldSession(activeSharedTarget, setSharedWorldSession);
  }, [authReady, currentUserUid, activeSharedTarget]);

  // Auto-sync joined participant's RealityStreamProcessor with Shared World updates
  useEffect(() => {
    if (!currentUser) return;
    const joined = isUserJoinedInSharedWorld(sharedWorldSession, currentUser.uid);
    if (joined && sharedWorldSession) {
      wasJoinedSharedWorldRef.current = true;
      setPreviousSharedWorld(clampSharedWorldSelection(sharedWorldSession));
      if (shouldAutoSyncSharedWorld(sharedWorldSession, currentUser.uid, realitySettings)) {
        const synced = applySharedWorldToRealitySettings(sharedWorldSession, realitySettings);
        setRealitySettings(synced);
        void ensureRealityProcessor().then((proc) => proc?.setAppliedSettings(synced));
      }
    } else if (wasJoinedSharedWorldRef.current) {
      wasJoinedSharedWorldRef.current = false;
      setRealitySettings((prev) => {
        if (prev.mode === 'normal') return prev;
        const reverted = restoreNormalRealitySettings(prev);
        void realityProcessorRef.current?.setAppliedSettings(reverted);
        return reverted;
      });
      if (sharedWorldSession?.status === 'ended') {
        showToast('Shared world ended · returned to normal call.');
      }
    }
  }, [sharedWorldSession, currentUser, realitySettings, ensureRealityProcessor, showToast]);

  // Incoming call detector, unknown caller protection & accurate busy guard
  useEffect(() => {
    if (!currentUser) return;
    const now = Date.now();
    const ringingForMe = findFreshIncomingCall(directCalls, currentUser.uid, now);

    if (ringingForMe) {
      const isNewIncoming = !seenIncomingCallIdsRef.current.has(ringingForMe.id);
      if (isNewIncoming) {
        seenIncomingCallIdsRef.current.add(ringingForMe.id);
        const evalResult = evaluateIncomingCallPolicy({
          callerUid: ringingForMe.callerUid,
          calleeUid: currentUser.uid,
          privacy: callPrivacy,
          blockedUids: blockedUidSet,
          friendUids: friendUidSet,
          recentAttemptTimestamps: callAttemptsRef.current.get(ringingForMe.callerUid),
          nowMs: now,
        });
        callAttemptsRef.current.set(ringingForMe.callerUid, evalResult.nextHistory);

        if (!evalResult.allowed) {
          rejectedIncomingIdsRef.current.add(ringingForMe.id);
          void updateDirectCallStatus(ringingForMe.id, {
            status: 'declined',
            endedByUid: currentUser.uid,
          });
          return;
        }
        setIncomingSilenced(evalResult.silenced);
      } else if (rejectedIncomingIdsRef.current.has(ringingForMe.id)) {
        return;
      }

      if (isTrulyOnDirectCall && activeDirectCall?.id !== ringingForMe.id) {
        if (!handledBusyCallIdsRef.current.has(ringingForMe.id)) {
          handledBusyCallIdsRef.current.add(ringingForMe.id);
          void updateDirectCallStatus(ringingForMe.id, {
            status: 'busy',
            endedByUid: currentUser.uid,
          });
        }
      } else if (!isTrulyOnDirectCall && incomingCallId !== ringingForMe.id) {
        setIncomingCallId(ringingForMe.id);
        const callerName = usersMap[ringingForMe.callerUid]?.displayName || 'Friend';
        const isSilenced =
          !friendUidSet.has(ringingForMe.callerUid) && callPrivacy.silenceUnknownCallers;
        const notifPrefs = loadNotificationPrefs();
        if (!isSilenced && isCategoryEnabledForKind(notifPrefs, 'call')) {
          if (notifPrefs.soundEnabled) {
            ringtoneService.startIncomingRingtone(notifPrefs.vibrationEnabled);
          } else if (notifPrefs.vibrationEnabled) {
            ringtoneService.vibratePattern([300, 140, 300]);
          }
          if (typeof document !== 'undefined' && document.hidden) {
            void showIncomingCallNotification({
              callId: ringingForMe.id,
              callerName,
              callType: ringingForMe.callType,
            });
          }
        }
      }
    } else if (incomingCallId) {
      // Caller cancelled or call timed out while ringing
      ringtoneService.stopAll();
      void dismissIncomingCallNotification(incomingCallId);
      setIncomingCallId(null);
      setIncomingSilenced(false);
    }
  }, [
    currentUser,
    directCalls,
    isTrulyOnDirectCall,
    activeDirectCall,
    incomingCallId,
    usersMap,
    callPrivacy,
    blockedUidSet,
    friendUidSet,
  ]);

  // Active direct call lifecycle & status sync (observes raw doc so terminal transitions always trigger cleanup)
  useEffect(() => {
    if (!activeDirectCallRaw || !currentUser) return;

    const isCaller = activeDirectCallRaw.callerUid === currentUser.uid;

    if (
      activeDirectCallRaw.status === 'accepted' &&
      isCaller &&
      !playedConnectedChimeIdsRef.current.has(activeDirectCallRaw.id)
    ) {
      playedConnectedChimeIdsRef.current.add(activeDirectCallRaw.id);
      ringtoneService.playConnectedChime();
    }

    if (activeDirectCallRaw.status === 'accepted' && directConnState === 'connected') {
      void updateDirectCallStatus(activeDirectCallRaw.id, { status: 'connected' });
    }

    if (TERMINAL_CALL_STATUSES.has(activeDirectCallRaw.status)) {
      const finalStatus = activeDirectCallRaw.status;
      if (finalStatus === 'busy') {
        ringtoneService.playBusyTone();
        showToast('User is busy on another call.');
      } else if (finalStatus === 'declined') {
        ringtoneService.playEndedChime();
        showToast('Call was declined.');
      } else if (finalStatus === 'missed') {
        ringtoneService.playEndedChime();
        showToast('No answer.');
      } else if (finalStatus === 'failed') {
        ringtoneService.playEndedChime();
        showToast('Call disconnected due to network issue.');
      } else {
        ringtoneService.playEndedChime();
        if (activeDirectCallRaw.durationSec > 0) {
          const m = Math.floor(activeDirectCallRaw.durationSec / 60);
          const s = activeDirectCallRaw.durationSec % 60;
          showToast(`Call ended · ${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`);
        } else {
          showToast('Call ended.');
        }
      }

      // Ensure call history is logged once if caller ended/timed out or callee received missed/declined
      if (!loggedHistoryCallIdsRef.current.has(activeDirectCallRaw.id) && isCaller) {
        loggedHistoryCallIdsRef.current.add(activeDirectCallRaw.id);
        const historyStatus: CallHistoryStatus =
          finalStatus === 'ended'
            ? activeDirectCallRaw.durationSec > 0
              ? 'completed'
              : 'missed'
            : (finalStatus as CallHistoryStatus);
        void recordDirectCallHistory({
          callId: activeDirectCallRaw.id,
          chatId: activeDirectCallRaw.chatId,
          senderUid: currentUser.uid,
          meta: {
            callType: activeDirectCallRaw.callType,
            status: historyStatus,
            durationSec: activeDirectCallRaw.durationSec,
            callerUid: activeDirectCallRaw.callerUid,
            calleeUid: activeDirectCallRaw.calleeUid,
          },
        });
      }

      void dismissIncomingCallNotification(activeDirectCallRaw.id);
      // Clear call ID immediately so user can place a new call without race conditions
      setActiveDirectCallId(null);
      setActiveDirectCallDoc(null);
      void cleanupDirectCallRef.current();
    }
  }, [activeDirectCallRaw, currentUser, directConnState, showToast]);

  // Auto-end call if WebRTC permanently fails after reconnect grace window
  useEffect(() => {
    if (directConnState !== 'failed' || !activeDirectCall || !currentUser) return;
    const callToFail = activeDirectCall;
    const duration = directDurationSecRef.current;
    setActiveDirectCallId(null);
    setActiveDirectCallDoc(null);
    showToast('Call disconnected due to network issue.');
    void updateDirectCallStatus(callToFail.id, {
      status: 'failed',
      durationSec: duration,
      endedByUid: currentUser.uid,
    }).catch(() => {});
    void cleanupDirectCallRef.current();
  }, [directConnState, activeDirectCall, currentUser, showToast]);

  const activeDirectCallIdForTimers = activeDirectCall?.id ?? null;
  const activeDirectCallStatusForTimers = activeDirectCall?.status ?? null;
  const activeDirectCallCallerForTimers = activeDirectCall?.callerUid ?? null;

  // Call timer while connected
  useEffect(() => {
    if (!activeDirectCallIdForTimers) return;
    const isLive =
      activeDirectCallStatusForTimers === 'connected' || directConnState === 'connected';
    if (!isLive) return;
    const timer = setInterval(() => {
      setDirectDurationSec((d) => d + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [activeDirectCallIdForTimers, activeDirectCallStatusForTimers, directConnState]);

  // Outgoing ring timeout -> mark Missed
  useEffect(() => {
    if (!activeDirectCallIdForTimers || !currentUser) return;
    if (
      activeDirectCallStatusForTimers !== 'ringing' ||
      activeDirectCallCallerForTimers !== currentUser.uid
    ) {
      return;
    }

    ringtoneService.startOutgoingRingback();

    const timeout = setTimeout(() => {
      const timedOutCall = activeDirectCallRef.current;
      if (!timedOutCall || timedOutCall.id !== activeDirectCallIdForTimers) return;
      setActiveDirectCallId(null);
      setActiveDirectCallDoc(null);
      void updateDirectCallStatus(timedOutCall.id, {
        status: 'missed',
        endedByUid: currentUser.uid,
      }).catch(() => {});
      if (!loggedHistoryCallIdsRef.current.has(timedOutCall.id)) {
        loggedHistoryCallIdsRef.current.add(timedOutCall.id);
        void recordDirectCallHistory({
          callId: timedOutCall.id,
          chatId: timedOutCall.chatId,
          senderUid: currentUser.uid,
          meta: {
            callType: timedOutCall.callType,
            status: 'missed',
            durationSec: 0,
            callerUid: timedOutCall.callerUid,
            calleeUid: timedOutCall.calleeUid,
          },
        });
      }
      void dispatchCrossDeviceNotification({
        recipientUids: [timedOutCall.calleeUid],
        senderUid: currentUser.uid,
        senderName: currentUser.displayName,
        kind: 'missed_call',
        title: `Missed ${timedOutCall.callType === 'video' ? 'Video' : 'Voice'} Call`,
        body: `You missed a call from ${currentUser.displayName}`,
        targetType: 'chat',
        targetId: timedOutCall.chatId,
        tag: `zapp-missed-${timedOutCall.id}`,
      });
      ringtoneService.playEndedChime();
      showToast('No answer.');
      void cleanupDirectCallRef.current();
    }, loadCommSettings().ringTimeoutSec * 1000);

    return () => clearTimeout(timeout);
  }, [
    activeDirectCallIdForTimers,
    activeDirectCallStatusForTimers,
    activeDirectCallCallerForTimers,
    currentUser,
    showToast,
  ]);

  useEffect(() => {
    applyChatFontScaleToDom(loadCommSettings().chatFontScale);
  }, []);

  const startDirectController = useCallback(
    async (call: DirectCall, isCaller: boolean) => {
      if (!currentUser) return;
      await teardownDirectController();
      const comm = loadCommSettings();
      const peerUid = isCaller ? call.calleeUid : call.callerUid;
      // Strict camera privacy: callee's camera ALWAYS stays OFF until user explicitly turns it on
      const startWithVideo =
        isCaller && call.callType === 'video' && comm.startVideoWithCameraOn;
      setDirectMuted(comm.startCallsMuted);
      setDirectVideoOn(startWithVideo);
      setDirectSpeakerOn(true);
      setDirectFacingMode('user');
      setDirectDurationSec(0);
      setDirectStatusBanner('');

      const ctrl = new DirectCallController({
        callId: call.id,
        myUid: currentUser.uid,
        peerUid,
        isCaller,
        callType: call.callType,
        startWithVideo,
        relayOnly: callPrivacy.relayOnlyIce,
        callbacks: {
          onLocalStream: setDirectLocalStream,
          onRemoteStream: setDirectRemoteStream,
          onRawVideoTrackChange: (track) => {
            latestRawTrackRef.current = track;
            realityProcessorRef.current?.setRawTrack(track);
          },
          onConnectionState: (st) => {
            setDirectConnState(st);
            if (st === 'reconnecting') {
              setDirectStatusBanner('Network weak — reconnecting call...');
            } else if (st === 'connected') {
              setDirectStatusBanner('');
            }
          },
          onQualityChange: setDirectQualityTier,
          onEncryptionInfo: setDirectEncryptionInfo,
          onPermissionRevoked: (kind) => {
            if (kind === 'mic') {
              setDirectMuted(true);
              void updateDirectCallStatus(
                call.id,
                isCaller ? { callerMuted: true } : { calleeMuted: true },
              );
            } else {
              setDirectVideoOn(false);
              void updateDirectCallStatus(
                call.id,
                isCaller ? { callerVideo: false } : { calleeVideo: false },
              );
            }
          },
          onError: setDirectStatusBanner,
        },
      });
      directControllerRef.current = ctrl;
      const perms = await ctrl.start();
      if (!perms.micGranted || comm.startCallsMuted) {
        if (comm.startCallsMuted && perms.micGranted) {
          ctrl.setMuted(true);
        }
        setDirectMuted(true);
        void updateDirectCallStatus(
          call.id,
          isCaller ? { callerMuted: true } : { calleeMuted: true },
        );
      }
      if (startWithVideo && !perms.camGranted) {
        setDirectVideoOn(false);
        void updateDirectCallStatus(
          call.id,
          isCaller ? { callerVideo: false } : { calleeVideo: false },
        );
      }
    },
    [currentUser, teardownDirectController, callPrivacy.relayOnlyIce],
  );

  const handleStartDirectCall = useCallback(
    async (chatId: string, friendUid: string, callType: CallKind) => {
      if (!currentUser) return;
      const hasLiveController = Boolean(directControllerRef.current?.isActive());
      const eligibility = evaluateCallStartEligibility({
        activeCallId: activeDirectCallIdRef.current,
        activeCallDoc: activeDirectCallDoc,
        directCalls,
        hasLiveController,
        liveControllerCallId: hasLiveController ? activeDirectCallIdRef.current : null,
        connState: directConnState,
        isStartingCall: isStartingDirectCallRef.current,
        nowMs: Date.now(),
      });

      if (!eligibility.allowed) {
        if (eligibility.reason) {
          showToast(eligibility.reason);
        }
        return;
      }

      if (eligibility.shouldResetStale) {
        const staleDoc = activeDirectCallRaw;
        setActiveDirectCallId(null);
        setActiveDirectCallDoc(null);
        await teardownDirectController();
        if (staleDoc && !isCallTerminalStatus(staleDoc.status)) {
          void updateDirectCallStatus(staleDoc.id, {
            status: staleDoc.status === 'ringing' ? 'missed' : 'ended',
            endedByUid: currentUser.uid,
          }).catch(() => {});
        }
      }

      const outCheck = evaluateOutgoingCallPolicy({
        callerUid: currentUser.uid,
        calleeUid: friendUid,
        blockedUids: blockedUidSet,
        lastAttemptMs: lastOutgoingCallRef.current.get(friendUid),
      });
      if (!outCheck.allowed) {
        showToast(outCheck.reason || 'Call not permitted.');
        return;
      }

      isStartingDirectCallRef.current = true;
      let createdCall: DirectCall | null = null;
      try {
        if (activeCallRoomId) {
          await handleLeaveCall();
        }
        lastOutgoingCallRef.current.set(friendUid, Date.now());
        createdCall = await initiateDirectCall({
          chatId,
          callerUid: currentUser.uid,
          calleeUid: friendUid,
          callType,
        });
        setActiveDirectCallDoc(createdCall);
        setActiveDirectCallId(createdCall.id);
        void trackAnalyticsEvent(callType === 'video' ? 'video_call' : 'voice_call', 'direct');

        void dispatchCrossDeviceNotification({
          recipientUids: [friendUid],
          senderUid: currentUser.uid,
          senderName: currentUser.displayName,
          kind: 'call',
          title: `Incoming ${callType === 'video' ? 'Video Call' : 'Voice Call'}`,
          body: `${currentUser.displayName} is calling you on Zapp`,
          targetType: 'call',
          targetId: createdCall.id,
          callId: createdCall.id,
          callType,
          tag: `zapp-call-${createdCall.id}`,
          skipFirestoreInbox: true,
        });

        await startDirectController(createdCall, true);
      } catch (err) {
        if (createdCall) {
          setActiveDirectCallId(null);
          setActiveDirectCallDoc(null);
          await teardownDirectController();
          void updateDirectCallStatus(createdCall.id, {
            status: 'failed',
            endedByUid: currentUser.uid,
          }).catch(() => {});
          showToast('Could not connect call audio/video. Please try again.');
        } else {
          const code = (err as { code?: string })?.code || '';
          if (code === 'permission-denied') {
            showToast('Call blocked by recipient privacy settings.');
          } else {
            showToast('Unable to start call right now. Please try again.');
          }
        }
      } finally {
        isStartingDirectCallRef.current = false;
      }
    },
    [
      currentUser,
      activeDirectCallDoc,
      activeDirectCallRaw,
      directCalls,
      directConnState,
      activeCallRoomId,
      blockedUidSet,
      handleLeaveCall,
      startDirectController,
      teardownDirectController,
      showToast,
    ],
  );

  const handleAcceptIncomingCall = useCallback(
    async (call: DirectCall) => {
      if (!currentUser || isStartingDirectCallRef.current) return;
      isStartingDirectCallRef.current = true;
      ringtoneService.playConnectedChime();
      void dismissIncomingCallNotification(call.id);
      setIncomingCallId(null);
      try {
        if (activeCallRoomId) {
          await handleLeaveCall();
        }
        await updateDirectCallStatus(call.id, { status: 'accepted' });
        setActiveDirectCallDoc({ ...call, status: 'accepted' });
        setActiveDirectCallId(call.id);
        await startDirectController(call, false);
      } catch {
        setActiveDirectCallId(null);
        setActiveDirectCallDoc(null);
        await teardownDirectController();
        void updateDirectCallStatus(call.id, {
          status: 'failed',
          endedByUid: currentUser.uid,
        }).catch(() => {});
        showToast('Could not answer call. Please try again.');
      } finally {
        isStartingDirectCallRef.current = false;
      }
    },
    [currentUser, activeCallRoomId, handleLeaveCall, startDirectController, teardownDirectController, showToast],
  );

  const handleDeclineIncomingCall = useCallback(
    async (call: DirectCall) => {
      if (!currentUser) return;
      ringtoneService.playEndedChime();
      void dismissIncomingCallNotification(call.id);
      setIncomingCallId(null);
      await updateDirectCallStatus(call.id, {
        status: 'declined',
        endedByUid: currentUser.uid,
      }).catch(() => {});
    },
    [currentUser],
  );

  const handleEndDirectCall = useCallback(async () => {
    const callToEnd = activeDirectCall || activeDirectCallRaw;
    const duration = directDurationSecRef.current;

    // Immediately release local call UI & state so a new call can start right away
    setActiveDirectCallId(null);
    setActiveDirectCallDoc(null);
    ringtoneService.playEndedChime();

    if (!callToEnd || !currentUser) {
      await teardownDirectController();
      return;
    }

    const isCaller = callToEnd.callerUid === currentUser.uid;
    const stillRinging = callToEnd.status === 'ringing';
    const nextStatus = isCaller && stillRinging ? 'missed' : 'ended';
    const historyStatus: CallHistoryStatus =
      nextStatus === 'missed'
        ? 'missed'
        : duration > 0
          ? 'completed'
          : 'missed';

    if (!loggedHistoryCallIdsRef.current.has(callToEnd.id)) {
      loggedHistoryCallIdsRef.current.add(callToEnd.id);
      void recordDirectCallHistory({
        callId: callToEnd.id,
        chatId: callToEnd.chatId,
        senderUid: currentUser.uid,
        meta: {
          callType: callToEnd.callType,
          status: historyStatus,
          durationSec: duration,
          callerUid: callToEnd.callerUid,
          calleeUid: callToEnd.calleeUid,
        },
      });
    }

    if (sharedWorldSessionRef.current?.status === 'active') {
      void returnCallToNormalMode({
        target: { kind: 'direct', id: callToEnd.id },
        myUid: currentUser.uid,
        existingSession: sharedWorldSessionRef.current,
      }).catch(() => {});
    }
    wasJoinedSharedWorldRef.current = false;
    setSharedWorldSession(null);
    setPreviousSharedWorld(null);
    setRealitySettings((prev) => {
      if (prev.mode === 'normal') return prev;
      const normal = restoreNormalRealitySettings(prev);
      void realityProcessorRef.current?.setAppliedSettings(normal);
      return normal;
    });

    if (!isCallTerminalStatus(callToEnd.status)) {
      void updateDirectCallStatus(callToEnd.id, {
        status: nextStatus,
        durationSec: duration,
        endedByUid: currentUser.uid,
      }).catch(() => {});
    }
    if (nextStatus === 'missed') {
      void dispatchCrossDeviceNotification({
        recipientUids: [callToEnd.calleeUid],
        senderUid: currentUser.uid,
        senderName: currentUser.displayName,
        kind: 'missed_call',
        title: `Missed ${callToEnd.callType === 'video' ? 'Video' : 'Voice'} Call`,
        body: `You missed a call from ${currentUser.displayName}`,
        targetType: 'chat',
        targetId: callToEnd.chatId,
        tag: `zapp-missed-${callToEnd.id}`,
      });
    }
    await teardownDirectController();
  }, [activeDirectCall, activeDirectCallRaw, currentUser, teardownDirectController]);

  // Listen to Service Worker notification clicks, OS shade call actions & foreground pushes
  useEffect(() => {
    if (!currentUser) return;
    const unsub = subscribeNotificationEvents({
      onAction: (evt) => {
        if (evt.callId && (evt.action === 'accept' || evt.action === 'decline')) {
          const target = directCalls.find((c) => c.id === evt.callId);
          if (target && target.status === 'ringing') {
            if (evt.action === 'accept') void handleAcceptIncomingCall(target);
            else void handleDeclineIncomingCall(target);
          }
          return;
        }
        handleNavigateNotificationTarget(evt.targetType, evt.targetId);
      },
      onPushReceived: (payload) => {
        const prefs = loadNotificationPrefs();
        if (
          typeof document !== 'undefined' &&
          !document.hidden &&
          isCategoryEnabledForKind(prefs, payload.kind) &&
          prefs.soundEnabled &&
          payload.kind !== 'call'
        ) {
          ringtoneService.playNotificationSound(payload.kind, prefs.soundProfile, {
            vibrate: prefs.vibrationEnabled,
          });
        }
      },
    });
    return unsub;
  }, [
    currentUser,
    directCalls,
    handleAcceptIncomingCall,
    handleDeclineIncomingCall,
    handleNavigateNotificationTarget,
  ]);

  // Parse deep-link query parameters once on launch (stash callAction until directCalls hydrates)
  useEffect(() => {
    if (!currentUser || typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const notifNav = params.get('notifNav');
    const targetId = params.get('targetId') || '';
    const callId = params.get('callId');
    const callAction = params.get('callAction');
    if (!notifNav && !callId) return;

    if (notifNav) {
      handleNavigateNotificationTarget(notifNav, targetId);
    }
    if (callId && (callAction === 'accept' || callAction === 'decline')) {
      pendingDeepLinkCallRef.current = {
        callId,
        action: callAction,
        expiresAt: Date.now() + 20_000,
      };
    }

    // Clean query string without reloading
    try {
      const cleanUrl = `${window.location.pathname}${window.location.hash}`;
      window.history.replaceState({}, '', cleanUrl);
    } catch {
      // Ignore history restriction
    }
  }, [currentUser, handleNavigateNotificationTarget]);

  // Execute stashed deep-link call accept/decline as soon as directCalls arrives
  useEffect(() => {
    const pending = pendingDeepLinkCallRef.current;
    if (!currentUser || !pending) return;
    if (Date.now() > pending.expiresAt) {
      pendingDeepLinkCallRef.current = null;
      return;
    }
    const target = directCalls.find((c) => c.id === pending.callId);
    if (!target) return;
    pendingDeepLinkCallRef.current = null;
    if (target.status === 'ringing') {
      if (pending.action === 'accept') void handleAcceptIncomingCall(target);
      else void handleDeclineIncomingCall(target);
    }
  }, [currentUser, directCalls, handleAcceptIncomingCall, handleDeclineIncomingCall]);

  // Group Hangout Call handlers
  const handleJoinCall = async (roomId: string, options?: { video?: boolean }) => {
    if (!currentUser || isJoiningCall) return;
    if (isTrulyOnDirectCall) {
      showToast('End your current direct call before joining a room call.');
      return;
    }
    setIsJoiningCall(true);
    setMicNotice('');
    try {
      if (callManagerRef.current) {
        await callManagerRef.current.leave();
      }
      const manager = new VoiceCallManager(
        roomId,
        currentUser.uid,
        {
          onLocalStream: setLocalCallStream,
          onRemoteStreams: setRemoteCallStreams,
          onRawVideoTrackChange: (track) => {
            latestRawTrackRef.current = track;
            realityProcessorRef.current?.setRawTrack(track);
          },
          onUnauthorized: (reason) => {
            showToast(reason);
            void handleLeaveCall();
          },
          onError: setMicNotice,
        },
        {
          relayOnly: callPrivacy.relayOnlyIce,
          blockedUids: blockedUidSet,
        },
      );
      callManagerRef.current = manager;
      const res = await manager.join({ video: Boolean(options?.video) });
      if (res.unauthorized) {
        callManagerRef.current = null;
        setMicNotice('Only authorized group members can join this group call.');
        showToast('Access denied: group members only.');
        return;
      }
      if (res.limitReached) {
        callManagerRef.current = null;
        setMicNotice(
          `Group call limit reached (${CALL_LIMITS.MAX_GROUP_CALL_PARTICIPANTS} participants max).`,
        );
        return;
      }
      const comm = loadCommSettings();
      if (comm.startCallsMuted && res.micGranted) {
        await manager.setMuted(true);
      }
      setActiveCallRoomId(roomId);
      void trackAnalyticsEvent(options?.video ? 'video_call' : 'voice_call', 'room');
      setIsCallMuted(!res.micGranted || comm.startCallsMuted);
      setIsCallVideoOn(Boolean(options?.video && res.camGranted));
      setIsCallSpeakerOn(true);
      setCallFacingMode('user');
      const targetRoom = rooms.find((r) => r.id === roomId);
      if (targetRoom) {
        const otherMembers = targetRoom.members.filter((m) => m !== currentUser.uid);
        if (otherMembers.length > 0) {
          void dispatchCrossDeviceNotification({
            recipientUids: otherMembers,
            senderUid: currentUser.uid,
            senderName: currentUser.displayName,
            kind: 'group_call',
            title: `${targetRoom.name} · Group Call`,
            body: `${currentUser.displayName} started a ${options?.video ? 'video' : 'voice'} call`,
            targetType: 'room',
            targetId: roomId,
            tag: `zapp-gcall-${roomId}-${Date.now().toString(36)}`,
          });
        }
      }
      if (!res.micGranted) {
        setMicNotice('Microphone access was blocked — joined in listen-only muted mode.');
      }
    } finally {
      setIsJoiningCall(false);
    }
  };

  const handleToggleCallMute = async () => {
    if (!callManagerRef.current) return;
    const nextMuted = !isCallMuted;
    const actualMuted = await callManagerRef.current.setMuted(nextMuted);
    setIsCallMuted(actualMuted);
  };

  const handleToggleCallVideo = async () => {
    if (!callManagerRef.current) return;
    const next = !isCallVideoOn;
    const applied = await callManagerRef.current.setVideoEnabled(next);
    setIsCallVideoOn(applied);
  };

  const handleSwitchCallCamera = async () => {
    if (!callManagerRef.current) return;
    const nextFacing = await callManagerRef.current.switchCamera();
    setCallFacingMode(nextFacing);
  };

  const handleToggleCallSpeaker = () => {
    const next = !isCallSpeakerOn;
    setIsCallSpeakerOn(next);
    callManagerRef.current?.setSpeaker(next);
  };

  const handleOpenFriendChat = async (friendUid: string) => {
    if (!currentUser) return;
    const chatId = await getOrCreateDirectChat(currentUser.uid, friendUid);
    setActiveChatId(chatId);
    setNav('chats');
  };

  const friendsList = useMemo(
    () =>
      friendLinks
        .map((f) => usersMap[f.friendUid])
        .filter((u): u is AppUser => Boolean(u)),
    [friendLinks, usersMap],
  );

  const buildSharedWorldController = useCallback(
    (opts: {
      target: SharedWorldCallTarget | null;
      peerUsers: AppUser[];
      callPeerUids: string[];
      isVideoOn: boolean;
      isGroupCall: boolean;
      onEnableCamera: () => void;
    }): SharedWorldControllerProps | undefined => {
      const uid = currentUser?.uid;
      if (!opts.target || !uid) return undefined;
      const target = opts.target;
      const isJoined = isUserJoinedInSharedWorld(sharedWorldSession, uid);
      const isInvited = isUserInvitedToSharedWorld(sharedWorldSession, uid, true);

      return {
        session: sharedWorldSession,
        myUid: uid,
        isJoined,
        isInvited,
        previousWorld: previousSharedWorld,
        peerUsers: opts.peerUsers,
        callPeerUids: opts.callPeerUids,
        usersMap,
        isVideoOn: opts.isVideoOn,
        isBusy: sharedWorldBusy,
        isGroupCall: opts.isGroupCall,
        onEnableCamera: opts.isVideoOn ? undefined : opts.onEnableCamera,
        onStartOrChangeWorld: (selection, inviteTargetUids) => {
          void (async () => {
            setSharedWorldBusy(true);
            try {
              await startOrChangeSharedWorld({
                target,
                myUid: uid,
                inviteTargetUids,
                selection,
                existingSession: sharedWorldSession,
              });
              setPreviousSharedWorld(selection);
              if (!isJoined && inviteTargetUids.length > 0 && currentUser) {
                void dispatchCrossDeviceNotification({
                  recipientUids: inviteTargetUids,
                  senderUid: uid,
                  senderName: currentUser.displayName,
                  kind: 'shared_world',
                  title: 'Shared Virtual World Invite',
                  body: `${currentUser.displayName} invited you to a shared virtual world`,
                  targetType: target.kind === 'room' ? 'room' : 'call',
                  targetId: target.id,
                  tag: `zapp-world-${target.id}`,
                });
              }
              showToast(
                isJoined
                  ? 'Shared world updated for all joined participants.'
                  : 'Shared world invitation sent!',
              );
            } finally {
              setSharedWorldBusy(false);
            }
          })();
        },
        onAcceptInvite: () => {
          if (!sharedWorldSession) return;
          void (async () => {
            setSharedWorldBusy(true);
            try {
              const clamped = clampSharedWorldSelection(sharedWorldSession);
              setPreviousSharedWorld(clamped);
              await respondToSharedWorldInvite({
                target,
                myUid: uid,
                decision: 'accept',
                existingSession: sharedWorldSession,
              });
              showToast('Joined shared virtual world!');
            } finally {
              setSharedWorldBusy(false);
            }
          })();
        },
        onDeclineInvite: () => {
          if (!sharedWorldSession) return;
          void (async () => {
            setSharedWorldBusy(true);
            try {
              await respondToSharedWorldInvite({
                target,
                myUid: uid,
                decision: 'decline',
                existingSession: sharedWorldSession,
              });
              showToast('Shared world invitation declined.');
            } finally {
              setSharedWorldBusy(false);
            }
          })();
        },
        onInviteFriends: (peerUids) => {
          if (!sharedWorldSession || peerUids.length === 0) return;
          void (async () => {
            setSharedWorldBusy(true);
            try {
              await invitePeersToSharedWorld({
                target,
                myUid: uid,
                peerUids,
                existingSession: sharedWorldSession,
              });
              if (currentUser) {
                void dispatchCrossDeviceNotification({
                  recipientUids: peerUids,
                  senderUid: uid,
                  senderName: currentUser.displayName,
                  kind: 'shared_world',
                  title: 'Shared Virtual World Invite',
                  body: `${currentUser.displayName} invited you to join their shared virtual world`,
                  targetType: target.kind === 'room' ? 'room' : 'call',
                  targetId: target.id,
                  tag: `zapp-world-${target.id}`,
                });
              }
              showToast('Shared world invitation sent.');
            } finally {
              setSharedWorldBusy(false);
            }
          })();
        },
        onLeaveSharedWorld: () => {
          if (!sharedWorldSession) return;
          void (async () => {
            setSharedWorldBusy(true);
            try {
              setPreviousSharedWorld(clampSharedWorldSelection(sharedWorldSession));
              wasJoinedSharedWorldRef.current = false;
              const reverted = restoreNormalRealitySettings(realitySettings);
              setRealitySettings(reverted);
              void realityProcessorRef.current?.setAppliedSettings(reverted);
              await leaveSharedWorldSession({
                target,
                myUid: uid,
                existingSession: sharedWorldSession,
              });
              showToast('Left shared world · returned to normal view.');
            } finally {
              setSharedWorldBusy(false);
            }
          })();
        },
        onReturnToNormalCall: () => {
          void (async () => {
            setSharedWorldBusy(true);
            try {
              if (sharedWorldSession) {
                setPreviousSharedWorld(clampSharedWorldSelection(sharedWorldSession));
              }
              wasJoinedSharedWorldRef.current = false;
              const reverted = restoreNormalRealitySettings(realitySettings);
              setRealitySettings(reverted);
              void realityProcessorRef.current?.setAppliedSettings(reverted);
              await returnCallToNormalMode({
                target,
                myUid: uid,
                existingSession: sharedWorldSession,
              });
              showToast('Returned to normal call.');
            } finally {
              setSharedWorldBusy(false);
            }
          })();
        },
        onRejoinPreviousWorld: () => {
          const targetSelection =
            previousSharedWorld ||
            (sharedWorldSession && clampSharedWorldSelection(sharedWorldSession));
          if (!targetSelection) return;
          void (async () => {
            setSharedWorldBusy(true);
            try {
              await startOrChangeSharedWorld({
                target,
                myUid: uid,
                inviteTargetUids: opts.callPeerUids,
                selection: targetSelection,
                existingSession: sharedWorldSession,
              });
              showToast('Rejoined previous shared world!');
            } finally {
              setSharedWorldBusy(false);
            }
          })();
        },
      };
    },
    [
      sharedWorldSession,
      currentUser?.uid,
      previousSharedWorld,
      usersMap,
      sharedWorldBusy,
      realitySettings,
      showToast,
    ],
  );

  if (!authReady || profileLoading) {
    return <div className="min-h-screen bg-[var(--zapp-bg)]" aria-hidden="true" />;
  }

  if (!firebaseUser || !currentUser) {
    return (
      <AuthScreens
        firebaseUser={firebaseUser}
        needsOnboarding={Boolean(firebaseUser && !currentUser)}
        darkMode={isDark}
        onToggleTheme={toggleDarkLight}
        onProfileCreated={() => {}}
      />
    );
  }

  const activeCallRoom = rooms.find((r) => r.id === activeCallRoomId);
  const directPeerUid = activeDirectCall
    ? activeDirectCall.callerUid === currentUser.uid
      ? activeDirectCall.calleeUid
      : activeDirectCall.callerUid
    : '';

  const directSharedWorldController = buildSharedWorldController({
    target:
      activeDirectCall && !TERMINAL_CALL_STATUSES.has(activeDirectCall.status)
        ? { kind: 'direct', id: activeDirectCall.id }
        : null,
    peerUsers: directPeerUid && usersMap[directPeerUid] ? [usersMap[directPeerUid]] : [],
    callPeerUids: directPeerUid ? [directPeerUid] : [],
    isVideoOn: directVideoOn,
    isGroupCall: false,
    onEnableCamera: () => {
      if (!activeDirectCall || !currentUser) return;
      void (async () => {
        if (!directControllerRef.current) return;
        const enabled = await directControllerRef.current.setVideoEnabled(true);
        setDirectVideoOn(enabled);
        const isCaller = activeDirectCall.callerUid === currentUser.uid;
        void updateDirectCallStatus(
          activeDirectCall.id,
          isCaller ? { callerVideo: enabled } : { calleeVideo: enabled },
        );
      })();
    },
  });

  const activeCallRoomForHooks = rooms.find((r) => r.id === activeCallRoomId);
  const groupRoomMemberUsers = activeCallRoomForHooks && currentUser
    ? activeCallRoomForHooks.members
        .filter((uid) => uid !== currentUser.uid)
        .map((uid) => usersMap[uid])
        .filter((u): u is AppUser => Boolean(u))
    : [];

  const groupSharedWorldController = buildSharedWorldController({
    target: activeCallRoomId ? { kind: 'room', id: activeCallRoomId } : null,
    peerUsers: groupRoomMemberUsers,
    callPeerUids: currentUser
      ? callParticipants
          .map((p) => p.uid)
          .filter((uid) => uid !== currentUser.uid)
      : [],
    isVideoOn: isCallVideoOn,
    isGroupCall: true,
    onEnableCamera: () => {
      void (async () => {
        if (!callManagerRef.current) return;
        const applied = await callManagerRef.current.setVideoEnabled(true);
        setIsCallVideoOn(applied);
      })();
    },
  });

  return (
    <div className="min-h-screen relative flex flex-col bg-[var(--zapp-bg)] text-[var(--zapp-text)]">
      <AmbientBackdrop variant="app" />

      {/* Live In-App Cross-Device Notification Banner */}
      <NotificationBanner
        notification={bannerNotification}
        sender={bannerNotification ? usersMap[bannerNotification.senderUid] : undefined}
        onOpen={handleOpenNotificationItem}
        onDismiss={() => setBannerNotification(null)}
      />

      {/* Incoming 1-to-1 Call Overlay */}
      {incomingCall && !activeDirectCall && (
        <IncomingCallOverlay
          call={incomingCall}
          caller={usersMap[incomingCall.callerUid]}
          silenced={incomingSilenced}
          onAccept={() => void handleAcceptIncomingCall(incomingCall)}
          onDecline={() => void handleDeclineIncomingCall(incomingCall)}
          onBlockAndReport={() =>
            setCallBlockReportTarget({
              uid: incomingCall.callerUid,
              contextType: 'direct_call',
              contextId: incomingCall.id,
            })
          }
        />
      )}

      {/* Active 1-to-1 Voice / HD Video Call Interface */}
      {activeDirectCall && (
        <Suspense fallback={null}>
          <ActiveDirectCallModal
            call={activeDirectCall}
            peer={usersMap[directPeerUid]}
            myUid={currentUser.uid}
            localStream={directLocalStream}
            remoteStream={directRemoteStream}
            connectionState={directConnState}
            qualityTier={directQualityTier}
            encryptionInfo={directEncryptionInfo}
            facingMode={directFacingMode}
            isMuted={directMuted}
            isVideoOn={directVideoOn}
            isSpeakerOn={directSpeakerOn}
            durationSec={directDurationSec}
            statusBanner={directStatusBanner}
            onToggleMute={() => {
              void (async () => {
                const ctrl = directControllerRef.current;
                const next = !directMuted;
                const actualMuted = ctrl ? await ctrl.setMuted(next) : next;
                setDirectMuted(actualMuted);
                const isCaller = activeDirectCall.callerUid === currentUser.uid;
                void updateDirectCallStatus(
                  activeDirectCall.id,
                  isCaller ? { callerMuted: actualMuted } : { calleeMuted: actualMuted },
                );
              })();
            }}
            onToggleVideo={() => {
              void (async () => {
                if (!directControllerRef.current) return;
                const next = !directVideoOn;
                const enabled = await directControllerRef.current.setVideoEnabled(next);
                setDirectVideoOn(enabled);
                const isCaller = activeDirectCall.callerUid === currentUser.uid;
                void updateDirectCallStatus(
                  activeDirectCall.id,
                  isCaller ? { callerVideo: enabled } : { calleeVideo: enabled },
                );
              })();
            }}
            onSwitchCamera={() => {
              void (async () => {
                if (!directControllerRef.current) return;
                const facing = await directControllerRef.current.switchCamera();
                setDirectFacingMode(facing);
              })();
            }}
            onToggleSpeaker={() => setDirectSpeakerOn((s) => !s)}
            onBlockAndReport={() =>
              setCallBlockReportTarget({
                uid: directPeerUid,
                contextType: 'direct_call',
                contextId: activeDirectCall.id,
              })
            }
            onEndCall={() => void handleEndDirectCall()}
            reality={{
              appliedSettings: realitySettings,
              stats: realityStats,
              onApplySettings: handleApplyRealitySettings,
              onBindPreview: handleBindRealityPreview,
              onRequestVlogPermission: handleRequestVlogPermission,
              onResetVlogView: handleResetVlogView,
            }}
            sharedWorld={directSharedWorldController}
          />
        </Suspense>
      )}

      {callBlockReportTarget && (
        <Suspense fallback={null}>
          <BlockReportModal
            myUid={currentUser.uid}
            targetUid={callBlockReportTarget.uid}
            targetUser={usersMap[callBlockReportTarget.uid]}
            contextType={callBlockReportTarget.contextType}
            contextId={callBlockReportTarget.contextId}
            isAlreadyBlocked={blockedUidSet.has(callBlockReportTarget.uid)}
            existingReports={myReports}
            onClose={() => setCallBlockReportTarget(null)}
            onCompleted={(res) => {
              if (res.blocked) {
                showToast('User blocked.');
                if (incomingCall && incomingCall.callerUid === callBlockReportTarget.uid) {
                  void handleDeclineIncomingCall(incomingCall);
                }
                if (activeDirectCall && directPeerUid === callBlockReportTarget.uid) {
                  void handleEndDirectCall();
                }
              } else if (res.reported) {
                showToast('Safety report submitted.');
              }
            }}
          />
        </Suspense>
      )}

      {/* Call Status Toast */}
      {callToast && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-[95] zapp-card px-4 py-2 rounded-2xl text-xs font-semibold shadow-xl border backdrop-blur-md zapp-enter">
          {callToast}
        </div>
      )}

      <div className="relative z-10 flex flex-1 min-h-screen">
        {/* Desktop Sidebar Navigation */}
        <aside className="zapp-nav hidden lg:flex w-60 shrink-0 border-r border-[var(--zapp-border)] flex-col sticky top-0 h-screen select-none">
          <div className="h-16 px-5 border-b border-[var(--zapp-border)] flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setNav('rooms')}
              className="flex items-center gap-2.5 whitespace-nowrap shrink-0 transition-transform active:scale-95"
            >
              <div
                className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
                style={{
                  background: 'linear-gradient(135deg, var(--zapp-primary), var(--zapp-secondary))',
                }}
              >
                <Zap className="w-4 h-4 text-white fill-white" />
              </div>
              <span className="text-lg font-extrabold tracking-tight font-display">Zapp</span>
            </button>
          </div>

          <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5" aria-label="Primary navigation">
            <div className="space-y-1">
              <p className="px-3 pb-1 text-[11px] font-semibold text-[var(--zapp-muted)] tracking-wide">
                Workspace
              </p>
              {(
                [
                  { id: 'rooms', label: 'Rooms Studio', icon: UsersRound, count: 0 },
                  { id: 'chats', label: 'Chats', icon: MessageSquare, count: 0 },
                  { id: 'friends', label: 'Friends', icon: Users, count: incomingRequests.length },
                ] as { id: MainNav; label: string; icon: React.ComponentType<{ className?: string }>; count: number }[]
              ).map((item) => {
                const Icon = item.icon;
                const active = nav === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setNav(item.id)}
                    className={`w-full min-h-[42px] px-3 rounded-xl text-sm flex items-center justify-between gap-2 transition-colors ${
                      active
                        ? 'bg-[var(--zapp-card)] text-[var(--zapp-text)] font-semibold border border-[var(--zapp-border)]'
                        : 'text-[var(--zapp-muted)] hover:text-[var(--zapp-text)] hover:bg-[var(--zapp-card)]/50 font-medium border border-transparent'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[var(--zapp-accent)]' : ''}`} />
                      <span className="truncate">{item.label}</span>
                    </span>
                    {item.count > 0 && (
                      <span className="font-mono text-[11px] font-semibold text-[var(--zapp-accent)] tabular-nums">
                        {item.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="space-y-1">
              <p className="px-3 pb-1 text-[11px] font-semibold text-[var(--zapp-muted)] tracking-wide">
                Explore
              </p>
              {(
                [
                  { id: 'gaming', label: 'Gaming World', icon: Gamepad2, count: incomingGamingInvites.length },
                  { id: 'store', label: 'Store & Rewards', icon: ShoppingBag, count: 0 },
                  ...(adminStatus.isAdmin
                    ? [{ id: 'admin' as MainNav, label: 'Admin Studio', icon: ShieldCheck, count: 0 }]
                    : []),
                ] as { id: MainNav; label: string; icon: React.ComponentType<{ className?: string }>; count: number }[]
              ).map((item) => {
                const Icon = item.icon;
                const active = nav === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setNav(item.id)}
                    className={`w-full min-h-[42px] px-3 rounded-xl text-sm flex items-center justify-between gap-2 transition-colors ${
                      active
                        ? 'bg-[var(--zapp-card)] text-[var(--zapp-text)] font-semibold border border-[var(--zapp-border)]'
                        : 'text-[var(--zapp-muted)] hover:text-[var(--zapp-text)] hover:bg-[var(--zapp-card)]/50 font-medium border border-transparent'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Icon
                        className={`w-4 h-4 shrink-0 ${
                          item.id === 'admin'
                            ? 'text-emerald-400'
                            : active
                              ? 'text-[var(--zapp-accent)]'
                              : ''
                        }`}
                      />
                      <span className="truncate">{item.label}</span>
                    </span>
                    {item.count > 0 && (
                      <span className="font-mono text-[11px] font-semibold text-[var(--zapp-accent)] tabular-nums">
                        {item.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </nav>

          {/* Single Unified Settings & Account Footer */}
          <div className="p-3 border-t border-[var(--zapp-border)] space-y-1.5">
            <button
              type="button"
              onClick={() => {
                setSettingsInitialSection(undefined);
                setNav('profile');
              }}
              className={`w-full min-h-[42px] px-3 rounded-xl text-sm flex items-center gap-2.5 transition-colors ${
                nav === 'profile'
                  ? 'bg-[var(--zapp-card)] text-[var(--zapp-text)] font-semibold border border-[var(--zapp-border)]'
                  : 'text-[var(--zapp-muted)] hover:text-[var(--zapp-text)] hover:bg-[var(--zapp-card)]/50 font-medium border border-transparent'
              }`}
            >
              <Settings className={`w-4 h-4 shrink-0 ${nav === 'profile' ? 'text-[var(--zapp-accent)]' : ''}`} />
              <span>Settings</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setSettingsInitialSection('profile');
                setNav('profile');
              }}
              className="w-full px-2.5 py-2 rounded-xl flex items-center gap-2.5 hover:bg-[var(--zapp-card)]/60 transition-colors text-left"
            >
              <UserAvatar photoUrl={currentUser.photoUrl} name={currentUser.displayName} size="xs" />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold truncate">{currentUser.displayName}</p>
                <p className="text-[11px] text-[var(--zapp-muted)] truncate">@{currentUser.username}</p>
              </div>
            </button>
          </div>
        </aside>

        {/* Right Workspace Column */}
        <div className="flex-1 min-w-0 flex flex-col">
          {/* Compact Single-Row Top Bar */}
          <header className="zapp-nav h-14 sm:h-16 px-4 sm:px-6 border-b border-[var(--zapp-border)] flex items-center justify-between gap-4 sticky top-0 z-30">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setNav('rooms')}
                className="lg:hidden flex items-center gap-2 whitespace-nowrap shrink-0 transition-transform active:scale-95"
              >
                <div
                  className="w-7 h-7 rounded-lg flex items-center justify-center"
                  style={{
                    background: 'linear-gradient(135deg, var(--zapp-primary), var(--zapp-secondary))',
                  }}
                >
                  <Zap className="w-3.5 h-3.5 text-white fill-white" />
                </div>
                <span className="text-base font-extrabold tracking-tight font-display">Zapp</span>
              </button>
              <h1 className="hidden lg:block text-sm font-semibold tracking-tight truncate">
                {nav === 'rooms' && 'Rooms Studio'}
                {nav === 'chats' && 'Direct Chats'}
                {nav === 'friends' && 'Friends & Requests'}
                {nav === 'gaming' && 'Gaming World'}
                {nav === 'store' && 'Store & Rewards'}
                {nav === 'profile' && 'Settings'}
                {nav === 'admin' && 'Admin Studio'}
              </h1>
            </div>

            {/* Compact Utility Zone */}
            <div className="flex items-center gap-2 shrink-0">
              {adminStatus.isAdmin && (
                <button
                  type="button"
                  onClick={() => setNav('admin')}
                  aria-label="Open Super Admin Studio"
                  title="Super Admin Studio"
                  className={`lg:hidden min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center transition-colors ${
                    nav === 'admin'
                      ? 'zapp-btn-primary'
                      : 'zapp-btn-secondary text-emerald-500'
                  }`}
                >
                  <ShieldCheck className="w-4 h-4" />
                </button>
              )}
              <PWAInstallButton variant="compact" />
              <NotificationBellButton
                notifications={notifications}
                usersMap={usersMap}
                onSelectNotification={handleOpenNotificationItem}
                onMarkAllRead={() => void markAllNotificationsRead(currentUser.uid, notifications)}
                onDeleteNotification={(id) => void deleteUserNotification(currentUser.uid, id)}
                onOpenSettings={() => {
                  setSettingsInitialSection('display');
                  setNav('profile');
                }}
              />
              <button
                type="button"
                onClick={toggleDarkLight}
                aria-label="Toggle light and dark theme"
                title={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
                className="zapp-btn-secondary min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center"
              >
                {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={() => {
                  setSettingsInitialSection(undefined);
                  setNav('profile');
                }}
                aria-label="Open Settings"
                className="lg:hidden min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center hover:bg-[var(--zapp-surface)] transition-colors"
              >
                <UserAvatar photoUrl={currentUser.photoUrl} name={currentUser.displayName} size="xs" />
              </button>
            </div>
          </header>

          {/* One-tap prompt to enable mobile background alerts with sound */}
          {notifPermission === 'default' && !notifPromptDismissed && (
            <NotificationPermissionPrompt
              onEnable={() => void handleEnableNotificationsQuick()}
              onDismiss={() => {
                setNotifPromptDismissed(true);
                try {
                  sessionStorage.setItem('zapp_notif_prompt_dismissed', '1');
                } catch {
                  // Ignore
                }
              }}
            />
          )}

          {/* Show persistent call strip outside Rooms view if user navigates while on a room call */}
          {activeCallRoomId && activeCallRoom && nav !== 'rooms' && (
            <ActiveCallStrip
              roomName={activeCallRoom.name}
              participants={callParticipants}
              isMuted={isCallMuted}
              isVideoOn={isCallVideoOn}
              onToggleMute={() => void handleToggleCallMute()}
              onToggleVideo={() => void handleToggleCallVideo()}
              onLeave={() => void handleLeaveCall()}
            />
          )}

          {/* Main Content */}
          <main className="relative z-10 flex-1 min-w-0">
            <Suspense
              fallback={
                <div className="p-8 max-w-4xl mx-auto space-y-4">
                  <div className="h-7 w-48 rounded-lg bg-[var(--zapp-surface)]" />
                  <div className="h-44 rounded-2xl bg-[var(--zapp-surface)] border border-[var(--zapp-border)]" />
                </div>
              }
            >
              {nav === 'rooms' && (
                <RoomsView
                  currentUser={currentUser}
                  rooms={rooms}
                  activeRoomId={activeRoomId}
                  friends={friendsList}
                  usersMap={usersMap}
                  activeCallRoomId={activeCallRoomId}
                  callParticipants={callParticipants}
                  isJoiningCall={isJoiningCall}
                  isCallMuted={isCallMuted}
                  isCallVideoOn={isCallVideoOn}
                  isCallSpeakerOn={isCallSpeakerOn}
                  callFacingMode={callFacingMode}
                  localCallStream={localCallStream}
                  remoteCallStreams={remoteCallStreams}
                  micNotice={micNotice}
                  onSelectRoom={setActiveRoomId}
                  onJoinCall={(roomId, options) => void handleJoinCall(roomId, options)}
                  onLeaveCall={() => void handleLeaveCall()}
                  onToggleCallMute={() => void handleToggleCallMute()}
                  onToggleCallVideo={() => void handleToggleCallVideo()}
                  onSwitchCallCamera={() => void handleSwitchCallCamera()}
                  onToggleCallSpeaker={handleToggleCallSpeaker}
                  reality={{
                    appliedSettings: realitySettings,
                    stats: realityStats,
                    onApplySettings: handleApplyRealitySettings,
                    onBindPreview: handleBindRealityPreview,
                    onRequestVlogPermission: handleRequestVlogPermission,
                    onResetVlogView: handleResetVlogView,
                  }}
                  sharedWorld={groupSharedWorldController}
                />
              )}

              {nav === 'chats' && (
                <ChatView
                  currentUser={currentUser}
                  chats={chats}
                  activeChatId={activeChatId}
                  usersMap={usersMap}
                  friends={friendsList}
                  blockedUids={blockedUidSet}
                  myReports={myReports}
                  onSelectChat={setActiveChatId}
                  onStartFriendChat={(uid) => void handleOpenFriendChat(uid)}
                  onStartDirectCall={(chatId, uid, callType) =>
                    void handleStartDirectCall(chatId, uid, callType)
                  }
                  onOpenThemeSettings={() => {
                    setSettingsInitialSection('chat');
                    setNav('profile');
                  }}
                  onNotify={showToast}
                />
              )}

              {nav === 'gaming' && (
                <GamingWorldView
                  currentUser={currentUser}
                  friends={friendsList}
                  usersMap={usersMap}
                  blockedUids={blockedUidSet}
                  incomingInvites={incomingGamingInvites}
                  relayOnlyIce={callPrivacy.relayOnlyIce}
                  hasActiveZappCall={Boolean(activeDirectCall || activeCallRoomId)}
                  onNotify={showToast}
                />
              )}

              {nav === 'store' && (
                <ZappStoreRewardsHub
                  currentUser={currentUser}
                  vrConfig={vrConfig}
                  isSuperAdmin={adminStatus.isAdmin}
                  onOpenAdminStudio={adminStatus.isAdmin ? () => setNav('admin') : undefined}
                  onNotify={showToast}
                />
              )}

              {nav === 'admin' && adminStatus.isAdmin && (
                <ZappAdminStudio
                  currentUser={currentUser}
                  adminStatus={adminStatus}
                  vrConfig={vrConfig}
                  onNotify={showToast}
                />
              )}

              {nav === 'friends' && (
                <FriendsView
                  currentUser={currentUser}
                  friends={friendsList}
                  incomingRequests={incomingRequests}
                  outgoingRequests={outgoingRequests}
                  usersMap={usersMap}
                  blockedUids={blockedUidSet}
                  onOpenChat={(uid) => void handleOpenFriendChat(uid)}
                />
              )}

              {nav === 'profile' && (
                <ProfileView
                  key={settingsInitialSection || 'default'}
                  currentUser={currentUser}
                  darkMode={isDark}
                  onToggleTheme={toggleDarkLight}
                  initialSection={settingsInitialSection}
                  onNotificationPermissionChanged={setNotifPermission}
                  callSecurity={{
                    privacy: callPrivacy,
                    blockedUsers,
                    myReports,
                    usersMap,
                    onUpdatePrivacy: (patch) => {
                      const next: CallPrivacySettings = {
                        ...callPrivacy,
                        ...patch,
                      };
                      setCallPrivacy(next);
                      void saveCallPrivacySettings(currentUser.uid, {
                        callPrivacy: next.callPrivacy,
                        silenceUnknownCallers: next.silenceUnknownCallers,
                        relayOnlyIce: next.relayOnlyIce,
                      });
                    },
                    onUnblockUser: (targetUid) => void unblockUser(currentUser.uid, targetUid),
                  }}
                  backupContext={{
                    currentUser,
                    friends: friendsList,
                    chats,
                    rooms,
                    callPrivacy,
                    blockedUsers,
                    onPrivacySynced: (next) =>
                      setCallPrivacy((prev) => ({
                        ...prev,
                        ...next,
                      })),
                  }}
                />
              )}
            </Suspense>
          </main>
        </div>
      </div>

      {/* Mobile Bottom Tab Bar */}
      <nav
        aria-label="Mobile navigation"
        className="zapp-nav lg:hidden fixed bottom-0 left-0 right-0 z-40 h-16 border-t border-[var(--zapp-border)] grid grid-cols-5 items-center px-1"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        {(
          [
            { id: 'rooms', label: 'Rooms', icon: UsersRound, count: 0 },
            { id: 'chats', label: 'Chats', icon: MessageSquare, count: 0 },
            {
              id: 'gaming',
              label: 'Gaming',
              icon: Gamepad2,
              count: incomingGamingInvites.length,
            },
            { id: 'store', label: 'Store', icon: ShoppingBag, count: 0 },
            {
              id: 'friends',
              label: 'Friends',
              icon: Users,
              count: incomingRequests.length,
            },
          ] as { id: MainNav; label: string; icon: React.ComponentType<{ className?: string }>; count: number }[]
        ).map((tab) => {
          const Icon = tab.icon;
          const active = nav === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setNav(tab.id)}
              className={`relative flex flex-col items-center justify-center h-full min-h-[44px] transition-colors active:scale-95 ${
                active ? 'text-[var(--zapp-accent)]' : 'text-[var(--zapp-muted)]'
              }`}
            >
              {active && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 inset-x-4 h-0.5 rounded-full"
                  style={{ backgroundColor: 'var(--zapp-primary)' }}
                />
              )}
              <Icon className="w-5 h-5" />
              <span className="text-[10px] font-semibold mt-1 whitespace-nowrap">
                {tab.count > 0 ? `${tab.label} (${tab.count})` : tab.label}
              </span>
            </button>
          );
        })}
      </nav>
      <OfflineIndicator />
    </div>
  );
}
