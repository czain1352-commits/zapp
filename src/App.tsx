import React, { useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import { Loader2, MessageSquare, Moon, Sun, User as UserIcon, Users, UsersRound, Zap } from 'lucide-react';
import { UserAvatar } from './components/UserAvatar';
import { auth, testConnection } from './core/firebase';
import { AuthScreens } from './features/auth/AuthScreens';
import { ChatView } from './features/chat/ChatView';
import { FriendsView } from './features/friends/FriendsView';
import { ActiveCallStrip } from './features/hangout/CallPanel';
import { ProfileView } from './features/profile/ProfileView';
import { RoomsView } from './features/rooms/RoomsView';
import {
  AppUser,
  CallParticipant,
  ChatThread,
  FriendLink,
  FriendRequest,
  HangoutRoom,
} from './models/types';
import { subscribeCallParticipants, VoiceCallManager } from './services/callService';
import { getOrCreateDirectChat, subscribeUserChats } from './services/chatService';
import {
  subscribeFriends,
  subscribeIncomingRequests,
  subscribeOutgoingRequests,
} from './services/friendService';
import { subscribeUserRooms } from './services/roomService';
import { fetchUsersMap, subscribeUserProfile } from './services/userService';

type MainNav = 'chats' | 'rooms' | 'friends' | 'profile';

export default function App() {
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return localStorage.getItem('zapp_theme') === 'dark';
  });

  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [currentUser, setCurrentUser] = useState<AppUser | null>(null);

  const [nav, setNav] = useState<MainNav>('rooms');
  const [activeChatId, setActiveChatId] = useState<string | null>(null);
  const [activeRoomId, setActiveRoomId] = useState<string | null>(null);

  const [friendLinks, setFriendLinks] = useState<FriendLink[]>([]);
  const [incomingRequests, setIncomingRequests] = useState<FriendRequest[]>([]);
  const [outgoingRequests, setOutgoingRequests] = useState<FriendRequest[]>([]);
  const [chats, setChats] = useState<ChatThread[]>([]);
  const [rooms, setRooms] = useState<HangoutRoom[]>([]);
  const [usersMap, setUsersMap] = useState<Record<string, AppUser>>({});

  // Persistent voice call state
  const callManagerRef = useRef<VoiceCallManager | null>(null);
  const [activeCallRoomId, setActiveCallRoomId] = useState<string | null>(null);
  const [callParticipants, setCallParticipants] = useState<CallParticipant[]>([]);
  const [isJoiningCall, setIsJoiningCall] = useState(false);
  const [isCallMuted, setIsCallMuted] = useState(false);
  const [micNotice, setMicNotice] = useState('');
  const prevIncomingCountRef = useRef(0);

  useEffect(() => {
    void testConnection();
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
      localStorage.setItem('zapp_theme', 'dark');
    } else {
      root.classList.remove('dark');
      localStorage.setItem('zapp_theme', 'light');
    }
  }, [darkMode]);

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

  // Core authenticated real-time subscriptions
  useEffect(() => {
    if (!authReady || !currentUser) return;
    const uid = currentUser.uid;
    const unsubFriends = subscribeFriends(uid, setFriendLinks);
    const unsubIn = subscribeIncomingRequests(uid, setIncomingRequests);
    const unsubOut = subscribeOutgoingRequests(uid, setOutgoingRequests);
    const unsubChats = subscribeUserChats(uid, setChats);
    const unsubRooms = subscribeUserRooms(uid, setRooms);

    return () => {
      unsubFriends();
      unsubIn();
      unsubOut();
      unsubChats();
      unsubRooms();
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

  // Resolve profiles for all UIDs referenced in friends, requests, chats, and rooms
  const referencedUidsKey = useMemo(() => {
    const set = new Set<string>();
    if (currentUser) set.add(currentUser.uid);
    friendLinks.forEach((f) => set.add(f.friendUid));
    incomingRequests.forEach((r) => set.add(r.fromUid));
    outgoingRequests.forEach((r) => set.add(r.toUid));
    chats.forEach((c) => c.members.forEach((m) => set.add(m)));
    rooms.forEach((r) => r.members.forEach((m) => set.add(m)));
    return Array.from(set).sort().join(',');
  }, [currentUser, friendLinks, incomingRequests, outgoingRequests, chats, rooms]);

  useEffect(() => {
    if (!currentUser || !referencedUidsKey) return;
    const needed = referencedUidsKey.split(',').filter((uid) => uid && !usersMap[uid]);
    if (needed.length === 0) return;
    void fetchUsersMap(needed).then((fetched) => {
      setUsersMap((prev) => ({ ...prev, ...fetched }));
    });
  }, [referencedUidsKey, currentUser, usersMap]);

  // Subscribe to call participants while connected to a voice call
  useEffect(() => {
    if (!activeCallRoomId) {
      setCallParticipants([]);
      return;
    }
    return subscribeCallParticipants(activeCallRoomId, setCallParticipants);
  }, [activeCallRoomId]);

  // Clean up active voice call on unmount or sign out
  useEffect(() => {
    if (!currentUser && callManagerRef.current) {
      void callManagerRef.current.leave();
      callManagerRef.current = null;
      setActiveCallRoomId(null);
    }
  }, [currentUser]);

  const handleJoinCall = async (roomId: string) => {
    if (!currentUser || isJoiningCall) return;
    setIsJoiningCall(true);
    setMicNotice('');
    try {
      if (callManagerRef.current) {
        await callManagerRef.current.leave();
      }
      const manager = new VoiceCallManager(roomId, currentUser.uid);
      callManagerRef.current = manager;
      const { micGranted } = await manager.join();
      setActiveCallRoomId(roomId);
      setIsCallMuted(!micGranted);
      if (!micGranted) {
        setMicNotice('Microphone access was blocked — joined in listen-only muted mode.');
      }
    } finally {
      setIsJoiningCall(false);
    }
  };

  const handleLeaveCall = async () => {
    if (callManagerRef.current) {
      await callManagerRef.current.leave();
      callManagerRef.current = null;
    }
    setActiveCallRoomId(null);
    setIsCallMuted(false);
    setMicNotice('');
  };

  const handleToggleCallMute = async () => {
    if (!callManagerRef.current) return;
    const nextMuted = !isCallMuted;
    setIsCallMuted(nextMuted);
    await callManagerRef.current.setMuted(nextMuted);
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

  if (!authReady || profileLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F8F7FB] dark:bg-[#0B0A10]">
        <div className="flex items-center gap-3 text-violet-600 dark:text-violet-400">
          <Loader2 className="w-6 h-6 animate-spin" />
          <span className="font-display font-bold text-lg">Zapp</span>
        </div>
      </div>
    );
  }

  if (!firebaseUser || !currentUser) {
    return (
      <AuthScreens
        firebaseUser={firebaseUser}
        needsOnboarding={Boolean(firebaseUser && !currentUser)}
        darkMode={darkMode}
        onToggleTheme={() => setDarkMode((v) => !v)}
        onProfileCreated={() => {}}
      />
    );
  }

  const activeCallRoom = rooms.find((r) => r.id === activeCallRoomId);

  return (
    <div className="min-h-screen flex flex-col bg-[#F8F7FB] dark:bg-[#0B0A10] text-[#14111E] dark:text-[#F4F2FA]">
      {/* 3-Zone Top Navigation Bar */}
      <header className="h-16 px-4 sm:px-6 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#110F1A] flex items-center justify-between gap-8 sticky top-0 z-30">
        {/* Zone 1: Brand wordmark */}
        <button
          type="button"
          onClick={() => setNav('rooms')}
          className="flex items-center gap-2.5 whitespace-nowrap shrink-0"
        >
          <div className="w-8 h-8 rounded-lg bg-violet-600 flex items-center justify-center">
            <Zap className="w-4 h-4 text-white fill-white" />
          </div>
          <span className="text-lg font-extrabold tracking-tight font-display">Zapp</span>
        </button>

        {/* Zone 2: Primary Desktop Nav Links */}
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
          <button
            type="button"
            onClick={() => setNav('rooms')}
            className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
              nav === 'rooms'
                ? 'border-violet-600 text-violet-700 dark:text-violet-300 font-semibold'
                : 'border-transparent text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Rooms
          </button>
          <button
            type="button"
            onClick={() => setNav('chats')}
            className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
              nav === 'chats'
                ? 'border-violet-600 text-violet-700 dark:text-violet-300 font-semibold'
                : 'border-transparent text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Chats
          </button>
          <button
            type="button"
            onClick={() => setNav('friends')}
            className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
              nav === 'friends'
                ? 'border-violet-600 text-violet-700 dark:text-violet-300 font-semibold'
                : 'border-transparent text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Friends{incomingRequests.length > 0 ? ` (${incomingRequests.length})` : ''}
          </button>
          <button
            type="button"
            onClick={() => setNav('profile')}
            className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
              nav === 'profile'
                ? 'border-violet-600 text-violet-700 dark:text-violet-300 font-semibold'
                : 'border-transparent text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Profile
          </button>
        </nav>

        {/* Zone 3: Theme + Profile Trigger */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setDarkMode((v) => !v)}
            aria-label="Toggle theme"
            className="min-h-[40px] min-w-[40px] rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition-colors"
          >
            {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={() => setNav('profile')}
            className="flex items-center gap-2 pl-1.5 pr-2.5 py-1 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <UserAvatar photoUrl={currentUser.photoUrl} name={currentUser.displayName} size="xs" />
            <span className="hidden sm:inline text-xs font-semibold max-w-[110px] truncate">
              {currentUser.displayName}
            </span>
          </button>
        </div>
      </header>

      {/* Show persistent call strip outside Rooms view if user navigates while on a call */}
      {activeCallRoomId && activeCallRoom && nav !== 'rooms' && (
        <ActiveCallStrip
          roomName={activeCallRoom.name}
          participants={callParticipants}
          isMuted={isCallMuted}
          onToggleMute={() => void handleToggleCallMute()}
          onLeave={() => void handleLeaveCall()}
        />
      )}

      {/* Main Content */}
      <main className="flex-1">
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
            micNotice={micNotice}
            onSelectRoom={setActiveRoomId}
            onJoinCall={(roomId) => void handleJoinCall(roomId)}
            onLeaveCall={() => void handleLeaveCall()}
            onToggleCallMute={() => void handleToggleCallMute()}
          />
        )}

        {nav === 'chats' && (
          <ChatView
            currentUser={currentUser}
            chats={chats}
            activeChatId={activeChatId}
            usersMap={usersMap}
            friends={friendsList}
            onSelectChat={setActiveChatId}
            onStartFriendChat={(uid) => void handleOpenFriendChat(uid)}
          />
        )}

        {nav === 'friends' && (
          <FriendsView
            currentUser={currentUser}
            friends={friendsList}
            incomingRequests={incomingRequests}
            outgoingRequests={outgoingRequests}
            usersMap={usersMap}
            onOpenChat={(uid) => void handleOpenFriendChat(uid)}
          />
        )}

        {nav === 'profile' && (
          <ProfileView
            currentUser={currentUser}
            darkMode={darkMode}
            onToggleTheme={() => setDarkMode((v) => !v)}
          />
        )}
      </main>

      {/* Mobile Bottom Tab Bar */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-16 bg-white/95 dark:bg-[#110F1A]/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 grid grid-cols-4 items-center">
        <button
          type="button"
          onClick={() => setNav('rooms')}
          className={`flex flex-col items-center justify-center h-full ${
            nav === 'rooms' ? 'text-violet-600 dark:text-violet-400' : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          <UsersRound className="w-5 h-5" />
          <span className="text-[10px] font-semibold mt-0.5">Rooms</span>
        </button>
        <button
          type="button"
          onClick={() => setNav('chats')}
          className={`flex flex-col items-center justify-center h-full ${
            nav === 'chats' ? 'text-violet-600 dark:text-violet-400' : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          <MessageSquare className="w-5 h-5" />
          <span className="text-[10px] font-semibold mt-0.5">Chats</span>
        </button>
        <button
          type="button"
          onClick={() => setNav('friends')}
          className={`flex flex-col items-center justify-center h-full ${
            nav === 'friends' ? 'text-violet-600 dark:text-violet-400' : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          <Users className="w-5 h-5" />
          <span className="text-[10px] font-semibold mt-0.5">
            Friends{incomingRequests.length > 0 ? ` (${incomingRequests.length})` : ''}
          </span>
        </button>
        <button
          type="button"
          onClick={() => setNav('profile')}
          className={`flex flex-col items-center justify-center h-full ${
            nav === 'profile' ? 'text-violet-600 dark:text-violet-400' : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          <UserIcon className="w-5 h-5" />
          <span className="text-[10px] font-semibold mt-0.5">Profile</span>
        </button>
      </nav>
    </div>
  );
}
