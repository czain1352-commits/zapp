import React, { useEffect, useMemo, useState } from 'react';
import { Check, Send, UserPlus, Users } from 'lucide-react';
import {
  AvatarHalo,
  NeonPillButton,
  SearchPillInput,
  SheetModalFrame,
} from '../../components/ui';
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
        <AvatarHalo
          photoUrl={friend.photoUrl}
          name={friend.displayName}
          size="sm"
          ring={isOnline ? 'cyan' : 'muted'}
          online={isOnline}
        />
        <div className="min-w-0">
          <p className="text-sm font-semibold truncate">{friend.displayName}</p>
          <p className="text-xs text-[var(--zapp-muted)] truncate">
            {isOnline ? 'Online' : 'Offline'} · @{friend.username}
          </p>
        </div>
      </div>

      {alreadyMember ? (
        <span className="text-xs font-medium text-emerald-400 shrink-0 px-2">In Room</span>
      ) : pendingInvite ? (
        <span className="text-xs font-medium text-[var(--zapp-muted)] inline-flex items-center gap-1 shrink-0 px-2">
          <Check className="w-3.5 h-3.5" />
          Invited
        </span>
      ) : (
        <NeonPillButton
          variant="primary"
          size="sm"
          disabled={sending}
          loading={sending}
          onClick={onInvite}
          leadingIcon={<Send className="w-3.5 h-3.5" />}
        >
          {sending ? 'Sending...' : 'Invite'}
        </NeonPillButton>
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
    <SheetModalFrame
      open
      onClose={onClose}
      maxWidthClass="sm:max-w-md"
      ariaLabel="Invite Zapp Friends"
      title="Invite Zapp Friends"
      subtitle={`${room.name} · Code ${room.code}`}
      leading={
        <div className="w-9 h-9 rounded-full bg-cyan-400/15 border border-cyan-400/35 flex items-center justify-center shrink-0">
          <UserPlus className="w-4 h-4 text-cyan-300" />
        </div>
      }
      bodyClassName="p-0 flex flex-col"
    >
      <div className="p-4 border-b border-[var(--zapp-border)]/70">
        <SearchPillInput
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          onClear={() => setSearch('')}
          placeholder="Search your Zapp friends..."
          aria-label="Search your Zapp friends"
        />
        {feedback && (
          <p className="text-xs text-rose-400 mt-2">{feedback}</p>
        )}
      </div>

      <div className="flex-1 overflow-y-auto px-5 divide-y divide-[var(--zapp-border)]/70">
        {eligibleFriends.length === 0 ? (
          <div className="py-10 text-center space-y-2">
            <div className="w-12 h-12 rounded-full bg-cyan-400/12 border border-cyan-400/25 flex items-center justify-center mx-auto">
              <Users className="w-5 h-5 text-cyan-300" />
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
    </SheetModalFrame>
  );
};
