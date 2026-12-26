import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bell,
  Gamepad2,
  Home,
  Lock,
  MessageSquare,
  Palette,
  Phone,
  Plus,
  Search,
  Settings,
  Shield,
  Trash2,
  Trophy,
  UserPlus,
  Users,
  Video,
  X,
} from 'lucide-react';
import { WallpaperCanvas } from '../../components/AmbientBackdrop';
import { RoomIconBadge, UserAvatar } from '../../components/UserAvatar';
import {
  AuroraHeroBanner,
  GlassSurface,
  NeonPillButton,
  SearchPillInput,
  SheetModalFrame,
} from '../../components/ui';
import { ROOM_ICONS } from '../../core/constants';
import {
  AppUser,
  CallParticipant,
  ChatAttachment,
  ChatMessage,
  HangoutRoom,
  StickerMessageMeta,
  VoiceMessageMeta,
} from '../../models/types';
import { RealityRuntimeStats, RealitySettings } from '../reality/realityTypes';
import { ensurePreviousWeekSummaryPosted } from '../../services/leaderboardService';
import {
  createHangoutRoom,
  deleteHangoutRoom,
  deleteRoomMessage,
  deleteRoomMessageForMe,
  markRoomMessagesSeen,
  sendRoomMessage,
  sendRoomRichMessage,
  subscribeRoomMessages,
  toggleRoomReaction,
  updateRoomMembers,
} from '../../services/roomService';
import { dispatchCrossDeviceNotification } from '../../services/notificationService';
import { loadCommSettings } from '../../services/commSettingsService';
import { useZappTheme } from '../../theme/ThemeProvider';
import { WoodenLeafCorner } from '../../components/WoodenNatureDecor';
import { MaterialDecorCorner } from '../../components/MaterialDecor';
import { ChatComposer } from '../chat/ChatComposer';
const loadChatWallpaperModal = () =>
  import('../chat/ChatWallpaperModal').then((m) => ({ default: m.ChatWallpaperModal }));
const ChatWallpaperModal = React.lazy(loadChatWallpaperModal);
import { MessageBubble } from '../chat/ChatView';
import { formatZappTextPreview } from '../chat/zappEmojis';
const loadGamesPanel = () =>
  import('../games/GamesPanel').then((m) => ({ default: m.GamesPanel }));
const GamesPanel = React.lazy(loadGamesPanel);
import { ActiveCallStrip, CallPanel } from '../hangout/CallPanel';
import { SharedWorldControllerProps } from '../hangout/SharedWorldControls';
const loadLeaderboardTab = () =>
  import('../leaderboard/LeaderboardTab').then((m) => ({ default: m.LeaderboardTab }));
const LeaderboardTab = React.lazy(loadLeaderboardTab);
const loadBrainGamesHub = () =>
  import('../roomGames/BrainGamesHub').then((m) => ({ default: m.BrainGamesHub }));
const BrainGamesHub = React.lazy(loadBrainGamesHub);
const loadConnectedGamesHub = () =>
  import('./ConnectedGamesHub').then((m) => ({ default: m.ConnectedGamesHub }));
const ConnectedGamesHub = React.lazy(loadConnectedGamesHub);
import {
  subscribeMyGameInvites,
  subscribePublishedGames,
} from '../../services/connectedGamesService';

const prefetchRoomTab = (tab: RoomTab) => {
  if (tab === 'hangout') {
    void loadGamesPanel();
    void loadBrainGamesHub();
  } else if (tab === 'leaderboard') {
    void loadLeaderboardTab();
  } else if (tab === 'chat') {
    void loadChatWallpaperModal();
  }
};

type RoomTab = 'overview' | 'chat' | 'hangout' | 'members' | 'leaderboard' | 'settings';

const ROOM_TABS: readonly {
  id: RoomTab;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'overview', label: 'Overview', shortLabel: 'Overview', icon: Home },
  { id: 'chat', label: 'Chat', shortLabel: 'Chat', icon: MessageSquare },
  { id: 'hangout', label: 'Games & Call', shortLabel: 'Games', icon: Gamepad2 },
  { id: 'members', label: 'Members', shortLabel: 'Members', icon: Users },
  { id: 'leaderboard', label: 'Leaderboard', shortLabel: 'Ranks', icon: Trophy },
  { id: 'settings', label: 'Settings', shortLabel: 'Settings', icon: Settings },
];

export const RoomsView: React.FC<{
  currentUser: AppUser;
  rooms: HangoutRoom[];
  activeRoomId: string | null;
  friends: AppUser[];
  usersMap: Record<string, AppUser>;
  activeCallRoomId: string | null;
  callParticipants: CallParticipant[];
  isJoiningCall: boolean;
  isCallMuted: boolean;
  isCallVideoOn: boolean;
  isCallSpeakerOn: boolean;
  callFacingMode: 'user' | 'environment';
  localCallStream: MediaStream | null;
  remoteCallStreams: Record<string, MediaStream>;
  micNotice: string;
  onSelectRoom: (roomId: string | null) => void;
  onJoinCall: (roomId: string, options?: { video?: boolean }) => void;
  onLeaveCall: () => void;
  onToggleCallMute: () => void;
  onToggleCallVideo: () => void;
  onSwitchCallCamera: () => void;
  onToggleCallSpeaker: () => void;
  reality?: {
    appliedSettings: RealitySettings;
    stats: RealityRuntimeStats;
    onApplySettings: (next: RealitySettings) => void;
    onBindPreview: (canvas: HTMLCanvasElement | null, settings: RealitySettings | null) => void;
    onRequestVlogPermission?: () => Promise<'granted' | 'denied'>;
    onResetVlogView?: () => void;
  };
  sharedWorld?: SharedWorldControllerProps;
  createRoomRequestKey?: number;
}> = ({
  currentUser,
  rooms,
  activeRoomId,
  friends,
  usersMap,
  activeCallRoomId,
  callParticipants,
  isJoiningCall,
  isCallMuted,
  isCallVideoOn,
  isCallSpeakerOn,
  callFacingMode,
  localCallStream,
  remoteCallStreams,
  micNotice,
  onSelectRoom,
  onJoinCall,
  onLeaveCall,
  onToggleCallMute,
  onToggleCallVideo,
  onSwitchCallCamera,
  onToggleCallSpeaker,
  reality,
  sharedWorld,
  createRoomRequestKey = 0,
}) => {
  const { state, isWoodenNature, isMaterialSkin, visualSkin, activeMaterial } = useZappTheme();
  const isAnyMaterial = isWoodenNature || isMaterialSkin;
  const [roomTab, setRoomTab] = useState<RoomTab>('overview');

  useEffect(() => {
    const warm = () => {
      void loadConnectedGamesHub();
      void loadGamesPanel();
      void loadLeaderboardTab();
      void loadBrainGamesHub();
      void loadChatWallpaperModal();
    };
    const w = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof w.requestIdleCallback === 'function') {
      const id = w.requestIdleCallback(warm, { timeout: 350 });
      return () => w.cancelIdleCallback?.(id);
    }
    const t = window.setTimeout(warm, 250);
    return () => window.clearTimeout(t);
  }, []);
  const [roomSearch, setRoomSearch] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showWallpaperModal, setShowWallpaperModal] = useState(false);
  const [composerNotice, setComposerNotice] = useState('');
  const [isPlayingBrainGame, setIsPlayingBrainGame] = useState(false);
  const [connectedGamesOpen, setConnectedGamesOpen] = useState(false);
  const [publishedGamesCount, setPublishedGamesCount] = useState(0);
  const [pendingGameInvitesCount, setPendingGameInvitesCount] = useState(0);

  // Create room form state
  const [newRoomName, setNewRoomName] = useState('');
  const [newRoomIcon, setNewRoomIcon] = useState<string>(ROOM_ICONS[0].id);
  const [selectedFriends, setSelectedFriends] = useState<string[]>([]);
  const [creatingRoom, setCreatingRoom] = useState(false);

  const bottomRef = useRef<HTMLDivElement>(null);
  const messageListRef = useRef<HTMLDivElement>(null);
  const usersMapRef = useRef(usersMap);
  usersMapRef.current = usersMap;
  const checkedSummaryRoomsRef = useRef<Set<string>>(new Set());

  const activeRoom = rooms.find((r) => r.id === activeRoomId) || null;
  const activeCallRoom = rooms.find((r) => r.id === activeCallRoomId) || null;
  const isRoomAdmin = Boolean(activeRoom && activeRoom.adminUid === currentUser.uid);

  const filteredRooms = useMemo(() => {
    const q = roomSearch.trim().toLowerCase();
    const list = q ? rooms.filter((r) => r.name.toLowerCase().includes(q)) : rooms;
    return [...list].sort((a, b) => {
      if (a.id === activeCallRoomId) return -1;
      if (b.id === activeCallRoomId) return 1;
      const aMs = a.updatedAt?.toMillis?.() ?? 0;
      const bMs = b.updatedAt?.toMillis?.() ?? 0;
      return bMs - aMs;
    });
  }, [rooms, roomSearch, activeCallRoomId]);

  const unjoinedFriends = useMemo(
    () => (activeRoom ? friends.filter((f) => !activeRoom.members.includes(f.uid)) : []),
    [activeRoom, friends],
  );

  useEffect(() => {
    if (!composerNotice) return;
    const t = setTimeout(() => setComposerNotice(''), 4000);
    return () => clearTimeout(t);
  }, [composerNotice]);

  useEffect(() => {
    setRoomTab((prev) => (prev === 'hangout' ? prev : 'overview'));
    setIsPlayingBrainGame(false);
    if (activeRoomId) setConnectedGamesOpen(false);
  }, [activeRoomId]);

  useEffect(() => {
    const unsubGames = subscribePublishedGames((list) => setPublishedGamesCount(list.length));
    const unsubInvites = subscribeMyGameInvites(currentUser.uid, (list) => {
      const now = Date.now();
      setPendingGameInvitesCount(
        list.filter((i) => i.status === 'pending' && i.expiresAtMs > now).length,
      );
    });
    return () => {
      unsubGames();
      unsubInvites();
    };
  }, [currentUser.uid]);

  useEffect(() => {
    if (!createRoomRequestKey) return;
    setShowCreateModal(true);
  }, [createRoomRequestKey]);

  useEffect(() => {
    if (!activeRoomId) {
      setMessages([]);
      return;
    }
    const unsub = subscribeRoomMessages(activeRoomId, (msgs) => {
      setMessages(msgs);
      if (loadCommSettings().readReceiptsEnabled) {
        void markRoomMessagesSeen(activeRoomId, currentUser.uid, msgs);
      }
    });
    return unsub;
  }, [activeRoomId, currentUser.uid]);

  useEffect(() => {
    if (!activeRoomId || checkedSummaryRoomsRef.current.has(activeRoomId)) return;
    checkedSummaryRoomsRef.current.add(activeRoomId);
    void ensurePreviousWeekSummaryPosted(activeRoomId, currentUser.uid, usersMapRef.current);
  }, [activeRoomId, currentUser.uid]);

  useEffect(() => {
    if (roomTab === 'chat' && messageListRef.current) {
      messageListRef.current.scrollTo({
        top: messageListRef.current.scrollHeight,
        behavior: 'smooth',
      });
    }
  }, [messages.length, roomTab]);

  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRoomName.trim() || creatingRoom) return;
    setCreatingRoom(true);
    try {
      const id = await createHangoutRoom({
        name: newRoomName,
        icon: newRoomIcon,
        adminUid: currentUser.uid,
        memberUids: selectedFriends,
      });
      setNewRoomName('');
      setSelectedFriends([]);
      setShowCreateModal(false);
      onSelectRoom(id);
      setRoomTab('overview');
    } catch (err) {
      setComposerNotice((err as Error)?.message || 'Could not create room.');
    } finally {
      setCreatingRoom(false);
    }
  };

  const notifyRoomMembers = (previewBody: string) => {
    if (!activeRoom) return;
    const otherMembers = activeRoom.members.filter((m) => m !== currentUser.uid);
    if (otherMembers.length === 0) return;
    void dispatchCrossDeviceNotification({
      recipientUids: otherMembers,
      senderUid: currentUser.uid,
      senderName: currentUser.displayName,
      kind: 'room_message',
      title: activeRoom.name,
      body: `${currentUser.displayName}: ${previewBody.trim().slice(0, 140)}`,
      targetType: 'room',
      targetId: activeRoom.id,
      tag: `zapp-room-${activeRoom.id}-${Date.now().toString(36)}`,
    });
  };

  const handleSendRoomText = async (msg: string) => {
    if (!activeRoom || !msg.trim()) return;
    await sendRoomMessage(activeRoom.id, currentUser.uid, msg);
    notifyRoomMembers(formatZappTextPreview(msg));
  };

  const handleSendRoomVoice = async (voiceMeta: VoiceMessageMeta) => {
    if (!activeRoom) return;
    const preview = await sendRoomRichMessage(activeRoom.id, currentUser.uid, {
      messageType: 'voice',
      voiceMeta,
    });
    notifyRoomMembers(preview);
  };

  const handleSendRoomSticker = async (stickerMeta: StickerMessageMeta) => {
    if (!activeRoom) return;
    const preview = await sendRoomRichMessage(activeRoom.id, currentUser.uid, {
      messageType: 'sticker',
      stickerMeta,
    });
    notifyRoomMembers(preview);
  };

  const handleSendRoomMedia = async (params: {
    messageType: 'media' | 'file';
    attachments: ChatAttachment[];
    caption: string;
  }) => {
    if (!activeRoom) return;
    const preview = await sendRoomRichMessage(activeRoom.id, currentUser.uid, {
      messageType: params.messageType,
      attachments: params.attachments,
      caption: params.caption,
    });
    notifyRoomMembers(preview);
  };

  const toggleFriendSelection = (uid: string) => {
    setSelectedFriends((prev) =>
      prev.includes(uid) ? prev.filter((x) => x !== uid) : [...prev, uid],
    );
  };

  const roomWallpaperKey = activeRoom ? `room_${activeRoom.id}` : '';
  const activeRoomWallpaper = activeRoom
    ? state.chatAppearance.perChatWallpapers[roomWallpaperKey] || state.chatAppearance.defaultWallpaper
    : state.chatAppearance.defaultWallpaper;

  const renderFriendInviteBlock = () => (
    <div className="space-y-2.5">
      {unjoinedFriends.length === 0 ? (
        <p className="text-xs text-[var(--zapp-muted)]">
          All of your current friends are already members of this room.
        </p>
      ) : (
        <div className="divide-y divide-[var(--zapp-border)] rounded-xl border border-[var(--zapp-border)] bg-[var(--zapp-surface)] overflow-hidden">
          {unjoinedFriends.map((f) => (
            <div key={f.uid} className="px-3.5 py-2.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <UserAvatar photoUrl={f.photoUrl} name={f.displayName} size="xs" />
                <div className="min-w-0">
                  <p className="text-sm font-medium truncate">{f.displayName}</p>
                  <p className="text-[11px] text-[var(--zapp-muted)] truncate">@{f.username}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void updateRoomMembers(activeRoom!.id, [...activeRoom!.members, f.uid])}
                className="zapp-btn-primary min-h-[36px] px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
              >
                <UserPlus className="w-3.5 h-3.5" />
                Invite
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );

  return (
    <div className="h-full min-h-0 overflow-hidden flex zapp-enter">
      {/* A. Rooms Home (Sidebar / Mobile list) */}
      <aside
        className={`${
          activeRoomId || connectedGamesOpen ? 'hidden md:flex' : 'flex'
        } ${
          isAnyMaterial
            ? isWoodenNature
              ? 'wn-parchment border-[#8f5120]'
              : 'wn-parchment border-[var(--mat-divider)]'
            : 'zapp-glass border-[var(--zapp-border)]'
        } w-full md:w-72 lg:w-80 shrink-0 flex-col border-r`}
      >
        <div className="p-4 border-b border-[var(--zapp-border)] space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-extrabold tracking-tight text-[var(--zapp-text)]">
                My Rooms
              </h2>
              <p className="text-xs text-[var(--zapp-text-muted)] tabular-nums">
                {rooms.length} {rooms.length === 1 ? 'room' : 'rooms'}
              </p>
            </div>
            <NeonPillButton
              variant="primary"
              size="sm"
              leadingIcon={<Plus className="w-4 h-4" />}
              onClick={() => setShowCreateModal(true)}
            >
              New Room
            </NeonPillButton>
          </div>

          <SearchPillInput
            value={roomSearch}
            onChange={(e) => setRoomSearch(e.target.value)}
            onClear={() => setRoomSearch('')}
            placeholder="Search rooms..."
            aria-label="Search rooms"
          />

          {/* Independent CONNECTED GAMES Category */}
          <button
            type="button"
            onMouseEnter={() => void loadConnectedGamesHub()}
            onTouchStart={() => void loadConnectedGamesHub()}
            onFocus={() => void loadConnectedGamesHub()}
            onClick={() => {
              onSelectRoom(null);
              setConnectedGamesOpen(true);
            }}
            className={`w-full px-3.5 py-2.5 rounded-2xl flex items-center justify-between gap-2.5 text-left transition-all border ${
              connectedGamesOpen
                ? isAnyMaterial
                  ? 'wn-chat-row-selected'
                  : 'bg-cyan-500/18 border-cyan-400/55 shadow-[0_0_16px_rgba(34,211,238,0.18)]'
                : isWoodenNature
                  ? 'bg-[#fff7e6] border-[#c79b67] hover:bg-[#fce9be]'
                  : isMaterialSkin
                    ? 'wn-chat-list-row border border-[var(--mat-divider)]'
                    : 'bg-[var(--zapp-surface)]/80 border-[var(--zapp-border)] hover:border-cyan-400/35'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                  isAnyMaterial
                    ? isWoodenNature
                      ? 'wn-wood-plank border border-[#382013]'
                      : 'wn-wood-plank border border-[var(--mat-bar-border)]'
                    : 'bg-cyan-500/15 border border-cyan-400/35'
                }`}
              >
                <Gamepad2
                  className={`w-4 h-4 ${
                    isWoodenNature ? 'text-[#ffca45]' : isMaterialSkin ? '' : 'text-cyan-400'
                  }`}
                  style={!isWoodenNature && isMaterialSkin && activeMaterial ? { color: activeMaterial.preview.highlightColor } : undefined}
                />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-extrabold tracking-wide text-[var(--zapp-text)] truncate">
                  CONNECTED GAMES
                </p>
                <p className="text-[10px] text-[var(--zapp-text-muted)] tabular-nums truncate">
                  {publishedGamesCount} published{pendingGameInvitesCount > 0 ? ` · ${pendingGameInvitesCount} invite${pendingGameInvitesCount === 1 ? '' : 's'}` : ''}
                </p>
              </div>
            </div>
            {pendingGameInvitesCount > 0 ? (
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500 text-slate-950 tabular-nums shrink-0">
                {pendingGameInvitesCount}
              </span>
            ) : (
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-semibold tabular-nums shrink-0 ${
                  isAnyMaterial
                    ? 'wn-unread-badge'
                    : 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/30'
                }`}
              >
                {publishedGamesCount}
              </span>
            )}
          </button>
        </div>

        <div className="flex-1 zapp-scroll-pane p-2.5 pb-6 lg:pb-3 space-y-1.5">
          {filteredRooms.length === 0 ? (
            <div className="px-5 py-10 text-center space-y-3.5">
              <div className="w-12 h-12 rounded-full zapp-icon-circle flex items-center justify-center mx-auto shadow-[0_0_20px_rgba(34,211,238,0.18)]">
                <Users className="w-5 h-5 zapp-icon-accent" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-semibold text-[var(--zapp-text)]">
                  {roomSearch ? 'No matching rooms' : 'No rooms yet'}
                </p>
                <p className="text-xs text-[var(--zapp-text-muted)] leading-relaxed">
                  {roomSearch
                    ? 'Try a different room name.'
                    : 'Create a private room to chat, call, and play Brain Games together.'}
                </p>
              </div>
              {!roomSearch && (
                <NeonPillButton
                  variant="primary"
                  size="sm"
                  onClick={() => setShowCreateModal(true)}
                >
                  Create First Room
                </NeonPillButton>
              )}
            </div>
          ) : (
            filteredRooms.map((room) => {
              const selected = room.id === activeRoomId;
              const liveCall = room.id === activeCallRoomId;
              return (
                <button
                  key={room.id}
                  type="button"
                  onClick={() => onSelectRoom(room.id)}
                  className={`w-full px-3 py-2.5 rounded-2xl flex items-center gap-3 text-left transition-all ${
                    selected
                      ? isAnyMaterial
                        ? 'wn-chat-row-selected'
                        : 'zapp-glass border border-[var(--zapp-accent)]/45 shadow-[0_0_16px_rgba(34,211,238,0.14)]'
                      : isAnyMaterial
                        ? 'wn-chat-list-row border border-transparent'
                        : 'border border-transparent hover:bg-[var(--zapp-card)]/45 hover:border-[var(--zapp-border)]'
                  }`}
                >
                  <RoomIconBadge icon={room.icon} size="md" />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5">
                      <p className="font-semibold text-sm truncate text-[var(--zapp-text)]">
                        {room.name}
                      </p>
                      {liveCall && (
                        <span className="shrink-0 w-2 h-2 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.85)]" />
                      )}
                    </div>
                    <p className="text-xs text-[var(--zapp-text-muted)] mt-0.5 tabular-nums truncate">
                      {room.members.length} members
                      {liveCall ? ' · Call active' : ''}
                    </p>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </aside>

      {/* B. Room Workspace / Connected Games */}
      <section className={`${activeRoomId || connectedGamesOpen ? 'flex' : 'hidden md:flex'} flex-1 flex-col min-w-0 min-h-0 overflow-hidden`}>
        {connectedGamesOpen ? (
          <React.Suspense
            fallback={
              <div className="flex-1 flex items-center justify-center text-xs text-[var(--zapp-muted)]">
                Loading Connected Games…
              </div>
            }
          >
            <ConnectedGamesHub
              currentUser={currentUser}
              friends={friends}
              usersMap={usersMap}
              onBackMobile={() => setConnectedGamesOpen(false)}
            />
          </React.Suspense>
        ) : activeRoom ? (
          <>
            {activeCallRoomId && activeCallRoom && roomTab !== 'hangout' && (
              <ActiveCallStrip
                roomName={activeCallRoom.name}
                participants={callParticipants}
                isMuted={isCallMuted}
                isVideoOn={isCallVideoOn}
                onToggleMute={onToggleCallMute}
                onToggleVideo={onToggleCallVideo}
                onLeave={onLeaveCall}
              />
            )}

            {/* Clean Room Workspace Header + Tab Bar */}
            <header
              className={`border-b shrink-0 relative overflow-hidden ${
                isWoodenNature
                  ? 'wn-wood-plank wn-chat-header border-[#382013] text-[#fffdf7]'
                  : isMaterialSkin
                    ? 'wn-wood-plank wn-chat-header border-[var(--mat-bar-border)]'
                    : 'zapp-glass border-[var(--zapp-border)]'
              }`}
              style={!isWoodenNature && isMaterialSkin && activeMaterial ? { color: activeMaterial.preview.barText } : undefined}
            >
              {isWoodenNature ? (
                <WoodenLeafCorner position="tr" size="sm" />
              ) : isMaterialSkin && visualSkin !== 'original' ? (
                <MaterialDecorCorner skin={visualSkin} position="tr" size="sm" />
              ) : null}
              <div className="relative z-20 px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <button
                    type="button"
                    onClick={() => onSelectRoom(null)}
                    aria-label="Back to rooms"
                    className="md:hidden w-9 h-9 rounded-full zapp-icon-circle -ml-1 flex items-center justify-center transition"
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </button>
                  <RoomIconBadge icon={activeRoom.icon} size="sm" />
                  <div className="min-w-0">
                    <h2
                      className={`font-bold text-sm truncate ${
                        isWoodenNature ? 'text-[#fffdf7]' : isMaterialSkin ? '' : 'text-[var(--zapp-text)]'
                      }`}
                      style={!isWoodenNature && isMaterialSkin && activeMaterial ? { color: activeMaterial.preview.barText } : undefined}
                    >
                      {activeRoom.name}
                    </h2>
                    <p
                      className={`text-[11px] tabular-nums truncate ${
                        isWoodenNature ? 'text-[#ffe8ad]' : isMaterialSkin ? 'opacity-85' : 'text-[var(--zapp-text-muted)]'
                      }`}
                      style={!isWoodenNature && isMaterialSkin && activeMaterial ? { color: activeMaterial.preview.barText } : undefined}
                    >
                      {activeRoom.members.length} members
                      {isRoomAdmin ? ' · Room Admin' : ''}
                    </p>
                  </div>
                </div>

                {roomTab === 'chat' && (
                  <NeonPillButton
                    variant="secondary"
                    size="sm"
                    leadingIcon={<Palette className="w-3.5 h-3.5" />}
                    onClick={() => setShowWallpaperModal(true)}
                    aria-label="Room chat wallpaper"
                  >
                    <span className="hidden sm:inline">Wallpaper</span>
                  </NeonPillButton>
                )}

                {roomTab !== 'chat' && activeCallRoomId !== activeRoom.id && (
                  <NeonPillButton
                    variant="primary"
                    size="sm"
                    leadingIcon={<Phone className="w-3.5 h-3.5" />}
                    onClick={() => {
                      setRoomTab('hangout');
                      onJoinCall(activeRoom.id, { video: false });
                    }}
                  >
                    <span className="hidden sm:inline">Join Call</span>
                  </NeonPillButton>
                )}
              </div>

              <nav
                aria-label="Room workspace tabs"
                className={`relative z-20 px-3 sm:px-6 flex items-center gap-1 overflow-x-auto zapp-no-scrollbar border-t ${
                  isWoodenNature
                    ? 'border-[#382013]/55'
                    : isMaterialSkin
                      ? 'border-[var(--mat-bar-border)]/55'
                      : 'border-[var(--zapp-border)]/70'
                }`}
              >
                {ROOM_TABS.map((tab) => {
                  const Icon = tab.icon;
                  const active = roomTab === tab.id;
                  const matHighlight =
                    !isWoodenNature && isMaterialSkin && activeMaterial
                      ? activeMaterial.preview.highlightColor
                      : undefined;
                  const matBarText =
                    !isWoodenNature && isMaterialSkin && activeMaterial
                      ? activeMaterial.preview.barText
                      : undefined;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onPointerEnter={() => prefetchRoomTab(tab.id)}
                      onTouchStart={() => prefetchRoomTab(tab.id)}
                      onFocus={() => prefetchRoomTab(tab.id)}
                      onClick={() => setRoomTab(tab.id)}
                      className={`relative min-h-[44px] px-3 sm:px-3.5 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                        isWoodenNature
                          ? active
                            ? '!text-[#ffca45]'
                            : '!text-[#fff0d2]/85 hover:!text-[#fffdf7]'
                          : isMaterialSkin
                            ? active
                              ? 'opacity-100'
                              : 'opacity-80 hover:opacity-100'
                            : active
                              ? 'text-[var(--zapp-text)]'
                              : 'text-[var(--zapp-text-muted)] hover:text-[var(--zapp-text)]'
                      }`}
                      style={
                        matBarText
                          ? { color: active ? matHighlight : matBarText }
                          : undefined
                      }
                    >
                      <Icon
                        className={`w-3.5 h-3.5 ${
                          active
                            ? isWoodenNature
                              ? 'text-[#ffca45]'
                              : isMaterialSkin
                                ? ''
                                : 'text-[var(--zapp-accent)]'
                            : ''
                        }`}
                      />
                      <span className="sm:hidden">{tab.shortLabel}</span>
                      <span className="hidden sm:inline">{tab.label}</span>
                      {active && (
                        <span
                          aria-hidden="true"
                          className={
                            isWoodenNature
                              ? 'absolute bottom-0 inset-x-2 h-[3px] rounded-full bg-[#ffca45] shadow-[0_0_8px_rgba(255,202,69,0.55)]'
                              : isMaterialSkin
                                ? 'absolute bottom-0 inset-x-2 h-[3px] rounded-full'
                                : 'absolute bottom-0 inset-x-2 h-[2.5px] rounded-full bg-gradient-to-r from-cyan-400 to-teal-300 shadow-[0_0_10px_rgba(34,211,238,0.8)]'
                          }
                          style={
                            matHighlight
                              ? { backgroundColor: matHighlight }
                              : undefined
                          }
                        />
                      )}
                    </button>
                  );
                })}
              </nav>
            </header>

            {/* Tab: Overview */}
            {roomTab === 'overview' && (
              <div className="flex-1 zapp-scroll-pane p-4 sm:p-6 pb-8">
                <div className="max-w-5xl mx-auto space-y-6">
                  {/* Room Hero Summary */}
                  <AuroraHeroBanner>
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5">
                      <div className="flex items-center gap-4 min-w-0">
                        <RoomIconBadge icon={activeRoom.icon} size="lg" />
                        <div className="min-w-0 space-y-1">
                          <h3 className="text-xl sm:text-2xl font-extrabold tracking-tight text-white zapp-title-glow truncate">
                            {activeRoom.name}
                          </h3>
                          <p
                            className={`text-xs tabular-nums ${
                              isWoodenNature
                                ? 'text-[#ffe8ad]'
                                : isMaterialSkin
                                  ? 'opacity-90'
                                  : 'text-cyan-100/85'
                            }`}
                            style={
                              !isWoodenNature && isMaterialSkin && activeMaterial
                                ? { color: activeMaterial.preview.barText }
                                : undefined
                            }
                          >
                            {activeRoom.members.length} members · Host:{' '}
                            {usersMap[activeRoom.adminUid]?.displayName || 'Admin'}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <NeonPillButton
                          variant="primary"
                          leadingIcon={<Gamepad2 className="w-4 h-4" />}
                          onClick={() => setRoomTab('hangout')}
                        >
                          Open Games &amp; Call
                        </NeonPillButton>
                        <NeonPillButton
                          variant="secondary"
                          leadingIcon={<MessageSquare className="w-4 h-4" />}
                          onClick={() => setRoomTab('chat')}
                        >
                          Open Chat
                        </NeonPillButton>
                      </div>
                    </div>
                  </AuroraHeroBanner>

                  {/* Quick Workspace Actions */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <button
                      type="button"
                      onClick={() => setRoomTab('hangout')}
                      className="zapp-card rounded-2xl p-4 text-left hover:border-[var(--zapp-primary)] transition-colors space-y-2"
                    >
                      <div className="flex items-center justify-between">
                        <Gamepad2 className="w-5 h-5 text-[var(--zapp-accent)]" />
                        <span className="text-[11px] text-[var(--zapp-muted)]">Playable now</span>
                      </div>
                      <div>
                        <p className="text-sm font-bold">Brain Games Hub</p>
                        <p className="text-xs text-[var(--zapp-muted)] mt-0.5">
                          Wooden Puzzle live for 2–4 players with calls.
                        </p>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setRoomTab('hangout');
                        if (activeCallRoomId !== activeRoom.id) {
                          onJoinCall(activeRoom.id, { video: true });
                        }
                      }}
                      className="zapp-card rounded-2xl p-4 text-left hover:border-[var(--zapp-primary)] transition-colors space-y-2"
                    >
                      <div className="flex items-center justify-between">
                        <Video className="w-5 h-5 text-[var(--zapp-accent)]" />
                        <span className="text-[11px] text-[var(--zapp-muted)] tabular-nums">
                          {activeCallRoomId === activeRoom.id
                            ? `${callParticipants.length} in call`
                            : 'Ready'}
                        </span>
                      </div>
                      <div>
                        <p className="text-sm font-bold">Voice &amp; Video Call</p>
                        <p className="text-xs text-[var(--zapp-muted)] mt-0.5">
                          {activeCallRoomId === activeRoom.id
                            ? 'You are connected to this room call.'
                            : 'Start a group voice or video room call.'}
                        </p>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setRoomTab('leaderboard')}
                      className="zapp-card rounded-2xl p-4 text-left hover:border-[var(--zapp-primary)] transition-colors space-y-2"
                    >
                      <div className="flex items-center justify-between">
                        <Trophy className="w-5 h-5 text-amber-400" />
                        <span className="text-[11px] text-[var(--zapp-muted)]">Weekly</span>
                      </div>
                      <div>
                        <p className="text-sm font-bold">Room Leaderboard</p>
                        <p className="text-xs text-[var(--zapp-muted)] mt-0.5">
                          Track weekly winners and room rankings.
                        </p>
                      </div>
                    </button>
                  </div>

                  {/* Members Snapshot */}
                  <div className="zapp-card rounded-2xl p-5 space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="text-sm font-bold">Members</h4>
                      <button
                        type="button"
                        onClick={() => setRoomTab('members')}
                        className="text-xs font-semibold text-[var(--zapp-accent)] hover:underline"
                      >
                        View all
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-3">
                      {activeRoom.members.slice(0, 12).map((uid) => {
                        const u = usersMap[uid];
                        return (
                          <div key={uid} className="flex items-center gap-2 min-w-0">
                            <UserAvatar
                              photoUrl={u?.photoUrl}
                              name={u?.displayName || 'Member'}
                              size="sm"
                            />
                            <span className="text-xs font-medium truncate max-w-[110px]">
                              {uid === currentUser.uid ? 'You' : u?.displayName || 'Member'}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Tab: Chat */}
            {roomTab === 'chat' && (
              <>
                <div
                  className="relative flex-1 min-h-0 flex flex-col"
                  style={{ backgroundColor: 'var(--zapp-chat-bg)' }}
                >
                  <WallpaperCanvas
                    config={activeRoomWallpaper}
                    pattern={state.chatAppearance.pattern}
                    scope="absolute"
                  />
                  <div ref={messageListRef} className="relative z-10 flex-1 zapp-scroll-pane p-4 sm:p-6 space-y-4">
                    {messages.length === 0 ? (
                      <div className="h-full flex flex-col items-center justify-center text-center py-12 space-y-2">
                        <MessageSquare className="w-6 h-6 text-[var(--zapp-muted)]" />
                        <p className="text-sm font-semibold">No messages yet</p>
                        <p className="text-xs text-[var(--zapp-muted)]">
                          Say hello to kick off the conversation.
                        </p>
                      </div>
                    ) : (
                      messages
                        .filter((msg) => !msg.deletedFor?.includes(currentUser.uid))
                        .map((msg) => (
                          <MessageBubble
                            key={msg.id}
                            message={msg}
                            isMine={msg.senderUid === currentUser.uid}
                            sender={usersMap[msg.senderUid]}
                            showSenderName
                            myUid={currentUser.uid}
                            scopeType="room"
                            scopeId={activeRoom.id}
                            onReact={(emoji) =>
                              void toggleRoomReaction(activeRoom.id, msg, currentUser.uid, emoji)
                            }
                            onDelete={() => void deleteRoomMessage(activeRoom.id, msg)}
                            onDeleteForMe={() =>
                              void deleteRoomMessageForMe(activeRoom.id, msg, currentUser.uid)
                            }
                          />
                        ))
                    )}
                    <div ref={bottomRef} />
                  </div>
                </div>

                {composerNotice && (
                  <div className="relative z-10 px-4 py-2 bg-rose-500/12 border-t border-rose-500/30 text-rose-500 text-xs font-medium">
                    {composerNotice}
                  </div>
                )}

                <div className="relative z-10">
                  <ChatComposer
                    currentUid={currentUser.uid}
                    scopeType="room"
                    scopeId={activeRoom.id}
                    placeholder={`Message #${activeRoom.name}...`}
                    onSendText={handleSendRoomText}
                    onSendVoice={handleSendRoomVoice}
                    onSendSticker={handleSendRoomSticker}
                    onSendMedia={handleSendRoomMedia}
                    onNotice={setComposerNotice}
                  />
                </div>

                {showWallpaperModal && (
                  <React.Suspense fallback={null}>
                    <ChatWallpaperModal
                      chatId={roomWallpaperKey}
                      chatTitle={`#${activeRoom.name}`}
                      onClose={() => setShowWallpaperModal(false)}
                    />
                  </React.Suspense>
                )}
              </>
            )}

            {/* C. Games & Call Studio */}
            {roomTab === 'hangout' && (
              <div className="flex-1 zapp-scroll-pane p-4 sm:p-6 pb-8 max-w-6xl w-full mx-auto space-y-5">
                {!isPlayingBrainGame && (
                  <CallPanel
                    myUid={currentUser.uid}
                    participants={activeCallRoomId === activeRoom.id ? callParticipants : []}
                    usersMap={usersMap}
                    inThisRoomCall={activeCallRoomId === activeRoom.id}
                    isJoining={isJoiningCall}
                    isMuted={isCallMuted}
                    isVideoOn={isCallVideoOn}
                    isSpeakerOn={isCallSpeakerOn}
                    facingMode={callFacingMode}
                    localStream={localCallStream}
                    remoteStreams={remoteCallStreams}
                    micNotice={micNotice}
                    onJoinVoice={() => onJoinCall(activeRoom.id, { video: false })}
                    onJoinVideo={() => onJoinCall(activeRoom.id, { video: true })}
                    onLeave={onLeaveCall}
                    onToggleMute={onToggleCallMute}
                    onToggleVideo={onToggleCallVideo}
                    onSwitchCamera={onSwitchCallCamera}
                    onToggleSpeaker={onToggleCallSpeaker}
                    reality={reality}
                    sharedWorld={activeCallRoomId === activeRoom.id ? sharedWorld : undefined}
                  />
                )}

                <React.Suspense
                  fallback={
                    <div className="zapp-card rounded-2xl p-6 text-sm text-[var(--zapp-muted)]">
                      Loading Brain Games Hub...
                    </div>
                  }
                >
                  <BrainGamesHub
                    roomId={activeRoom.id}
                    roomName={activeRoom.name}
                    roomMemberUids={activeRoom.members}
                    myUid={currentUser.uid}
                    usersMap={usersMap}
                    callParticipants={activeCallRoomId === activeRoom.id ? callParticipants : []}
                    isCallMuted={isCallMuted}
                    isCallVideoOn={isCallVideoOn}
                    localCallStream={activeCallRoomId === activeRoom.id ? localCallStream : null}
                    remoteCallStreams={activeCallRoomId === activeRoom.id ? remoteCallStreams : {}}
                    micNotice={micNotice}
                    onJoinCall={(opts) => onJoinCall(activeRoom.id, opts)}
                    onToggleCallMute={onToggleCallMute}
                    onToggleCallVideo={onToggleCallVideo}
                    onLeaveCall={onLeaveCall}
                    onPlayingStateChange={setIsPlayingBrainGame}
                  />
                </React.Suspense>

                {!isPlayingBrainGame && (
                  <details className="zapp-card rounded-2xl p-4">
                    <summary className="cursor-pointer text-xs font-semibold text-[var(--zapp-muted)] hover:text-[var(--zapp-text)]">
                      Legacy Room Games (Antakshari, Quiz, Truth &amp; Dare)
                    </summary>
                    <div className="pt-4">
                      <React.Suspense
                        fallback={
                          <p className="text-xs text-[var(--zapp-muted)]">Loading legacy games...</p>
                        }
                      >
                        <GamesPanel
                          roomId={activeRoom.id}
                          myUid={currentUser.uid}
                          roomAdminUid={activeRoom.adminUid}
                          usersMap={usersMap}
                        />
                      </React.Suspense>
                    </div>
                  </details>
                )}
              </div>
            )}

            {/* Tab: Members */}
            {roomTab === 'members' && (
              <div className="flex-1 zapp-scroll-pane p-4 sm:p-6 pb-8">
                <div className="max-w-3xl mx-auto space-y-5">
                  <div className="zapp-card rounded-2xl overflow-hidden">
                    <div className="px-5 py-4 border-b border-[var(--zapp-border)] flex items-center justify-between">
                      <h3 className="text-sm font-bold">Room Members</h3>
                      <span className="text-xs text-[var(--zapp-muted)] tabular-nums">
                        {activeRoom.members.length} total
                      </span>
                    </div>
                    <div className="divide-y divide-[var(--zapp-border)]">
                      {activeRoom.members.map((uid) => {
                        const u = usersMap[uid];
                        const isAdmin = uid === activeRoom.adminUid;
                        const canManage = isRoomAdmin && !isAdmin;
                        return (
                          <div key={uid} className="px-5 py-3.5 flex items-center justify-between gap-3">
                            <div className="flex items-center gap-3 min-w-0">
                              <UserAvatar
                                photoUrl={u?.photoUrl}
                                name={u?.displayName || 'Member'}
                                size="sm"
                              />
                              <div className="min-w-0">
                                <p className="text-sm font-semibold truncate">
                                  {uid === currentUser.uid
                                    ? `${u?.displayName || 'You'} (You)`
                                    : u?.displayName || 'Member'}
                                </p>
                                <p className="text-xs text-[var(--zapp-muted)] truncate">
                                  {isAdmin ? 'Room Admin' : `@${u?.username || 'zapp'}`}
                                </p>
                              </div>
                            </div>
                            {canManage && (
                              <button
                                type="button"
                                onClick={() =>
                                  void updateRoomMembers(
                                    activeRoom.id,
                                    activeRoom.members.filter((m) => m !== uid),
                                  )
                                }
                                className="zapp-btn-secondary min-h-[36px] px-3 rounded-lg text-xs font-medium text-rose-400 shrink-0"
                              >
                                Remove
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {isRoomAdmin && (
                    <div className="zapp-card rounded-2xl p-5 space-y-3">
                      <h4 className="text-sm font-bold">Invite Friends to Room</h4>
                      {renderFriendInviteBlock()}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Tab: Leaderboard */}
            {roomTab === 'leaderboard' && (
              <div className="flex-1 zapp-scroll-pane pb-8">
                <React.Suspense
                  fallback={
                    <div className="p-6 text-sm text-[var(--zapp-muted)]">
                      Loading leaderboard...
                    </div>
                  }
                >
                  <LeaderboardTab roomId={activeRoom.id} usersMap={usersMap} />
                </React.Suspense>
              </div>
            )}

            {/* Tab: Organized Room Settings (real supported controls only) */}
            {roomTab === 'settings' && (
              <div className="flex-1 zapp-scroll-pane p-4 sm:p-6 pb-8">
                <div className="max-w-3xl mx-auto space-y-4">
                  {/* Room Information */}
                  <section className="zapp-card rounded-2xl p-5 space-y-3">
                    <h3 className="text-sm font-bold">Room Information</h3>
                    <div className="flex items-center gap-3.5">
                      <RoomIconBadge icon={activeRoom.icon} size="lg" />
                      <div className="min-w-0 space-y-0.5">
                        <p className="text-base font-bold truncate">{activeRoom.name}</p>
                        <p className="text-xs text-[var(--zapp-muted)] tabular-nums">
                          {activeRoom.members.length} members · Admin:{' '}
                          {usersMap[activeRoom.adminUid]?.displayName || 'Admin'}
                        </p>
                      </div>
                    </div>
                  </section>

                  {/* Privacy */}
                  <section className="zapp-card rounded-2xl p-5 flex items-start gap-3">
                    <Lock className="w-4 h-4 text-[var(--zapp-accent)] shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <h4 className="text-sm font-bold">Privacy</h4>
                      <p className="text-xs text-[var(--zapp-muted)] leading-relaxed">
                        Private invite-only room. Only listed room members can read messages, join calls, or enter Brain Games sessions under Firestore security rules.
                      </p>
                    </div>
                  </section>

                  {/* Member Permissions */}
                  <section className="zapp-card rounded-2xl p-5 flex items-start justify-between gap-4">
                    <div className="flex items-start gap-3 min-w-0">
                      <Shield className="w-4 h-4 text-[var(--zapp-accent)] shrink-0 mt-0.5" />
                      <div className="space-y-1">
                        <h4 className="text-sm font-bold">Member Permissions</h4>
                        <p className="text-xs text-[var(--zapp-muted)] leading-relaxed">
                          {isRoomAdmin
                            ? 'You are the Room Admin and can invite friends, remove members, or delete this room.'
                            : 'Members can chat, join calls, and play Brain Games. Only the Room Admin can manage membership.'}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setRoomTab('members')}
                      className="zapp-btn-secondary min-h-[38px] px-3 rounded-lg text-xs font-semibold shrink-0"
                    >
                      Members
                    </button>
                  </section>

                  {/* Invitations */}
                  <section className="zapp-card rounded-2xl p-5 space-y-3">
                    <h4 className="text-sm font-bold">Invitations</h4>
                    {isRoomAdmin ? (
                      renderFriendInviteBlock()
                    ) : (
                      <p className="text-xs text-[var(--zapp-muted)]">
                        Ask the Room Admin to add new friends to this room.
                      </p>
                    )}
                  </section>

                  {/* Notifications */}
                  <section className="zapp-card rounded-2xl p-5 flex items-start gap-3">
                    <Bell className="w-4 h-4 text-[var(--zapp-accent)] shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <h4 className="text-sm font-bold">Notifications</h4>
                      <p className="text-xs text-[var(--zapp-muted)] leading-relaxed">
                        Room messages, calls, and game invites follow your global alert preferences in Zapp Settings.
                      </p>
                    </div>
                  </section>

                  {/* Voice & Video Preferences */}
                  <section className="zapp-card rounded-2xl p-5 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <Video className="w-4 h-4 text-[var(--zapp-accent)] shrink-0 mt-0.5" />
                      <div className="space-y-0.5">
                        <h4 className="text-sm font-bold">Voice &amp; Video</h4>
                        <p className="text-xs text-[var(--zapp-muted)]">
                          {activeCallRoomId === activeRoom.id
                            ? `Connected (${callParticipants.length} participants).`
                            : 'No active call from your device in this room.'}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setRoomTab('hangout')}
                      className="zapp-btn-secondary min-h-[38px] px-3.5 rounded-lg text-xs font-semibold shrink-0"
                    >
                      Open Call Controls
                    </button>
                  </section>

                  {/* Game Preferences */}
                  <section className="zapp-card rounded-2xl p-5 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <Gamepad2 className="w-4 h-4 text-[var(--zapp-accent)] shrink-0 mt-0.5" />
                      <div className="space-y-0.5">
                        <h4 className="text-sm font-bold">Game Preferences</h4>
                        <p className="text-xs text-[var(--zapp-muted)]">
                          Wooden Puzzle supports 16/24/30 pieces across 1v1, 3–4P, and 2v2 modes.
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setRoomTab('hangout')}
                      className="zapp-btn-secondary min-h-[38px] px-3.5 rounded-lg text-xs font-semibold shrink-0"
                    >
                      Open Games Hub
                    </button>
                  </section>

                  {isRoomAdmin && (
                    <section className="rounded-2xl border border-rose-500/35 bg-rose-500/5 p-5 flex flex-wrap items-center justify-between gap-3">
                      <div className="space-y-0.5">
                        <h4 className="text-sm font-bold text-rose-400">Delete Room</h4>
                        <p className="text-xs text-[var(--zapp-muted)]">
                          Permanently removes this room workspace for everyone.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          void deleteHangoutRoom(activeRoom.id);
                          onSelectRoom(null);
                        }}
                        className="min-h-[40px] px-4 rounded-xl border border-rose-500/45 text-rose-400 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-rose-500/10 transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                        Delete Room
                      </button>
                    </section>
                  )}
                </div>
              </div>
            )}
          </>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
            <GlassSurface radius="3xl" padding="lg" className="max-w-sm w-full space-y-4">
              <div className="w-14 h-14 rounded-full zapp-icon-circle flex items-center justify-center mx-auto shadow-[0_0_24px_rgba(34,211,238,0.2)]">
                <Users className="w-7 h-7 zapp-icon-accent" />
              </div>
              <div className="space-y-1.5">
                <h2 className="text-xl font-bold tracking-tight text-[var(--zapp-text)]">
                  Select a room to begin
                </h2>
                <p className="text-sm text-[var(--zapp-text-muted)]">
                  Open a room for group chat, live calls, Brain Games Studio, and weekly rankings.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2">
                <NeonPillButton
                  variant="primary"
                  leadingIcon={<Plus className="w-4 h-4" />}
                  onClick={() => setShowCreateModal(true)}
                >
                  Create New Room
                </NeonPillButton>
                <NeonPillButton
                  variant="secondary"
                  leadingIcon={<Gamepad2 className="w-4 h-4" />}
                  onClick={() => {
                    onSelectRoom(null);
                    setConnectedGamesOpen(true);
                  }}
                >
                  Connected Games
                </NeonPillButton>
              </div>
            </GlassSurface>
          </div>
        )}
      </section>

      {/* Create Room Modal */}
      {showCreateModal && (
        <SheetModalFrame
          open
          title="Create Room"
          subtitle="Private group chat, live calls, and Brain Games."
          leading={<Users className="w-4 h-4 zapp-icon-accent" />}
          onClose={() => setShowCreateModal(false)}
          maxWidthClass="max-w-md"
        >
          <form onSubmit={handleCreateRoom} className="space-y-5">
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-[var(--zapp-text-muted)]">
                Room name
              </label>
              <input
                type="text"
                required
                maxLength={60}
                value={newRoomName}
                onChange={(e) => setNewRoomName(e.target.value)}
                placeholder="Friday Night Crew"
                className="zapp-input w-full h-11 px-4 rounded-full text-sm"
              />
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-semibold text-[var(--zapp-text-muted)]">
                Room icon
              </label>
              <div className="grid grid-cols-3 gap-2">
                {ROOM_ICONS.map((icon) => (
                  <button
                    key={icon.id}
                    type="button"
                    onClick={() => setNewRoomIcon(icon.id)}
                    className={`p-2.5 rounded-2xl border flex items-center gap-2 text-xs font-medium transition-all ${
                      newRoomIcon === icon.id
                        ? 'border-[var(--zapp-accent)]/60 bg-[var(--zapp-accent-soft)] text-[var(--zapp-text)] shadow-[0_0_12px_rgba(34,211,238,0.16)]'
                        : 'border-[var(--zapp-border)] text-[var(--zapp-text-muted)] hover:bg-[var(--zapp-surface)]'
                    }`}
                  >
                    <RoomIconBadge icon={icon.id} size="sm" />
                    <span className="truncate">{icon.label}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-semibold text-[var(--zapp-text-muted)]">
                Invite people
              </label>
              {friends.length === 0 ? (
                <p className="text-xs text-[var(--zapp-text-muted)]">
                  No other users loaded yet — you can create the room now and invite people later.
                </p>
              ) : (
                <div className="max-h-40 overflow-y-auto divide-y divide-[var(--zapp-border)]/70 border border-[var(--zapp-border)] rounded-2xl">
                  {friends.map((f) => {
                    const checked = selectedFriends.includes(f.uid);
                    return (
                      <label
                        key={f.uid}
                        className="px-3.5 py-2.5 flex items-center justify-between gap-3 cursor-pointer hover:bg-[var(--zapp-surface)]/60"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <UserAvatar photoUrl={f.photoUrl} name={f.displayName} size="xs" />
                          <span className="text-sm truncate">{f.displayName}</span>
                        </div>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleFriendSelection(f.uid)}
                          className="accent-[var(--zapp-accent)] w-4 h-4"
                        />
                      </label>
                    );
                  })}
                </div>
              )}
            </div>

            <NeonPillButton
              type="submit"
              variant="primary"
              fullWidth
              loading={creatingRoom}
              disabled={!newRoomName.trim()}
            >
              Create Room
            </NeonPillButton>
          </form>
        </SheetModalFrame>
      )}
    </div>
  );
};
