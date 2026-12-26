import React, { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { Plus, RefreshCw, Shield } from 'lucide-react';
import { UserAvatar } from '../../components/UserAvatar';
import { AppUser, StatusItem, StatusPrivacySettings } from '../../models/types';
import { groupStatusesByAuthor } from '../../services/statusPolicy';
import {
  fetchMyStatuses,
  fetchVisibleFriendStatuses,
  loadSeenStatusIds,
  loadStatusPrivacy,
  markStatusSeenLocal,
  saveStatusPrivacy,
} from '../../services/statusService';

const loadStatusCreatorModal = () =>
  import('./StatusCreatorModal').then((m) => ({ default: m.StatusCreatorModal }));
const loadStatusViewerModal = () =>
  import('./StatusViewerModal').then((m) => ({ default: m.StatusViewerModal }));
const loadStatusPrivacyModal = () =>
  import('./StatusPrivacyModal').then((m) => ({ default: m.StatusPrivacyModal }));

const StatusCreatorModal = React.lazy(loadStatusCreatorModal);
const StatusViewerModal = React.lazy(loadStatusViewerModal);
const StatusPrivacyModal = React.lazy(loadStatusPrivacyModal);

const statusCacheByUid = new Map<string, StatusItem[]>();

interface StoriesStripProps {
  currentUser: AppUser;
  friends: AppUser[];
  usersMap: Record<string, AppUser>;
  blockedUids?: Set<string>;
  compact?: boolean;
  onOpenChatById?: (chatId: string) => void;
  onOpenFriendChat?: (friendUid: string) => void;
  onNotify?: (message: string) => void;
}

const DEFAULT_PRIVACY: Pick<StatusPrivacySettings, 'mode' | 'excludedUids' | 'allowedUids'> = {
  mode: 'contacts',
  excludedUids: [],
  allowedUids: [],
};

export const StoriesStrip: React.FC<StoriesStripProps> = ({
  currentUser,
  friends,
  usersMap,
  blockedUids,
  compact = false,
  onOpenChatById,
  onOpenFriendChat,
  onNotify,
}) => {
  const safeBlocked = useMemo(() => blockedUids || new Set<string>(), [blockedUids]);
  const [statuses, setStatuses] = useState<StatusItem[]>(() =>
    statusCacheByUid.get(currentUser.uid) || [],
  );
  const [seenIds, setSeenIds] = useState<Set<string>>(() => loadSeenStatusIds());
  const [defaultPrivacy, setDefaultPrivacy] = useState(DEFAULT_PRIVACY);
  const [refreshing, setRefreshing] = useState(false);
  const [showCreator, setShowCreator] = useState(false);
  const [showDefaultPrivacy, setShowDefaultPrivacy] = useState(false);
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);

  const friendsKey = useMemo(
    () =>
      friends
        .map((f) => f.uid)
        .sort()
        .join(','),
    [friends],
  );

  const refresh = useCallback(async () => {
    if (!currentUser.uid) return;
    setRefreshing(true);
    try {
      const [mine, friendItems, priv] = await Promise.all([
        fetchMyStatuses(currentUser.uid).catch(() => []),
        fetchVisibleFriendStatuses({
          myUid: currentUser.uid,
          friends,
          blockedUids: safeBlocked,
        }).catch(() => []),
        loadStatusPrivacy(currentUser.uid),
      ]);
      const deduped = new Map<string, StatusItem>();
      for (const item of [...mine, ...friendItems]) {
        deduped.set(item.id, item);
      }
      const nextList = Array.from(deduped.values());
      statusCacheByUid.set(currentUser.uid, nextList);
      setStatuses(nextList);
      setDefaultPrivacy({
        mode: priv.mode,
        excludedUids: priv.excludedUids,
        allowedUids: priv.allowedUids,
      });
      setSeenIds(loadSeenStatusIds());
    } finally {
      setRefreshing(false);
    }
  }, [currentUser.uid, friendsKey, safeBlocked]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    const warm = () => {
      void loadStatusCreatorModal();
      void loadStatusViewerModal();
      void loadStatusPrivacyModal();
    };
    const w = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof w.requestIdleCallback === 'function') {
      const id = w.requestIdleCallback(warm, { timeout: 600 });
      return () => w.cancelIdleCallback?.(id);
    }
    const t = window.setTimeout(warm, 400);
    return () => window.clearTimeout(t);
  }, []);

  useEffect(() => {
    const onUpdated = () => void refresh();
    window.addEventListener('zapp:status-updated', onUpdated);
    return () => window.removeEventListener('zapp:status-updated', onUpdated);
  }, [refresh]);

  const { myGroup, friendGroups } = useMemo(
    () =>
      groupStatusesByAuthor({
        statuses,
        currentUser,
        usersMap,
        seenStatusIds: seenIds,
      }),
    [statuses, currentUser, usersMap, seenIds],
  );

  const allGroups = useMemo(
    () => (myGroup ? [myGroup, ...friendGroups] : friendGroups),
    [myGroup, friendGroups],
  );

  const handleSaveDefaultPrivacy = async (
    next: Pick<StatusPrivacySettings, 'mode' | 'excludedUids' | 'allowedUids'>,
  ) => {
    await saveStatusPrivacy(currentUser.uid, next);
    setDefaultPrivacy(next);
    onNotify?.('Default status privacy saved.');
  };

  const handleStatusSeen = useCallback((statusId: string) => {
    setSeenIds((prev) => {
      if (prev.has(statusId)) return prev;
      return markStatusSeenLocal(statusId);
    });
  }, []);

  const avatarSize = compact ? 'md' : 'lg';

  return (
    <section
      aria-label="Stories"
      className={
        compact
          ? 'px-3 py-2.5 border-b border-[var(--zapp-border)] bg-[var(--zapp-surface)]/30'
          : 'zapp-glass rounded-3xl px-4 py-3.5 border border-[var(--zapp-border)]'
      }
    >
      <div className="flex items-center justify-between gap-2 mb-2.5">
        <span className="text-xs font-semibold tracking-wide text-[var(--zapp-text-muted)]">
          Stories
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowDefaultPrivacy(true)}
            title="Default status privacy"
            aria-label="Status privacy settings"
            className="w-7 h-7 rounded-full zapp-icon-circle flex items-center justify-center text-[var(--zapp-text-muted)] hover:text-[var(--zapp-text)] transition"
          >
            <Shield className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => void refresh()}
            title="Refresh stories"
            aria-label="Refresh stories"
            className="w-7 h-7 rounded-full zapp-icon-circle flex items-center justify-center text-[var(--zapp-text-muted)] hover:text-[var(--zapp-text)] transition"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      <div className="flex items-start gap-3 overflow-x-auto zapp-no-scrollbar pb-0.5">
        {/* My Story / Add Status tile */}
        <div className="flex flex-col items-center gap-1.5 shrink-0 w-16">
          <div className="relative">
            <button
              type="button"
              onClick={() => (myGroup ? setViewerIndex(0) : setShowCreator(true))}
              className={`p-[2.5px] rounded-full transition-transform active:scale-95 ${
                myGroup
                  ? 'bg-gradient-to-tr from-[#22D3EE] via-[#2DD4BF] to-[#0284C7] shadow-[0_0_14px_rgba(34,211,238,0.42)]'
                  : 'bg-[var(--zapp-border)]/80'
              }`}
              aria-label={myGroup ? 'View your story' : 'Add status'}
            >
              <div className="rounded-full p-[2px] bg-[var(--zapp-surface)]">
                <UserAvatar photoUrl={currentUser.photoUrl} name={currentUser.displayName} size={avatarSize} />
              </div>
            </button>
            <button
              type="button"
              onClick={() => setShowCreator(true)}
              aria-label="Add new status"
              title="Add status"
              className="absolute -bottom-0.5 -right-0.5 w-5.5 h-5.5 rounded-full zapp-pill-primary border-2 border-[var(--zapp-surface)] flex items-center justify-center shadow-[0_0_10px_rgba(34,211,238,0.45)]"
            >
              <Plus className="w-3 h-3" />
            </button>
          </div>
          <span className="text-[11px] font-medium truncate w-full text-center text-[var(--zapp-text)]">
            {myGroup ? `My (${myGroup.items.length})` : 'Add'}
          </span>
        </div>

        {/* Friend Stories */}
        {friendGroups.map((group, idx) => {
          const viewerIdx = myGroup ? idx + 1 : idx;
          return (
            <button
              key={group.ownerUid}
              type="button"
              onClick={() => setViewerIndex(viewerIdx)}
              className="flex flex-col items-center gap-1.5 shrink-0 w-16 group"
            >
              <div
                className={`p-[2.5px] rounded-full transition-transform group-active:scale-95 ${
                  group.hasUnseen
                    ? 'bg-gradient-to-tr from-[#22D3EE] via-[#2DD4BF] to-[#0284C7] shadow-[0_0_14px_rgba(34,211,238,0.42)]'
                    : 'bg-[var(--zapp-border)]/70'
                }`}
              >
                <div className="rounded-full p-[2px] bg-[var(--zapp-surface)]">
                  <UserAvatar photoUrl={group.author.photoUrl} name={group.author.displayName} size={avatarSize} />
                </div>
              </div>
              <span
                className={`text-[11px] truncate w-full text-center ${
                  group.hasUnseen ? 'font-semibold text-[var(--zapp-text)]' : 'text-[var(--zapp-text-muted)]'
                }`}
              >
                {group.author.displayName.split(' ')[0]}
              </span>
            </button>
          );
        })}

        {friendGroups.length === 0 && !refreshing && (
          <div className="flex items-center self-center pl-1 text-[11px] text-[var(--zapp-text-muted)] whitespace-nowrap">
            {myGroup ? 'No friend stories yet' : 'Share a 24h photo, video, emoji or sticker story'}
          </div>
        )}
      </div>

      <Suspense fallback={null}>
        {showCreator && (
          <StatusCreatorModal
            currentUser={currentUser}
            friends={friends}
            blockedUids={safeBlocked}
            defaultPrivacy={defaultPrivacy}
            onSaveDefaultPrivacy={handleSaveDefaultPrivacy}
            onCreated={(created) => {
              setStatuses((prev) => [created, ...prev.filter((s) => s.id !== created.id)]);
              onNotify?.('Status shared for 24 hours!');
            }}
            onClose={() => setShowCreator(false)}
          />
        )}

        {viewerIndex !== null && allGroups.length > 0 && (
          <StatusViewerModal
            groups={allGroups}
            initialGroupIndex={Math.min(viewerIndex, allGroups.length - 1)}
            currentUser={currentUser}
            friends={friends}
            blockedUids={safeBlocked}
            defaultPrivacy={defaultPrivacy}
            onStatusSeen={handleStatusSeen}
            onStatusDeleted={(deletedId) => {
              setStatuses((prev) => prev.filter((s) => s.id !== deletedId));
            }}
            onStatusUpdated={(updated) => {
              setStatuses((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
            }}
            onOpenReplyChat={(chatId, ownerUid) => {
              setViewerIndex(null);
              if (onOpenChatById) onOpenChatById(chatId);
              else if (onOpenFriendChat) onOpenFriendChat(ownerUid);
            }}
            onNotify={onNotify}
            onClose={() => setViewerIndex(null)}
          />
        )}

        {showDefaultPrivacy && (
          <StatusPrivacyModal
            title="Default Status Privacy"
            subtitle="Applies to future statuses you share."
            friends={friends}
            blockedUids={safeBlocked}
            initial={defaultPrivacy}
            onSave={handleSaveDefaultPrivacy}
            onClose={() => setShowDefaultPrivacy(false)}
          />
        )}
      </Suspense>
    </section>
  );
};
