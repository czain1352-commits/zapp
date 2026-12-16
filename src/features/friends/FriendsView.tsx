import React, { useState } from 'react';
import { Check, MessageSquare, Search, UserMinus, UserPlus, Users, X } from 'lucide-react';
import { UserAvatar } from '../../components/UserAvatar';
import { AppUser, FriendRequest } from '../../models/types';
import {
  acceptFriendRequest,
  declineFriendRequest,
  removeFriend,
  sendFriendRequest,
} from '../../services/friendService';
import { searchUsersByUsername } from '../../services/userService';

export const FriendsView: React.FC<{
  currentUser: AppUser;
  friends: AppUser[];
  incomingRequests: FriendRequest[];
  outgoingRequests: FriendRequest[];
  usersMap: Record<string, AppUser>;
  onOpenChat: (friendUid: string) => void;
}> = ({ currentUser, friends, incomingRequests, outgoingRequests, usersMap, onOpenChat }) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<AppUser[]>([]);
  const [searching, setSearching] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [activeTab, setActiveTab] = useState<'friends' | 'requests' | 'search'>('friends');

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
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Could not send request.');
    }
  };

  return (
    <div className="max-w-5xl mx-auto p-4 sm:p-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Friends</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {friends.length} friends · {incomingRequests.length} pending requests
          </p>
        </div>

        <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800/70 rounded-xl self-start">
          <button
            type="button"
            onClick={() => setActiveTab('friends')}
            className={`px-3.5 py-2 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 transition-colors ${
              activeTab === 'friends'
                ? 'bg-white dark:bg-[#1C1928] text-violet-700 dark:text-violet-300 shadow-sm'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            All Friends ({friends.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('requests')}
            className={`px-3.5 py-2 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 transition-colors ${
              activeTab === 'requests'
                ? 'bg-white dark:bg-[#1C1928] text-violet-700 dark:text-violet-300 shadow-sm'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            Requests ({incomingRequests.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('search')}
            className={`px-3.5 py-2 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 transition-colors ${
              activeTab === 'search'
                ? 'bg-white dark:bg-[#1C1928] text-violet-700 dark:text-violet-300 shadow-sm'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            Find by Username
          </button>
        </div>
      </div>

      {feedback && (
        <div className="text-sm px-4 py-2.5 rounded-xl bg-violet-50 dark:bg-violet-950/50 text-violet-700 dark:text-violet-300 border border-violet-200 dark:border-violet-800">
          {feedback}
        </div>
      )}

      {activeTab === 'search' && (
        <div className="bg-white dark:bg-[#14121D] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-5">
          <form onSubmit={handleSearch} className="flex gap-2.5">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search username (e.g. maya_p)"
                className="w-full h-11 pl-10 pr-4 rounded-xl bg-[#F8F7FB] dark:bg-[#0B0A10] border border-slate-200 dark:border-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-violet-600"
              />
            </div>
            <button
              type="submit"
              disabled={searching}
              className="h-11 px-5 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-sm font-semibold whitespace-nowrap shrink-0 transition-colors"
            >
              {searching ? 'Searching...' : 'Search'}
            </button>
          </form>

          {hasSearched && searchResults.length === 0 && !searching && (
            <p className="text-sm text-slate-500 dark:text-slate-400 py-4 text-center">
              No Zapp users matched "{searchQuery}".
            </p>
          )}

          <div className="divide-y divide-slate-100 dark:divide-slate-800">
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
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        @{user.username}{user.bio ? ` · ${user.bio}` : ''}
                      </p>
                    </div>
                  </div>
                  <div className="shrink-0">
                    {isFriend ? (
                      <button
                        type="button"
                        onClick={() => onOpenChat(user.uid)}
                        className="h-10 px-4 rounded-xl bg-violet-50 dark:bg-violet-950/60 text-violet-700 dark:text-violet-300 text-xs font-semibold inline-flex items-center gap-1.5"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                        Message
                      </button>
                    ) : incomingReq ? (
                      <button
                        type="button"
                        onClick={() => void acceptFriendRequest(incomingReq)}
                        className="h-10 px-4 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                      >
                        <Check className="w-3.5 h-3.5" />
                        Accept
                      </button>
                    ) : isOutgoing ? (
                      <span className="text-xs font-medium text-slate-500 dark:text-slate-400 px-3">
                        Request sent
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void handleSendRequest(user.uid)}
                        className="h-10 px-4 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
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
          <div className="bg-white dark:bg-[#14121D] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
            <h2 className="text-base font-bold">Incoming Requests</h2>
            {incomingRequests.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400">No pending incoming requests.</p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {incomingRequests.map((req) => {
                  const sender = usersMap[req.fromUid];
                  return (
                    <div key={req.id} className="py-3 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <UserAvatar photoUrl={sender?.photoUrl} name={sender?.displayName || 'User'} size="sm" />
                        <div className="min-w-0">
                          <p className="text-sm font-semibold truncate">{sender?.displayName || 'Zapp User'}</p>
                          <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                            @{sender?.username || req.fromUid.slice(0, 8)}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => void acceptFriendRequest(req)}
                          aria-label="Accept request"
                          className="min-h-[40px] px-3 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-semibold inline-flex items-center gap-1"
                        >
                          <Check className="w-3.5 h-3.5" />
                          Accept
                        </button>
                        <button
                          type="button"
                          onClick={() => void declineFriendRequest(req)}
                          aria-label="Decline request"
                          className="min-h-[40px] min-w-[40px] rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center"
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

          <div className="bg-white dark:bg-[#14121D] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
            <h2 className="text-base font-bold">Sent Requests</h2>
            {outgoingRequests.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400">No outgoing requests waiting.</p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {outgoingRequests.map((req) => {
                  const target = usersMap[req.toUid];
                  return (
                    <div key={req.id} className="py-3 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <UserAvatar photoUrl={target?.photoUrl} name={target?.displayName || 'User'} size="sm" />
                        <div className="min-w-0">
                          <p className="text-sm font-semibold truncate">{target?.displayName || 'Zapp User'}</p>
                          <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                            @{target?.username || req.toUid.slice(0, 8)} · Pending
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => void declineFriendRequest(req)}
                        className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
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
        <div className="bg-white dark:bg-[#14121D] border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
          {friends.length === 0 ? (
            <div className="py-10 text-center space-y-3">
              <Users className="w-10 h-10 text-violet-500 mx-auto" />
              <div className="space-y-1">
                <p className="font-semibold">No friends added yet</p>
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  Search by username to connect and start chatting.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('search')}
                className="h-10 px-4 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-sm font-semibold"
              >
                Find Friends
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {friends.map((friend) => (
                <div key={friend.uid} className="py-3.5 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <UserAvatar photoUrl={friend.photoUrl} name={friend.displayName} size="md" />
                    <div className="min-w-0">
                      <p className="font-semibold text-sm truncate">{friend.displayName}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        @{friend.username}{friend.bio ? ` · ${friend.bio}` : ''}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onOpenChat(friend.uid)}
                      className="min-h-[40px] px-4 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      Chat
                    </button>
                    <button
                      type="button"
                      title="Remove friend"
                      onClick={() => void removeFriend(currentUser.uid, friend.uid)}
                      className="min-h-[40px] min-w-[40px] rounded-xl border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-rose-600 hover:border-rose-300 flex items-center justify-center transition-colors"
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
    </div>
  );
};
