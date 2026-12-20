import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Clock,
  LogOut,
  Users,
  Volume2,
  VolumeX,
  WifiOff,
} from 'lucide-react';
import { UserAvatar } from '../../../../components/UserAvatar';
import type { AppUser, CallParticipant } from '../../../../models/types';
import {
  completeBrainGameSession,
  createBrainGameSession,
  expireWoodenPuzzleBoard,
  inviteFriendsToBrainSession,
  leaveBrainGameSession,
  sendBrainPlayerHeartbeat,
  setBrainPlayerReady,
  startWoodenPuzzleSession,
  submitWoodenPuzzleMove,
  subscribeBrainPlayerStates,
  subscribeBrainSession,
  subscribeWoodenPuzzleBoard,
  updateBrainTeams,
} from '../../../../services/roomBrainGameService';
import { CallOverlayBar } from '../../CallOverlayBar';
import { GameLobby } from '../../GameLobby';
import type { BrainGameMode } from '../../GameTypesExports';
import type {
  BrainTeamId,
  RoomBrainPlayerStateDoc,
  RoomBrainSessionDoc,
} from '../../GameSessionTypes';
import { buildDeterministicActionId } from '../../core/gameUtils';
import {
  getWoodenPuzzleDefaultItem,
  getWoodenPuzzleDims,
  getWoodenPuzzleItemsByCategory,
  WOODEN_PUZZLE_CATEGORIES,
  WOODEN_PUZZLE_SIZE_LIST,
} from './woodenPuzzleCatalog';
import { getWoodenPictureAsset } from './woodenPuzzleAssets';
import {
  playWoodInvalid,
  playWoodLock,
  playWoodSwap,
  playWoodTap,
  playWoodVictory,
} from './woodenPuzzleAudio';
import { EducationalDiagramSvg } from './WoodenPuzzleSvgArt';
import { WoodenPuzzleBoard } from './WoodenPuzzleBoard';
import { WoodenPuzzleResults } from './WoodenPuzzleResults';
import type {
  WoodenPuzzleBoardDoc,
  WoodenPuzzleCategoryId,
  WoodenPuzzlePlayStyle,
  WoodenPuzzleSize,
} from './woodenPuzzleTypes';

export interface WoodenPuzzleMatchProps {
  roomId: string;
  roomName: string;
  roomMemberUids: string[];
  myUid: string;
  usersMap: Record<string, AppUser>;
  initialSessionId: string | null;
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
  onExit: () => void;
}

function formatClock(ms: number): string {
  const sec = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export const WoodenPuzzleMatch: React.FC<WoodenPuzzleMatchProps> = ({
  roomId,
  roomName,
  roomMemberUids,
  myUid,
  usersMap,
  initialSessionId,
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
  onExit,
}) => {
  const [activeSessionId, setActiveSessionId] = useState<string | null>(initialSessionId);
  const [session, setSession] = useState<RoomBrainSessionDoc | null>(null);
  const [playerStates, setPlayerStates] = useState<RoomBrainPlayerStateDoc[]>([]);
  const [board, setBoard] = useState<WoodenPuzzleBoardDoc | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [soundMuted, setSoundMuted] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Host setup configuration
  const [mode, setMode] = useState<BrainGameMode>('1v1');
  const [maxPlayers, setMaxPlayers] = useState<2 | 3 | 4>(2);
  const [puzzleSize, setPuzzleSize] = useState<WoodenPuzzleSize>(16);
  const [categoryId, setCategoryId] = useState<WoodenPuzzleCategoryId>('pictures');
  const [itemId, setItemId] = useState<string>(() => getWoodenPuzzleDefaultItem('pictures').id);
  const [playStyle, setPlayStyle] = useState<WoodenPuzzlePlayStyle>('speed_battle');
  const [timeLimitSec, setTimeLimitSec] = useState<number>(180);

  const actionSeqRef = useRef(0);
  const victoryPlayedRef = useRef(false);
  const autoCompleteSentRef = useRef(false);
  const expirySentRef = useRef(false);

  const categoryItems = useMemo(
    () => getWoodenPuzzleItemsByCategory(categoryId),
    [categoryId],
  );

  const playerNames = useMemo(() => {
    const map: Record<string, string> = {};
    for (const uid of session?.playerUids || []) {
      map[uid] = uid === myUid ? 'You' : usersMap[uid]?.displayName || 'Player';
    }
    return map;
  }, [session?.playerUids, usersMap, myUid]);

  // Keep item valid when category changes
  useEffect(() => {
    if (!categoryItems.some((item) => item.id === itemId)) {
      setItemId(categoryItems[0]?.id || getWoodenPuzzleDefaultItem(categoryId).id);
    }
  }, [categoryId, categoryItems, itemId]);

  // Auto-update recommended timer when board size changes
  useEffect(() => {
    setTimeLimitSec(getWoodenPuzzleDims(puzzleSize).recommendedSeconds);
  }, [puzzleSize]);

  // Subscribe to session, players, and shared board
  useEffect(() => {
    if (!activeSessionId) {
      setSession(null);
      setPlayerStates([]);
      setBoard(null);
      return;
    }
    const unsubSession = subscribeBrainSession(roomId, activeSessionId, setSession);
    const unsubPlayers = subscribeBrainPlayerStates(roomId, activeSessionId, setPlayerStates);
    const unsubBoard = subscribeWoodenPuzzleBoard(roomId, activeSessionId, setBoard);
    return () => {
      unsubSession();
      unsubPlayers();
      unsubBoard();
    };
  }, [roomId, activeSessionId]);

  // Throttled heartbeat every 20s while connected to session (never per frame)
  useEffect(() => {
    if (!activeSessionId || !session?.playerUids.includes(myUid)) return;
    if (session.status === 'completed' || session.status === 'cancelled') return;
    void sendBrainPlayerHeartbeat({ roomId, sessionId: activeSessionId, playerId: myUid });
    const id = window.setInterval(() => {
      void sendBrainPlayerHeartbeat({ roomId, sessionId: activeSessionId, playerId: myUid });
    }, 20_000);
    return () => window.clearInterval(id);
  }, [roomId, activeSessionId, myUid, session?.status, session?.playerUids]);

  // Match countdown clock & safe timer expiration
  useEffect(() => {
    if (!board || board.status === 'solved' || board.status === 'expired') return;
    const id = window.setInterval(() => setNowMs(Date.now()), 500);
    return () => window.clearInterval(id);
  }, [board]);

  useEffect(() => {
    if (!board || !activeSessionId) return;
    if (board.status === 'solved' && !victoryPlayedRef.current) {
      victoryPlayedRef.current = true;
      playWoodVictory(soundMuted);
    }
    if (
      (board.status === 'active' || board.status === 'preview') &&
      nowMs >= board.matchEndsAtMs &&
      !expirySentRef.current
    ) {
      expirySentRef.current = true;
      void expireWoodenPuzzleBoard({ roomId, sessionId: activeSessionId });
    }
  }, [board, nowMs, roomId, activeSessionId, soundMuted]);

  // Host idempotently locks the parent Brain Game session once board finishes
  useEffect(() => {
    if (!board || !session || !activeSessionId) return;
    if (board.status !== 'solved' && board.status !== 'expired') return;
    if (session.hostUid !== myUid || session.status === 'completed') return;
    if (autoCompleteSentRef.current) return;
    autoCompleteSentRef.current = true;
    void completeBrainGameSession({
      roomId,
      sessionId: activeSessionId,
      hostUid: myUid,
      expectedRevision: session.revision,
    });
  }, [board, session, activeSessionId, roomId, myUid]);

  useEffect(() => {
    if (!notice) return;
    const id = window.setTimeout(() => setNotice(''), 3500);
    return () => window.clearTimeout(id);
  }, [notice]);

  const handleModeSelect = (next: '1v1' | '3p' | '4p' | '2v2') => {
    if (next === '1v1') {
      setMode('1v1');
      setMaxPlayers(2);
    } else if (next === '3p') {
      setMode('ffa');
      setMaxPlayers(3);
    } else if (next === '4p') {
      setMode('ffa');
      setMaxPlayers(4);
    } else {
      setMode('2v2');
      setMaxPlayers(4);
    }
  };

  const handleCreateLobby = async () => {
    if (busy) return;
    setBusy(true);
    setNotice('');
    try {
      const created = await createBrainGameSession({
        roomId,
        hostUid: myUid,
        gameId: 'wooden_puzzle',
        config: {
          mode,
          maxPlayers,
          privateOnly: false,
          roundCount: 1,
          turnSeconds: Math.max(15, Math.min(180, Math.round(timeLimitSec / 6))),
        },
      });
      victoryPlayedRef.current = false;
      autoCompleteSentRef.current = false;
      expirySentRef.current = false;
      setActiveSessionId(created.sessionId);
    } catch (err) {
      setNotice((err as Error)?.message || 'Could not create Wooden Puzzle lobby.');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleReady = async (nextReady: boolean) => {
    if (!activeSessionId || busy) return;
    setBusy(true);
    try {
      const res = await setBrainPlayerReady({
        roomId,
        sessionId: activeSessionId,
        uid: myUid,
        ready: nextReady,
      });
      if (!res.ok) setNotice(res.reason || 'Could not update ready status.');
    } finally {
      setBusy(false);
    }
  };

  const handleChangeTeam = async (targetUid: string, nextTeam: BrainTeamId) => {
    if (!session || !activeSessionId || busy) return;
    setBusy(true);
    try {
      const res = await updateBrainTeams({
        roomId,
        sessionId: activeSessionId,
        hostUid: myUid,
        nextTeams: { ...session.teamAssignments, [targetUid]: nextTeam },
        expectedRevision: session.revision,
      });
      if (!res.ok) setNotice(res.reason || 'Could not swap teams.');
    } finally {
      setBusy(false);
    }
  };

  const handleInviteRoomMembers = async () => {
    if (!session || !activeSessionId || busy) return;
    const targets = roomMemberUids.filter((uid) => uid !== myUid && !session.playerUids.includes(uid));
    if (targets.length === 0) {
      setNotice('All room members are already in this lobby.');
      return;
    }
    setBusy(true);
    try {
      const res = await inviteFriendsToBrainSession({
        roomId,
        sessionId: activeSessionId,
        hostUid: myUid,
        hostName: usersMap[myUid]?.displayName || 'Player',
        roomName,
        targetUids: targets,
        expectedRevision: session.revision,
      });
      setNotice(res.ok ? `Invited ${targets.length} room member(s).` : res.reason || 'Invite failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleStartMatch = async () => {
    if (!session || !activeSessionId || busy) return;
    setBusy(true);
    setNotice('');
    try {
      const res = await startWoodenPuzzleSession({
        roomId,
        sessionId: activeSessionId,
        hostUid: myUid,
        expectedRevision: session.revision,
        options: {
          puzzleSize,
          categoryId,
          itemId,
          playStyle,
          timeLimitSec,
        },
      });
      if (!res.ok) {
        setNotice(res.reason || 'Could not start Wooden Puzzle.');
      }
    } catch (err) {
      setNotice((err as Error)?.message || 'Failed to start match.');
    } finally {
      setBusy(false);
    }
  };

  const handleSwapSlots = async (fromSlot: number, toSlot: number) => {
    if (!board || !activeSessionId || !session) return;
    actionSeqRef.current += 1;
    const actionId = buildDeterministicActionId({
      sessionId: activeSessionId,
      actorUid: myUid,
      roundIndex: 1,
      actionSeq: board.revision * 10 + actionSeqRef.current,
      actionKey: 'wp_swap',
    });

    try {
      const res = await submitWoodenPuzzleMove({
        roomId,
        sessionId: activeSessionId,
        actorUid: myUid,
        fromSlot,
        toSlot,
        expectedBoardRevision: board.revision,
        actionId,
      });
      if (!res.ok) {
        playWoodInvalid(soundMuted);
        setNotice(
          res.conflict
            ? 'Board synced with another player — try your move again.'
            : res.reason || 'Move rejected.',
        );
        return;
      }
      if ((res.lockedSlotIndices?.length || 0) > 0) {
        playWoodLock(soundMuted);
      } else if (!res.duplicate) {
        playWoodSwap(soundMuted);
      }
    } catch {
      playWoodInvalid(soundMuted);
      setNotice('Network hiccup — waiting for live board sync.');
    }
  };

  const handleLeave = async () => {
    if (!activeSessionId || !session) {
      onExit();
      return;
    }
    setBusy(true);
    try {
      await leaveBrainGameSession({
        roomId,
        sessionId: activeSessionId,
        uid: myUid,
        expectedRevision: session.revision,
      });
    } catch {
      // Allow exiting view cleanly even if already removed
    } finally {
      setBusy(false);
      onExit();
    }
  };

  const handlePlayAgain = () => {
    victoryPlayedRef.current = false;
    autoCompleteSentRef.current = false;
    expirySentRef.current = false;
    setActiveSessionId(null);
  };

  const callBar = onToggleCallMute && onToggleCallVideo && onLeaveCall && (
    <CallOverlayBar
      participants={callParticipants}
      usersMap={usersMap}
      myUid={myUid}
      isMuted={isCallMuted}
      isVideoOn={isCallVideoOn}
      localStream={localCallStream}
      remoteStreams={remoteCallStreams}
      micNotice={micNotice}
      onJoinVoice={onJoinCall ? () => onJoinCall({ video: false }) : undefined}
      onJoinVideo={onJoinCall ? () => onJoinCall({ video: true }) : undefined}
      onToggleMute={onToggleCallMute}
      onToggleVideo={onToggleCallVideo}
      onLeave={onLeaveCall}
      showCircularVideo
    />
  );

  // 1. Setup View (Create New Wooden Puzzle Lobby)
  if (!activeSessionId) {
    const modeChoice =
      mode === '1v1' ? '1v1' : mode === '2v2' ? '2v2' : maxPlayers === 3 ? '3p' : '4p';

    return (
      <div className="space-y-4">
        {callBar}
        <div className="zapp-card rounded-2xl p-4 sm:p-6 border border-[var(--zapp-border)] space-y-5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={onExit}
                aria-label="Back to Brain Games Hub"
                className="zapp-btn-secondary min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center shrink-0"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
              <div className="min-w-0">
                <h3 className="text-lg font-bold tracking-tight truncate">
                  Wooden Puzzle
                </h3>
                <p className="text-xs text-[var(--zapp-muted)]">
                  Configure board size, category, and player mode
                </p>
              </div>
            </div>
          </div>

          {notice && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-400/30 text-xs text-rose-600 dark:text-rose-300">
              {notice}
            </div>
          )}

          {/* Player Mode */}
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-[var(--zapp-muted)]">
              Multiplayer mode
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {(
                [
                  { id: '1v1', label: '1v1 Duel' },
                  { id: '3p', label: '3-Player Battle' },
                  { id: '4p', label: '4-Player Battle' },
                  { id: '2v2', label: '2v2 Team' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => handleModeSelect(opt.id)}
                  className={`min-h-[44px] px-3 rounded-xl text-xs font-semibold border transition-colors ${
                    modeChoice === opt.id
                      ? 'zapp-btn-primary border-transparent'
                      : 'zapp-btn-secondary border-[var(--zapp-border)]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Play Style */}
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-[var(--zapp-muted)]">
              Rule style
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setPlayStyle('speed_battle')}
                className={`min-h-[44px] px-3 rounded-xl text-xs font-semibold border transition-colors ${
                  playStyle === 'speed_battle'
                    ? 'zapp-btn-primary border-transparent'
                    : 'zapp-btn-secondary border-[var(--zapp-border)]'
                }`}
              >
                Live Race (Simultaneous)
              </button>
              <button
                type="button"
                onClick={() => setPlayStyle('turn_based')}
                className={`min-h-[44px] px-3 rounded-xl text-xs font-semibold border transition-colors ${
                  playStyle === 'turn_based'
                    ? 'zapp-btn-primary border-transparent'
                    : 'zapp-btn-secondary border-[var(--zapp-border)]'
                }`}
              >
                Turn-Based (Alternating)
              </button>
            </div>
          </div>

          {/* Board Size */}
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-[var(--zapp-muted)]">
              Piece count
            </label>
            <div className="grid grid-cols-3 gap-2">
              {WOODEN_PUZZLE_SIZE_LIST.map((sz) => {
                const dims = getWoodenPuzzleDims(sz);
                return (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => setPuzzleSize(sz)}
                    className={`min-h-[44px] px-3 rounded-xl text-xs font-semibold border transition-colors ${
                      puzzleSize === sz
                        ? 'zapp-btn-primary border-transparent'
                        : 'zapp-btn-secondary border-[var(--zapp-border)]'
                    }`}
                  >
                    {sz} pcs · {dims.cols}×{dims.rows}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Category */}
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-[var(--zapp-muted)]">
              Puzzle category
            </label>
            <div className="flex flex-wrap gap-2">
              {WOODEN_PUZZLE_CATEGORIES.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setCategoryId(cat.id)}
                  className={`min-h-[40px] px-3.5 rounded-xl text-xs font-semibold border transition-colors ${
                    categoryId === cat.id
                      ? 'border-[#c69546] bg-[#c69546]/15 text-[var(--zapp-text)]'
                      : 'border-[var(--zapp-border)] text-[var(--zapp-muted)] hover:text-[var(--zapp-text)]'
                  }`}
                >
                  {cat.shortLabel}
                </button>
              ))}
            </div>
          </div>

          {/* Artwork / Topic Picker */}
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-[var(--zapp-muted)]">
              Choose puzzle
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {categoryItems.map((item) => {
                const selected = item.id === itemId;
                const pic = item.categoryId === 'pictures' ? getWoodenPictureAsset(item.id) : null;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setItemId(item.id)}
                    className={`rounded-xl p-2 text-left border transition-colors ${
                      selected
                        ? 'border-[#c69546] bg-[#c69546]/12'
                        : 'border-[var(--zapp-border)] hover:bg-[var(--zapp-surface)]'
                    }`}
                  >
                    <div className="aspect-[5/4] rounded-lg overflow-hidden mb-2 bg-[#23140b]">
                      {pic ? (
                        <img
                          src={pic}
                          alt={item.title}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : item.categoryId === 'diagrams' ? (
                        <EducationalDiagramSvg itemId={item.id} />
                      ) : (
                        <div
                          className="w-full h-full flex items-center justify-center font-serif text-lg font-bold text-[#f7ead1]"
                          style={{ backgroundColor: item.accentHex }}
                        >
                          {item.categoryId === 'numbers'
                            ? '1 · 2 · 3'
                            : item.categoryId === 'alphabet'
                              ? 'A · B · C'
                              : '▲ ● ■'}
                        </div>
                      )}
                    </div>
                    <p className="text-xs font-semibold truncate">{item.title}</p>
                    <p className="text-[11px] text-[var(--zapp-muted)] truncate">
                      {item.subtitle}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="button"
            disabled={busy}
            onClick={() => void handleCreateLobby()}
            className="zapp-btn-primary w-full min-h-[48px] rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-50"
          >
            <Users className="w-4 h-4" />
            {busy ? 'Creating Lobby...' : 'Create Wooden Puzzle Lobby'}
          </button>
        </div>
      </div>
    );
  }

  // Loading state
  if (!session) {
    return (
      <div className="zapp-card rounded-2xl p-6 border border-[var(--zapp-border)] text-center space-y-2">
        <p className="text-sm font-semibold">Connecting to Wooden Puzzle session...</p>
        <button
          type="button"
          onClick={onExit}
          className="zapp-btn-secondary min-h-[44px] px-4 rounded-xl text-xs font-semibold"
        >
          Back to Room
        </button>
      </div>
    );
  }

  // 2. Results View
  if (board && (board.status === 'solved' || board.status === 'expired')) {
    return (
      <div className="space-y-4">
        {callBar}
        <WoodenPuzzleResults
          session={session}
          board={board}
          usersMap={usersMap}
          onPlayAgain={handlePlayAgain}
          onReturnToRoom={onExit}
        />
      </div>
    );
  }

  // 3. Lobby View (before match starts)
  if (!board || session.status === 'lobby' || session.status === 'ready') {
    const isHost = session.hostUid === myUid;
    return (
      <div className="space-y-4">
        {callBar}

        {/* Host board configuration summary inside lobby */}
        {isHost && (
          <div className="zapp-card rounded-2xl p-4 border border-[var(--zapp-border)] space-y-3">
            <p className="text-xs font-semibold text-[var(--zapp-muted)]">
              Match setup (locked when you start)
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
              <label className="space-y-1">
                <span className="text-[var(--zapp-muted)]">Size</span>
                <select
                  value={puzzleSize}
                  onChange={(e) => setPuzzleSize(Number(e.target.value) as WoodenPuzzleSize)}
                  className="zapp-input w-full min-h-[40px] rounded-xl px-2.5 text-xs"
                >
                  {WOODEN_PUZZLE_SIZE_LIST.map((sz) => (
                    <option key={sz} value={sz}>
                      {sz} pieces ({getWoodenPuzzleDims(sz).cols}×{getWoodenPuzzleDims(sz).rows})
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1">
                <span className="text-[var(--zapp-muted)]">Category</span>
                <select
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value as WoodenPuzzleCategoryId)}
                  className="zapp-input w-full min-h-[40px] rounded-xl px-2.5 text-xs"
                >
                  {WOODEN_PUZZLE_CATEGORIES.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1">
                <span className="text-[var(--zapp-muted)]">Style</span>
                <select
                  value={playStyle}
                  onChange={(e) => setPlayStyle(e.target.value as WoodenPuzzlePlayStyle)}
                  className="zapp-input w-full min-h-[40px] rounded-xl px-2.5 text-xs"
                >
                  <option value="speed_battle">Live Race</option>
                  <option value="turn_based">Turn-Based</option>
                </select>
              </label>
            </div>
          </div>
        )}

        <GameLobby
          session={session}
          playerStates={playerStates}
          usersMap={usersMap}
          myUid={myUid}
          onToggleReady={(r) => void handleToggleReady(r)}
          onChangeTeam={(uid, t) => void handleChangeTeam(uid, t)}
          onInviteFriends={() => void handleInviteRoomMembers()}
          onStartMatch={() => void handleStartMatch()}
          onLeave={() => void handleLeave()}
          busy={busy}
          notice={notice}
        />
      </div>
    );
  }

  // 4. Active Live Wooden Puzzle Match
  const timeLeftMs = Math.max(0, board.matchEndsAtMs - nowMs);
  const lowTime = timeLeftMs <= 20_000;
  const hasOfflinePlayer = playerStates.some((p) => !p.connected);

  return (
    <div className="space-y-3 sm:space-y-4">
      {callBar}

      {/* Compact Wooden Puzzle Match Header */}
      <div className="zapp-card rounded-2xl px-3.5 py-2.5 border border-[var(--zapp-border)] flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm font-bold truncate">
            Wooden Puzzle · {board.puzzleSize} pcs
          </p>
          <p className="text-[11px] text-[var(--zapp-muted)]">
            {board.playStyle === 'turn_based' ? 'Turn-Based' : 'Live Race'} ·{' '}
            {session.config.mode === 'ffa'
              ? `${session.playerUids.length}-Player Battle`
              : session.config.mode.toUpperCase()}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div
            className={`min-h-[40px] px-3 rounded-xl font-mono text-xs font-bold tabular-nums inline-flex items-center gap-1.5 border ${
              lowTime
                ? 'border-rose-400/50 bg-rose-500/12 text-rose-500 dark:text-rose-300'
                : 'border-[var(--zapp-border)] bg-[var(--zapp-surface)]'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            {formatClock(timeLeftMs)}
          </div>

          <button
            type="button"
            onClick={() => setSoundMuted((v) => !v)}
            aria-label={soundMuted ? 'Unmute wooden sounds' : 'Mute wooden sounds'}
            className="zapp-btn-secondary min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center"
          >
            {soundMuted ? (
              <VolumeX className="w-4 h-4 text-[var(--zapp-muted)]" />
            ) : (
              <Volume2 className="w-4 h-4 zapp-icon-accent" />
            )}
          </button>

          <button
            type="button"
            onClick={() => void handleLeave()}
            aria-label="Leave Wooden Puzzle"
            className="min-h-[44px] min-w-[44px] rounded-xl border border-rose-400/40 text-rose-500 dark:text-rose-400 hover:bg-rose-500/10 flex items-center justify-center"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>

      {hasOfflinePlayer && (
        <div className="flex items-center gap-1.5 text-xs text-amber-600 dark:text-amber-300 px-1">
          <WifiOff className="w-3.5 h-3.5 shrink-0" />
          <span>A player is reconnecting — board state remains synced.</span>
        </div>
      )}

      {notice && (
        <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-400/35 text-xs text-amber-700 dark:text-amber-300">
          {notice}
        </div>
      )}

      <WoodenPuzzleBoard
        board={board}
        myUid={myUid}
        myTeam={session.teamAssignments[myUid] || 'solo'}
        playerNames={playerNames}
        disabled={busy}
        onSwapSlots={(from, to) => void handleSwapSlots(from, to)}
        onSelectFeedback={() => playWoodTap(soundMuted)}
      />

      {/* Compact Player Progress Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        {session.playerUids.map((uid) => {
          const lockedCount = Object.values(board.lockedBySlot).filter(
            (owner) => owner === uid,
          ).length;
          const pct = Math.round((lockedCount / Math.max(1, board.puzzleSize)) * 100);
          const isTurn = board.playStyle === 'turn_based' && board.activeTurnUid === uid;
          const pUser = usersMap[uid];
          return (
            <div
              key={uid}
              className={`zapp-surface rounded-xl px-3 py-2.5 border text-xs transition-colors ${
                isTurn ? 'border-[#c69546] bg-[#c69546]/10' : 'border-[var(--zapp-border)]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <UserAvatar
                    photoUrl={pUser?.photoUrl}
                    name={pUser?.displayName || 'Player'}
                    size="xs"
                  />
                  <span className="font-semibold truncate">
                    {uid === myUid ? 'You' : pUser?.displayName?.split(' ')[0] || 'Player'}
                  </span>
                </div>
                <span className="font-mono tabular-nums text-[var(--zapp-muted)] shrink-0">
                  {lockedCount}
                </span>
              </div>
              <div className="h-1 rounded-full bg-[var(--zapp-border)] mt-2 overflow-hidden">
                <div
                  className="h-full bg-[#c69546] transition-all duration-200"
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
