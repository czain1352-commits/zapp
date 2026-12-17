import React, { useEffect, useMemo, useState } from 'react';
import { Check, Search, Send, Users, X } from 'lucide-react';
import { UserAvatar } from '../../components/UserAvatar';
import { AppUser, GamingInvite, GamingRoom } from '../../models/types';
import { subscribeUserPresence } from '../../services/userService';

const FriendInviteRow: React.FC<{
  friend: AppUser;
  alreadyMember: boolean;
  pendingInvite: boolean;
  sending: boolean;
  onInvite: () => void;
}> = ({ friend, alreadyMember, pendingInvite, sending, onInvite }) => {
  const [isOnline, setIsOnline] = useState(false);

  useEffect(() => {
    return subscribeUserPresence(friend.uid, setIsOnline);
  }, [friend.uid]);

  return (
    <div className="py-3 flex items-center justify-between gap-3">
      <div className="flex items-center gap-3 min-w-0">
        <div className="relative shrink-0">
          <UserAvatar photoUrl={friend.photoUrl} name={friend.displayName} size="sm" />
          <span
            aria-label={isOnline ? 'Online' : 'Offline'}
            className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-[var(--zapp-card)] ${
              isOnline ? 'bg-emerald-500' : 'bg-zinc-500/60'
            }`}
          />
        </div>
        <div className="min-w-0">
          <p className="text-sm font-semibold truncate">{friend.displayName}</p>
          <p className="text-xs text-[var(--zapp-muted)] truncate">
            {isOnline ? 'Online' : 'Offline'} · @{friend.username}
          </p>
        </div>
      </div>

      {alreadyMember ? (
        <span className="text-xs font-medium text-emerald-500 shrink-0 px-2">In Room</span>
      ) : pendingInvite ? (
        <span className="text-xs font-medium text-[var(--zapp-muted)] inline-flex items-center gap-1 shrink-0 px-2">
          <Check className="w-3.5 h-3.5" />
          Invited
        </span>
      ) : (
        <button
          type="button"
          disabled={sending}
          onClick={onInvite}
          className="zapp-btn-primary h-9 px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 disabled:opacity-50"
        >
          <Send className="w-3.5 h-3.5" />
          <span>{sending ? 'Sending...' : 'Invite'}</span>
        </button>
      )}
    </div>
  );
};

export const GamingInviteModal: React.FC<{
  room: GamingRoom;
  friends: AppUser[];
  blockedUids: Set<string>;
  outgoingInvites: GamingInvite[];
  onInviteFriend: (friendUid: string) => Promise<void>;
  onClose: () => void;
}> = ({ room, friends, blockedUids, outgoingInvites, onInviteFriend, onClose }) => {
  const [search, setSearch] = useState('');
  const [sendingUid, setSendingUid] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const eligibleFriends = useMemo(() => {
    const q = search.trim().toLowerCase();
    return friends
      .filter((f) => !blockedUids.has(f.uid))
      .filter(
        (f) =>
          !q ||
          f.displayName.toLowerCase().includes(q) ||
          f.username.toLowerCase().includes(q),
      );
  }, [friends, blockedUids, search]);

  const pendingToUids = useMemo(() => {
    const set = new Set<string>(room.invitedUids);
    outgoingInvites
      .filter((inv) => inv.roomId === room.id && inv.status === 'pending')
      .forEach((inv) => set.add(inv.toUid));
    return set;
  }, [room.id, room.invitedUids, outgoingInvites]);

  const handleInvite = async (friendUid: string) => {
    setSendingUid(friendUid);
    setFeedback(null);
    try {
      await onInviteFriend(friendUid);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to send invitation.');
    } finally {
      setSendingUid(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="invite-gaming-friend-title"
    >
      <div className="zapp-card w-full max-w-md rounded-2xl border shadow-2xl overflow-hidden flex flex-col max-h-[82vh] zapp-enter">
        <div className="px-6 py-4 border-b border-[var(--zapp-border)] flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 id="invite-gaming-friend-title" className="text-base font-bold truncate">
              Invite Zapp Friends
            </h2>
            <p className="text-xs text-[var(--zapp-muted)] truncate mt-0.5">
              {room.name} · Code {room.code}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close invite modal"
            className="zapp-btn-secondary w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 border-b border-[var(--zapp-border)]">
          <div className="relative flex items-center">
            <Search className="w-4 h-4 text-[var(--zapp-muted)] absolute left-3.5 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search your Zapp friends..."
              className="zapp-input w-full h-10 pl-10 pr-4 rounded-xl text-sm"
            />
          </div>
          {feedback && (
            <p className="text-xs text-rose-500 mt-2">{feedback}</p>
          )}
        </div>

        <div className="flex-1 overflow-y-auto px-6 divide-y divide-[var(--zapp-border)]">
          {eligibleFriends.length === 0 ? (
            <div className="py-10 text-center space-y-2">
              <div className="w-11 h-11 rounded-2xl bg-[var(--zapp-surface)] flex items-center justify-center mx-auto">
                <Users className="w-5 h-5 zapp-icon-accent" />
              </div>
              <p className="text-sm font-semibold">No friends found</p>
              <p className="text-xs text-[var(--zapp-muted)] max-w-xs mx-auto">
                Add friends in the Zapp Friends tab to invite them directly into private multiplayer rooms.
              </p>
            </div>
          ) : (
            eligibleFriends.map((friend) => (
              <FriendInviteRow
                key={friend.uid}
                friend={friend}
                alreadyMember={room.members.includes(friend.uid)}
                pendingInvite={pendingToUids.has(friend.uid)}
                sending={sendingUid === friend.uid}
                onInvite={() => void handleInvite(friend.uid)}
              />
            ))
          )}
        </div>
      </div>
    </div>
  );
};
