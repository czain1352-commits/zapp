import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Ban,
  Check,
  CheckCheck,
  Flag,
  Loader2,
  MessageCircle,
  MessageSquareText,
  MoreVertical,
  Palette,
  Phone,
  PhoneIncoming,
  PhoneMissed,
  PhoneOutgoing,
  Search,
  Smile,
  Trash2,
  User as UserIcon,
  UsersRound,
  Video,
  X,
} from 'lucide-react';
import { WallpaperCanvas } from '../../components/AmbientBackdrop';
import { BlockReportModal, ReportTargetOption } from '../../components/BlockReportModal';
import { UserAvatar } from '../../components/UserAvatar';
import {
  AvatarHalo,
  GlassSurface,
  NeonPillButton,
  SegmentedPillTabs,
} from '../../components/ui';
import { REACTION_EMOJIS } from '../../core/constants';
import { formatMessageTime, formatRelativeTime } from '../../core/utils';
import {
  AbuseReport,
  AppUser,
  CallKind,
  ChatAttachment,
  ChatMessage,
  ChatThread,
  HangoutRoom,
  StickerMessageMeta,
  VoiceMessageMeta,
} from '../../models/types';
import { MediaScopeType } from '../../services/chatMediaService';
import {
  clearAllDirectChatsForMe,
  deleteDirectMessage,
  deleteDirectMessageForMe,
  getOrCreateDirectChat,
  isChatPreviewClearedForUser,
  loadClearedChatsMap,
  markDirectMessagesSeen,
  sendDirectMessage,
  sendDirectRichMessage,
  setTypingStatus,
  subscribeChatMessages,
  subscribeTypingStatus,
  toggleDirectReaction,
} from '../../services/chatService';
import {
  fetchRecentMessagesForSearch,
  invalidateChatSearchCache,
  MessageSearchResult,
  searchContactsAndConversations,
  searchMessagesInCollection,
} from '../../services/chatSearchService';
import { dispatchCrossDeviceNotification } from '../../services/notificationService';
import { loadCommSettings } from '../../services/commSettingsService';
import { unblockUser } from '../../services/safetyService';
import { searchUsersByUsername, subscribeUserPresence } from '../../services/userService';
import { useZappTheme } from '../../theme/ThemeProvider';
import { WoodenLeafCorner } from '../../components/WoodenNatureDecor';
import { MaterialDecorCorner } from '../../components/MaterialDecor';
import { ChatComposer } from './ChatComposer';
import { ChatThemeQuickModal } from './ChatThemeQuickModal';
import { ChatWallpaperModal } from './ChatWallpaperModal';
import { ClearAllChatsModal } from './ClearAllChatsModal';
import { MediaMessageContent } from './MediaMessageContent';
import { QuickCallModal } from './QuickCallModal';
import { VoiceMessagePlayer } from './VoiceMessagePlayer';
import { ZappMessageText } from './ZappEmojiRenderer';
import { formatZappTextPreview } from './zappEmojis';
import { ZappStickerArt } from './zappStickers';
import { StoriesStrip } from '../status/StoriesStrip';

export const MessageBubble: React.FC<{
  message: ChatMessage;
  isMine: boolean;
  sender?: AppUser;
  showSenderName?: boolean;
  myUid: string;
  scopeType?: MediaScopeType;
  scopeId?: string;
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
  scopeType = 'chat',
  scopeId = '',
  onReact,
  onDelete,
  onDeleteForMe,
  onCallBack,
}) => {
  const [showActions, setShowActions] = useState(false);
  const [showPicker, setShowPicker] = useState(false);
  const [showDeleteMenu, setShowDeleteMenu] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const { chatTheme, isMaterialSkin } = useZappTheme();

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
            className={`zapp-glass max-w-xs px-3.5 py-2.5 rounded-2xl border flex items-center gap-3 cursor-pointer transition-all hover:border-cyan-400/40 ${
              isMissed && !isOutgoing ? 'border-rose-400/45' : ''
            }`}
          >
            <div
              className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${
                isMissed
                  ? 'bg-rose-500/15 text-rose-400 border border-rose-400/30'
                  : 'zapp-icon-circle zapp-icon-accent'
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
              <p className={`text-xs font-semibold truncate ${isMissed && !isOutgoing ? 'text-rose-400' : ''}`}>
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
                className="zapp-icon-circle w-9 h-9 rounded-full flex items-center justify-center shrink-0 hover:scale-105 transition-transform"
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
                className="zapp-icon-circle w-8 h-8 rounded-full hover:text-rose-400 flex items-center justify-center"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {showDeleteMenu && onDeleteForMe && (
            <div
              className={`zapp-glass-elevated absolute z-30 bottom-full mb-1.5 ${
                isOutgoing ? 'right-0' : 'left-0'
              } w-44 p-1.5 rounded-2xl border shadow-2xl zapp-enter flex flex-col gap-1`}
            >
              <button
                type="button"
                onClick={() => {
                  onDeleteForMe();
                  closeMenus();
                }}
                className="w-full px-3 py-2 rounded-xl text-left text-xs font-medium text-rose-400 hover:bg-rose-500/12 transition-colors"
              >
                Delete for me
              </button>
              <button
                type="button"
                onClick={closeMenus}
                className="w-full px-3 py-1.5 rounded-xl text-left text-xs text-[var(--zapp-muted)] hover:bg-[var(--zapp-card-hover)] transition-colors"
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
        <div className="zapp-glass max-w-lg px-4 py-1.5 rounded-full text-[11px] font-medium text-[var(--zapp-muted)] text-center leading-relaxed">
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

  const isStickerMsg = !message.deleted && message.messageType === 'sticker' && Boolean(message.stickerMeta);
  const isVoiceMsg = !message.deleted && message.messageType === 'voice' && Boolean(message.voiceMeta);
  const hasAttachments =
    !message.deleted && Array.isArray(message.attachments) && message.attachments.length > 0;

  const bubbleStyle: React.CSSProperties | undefined =
    message.deleted || isStickerMsg || isMaterialSkin
      ? undefined
      : isMine
        ? {
            background: chatTheme.useGradient
              ? `linear-gradient(135deg, ${chatTheme.outgoingStart}, ${chatTheme.outgoingEnd})`
              : chatTheme.outgoingStart,
            color: chatTheme.outgoingText,
            boxShadow: '0 8px 24px -10px rgba(34, 211, 238, 0.42)',
          }
        : {
            backgroundColor: chatTheme.incomingBubble,
            color: chatTheme.incomingText,
            borderColor: chatTheme.border,
            backdropFilter: 'blur(14px)',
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
            className={`${
              isStickerMsg
                ? 'p-1 bg-transparent cursor-pointer select-none'
                : hasAttachments
                  ? 'p-2.5 rounded-2xl text-sm leading-relaxed break-words cursor-pointer'
                  : 'px-4 py-2.5 rounded-2xl text-sm leading-relaxed break-words cursor-pointer select-text'
            } ${
              message.deleted
                ? 'zapp-surface italic border opacity-70'
                : isStickerMsg
                  ? ''
                  : isMine
                    ? 'zapp-bubble-out rounded-br-md'
                    : 'zapp-bubble-in border rounded-bl-md shadow-xs'
            }`}
          >
            {message.deleted ? (
              'Message deleted'
            ) : isStickerMsg && message.stickerMeta ? (
              <ZappStickerArt
                stickerId={message.stickerMeta.stickerId}
                customImageUrl={message.stickerMeta.imageDataUrl}
                label={message.stickerMeta.label}
                size={128}
                className="transition-transform hover:scale-105"
              />
            ) : isVoiceMsg && message.voiceMeta ? (
              <div onClick={(e) => e.stopPropagation()}>
                <VoiceMessagePlayer
                  meta={message.voiceMeta}
                  scopeType={scopeType}
                  scopeId={scopeId}
                  isMine={isMine}
                />
              </div>
            ) : hasAttachments && message.attachments ? (
              <div className="space-y-2" onClick={(e) => e.stopPropagation()}>
                <MediaMessageContent
                  attachments={message.attachments}
                  scopeType={scopeType}
                  scopeId={scopeId}
                  isMine={isMine}
                />
                {message.text && (
                  <div className="px-1 pt-0.5 zapp-chat-text">
                    <ZappMessageText text={message.text} />
                  </div>
                )}
              </div>
            ) : (
              <div className="zapp-chat-text">
                <ZappMessageText text={message.text} />
              </div>
            )}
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
                  className="zapp-icon-circle w-8 h-8 rounded-full flex items-center justify-center"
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
                  className="zapp-icon-circle w-8 h-8 rounded-full hover:text-rose-400 flex items-center justify-center"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}

          {showPicker && !message.deleted && (
            <div
              className={`zapp-glass-elevated absolute z-30 bottom-full mb-1.5 ${
                isMine ? 'right-0' : 'left-0'
              } flex items-center gap-1 p-1.5 rounded-full shadow-2xl zapp-enter`}
            >
              {REACTION_EMOJIS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => {
                    onReact(emoji);
                    closeMenus();
                  }}
                  className={`w-8 h-8 rounded-full text-base hover:bg-cyan-400/15 flex items-center justify-center transition-transform active:scale-90 ${
                    myReaction === emoji ? 'bg-cyan-400/20 ring-1 ring-cyan-300/60' : ''
                  }`}
                >
                  {emoji}
                </button>
              ))}
            </div>
          )}

          {showDeleteMenu && canDeleteAny && (
            <div
              className={`zapp-glass-elevated absolute z-30 bottom-full mb-1.5 ${
                isMine ? 'right-0' : 'left-0'
              } w-48 p-1.5 rounded-2xl border shadow-2xl zapp-enter flex flex-col gap-1`}
            >
              {canDeleteForEveryone && (
                <button
                  type="button"
                  onClick={() => {
                    onDelete();
                    closeMenus();
                  }}
                  className="w-full px-3 py-2 rounded-xl text-left text-xs font-semibold text-rose-400 hover:bg-rose-500/12 transition-colors"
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
                  className="w-full px-3 py-2 rounded-xl text-left text-xs font-medium hover:bg-[var(--zapp-card-hover)] transition-colors"
                >
                  Delete for me
                </button>
              )}
              <button
                type="button"
                onClick={closeMenus}
                className="w-full px-3 py-1.5 rounded-xl text-left text-xs text-[var(--zapp-muted)] hover:bg-[var(--zapp-card-hover)] transition-colors"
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
              className={`px-2.5 py-0.5 rounded-full text-xs border transition-all active:scale-95 ${
                myReaction === emoji
                  ? 'zapp-pill-primary text-white border-transparent'
                  : 'zapp-pill-secondary'
              }`}
            >
              {emoji} {count}
            </button>
          ))}
        </div>
      )}

      <div
        className="flex items-center gap-1.5 mt-1 px-1 text-[11px]"
        style={{ color: chatTheme.timestampColor }}
      >
        <span>{formatMessageTime(message.time)}</span>
        {isMine && !message.deleted && (
          seenByOthers ? (
            <CheckCheck className="w-3.5 h-3.5" style={{ color: chatTheme.accent }} />
          ) : (
            <Check className="w-3.5 h-3.5 opacity-75" />
          )
        )}
      </div>
    </div>
  );
};

export const ChatView: React.FC<{
  currentUser: AppUser;
  chats: ChatThread[];
  rooms?: HangoutRoom[];
  activeChatId: string | null;
  usersMap: Record<string, AppUser>;
  friends: AppUser[];
  blockedUids?: Set<string>;
  myReports?: AbuseReport[];
  onSelectChat: (chatId: string | null) => void;
  onStartFriendChat: (friendUid: string) => void;
  onOpenRoom?: (roomId: string) => void;
  onCreateRoom?: () => void;
  onStartDirectCall?: (chatId: string, friendUid: string, callType: CallKind) => void;
  onOpenThemeSettings?: () => void;
  onNotify?: (message: string) => void;
  newChatRequestKey?: number;
}> = ({
  currentUser,
  chats,
  rooms = [],
  activeChatId,
  usersMap,
  friends,
  blockedUids,
  myReports,
  onSelectChat,
  onStartFriendChat,
  onOpenRoom,
  onCreateRoom,
  onStartDirectCall,
  onOpenThemeSettings,
  onNotify,
  newChatRequestKey = 0,
}) => {
  const { state, isWoodenNature, isMaterialSkin, visualSkin, activeMaterial } = useZappTheme();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [otherTyping, setOtherTyping] = useState(false);
  const [otherOnline, setOtherOnline] = useState(false);
  const [showWallpaperModal, setShowWallpaperModal] = useState(false);
  const [showThemeModal, setShowThemeModal] = useState(false);
  const [showSafetyModal, setShowSafetyModal] = useState(false);
  const [showClearChatsModal, setShowClearChatsModal] = useState(false);
  const [quickCallMode, setQuickCallMode] = useState<CallKind | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [composerNotice, setComposerNotice] = useState('');
  const [clearedMap, setClearedMap] = useState<Record<string, number>>(() =>
    loadClearedChatsMap(currentUser.uid),
  );

  // Dashboard Search state
  const [searchQuery, setSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [mobileSearchExpanded, setMobileSearchExpanded] = useState(false);
  const [searchingMessages, setSearchingMessages] = useState(false);
  const [messageResults, setMessageResults] = useState<MessageSearchResult[]>([]);
  const [directoryResults, setDirectoryResults] = useState<AppUser[]>([]);
  const [listFilter, setListFilter] = useState<'all' | 'chats' | 'groups'>('all');
  const [highlightedMessageId, setHighlightedMessageId] = useState<string | null>(null);

  const bottomRef = useRef<HTMLDivElement>(null);
  const messageListRef = useRef<HTMLDivElement>(null);
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const menuContainerRef = useRef<HTMLDivElement>(null);
  const searchContainerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const activeChat = chats.find((c) => c.id === activeChatId) || null;
  const otherUid = activeChat?.members.find((uid) => uid !== currentUser.uid) || '';
  const otherUser = usersMap[otherUid];
  const isOtherBlocked = Boolean(otherUid && blockedUids?.has(otherUid));
  const visibleMessages = messages.filter((m) => !m.deletedFor?.includes(currentUser.uid));

  useEffect(() => {
    setClearedMap(loadClearedChatsMap(currentUser.uid));
  }, [currentUser.uid]);

  useEffect(() => {
    if (!composerNotice) return;
    const t = setTimeout(() => setComposerNotice(''), 4000);
    return () => clearTimeout(t);
  }, [composerNotice]);

  useEffect(() => {
    if (!newChatRequestKey) return;
    setMobileSearchExpanded(true);
    setSearchOpen(true);
    const t = window.setTimeout(() => {
      searchInputRef.current?.focus();
    }, 60);
    return () => window.clearTimeout(t);
  }, [newChatRequestKey]);

  // Close dropdown menu & search popover on outside click or Escape
  useEffect(() => {
    if (!menuOpen && !searchOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (menuOpen && menuContainerRef.current && !menuContainerRef.current.contains(target)) {
        setMenuOpen(false);
      }
      if (searchOpen && searchContainerRef.current && !searchContainerRef.current.contains(target)) {
        setSearchOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMenuOpen(false);
        setSearchOpen(false);
        if (mobileSearchExpanded) {
          setMobileSearchExpanded(false);
        }
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [menuOpen, searchOpen, mobileSearchExpanded]);

  useEffect(() => {
    if (!activeChatId) {
      setMessages([]);
      return;
    }
    const unsub = subscribeChatMessages(activeChatId, (msgs) => {
      setMessages(msgs);
      if (loadCommSettings().readReceiptsEnabled) {
        void markDirectMessagesSeen(activeChatId, currentUser.uid, msgs);
      }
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

  // Scroll message list container directly so parent shell never jumps
  useEffect(() => {
    if (highlightedMessageId) return;
    const container = messageListRef.current;
    if (!container) return;
    container.scrollTo({ top: container.scrollHeight, behavior: 'smooth' });
  }, [visibleMessages.length, otherTyping, highlightedMessageId]);

  // Scroll smoothly to a jumped message search result and highlight it briefly
  useEffect(() => {
    if (!highlightedMessageId) return;
    const existsInThread = visibleMessages.some((m) => m.id === highlightedMessageId);
    if (!existsInThread) return;
    const raf = requestAnimationFrame(() => {
      const el = document.querySelector(`[data-message-id="${highlightedMessageId}"]`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    });
    const clearTimer = setTimeout(() => {
      setHighlightedMessageId(null);
    }, 2600);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(clearTimer);
    };
  }, [highlightedMessageId, visibleMessages]);

  // Instant contacts & conversations search
  const { contacts: matchedContacts, conversations: matchedConversations } = useMemo(
    () =>
      searchContactsAndConversations({
        query: searchQuery,
        currentUid: currentUser.uid,
        chats,
        friends,
        usersMap,
        clearedMap,
      }),
    [searchQuery, currentUser.uid, chats, friends, usersMap, clearedMap],
  );

  // Debounced, cached message-text search across real Firestore conversations
  const chatIdsKey = useMemo(() => chats.map((c) => c.id).join(','), [chats]);
  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (trimmed.length < 2) {
      setMessageResults([]);
      setDirectoryResults([]);
      setSearchingMessages(false);
      return;
    }

    let cancelled = false;
    setSearchingMessages(true);
    const timer = setTimeout(() => {
      const ids = chatIdsKey ? chatIdsKey.split(',') : [];
      void searchUsersByUsername(trimmed, currentUser.uid)
        .then((users) => {
          if (!cancelled) {
            setDirectoryResults(users.filter((u) => !blockedUids?.has(u.uid)));
          }
        })
        .catch(() => {
          if (!cancelled) setDirectoryResults([]);
        });
      void fetchRecentMessagesForSearch({
        chatIds: ids,
        liveChatId: activeChatId,
        liveMessages: messages,
      })
        .then((messagesByChat) => {
          if (cancelled) return;
          const matches = searchMessagesInCollection({
            query: trimmed,
            currentUid: currentUser.uid,
            chats,
            messagesByChat,
            usersMap,
          });
          setMessageResults(matches);
        })
        .catch(() => {
          if (!cancelled) setMessageResults([]);
        })
        .finally(() => {
          if (!cancelled) setSearchingMessages(false);
        });
    }, 200);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [searchQuery, chatIdsKey, activeChatId, messages, currentUser.uid, chats, usersMap, blockedUids]);

  const allMatchedContacts = useMemo(() => {
    const seen = new Set<string>();
    const out = [...matchedContacts];
    for (const item of matchedContacts) seen.add(item.user.uid);
    for (const user of directoryResults) {
      if (!user.uid || user.uid === currentUser.uid || seen.has(user.uid)) continue;
      seen.add(user.uid);
      const existing = chats.find((c) => c.members.includes(user.uid));
      out.push({ user, existingChatId: existing?.id || null });
    }
    return out;
  }, [matchedContacts, directoryResults, chats, currentUser.uid]);

  const clearSearch = useCallback(() => {
    setSearchQuery('');
    setMessageResults([]);
    setDirectoryResults([]);
    setSearchOpen(false);
    setMobileSearchExpanded(false);
  }, []);

  const handleHeaderCallClick = (callType: CallKind) => {
    if (!onStartDirectCall) return;
    if (activeChat && otherUid) {
      if (isOtherBlocked) {
        onNotify?.('Unblock this user before placing a call.');
        return;
      }
      onStartDirectCall(activeChat.id, otherUid, callType);
      return;
    }
    setQuickCallMode(callType);
  };

  const handleQuickCallTarget = async (
    friendUid: string,
    existingChatId: string | null,
    callType: CallKind,
  ) => {
    if (!onStartDirectCall) return;
    const chatId = existingChatId || (await getOrCreateDirectChat(currentUser.uid, friendUid));
    onSelectChat(chatId);
    onStartDirectCall(chatId, friendUid, callType);
  };

  const handleClearAllChatsConfirmed = async () => {
    const chatIds = chats.map((c) => c.id);
    const res = await clearAllDirectChatsForMe(currentUser.uid, chatIds);
    invalidateChatSearchCache();
    setClearedMap(loadClearedChatsMap(currentUser.uid));
    onNotify?.(
      res.clearedMessages > 0
        ? `Cleared ${res.clearedMessages} ${res.clearedMessages === 1 ? 'message' : 'messages'} from your view.`
        : 'All chats cleared from your view.',
    );
  };

  const reportSelectableTargets = useMemo<ReportTargetOption[]>(() => {
    if (activeChat && otherUid) return [];
    const seen = new Set<string>();
    const options: ReportTargetOption[] = [];
    for (const chat of chats) {
      const uid = chat.members.find((m) => m !== currentUser.uid);
      if (!uid || seen.has(uid)) continue;
      seen.add(uid);
      options.push({
        uid,
        user: usersMap[uid],
        contextId: chat.id,
      });
    }
    for (const friend of friends) {
      if (!friend.uid || friend.uid === currentUser.uid || seen.has(friend.uid)) continue;
      seen.add(friend.uid);
      options.push({
        uid: friend.uid,
        user: friend,
        contextId: `profile_${friend.uid}`,
      });
    }
    return options;
  }, [activeChat, otherUid, chats, friends, currentUser.uid, usersMap]);

  const notifyDirectRecipient = (previewBody: string) => {
    if (!activeChatId || !otherUid) return;
    void dispatchCrossDeviceNotification({
      recipientUids: [otherUid],
      senderUid: currentUser.uid,
      senderName: currentUser.displayName,
      kind: 'message',
      title: currentUser.displayName,
      body: previewBody.trim().slice(0, 160),
      targetType: 'chat',
      targetId: activeChatId,
      tag: `zapp-msg-${activeChatId}-${Date.now().toString(36)}`,
    });
  };

  const handleTypingChange = (isTyping: boolean) => {
    if (!activeChatId) return;
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    if (!loadCommSettings().typingIndicatorsEnabled) {
      if (!isTyping) {
        void setTypingStatus(activeChatId, currentUser.uid, false);
      }
      return;
    }
    void setTypingStatus(activeChatId, currentUser.uid, isTyping);
    if (isTyping) {
      typingTimeoutRef.current = setTimeout(() => {
        void setTypingStatus(activeChatId, currentUser.uid, false);
      }, 3000);
    }
  };

  const handleSendText = async (toSend: string) => {
    if (!activeChatId || !toSend.trim()) return;
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    await Promise.all([
      sendDirectMessage(activeChatId, currentUser.uid, toSend),
      setTypingStatus(activeChatId, currentUser.uid, false),
    ]);
    notifyDirectRecipient(formatZappTextPreview(toSend));
  };

  const handleSendVoice = async (voiceMeta: VoiceMessageMeta) => {
    if (!activeChatId) return;
    const preview = await sendDirectRichMessage(activeChatId, currentUser.uid, {
      messageType: 'voice',
      voiceMeta,
    });
    notifyDirectRecipient(preview);
  };

  const handleSendSticker = async (stickerMeta: StickerMessageMeta) => {
    if (!activeChatId) return;
    const preview = await sendDirectRichMessage(activeChatId, currentUser.uid, {
      messageType: 'sticker',
      stickerMeta,
    });
    notifyDirectRecipient(preview);
  };

  const handleSendMedia = async (params: {
    messageType: 'media' | 'file';
    attachments: ChatAttachment[];
    caption: string;
  }) => {
    if (!activeChatId) return;
    const preview = await sendDirectRichMessage(activeChatId, currentUser.uid, {
      messageType: params.messageType,
      attachments: params.attachments,
      caption: params.caption,
    });
    notifyDirectRecipient(preview);
  };

  const activeWallpaper = activeChat
    ? state.chatAppearance.perChatWallpapers[activeChat.id] || state.chatAppearance.defaultWallpaper
    : state.chatAppearance.defaultWallpaper;

  const trimmedQuery = searchQuery.trim();
  const matchedGroups = useMemo(() => {
    const q = trimmedQuery.toLowerCase();
    if (!q) return [];
    return rooms.filter((r) => (r.name || '').toLowerCase().includes(q));
  }, [rooms, trimmedQuery]);

  const hasAnySearchResults =
    matchedConversations.length > 0 ||
    matchedGroups.length > 0 ||
    allMatchedContacts.length > 0 ||
    messageResults.length > 0;
  const showSearchDropdown = searchOpen && trimmedQuery.length > 0;

  return (
    <div className="h-full min-h-0 overflow-hidden flex flex-col zapp-enter">
      {/* Unified Neon Glass Chat Dashboard Header */}
      <header className="zapp-nav h-14 sm:h-15 px-3 sm:px-5 border-b border-[var(--zapp-border)] flex items-center justify-between gap-2 sm:gap-4 relative z-30 shrink-0 overflow-hidden">
        {isWoodenNature ? (
          <WoodenLeafCorner position="tr" size="sm" />
        ) : visualSkin !== 'original' ? (
          <MaterialDecorCorner skin={visualSkin} position="tr" size="sm" />
        ) : null}
        {/* Left Zone: Mobile Active Chat Identity OR Full Search Bar */}
        {activeChat && !mobileSearchExpanded && (
          <div className="relative z-20 flex md:hidden items-center gap-2 min-w-0 flex-1">
            <button
              type="button"
              onClick={() => onSelectChat(null)}
              aria-label="Back to chats"
              className="zapp-icon-circle min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <AvatarHalo
              photoUrl={otherUser?.photoUrl}
              name={otherUser?.displayName || 'Friend'}
              size="sm"
              ring="cyan"
              online={otherOnline}
            />
            <div className="min-w-0">
              <p
                className="font-semibold text-sm truncate leading-tight"
                style={activeMaterial ? { color: activeMaterial.preview.barText } : undefined}
              >
                {otherUser?.displayName || 'Friend'}
              </p>
              {otherTyping ? (
                <p
                  className="text-[11px] font-medium truncate"
                  style={{ color: activeMaterial ? activeMaterial.preview.highlightColor : 'var(--zapp-accent)' }}
                >
                  Typing...
                </p>
              ) : otherOnline ? (
                <p
                  className={`text-[11px] font-medium truncate ${
                    isWoodenNature ? 'text-[#9be85c]' : isMaterialSkin ? '' : 'text-emerald-400'
                  }`}
                  style={
                    isMaterialSkin && !isWoodenNature && activeMaterial
                      ? { color: activeMaterial.preview.highlightColor }
                      : undefined
                  }
                >
                  Online
                </p>
              ) : null}
            </div>
          </div>
        )}

        {/* Premium Pill Search Bar */}
        <div
          ref={searchContainerRef}
          className={`${
            activeChat && !mobileSearchExpanded ? 'hidden md:flex' : 'flex'
          } items-center gap-2.5 flex-1 min-w-0 max-w-xl relative`}
        >
          {activeChat && mobileSearchExpanded && (
            <button
              type="button"
              onClick={() => {
                setMobileSearchExpanded(false);
                setSearchOpen(false);
              }}
              aria-label="Close search"
              className="md:hidden zapp-icon-circle min-h-[40px] min-w-[40px] rounded-full flex items-center justify-center shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          )}

          <span className="hidden lg:inline text-base font-bold tracking-tight whitespace-nowrap shrink-0 zapp-title-glow">
            Chats
          </span>

          <div className="relative flex-1 min-w-0 flex items-center">
            <Search className="w-4 h-4 text-[var(--zapp-muted)] absolute left-3.5 pointer-events-none" />
            <input
              ref={searchInputRef}
              type="search"
              value={searchQuery}
              onFocus={() => setSearchOpen(true)}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setSearchOpen(true);
              }}
              placeholder="Search users, chats, or messages..."
              aria-label="Search users, conversations, and messages"
              className="zapp-input w-full h-10 pl-10 pr-9 rounded-full text-sm transition-all focus:ring-2 focus:ring-cyan-400/30"
            />
            {searchingMessages && trimmedQuery.length >= 2 && (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--zapp-muted)] absolute right-9 pointer-events-none" />
            )}
            {searchQuery && (
              <button
                type="button"
                onClick={clearSearch}
                aria-label="Clear search"
                className="absolute right-1.5 w-7 h-7 rounded-full flex items-center justify-center text-[var(--zapp-muted)] hover:text-[var(--zapp-text)] hover:bg-[var(--zapp-card-hover)] transition-colors"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Live Search Results Popover */}
          {showSearchDropdown && (
            <div
              role="region"
              aria-label="Search results"
              className="zapp-glass-elevated absolute top-full left-0 right-0 mt-2 max-h-[70vh] overflow-y-auto rounded-3xl border shadow-2xl z-50 zapp-enter"
            >
              {!hasAnySearchResults && !searchingMessages ? (
                <div className="p-6 text-center space-y-2">
                  <div className="w-10 h-10 rounded-2xl bg-[var(--zapp-surface)] border border-[var(--zapp-border)] flex items-center justify-center mx-auto">
                    <Search className="w-4 h-4 text-[var(--zapp-muted)]" />
                  </div>
                  <p className="text-sm font-semibold">
                    No results for &ldquo;{trimmedQuery}&rdquo;
                  </p>
                  <p className="text-xs text-[var(--zapp-muted)]">
                    Try searching a name, username, or a word from your messages.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-[var(--zapp-border)]">
                  {/* Conversations */}
                  {matchedConversations.length > 0 && (
                    <div className="p-2">
                      <p className="px-2.5 py-1 text-[11px] font-semibold text-[var(--zapp-muted)]">
                        Conversations · {matchedConversations.length}
                      </p>
                      <div className="space-y-0.5">
                        {matchedConversations.map((item) => (
                          <button
                            key={item.chat.id}
                            type="button"
                            onClick={() => {
                              onSelectChat(item.chat.id);
                              clearSearch();
                            }}
                            className="w-full px-2.5 py-2 rounded-xl flex items-center gap-3 text-left hover:bg-[var(--zapp-surface)] transition-colors"
                          >
                            <UserAvatar
                              photoUrl={item.partner?.photoUrl}
                              name={item.partner?.displayName || 'Friend'}
                              size="sm"
                            />
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-semibold truncate">
                                  {item.partner?.displayName || 'Friend'}
                                </span>
                                <span className="text-[11px] text-[var(--zapp-muted)] tabular-nums shrink-0">
                                  {formatRelativeTime(item.chat.lastTime)}
                                </span>
                              </div>
                              <p className="text-xs text-[var(--zapp-muted)] truncate">
                                {item.previewText}
                              </p>
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Messages */}
                  {(messageResults.length > 0 || (searchingMessages && trimmedQuery.length >= 2)) && (
                    <div className="p-2">
                      <div className="px-2.5 py-1 flex items-center justify-between text-[11px] font-semibold text-[var(--zapp-muted)]">
                        <span>
                          Messages{messageResults.length > 0 ? ` · ${messageResults.length}` : ''}
                        </span>
                        {searchingMessages && (
                          <span className="inline-flex items-center gap-1">
                            <Loader2 className="w-3 h-3 animate-spin" />
                            Searching
                          </span>
                        )}
                      </div>
                      {messageResults.length > 0 && (
                        <div className="space-y-0.5">
                          {messageResults.map((hit) => (
                            <button
                              key={`${hit.chatId}_${hit.messageId}`}
                              type="button"
                              onClick={() => {
                                onSelectChat(hit.chatId);
                                setHighlightedMessageId(hit.messageId);
                                clearSearch();
                              }}
                              className="w-full px-2.5 py-2 rounded-xl flex items-start gap-2.5 text-left hover:bg-[var(--zapp-surface)] transition-colors"
                            >
                              <div className="w-8 h-8 rounded-xl bg-[var(--zapp-surface)] border border-[var(--zapp-border)] flex items-center justify-center shrink-0 mt-0.5">
                                <MessageSquareText className="w-3.5 h-3.5 zapp-icon-accent" />
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-xs font-semibold truncate">
                                    {hit.partner?.displayName || 'Friend'}
                                  </span>
                                  {hit.timeMs > 0 && (
                                    <span className="text-[11px] text-[var(--zapp-muted)] tabular-nums shrink-0">
                                      {new Date(hit.timeMs).toLocaleDateString(undefined, {
                                        month: 'short',
                                        day: 'numeric',
                                      })}
                                    </span>
                                  )}
                                </div>
                                <p className="text-xs text-[var(--zapp-muted)] truncate mt-0.5">
                                  {hit.senderUid === currentUser.uid ? 'You: ' : ''}
                                  {hit.snippet.before}
                                  {hit.snippet.match && (
                                    <mark className="bg-[var(--zapp-primary)]/20 text-[var(--zapp-text)] font-semibold rounded px-0.5">
                                      {hit.snippet.match}
                                    </mark>
                                  )}
                                  {hit.snippet.after}
                                </p>
                              </div>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Groups */}
                  {matchedGroups.length > 0 && (
                    <div className="p-2">
                      <p className="px-2.5 py-1 text-[11px] font-semibold text-[var(--zapp-muted)]">
                        Groups · {matchedGroups.length}
                      </p>
                      <div className="space-y-0.5">
                        {matchedGroups.map((group) => (
                          <button
                            key={group.id}
                            type="button"
                            onClick={() => {
                              onOpenRoom?.(group.id);
                              clearSearch();
                            }}
                            className="w-full px-2.5 py-2 rounded-xl flex items-center justify-between gap-3 text-left hover:bg-[var(--zapp-surface)] transition-colors"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span className="w-8 h-8 rounded-full bg-[var(--zapp-accent-soft)] flex items-center justify-center shrink-0 text-sm">
                                {group.icon || <UsersRound className="w-4 h-4 text-[var(--zapp-accent)]" />}
                              </span>
                              <div className="min-w-0">
                                <p className="text-xs font-semibold truncate">{group.name}</p>
                                <p className="text-[11px] text-[var(--zapp-muted)] truncate">
                                  {group.members.length} {group.members.length === 1 ? 'member' : 'members'} · Group
                                </p>
                              </div>
                            </div>
                            <span className="text-[11px] font-semibold text-[var(--zapp-accent)] shrink-0">
                              Open
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Users (direct chat lookup) */}
                  {allMatchedContacts.length > 0 && (
                    <div className="p-2">
                      <p className="px-2.5 py-1 text-[11px] font-semibold text-[var(--zapp-muted)]">
                        Users · {allMatchedContacts.length}
                      </p>
                      <div className="space-y-0.5">
                        {allMatchedContacts.map(({ user, existingChatId }) => (
                          <button
                            key={user.uid}
                            type="button"
                            onClick={() => {
                              if (existingChatId) {
                                onSelectChat(existingChatId);
                              } else {
                                onStartFriendChat(user.uid);
                              }
                              clearSearch();
                            }}
                            className="w-full px-2.5 py-2 rounded-xl flex items-center justify-between gap-3 text-left hover:bg-[var(--zapp-surface)] transition-colors"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <UserAvatar
                                photoUrl={user.photoUrl}
                                name={user.displayName}
                                size="sm"
                              />
                              <div className="min-w-0">
                                <p className="text-xs font-semibold truncate">{user.displayName}</p>
                                <p className="text-[11px] text-[var(--zapp-muted)] truncate">
                                  @{user.username}
                                </p>
                              </div>
                            </div>
                            <span className="text-[11px] font-semibold text-[var(--zapp-accent)] inline-flex items-center gap-1 shrink-0">
                              <UserIcon className="w-3 h-3" />
                              Chat
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right Zone: Circular Neon Glass Actions */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {activeChat && !mobileSearchExpanded && (
            <button
              type="button"
              onClick={() => {
                setMobileSearchExpanded(true);
                setSearchOpen(true);
                setTimeout(() => searchInputRef.current?.focus(), 40);
              }}
              aria-label="Search chats and messages"
              className="md:hidden zapp-icon-circle min-h-[40px] min-w-[40px] rounded-full flex items-center justify-center shrink-0"
            >
              <Search className="w-4 h-4 zapp-icon-accent" />
            </button>
          )}

          {onStartDirectCall && (
            <>
              <button
                type="button"
                disabled={Boolean(activeChat && isOtherBlocked)}
                onClick={() => handleHeaderCallClick('voice')}
                aria-label="Voice call"
                title={activeChat ? `Voice call ${otherUser?.displayName || 'friend'}` : 'New voice call'}
                className="zapp-icon-circle min-h-[40px] min-w-[40px] lg:px-3.5 rounded-full text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-40 transition-all active:scale-95"
              >
                <Phone className="w-4 h-4 zapp-icon-accent" />
                <span className="hidden lg:inline">Voice Call</span>
              </button>

              <button
                type="button"
                disabled={Boolean(activeChat && isOtherBlocked)}
                onClick={() => handleHeaderCallClick('video')}
                aria-label="Video call"
                title={activeChat ? `Video call ${otherUser?.displayName || 'friend'}` : 'New video call'}
                className="zapp-pill-primary text-white min-h-[40px] min-w-[40px] lg:px-4 rounded-full text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-40 transition-all active:scale-95"
              >
                <Video className="w-4 h-4" />
                <span className="hidden lg:inline">Video Call</span>
              </button>
            </>
          )}

          {/* Three-Dot Menu (⋮) */}
          <div ref={menuContainerRef} className="relative">
            <button
              type="button"
              onClick={() => {
                setMenuOpen((v) => !v);
                setSearchOpen(false);
              }}
              aria-label="Chat options menu"
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              className={`zapp-icon-circle min-h-[40px] min-w-[40px] rounded-full flex items-center justify-center shrink-0 transition-colors ${
                menuOpen ? 'ring-2 ring-[var(--zapp-primary)] text-[var(--zapp-accent)]' : ''
              }`}
            >
              <MoreVertical className="w-4 h-4" />
            </button>

            {menuOpen && (
              <div
                role="menu"
                aria-label="Chat dashboard options"
                className="zapp-glass-elevated absolute right-0 top-full mt-2 w-60 p-1.5 rounded-3xl border shadow-2xl z-50 zapp-enter"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    setShowThemeModal(true);
                  }}
                  className="w-full px-3 py-2.5 rounded-xl flex items-center gap-3 text-left hover:bg-[var(--zapp-surface)] transition-colors"
                >
                  <span className="w-8 h-8 rounded-lg bg-[var(--zapp-surface)] border border-[var(--zapp-border)] flex items-center justify-center shrink-0">
                    <Palette className="w-4 h-4 zapp-icon-accent" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold truncate">Change Theme</p>
                    <p className="text-[11px] text-[var(--zapp-muted)] truncate">
                      Themes, bubbles &amp; wallpaper
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    setShowSafetyModal(true);
                  }}
                  className="w-full px-3 py-2.5 rounded-xl flex items-center gap-3 text-left hover:bg-[var(--zapp-surface)] transition-colors"
                >
                  <span className="w-8 h-8 rounded-lg bg-amber-500/12 text-amber-500 flex items-center justify-center shrink-0">
                    <Flag className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold truncate">Report</p>
                    <p className="text-[11px] text-[var(--zapp-muted)] truncate">
                      Report a conversation or user
                    </p>
                  </div>
                </button>

                <div className="my-1.5 border-t border-[var(--zapp-border)]" />

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    setShowClearChatsModal(true);
                  }}
                  className="w-full px-3 py-2.5 rounded-xl flex items-center gap-3 text-left hover:bg-rose-500/10 transition-colors"
                >
                  <span className="w-8 h-8 rounded-lg bg-rose-500/12 text-rose-500 flex items-center justify-center shrink-0">
                    <Trash2 className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-rose-500 truncate">Clear All Chats</p>
                    <p className="text-[11px] text-[var(--zapp-muted)] truncate">
                      Hide history on your account
                    </p>
                  </div>
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Split Workspace: Sidebar + Conversation */}
      <div className="flex-1 min-h-0 flex">
        {/* Chat List Sidebar */}
        <aside
          className={`${
            activeChatId ? 'hidden md:flex' : 'flex'
          } ${isMaterialSkin ? 'wn-parchment border-[var(--mat-card-border,#8f5120)]' : 'bg-[var(--zapp-surface)] border-[var(--zapp-border)]'} w-full md:w-80 lg:w-96 flex-col border-r`}
        >
          <div className="px-4 pt-3 pb-2.5 border-b border-[var(--zapp-glass-border)] space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h1 className="text-sm font-bold tracking-tight">Conversations</h1>
              <span className="text-[11px] font-medium text-[var(--zapp-muted)] tabular-nums">
                {chats.length} {chats.length === 1 ? 'chat' : 'chats'}
              </span>
            </div>

            <SegmentedPillTabs
              size="sm"
              fullWidth
              value={listFilter}
              onChange={setListFilter}
              items={[
                { id: 'all', label: 'All' },
                { id: 'chats', label: 'Chats', count: chats.length },
                { id: 'groups', label: 'Groups', count: rooms.length },
              ]}
            />
          </div>

          <StoriesStrip
            currentUser={currentUser}
            friends={friends}
            usersMap={usersMap}
            blockedUids={blockedUids}
            compact
            onOpenChatById={(chatId) => onSelectChat(chatId)}
            onNotify={onNotify}
          />

          <div className="flex-1 zapp-scroll-pane p-2.5 space-y-1.5 pb-6 lg:pb-3">
            {chats.length === 0 && rooms.length === 0 ? (
              <GlassSurface variant="subtle" radius="3xl" padding="md" className="m-2 text-center space-y-3">
                <div className="zapp-icon-circle w-12 h-12 rounded-full flex items-center justify-center mx-auto">
                  <MessageCircle className="w-5 h-5 zapp-icon-accent" />
                </div>
                <p className="text-sm font-semibold">No chats or groups yet</p>
                <p className="text-xs text-[var(--zapp-muted)]">
                  Search any username above to chat, or create a group to talk together.
                </p>
                {onCreateRoom && (
                  <NeonPillButton variant="primary" size="sm" onClick={onCreateRoom}>
                    Create Group
                  </NeonPillButton>
                )}
              </GlassSurface>
            ) : (
              <>
                {(listFilter === 'all' || listFilter === 'chats') &&
                  chats.map((chat) => {
                    const partnerUid = chat.members.find((m) => m !== currentUser.uid) || '';
                    const partner = usersMap[partnerUid];
                    const isSelected = chat.id === activeChatId;
                    const previewCleared = isChatPreviewClearedForUser(chat, clearedMap);
                    return (
                      <button
                        key={chat.id}
                        type="button"
                        onClick={() => onSelectChat(chat.id)}
                        className={`w-full px-3 py-2.5 rounded-xl flex items-center gap-3 text-left transition-colors border ${
                          isSelected
                            ? isMaterialSkin
                              ? 'wn-chat-row-selected'
                              : 'bg-[var(--zapp-accent-soft)] border-[var(--zapp-primary)]/40'
                            : isMaterialSkin
                              ? 'wn-chat-list-row border-transparent'
                              : 'border-transparent hover:bg-[var(--zapp-card-hover)]'
                        }`}
                      >
                        <AvatarHalo
                          photoUrl={partner?.photoUrl}
                          name={partner?.displayName || 'User'}
                          size="md"
                          ring={isSelected ? 'cyan' : 'muted'}
                        />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-sm truncate">
                              {partner?.displayName || 'Friend'}
                            </span>
                            <span className="text-[11px] text-[var(--zapp-muted)] tabular-nums shrink-0">
                              {formatRelativeTime(chat.lastTime)}
                            </span>
                          </div>
                          <p
                            className={`text-xs truncate mt-0.5 ${
                              previewCleared
                                ? 'italic text-[var(--zapp-muted)]/75'
                                : 'text-[var(--zapp-muted)]'
                            }`}
                          >
                            {previewCleared
                              ? 'Chat cleared'
                              : chat.lastMessage || 'Start a conversation'}
                          </p>
                        </div>
                      </button>
                    );
                  })}

                {(listFilter === 'all' || listFilter === 'groups') &&
                  rooms.map((group) => (
                    <button
                      key={group.id}
                      type="button"
                      onClick={() => onOpenRoom?.(group.id)}
                      className={`w-full px-3 py-2.5 rounded-xl flex items-center gap-3 text-left transition-colors border ${
                        isMaterialSkin
                          ? 'wn-chat-list-row border-transparent'
                          : 'border-transparent hover:bg-[var(--zapp-card-hover)]'
                      }`}
                    >
                      <span className="w-11 h-11 rounded-full bg-[var(--zapp-accent-soft)] border border-[var(--zapp-border)] flex items-center justify-center shrink-0 text-lg">
                        {group.icon || <UsersRound className="w-5 h-5 text-[var(--zapp-accent)]" />}
                      </span>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-sm truncate">{group.name}</span>
                          <span className="text-[11px] text-[var(--zapp-muted)] tabular-nums shrink-0">
                            {formatRelativeTime(group.updatedAt || group.createdAt)}
                          </span>
                        </div>
                        <p className="text-xs text-[var(--zapp-muted)] truncate mt-0.5">
                          {group.members.length} {group.members.length === 1 ? 'member' : 'members'} · Group
                        </p>
                      </div>
                    </button>
                  ))}

                {listFilter === 'chats' && chats.length === 0 && (
                  <p className="text-xs text-[var(--zapp-muted)] text-center py-8">
                    No active conversations yet.
                  </p>
                )}

                {listFilter === 'groups' && (
                  <div className="px-2 pt-2 space-y-3 text-center">
                    {rooms.length === 0 && (
                      <p className="text-xs text-[var(--zapp-muted)] py-6">
                        No groups yet. Create one to chat and call together.
                      </p>
                    )}
                    {onCreateRoom && (
                      <NeonPillButton
                        variant="secondary"
                        size="sm"
                        fullWidth
                        leadingIcon={<UsersRound className="w-4 h-4" />}
                        onClick={onCreateRoom}
                      >
                        Create New Group
                      </NeonPillButton>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        </aside>

        {/* Active Chat Thread */}
        <section
          className={`${activeChatId ? 'flex' : 'hidden md:flex'} flex-1 flex-col min-w-0 min-h-0 overflow-hidden relative`}
        >
          {activeChat ? (
            <>
              {/* Desktop / Tablet Thread Identity Sub-Header */}
              <div
                className={`hidden md:flex h-15 px-5 border-b items-center justify-between gap-3 relative z-10 shrink-0 overflow-hidden ${
                  isMaterialSkin ? 'wn-wood-plank wn-chat-header' : ''
                }`}
                style={
                  isMaterialSkin
                    ? undefined
                    : {
                        backgroundColor: 'var(--zapp-chat-header)',
                        borderColor: 'var(--zapp-chat-border)',
                        color: 'var(--zapp-chat-header-text)',
                      }
                }
              >
                {isWoodenNature ? (
                  <WoodenLeafCorner position="tr" size="sm" />
                ) : visualSkin !== 'original' ? (
                  <MaterialDecorCorner skin={visualSkin} position="tr" size="sm" />
                ) : null}
                <div className="relative z-20 flex items-center gap-3 min-w-0">
                  <AvatarHalo
                    photoUrl={otherUser?.photoUrl}
                    name={otherUser?.displayName || 'Friend'}
                    size="sm"
                    ring="cyan"
                    online={otherOnline}
                  />
                  <div className="min-w-0">
                    <p
                      className="font-semibold text-sm truncate"
                      style={{ color: activeMaterial ? activeMaterial.preview.barText : 'var(--zapp-chat-header-text)' }}
                    >
                      {otherUser?.displayName || 'Friend'}
                    </p>
                    {otherTyping ? (
                      <p
                        className="text-xs font-medium truncate"
                        style={{ color: activeMaterial ? activeMaterial.preview.highlightColor : 'var(--zapp-chat-accent)' }}
                      >
                        Typing...
                      </p>
                    ) : otherOnline ? (
                      <p
                        className={`text-xs font-medium truncate ${
                          isWoodenNature ? 'text-[#9be85c]' : isMaterialSkin ? '' : 'text-emerald-400'
                        }`}
                        style={
                          isMaterialSkin && !isWoodenNature && activeMaterial
                            ? { color: activeMaterial.preview.highlightColor }
                            : undefined
                        }
                      >
                        Online
                      </p>
                    ) : null}
                  </div>
                </div>

                <div className="relative z-20">
                  <NeonPillButton
                    variant="secondary"
                    size="sm"
                    leadingIcon={
                      <Palette
                        className="w-3.5 h-3.5"
                        style={{
                          color: isWoodenNature
                            ? '#663515'
                            : activeMaterial
                              ? activeMaterial.palette.icon
                              : 'var(--zapp-chat-accent)',
                        }}
                      />
                    }
                    onClick={() => setShowWallpaperModal(true)}
                    aria-label="Customize chat wallpaper"
                  >
                    Wallpaper
                  </NeonPillButton>
                </div>
              </div>

              <div
                className={`relative flex-1 min-h-0 flex flex-col ${isMaterialSkin ? 'wn-parchment' : ''}`}
                style={isMaterialSkin ? undefined : { backgroundColor: 'var(--zapp-chat-bg)' }}
              >
                <WallpaperCanvas
                  config={activeWallpaper}
                  pattern={state.chatAppearance.pattern}
                  scope="absolute"
                />
                <div ref={messageListRef} className="relative z-10 flex-1 zapp-scroll-pane p-4 sm:p-6 space-y-4">
                  {visibleMessages.length === 0 ? (
                    <div className="h-full min-h-[200px] flex flex-col items-center justify-center text-center space-y-2 opacity-80">
                      <div className="w-11 h-11 rounded-2xl bg-[var(--zapp-card)]/90 border border-[var(--zapp-border)] flex items-center justify-center">
                        <MessageCircle className="w-5 h-5 zapp-icon-accent" />
                      </div>
                      <p className="text-sm font-semibold">
                        Say hello to {otherUser?.displayName || 'your friend'}
                      </p>
                      <p className="text-xs text-[var(--zapp-muted)] max-w-xs">
                        Send a message, voice note, photo, or sticker to get started.
                      </p>
                    </div>
                  ) : (
                    visibleMessages.map((msg) => {
                      const isLatest = msg.id === messages[messages.length - 1]?.id;
                      const isHighlighted = highlightedMessageId === msg.id;
                      return (
                        <div
                          key={msg.id}
                          data-message-id={msg.id}
                          className={`transition-all duration-300 rounded-2xl ${
                            isHighlighted
                              ? 'ring-2 ring-[var(--zapp-primary)] bg-[var(--zapp-primary)]/10 p-1.5 -m-1.5'
                              : ''
                          }`}
                        >
                          <MessageBubble
                            message={msg}
                            isMine={msg.senderUid === currentUser.uid}
                            myUid={currentUser.uid}
                            scopeType="chat"
                            scopeId={activeChat.id}
                            onReact={(emoji) =>
                              void toggleDirectReaction(activeChat.id, msg, currentUser.uid, emoji)
                            }
                            onDelete={() => {
                              invalidateChatSearchCache(activeChat.id);
                              void deleteDirectMessage(activeChat.id, msg, isLatest);
                            }}
                            onDeleteForMe={() => {
                              invalidateChatSearchCache(activeChat.id);
                              void deleteDirectMessageForMe(activeChat.id, msg, currentUser.uid);
                            }}
                            onCallBack={
                              onStartDirectCall && otherUid
                                ? (kind) => onStartDirectCall(activeChat.id, otherUid, kind)
                                : undefined
                            }
                          />
                        </div>
                      );
                    })
                  )}
                  {otherTyping && (
                    <div className="text-xs text-[var(--zapp-muted)] italic px-1">
                      {otherUser?.displayName || 'Friend'} is typing...
                    </div>
                  )}
                  <div ref={bottomRef} />
                </div>
              </div>

              {composerNotice && (
                <div className="relative z-10 px-4 py-2 bg-rose-500/12 border-t border-rose-500/30 text-rose-500 text-xs font-medium">
                  {composerNotice}
                </div>
              )}

              {isOtherBlocked ? (
                <div className="zapp-nav relative z-10 p-3 sm:p-4 border-t border-[var(--zapp-border)] flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-xs text-rose-400 font-medium min-w-0">
                    <Ban className="w-4 h-4 shrink-0" />
                    <span className="truncate">
                      You blocked {otherUser?.displayName || 'this user'}. Calls &amp; messages are
                      disabled.
                    </span>
                  </div>
                  <NeonPillButton
                    variant="secondary"
                    size="sm"
                    onClick={() => void unblockUser(currentUser.uid, otherUid)}
                  >
                    Unblock
                  </NeonPillButton>
                </div>
              ) : (
                <div className="relative z-10">
                  <ChatComposer
                    currentUid={currentUser.uid}
                    scopeType="chat"
                    scopeId={activeChat.id}
                    placeholder={`Message ${otherUser?.displayName || 'friend'}...`}
                    onTypingChange={handleTypingChange}
                    onSendText={handleSendText}
                    onSendVoice={handleSendVoice}
                    onSendSticker={handleSendSticker}
                    onSendMedia={handleSendMedia}
                    onNotice={setComposerNotice}
                  />
                </div>
              )}
            </>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
              <GlassSurface variant="subtle" radius="2xl" padding="lg" className="space-y-3 max-w-sm">
                <div className="zapp-icon-circle w-14 h-14 rounded-full flex items-center justify-center mx-auto">
                  <MessageCircle className="w-7 h-7 zapp-icon-accent" />
                </div>
                <h2 className="text-lg font-bold">Select a conversation</h2>
                <p className="text-sm text-[var(--zapp-muted)]">
                  Choose a person from the list or use Search above to start chatting right away.
                </p>
              </GlassSurface>
            </div>
          )}
        </section>
      </div>

      {/* Modals */}
      {showWallpaperModal && activeChat && (
        <ChatWallpaperModal
          chatId={activeChat.id}
          chatTitle={otherUser?.displayName || 'Direct Chat'}
          onClose={() => setShowWallpaperModal(false)}
        />
      )}

      {showThemeModal && (
        <ChatThemeQuickModal
          hasActiveChat={Boolean(activeChat)}
          onOpenChatWallpaper={activeChat ? () => setShowWallpaperModal(true) : undefined}
          onOpenFullThemeSettings={onOpenThemeSettings}
          onClose={() => setShowThemeModal(false)}
        />
      )}

      {quickCallMode && onStartDirectCall && (
        <QuickCallModal
          callType={quickCallMode}
          currentUid={currentUser.uid}
          chats={chats}
          friends={friends}
          usersMap={usersMap}
          blockedUids={blockedUids}
          onCallTarget={handleQuickCallTarget}
          onClose={() => setQuickCallMode(null)}
        />
      )}

      {showSafetyModal && (
        <BlockReportModal
          myUid={currentUser.uid}
          targetUid={otherUid}
          targetUser={otherUser}
          contextType="chat"
          contextId={activeChat?.id || ''}
          isAlreadyBlocked={isOtherBlocked}
          existingReports={myReports}
          selectableTargets={activeChat && otherUid ? undefined : reportSelectableTargets}
          onClose={() => setShowSafetyModal(false)}
          onCompleted={(res) => {
            if (res.reported && res.blocked) {
              onNotify?.('Report submitted and user blocked.');
            } else if (res.reported) {
              onNotify?.('Report submitted securely.');
            } else if (res.blocked) {
              onNotify?.('User blocked.');
            }
          }}
        />
      )}

      {showClearChatsModal && (
        <ClearAllChatsModal
          chatsCount={chats.length}
          onConfirmClear={handleClearAllChatsConfirmed}
          onClose={() => setShowClearChatsModal(false)}
        />
      )}
    </div>
  );
};

