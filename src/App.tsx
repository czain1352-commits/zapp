import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import { Gamepad2, MessageSquare, Moon, Settings as SettingsIcon, Sun, Users, UsersRound, Zap } from 'lucide-react';
import { AmbientBackdrop } from './components/AmbientBackdrop';
import { BlockReportModal } from './components/BlockReportModal';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { SplashScreen } from './components/SplashScreen';
import { UserAvatar } from './components/UserAvatar';
import { CALL_LIMITS } from './core/constants';
import { auth, testConnection } from './core/firebase';
import { AuthScreens } from './features/auth/AuthScreens';
import { ChatView } from './features/chat/ChatView';
import { FriendsView } from './features/friends/FriendsView';
import { GamingWorldView } from './features/gaming/GamingWorldView';
import { ActiveDirectCallModal } from './features/hangout/ActiveDirectCallModal';
import { ActiveCallStrip } from './features/hangout/CallPanel';
import { IncomingCallOverlay } from './features/hangout/IncomingCallOverlay';
import { SharedWorldControllerProps } from './features/hangout/SharedWorldControls';
import { ProfileView } from './features/profile/ProfileView';
import {
  DEFAULT_REALITY_SETTINGS,
  RealityRuntimeStats,
  RealitySettings,
} from './features/reality/realityTypes';
import { RoomsView } from './features/rooms/RoomsView';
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
} from './models/types';
import { subscribeCallParticipants, VoiceCallManager } from './services/callService';
import { getOrCreateDirectChat, subscribeUserChats } from './services/chatService';
import {
  DirectCallController,
  initiateDirectCall,
  recordDirectCallHistory,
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
  dismissIncomingCallNotification,
  showIncomingCallNotification,
  subscribeCallNotificationActions,
  syncFcmPushToken,
} from './services/notificationService';
import { RealityStreamProcessor } from './services/realityStreamProcessor';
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
import { fetchUsersMap, setUserPresence, subscribeUserProfile } from './services/userService';
import { useZappTheme } from './theme/ThemeProvider';

type MainNav = 'chats' | 'rooms' | 'gaming' | 'friends' | 'profile';

const TERMINAL_CALL_STATUSES = new Set(['declined', 'missed', 'busy', 'ended', 'failed']);

export default function App() {
  const { isDark, toggleDarkLight } = useZappTheme();

  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [currentUser, setCurrentUser] = useState<AppUser | null>(null);

  const [splashMinElapsed, setSplashMinElapsed] = useState(false);
  const [splashExiting, setSplashExiting] = useState(false);
  const [splashDone, setSplashDone] = useState(false);

  const [nav, setNav] = useState<MainNav>('rooms');
  const [activeChatId, setActiveChatId] = useState<string | null>(null);
  const [activeRoomId, setActiveRoomId] = useState<string | null>(null);

  const [friendLinks, setFriendLinks] = useState<FriendLink[]>([]);
  const [incomingRequests, setIncomingRequests] = useState<FriendRequest[]>([]);
  const [outgoingRequests, setOutgoingRequests] = useState<FriendRequest[]>([]);
  const [incomingGamingInvites, setIncomingGamingInvites] = useState<GamingInvite[]>([]);
  const [chats, setChats] = useState<ChatThread[]>([]);
  const [rooms, setRooms] = useState<HangoutRoom[]>([]);
  const [usersMap, setUsersMap] = useState<Record<string, AppUser>>({});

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
  const prevIncomingCountRef = useRef(0);

  // 1-to-1 Direct Voice & Video Calling state
  const [directCalls, setDirectCalls] = useState<DirectCall[]>([]);
  const [activeDirectCallId, setActiveDirectCallId] = useState<string | null>(null);
  const [incomingCallId, setIncomingCallId] = useState<string | null>(null);
  const directControllerRef = useRef<DirectCallController | null>(null);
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
  const seenIncomingCallIdsRef = useRef<Set<string>>(new Set());
  const rejectedIncomingIdsRef = useRef<Set<string>>(new Set());
  const callAttemptsRef = useRef<Map<string, number[]>>(new Map());
  const lastOutgoingCallRef = useRef<Map<string, number>>(new Map());

  // Zapp Reality Call (Phase 1-5) processor & live state
  const realityProcessorRef = useRef<RealityStreamProcessor | null>(null);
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

  const getRealityProcessor = useCallback(() => {
    if (!realityProcessorRef.current) {
      realityProcessorRef.current = new RealityStreamProcessor({
        onOutgoingTrack: (track) => {
          if (directControllerRef.current) {
            void directControllerRef.current.setOutgoingVideoTrack(track);
          } else if (callManagerRef.current) {
            void callManagerRef.current.setOutgoingVideoTrack(track);
          }
        },
        onStats: setRealityStats,
      });
    }
    return realityProcessorRef.current;
  }, []);

  const handleApplyRealitySettings = useCallback(
    (next: RealitySettings) => {
      setRealitySettings(next);
      void getRealityProcessor().setAppliedSettings(next);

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
    [getRealityProcessor, currentUser],
  );

  const handleBindRealityPreview = useCallback(
    (canvas: HTMLCanvasElement | null, settings: RealitySettings | null) => {
      getRealityProcessor().setPreviewTarget(canvas, settings);
    },
    [getRealityProcessor],
  );

  const handleRequestVlogPermission = useCallback(() => {
    return getRealityProcessor().requestVlogSensorPermission();
  }, [getRealityProcessor]);

  const handleResetVlogView = useCallback(() => {
    getRealityProcessor().resetVlogView();
  }, [getRealityProcessor]);

  useEffect(() => {
    return () => {
      if (sharedWorldSyncTimerRef.current) {
        clearTimeout(sharedWorldSyncTimerRef.current);
      }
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
    void testConnection();
  }, []);

  useEffect(() => {
    const minTimer = setTimeout(() => setSplashMinElapsed(true), 1500);
    return () => clearTimeout(minTimer);
  }, []);

  useEffect(() => {
    if (!splashMinElapsed || !authReady || profileLoading || splashDone) return;
    setSplashExiting(true);
    const fadeTimer = setTimeout(() => setSplashDone(true), 320);
    return () => clearTimeout(fadeTimer);
  }, [splashMinElapsed, authReady, profileLoading, splashDone]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (!user) {
        setCurrentUser(null);
        setProfileLoading(false);
      } else {
        setProfileLoading(true);
      }
    });
    return unsub;
  }, []);

  useEffect(() => {
    if (!authReady || !firebaseUser) return;
    const unsub = subscribeUserProfile(firebaseUser.uid, (profile) => {
      setCurrentUser(profile);
      setProfileLoading(false);
      if (profile) {
        setUsersMap((prev) => ({ ...prev, [profile.uid]: profile }));
      }
    });
    return unsub;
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

  // Core authenticated real-time subscriptions
  useEffect(() => {
    if (!authReady || !currentUser) return;
    const uid = currentUser.uid;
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

    if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      void syncFcmPushToken(uid);
    }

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
    };
  }, [authReady, currentUser]);

  // Browser notification when a new friend request arrives
  useEffect(() => {
    if (
      incomingRequests.length > prevIncomingCountRef.current &&
      typeof Notification !== 'undefined' &&
      Notification.permission === 'granted'
    ) {
      new Notification('Zapp · New Friend Request', {
        body: 'Someone sent you a friend request on Zapp.',
      });
    }
    prevIncomingCountRef.current = incomingRequests.length;
  }, [incomingRequests.length]);

  // Resolve profiles for all UIDs referenced in friends, requests, chats, rooms, calls, gaming invites, and safety lists
  const referencedUidsKey = useMemo(() => {
    const set = new Set<string>();
    if (currentUser) set.add(currentUser.uid);
    friendLinks.forEach((f) => set.add(f.friendUid));
    incomingRequests.forEach((r) => set.add(r.fromUid));
    outgoingRequests.forEach((r) => set.add(r.toUid));
    incomingGamingInvites.forEach((inv) => set.add(inv.fromUid));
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
    chats,
    rooms,
    directCalls,
    blockedUsers,
    myReports,
  ]);

  useEffect(() => {
    if (!currentUser || !referencedUidsKey) return;
    const needed = referencedUidsKey.split(',').filter((uid) => uid && !usersMap[uid]);
    if (needed.length === 0) return;
    void fetchUsersMap(needed).then((fetched) => {
      setUsersMap((prev) => ({ ...prev, ...fetched }));
    });
  }, [referencedUidsKey, currentUser, usersMap]);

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
      setActiveDirectCallId(null);
      setIncomingCallId(null);
    }
  }, [currentUser, handleLeaveCall]);

  // Helper to tear down direct WebRTC controller cleanly
  const teardownDirectController = useCallback(async () => {
    ringtoneService.stopAll();
    realityProcessorRef.current?.setRawTrack(null);
    if (directControllerRef.current) {
      await directControllerRef.current.destroy();
      directControllerRef.current = null;
    }
    setDirectLocalStream(null);
    setDirectRemoteStream(null);
    setDirectConnState('new');
    setDirectQualityTier('hd');
    setDirectDurationSec(0);
    setDirectStatusBanner('');
    setDirectEncryptionInfo(null);
  }, []);

  const cleanupDirectCallRef = useRef(teardownDirectController);
  cleanupDirectCallRef.current = teardownDirectController;

  const activeDirectCall = useMemo(
    () => directCalls.find((c) => c.id === activeDirectCallId) || null,
    [directCalls, activeDirectCallId],
  );

  const incomingCall = useMemo(
    () => directCalls.find((c) => c.id === incomingCallId) || null,
    [directCalls, incomingCallId],
  );

  const activeSharedTarget: SharedWorldCallTarget | null = useMemo(() => {
    if (
      activeDirectCallId &&
      activeDirectCall &&
      !TERMINAL_CALL_STATUSES.has(activeDirectCall.status)
    ) {
      return { kind: 'direct', id: activeDirectCallId };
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
    if (!authReady || !currentUser || !activeSharedTarget) {
      setSharedWorldSession(null);
      wasJoinedSharedWorldRef.current = false;
      return;
    }
    return subscribeSharedWorldSession(activeSharedTarget, setSharedWorldSession);
  }, [authReady, currentUser, activeSharedTarget]);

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
        void getRealityProcessor().setAppliedSettings(synced);
      }
    } else if (wasJoinedSharedWorldRef.current) {
      wasJoinedSharedWorldRef.current = false;
      setRealitySettings((prev) => {
        if (prev.mode === 'normal') return prev;
        const reverted = restoreNormalRealitySettings(prev);
        void getRealityProcessor().setAppliedSettings(reverted);
        return reverted;
      });
      if (sharedWorldSession?.status === 'ended') {
        showToast('Shared world ended · returned to normal call.');
      }
    }
  }, [sharedWorldSession, currentUser, realitySettings, getRealityProcessor, showToast]);

  // Incoming call detector, unknown caller protection & busy guard
  useEffect(() => {
    if (!currentUser) return;
    const now = Date.now();
    const ringingForMe = directCalls.find((c) => {
      if (c.calleeUid !== currentUser.uid || c.status !== 'ringing') return false;
      const createdMs = c.createdAt?.toMillis?.() || now;
      return now - createdMs < 65000;
    });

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

      if (activeDirectCallId && activeDirectCallId !== ringingForMe.id) {
        if (!handledBusyCallIdsRef.current.has(ringingForMe.id)) {
          handledBusyCallIdsRef.current.add(ringingForMe.id);
          void updateDirectCallStatus(ringingForMe.id, {
            status: 'busy',
            endedByUid: currentUser.uid,
          });
        }
      } else if (!activeDirectCallId && incomingCallId !== ringingForMe.id) {
        setIncomingCallId(ringingForMe.id);
        const callerName = usersMap[ringingForMe.callerUid]?.displayName || 'Friend';
        const isSilenced =
          !friendUidSet.has(ringingForMe.callerUid) && callPrivacy.silenceUnknownCallers;
        if (!isSilenced) {
          ringtoneService.startIncomingRingtone();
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
    activeDirectCallId,
    incomingCallId,
    usersMap,
    callPrivacy,
    blockedUidSet,
    friendUidSet,
  ]);

  // Active direct call lifecycle & status sync
  useEffect(() => {
    if (!activeDirectCall || !currentUser) return;

    const isCaller = activeDirectCall.callerUid === currentUser.uid;

    if (activeDirectCall.status === 'accepted' && isCaller) {
      ringtoneService.playConnectedChime();
    }

    if (activeDirectCall.status === 'accepted' && directConnState === 'connected') {
      void updateDirectCallStatus(activeDirectCall.id, { status: 'connected' });
    }

    if (TERMINAL_CALL_STATUSES.has(activeDirectCall.status)) {
      const finalStatus = activeDirectCall.status;
      if (finalStatus === 'busy') {
        ringtoneService.playBusyTone();
        showToast('User is busy on another call.');
      } else if (finalStatus === 'declined') {
        ringtoneService.playEndedChime();
        showToast('Call was declined.');
      } else if (finalStatus === 'missed') {
        ringtoneService.playEndedChime();
        showToast('No answer.');
      } else {
        ringtoneService.playEndedChime();
        if (activeDirectCall.durationSec > 0) {
          const m = Math.floor(activeDirectCall.durationSec / 60);
          const s = activeDirectCall.durationSec % 60;
          showToast(`Call ended · ${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`);
        } else {
          showToast('Call ended.');
        }
      }

      // Ensure call history is logged once if caller ended/timed out or callee received missed/declined
      if (!loggedHistoryCallIdsRef.current.has(activeDirectCall.id) && isCaller) {
        loggedHistoryCallIdsRef.current.add(activeDirectCall.id);
        const historyStatus: CallHistoryStatus =
          finalStatus === 'ended'
            ? activeDirectCall.durationSec > 0
              ? 'completed'
              : 'missed'
            : (finalStatus as CallHistoryStatus);
        void recordDirectCallHistory({
          callId: activeDirectCall.id,
          chatId: activeDirectCall.chatId,
          senderUid: currentUser.uid,
          meta: {
            callType: activeDirectCall.callType,
            status: historyStatus,
            durationSec: activeDirectCall.durationSec,
            callerUid: activeDirectCall.callerUid,
            calleeUid: activeDirectCall.calleeUid,
          },
        });
      }

      void dismissIncomingCallNotification(activeDirectCall.id);
      void cleanupDirectCallRef.current().then(() => {
        setActiveDirectCallId(null);
      });
    }
  }, [activeDirectCall, currentUser, directConnState, showToast]);

  // Call timer while connected
  useEffect(() => {
    if (!activeDirectCall) return;
    const isLive =
      activeDirectCall.status === 'connected' || directConnState === 'connected';
    if (!isLive) return;
    const timer = setInterval(() => {
      setDirectDurationSec((d) => d + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [activeDirectCall, directConnState]);

  // Outgoing 35-second ring timeout -> mark Missed
  useEffect(() => {
    if (!activeDirectCall || !currentUser) return;
    if (activeDirectCall.status !== 'ringing' || activeDirectCall.callerUid !== currentUser.uid) {
      return;
    }

    ringtoneService.startOutgoingRingback();

    const timeout = setTimeout(() => {
      void updateDirectCallStatus(activeDirectCall.id, {
        status: 'missed',
        endedByUid: currentUser.uid,
      });
      if (!loggedHistoryCallIdsRef.current.has(activeDirectCall.id)) {
        loggedHistoryCallIdsRef.current.add(activeDirectCall.id);
        void recordDirectCallHistory({
          callId: activeDirectCall.id,
          chatId: activeDirectCall.chatId,
          senderUid: currentUser.uid,
          meta: {
            callType: activeDirectCall.callType,
            status: 'missed',
            durationSec: 0,
            callerUid: activeDirectCall.callerUid,
            calleeUid: activeDirectCall.calleeUid,
          },
        });
      }
      ringtoneService.playEndedChime();
      showToast('No answer.');
      void cleanupDirectCallRef.current().then(() => {
        setActiveDirectCallId(null);
      });
    }, CALL_LIMITS.RING_TIMEOUT_MS);

    return () => clearTimeout(timeout);
  }, [activeDirectCall, currentUser, showToast]);

  const startDirectController = useCallback(
    async (call: DirectCall, isCaller: boolean) => {
      if (!currentUser) return;
      await teardownDirectController();
      const peerUid = isCaller ? call.calleeUid : call.callerUid;
      // Strict camera privacy: callee's camera ALWAYS stays OFF until user explicitly turns it on
      const startWithVideo = isCaller && call.callType === 'video';
      setDirectMuted(false);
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
            getRealityProcessor().setRawTrack(track);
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
      if (!perms.micGranted) {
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
    [currentUser, teardownDirectController, callPrivacy.relayOnlyIce, getRealityProcessor],
  );

  const handleStartDirectCall = useCallback(
    async (chatId: string, friendUid: string, callType: CallKind) => {
      if (!currentUser) return;
      if (activeDirectCallId) {
        showToast('You are already on a call.');
        return;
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
      if (activeCallRoomId) {
        await handleLeaveCall();
      }
      lastOutgoingCallRef.current.set(friendUid, Date.now());
      try {
        const call = await initiateDirectCall({
          chatId,
          callerUid: currentUser.uid,
          calleeUid: friendUid,
          callType,
        });
        setActiveDirectCallId(call.id);
        await startDirectController(call, true);
      } catch {
        showToast('Call blocked by recipient privacy settings.');
      }
    },
    [
      currentUser,
      activeDirectCallId,
      activeCallRoomId,
      blockedUidSet,
      handleLeaveCall,
      startDirectController,
      showToast,
    ],
  );

  const handleAcceptIncomingCall = useCallback(
    async (call: DirectCall) => {
      if (!currentUser) return;
      ringtoneService.playConnectedChime();
      void dismissIncomingCallNotification(call.id);
      setIncomingCallId(null);
      if (activeCallRoomId) {
        await handleLeaveCall();
      }
      await updateDirectCallStatus(call.id, { status: 'accepted' });
      setActiveDirectCallId(call.id);
      await startDirectController(call, false);
    },
    [currentUser, activeCallRoomId, handleLeaveCall, startDirectController],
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
      });
    },
    [currentUser],
  );

  const handleEndDirectCall = useCallback(async () => {
    if (!activeDirectCall || !currentUser) {
      await teardownDirectController();
      setActiveDirectCallId(null);
      return;
    }
    const isCaller = activeDirectCall.callerUid === currentUser.uid;
    const stillRinging = activeDirectCall.status === 'ringing';
    const nextStatus = isCaller && stillRinging ? 'missed' : 'ended';
    const historyStatus: CallHistoryStatus =
      nextStatus === 'missed'
        ? 'missed'
        : directDurationSec > 0
          ? 'completed'
          : 'missed';

    if (!loggedHistoryCallIdsRef.current.has(activeDirectCall.id)) {
      loggedHistoryCallIdsRef.current.add(activeDirectCall.id);
      void recordDirectCallHistory({
        callId: activeDirectCall.id,
        chatId: activeDirectCall.chatId,
        senderUid: currentUser.uid,
        meta: {
          callType: activeDirectCall.callType,
          status: historyStatus,
          durationSec: directDurationSec,
          callerUid: activeDirectCall.callerUid,
          calleeUid: activeDirectCall.calleeUid,
        },
      });
    }

    if (
      sharedWorldSessionRef.current?.status === 'active'
    ) {
      void returnCallToNormalMode({
        target: { kind: 'direct', id: activeDirectCall.id },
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

    await updateDirectCallStatus(activeDirectCall.id, {
      status: nextStatus,
      durationSec: directDurationSec,
      endedByUid: currentUser.uid,
    });
    ringtoneService.playEndedChime();
    await teardownDirectController();
    setActiveDirectCallId(null);
  }, [activeDirectCall, currentUser, directDurationSec, teardownDirectController]);

  // Listen to Service Worker Accept / Decline actions from OS notification shade
  useEffect(() => {
    if (!currentUser) return;
    return subscribeCallNotificationActions((callId, action) => {
      const target = directCalls.find((c) => c.id === callId);
      if (!target || target.status !== 'ringing') return;
      if (action === 'accept') {
        void handleAcceptIncomingCall(target);
      } else if (action === 'decline') {
        void handleDeclineIncomingCall(target);
      }
    });
  }, [currentUser, directCalls, handleAcceptIncomingCall, handleDeclineIncomingCall]);

  // Group Hangout Call handlers
  const handleJoinCall = async (roomId: string, options?: { video?: boolean }) => {
    if (!currentUser || isJoiningCall) return;
    if (activeDirectCallId) {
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
            getRealityProcessor().setRawTrack(track);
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
      setActiveCallRoomId(roomId);
      setIsCallMuted(!res.micGranted);
      setIsCallVideoOn(Boolean(options?.video && res.camGranted));
      setIsCallSpeakerOn(true);
      setCallFacingMode('user');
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
    setIsCallMuted(nextMuted);
    await callManagerRef.current.setMuted(nextMuted);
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
              void getRealityProcessor().setAppliedSettings(reverted);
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
              void getRealityProcessor().setAppliedSettings(reverted);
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
      getRealityProcessor,
      showToast,
    ],
  );

  if (!authReady || profileLoading) {
    return <SplashScreen exiting={false} />;
  }

  if (!firebaseUser || !currentUser) {
    return (
      <>
        <AuthScreens
          firebaseUser={firebaseUser}
          needsOnboarding={Boolean(firebaseUser && !currentUser)}
          darkMode={isDark}
          onToggleTheme={toggleDarkLight}
          onProfileCreated={() => {}}
        />
        {!splashDone && <SplashScreen exiting={splashExiting} />}
      </>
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
      {!splashDone && <SplashScreen exiting={splashExiting} />}
      <AmbientBackdrop variant="app" />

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
            const next = !directMuted;
            setDirectMuted(next);
            directControllerRef.current?.setMuted(next);
            const isCaller = activeDirectCall.callerUid === currentUser.uid;
            void updateDirectCallStatus(
              activeDirectCall.id,
              isCaller ? { callerMuted: next } : { calleeMuted: next },
            );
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
      )}

      {callBlockReportTarget && (
        <BlockReportModal
          myUid={currentUser.uid}
          targetUid={callBlockReportTarget.uid}
          targetUser={usersMap[callBlockReportTarget.uid]}
          contextType={callBlockReportTarget.contextType}
          contextId={callBlockReportTarget.contextId}
          isAlreadyBlocked={blockedUidSet.has(callBlockReportTarget.uid)}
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
      )}

      {/* Call Status Toast */}
      {callToast && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-[95] zapp-card px-4 py-2 rounded-2xl text-xs font-semibold shadow-xl border backdrop-blur-md zapp-enter">
          {callToast}
        </div>
      )}

      {/* 3-Zone Top Navigation Bar */}
      <header className="zapp-nav h-16 px-4 sm:px-6 border-b backdrop-blur-xl flex items-center justify-between gap-8 sticky top-0 z-30">
        {/* Zone 1: Brand wordmark */}
        <button
          type="button"
          onClick={() => setNav('rooms')}
          className="flex items-center gap-2.5 whitespace-nowrap shrink-0 transition-transform active:scale-95"
        >
          <div
            className="w-8 h-8 rounded-lg flex items-center justify-center"
            style={{
              background: 'linear-gradient(135deg, var(--zapp-primary), var(--zapp-secondary))',
              boxShadow: '0 6px 16px -4px rgba(var(--zapp-glow-rgb), 0.6)',
            }}
          >
            <Zap className="w-4 h-4 text-white fill-white" />
          </div>
          <span className="text-lg font-extrabold tracking-tight font-display">Zapp</span>
        </button>

        {/* Zone 2: Primary Desktop Nav Links */}
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
          {(
            [
              { id: 'rooms', label: 'Rooms' },
              { id: 'chats', label: 'Chats' },
              {
                id: 'gaming',
                label: `Gaming World${incomingGamingInvites.length > 0 ? ` (${incomingGamingInvites.length})` : ''}`,
              },
              {
                id: 'friends',
                label: `Friends${incomingRequests.length > 0 ? ` (${incomingRequests.length})` : ''}`,
              },
              { id: 'profile', label: 'Settings' },
            ] as { id: MainNav; label: string }[]
          ).map((item) => {
            const active = nav === item.id;
            const isGaming = item.id === 'gaming';
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setNav(item.id)}
                style={active ? { borderColor: 'var(--zapp-primary)', color: 'var(--zapp-text)' } : undefined}
                className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors inline-flex items-center gap-1.5 ${
                  active
                    ? 'font-semibold'
                    : 'border-transparent text-[var(--zapp-muted)] hover:text-[var(--zapp-text)]'
                }`}
              >
                {isGaming && <Gamepad2 className="w-4 h-4 zapp-icon-accent" />}
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Install + Theme + Profile Trigger */}
        <div className="flex items-center gap-2 shrink-0">
          <PWAInstallButton variant="compact" />
          <button
            type="button"
            onClick={toggleDarkLight}
            aria-label="Toggle theme"
            className="zapp-btn-secondary min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center"
          >
            {isDark ? <Sun className="w-4 h-4 zapp-icon-accent" /> : <Moon className="w-4 h-4 zapp-icon-accent" />}
          </button>
          <button
            type="button"
            onClick={() => setNav('profile')}
            className="flex items-center gap-2 pl-1.5 pr-2.5 py-1 rounded-xl hover:bg-[var(--zapp-surface)] transition-colors"
          >
            <UserAvatar photoUrl={currentUser.photoUrl} name={currentUser.displayName} size="xs" />
            <span className="hidden sm:inline text-xs font-semibold max-w-[110px] truncate">
              {currentUser.displayName}
            </span>
          </button>
        </div>
      </header>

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
      <main className="relative z-10 flex-1">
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
            onSelectChat={setActiveChatId}
            onStartFriendChat={(uid) => void handleOpenFriendChat(uid)}
            onStartDirectCall={(chatId, uid, callType) =>
              void handleStartDirectCall(chatId, uid, callType)
            }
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
            currentUser={currentUser}
            darkMode={isDark}
            onToggleTheme={toggleDarkLight}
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
      </main>

      {/* Mobile Bottom Tab Bar */}
      <nav className="zapp-nav md:hidden fixed bottom-0 left-0 right-0 z-40 h-16 backdrop-blur-xl border-t grid grid-cols-5 items-center px-1">
        {(
          [
            { id: 'rooms', label: 'Rooms', icon: UsersRound },
            { id: 'chats', label: 'Chats', icon: MessageSquare },
            {
              id: 'gaming',
              label: incomingGamingInvites.length > 0 ? `Gaming (${incomingGamingInvites.length})` : 'Gaming',
              icon: Gamepad2,
            },
            {
              id: 'friends',
              label: `Friends${incomingRequests.length > 0 ? ` (${incomingRequests.length})` : ''}`,
              icon: Users,
            },
            { id: 'profile', label: 'Settings', icon: SettingsIcon },
          ] as { id: MainNav; label: string; icon: React.ComponentType<{ className?: string }> }[]
        ).map((tab) => {
          const Icon = tab.icon;
          const active = nav === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setNav(tab.id)}
              className="flex flex-col items-center justify-center h-full transition-transform active:scale-95"
            >
              <span
                className={`flex flex-col items-center justify-center px-2.5 py-1 rounded-xl transition-all ${
                  active
                    ? 'zapp-btn-primary'
                    : 'text-[var(--zapp-muted)]'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[10px] font-semibold mt-0.5 whitespace-nowrap">
                  {tab.label}
                </span>
              </span>
            </button>
          );
        })}
      </nav>
      <OfflineIndicator />
    </div>
  );
}
