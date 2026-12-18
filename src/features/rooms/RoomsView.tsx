import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Gamepad2,
  MessageSquare,
  Palette,
  Plus,
  Settings,
  Trash2,
  Trophy,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { WallpaperCanvas } from '../../components/AmbientBackdrop';
import { RoomIconBadge, UserAvatar } from '../../components/UserAvatar';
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
import { ChatComposer } from '../chat/ChatComposer';
import { ChatWallpaperModal } from '../chat/ChatWallpaperModal';
import { MessageBubble } from '../chat/ChatView';
import { formatZappTextPreview } from '../chat/zappEmojis';
import { GamesPanel } from '../games/GamesPanel';
import { ActiveCallStrip, CallPanel } from '../hangout/CallPanel';
import { SharedWorldControllerProps } from '../hangout/SharedWorldControls';
import { LeaderboardTab } from '../leaderboard/LeaderboardTab';

type RoomTab = 'chat' | 'hangout' | 'leaderboard';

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
}) => {
  const { state } = useZappTheme();
  const [roomTab, setRoomTab] = useState<RoomTab>('chat');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showMembersModal, setShowMembersModal] = useState(false);
  const [showWallpaperModal, setShowWallpaperModal] = useState(false);
  const [composerNotice, setComposerNotice] = useState('');

  // Create room form state
  const [newRoomName, setNewRoomName] = useState('');
  const [newRoomIcon, setNewRoomIcon] = useState<string>(ROOM_ICONS[0].id);
  const [selectedFriends, setSelectedFriends] = useState<string[]>([]);
  const [creatingRoom, setCreatingRoom] = useState(false);

  const bottomRef = useRef<HTMLDivElement>(null);
  const usersMapRef = useRef(usersMap);
  usersMapRef.current = usersMap;
  const checkedSummaryRoomsRef = useRef<Set<string>>(new Set());
  const activeRoom = rooms.find((r) => r.id === activeRoomId) || null;
  const activeCallRoom = rooms.find((r) => r.id === activeCallRoomId) || null;

  useEffect(() => {
    if (!composerNotice) return;
    const t = setTimeout(() => setComposerNotice(''), 4000);
    return () => clearTimeout(t);
  }, [composerNotice]);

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

  // Free-tier automatic weekly summary check once per opened room
  useEffect(() => {
    if (!activeRoomId || checkedSummaryRoomsRef.current.has(activeRoomId)) return;
    checkedSummaryRoomsRef.current.add(activeRoomId);
    void ensurePreviousWeekSummaryPosted(activeRoomId, currentUser.uid, usersMapRef.current);
  }, [activeRoomId, currentUser.uid]);

  useEffect(() => {
    if (roomTab === 'chat') {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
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

  return (
    <div className="h-[calc(100vh-4rem)] flex zapp-enter">
      {/* Rooms Sidebar */}
      <aside
        className={`${
          activeRoomId ? 'hidden md:flex' : 'flex'
        } zapp-surface w-full md:w-80 lg:w-96 flex-col border-r`}
      >
        <div className="p-4 border-b border-[var(--zapp-border)] flex items-center justify-between gap-3">
          <div>
            <h1 className="text-lg font-bold tracking-tight">Hangout Rooms</h1>
            <p className="text-xs text-[var(--zapp-muted)]">
              Group chat, voice calls & games
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowCreateModal(true)}
            className="zapp-btn-primary min-h-[40px] px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
          >
            <Plus className="w-4 h-4" />
            Create
          </button>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-[var(--zapp-border)]">
          {rooms.length === 0 ? (
            <div className="p-8 text-center space-y-3">
              <div className="w-11 h-11 rounded-2xl bg-[var(--zapp-card)] border border-[var(--zapp-border)] flex items-center justify-center mx-auto">
                <Users className="w-5 h-5 zapp-icon-accent" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-semibold">No hangout rooms yet</p>
                <p className="text-xs text-[var(--zapp-muted)]">
                  Create a room and invite your friends for voice calls and mini games.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowCreateModal(true)}
                className="zapp-btn-primary h-10 px-4 rounded-xl text-xs font-semibold"
              >
                Create First Room
              </button>
            </div>
          ) : (
            rooms.map((room) => (
              <button
                key={room.id}
                type="button"
                onClick={() => onSelectRoom(room.id)}
                style={
                  room.id === activeRoomId
                    ? {
                        backgroundColor: 'var(--zapp-card)',
                        borderRight: '3px solid var(--zapp-primary)',
                      }
                    : undefined
                }
                className="w-full p-4 flex items-center gap-3 text-left transition-colors hover:bg-[var(--zapp-card)]/60"
              >
                <RoomIconBadge icon={room.icon} size="md" />
                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-sm truncate">{room.name}</p>
                  <p className="text-xs text-[var(--zapp-muted)] mt-0.5">
                    {room.members.length} members{room.id === activeCallRoomId ? ' · Voice live' : ''}
                  </p>
                </div>
              </button>
            ))
          )}
        </div>
      </aside>

      {/* Active Room Workspace */}
      <section className={`${activeRoomId ? 'flex' : 'hidden md:flex'} flex-1 flex-col min-w-0`}>
        {activeRoom ? (
          <>
            {activeCallRoomId && activeCallRoom && (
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

            <header className="zapp-nav px-4 sm:px-6 py-3 border-b backdrop-blur-md flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => onSelectRoom(null)}
                  aria-label="Back to rooms"
                  className="md:hidden min-h-[40px] min-w-[40px] -ml-2 flex items-center justify-center rounded-xl hover:bg-[var(--zapp-surface)] transition-colors"
                >
                  <ArrowLeft className="w-5 h-5" />
                </button>
                <RoomIconBadge icon={activeRoom.icon} size="sm" />
                <div className="min-w-0">
                  <h2 className="font-bold text-sm truncate">{activeRoom.name}</h2>
                  <p className="text-xs text-[var(--zapp-muted)]">
                    {activeRoom.members.length} members
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 justify-between sm:justify-end">
                <div className="zapp-surface inline-flex items-center gap-1 p-1 border rounded-xl">
                  <button
                    type="button"
                    onClick={() => setRoomTab('chat')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-all active:scale-[0.97] ${
                      roomTab === 'chat'
                        ? 'zapp-btn-primary'
                        : 'text-[var(--zapp-muted)] hover:text-[var(--zapp-text)]'
                    }`}
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    Chat
                  </button>
                  <button
                    type="button"
                    onClick={() => setRoomTab('hangout')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-all active:scale-[0.97] ${
                      roomTab === 'hangout'
                        ? 'zapp-btn-primary'
                        : 'text-[var(--zapp-muted)] hover:text-[var(--zapp-text)]'
                    }`}
                  >
                    <Gamepad2 className="w-3.5 h-3.5" />
                    Hangout
                  </button>
                  <button
                    type="button"
                    onClick={() => setRoomTab('leaderboard')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-all active:scale-[0.97] ${
                      roomTab === 'leaderboard'
                        ? 'zapp-btn-primary'
                        : 'text-[var(--zapp-muted)] hover:text-[var(--zapp-text)]'
                    }`}
                  >
                    <Trophy className="w-3.5 h-3.5" />
                    Leaderboard
                  </button>
                </div>

                {roomTab === 'chat' && (
                  <button
                    type="button"
                    onClick={() => setShowWallpaperModal(true)}
                    aria-label="Room chat wallpaper"
                    className="zapp-btn-secondary min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center"
                  >
                    <Palette className="w-4 h-4 zapp-icon-accent" />
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setShowMembersModal(true)}
                  aria-label="Room members and settings"
                  className="zapp-btn-secondary min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center"
                >
                  <Settings className="w-4 h-4" />
                </button>
              </div>
            </header>

            {roomTab === 'chat' && (
              <>
                <div className="relative flex-1 min-h-0 flex flex-col">
                  <WallpaperCanvas
                    config={activeRoomWallpaper}
                    pattern={state.chatAppearance.pattern}
                    scope="absolute"
                  />
                  <div className="relative z-10 flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
                    {messages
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
                          onReact={(emoji) => void toggleRoomReaction(activeRoom.id, msg, currentUser.uid, emoji)}
                          onDelete={() => void deleteRoomMessage(activeRoom.id, msg)}
                          onDeleteForMe={() => void deleteRoomMessageForMe(activeRoom.id, msg, currentUser.uid)}
                        />
                      ))}
                    <div ref={bottomRef} />
                  </div>
                </div>

                {composerNotice && (
                  <div className="relative z-10 px-4 py-2 bg-rose-500/12 border-t border-rose-500/30 text-rose-500 text-xs font-medium">
                    {composerNotice}
                  </div>
                )}

                <div className="relative z-10 pb-16 md:pb-0">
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
                  <ChatWallpaperModal
                    chatId={roomWallpaperKey}
                    chatTitle={`#${activeRoom.name}`}
                    onClose={() => setShowWallpaperModal(false)}
                  />
                )}
              </>
            )}

            {roomTab === 'hangout' && (
              <div className="flex-1 overflow-y-auto p-4 sm:p-6 pb-24 md:pb-6 max-w-5xl w-full mx-auto space-y-5">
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
                <GamesPanel
                  roomId={activeRoom.id}
                  myUid={currentUser.uid}
                  roomAdminUid={activeRoom.adminUid}
                  usersMap={usersMap}
                />
              </div>
            )}

            {roomTab === 'leaderboard' && (
              <div className="flex-1 overflow-y-auto pb-24 md:pb-6">
                <LeaderboardTab roomId={activeRoom.id} usersMap={usersMap} />
              </div>
            )}
          </>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-3">
            <div className="w-14 h-14 rounded-2xl bg-[var(--zapp-card)] border border-[var(--zapp-border)] flex items-center justify-center shadow-sm">
              <Users className="w-7 h-7 zapp-icon-accent" />
            </div>
            <h2 className="text-lg font-bold">Select or create a room</h2>
            <p className="text-sm text-[var(--zapp-muted)] max-w-xs">
              Rooms bring together group chat, persistent voice calls, mini games, and weekly leaderboards.
            </p>
          </div>
        )}
      </section>

      {/* Create Room Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateRoom}
            className="zapp-card w-full max-w-md backdrop-blur-xl rounded-3xl p-6 space-y-5 shadow-2xl zapp-enter"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold">Create Hangout Room</h3>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="zapp-btn-secondary w-9 h-9 rounded-xl flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-1.5">
              <label className="block text-sm font-medium">Room name</label>
              <input
                type="text"
                required
                maxLength={60}
                value={newRoomName}
                onChange={(e) => setNewRoomName(e.target.value)}
                placeholder="Friday Night Crew"
                className="zapp-input w-full h-11 px-3.5 rounded-xl text-sm"
              />
            </div>

            <div className="space-y-2">
              <label className="block text-sm font-medium">Room icon</label>
              <div className="grid grid-cols-3 gap-2">
                {ROOM_ICONS.map((icon) => (
                  <button
                    key={icon.id}
                    type="button"
                    onClick={() => setNewRoomIcon(icon.id)}
                    className={`p-2.5 rounded-xl border flex items-center gap-2 text-xs font-medium transition-all active:scale-[0.97] ${
                      newRoomIcon === icon.id
                        ? 'border-[var(--zapp-primary)] bg-[var(--zapp-surface)] ring-2 ring-[var(--zapp-primary)]/25'
                        : 'border-[var(--zapp-border)] hover:bg-[var(--zapp-surface)]'
                    }`}
                  >
                    <RoomIconBadge icon={icon.id} size="sm" />
                    <span>{icon.label}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <label className="block text-sm font-medium">Invite friends</label>
              {friends.length === 0 ? (
                <p className="text-xs text-[var(--zapp-muted)]">
                  Add friends first to invite them right away, or create the room now and invite later.
                </p>
              ) : (
                <div className="max-h-40 overflow-y-auto divide-y divide-[var(--zapp-border)] border border-[var(--zapp-border)] rounded-xl">
                  {friends.map((f) => {
                    const checked = selectedFriends.includes(f.uid);
                    return (
                      <label
                        key={f.uid}
                        className="px-3.5 py-2.5 flex items-center justify-between gap-3 cursor-pointer hover:bg-[var(--zapp-surface)]"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <UserAvatar photoUrl={f.photoUrl} name={f.displayName} size="xs" />
                          <span className="text-sm truncate">{f.displayName}</span>
                        </div>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleFriendSelection(f.uid)}
                          className="accent-[var(--zapp-primary)] w-4 h-4"
                        />
                      </label>
                    );
                  })}
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={creatingRoom || !newRoomName.trim()}
              className="zapp-btn-primary w-full h-11 rounded-xl text-sm font-semibold disabled:opacity-50"
            >
              {creatingRoom ? 'Creating Room...' : 'Create Room'}
            </button>
          </form>
        </div>
      )}

      {/* Room Members / Admin Modal */}
      {showMembersModal && activeRoom && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="zapp-card w-full max-w-md backdrop-blur-xl rounded-3xl p-6 space-y-5 max-h-[85vh] overflow-y-auto shadow-2xl zapp-enter">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold">Room Members</h3>
              <button
                type="button"
                onClick={() => setShowMembersModal(false)}
                className="zapp-btn-secondary w-9 h-9 rounded-xl flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="divide-y divide-[var(--zapp-border)]">
              {activeRoom.members.map((uid) => {
                const u = usersMap[uid];
                const isAdmin = uid === activeRoom.adminUid;
                const canManage = activeRoom.adminUid === currentUser.uid && !isAdmin;
                return (
                  <div key={uid} className="py-3 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <UserAvatar photoUrl={u?.photoUrl} name={u?.displayName || 'M'} size="sm" />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold truncate">{u?.displayName || 'Member'}</p>
                        <p className="text-xs text-[var(--zapp-muted)]">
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
                        className="zapp-btn-secondary h-8 px-3 rounded-lg text-xs font-medium text-rose-500"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            {activeRoom.adminUid === currentUser.uid && (
              <>
                <div className="space-y-2 pt-2 border-t border-[var(--zapp-border)]">
                  <p className="text-xs font-bold text-[var(--zapp-muted)]">Add Friends</p>
                  {friends.filter((f) => !activeRoom.members.includes(f.uid)).length === 0 ? (
                    <p className="text-xs text-[var(--zapp-muted)]">
                      All of your friends are already in this room.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {friends
                        .filter((f) => !activeRoom.members.includes(f.uid))
                        .map((f) => (
                          <div key={f.uid} className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <UserAvatar photoUrl={f.photoUrl} name={f.displayName} size="xs" />
                              <span className="text-sm truncate">{f.displayName}</span>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                void updateRoomMembers(activeRoom.id, [...activeRoom.members, f.uid])
                              }
                              className="zapp-btn-primary h-8 px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1"
                            >
                              <UserPlus className="w-3.5 h-3.5" />
                              Add
                            </button>
                          </div>
                        ))}
                    </div>
                  )}
                </div>

                <div className="pt-3 border-t border-[var(--zapp-border)]">
                  <button
                    type="button"
                    onClick={() => {
                      void deleteHangoutRoom(activeRoom.id);
                      setShowMembersModal(false);
                      onSelectRoom(null);
                    }}
                    className="w-full h-10 rounded-xl border border-rose-400/50 text-rose-500 dark:text-rose-400 text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-rose-500/10 transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                    Delete Room
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
