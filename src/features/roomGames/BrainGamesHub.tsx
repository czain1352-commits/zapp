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
        <div className="zapp-card rounded-2xl p-4 border border-[#c69546]/45 space-y-2.5">
          <p className="text-xs font-bold tracking-tight">
            Active Wooden Puzzle Matches
          </p>
          {joinNotice && (
            <p className="text-xs text-rose-500">{joinNotice}</p>
          )}
          <div className="space-y-2">
            {playableSessions.map((sess) => {
              const hostName = usersMap[sess.hostUid]?.displayName || 'Player';
              const isJoined = sess.playerUids.includes(myUid);
              return (
                <div
                  key={sess.sessionId}
                  className="zapp-surface rounded-xl px-3.5 py-2.5 border border-[var(--zapp-border)] flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold truncate">
                      {hostName}&apos;s Wooden Puzzle
                    </p>
                    <p className="text-xs text-[var(--zapp-muted)] tabular-nums">
                      {sess.config.mode === 'ffa'
                        ? `${sess.config.maxPlayers}-Player Battle`
                        : sess.config.mode.toUpperCase()}{' '}
                      · {sess.playerUids.length}/{sess.config.maxPlayers} players ·{' '}
                      {sess.status === 'active' ? 'In progress' : 'Open lobby'}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={joiningSessionId === sess.sessionId}
                    onClick={() => void handleJoinSession(sess)}
                    className="zapp-btn-primary min-h-[44px] px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 disabled:opacity-50"
                  >
                    <Play className="w-3.5 h-3.5" />
                    {isJoined ? 'Resume' : 'Join'}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Featured Playable Spotlight: Wooden Puzzle */}
      <div
        className="relative overflow-hidden rounded-2xl border border-[#c69546]/45 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        style={{
          background:
            'linear-gradient(135deg, rgba(139,90,43,0.18) 0%, var(--zapp-card) 58%, var(--zapp-surface) 100%)',
        }}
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
            <p className="text-[11px] font-semibold text-[#c69546]">
              Featured · Playable Now
            </p>
            <h3 className="text-lg font-bold tracking-tight text-[var(--zapp-text)] truncate">
              Wooden Puzzle
            </h3>
            <p className="text-xs text-[var(--zapp-muted)] max-w-md leading-relaxed">
              Handcrafted 16, 24, or 30-piece boards across pictures, numbers, alphabet, shapes, and diagrams for 2–4 players.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            setActiveWoodenSessionId(null);
            setShowWoodenMatch(true);
          }}
          className="min-h-[44px] px-5 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-2 shrink-0 text-[#fff8e7] shadow-md transition-opacity hover:opacity-95 active:scale-[0.99]"
          style={{
            background: 'linear-gradient(135deg, #8b5a2b 0%, #c69546 100%)',
          }}
        >
          <Play className="w-3.5 h-3.5 fill-current" />
          Play Wooden Puzzle
        </button>
      </div>

      <div className="zapp-card rounded-2xl p-4 sm:p-5 border border-[var(--zapp-border)] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <Brain className="w-5 h-5 text-[var(--zapp-accent)] shrink-0" />
            <div>
              <h3 className="text-base font-bold tracking-tight">
                Brain Games Hub
              </h3>
              <p className="text-xs text-[var(--zapp-muted)]">
                16 multiplayer titles · 15 additional modules planned
              </p>
            </div>
          </div>

          <div className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[var(--zapp-muted)] shrink-0 tabular-nums">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
            1 of 16 playable
          </div>
        </div>

        {/* Search & Mode Filter */}
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[var(--zapp-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search the 16 brain games..."
              aria-label="Search brain games"
              className="zapp-input w-full min-h-[44px] pl-10 pr-3.5 rounded-xl text-sm"
            />
          </div>

          <div className="flex items-center gap-1 p-1 rounded-xl bg-[var(--zapp-surface)] border border-[var(--zapp-border)] overflow-x-auto">
            {(
              [
                { id: 'all', label: 'All' },
                { id: '1v1', label: '1v1' },
                { id: '2v2', label: '2v2' },
                { id: 'ffa', label: '2–4P' },
              ] as const
            ).map((mode) => (
              <button
                key={mode.id}
                type="button"
                onClick={() => setSelectedMode(mode.id)}
                className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                  selectedMode === mode.id
                    ? 'zapp-btn-primary'
                    : 'text-[var(--zapp-muted)] hover:text-[var(--zapp-text)]'
                }`}
              >
                {mode.label}
              </button>
            ))}
          </div>
        </div>

        {/* Category Filter */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setSelectedCategory('all')}
            className={`min-h-[40px] px-3.5 rounded-xl text-xs font-semibold border whitespace-nowrap transition-colors ${
              selectedCategory === 'all'
                ? 'border-[var(--zapp-primary)] bg-[var(--zapp-surface)] text-[var(--zapp-text)]'
                : 'border-[var(--zapp-border)] text-[var(--zapp-muted)] hover:text-[var(--zapp-text)]'
            }`}
          >
            All ({BRAIN_GAME_REGISTRY.length})
          </button>
          {BRAIN_GAME_CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setSelectedCategory(cat.id)}
              className={`min-h-[40px] px-3.5 rounded-xl text-xs font-semibold border whitespace-nowrap transition-colors ${
                selectedCategory === cat.id
                  ? 'border-[var(--zapp-primary)] bg-[var(--zapp-surface)] text-[var(--zapp-text)]'
                  : 'border-[var(--zapp-border)] text-[var(--zapp-muted)] hover:text-[var(--zapp-text)]'
              }`}
            >
              {cat.shortLabel}
            </button>
          ))}
        </div>

        {/* Game Catalog Grid */}
        {filteredGames.length === 0 ? (
          <div className="zapp-surface rounded-2xl border border-dashed border-[var(--zapp-border)] p-8 text-center space-y-1.5">
            <Users className="w-6 h-6 mx-auto text-[var(--zapp-muted)]" />
            <p className="text-sm font-semibold">No matching brain games</p>
            <p className="text-xs text-[var(--zapp-muted)]">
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
      </div>

      {/* Honest Planned Module Info Modal */}
      {previewGame && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={previewGame.title}
        >
          <div className="zapp-card w-full max-w-md rounded-3xl p-5 space-y-4 border border-[var(--zapp-border)] shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className="w-11 h-11 rounded-xl flex items-center justify-center text-white shrink-0"
                  style={{
                    background:
                      'linear-gradient(135deg, var(--zapp-primary), var(--zapp-secondary))',
                  }}
                >
                  <BrainGameIcon iconKey={previewGame.iconKey} className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs text-[var(--zapp-muted)]">
                    Game {String(previewGame.order).padStart(2, '0')} · {previewGame.skillFocus}
                  </p>
                  <h4 className="text-base font-bold truncate">{previewGame.title}</h4>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPreviewGame(null)}
                aria-label="Close game info"
                className="zapp-btn-secondary min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-sm text-[var(--zapp-muted)] leading-relaxed">
              {previewGame.shortDescription}
            </p>

            <div className="zapp-surface rounded-xl border border-[var(--zapp-border)] p-3.5 text-xs space-y-1.5">
              <p className="font-semibold text-[var(--zapp-text)]">
                Planned Module — Not Implemented Yet
              </p>
              <p className="text-[var(--zapp-muted)]">
                Modes:{' '}
                {previewGame.supportedModes
                  .map((m) => (m === 'ffa' ? '2–4 Players' : m.toUpperCase()))
                  .join(', ')}
                {' · '}Difficulties: {previewGame.supportedDifficulties.join(', ')}
              </p>
            </div>

            <button
              type="button"
              onClick={() => setPreviewGame(null)}
              className="zapp-btn-primary w-full min-h-[44px] rounded-xl text-sm font-semibold"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

