import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Check, CheckCheck, MessageCircle, Send, Smile, Trash2 } from 'lucide-react';
import { UserAvatar } from '../../components/UserAvatar';
import { REACTION_EMOJIS } from '../../core/constants';
import { formatMessageTime, formatRelativeTime } from '../../core/utils';
import { AppUser, ChatMessage, ChatThread } from '../../models/types';
import {
  deleteDirectMessage,
  markDirectMessagesSeen,
  sendDirectMessage,
  setTypingStatus,
  subscribeChatMessages,
  subscribeTypingStatus,
  toggleDirectReaction,
} from '../../services/chatService';

export const MessageBubble: React.FC<{
  message: ChatMessage;
  isMine: boolean;
  sender?: AppUser;
  showSenderName?: boolean;
  myUid: string;
  onReact: (emoji: string) => void;
  onDelete: () => void;
}> = ({ message, isMine, sender, showSenderName, myUid, onReact, onDelete }) => {
  const [showPicker, setShowPicker] = useState(false);

  if (message.isSystem) {
    return (
      <div className="my-2 flex justify-center">
        <div className="max-w-lg px-4 py-2.5 rounded-2xl bg-violet-50 dark:bg-violet-950/50 border border-violet-200 dark:border-violet-800 text-xs text-violet-800 dark:text-violet-200 text-center leading-relaxed">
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

  return (
    <div className={`group flex flex-col ${isMine ? 'items-end' : 'items-start'}`}>
      {showSenderName && !isMine && (
        <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1 px-1">
          {sender?.displayName || 'Member'}
        </span>
      )}

      <div className={`flex items-end gap-2 max-w-[85%] sm:max-w-[70%] ${isMine ? 'flex-row-reverse' : 'flex-row'}`}>
        {!isMine && showSenderName && (
          <UserAvatar photoUrl={sender?.photoUrl} name={sender?.displayName || 'M'} size="xs" />
        )}

        <div className="relative">
          <div
            className={`px-4 py-2.5 rounded-2xl text-sm leading-relaxed break-words ${
              message.deleted
                ? 'bg-slate-100 dark:bg-slate-800/70 text-slate-400 italic'
                : isMine
                  ? 'bg-violet-600 text-white rounded-br-md'
                  : 'bg-white dark:bg-[#1A1726] border border-slate-200 dark:border-slate-800 text-[#14111E] dark:text-[#F4F2FA] rounded-bl-md'
            }`}
          >
            {message.deleted ? 'Message deleted' : message.text}
          </div>

          {!message.deleted && (
            <div
              className={`absolute top-1/2 -translate-y-1/2 ${
                isMine ? '-left-16' : '-right-16'
              } opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity flex items-center gap-1`}
            >
              <button
                type="button"
                aria-label="React to message"
                onClick={() => setShowPicker((v) => !v)}
                className="w-7 h-7 rounded-lg bg-white dark:bg-[#1E1B2B] border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-violet-600 flex items-center justify-center shadow-sm"
              >
                <Smile className="w-3.5 h-3.5" />
              </button>
              {isMine && (
                <button
                  type="button"
                  aria-label="Delete message"
                  onClick={onDelete}
                  className="w-7 h-7 rounded-lg bg-white dark:bg-[#1E1B2B] border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-rose-600 flex items-center justify-center shadow-sm"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}

          {showPicker && !message.deleted && (
            <div
              className={`absolute z-20 bottom-full mb-1.5 ${
                isMine ? 'right-0' : 'left-0'
              } flex items-center gap-1 p-1.5 rounded-xl bg-white dark:bg-[#1E1B2B] border border-slate-200 dark:border-slate-700 shadow-lg`}
            >
              {REACTION_EMOJIS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => {
                    onReact(emoji);
                    setShowPicker(false);
                  }}
                  className={`w-8 h-8 rounded-lg text-base hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center ${
                    myReaction === emoji ? 'bg-violet-100 dark:bg-violet-900/50' : ''
                  }`}
                >
                  {emoji}
                </button>
              ))}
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
              className={`px-2 py-0.5 rounded-lg text-xs border transition-colors ${
                myReaction === emoji
                  ? 'bg-violet-100 dark:bg-violet-950 border-violet-300 dark:border-violet-700 text-violet-800 dark:text-violet-200'
                  : 'bg-white dark:bg-[#1A1726] border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              {emoji} {count}
            </button>
          ))}
        </div>
      )}

      <div className="flex items-center gap-1.5 mt-1 px-1 text-[11px] text-slate-400">
        <span>{formatMessageTime(message.time)}</span>
        {isMine && !message.deleted && (
          seenByOthers ? (
            <CheckCheck className="w-3.5 h-3.5 text-violet-500" />
          ) : (
            <Check className="w-3.5 h-3.5 text-slate-400" />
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
  onSelectChat: (chatId: string | null) => void;
  onStartFriendChat: (friendUid: string) => void;
}> = ({ currentUser, chats, activeChatId, usersMap, friends, onSelectChat, onStartFriendChat }) => {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [text, setText] = useState('');
  const [otherTyping, setOtherTyping] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const activeChat = chats.find((c) => c.id === activeChatId) || null;
  const otherUid = activeChat?.members.find((uid) => uid !== currentUser.uid) || '';
  const otherUser = usersMap[otherUid];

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
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, otherTyping]);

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

  return (
    <div className="h-[calc(100vh-4rem)] lg:h-[calc(100vh-4rem)] flex bg-[#F8F7FB] dark:bg-[#0B0A10]">
      {/* Chat List Sidebar */}
      <aside
        className={`${
          activeChatId ? 'hidden md:flex' : 'flex'
        } w-full md:w-80 lg:w-96 flex-col border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-[#110F1A]`}
      >
        <div className="p-4 border-b border-slate-200 dark:border-slate-800">
          <h1 className="text-lg font-bold">Messages</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Real-time 1-to-1 chats with friends
          </p>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/80">
          {chats.length === 0 && friends.length === 0 ? (
            <div className="p-8 text-center space-y-2">
              <MessageCircle className="w-8 h-8 text-violet-500 mx-auto" />
              <p className="text-sm font-semibold">No chats yet</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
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
                    className={`w-full p-4 flex items-center gap-3 text-left transition-colors ${
                      isSelected
                        ? 'bg-violet-50 dark:bg-violet-950/40'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    <UserAvatar photoUrl={partner?.photoUrl} name={partner?.displayName || 'User'} size="md" />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-sm truncate">
                          {partner?.displayName || 'Friend'}
                        </span>
                        <span className="text-[11px] text-slate-400 shrink-0">
                          {formatRelativeTime(chat.lastTime)}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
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
                    className="w-full p-4 flex items-center gap-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <UserAvatar photoUrl={friend.photoUrl} name={friend.displayName} size="md" />
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold text-sm truncate">{friend.displayName}</p>
                      <p className="text-xs text-violet-600 dark:text-violet-400 truncate mt-0.5">
                        Say hello to @{friend.username}
                      </p>
                    </div>
                  </button>
                ))}
            </>
          )}
        </div>
      </aside>

      {/* Active Chat Thread */}
      <section className={`${activeChatId ? 'flex' : 'hidden md:flex'} flex-1 flex-col min-w-0`}>
        {activeChat ? (
          <>
            <header className="h-16 px-4 sm:px-6 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#110F1A] flex items-center gap-3">
              <button
                type="button"
                onClick={() => onSelectChat(null)}
                aria-label="Back to chats"
                className="md:hidden min-h-[44px] min-w-[44px] -ml-2 flex items-center justify-center rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
              <UserAvatar photoUrl={otherUser?.photoUrl} name={otherUser?.displayName || 'Friend'} size="sm" />
              <div className="min-w-0">
                <p className="font-semibold text-sm truncate">{otherUser?.displayName || 'Friend'}</p>
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                  {otherTyping ? 'Typing...' : `@${otherUser?.username || 'zapp'}`}
                </p>
              </div>
            </header>

            <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
              {messages.map((msg) => (
                <MessageBubble
                  key={msg.id}
                  message={msg}
                  isMine={msg.senderUid === currentUser.uid}
                  myUid={currentUser.uid}
                  onReact={(emoji) => void toggleDirectReaction(activeChat.id, msg, currentUser.uid, emoji)}
                  onDelete={() => void deleteDirectMessage(activeChat.id, msg.id)}
                />
              ))}
              {otherTyping && (
                <div className="text-xs text-slate-500 dark:text-slate-400 italic px-1">
                  {otherUser?.displayName || 'Friend'} is typing...
                </div>
              )}
              <div ref={bottomRef} />
            </div>

            <form
              onSubmit={handleSend}
              className="p-3 sm:p-4 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#110F1A] flex items-center gap-2.5 pb-20 md:pb-4"
            >
              <input
                type="text"
                maxLength={2000}
                value={text}
                onChange={(e) => handleInputChange(e.target.value)}
                placeholder={`Message ${otherUser?.displayName || 'friend'}...`}
                className="flex-1 h-11 px-4 rounded-xl bg-[#F8F7FB] dark:bg-[#0B0A10] border border-slate-200 dark:border-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-violet-600"
              />
              <button
                type="submit"
                disabled={!text.trim()}
                aria-label="Send message"
                className="min-h-[44px] min-w-[44px] px-4 rounded-xl bg-violet-600 hover:bg-violet-700 disabled:opacity-40 text-white flex items-center justify-center gap-1.5 text-sm font-semibold transition-colors"
              >
                <Send className="w-4 h-4" />
                <span className="hidden sm:inline">Send</span>
              </button>
            </form>
          </>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-3">
            <div className="w-14 h-14 rounded-2xl bg-violet-100 dark:bg-violet-950/60 text-violet-600 dark:text-violet-300 flex items-center justify-center">
              <MessageCircle className="w-7 h-7" />
            </div>
            <h2 className="text-lg font-bold">Select a conversation</h2>
            <p className="text-sm text-slate-500 dark:text-slate-400 max-w-xs">
              Pick a friend on the left to send real-time messages, reactions, and seen receipts.
            </p>
          </div>
        )}
      </section>
    </div>
  );
};
