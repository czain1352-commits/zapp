import React, { useState } from 'react';
import {
  Ban,
  Check,
  MessageSquare,
  Search,
  ShieldAlert,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { BlockReportModal } from '../../components/BlockReportModal';
import {
  AvatarHalo,
  GlassSurface,
  NeonPillButton,
  ScreenHeader,
  SearchPillInput,
  SegmentedPillTabs,
} from '../../components/ui';
import { AppUser, FriendRequest } from '../../models/types';
import {
  acceptFriendRequest,
  declineFriendRequest,
  removeFriend,
  sendFriendRequest,
} from '../../services/friendService';
import { dispatchCrossDeviceNotification } from '../../services/notificationService';
import { unblockUser } from '../../services/safetyService';
import { searchUsersByUsername } from '../../services/userService';
import { StoriesStrip } from '../status/StoriesStrip';

export const FriendsView: React.FC<{
  currentUser: AppUser;
  friends: AppUser[];
  incomingRequests: FriendRequest[];
  outgoingRequests: FriendRequest[];
  usersMap: Record<string, AppUser>;
  blockedUids?: Set<string>;
  onOpenChat: (friendUid: string) => void;
}> = ({
  currentUser,
  friends,
  incomingRequests,
  outgoingRequests,
  usersMap,
  blockedUids,
  onOpenChat,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<AppUser[]>([]);
  const [searching, setSearching] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [activeTab, setActiveTab] = useState<'friends' | 'requests' | 'search'>('friends');
  const [safetyTargetUid, setSafetyTargetUid] = useState<string | null>(null);

  const friendUidSet = new Set(friends.map((f) => f.uid));
  const outgoingUidSet = new Set(outgoingRequests.map((r) => r.toUid));
  const incomingByUid = new Map(incomingRequests.map((r) => [r.fromUid, r]));

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    setSearching(true);
    setHasSearched(true);
    setFeedback('');
    try {
      const results = await searchUsersByUsername(searchQuery, currentUser.uid);
      setSearchResults(results);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Search failed.');
    } finally {
      setSearching(false);
    }
  };

  const handleSendRequest = async (toUid: string) => {
    setFeedback('');
    try {
      await sendFriendRequest(currentUser.uid, toUid);
      setFeedback('Friend request sent.');
      void dispatchCrossDeviceNotification({
        recipientUids: [toUid],
        senderUid: currentUser.uid,
        senderName: currentUser.displayName,
        kind: 'friend_request',
        title: 'New Friend Request',
        body: `${currentUser.displayName} (@${currentUser.username}) sent you a friend request on Zapp`,
        targetType: 'friends',
        targetId: currentUser.uid,
        tag: `zapp-fr-${currentUser.uid}`,
      });
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Could not send request.');
    }
  };

  const handleAcceptRequest = async (req: FriendRequest) => {
    await acceptFriendRequest(req);
    void dispatchCrossDeviceNotification({
      recipientUids: [req.fromUid],
      senderUid: currentUser.uid,
      senderName: currentUser.displayName,
      kind: 'friend_accepted',
      title: 'Friend Request Accepted',
      body: `${currentUser.displayName} accepted your friend request on Zapp!`,
      targetType: 'friends',
      targetId: currentUser.uid,
      tag: `zapp-fa-${currentUser.uid}`,
    });
  };

  return (
    <div className="max-w-5xl mx-auto p-4 sm:p-6 pb-24 lg:pb-8 space-y-5 zapp-enter">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <ScreenHeader
          title="Friends"
          subtitle={`${friends.length} friends · ${incomingRequests.length} pending requests`}
          sticky={false}
          transparent
          className="px-0 sm:px-0 min-h-0"
        />

        <SegmentedPillTabs<'friends' | 'requests' | 'search'>
          value={activeTab}
          onChange={setActiveTab}
          ariaLabel="Friends view tabs"
          items={[
            { id: 'friends', label: 'Friends', count: friends.length },
            { id: 'requests', label: 'Requests', count: incomingRequests.length },
            { id: 'search', label: 'Find', icon: <Search className="w-3.5 h-3.5" /> },
          ]}
        />
      </div>

      {feedback && (
        <GlassSurface
          padding="sm"
          radius="xl"
          className="text-sm px-4 py-2.5 border-[var(--zapp-accent)]/35 zapp-enter"
        >
          {feedback}
        </GlassSurface>
      )}

      <StoriesStrip
        currentUser={currentUser}
        friends={friends}
        usersMap={usersMap}
        blockedUids={blockedUids}
        onOpenFriendChat={onOpenChat}
        onNotify={(msg) => setFeedback(msg)}
      />

      {activeTab === 'search' && (
        <GlassSurface radius="2xl" padding="lg" className="space-y-5">
          <form onSubmit={handleSearch} className="flex gap-2.5 items-center">
            <SearchPillInput
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onClear={() => setSearchQuery('')}
              placeholder="Search username (e.g. maya_p)"
              aria-label="Search users by username"
              containerClassName="flex-1"
            />
            <NeonPillButton type="submit" variant="primary" loading={searching}>
              Search
            </NeonPillButton>
          </form>

          {hasSearched && searchResults.length === 0 && !searching && (
            <p className="text-sm text-[var(--zapp-text-muted)] py-6 text-center">
              No Zapp users matched "{searchQuery}".
            </p>
          )}

          <div className="divide-y divide-[var(--zapp-border)]/70">
            {searchResults.map((user) => {
              const isFriend = friendUidSet.has(user.uid);
              const isOutgoing = outgoingUidSet.has(user.uid);
              const incomingReq = incomingByUid.get(user.uid);

              return (
                <div key={user.uid} className="py-3.5 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3 min-w-0">
                    <AvatarHalo
                      photoUrl={user.photoUrl || undefined}
                      name={user.displayName}
                      size="md"
                      ring={isFriend ? 'cyan' : 'muted'}
                      glow={isFriend}
                    />
                    <div className="min-w-0">
                      <p className="font-semibold text-sm truncate text-[var(--zapp-text)]">
                        {user.displayName}
                      </p>
                      <p className="text-xs text-[var(--zapp-text-muted)] truncate">
                        @{user.username}
                        {user.bio ? ` · ${user.bio}` : ''}
                      </p>
                    </div>
                  </div>
                  <div className="shrink-0">
                    {blockedUids?.has(user.uid) ? (
                      <NeonPillButton
                        variant="danger"
                        size="sm"
                        leadingIcon={<Ban className="w-3.5 h-3.5" />}
                        onClick={() => void unblockUser(currentUser.uid, user.uid)}
                      >
                        Unblock
                      </NeonPillButton>
                    ) : isFriend ? (
                      <NeonPillButton
                        variant="secondary"
                        size="sm"
                        leadingIcon={<MessageSquare className="w-3.5 h-3.5 zapp-icon-accent" />}
                        onClick={() => onOpenChat(user.uid)}
                      >
                        Message
                      </NeonPillButton>
                    ) : incomingReq ? (
                      <NeonPillButton
                        variant="primary"
                        size="sm"
                        leadingIcon={<Check className="w-3.5 h-3.5" />}
                        onClick={() => void handleAcceptRequest(incomingReq)}
                      >
                        Accept
                      </NeonPillButton>
                    ) : isOutgoing ? (
                      <span className="inline-flex items-center h-8 px-3 rounded-full zapp-glass text-xs font-medium text-[var(--zapp-text-muted)]">
                        Request sent
                      </span>
                    ) : (
                      <NeonPillButton
                        variant="primary"
                        size="sm"
                        leadingIcon={<UserPlus className="w-3.5 h-3.5" />}
                        onClick={() => void handleSendRequest(user.uid)}
                      >
                        Add Friend
                      </NeonPillButton>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </GlassSurface>
      )}

      {activeTab === 'requests' && (
        <div className="grid gap-5 md:grid-cols-2">
          <GlassSurface radius="2xl" padding="lg" className="space-y-4">
            <h2 className="text-base font-bold text-[var(--zapp-text)]">Incoming Requests</h2>
            {incomingRequests.length === 0 ? (
              <p className="text-sm text-[var(--zapp-text-muted)] py-3">
                No pending incoming requests.
              </p>
            ) : (
              <div className="divide-y divide-[var(--zapp-border)]/70">
                {incomingRequests.map((req) => {
                  const sender = usersMap[req.fromUid];
                  return (
                    <div key={req.id} className="py-3 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <AvatarHalo
                          photoUrl={sender?.photoUrl || undefined}
                          name={sender?.displayName || 'User'}
                          size="sm"
                          ring="cyan"
                        />
                        <div className="min-w-0">
                          <p className="text-sm font-semibold truncate text-[var(--zapp-text)]">
                            {sender?.displayName || 'Zapp User'}
                          </p>
                          <p className="text-xs text-[var(--zapp-text-muted)] truncate">
                            @{sender?.username || req.fromUid.slice(0, 8)}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <NeonPillButton
                          variant="primary"
                          size="sm"
                          leadingIcon={<Check className="w-3.5 h-3.5" />}
                          onClick={() => void handleAcceptRequest(req)}
                          aria-label="Accept request"
                        >
                          Accept
                        </NeonPillButton>
                        <button
                          type="button"
                          onClick={() => void declineFriendRequest(req)}
                          aria-label="Decline request"
                          className="w-9 h-9 rounded-full zapp-icon-circle flex items-center justify-center text-[var(--zapp-text-muted)] hover:text-rose-400 transition"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </GlassSurface>

          <GlassSurface radius="2xl" padding="lg" className="space-y-4">
            <h2 className="text-base font-bold text-[var(--zapp-text)]">Sent Requests</h2>
            {outgoingRequests.length === 0 ? (
              <p className="text-sm text-[var(--zapp-text-muted)] py-3">
                No outgoing requests waiting.
              </p>
            ) : (
              <div className="divide-y divide-[var(--zapp-border)]/70">
                {outgoingRequests.map((req) => {
                  const target = usersMap[req.toUid];
                  return (
                    <div key={req.id} className="py-3 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <AvatarHalo
                          photoUrl={target?.photoUrl || undefined}
                          name={target?.displayName || 'User'}
                          size="sm"
                          ring="muted"
                        />
                        <div className="min-w-0">
                          <p className="text-sm font-semibold truncate text-[var(--zapp-text)]">
                            {target?.displayName || 'Zapp User'}
                          </p>
                          <p className="text-xs text-[var(--zapp-text-muted)] truncate">
                            @{target?.username || req.toUid.slice(0, 8)} · Pending
                          </p>
                        </div>
                      </div>
                      <NeonPillButton
                        variant="secondary"
                        size="sm"
                        onClick={() => void declineFriendRequest(req)}
                      >
                        Cancel
                      </NeonPillButton>
                    </div>
                  );
                })}
              </div>
            )}
          </GlassSurface>
        </div>
      )}

      {activeTab === 'friends' && (
        <GlassSurface radius="2xl" padding="lg">
          {friends.length === 0 ? (
            <div className="py-12 text-center space-y-3.5">
              <div className="w-14 h-14 rounded-full zapp-icon-circle flex items-center justify-center mx-auto shadow-[0_0_24px_rgba(34,211,238,0.18)]">
                <Users className="w-6 h-6 zapp-icon-accent" />
              </div>
              <div className="space-y-1">
                <p className="font-semibold text-[var(--zapp-text)]">No friends added yet</p>
                <p className="text-sm text-[var(--zapp-text-muted)]">
                  Search by username to connect and start chatting.
                </p>
              </div>
              <NeonPillButton
                variant="primary"
                leadingIcon={<UserPlus className="w-4 h-4" />}
                onClick={() => setActiveTab('search')}
              >
                Find Friends
              </NeonPillButton>
            </div>
          ) : (
            <div className="space-y-2">
              {friends.map((friend) => (
                <div
                  key={friend.uid}
                  className="p-3 rounded-2xl border border-transparent hover:border-[var(--zapp-accent)]/35 hover:bg-[var(--zapp-surface)]/55 flex items-center justify-between gap-4 transition-all"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <AvatarHalo
                      photoUrl={friend.photoUrl || undefined}
                      name={friend.displayName}
                      size="md"
                      ring="muted"
                    />
                    <div className="min-w-0">
                      <p className="font-semibold text-sm truncate text-[var(--zapp-text)]">
                        {friend.displayName}
                      </p>
                      <p className="text-xs text-[var(--zapp-text-muted)] truncate">
                        @{friend.username}
                        {friend.bio ? ` · ${friend.bio}` : ''}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <NeonPillButton
                      variant="primary"
                      size="sm"
                      leadingIcon={<MessageSquare className="w-3.5 h-3.5" />}
                      onClick={() => onOpenChat(friend.uid)}
                    >
                      Chat
                    </NeonPillButton>
                    <button
                      type="button"
                      title="Block or report user"
                      aria-label="Block or report user"
                      onClick={() => setSafetyTargetUid(friend.uid)}
                      className="w-9 h-9 rounded-full zapp-icon-circle text-[var(--zapp-text-muted)] hover:text-rose-400 flex items-center justify-center transition"
                    >
                      <ShieldAlert className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      title="Remove friend"
                      aria-label="Remove friend"
                      onClick={() => void removeFriend(currentUser.uid, friend.uid)}
                      className="w-9 h-9 rounded-full zapp-icon-circle text-[var(--zapp-text-muted)] hover:text-rose-400 flex items-center justify-center transition"
                    >
                      <UserMinus className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </GlassSurface>
      )}

      {safetyTargetUid && (
        <BlockReportModal
          myUid={currentUser.uid}
          targetUid={safetyTargetUid}
          targetUser={usersMap[safetyTargetUid]}
          contextType="profile"
          contextId={safetyTargetUid}
          isAlreadyBlocked={Boolean(blockedUids?.has(safetyTargetUid))}
          onClose={() => setSafetyTargetUid(null)}
          onCompleted={(res) => {
            if (res.blocked || res.reported) {
              setFeedback(
                res.blocked && res.reported
                  ? 'Report submitted and user blocked.'
                  : res.blocked
                    ? 'User blocked.'
                    : 'Report submitted.',
              );
            }
          }}
        />
      )}
    </div>
  );
};
