import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowRight,
  Check,
  Gamepad2,
  Headphones,
  Lock,
  Mail,
  Plus,
  RefreshCw,
  ShieldCheck,
  Shuffle,
  Users,
  X,
} from 'lucide-react';
import { UserAvatar } from '../../components/UserAvatar';
import {
  AppUser,
  GamingCategoryId,
  GamingInvite,
  GamingRoom,
  GamingRoomMode,
  JigsawMultiplayerMode,
  PictureRevealMultiplayerMode,
} from '../../models/types';
import {
  acceptGamingInvite,
  cleanupExpiredGamingData,
  createGamingRoom,
  declineGamingInvite,
  findOrCreateQuickMatchRoom,
  loadActiveGamingRoomId,
  saveActiveGamingRoomId,
  subscribeMyGamingRooms,
  subscribeOutgoingGamingInvites,
  syncGamingRoomState,
} from '../../services/gamingRoomService';
import {
  GAMING_CATEGORIES,
  GamingGameDefinition,
  getCategoryById,
  getGamesByCategory,
  isGamePlayable,
} from './gameRegistry';
import { GamingCategoryView } from './GamingCategoryView';
import { GamingCreateRoomModal } from './GamingCreateRoomModal';
import { CategoryIcon } from './GamingIcons';
import { GamingRoomView } from './GamingRoomView';
import { JigsawStandaloneView } from './jigsaw/JigsawStandaloneView';
import { PictureRevealStandaloneView } from './pictureReveal/PictureRevealStandaloneView';

type GamingSubView =
  | { kind: 'dashboard' }
  | { kind: 'category'; categoryId: GamingCategoryId }
  | { kind: 'jigsaw_hub' }
  | { kind: 'picture_reveal_hub' }
  | { kind: 'room'; roomId: string };

export const GamingWorldView: React.FC<{
  currentUser: AppUser;
  friends: AppUser[];
  usersMap: Record<string, AppUser>;
  blockedUids: Set<string>;
  incomingInvites: GamingInvite[];
  relayOnlyIce: boolean;
  hasActiveZappCall: boolean;
  onNotify: (msg: string) => void;
}> = ({
  currentUser,
  friends,
  usersMap,
  blockedUids,
  incomingInvites,
  relayOnlyIce,
  hasActiveZappCall,
  onNotify,
}) => {
  const [subView, setSubView] = useState<GamingSubView>(() => {
    const savedRoomId = loadActiveGamingRoomId();
    return savedRoomId ? { kind: 'room', roomId: savedRoomId } : { kind: 'dashboard' };
  });
  const [myRooms, setMyRooms] = useState<GamingRoom[]>([]);
  const [outgoingInvites, setOutgoingInvites] = useState<GamingInvite[]>([]);
  const [showCreateModal, setShowCreateModal] = useState<{
    open: boolean;
    categoryId: GamingCategoryId;
    mode: GamingRoomMode;
  }>({ open: false, categoryId: 'puzzle', mode: 'private' });
  const [busyAction, setBusyAction] = useState<string | null>(null);

  // Subscribe only while Gaming World is mounted — zero background listener bloat elsewhere
  useEffect(() => {
    const unsubRooms = subscribeMyGamingRooms(currentUser.uid, setMyRooms);
    const unsubOut = subscribeOutgoingGamingInvites(currentUser.uid, setOutgoingInvites);
    void cleanupExpiredGamingData(currentUser.uid);
    return () => {
      unsubRooms();
      unsubOut();
    };
  }, [currentUser.uid]);

  const handleOpenRoom = useCallback((roomId: string) => {
    saveActiveGamingRoomId(roomId);
    setSubView({ kind: 'room', roomId });
  }, []);

  const handleExitedRoom = useCallback(
    (reason?: string) => {
      saveActiveGamingRoomId(null);
      setSubView({ kind: 'dashboard' });
      if (reason) onNotify(reason);
    },
    [onNotify],
  );

  const handleCreateRoom = async (params: {
    name: string;
    categoryId: GamingCategoryId;
    gameId: string;
    mode: GamingRoomMode;
    maxPlayers: number;
  }) => {
    setBusyAction('create');
    try {
      const room = await createGamingRoom({
        host: currentUser,
        ...params,
      });
      setShowCreateModal((prev) => ({ ...prev, open: false }));
      handleOpenRoom(room.id);
      onNotify(`Room "${room.name}" created (${room.code}).`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to create multiplayer room.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleQuickMatch = async (categoryId: GamingCategoryId = 'puzzle', gameId = 'lobby') => {
    setBusyAction('quick_match');
    try {
      const result = await findOrCreateQuickMatchRoom({
        user: currentUser,
        categoryId,
        gameId,
        blockedUids,
      });
      handleOpenRoom(result.room.id);
      onNotify(
        result.matchedExisting
          ? `Matched into "${result.room.name}"!`
          : `Created Quick Match room "${result.room.name}" — waiting for players.`,
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to start Quick Match.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleAcceptInvite = async (invite: GamingInvite) => {
    setBusyAction(`accept:${invite.id}`);
    try {
      const joined = await acceptGamingInvite({
        invite,
        user: currentUser,
        blockedUids,
      });
      handleOpenRoom(joined.id);
      onNotify(`Joined "${joined.name}"!`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to join invited room.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleDeclineInvite = async (invite: GamingInvite) => {
    setBusyAction(`decline:${invite.id}`);
    try {
      await declineGamingInvite(invite.id);
      onNotify('Invitation declined.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to decline invitation.');
    } finally {
      setBusyAction(null);
    }
  };

  const handlePlayGame = async (game: GamingGameDefinition) => {
    if (!isGamePlayable(game)) {
      onNotify(`${game.name} is coming soon.`);
      return;
    }
    if (game.id === 'puzzle_jigsaw_battle') {
      setSubView({ kind: 'jigsaw_hub' });
      return;
    }
    if (game.id === 'challenge_picture_reveal') {
      setSubView({ kind: 'picture_reveal_hub' });
      return;
    }
    setShowCreateModal({ open: true, categoryId: game.categoryId, mode: 'private' });
  };

  const handleLaunchJigsawMultiplayer = async (params: {
    mode: 'private' | 'quick_match';
    jigsawMode: JigsawMultiplayerMode;
    roomName: string;
  }) => {
    if (params.mode === 'quick_match') {
      await handleQuickMatch('puzzle', 'puzzle_jigsaw_battle');
      return;
    }
    setBusyAction('create');
    try {
      const room = await createGamingRoom({
        host: currentUser,
        name: params.roomName.slice(0, 60),
        categoryId: 'puzzle',
        gameId: 'puzzle_jigsaw_battle',
        mode: 'private',
        maxPlayers: 4,
      });
      await syncGamingRoomState({
        roomId: room.id,
        gameId: 'puzzle_jigsaw_battle',
        myUid: currentUser.uid,
        existingState: null,
        phase: 'waiting',
        payload: { preferredJigsawMode: params.jigsawMode },
      });
      handleOpenRoom(room.id);
      onNotify(`Jigsaw room "${room.name}" ready (${room.code}) — invite a friend to play!`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to create Jigsaw room.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleLaunchPictureRevealMultiplayer = async (params: {
    mode: 'private' | 'quick_match';
    pictureRevealMode: PictureRevealMultiplayerMode;
    roomName: string;
  }) => {
    if (params.mode === 'quick_match') {
      await handleQuickMatch('challenge', 'challenge_picture_reveal');
      return;
    }
    setBusyAction('create');
    try {
      const room = await createGamingRoom({
        host: currentUser,
        name: params.roomName.slice(0, 60),
        categoryId: 'challenge',
        gameId: 'challenge_picture_reveal',
        mode: 'private',
        maxPlayers: 6,
      });
      await syncGamingRoomState({
        roomId: room.id,
        gameId: 'challenge_picture_reveal',
        myUid: currentUser.uid,
        existingState: null,
        phase: 'waiting',
        payload: { preferredPictureRevealMode: params.pictureRevealMode },
      });
      handleOpenRoom(room.id);
      onNotify(
        `Picture Reveal room "${room.name}" ready (${room.code}) — invite a friend to play!`,
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to create Picture Reveal room.');
    } finally {
      setBusyAction(null);
    }
  };

  if (subView.kind === 'jigsaw_hub') {
    return (
      <JigsawStandaloneView
        currentUser={currentUser}
        busyAction={busyAction}
        onBack={() => setSubView({ kind: 'category', categoryId: 'puzzle' })}
        onLaunchMultiplayerRoom={(p) => void handleLaunchJigsawMultiplayer(p)}
      />
    );
  }

  if (subView.kind === 'picture_reveal_hub') {
    return (
      <PictureRevealStandaloneView
        currentUser={currentUser}
        busyAction={busyAction}
        onBack={() => setSubView({ kind: 'category', categoryId: 'challenge' })}
        onLaunchMultiplayerRoom={(p) => void handleLaunchPictureRevealMultiplayer(p)}
      />
    );
  }

  if (subView.kind === 'room') {
    return (
      <GamingRoomView
        roomId={subView.roomId}
        currentUser={currentUser}
        friends={friends}
        usersMap={usersMap}
        blockedUids={blockedUids}
        outgoingInvites={outgoingInvites}
        relayOnlyIce={relayOnlyIce}
        hasActiveZappCall={hasActiveZappCall}
        onExitedRoom={handleExitedRoom}
        onNotify={onNotify}
      />
    );
  }

  if (subView.kind === 'category') {
    const category = getCategoryById(subView.categoryId);
    const games = getGamesByCategory(subView.categoryId);
    return (
      <>
        <GamingCategoryView
          category={category}
          games={games}
          quickMatchBusy={busyAction === 'quick_match'}
          onBack={() => setSubView({ kind: 'dashboard' })}
          onCreatePrivateRoom={() =>
            setShowCreateModal({ open: true, categoryId: category.id, mode: 'private' })
          }
          onQuickMatch={(gameId) => void handleQuickMatch(category.id, gameId || 'lobby')}
          onPlayGame={(g) => void handlePlayGame(g)}
        />
        {showCreateModal.open && (
          <GamingCreateRoomModal
            defaultCategoryId={showCreateModal.categoryId}
            defaultMode={showCreateModal.mode}
            busy={busyAction === 'create'}
            onClose={() => setShowCreateModal((prev) => ({ ...prev, open: false }))}
            onCreate={(p) => void handleCreateRoom(p)}
          />
        )}
      </>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-24 lg:pb-10 space-y-8 zapp-enter">
      {/* Gaming World Hero Banner */}
      <section className="zapp-card rounded-2xl border p-6 sm:p-8 relative overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -right-24 w-72 h-72 rounded-full opacity-25"
          style={{
            background: 'radial-gradient(circle, rgba(var(--zapp-primary-rgb), 0.75) 0%, transparent 70%)',
          }}
        />
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2.5 max-w-2xl">
            <div className="flex items-center gap-2 text-xs font-medium text-[var(--zapp-muted)]">
              <Gamepad2 className="w-4 h-4 zapp-icon-accent" />
              <span>Zapp Gaming World · Multiplayer &amp; Live Voice Arena</span>
            </div>
            <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight font-display">
              Play together across every category.
            </h1>
            <p className="text-sm sm:text-base text-[var(--zapp-muted)] leading-relaxed">
              Create private invite-only rooms with your Zapp friends, jump into Quick Match lobbies, and talk live with shared WebRTC voice chat.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() =>
                setShowCreateModal({ open: true, categoryId: 'puzzle', mode: 'private' })
              }
              className="zapp-btn-primary h-12 px-5 rounded-xl text-sm font-bold inline-flex items-center gap-2 shadow-lg"
            >
              <Plus className="w-4 h-4" />
              <span>Create Private Room</span>
            </button>

            <button
              type="button"
              disabled={busyAction === 'quick_match'}
              onClick={() => void handleQuickMatch('puzzle', 'lobby')}
              className="zapp-btn-secondary h-12 px-5 rounded-xl text-sm font-bold inline-flex items-center gap-2 disabled:opacity-50"
            >
              {busyAction === 'quick_match' ? (
                <RefreshCw className="w-4 h-4 animate-spin zapp-icon-accent" />
              ) : (
                <Shuffle className="w-4 h-4 zapp-icon-accent" />
              )}
              <span>{busyAction === 'quick_match' ? 'Matching...' : 'Quick Match'}</span>
            </button>
          </div>
        </div>

        {/* Quiet capability summary row (unboxed inline metadata) */}
        <div className="relative z-10 mt-6 pt-5 border-t border-[var(--zapp-border)] flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-[var(--zapp-muted)]">
          <span className="inline-flex items-center gap-1.5">
            <Lock className="w-3.5 h-3.5 zapp-icon-accent" />
            Private Friend Rooms
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Headphones className="w-3.5 h-3.5 zapp-icon-accent" />
            Shared WebRTC Voice Chat
          </span>
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 zapp-icon-accent" />
            Zapp Friend Permissions Enforced
          </span>
        </div>
      </section>

      {/* Pending Friend Invitations */}
      {incomingInvites.length > 0 && (
        <section aria-labelledby="gaming-invites-heading" className="space-y-3">
          <div className="flex items-center gap-2">
            <Mail className="w-4 h-4 zapp-icon-accent" />
            <h2 id="gaming-invites-heading" className="text-base font-bold tracking-tight">
              Pending Game Invitations ({incomingInvites.length})
            </h2>
          </div>

          <div className="zapp-card rounded-2xl border divide-y divide-[var(--zapp-border)]">
            {incomingInvites.map((inv) => {
              const sender = usersMap[inv.fromUid];
              const cat = getCategoryById(inv.categoryId);
              const accepting = busyAction === `accept:${inv.id}`;
              const declining = busyAction === `decline:${inv.id}`;
              return (
                <div
                  key={inv.id}
                  className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <UserAvatar
                      photoUrl={sender?.photoUrl}
                      name={sender?.displayName || 'Friend'}
                      size="md"
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-bold truncate">
                        {sender?.displayName || 'Your Zapp Friend'} invited you to {inv.roomName}
                      </p>
                      <p className="text-xs text-[var(--zapp-muted)] truncate mt-0.5">
                        {cat.title} · Room {inv.roomCode}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={accepting || declining}
                      onClick={() => void handleAcceptInvite(inv)}
                      className="zapp-btn-primary h-10 px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
                    >
                      <Check className="w-4 h-4" />
                      <span>{accepting ? 'Joining...' : 'Accept & Join'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={accepting || declining}
                      onClick={() => void handleDeclineInvite(inv)}
                      className="zapp-btn-secondary h-10 px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
                    >
                      <X className="w-4 h-4" />
                      <span>Decline</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Active Rooms Quick Rejoin */}
      {myRooms.length > 0 && (
        <section aria-labelledby="active-gaming-rooms-heading" className="space-y-3">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 zapp-icon-accent" />
            <h2 id="active-gaming-rooms-heading" className="text-base font-bold tracking-tight">
              Your Active Multiplayer Rooms ({myRooms.length})
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {myRooms.map((room) => {
              const cat = getCategoryById(room.categoryId);
              return (
                <button
                  key={room.id}
                  type="button"
                  onClick={() => handleOpenRoom(room.id)}
                  className="zapp-card rounded-2xl border p-4 sm:p-5 flex items-center justify-between gap-4 text-left transition-transform hover:-translate-y-0.5"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div
                      className="w-11 h-11 rounded-xl flex items-center justify-center text-white shrink-0"
                      style={{
                        background: `linear-gradient(135deg, ${cat.accentFrom}, ${cat.accentTo})`,
                      }}
                    >
                      <CategoryIcon iconKey={cat.iconKey} className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-bold truncate">{room.name}</p>
                      <p className="text-xs text-[var(--zapp-muted)] truncate mt-0.5">
                        {cat.shortTitle} · {room.members.length}/{room.maxPlayers} players ·{' '}
                        {room.code}
                      </p>
                    </div>
                  </div>
                  <span className="text-xs font-semibold text-[var(--zapp-accent)] inline-flex items-center gap-1 shrink-0">
                    Rejoin
                    <ArrowRight className="w-3.5 h-3.5" />
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* 5 Dedicated Game Category Cards */}
      <section aria-labelledby="gaming-categories-heading" className="space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="gaming-categories-heading" className="text-lg font-bold tracking-tight">
            Game Categories
          </h2>
          <p className="text-xs text-[var(--zapp-muted)]">
            Choose a category to explore upcoming titles or launch a room
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {GAMING_CATEGORIES.map((category) => {
            const gamesInCat = getGamesByCategory(category.id);
            const playableCount = gamesInCat.filter((g) => isGamePlayable(g)).length;
            return (
              <button
                key={category.id}
                type="button"
                onClick={() => setSubView({ kind: 'category', categoryId: category.id })}
                className="group zapp-card rounded-2xl border p-6 text-left flex flex-col justify-between gap-5 transition-all hover:-translate-y-1 hover:shadow-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--zapp-primary)]"
              >
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-3">
                    <div
                      className="w-12 h-12 rounded-2xl flex items-center justify-center text-white shadow-md transition-transform group-hover:scale-105"
                      style={{
                        background: `linear-gradient(135deg, ${category.accentFrom}, ${category.accentTo})`,
                      }}
                    >
                      <CategoryIcon iconKey={category.iconKey} className="w-6 h-6" />
                    </div>
                    <ArrowRight className="w-5 h-5 text-[var(--zapp-muted)] transition-transform group-hover:translate-x-1 group-hover:text-[var(--zapp-accent)]" />
                  </div>

                  <div>
                    <h3 className="text-lg font-extrabold tracking-tight font-display">
                      {category.title}
                    </h3>
                    <p className="text-xs text-[var(--zapp-muted)] mt-1 leading-relaxed">
                      {category.tagline}
                    </p>
                  </div>
                </div>

                <div className="pt-4 border-t border-[var(--zapp-border)] flex items-center justify-between text-xs text-[var(--zapp-muted)]">
                  <span>
                    {gamesInCat.length} {gamesInCat.length === 1 ? 'title' : 'titles'} ·{' '}
                    {playableCount > 0 ? `${playableCount} playable` : 'Coming Soon'}
                  </span>
                  <span className="font-semibold text-[var(--zapp-accent)]">Open</span>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {showCreateModal.open && (
        <GamingCreateRoomModal
          defaultCategoryId={showCreateModal.categoryId}
          defaultMode={showCreateModal.mode}
          busy={busyAction === 'create'}
          onClose={() => setShowCreateModal((prev) => ({ ...prev, open: false }))}
          onCreate={(p) => void handleCreateRoom(p)}
        />
      )}
    </div>
  );
};
