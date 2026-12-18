import React, { useMemo, useState } from 'react';
import { Loader2, Phone, Search, Video, X } from 'lucide-react';
import { UserAvatar } from '../../components/UserAvatar';
import { AppUser, CallKind, ChatThread } from '../../models/types';

interface QuickCallModalProps {
  callType: CallKind;
  currentUid: string;
  chats: ChatThread[];
  friends: AppUser[];
  usersMap: Record<string, AppUser>;
  blockedUids?: Set<string>;
  onCallTarget: (friendUid: string, existingChatId: string | null, callType: CallKind) => Promise<void> | void;
  onClose: () => void;
}

export const QuickCallModal: React.FC<QuickCallModalProps> = ({
  callType,
  currentUid,
  chats,
  friends,
  usersMap,
  blockedUids,
  onCallTarget,
  onClose,
}) => {
  const [filter, setFilter] = useState('');
  const [callingUid, setCallingUid] = useState<string | null>(null);

  const targets = useMemo(() => {
    const chatByPartner = new Map<string, string>();
    for (const c of chats) {
      const other = c.members.find((m) => m !== currentUid);
      if (other) chatByPartner.set(other, c.id);
    }

    const seen = new Set<string>();
    const list: { user: AppUser; existingChatId: string | null }[] = [];

    // Prioritize recent chat partners first, then remaining friends
    for (const c of chats) {
      const other = c.members.find((m) => m !== currentUid);
      if (!other || seen.has(other) || blockedUids?.has(other)) continue;
      const u = usersMap[other];
      if (!u) continue;
      seen.add(other);
      list.push({ user: u, existingChatId: c.id });
    }

    for (const f of friends) {
      if (!f.uid || f.uid === currentUid || seen.has(f.uid) || blockedUids?.has(f.uid)) continue;
      seen.add(f.uid);
      list.push({ user: f, existingChatId: chatByPartner.get(f.uid) || null });
    }

    const q = filter.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      ({ user }) =>
        user.displayName.toLowerCase().includes(q) || user.username.toLowerCase().includes(q),
    );
  }, [chats, currentUid, friends, usersMap, blockedUids, filter]);

  const handleSelect = async (friendUid: string, existingChatId: string | null) => {
    if (callingUid) return;
    setCallingUid(friendUid);
    try {
      await onCallTarget(friendUid, existingChatId, callType);
      onClose();
    } finally {
      setCallingUid(null);
    }
  };

  const isVideo = callType === 'video';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isVideo ? 'Start a video call' : 'Start a voice call'}
      className="fixed inset-0 z-[95] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 zapp-enter"
      onClick={onClose}
    >
      <div
        className="zapp-card w-full max-w-md max-h-[82vh] rounded-3xl overflow-hidden shadow-2xl flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-[var(--zapp-border)] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[var(--zapp-surface)] border border-[var(--zapp-border)] flex items-center justify-center shrink-0">
              {isVideo ? (
                <Video className="w-4 h-4 zapp-icon-accent" />
              ) : (
                <Phone className="w-4 h-4 zapp-icon-accent" />
              )}
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-bold truncate">
                {isVideo ? 'New Video Call' : 'New Voice Call'}
              </h2>
              <p className="text-xs text-[var(--zapp-muted)] truncate">
                Choose a contact to call
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close call picker"
            className="zapp-btn-secondary w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 border-b border-[var(--zapp-border)]">
          <div className="relative flex items-center">
            <Search className="w-4 h-4 text-[var(--zapp-muted)] absolute left-3 pointer-events-none" />
            <input
              type="text"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              placeholder="Filter friends..."
              autoFocus
              className="zapp-input w-full h-10 pl-9 pr-8 rounded-xl text-sm"
            />
            {filter && (
              <button
                type="button"
                onClick={() => setFilter('')}
                aria-label="Clear filter"
                className="absolute right-2 w-7 h-7 rounded-lg flex items-center justify-center text-[var(--zapp-muted)] hover:text-[var(--zapp-text)]"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-[var(--zapp-border)]">
          {targets.length === 0 ? (
            <div className="p-8 text-center space-y-2">
              <p className="text-sm font-semibold">
                {filter ? 'No matching contacts' : 'No contacts available'}
              </p>
              <p className="text-xs text-[var(--zapp-muted)]">
                {filter
                  ? 'Try searching a different name or username.'
                  : 'Add friends from the Friends tab to place voice and video calls.'}
              </p>
            </div>
          ) : (
            targets.map(({ user, existingChatId }) => {
              const busy = callingUid === user.uid;
              return (
                <button
                  key={user.uid}
                  type="button"
                  disabled={Boolean(callingUid)}
                  onClick={() => void handleSelect(user.uid, existingChatId)}
                  className="w-full px-5 py-3 flex items-center justify-between gap-3 text-left hover:bg-[var(--zapp-surface)] transition-colors disabled:opacity-60"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <UserAvatar photoUrl={user.photoUrl} name={user.displayName} size="sm" />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold truncate">{user.displayName}</p>
                      <p className="text-xs text-[var(--zapp-muted)] truncate">@{user.username}</p>
                    </div>
                  </div>
                  <span
                    className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                      isVideo ? 'zapp-btn-primary' : 'zapp-btn-secondary'
                    }`}
                  >
                    {busy ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : isVideo ? (
                      <Video className="w-4 h-4" />
                    ) : (
                      <Phone className="w-4 h-4 zapp-icon-accent" />
                    )}
                  </span>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
