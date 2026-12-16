import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Gamepad2,
  MessageSquare,
  Plus,
  Send,
  Settings,
  Trash2,
  Trophy,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { RoomIconBadge, UserAvatar } from '../../components/UserAvatar';
import { ROOM_ICONS } from '../../core/constants';
import { AppUser, CallParticipant, ChatMessage, HangoutRoom } from '../../models/types';
import { ensurePreviousWeekSummaryPosted } from '../../services/leaderboardService';
import {
  createHangoutRoom,
  deleteHangoutRoom,
  deleteRoomMessage,
  markRoomMessagesSeen,
  sendRoomMessage,
  subscribeRoomMessages,
  toggleRoomReaction,
  updateRoomMembers,
} from '../../services/roomService';
import { MessageBubble } from '../chat/ChatView';
import { GamesPanel } from '../games/GamesPanel';
import { ActiveCallStrip, CallPanel } from '../hangout/CallPanel';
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
  micNotice: string;
  onSelectRoom: (roomId: string | null) => void;
  onJoinCall: (roomId: string) => void;
  onLeaveCall: () => void;
  onToggleCallMute: () => void;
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
  micNotice,
  onSelectRoom,
  onJoinCall,
  onLeaveCall,
  onToggleCallMute,
}) => {
  const [roomTab, setRoomTab] = useState<RoomTab>('chat');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [text, setText] = useState('');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showMembersModal, setShowMembersModal] = useState(false);

  // Create room form state
  const [newRoomName, setNewRoomName] = useState('');
  const [newRoomIcon, setNewRoomIcon] = useState<string>(ROOM_ICONS[0].id);
  const [selectedFriends, setSelectedFriends] = useState<string[]>([]);

  const bottomRef = useRef<HTMLDivElement>(null);
  const activeRoom = rooms.find((r) => r.id === activeRoomId) || null;
  const activeCallRoom = rooms.find((r) => r.id === activeCallRoomId) || null;

  useEffect(() => {
    if (!activeRoomId) {
      setMessages([]);
      return;
    }
    const unsub = subscribeRoomMessages(activeRoomId, (msgs) => {
      setMessages(msgs);
      void markRoomMessagesSeen(activeRoomId, currentUser.uid, msgs);
    });
    return unsub;
  }, [activeRoomId, currentUser.uid]);

  // Free-tier automatic weekly summary check when opening a room
  useEffect(() => {
    if (!activeRoomId) return;
    void ensurePreviousWeekSummaryPosted(activeRoomId, currentUser.uid, usersMap);
  }, [activeRoomId, currentUser.uid, usersMap]);

  useEffect(() => {
    if (roomTab === 'chat') {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages.length, roomTab]);

  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRoomName.trim()) return;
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
  };

  const handleSendRoomMsg = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRoom || !text.trim()) return;
    const msg = text;
    setText('');
    await sendRoomMessage(activeRoom.id, currentUser.uid, msg);
  };

  const toggleFriendSelection = (uid: string) => {
    setSelectedFriends((prev) =>
      prev.includes(uid) ? prev.filter((x) => x !== uid) : [...prev, uid],
    );
  };

  return (
    <div className="h-[calc(100vh-4rem)] flex bg-[#F8F7FB] dark:bg-[#0B0A10]">
      {/* Rooms Sidebar */}
      <aside
        className={`${
          activeRoomId ? 'hidden md:flex' : 'flex'
        } w-full md:w-80 lg:w-96 flex-col border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-[#110F1A]`}
      >
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <div>
            <h1 className="text-lg font-bold">Hangout Rooms</h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Group chat, voice calls & games
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowCreateModal(true)}
            className="min-h-[40px] px-3.5 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
          >
            <Plus className="w-4 h-4" />
            Create
          </button>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/80">
          {rooms.length === 0 ? (
            <div className="p-8 text-center space-y-3">
              <Users className="w-8 h-8 text-violet-500 mx-auto" />
              <div className="space-y-1">
                <p className="text-sm font-semibold">No hangout rooms yet</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Create a room and invite your friends for voice calls and mini games.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowCreateModal(true)}
                className="h-10 px-4 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-semibold"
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
                className={`w-full p-4 flex items-center gap-3 text-left transition-colors ${
                  room.id === activeRoomId
                    ? 'bg-violet-50 dark:bg-violet-950/40'
                    : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                }`}
              >
                <RoomIconBadge icon={room.icon} size="md" />
                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-sm truncate">{room.name}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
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
                onToggleMute={onToggleCallMute}
                onLeave={onLeaveCall}
              />
            )}

            <header className="px-4 sm:px-6 py-3 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#110F1A] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => onSelectRoom(null)}
                  aria-label="Back to rooms"
                  className="md:hidden min-h-[40px] min-w-[40px] -ml-2 flex items-center justify-center rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <ArrowLeft className="w-5 h-5" />
                </button>
                <RoomIconBadge icon={activeRoom.icon} size="sm" />
                <div className="min-w-0">
                  <h2 className="font-bold text-sm truncate">{activeRoom.name}</h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {activeRoom.members.length} members
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 justify-between sm:justify-end">
                <div className="inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-xl">
                  <button
                    type="button"
                    onClick={() => setRoomTab('chat')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap ${
                      roomTab === 'chat'
                        ? 'bg-white dark:bg-[#1C1928] text-violet-700 dark:text-violet-300 shadow-sm'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    Chat
                  </button>
                  <button
                    type="button"
                    onClick={() => setRoomTab('hangout')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap ${
                      roomTab === 'hangout'
                        ? 'bg-white dark:bg-[#1C1928] text-violet-700 dark:text-violet-300 shadow-sm'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <Gamepad2 className="w-3.5 h-3.5" />
                    Hangout
                  </button>
                  <button
                    type="button"
                    onClick={() => setRoomTab('leaderboard')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap ${
                      roomTab === 'leaderboard'
                        ? 'bg-white dark:bg-[#1C1928] text-violet-700 dark:text-violet-300 shadow-sm'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <Trophy className="w-3.5 h-3.5" />
                    Leaderboard
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setShowMembersModal(true)}
                  aria-label="Room members and settings"
                  className="min-h-[40px] min-w-[40px] rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center"
                >
                  <Settings className="w-4 h-4" />
                </button>
              </div>
            </header>

            {roomTab === 'chat' && (
              <>
                <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
                  {messages.map((msg) => (
                    <MessageBubble
                      key={msg.id}
                      message={msg}
                      isMine={msg.senderUid === currentUser.uid}
                      sender={usersMap[msg.senderUid]}
                      showSenderName
                      myUid={currentUser.uid}
                      onReact={(emoji) => void toggleRoomReaction(activeRoom.id, msg, currentUser.uid, emoji)}
                      onDelete={() => void deleteRoomMessage(activeRoom.id, msg.id)}
                    />
                  ))}
                  <div ref={bottomRef} />
                </div>

                <form
                  onSubmit={handleSendRoomMsg}
                  className="p-3 sm:p-4 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#110F1A] flex items-center gap-2.5 pb-20 md:pb-4"
                >
                  <input
                    type="text"
                    maxLength={2000}
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    placeholder={`Message #${activeRoom.name}...`}
                    className="flex-1 h-11 px-4 rounded-xl bg-[#F8F7FB] dark:bg-[#0B0A10] border border-slate-200 dark:border-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-violet-600"
                  />
                  <button
                    type="submit"
                    disabled={!text.trim()}
                    className="min-h-[44px] px-4 rounded-xl bg-violet-600 hover:bg-violet-700 disabled:opacity-40 text-white text-sm font-semibold inline-flex items-center gap-1.5"
                  >
                    <Send className="w-4 h-4" />
                    <span className="hidden sm:inline">Send</span>
                  </button>
                </form>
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
                  micNotice={micNotice}
                  onJoin={() => onJoinCall(activeRoom.id)}
                  onLeave={onLeaveCall}
                  onToggleMute={onToggleCallMute}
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
            <div className="w-14 h-14 rounded-2xl bg-violet-100 dark:bg-violet-950/60 text-violet-600 dark:text-violet-300 flex items-center justify-center">
              <Users className="w-7 h-7" />
            </div>
            <h2 className="text-lg font-bold">Select or create a room</h2>
            <p className="text-sm text-slate-500 dark:text-slate-400 max-w-xs">
              Rooms bring together group chat, persistent voice calls, mini games, and weekly leaderboards.
            </p>
          </div>
        )}
      </section>

      {/* Create Room Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateRoom}
            className="w-full max-w-md bg-white dark:bg-[#14121D] border border-slate-200 dark:border-slate-800 rounded-3xl p-6 space-y-5"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold">Create Hangout Room</h3>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="w-9 h-9 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center"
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
                className="w-full h-11 px-3.5 rounded-xl bg-[#F8F7FB] dark:bg-[#0B0A10] border border-slate-200 dark:border-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-violet-600"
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
                    className={`p-2.5 rounded-xl border flex items-center gap-2 text-xs font-medium transition-colors ${
                      newRoomIcon === icon.id
                        ? 'border-violet-600 bg-violet-50 dark:bg-violet-950/50'
                        : 'border-slate-200 dark:border-slate-800'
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
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Add friends first to invite them right away, or create the room now and invite later.
                </p>
              ) : (
                <div className="max-h-40 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl">
                  {friends.map((f) => {
                    const checked = selectedFriends.includes(f.uid);
                    return (
                      <label
                        key={f.uid}
                        className="px-3.5 py-2.5 flex items-center justify-between gap-3 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/40"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <UserAvatar photoUrl={f.photoUrl} name={f.displayName} size="xs" />
                          <span className="text-sm truncate">{f.displayName}</span>
                        </div>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleFriendSelection(f.uid)}
                          className="accent-violet-600 w-4 h-4"
                        />
                      </label>
                    );
                  })}
                </div>
              )}
            </div>

            <button
              type="submit"
              className="w-full h-11 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-sm font-semibold"
            >
              Create Room
            </button>
          </form>
        </div>
      )}

      {/* Room Members / Admin Modal */}
      {showMembersModal && activeRoom && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white dark:bg-[#14121D] border border-slate-200 dark:border-slate-800 rounded-3xl p-6 space-y-5 max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold">Room Members</h3>
              <button
                type="button"
                onClick={() => setShowMembersModal(false)}
                className="w-9 h-9 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="divide-y divide-slate-100 dark:divide-slate-800">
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
                        <p className="text-xs text-slate-500 dark:text-slate-400">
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
                        className="h-8 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30"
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
                <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                  <p className="text-xs font-bold text-slate-500 dark:text-slate-400">Add Friends</p>
                  {friends.filter((f) => !activeRoom.members.includes(f.uid)).length === 0 ? (
                    <p className="text-xs text-slate-500 dark:text-slate-400">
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
                              className="h-8 px-3 rounded-lg bg-violet-600 hover:bg-violet-700 text-white text-xs font-semibold inline-flex items-center gap-1"
                            >
                              <UserPlus className="w-3.5 h-3.5" />
                              Add
                            </button>
                          </div>
                        ))}
                    </div>
                  )}
                </div>

                <div className="pt-3 border-t border-slate-200 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => {
                      void deleteHangoutRoom(activeRoom.id);
                      setShowMembersModal(false);
                      onSelectRoom(null);
                    }}
                    className="w-full h-10 rounded-xl border border-rose-300 dark:border-rose-800 text-rose-600 dark:text-rose-400 text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-rose-50 dark:hover:bg-rose-950/30"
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
