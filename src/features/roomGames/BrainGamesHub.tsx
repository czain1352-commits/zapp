import React, { useEffect, useMemo, useState } from 'react';
import { Brain, Play, Search, ShieldCheck, Users, X } from 'lucide-react';
import type { AppUser, CallParticipant } from '../../models/types';
import {
  joinBrainGameSession,
  subscribeRoomBrainSessions,
} from '../../services/roomBrainGameService';
import { BRAIN_GAME_REGISTRY, getBrainGamesByCategory } from './GameRegistry';
import type { RoomBrainSessionDoc } from './GameSessionTypes';
import {
  BRAIN_GAME_CATEGORIES,
  type BrainGameCategoryId,
  type BrainGameDefinition,
  type BrainGameMode,
} from './GameTypes';
import { GameCard, BrainGameIcon } from './GameCard';
import { CallOverlayBar } from './CallOverlayBar';
const WoodenPuzzleMatch = React.lazy(() =>
  import('./games/woodenPuzzle/WoodenPuzzleMatch').then((m) => ({
    default: m.WoodenPuzzleMatch,
  })),
);
import { getWoodenPuzzleDefaultItem } from './games/woodenPuzzle/woodenPuzzleCatalog';
import {
  getWoodenPictureAsset,
  WOODEN_FRAME_TEXTURE,
} from './games/woodenPuzzle/woodenPuzzleAssets';
import {
  GlassSurface,
  NeonPillButton,
  SearchPillInput,
  SegmentedPillTabs,
  SheetModalFrame,
} from '../../components/ui';

export interface BrainGamesHubProps {
  roomId: string;
  roomName?: string;
  roomMemberUids?: string[];
  myUid: string;
  usersMap: Record<string, AppUser>;
  callParticipants?: CallParticipant[];
  isCallMuted?: boolean;
  isCallVideoOn?: boolean;
  localCallStream?: MediaStream | null;
  remoteCallStreams?: Record<string, MediaStream>;
  micNotice?: string;
  onJoinCall?: (options?: { video?: boolean }) => void;
  onToggleCallMute?: () => void;
  onToggleCallVideo?: () => void;
  onLeaveCall?: () => void;
  onSelectPlannedGame?: (game: BrainGameDefinition) => void;
  onPlayingStateChange?: (isPlaying: boolean) => void;
}

/**
 * Zapp Rooms — Multiplayer Brain Games Hub (Stage 1: Wooden Puzzle live).
 *
 * - Wooden Puzzle is playable in 1v1, 3-player battle, 4-player battle, and 2v2 team modes.
 * - The remaining 15 Brain Games stay honestly marked as Planned.
 * - Gaming World and legacy Rooms GamesPanel remain completely untouched.
 */
export const BrainGamesHub: React.FC<BrainGamesHubProps> = ({
  roomId,
  roomName = 'Room',
  roomMemberUids = [],
  myUid,
  usersMap,
  callParticipants = [],
  isCallMuted = false,
  isCallVideoOn = false,
  localCallStream = null,
  remoteCallStreams = {},
  micNotice = '',
  onJoinCall,
  onToggleCallMute,
  onToggleCallVideo,
  onLeaveCall,
  onSelectPlannedGame,
  onPlayingStateChange,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<BrainGameCategoryId | 'all'>('all');
  const [selectedMode, setSelectedMode] = useState<BrainGameMode | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [previewGame, setPreviewGame] = useState<BrainGameDefinition | null>(null);
  const [roomSessions, setRoomSessions] = useState<RoomBrainSessionDoc[]>([]);
  const [activeWoodenSessionId, setActiveWoodenSessionId] = useState<string | null>(null);
  const [showWoodenMatch, setShowWoodenMatch] = useState(false);
  const [joinNotice, setJoinNotice] = useState('');
  const [joiningSessionId, setJoiningSessionId] = useState<string | null>(null);

  useEffect(() => {
    setShowWoodenMatch(false);
    setActiveWoodenSessionId(null);
    return subscribeRoomBrainSessions(roomId, setRoomSessions);
  }, [roomId]);

  useEffect(() => {
    onPlayingStateChange?.(showWoodenMatch);
  }, [showWoodenMatch, onPlayingStateChange]);

  const playableSessions = useMemo(
    () =>
      roomSessions.filter(
        (s) =>
          s.gameId === 'wooden_puzzle' &&
          (s.status === 'lobby' || s.status === 'ready' || s.status === 'active'),
      ),
    [roomSessions],
  );

  const filteredGames = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return getBrainGamesByCategory(selectedCategory).filter((game) => {
      if (selectedMode !== 'all' && !game.supportedModes.includes(selectedMode)) {
        return false;
      }
      if (!q) return true;
      return (
        game.title.toLowerCase().includes(q) ||
        game.shortDescription.toLowerCase().includes(q) ||
        game.skillFocus.toLowerCase().includes(q)
      );
    });
  }, [selectedCategory, selectedMode, searchQuery]);

  const handleSelectGame = (game: BrainGameDefinition) => {
    if (game.id === 'wooden_puzzle' && game.implemented) {
      setActiveWoodenSessionId(null);
      setShowWoodenMatch(true);
      return;
    }
    if (onSelectPlannedGame) {
      onSelectPlannedGame(game);
    }
    setPreviewGame(game);
  };

  const handleJoinSession = async (session: RoomBrainSessionDoc) => {
    setJoinNotice('');
    if (session.playerUids.includes(myUid)) {
      setActiveWoodenSessionId(session.sessionId);
      setShowWoodenMatch(true);
      return;
    }
    setJoiningSessionId(session.sessionId);
    try {
      const res = await joinBrainGameSession({
        roomId,
        sessionId: session.sessionId,
        uid: myUid,
        expectedRevision: session.revision,
      });
      if (!res.ok) {
        setJoinNotice(res.reason || 'Could not join this session.');
        return;
      }
      setActiveWoodenSessionId(session.sessionId);
      setShowWoodenMatch(true);
    } catch (err) {
      setJoinNotice((err as Error)?.message || 'Could not join session.');
    } finally {
      setJoiningSessionId(null);
    }
  };

  if (showWoodenMatch) {
    return (
      <React.Suspense
        fallback={
          <div className="zapp-card rounded-2xl p-8 text-center text-sm text-[var(--zapp-muted)]">
            Loading Wooden Puzzle...
          </div>
        }
      >
        <WoodenPuzzleMatch
          roomId={roomId}
          roomName={roomName}
          roomMemberUids={roomMemberUids.length > 0 ? roomMemberUids : Object.keys(usersMap)}
          myUid={myUid}
          usersMap={usersMap}
          initialSessionId={activeWoodenSessionId}
          callParticipants={callParticipants}
          isCallMuted={isCallMuted}
          isCallVideoOn={isCallVideoOn}
          localCallStream={localCallStream}
          remoteCallStreams={remoteCallStreams}
          micNotice={micNotice}
          onJoinCall={onJoinCall}
          onToggleCallMute={onToggleCallMute}
          onToggleCallVideo={onToggleCallVideo}
          onLeaveCall={onLeaveCall}
          onExit={() => {
            setShowWoodenMatch(false);
            setActiveWoodenSessionId(null);
          }}
        />
      </React.Suspense>
    );
  }

  return (
    <div
      className="space-y-4 sm:space-y-5"
      style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}
      data-room-id={roomId}
    >
      {callParticipants.length > 0 &&
        onToggleCallMute &&
        onToggleCallVideo &&
        onLeaveCall && (
          <CallOverlayBar
            participants={callParticipants}
            usersMap={usersMap}
            myUid={myUid}
            isMuted={isCallMuted}
            isVideoOn={isCallVideoOn}
            localStream={localCallStream}
            remoteStreams={remoteCallStreams}
            micNotice={micNotice}
            onToggleMute={onToggleCallMute}
            onToggleVideo={onToggleCallVideo}
            onLeave={onLeaveCall}
            showCircularVideo
          />
        )}

      {/* Open Wooden Puzzle Sessions in this Room */}
      {playableSessions.length > 0 && (
        <GlassSurface
          radius="2xl"
          padding="md"
          className="border-[var(--zapp-accent)]/40 space-y-2.5"
        >
          <p className="text-xs font-bold tracking-tight text-[var(--zapp-text)]">
            Active Wooden Puzzle Matches
          </p>
          {joinNotice && (
            <p className="text-xs text-rose-400">{joinNotice}</p>
          )}
          <div className="space-y-2">
            {playableSessions.map((sess) => {
              const hostName = usersMap[sess.hostUid]?.displayName || 'Player';
              const isJoined = sess.playerUids.includes(myUid);
              return (
                <div
                  key={sess.sessionId}
                  className="zapp-glass rounded-2xl px-3.5 py-2.5 border border-[var(--zapp-border)] flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold truncate text-[var(--zapp-text)]">
                      {hostName}&apos;s Wooden Puzzle
                    </p>
                    <p className="text-xs text-[var(--zapp-text-muted)] tabular-nums">
                      {sess.config.mode === 'ffa'
                        ? `${sess.config.maxPlayers}-Player Battle`
                        : sess.config.mode.toUpperCase()}{' '}
                      · {sess.playerUids.length}/{sess.config.maxPlayers} players ·{' '}
                      {sess.status === 'active' ? 'In progress' : 'Open lobby'}
                    </p>
                  </div>
                  <NeonPillButton
                    variant="primary"
                    size="sm"
                    disabled={joiningSessionId === sess.sessionId}
                    loading={joiningSessionId === sess.sessionId}
                    leadingIcon={<Play className="w-3.5 h-3.5" />}
                    onClick={() => void handleJoinSession(sess)}
                  >
                    {isJoined ? 'Resume' : 'Join'}
                  </NeonPillButton>
                </div>
              );
            })}
          </div>
        </GlassSurface>
      )}

      {/* Featured Playable Spotlight: Wooden Puzzle */}
      <GlassSurface
        radius="2xl"
        padding="md"
        className="relative overflow-hidden border-[var(--zapp-accent)]/40 shadow-[0_0_24px_rgba(34,211,238,0.12)] flex flex-col sm:flex-row sm:items-center justify-between gap-4"
      >
        <div className="flex items-center gap-4 min-w-0">
          <div
            className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl p-1 shrink-0 shadow-lg"
            style={{
              backgroundImage: `url("${WOODEN_FRAME_TEXTURE}")`,
              backgroundSize: 'cover',
            }}
          >
            <div className="w-full h-full rounded-lg overflow-hidden bg-[#23140b]">
              <img
                src={getWoodenPictureAsset(getWoodenPuzzleDefaultItem('pictures').id) || ''}
                alt="Wooden Puzzle preview"
                referrerPolicy="no-referrer"
                loading="lazy"
                decoding="async"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
          <div className="min-w-0 space-y-1">
            <p className="text-[11px] font-semibold zapp-icon-accent">
              Featured · Playable Now
            </p>
            <h3 className="text-lg font-extrabold tracking-tight text-[var(--zapp-text)] truncate">
              Wooden Puzzle
            </h3>
            <p className="text-xs text-[var(--zapp-text-muted)] max-w-md leading-relaxed">
              Handcrafted 16, 24, or 30-piece boards across pictures, numbers, alphabet, shapes, and diagrams for 2–4 players.
            </p>
          </div>
        </div>
        <NeonPillButton
          variant="primary"
          leadingIcon={<Play className="w-3.5 h-3.5 fill-current" />}
          onClick={() => {
            setActiveWoodenSessionId(null);
            setShowWoodenMatch(true);
          }}
        >
          Play Wooden Puzzle
        </NeonPillButton>
      </GlassSurface>

      <GlassSurface radius="2xl" padding="md" className="space-y-4 sm:p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-full zapp-icon-circle flex items-center justify-center shrink-0">
              <Brain className="w-4.5 h-4.5 zapp-icon-accent" />
            </span>
            <div>
              <h3 className="text-base font-bold tracking-tight text-[var(--zapp-text)]">
                Brain Games Hub
              </h3>
              <p className="text-xs text-[var(--zapp-text-muted)]">
                16 multiplayer titles · 15 additional modules planned
              </p>
            </div>
          </div>

          <div className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[var(--zapp-text-muted)] shrink-0 tabular-nums">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
            1 of 16 playable
          </div>
        </div>

        {/* Search & Mode Filter */}
        <div className="flex flex-col sm:flex-row gap-2.5 sm:items-center">
          <SearchPillInput
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onClear={() => setSearchQuery('')}
            placeholder="Search the 16 brain games..."
            aria-label="Search brain games"
            containerClassName="flex-1"
          />

          <SegmentedPillTabs<BrainGameMode | 'all'>
            size="sm"
            value={selectedMode}
            onChange={setSelectedMode}
            ariaLabel="Filter brain games by mode"
            items={[
              { id: 'all', label: 'All' },
              { id: '1v1', label: '1v1' },
              { id: '2v2', label: '2v2' },
              { id: 'ffa', label: '2–4P' },
            ]}
          />
        </div>

        {/* Category Filter */}
        <div className="flex items-center gap-1.5 overflow-x-auto zapp-no-scrollbar pb-0.5">
          <button
            type="button"
            onClick={() => setSelectedCategory('all')}
            className={`min-h-[36px] px-3.5 rounded-full text-xs font-semibold whitespace-nowrap transition ${
              selectedCategory === 'all'
                ? 'zapp-pill-primary'
                : 'zapp-pill-secondary'
            }`}
          >
            All ({BRAIN_GAME_REGISTRY.length})
          </button>
          {BRAIN_GAME_CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setSelectedCategory(cat.id)}
              className={`min-h-[36px] px-3.5 rounded-full text-xs font-semibold whitespace-nowrap transition ${
                selectedCategory === cat.id
                  ? 'zapp-pill-primary'
                  : 'zapp-pill-secondary'
              }`}
            >
              {cat.shortLabel}
            </button>
          ))}
        </div>

        {/* Game Catalog Grid */}
        {filteredGames.length === 0 ? (
          <div className="zapp-glass rounded-2xl border border-dashed border-[var(--zapp-border)] p-8 text-center space-y-1.5">
            <Users className="w-6 h-6 mx-auto text-[var(--zapp-text-muted)]" />
            <p className="text-sm font-semibold text-[var(--zapp-text)]">No matching brain games</p>
            <p className="text-xs text-[var(--zapp-text-muted)]">
              Clear your search or select another category.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
            {filteredGames.map((game) => (
              <GameCard key={game.id} game={game} onSelect={handleSelectGame} />
            ))}
          </div>
        )}
      </GlassSurface>

      {/* Honest Planned Module Info Modal */}
      {previewGame && (
        <SheetModalFrame
          open
          title={previewGame.title}
          subtitle={`Game ${String(previewGame.order).padStart(2, '0')} · ${previewGame.skillFocus}`}
          leading={<BrainGameIcon iconKey={previewGame.iconKey} className="w-4 h-4 zapp-icon-accent" />}
          onClose={() => setPreviewGame(null)}
          maxWidthClass="max-w-md"
          footer={
            <NeonPillButton
              variant="primary"
              fullWidth
              onClick={() => setPreviewGame(null)}
            >
              Got it
            </NeonPillButton>
          }
        >
          <div className="space-y-4">
            <p className="text-sm text-[var(--zapp-text-muted)] leading-relaxed">
              {previewGame.shortDescription}
            </p>

            <GlassSurface radius="2xl" padding="md" className="text-xs space-y-1.5">
              <p className="font-semibold text-[var(--zapp-text)]">
                Planned Module — Not Implemented Yet
              </p>
              <p className="text-[var(--zapp-text-muted)]">
                Modes:{' '}
                {previewGame.supportedModes
                  .map((m) => (m === 'ffa' ? '2–4 Players' : m.toUpperCase()))
                  .join(', ')}
                {' · '}Difficulties: {previewGame.supportedDifficulties.join(', ')}
              </p>
            </GlassSurface>
          </div>
        </SheetModalFrame>
      )}
    </div>
  );
};

