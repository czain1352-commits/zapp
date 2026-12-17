import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Ban,
  Check,
  CheckCheck,
  MessageCircle,
  Palette,
  Phone,
  PhoneIncoming,
  PhoneMissed,
  PhoneOutgoing,
  Send,
  ShieldAlert,
  Smile,
  Trash2,
  Video,
} from 'lucide-react';
import { WallpaperCanvas } from '../../components/AmbientBackdrop';
import { BlockReportModal } from '../../components/BlockReportModal';
import { UserAvatar } from '../../components/UserAvatar';
import { REACTION_EMOJIS } from '../../core/constants';
import { formatMessageTime, formatRelativeTime } from '../../core/utils';
import { AppUser, CallKind, ChatMessage, ChatThread } from '../../models/types';
import {
  deleteDirectMessage,
  deleteDirectMessageForMe,
  markDirectMessagesSeen,
  sendDirectMessage,
  setTypingStatus,
  subscribeChatMessages,
  subscribeTypingStatus,
  toggleDirectReaction,
} from '../../services/chatService';
import { unblockUser } from '../../services/safetyService';
import { subscribeUserPresence } from '../../services/userService';
import { useZappTheme } from '../../theme/ThemeProvider';
import { ChatWallpaperModal } from './ChatWallpaperModal';

export const MessageBubble: React.FC<{
  message: ChatMessage;
  isMine: boolean;
  sender?: AppUser;
  showSenderName?: boolean;
  myUid: string;
  onReact: (emoji: string) => void;
  onDelete: () => void;
  onDeleteForMe?: () => void;
  onCallBack?: (callType: CallKind) => void;
}> = ({
  message,
  isMine,
  sender,
  showSenderName,
  myUid,
  onReact,
  onDelete,
  onDeleteForMe,
  onCallBack,
}) => {
  const [showActions, setShowActions] = useState(false);
  const [showPicker, setShowPicker] = useState(false);
  const [showDeleteMenu, setShowDeleteMenu] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const { state, palette } = useZappTheme();
  const chatCfg = state.chatAppearance;

  useEffect(() => {
    if (!showActions && !showPicker && !showDeleteMenu) return;
    const handleOutside = (e: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setShowActions(false);
        setShowPicker(false);
        setShowDeleteMenu(false);
      }
    };
    document.addEventListener('pointerdown', handleOutside);
    return () => document.removeEventListener('pointerdown', handleOutside);
  }, [showActions, showPicker, showDeleteMenu]);

  const closeMenus = () => {
    setShowActions(false);
    setShowPicker(false);
    setShowDeleteMenu(false);
  };

  if (message.messageType === 'call' && message.callMeta && !message.deleted) {
    const meta = message.callMeta;
    const isOutgoing = meta.callerUid === myUid;
    const isMissed =
      meta.status === 'missed' ||
      meta.status === 'declined' ||
      meta.status === 'busy' ||
      meta.status === 'failed';
    const isVideo = meta.callType === 'video';
    const mins = Math.floor((meta.durationSec || 0) / 60);
    const secs = (meta.durationSec || 0) % 60;
    const durationText =
      meta.status === 'completed'
        ? `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
        : meta.status === 'missed'
          ? isOutgoing
            ? 'No answer'
            : 'Missed'
          : meta.status === 'declined'
            ? 'Declined'
            : meta.status === 'busy'
              ? 'Busy'
              : 'Failed';

    const title = isOutgoing
      ? `Outgoing ${isVideo ? 'Video' : 'Voice'} Call`
      : isMissed && meta.status === 'missed'
        ? `Missed ${isVideo ? 'Video' : 'Voice'} Call`
        : `Incoming ${isVideo ? 'Video' : 'Voice'} Call`;

    return (
      <div
        ref={containerRef}
        className={`group my-2 flex ${isOutgoing ? 'justify-end' : 'justify-start'}`}
      >
        <div className={`relative flex items-center gap-1.5 ${isOutgoing ? 'flex-row-reverse' : 'flex-row'}`}>
          <div
            onClick={() => setShowActions((v) => !v)}
            className={`zapp-card max-w-xs px-3.5 py-2.5 rounded-2xl border flex items-center gap-3 shadow-sm cursor-pointer ${
              isMissed && !isOutgoing ? 'border-rose-500/40' : ''
            }`}
          >
            <div
              className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                isMissed
                  ? 'bg-rose-500/15 text-rose-500'
                  : 'bg-[var(--zapp-surface)] zapp-icon-accent'
              }`}
            >
              {isMissed ? (
                <PhoneMissed className="w-4 h-4" />
              ) : isOutgoing ? (
                <PhoneOutgoing className="w-4 h-4" />
              ) : (
                <PhoneIncoming className="w-4 h-4" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <p className={`text-xs font-semibold truncate ${isMissed && !isOutgoing ? 'text-rose-500' : ''}`}>
                {title}
              </p>
              <p className="text-[11px] text-[var(--zapp-muted)] truncate">
                {durationText} · {formatMessageTime(message.time)}
              </p>
            </div>
            {onCallBack && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onCallBack(meta.callType);
                }}
                aria-label={`Call back (${meta.callType})`}
                className="zapp-btn-secondary w-8 h-8 rounded-xl flex items-center justify-center shrink-0"
              >
                {isVideo ? (
                  <Video className="w-3.5 h-3.5 zapp-icon-accent" />
                ) : (
                  <Phone className="w-3.5 h-3.5 zapp-icon-accent" />
                )}
              </button>
            )}
          </div>

          {onDeleteForMe && (
            <div
              className={`transition-opacity ${
                showActions || showDeleteMenu
                  ? 'opacity-100'
                  : 'opacity-0 group-hover:opacity-100 focus-within:opacity-100'
              }`}
            >
              <button
                type="button"
                aria-label="Delete call log"
                onClick={() => setShowDeleteMenu((v) => !v)}
                className="zapp-btn-secondary w-7 h-7 rounded-lg hover:text-rose-500 flex items-center justify-center shadow-sm"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {showDeleteMenu && onDeleteForMe && (
            <div
              className={`zapp-card absolute z-30 bottom-full mb-1.5 ${
                isOutgoing ? 'right-0' : 'left-0'
              } w-44 p-1.5 rounded-xl border shadow-xl backdrop-blur-md zapp-enter flex flex-col gap-1`}
            >
              <button
                type="button"
                onClick={() => {
                  onDeleteForMe();
                  closeMenus();
                }}
                className="w-full px-3 py-2 rounded-lg text-left text-xs font-medium text-rose-500 hover:bg-rose-500/10 transition-colors"
              >
                Delete for me
              </button>
              <button
                type="button"
                onClick={closeMenus}
                className="w-full px-3 py-1.5 rounded-lg text-left text-xs text-[var(--zapp-muted)] hover:bg-[var(--zapp-surface)] transition-colors"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  if (message.isSystem) {
    return (
      <div className="my-2 flex justify-center">
        <div className="zapp-card max-w-lg px-4 py-2.5 rounded-2xl text-xs text-center leading-relaxed">
          {message.text}
        </div>
      </div>
    );
  }

  const reactionEntries = Object.entries(message.reactions || {});
  const groupedReactions = reactionEntries.reduce<Record<string, number>>((acc, [, emoji]) => {
    acc[emoji] = (acc[emoji] || 0) + 1;
    return acc;
  }, {});
  const myReaction = message.reactions?.[myUid];
  const seenByOthers = message.seenBy.some((uid) => uid !== message.senderUid);

  const outgoingStart = chatCfg.useCustomBubbleColors ? chatCfg.outgoingColor : palette.chatBubble;
  const outgoingEnd = chatCfg.useCustomBubbleColors ? chatCfg.outgoingGradientEnd : palette.secondary;
  const incomingBg = chatCfg.useCustomBubbleColors ? chatCfg.incomingColor : palette.receivedBubble;
  const incomingText = chatCfg.useCustomBubbleColors ? chatCfg.incomingTextColor : palette.receivedText;

  const bubbleStyle: React.CSSProperties | undefined = message.deleted
    ? undefined
    : isMine
      ? {
          background: chatCfg.useBubbleGradient
            ? `linear-gradient(135deg, ${outgoingStart}, ${outgoingEnd})`
            : outgoingStart,
          color: palette.buttonText,
          boxShadow: '0 8px 22px -8px rgba(var(--zapp-glow-rgb), 0.5)',
        }
      : {
          backgroundColor: incomingBg,
          color: incomingText,
          borderColor: palette.border,
        };

  const canDeleteForEveryone = isMine && !message.deleted;
  const canDeleteAny = canDeleteForEveryone || Boolean(onDeleteForMe);
  const actionsVisible = showActions || showPicker || showDeleteMenu;

  return (
    <div ref={containerRef} className={`group flex flex-col ${isMine ? 'items-end' : 'items-start'}`}>
      {showSenderName && !isMine && (
        <span className="text-[11px] font-medium text-[var(--zapp-muted)] mb-1 px-1">
          {sender?.displayName || 'Member'}
        </span>
      )}

      <div className={`flex items-end gap-2 max-w-[90%] sm:max-w-[75%] ${isMine ? 'flex-row-reverse' : 'flex-row'}`}>
        {!isMine && showSenderName && (
          <UserAvatar photoUrl={sender?.photoUrl} name={sender?.displayName || 'M'} size="xs" />
        )}

        <div className={`relative flex items-center gap-1.5 min-w-0 ${isMine ? 'flex-row-reverse' : 'flex-row'}`}>
          <div
            onClick={() => {
              if (!message.deleted || canDeleteAny) {
                setShowActions((v) => {
                  const next = !v;
                  if (!next) {
                    setShowPicker(false);
                    setShowDeleteMenu(false);
                  }
                  return next;
                });
              }
            }}
            style={bubbleStyle}
            className={`px-4 py-2.5 rounded-2xl text-sm leading-relaxed break-words cursor-pointer select-text ${
              message.deleted
                ? 'zapp-surface italic border opacity-70'
                : isMine
                  ? 'zapp-bubble-out rounded-br-md'
                  : 'zapp-bubble-in border rounded-bl-md shadow-xs'
            }`}
          >
            {message.deleted ? 'Message deleted' : message.text}
          </div>

          {(!message.deleted || canDeleteAny) && (
            <div
              className={`shrink-0 transition-opacity flex items-center gap-1 ${
                actionsVisible
                  ? 'opacity-100'
                  : 'opacity-0 group-hover:opacity-100 focus-within:opacity-100'
              }`}
            >
              {!message.deleted && (
                <button
                  type="button"
                  aria-label="React to message"
                  onClick={() => {
                    setShowDeleteMenu(false);
                    setShowPicker((v) => !v);
                  }}
                  className="zapp-btn-secondary w-7 h-7 rounded-lg flex items-center justify-center shadow-sm"
                >
                  <Smile className="w-3.5 h-3.5 zapp-icon-accent" />
                </button>
              )}
              {canDeleteAny && (
                <button
                  type="button"
                  aria-label="Delete message"
                  onClick={() => {
                    setShowPicker(false);
                    setShowDeleteMenu((v) => !v);
                  }}
                  className="zapp-btn-secondary w-7 h-7 rounded-lg hover:text-rose-500 flex items-center justify-center shadow-sm"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}

          {showPicker && !message.deleted && (
            <div
              className={`zapp-card absolute z-30 bottom-full mb-1.5 ${
                isMine ? 'right-0' : 'left-0'
              } flex items-center gap-1 p-1.5 rounded-xl backdrop-blur-md shadow-xl zapp-enter`}
            >
              {REACTION_EMOJIS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => {
                    onReact(emoji);
                    closeMenus();
                  }}
                  className={`w-8 h-8 rounded-lg text-base hover:bg-[var(--zapp-surface)] flex items-center justify-center transition-transform active:scale-90 ${
                    myReaction === emoji ? 'bg-[var(--zapp-surface)] ring-1 ring-[var(--zapp-primary)]' : ''
                  }`}
                >
                  {emoji}
                </button>
              ))}
            </div>
          )}

          {showDeleteMenu && canDeleteAny && (
            <div
              className={`zapp-card absolute z-30 bottom-full mb-1.5 ${
                isMine ? 'right-0' : 'left-0'
              } w-48 p-1.5 rounded-xl border shadow-xl backdrop-blur-md zapp-enter flex flex-col gap-1`}
            >
              {canDeleteForEveryone && (
                <button
                  type="button"
                  onClick={() => {
                    onDelete();
                    closeMenus();
                  }}
                  className="w-full px-3 py-2 rounded-lg text-left text-xs font-semibold text-rose-500 hover:bg-rose-500/10 transition-colors"
                >
                  Delete for everyone
                </button>
              )}
              {onDeleteForMe && (
                <button
                  type="button"
                  onClick={() => {
                    onDeleteForMe();
                    closeMenus();
                  }}
                  className="w-full px-3 py-2 rounded-lg text-left text-xs font-medium hover:bg-[var(--zapp-surface)] transition-colors"
                >
                  Delete for me
                </button>
              )}
              <button
                type="button"
                onClick={closeMenus}
                className="w-full px-3 py-1.5 rounded-lg text-left text-xs text-[var(--zapp-muted)] hover:bg-[var(--zapp-surface)] transition-colors"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      </div>

      {Object.keys(groupedReactions).length > 0 && (
        <div className="flex flex-wrap gap-1 mt-1 px-1">
          {Object.entries(groupedReactions).map(([emoji, count]) => (
            <button
              key={emoji}
              type="button"
              onClick={() => onReact(emoji)}
              className={`px-2 py-0.5 rounded-lg text-xs border transition-all active:scale-95 ${
                myReaction === emoji ? 'zapp-btn-primary border-transparent' : 'zapp-btn-secondary'
              }`}
            >
              {emoji} {count}
            </button>
          ))}
        </div>
      )}

      <div className="flex items-center gap-1.5 mt-1 px-1 text-[11px] text-[var(--zapp-muted)]">
        <span>{formatMessageTime(message.time)}</span>
        {isMine && !message.deleted && (
          seenByOthers ? (
            <CheckCheck className="w-3.5 h-3.5 zapp-icon-accent" />
          ) : (
            <Check className="w-3.5 h-3.5 opacity-70" />
          )
        )}
      </div>
    </div>
  );
};

export const ChatView: React.FC<{
  currentUser: AppUser;
  chats: ChatThread[];
  activeChatId: string | null;
  usersMap: Record<string, AppUser>;
  friends: AppUser[];
  blockedUids?: Set<string>;
  onSelectChat: (chatId: string | null) => void;
  onStartFriendChat: (friendUid: string) => void;
  onStartDirectCall?: (chatId: string, friendUid: string, callType: CallKind) => void;
}> = ({
  currentUser,
  chats,
  activeChatId,
  usersMap,
  friends,
  blockedUids,
  onSelectChat,
  onStartFriendChat,
  onStartDirectCall,
}) => {
  const { state } = useZappTheme();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [text, setText] = useState('');
  const [otherTyping, setOtherTyping] = useState(false);
  const [otherOnline, setOtherOnline] = useState(false);
  const [showWallpaperModal, setShowWallpaperModal] = useState(false);
  const [showSafetyModal, setShowSafetyModal] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const activeChat = chats.find((c) => c.id === activeChatId) || null;
  const otherUid = activeChat?.members.find((uid) => uid !== currentUser.uid) || '';
  const otherUser = usersMap[otherUid];
  const isOtherBlocked = Boolean(otherUid && blockedUids?.has(otherUid));
  const visibleMessages = messages.filter((m) => !m.deletedFor?.includes(currentUser.uid));

  useEffect(() => {
    if (!activeChatId) {
      setMessages([]);
      return;
    }
    const unsub = subscribeChatMessages(activeChatId, (msgs) => {
      setMessages(msgs);
      void markDirectMessagesSeen(activeChatId, currentUser.uid, msgs);
    });
    return unsub;
  }, [activeChatId, currentUser.uid]);

  useEffect(() => {
    if (!activeChatId || !otherUid) {
      setOtherTyping(false);
      return;
    }
    return subscribeTypingStatus(activeChatId, otherUid, setOtherTyping);
  }, [activeChatId, otherUid]);

  useEffect(() => {
    if (!otherUid) {
      setOtherOnline(false);
      return;
    }
    return subscribeUserPresence(otherUid, setOtherOnline);
  }, [otherUid]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [visibleMessages.length, otherTyping]);

  const handleInputChange = (val: string) => {
    setText(val);
    if (!activeChatId) return;
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    void setTypingStatus(activeChatId, currentUser.uid, val.trim().length > 0);
    typingTimeoutRef.current = setTimeout(() => {
      void setTypingStatus(activeChatId, currentUser.uid, false);
    }, 3000);
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeChatId || !text.trim()) return;
    const toSend = text;
    setText('');
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    await Promise.all([
      sendDirectMessage(activeChatId, currentUser.uid, toSend),
      setTypingStatus(activeChatId, currentUser.uid, false),
    ]);
  };

  const activeWallpaper = activeChat
    ? state.chatAppearance.perChatWallpapers[activeChat.id] || state.chatAppearance.defaultWallpaper
    : state.chatAppearance.defaultWallpaper;

  return (
    <div className="h-[calc(100vh-4rem)] flex zapp-enter">
      {/* Chat List Sidebar */}
      <aside
        className={`${
          activeChatId ? 'hidden md:flex' : 'flex'
        } zapp-surface w-full md:w-80 lg:w-96 flex-col border-r`}
      >
        <div className="p-4 border-b border-[var(--zapp-border)]">
          <h1 className="text-lg font-bold tracking-tight">Messages</h1>
          <p className="text-xs text-[var(--zapp-muted)]">
            Real-time 1-to-1 chats with friends
          </p>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-[var(--zapp-border)]">
          {chats.length === 0 && friends.length === 0 ? (
            <div className="p-8 text-center space-y-3">
              <div className="w-11 h-11 rounded-2xl bg-[var(--zapp-card)] border border-[var(--zapp-border)] flex items-center justify-center mx-auto">
                <MessageCircle className="w-5 h-5 zapp-icon-accent" />
              </div>
              <p className="text-sm font-semibold">No chats yet</p>
              <p className="text-xs text-[var(--zapp-muted)]">
                Add a friend from the Friends tab to start messaging.
              </p>
            </div>
          ) : (
            <>
              {chats.map((chat) => {
                const partnerUid = chat.members.find((m) => m !== currentUser.uid) || '';
                const partner = usersMap[partnerUid];
                const isSelected = chat.id === activeChatId;
                return (
                  <button
                    key={chat.id}
                    type="button"
                    onClick={() => onSelectChat(chat.id)}
                    style={
                      isSelected
                        ? {
                            backgroundColor: 'var(--zapp-card)',
                            borderRight: '3px solid var(--zapp-primary)',
                          }
                        : undefined
                    }
                    className="w-full p-4 flex items-center gap-3 text-left transition-colors hover:bg-[var(--zapp-card)]/60"
                  >
                    <UserAvatar photoUrl={partner?.photoUrl} name={partner?.displayName || 'User'} size="md" />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-sm truncate">
                          {partner?.displayName || 'Friend'}
                        </span>
                        <span className="text-[11px] text-[var(--zapp-muted)] shrink-0">
                          {formatRelativeTime(chat.lastTime)}
                        </span>
                      </div>
                      <p className="text-xs text-[var(--zapp-muted)] truncate mt-0.5">
                        {chat.lastMessage || 'Start a conversation'}
                      </p>
                    </div>
                  </button>
                );
              })}

              {friends
                .filter((f) => !chats.some((c) => c.members.includes(f.uid)))
                .map((friend) => (
                  <button
                    key={friend.uid}
                    type="button"
                    onClick={() => onStartFriendChat(friend.uid)}
                    className="w-full p-4 flex items-center gap-3 text-left hover:bg-[var(--zapp-card)]/60 transition-colors"
                  >
                    <UserAvatar photoUrl={friend.photoUrl} name={friend.displayName} size="md" />
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold text-sm truncate">{friend.displayName}</p>
                      <p className="text-xs text-[var(--zapp-accent)] truncate mt-0.5">
                        Tap to start chatting
                      </p>
                    </div>
                  </button>
                ))}
            </>
          )}
        </div>
      </aside>

      {/* Active Chat Thread */}
      <section className={`${activeChatId ? 'flex' : 'hidden md:flex'} flex-1 flex-col min-w-0 relative`}>
        {activeChat ? (
          <>
            <header className="zapp-nav h-16 px-4 sm:px-6 border-b backdrop-blur-md flex items-center justify-between gap-3 relative z-10">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => onSelectChat(null)}
                  aria-label="Back to chats"
                  className="md:hidden min-h-[44px] min-w-[44px] -ml-2 flex items-center justify-center rounded-xl hover:bg-[var(--zapp-surface)] transition-colors"
                >
                  <ArrowLeft className="w-5 h-5" />
                </button>
                <UserAvatar photoUrl={otherUser?.photoUrl} name={otherUser?.displayName || 'Friend'} size="sm" />
                <div className="min-w-0">
                  <p className="font-semibold text-sm truncate">{otherUser?.displayName || 'Friend'}</p>
                  {otherTyping ? (
                    <p className="text-xs font-medium text-[var(--zapp-accent)] truncate">Typing...</p>
                  ) : otherOnline ? (
                    <p className="text-xs font-medium text-emerald-500 dark:text-emerald-400 inline-flex items-center gap-1.5 truncate">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 dark:bg-emerald-400 shrink-0" />
                      Online
                    </p>
                  ) : null}
                </div>
              </div>

              <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                {onStartDirectCall && otherUid && (
                  <>
                    <button
                      type="button"
                      disabled={isOtherBlocked}
                      onClick={() => onStartDirectCall(activeChat.id, otherUid, 'voice')}
                      aria-label="Start voice call"
                      className="zapp-btn-secondary h-9 w-9 sm:w-auto sm:px-3 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 shrink-0 disabled:opacity-40"
                    >
                      <Phone className="w-4 h-4 zapp-icon-accent" />
                      <span className="hidden lg:inline">Voice</span>
                    </button>
                    <button
                      type="button"
                      disabled={isOtherBlocked}
                      onClick={() => onStartDirectCall(activeChat.id, otherUid, 'video')}
                      aria-label="Start video call"
                      className="zapp-btn-primary h-9 w-9 sm:w-auto sm:px-3 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 shrink-0 disabled:opacity-40"
                    >
                      <Video className="w-4 h-4" />
                      <span className="hidden lg:inline">Video</span>
                    </button>
                  </>
                )}

                <button
                  type="button"
                  onClick={() => setShowWallpaperModal(true)}
                  aria-label="Customize chat wallpaper"
                  className="zapp-btn-secondary h-9 px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
                >
                  <Palette className="w-3.5 h-3.5 zapp-icon-accent" />
                  <span className="hidden sm:inline">Wallpaper</span>
                </button>

                {otherUid && (
                  <button
                    type="button"
                    onClick={() => setShowSafetyModal(true)}
                    aria-label="Block or report user"
                    title="Block or report user"
                    className="zapp-btn-secondary h-9 w-9 rounded-xl text-rose-400 inline-flex items-center justify-center shrink-0"
                  >
                    <ShieldAlert className="w-4 h-4" />
                  </button>
                )}
              </div>
            </header>

            <div className="relative flex-1 min-h-0 flex flex-col">
              <WallpaperCanvas
                config={activeWallpaper}
                pattern={state.chatAppearance.pattern}
                scope="absolute"
              />
              <div className="relative z-10 flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
                {visibleMessages.map((msg) => {
                  const isLatest = msg.id === messages[messages.length - 1]?.id;
                  return (
                    <MessageBubble
                      key={msg.id}
                      message={msg}
                      isMine={msg.senderUid === currentUser.uid}
                      myUid={currentUser.uid}
                      onReact={(emoji) => void toggleDirectReaction(activeChat.id, msg, currentUser.uid, emoji)}
                      onDelete={() => void deleteDirectMessage(activeChat.id, msg.id, isLatest)}
                      onDeleteForMe={() => void deleteDirectMessageForMe(activeChat.id, msg, currentUser.uid)}
                      onCallBack={
                        onStartDirectCall && otherUid
                          ? (kind) => onStartDirectCall(activeChat.id, otherUid, kind)
                          : undefined
                      }
                    />
                  );
                })}
                {otherTyping && (
                  <div className="text-xs text-[var(--zapp-muted)] italic px-1">
                    {otherUser?.displayName || 'Friend'} is typing...
                  </div>
                )}
                <div ref={bottomRef} />
              </div>
            </div>

            {isOtherBlocked ? (
              <div className="zapp-nav relative z-10 p-3 sm:p-4 border-t backdrop-blur-md flex items-center justify-between gap-3 pb-20 md:pb-4">
                <div className="flex items-center gap-2 text-xs text-rose-400 font-medium min-w-0">
                  <Ban className="w-4 h-4 shrink-0" />
                  <span className="truncate">
                    You blocked {otherUser?.displayName || 'this user'}. Calls &amp; messages are disabled.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => void unblockUser(currentUser.uid, otherUid)}
                  className="zapp-btn-secondary h-9 px-3.5 rounded-xl text-xs font-semibold shrink-0"
                >
                  Unblock
                </button>
              </div>
            ) : (
              <form
                onSubmit={handleSend}
                className="zapp-nav relative z-10 p-3 sm:p-4 border-t backdrop-blur-md flex items-center gap-2.5 pb-20 md:pb-4"
              >
                <input
                  type="text"
                  maxLength={2000}
                  value={text}
                  onChange={(e) => handleInputChange(e.target.value)}
                  placeholder={`Message ${otherUser?.displayName || 'friend'}...`}
                  className="zapp-input flex-1 h-11 px-4 rounded-xl text-sm"
                />
                <button
                  type="submit"
                  disabled={!text.trim()}
                  aria-label="Send message"
                  className="zapp-btn-primary min-h-[44px] min-w-[44px] px-4 rounded-xl disabled:opacity-40 flex items-center justify-center gap-1.5 text-sm font-semibold"
                >
                  <Send className="w-4 h-4" />
                  <span className="hidden sm:inline">Send</span>
                </button>
              </form>
            )}

            {showWallpaperModal && (
              <ChatWallpaperModal
                chatId={activeChat.id}
                chatTitle={otherUser?.displayName || 'Direct Chat'}
                onClose={() => setShowWallpaperModal(false)}
              />
            )}

            {showSafetyModal && otherUid && (
              <BlockReportModal
                myUid={currentUser.uid}
                targetUid={otherUid}
                targetUser={otherUser}
                contextType="chat"
                contextId={activeChat.id}
                isAlreadyBlocked={isOtherBlocked}
                onClose={() => setShowSafetyModal(false)}
              />
            )}
          </>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-3">
            <div className="w-14 h-14 rounded-2xl bg-[var(--zapp-card)] border border-[var(--zapp-border)] flex items-center justify-center shadow-sm">
              <MessageCircle className="w-7 h-7 zapp-icon-accent" />
            </div>
            <h2 className="text-lg font-bold">Select a conversation</h2>
            <p className="text-sm text-[var(--zapp-muted)] max-w-xs">
              Pick a friend on the left to send real-time messages, reactions, and seen receipts.
            </p>
          </div>
        )}
      </section>
    </div>
  );
};
