import React, { useMemo, useState } from 'react';
import { Loader2, Phone, Video } from 'lucide-react';
import { AvatarHalo, SearchPillInput, SheetModalFrame } from '../../components/ui';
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
    <SheetModalFrame
      open
      onClose={onClose}
      title={isVideo ? 'New Video Call' : 'New Voice Call'}
      subtitle="Choose a contact to call"
      ariaLabel={isVideo ? 'Start a video call' : 'Start a voice call'}
      maxWidthClass="max-w-md"
      zIndexClass="z-[95]"
      bodyClassName="p-0"
      leading={
        <div className="zapp-icon-circle w-10 h-10 rounded-full flex items-center justify-center shrink-0">
          {isVideo ? (
            <Video className="w-4 h-4 zapp-icon-accent" />
          ) : (
            <Phone className="w-4 h-4 zapp-icon-accent" />
          )}
        </div>
      }
    >
      <div className="p-4 border-b border-[var(--zapp-glass-border)]">
        <SearchPillInput
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          onClear={() => setFilter('')}
          placeholder="Filter friends..."
          autoFocus
        />
      </div>

      <div className="p-2 space-y-1">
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
                className="w-full px-3.5 py-2.5 rounded-2xl flex items-center justify-between gap-3 text-left hover:bg-[var(--zapp-card-hover)] transition-colors disabled:opacity-60"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <AvatarHalo
                    photoUrl={user.photoUrl}
                    name={user.displayName}
                    size="sm"
                    ring="cyan"
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold truncate">{user.displayName}</p>
                    <p className="text-xs text-[var(--zapp-muted)] truncate">@{user.username}</p>
                  </div>
                </div>
                <span
                  className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${
                    isVideo ? 'zapp-pill-primary text-white' : 'zapp-icon-circle'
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
    </SheetModalFrame>
  );
};
