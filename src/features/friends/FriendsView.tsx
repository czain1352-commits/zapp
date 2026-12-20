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
import { UserAvatar } from '../../components/UserAvatar';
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
    <div className="max-w-5xl mx-auto p-4 sm:p-6 pb-24 lg:pb-8 space-y-6 zapp-enter">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Friends</h1>
          <p className="text-sm text-[var(--zapp-muted)]">
            {friends.length} friends · {incomingRequests.length} pending requests
          </p>
        </div>

        <div className="zapp-surface inline-flex items-center gap-1 p-1 border rounded-xl self-start">
          <button
            type="button"
            onClick={() => setActiveTab('friends')}
            className={`px-3.5 py-2 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 transition-all active:scale-[0.97] ${
              activeTab === 'friends'
                ? 'zapp-btn-primary'
                : 'text-[var(--zapp-muted)] hover:text-[var(--zapp-text)]'
            }`}
          >
            All Friends ({friends.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('requests')}
            className={`px-3.5 py-2 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 transition-all active:scale-[0.97] ${
              activeTab === 'requests'
                ? 'zapp-btn-primary'
                : 'text-[var(--zapp-muted)] hover:text-[var(--zapp-text)]'
            }`}
          >
            Requests ({incomingRequests.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('search')}
            className={`px-3.5 py-2 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 transition-all active:scale-[0.97] ${
              activeTab === 'search'
                ? 'zapp-btn-primary'
                : 'text-[var(--zapp-muted)] hover:text-[var(--zapp-text)]'
            }`}
          >
            Find by Username
          </button>
        </div>
      </div>

      {feedback && (
        <div className="zapp-card text-sm px-4 py-2.5 rounded-xl zapp-enter">
          {feedback}
        </div>
      )}

      {activeTab === 'search' && (
        <div className="zapp-card rounded-2xl p-5 space-y-5">
          <form onSubmit={handleSearch} className="flex gap-2.5">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[var(--zapp-muted)] absolute left-3.5 top-3.5" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search username (e.g. maya_p)"
                className="zapp-input w-full h-11 pl-10 pr-4 rounded-xl text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={searching}
              className="zapp-btn-primary h-11 px-5 rounded-xl text-sm font-semibold whitespace-nowrap shrink-0"
            >
              {searching ? 'Searching...' : 'Search'}
            </button>
          </form>

          {hasSearched && searchResults.length === 0 && !searching && (
            <p className="text-sm text-[var(--zapp-muted)] py-4 text-center">
              No Zapp users matched "{searchQuery}".
            </p>
          )}

          <div className="divide-y divide-[var(--zapp-border)]">
            {searchResults.map((user) => {
              const isFriend = friendUidSet.has(user.uid);
              const isOutgoing = outgoingUidSet.has(user.uid);
              const incomingReq = incomingByUid.get(user.uid);

              return (
                <div key={user.uid} className="py-3.5 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3 min-w-0">
                    <UserAvatar photoUrl={user.photoUrl} name={user.displayName} size="md" />
                    <div className="min-w-0">
                      <p className="font-semibold text-sm truncate">{user.displayName}</p>
                      <p className="text-xs text-[var(--zapp-muted)] truncate">
                        @{user.username}{user.bio ? ` · ${user.bio}` : ''}
                      </p>
                    </div>
                  </div>
                  <div className="shrink-0">
                    {blockedUids?.has(user.uid) ? (
                      <button
                        type="button"
                        onClick={() => void unblockUser(currentUser.uid, user.uid)}
                        className="zapp-btn-secondary h-10 px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 text-rose-400"
                      >
                        <Ban className="w-3.5 h-3.5" />
                        Blocked · Unblock
                      </button>
                    ) : isFriend ? (
                      <button
                        type="button"
                        onClick={() => onOpenChat(user.uid)}
                        className="zapp-btn-secondary h-10 px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5"
                      >
                        <MessageSquare className="w-3.5 h-3.5 zapp-icon-accent" />
                        Message
                      </button>
                    ) : incomingReq ? (
                      <button
                        type="button"
                        onClick={() => void handleAcceptRequest(incomingReq)}
                        className="zapp-btn-primary h-10 px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5"
                      >
                        <Check className="w-3.5 h-3.5" />
                        Accept
                      </button>
                    ) : isOutgoing ? (
                      <span className="text-xs font-medium text-[var(--zapp-muted)] px-3">
                        Request sent
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void handleSendRequest(user.uid)}
                        className="zapp-btn-primary h-10 px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5"
                      >
                        <UserPlus className="w-3.5 h-3.5" />
                        Add Friend
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {activeTab === 'requests' && (
        <div className="grid gap-5 md:grid-cols-2">
          <div className="zapp-card rounded-2xl p-5 space-y-4">
            <h2 className="text-base font-bold">Incoming Requests</h2>
            {incomingRequests.length === 0 ? (
              <p className="text-sm text-[var(--zapp-muted)]">No pending incoming requests.</p>
            ) : (
              <div className="divide-y divide-[var(--zapp-border)]">
                {incomingRequests.map((req) => {
                  const sender = usersMap[req.fromUid];
                  return (
                    <div key={req.id} className="py-3 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <UserAvatar photoUrl={sender?.photoUrl} name={sender?.displayName || 'User'} size="sm" />
                        <div className="min-w-0">
                          <p className="text-sm font-semibold truncate">{sender?.displayName || 'Zapp User'}</p>
                          <p className="text-xs text-[var(--zapp-muted)] truncate">
                            @{sender?.username || req.fromUid.slice(0, 8)}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => void handleAcceptRequest(req)}
                          aria-label="Accept request"
                          className="zapp-btn-primary min-h-[40px] px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1"
                        >
                          <Check className="w-3.5 h-3.5" />
                          Accept
                        </button>
                        <button
                          type="button"
                          onClick={() => void declineFriendRequest(req)}
                          aria-label="Decline request"
                          className="zapp-btn-secondary min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="zapp-card rounded-2xl p-5 space-y-4">
            <h2 className="text-base font-bold">Sent Requests</h2>
            {outgoingRequests.length === 0 ? (
              <p className="text-sm text-[var(--zapp-muted)]">No outgoing requests waiting.</p>
            ) : (
              <div className="divide-y divide-[var(--zapp-border)]">
                {outgoingRequests.map((req) => {
                  const target = usersMap[req.toUid];
                  return (
                    <div key={req.id} className="py-3 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <UserAvatar photoUrl={target?.photoUrl} name={target?.displayName || 'User'} size="sm" />
                        <div className="min-w-0">
                          <p className="text-sm font-semibold truncate">{target?.displayName || 'Zapp User'}</p>
                          <p className="text-xs text-[var(--zapp-muted)] truncate">
                            @{target?.username || req.toUid.slice(0, 8)} · Pending
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => void declineFriendRequest(req)}
                        className="zapp-btn-secondary h-9 px-3 rounded-xl text-xs font-medium"
                      >
                        Cancel
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === 'friends' && (
        <div className="zapp-card rounded-2xl p-5">
          {friends.length === 0 ? (
            <div className="py-10 text-center space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-[var(--zapp-surface)] border border-[var(--zapp-border)] flex items-center justify-center mx-auto">
                <Users className="w-6 h-6 zapp-icon-accent" />
              </div>
              <div className="space-y-1">
                <p className="font-semibold">No friends added yet</p>
                <p className="text-sm text-[var(--zapp-muted)]">
                  Search by username to connect and start chatting.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('search')}
                className="zapp-btn-primary h-10 px-4 rounded-xl text-sm font-semibold"
              >
                Find Friends
              </button>
            </div>
          ) : (
            <div className="divide-y divide-[var(--zapp-border)]">
              {friends.map((friend) => (
                <div
                  key={friend.uid}
                  className="py-3.5 px-2 -mx-2 rounded-xl hover:bg-[var(--zapp-surface)] flex items-center justify-between gap-4 transition-colors"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <UserAvatar photoUrl={friend.photoUrl} name={friend.displayName} size="md" />
                    <div className="min-w-0">
                      <p className="font-semibold text-sm truncate">{friend.displayName}</p>
                      <p className="text-xs text-[var(--zapp-muted)] truncate">
                        @{friend.username}{friend.bio ? ` · ${friend.bio}` : ''}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onOpenChat(friend.uid)}
                      className="zapp-btn-primary min-h-[40px] px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      Chat
                    </button>
                    <button
                      type="button"
                      title="Block or report user"
                      aria-label="Block or report user"
                      onClick={() => setSafetyTargetUid(friend.uid)}
                      className="zapp-btn-secondary min-h-[40px] min-w-[40px] rounded-xl text-[var(--zapp-muted)] hover:text-rose-500 flex items-center justify-center"
                    >
                      <ShieldAlert className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      title="Remove friend"
                      onClick={() => void removeFriend(currentUser.uid, friend.uid)}
                      className="zapp-btn-secondary min-h-[40px] min-w-[40px] rounded-xl text-[var(--zapp-muted)] hover:text-rose-500 flex items-center justify-center"
                    >
                      <UserMinus className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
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
