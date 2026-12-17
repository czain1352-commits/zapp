import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Eye,
  HelpCircle,
  Layers,
  Lightbulb,
  RotateCcw,
  Send,
  SkipForward,
  Sparkles,
  Swords,
  Tag,
  Trophy,
  Type,
  Users,
  Volume2,
  VolumeX,
  XCircle,
} from 'lucide-react';
import { UserAvatar } from '../../../components/UserAvatar';
import {
  PictureRevealGuessDoc,
  PictureRevealMatchDoc,
  PictureRevealMultiplayerMode,
} from '../../../models/types';
import {
  advanceBattleTurn,
  advanceToNextPictureRound,
  applyPictureRevealHint,
  revealPictureTile,
  startPictureRevealMatch,
  submitPictureRevealGuess,
  subscribePictureRevealGuesses,
  subscribePictureRevealMatch,
} from '../../../services/pictureRevealService';
import { GamingSessionComponentProps } from '../gameRegistry';
import {
  getPictureRevealCategory,
  getPictureRevealItem,
} from './pictureRevealCatalog';
import {
  buildFirstLetterHint,
  computePictureRevealPoints,
  getMultipleChoiceOptions,
  getPictureRevealDifficulty,
  PICTURE_REVEAL_HINT_COSTS,
  PictureRevealHintType,
  rankPictureRevealPlayers,
} from './pictureRevealEngine';
import { PictureRevealBoard, playPictureRevealSfx } from './PictureRevealBoard';
import {
  PictureRevealLobbySetup,
  PictureRevealSetupSelection,
} from './PictureRevealLobbySetup';
import {
  PictureRevealResultEntry,
  PictureRevealResultsModal,
} from './PictureRevealResultsModal';

/**
 * Live synchronized multiplayer Picture Reveal Challenge session embedded inside
 * GamingRoomView (shares Step 1's friend invites, private/quick-match rooms, and
 * isolated WebRTC voice chat automatically).
 */
export const PictureRevealMultiplayerSession: React.FC<GamingSessionComponentProps> = ({
  room,
  players,
  roomState,
  currentUser,
  isHost,
  onSyncState,
}) => {
  const preferredMode: PictureRevealMultiplayerMode = useMemo(() => {
    try {
      const parsed = roomState?.payloadJson ? JSON.parse(roomState.payloadJson) : null;
      if (parsed?.preferredPictureRevealMode === 'coop') return 'coop';
    } catch {
      // ignore malformed payloadJson
    }
    return 'battle';
  }, [roomState?.payloadJson]);

  const [match, setMatch] = useState<PictureRevealMatchDoc | null>(null);
  const [guesses, setGuesses] = useState<PictureRevealGuessDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [showSetup, setShowSetup] = useState(false);
  const [setup, setSetup] = useState<PictureRevealSetupSelection>({
    mode: preferredMode,
    difficulty: 'normal',
    categoryFilter: 'all',
    multipleChoice: true,
  });

  const [guessInput, setGuessInput] = useState('');
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ kind: 'info' | 'error' | 'success'; text: string } | null>(
    null,
  );
  const [muted, setMuted] = useState(false);
  const [resultsDismissedForMatchId, setResultsDismissedForMatchId] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [roundCountdown, setRoundCountdown] = useState(4);

  const timeoutTriggeredKeyRef = useRef<string>('');
  const prevStatusRef = useRef<string>('');

  // Sync preferred mode from room creation payload once
  useEffect(() => {
    setSetup((prev) => ({ ...prev, mode: preferredMode }));
  }, [preferredMode]);

  // Subscribe to real-time match state and bounded guess log
  useEffect(() => {
    setLoading(true);
    const unsubMatch = subscribePictureRevealMatch(
      room.id,
      (docData) => {
        setMatch(docData);
        setLoading(false);
      },
      (err) => {
        setFeedback({ kind: 'error', text: err.message || 'Unable to sync match state.' });
        setLoading(false);
      },
    );
    const unsubGuesses = subscribePictureRevealGuesses(room.id, setGuesses);
    return () => {
      unsubMatch();
      unsubGuesses();
    };
  }, [room.id]);

  // 1-second tick for turn countdown timer while playing
  useEffect(() => {
    if (!match || match.status !== 'playing') return;
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 500);
    return () => window.clearInterval(id);
  }, [match?.status, match?.matchId, match?.roundIndex, match?.turnStartedAtMs]);

  // Play celebratory audio when a round or match completes
  useEffect(() => {
    if (!match) return;
    if (prevStatusRef.current === 'playing' && match.status === 'completed') {
      playPictureRevealSfx('win', muted);
    } else if (
      prevStatusRef.current === 'playing' &&
      match.status === 'round_summary' &&
      match.lastRoundOutcome === 'guessed'
    ) {
      playPictureRevealSfx('correct', muted);
    }
    prevStatusRef.current = match.status;
  }, [match?.status, match?.lastRoundOutcome, muted]);

  const diff = useMemo(
    () => getPictureRevealDifficulty(match?.difficulty || setup.difficulty),
    [match?.difficulty, setup.difficulty],
  );

  const currentItem = useMemo(() => {
    if (!match) return null;
    const itemId = match.roundItemIds[match.roundIndex];
    return itemId ? getPictureRevealItem(itemId) : null;
  }, [match]);

  const currentCategory = useMemo(
    () => (currentItem ? getPictureRevealCategory(currentItem.categoryId) : undefined),
    [currentItem],
  );

  const choiceOptions = useMemo(() => {
    if (!match || !currentItem || !match.multipleChoice) return [];
    return getMultipleChoiceOptions(currentItem, `${match.matchId}_${match.roundIndex}`);
  }, [match?.matchId, match?.roundIndex, match?.multipleChoice, currentItem]);

  const playerProfileMap = useMemo(() => {
    const map: Record<string, { displayName: string; photoUrl?: string }> = {};
    players.forEach((p) => {
      map[p.uid] = { displayName: p.displayName, photoUrl: p.photoUrl };
    });
    map[currentUser.uid] = {
      displayName: currentUser.displayName,
      photoUrl: currentUser.photoUrl,
    };
    return map;
  }, [players, currentUser]);

  const isMyTurn = Boolean(match && match.turnUid === currentUser.uid);
  const canRevealTile = Boolean(
    match &&
      match.status === 'playing' &&
      (match.mode === 'coop' || (isMyTurn && !match.turnHasRevealed)),
  );
  const canSubmitOrHint = Boolean(
    match && match.status === 'playing' && (match.mode === 'coop' || isMyTurn),
  );

  // Turn countdown calculation (Battle mode)
  const turnSecondsLeft = useMemo(() => {
    if (!match || match.status !== 'playing' || match.mode !== 'battle') return diff.turnSeconds;
    const elapsed = Math.floor(Math.max(0, nowMs - (match.turnStartedAtMs || nowMs)) / 1000);
    return Math.max(0, diff.turnSeconds - elapsed);
  }, [match, diff.turnSeconds, nowMs]);

  // Disconnect / idle safety: auto-advance Battle turn when countdown expires
  useEffect(() => {
    if (!match || match.status !== 'playing' || match.mode !== 'battle') return;
    if (match.turnOrder.length < 2) return;
    if (turnSecondsLeft > 0) return;

    const triggerKey = `${match.matchId}:${match.roundIndex}:${match.revision}`;
    if (timeoutTriggeredKeyRef.current === triggerKey) return;
    // Active player fires immediately; host/others fire after a short 1.5s stagger to prevent duplicate writes
    const staggerMs = isMyTurn ? 200 : isHost ? 1400 : 2500;
    const timer = window.setTimeout(() => {
      if (timeoutTriggeredKeyRef.current === triggerKey) return;
      timeoutTriggeredKeyRef.current = triggerKey;
      void advanceBattleTurn({
        roomId: room.id,
        myUid: currentUser.uid,
        myName: currentUser.displayName,
        isTimeout: true,
      });
    }, staggerMs);

    return () => window.clearTimeout(timer);
  }, [
    match?.matchId,
    match?.roundIndex,
    match?.revision,
    match?.status,
    match?.mode,
    match?.turnOrder.length,
    turnSecondsLeft,
    isMyTurn,
    isHost,
    room.id,
    currentUser.uid,
    currentUser.displayName,
  ]);

  // Automatic 4-second progression from `round_summary` to next round
  useEffect(() => {
    if (!match || match.status !== 'round_summary') {
      setRoundCountdown(4);
      return;
    }
    setRoundCountdown(4);
    const interval = window.setInterval(() => {
      setRoundCountdown((prev) => Math.max(0, prev - 1));
    }, 1000);
    const autoNext = window.setTimeout(
      () => {
        void advanceToNextPictureRound({
          roomId: room.id,
          myUid: currentUser.uid,
        });
      },
      isHost ? 4000 : 5200,
    );
    return () => {
      window.clearInterval(interval);
      window.clearTimeout(autoNext);
    };
  }, [match?.status, match?.roundIndex, match?.matchId, isHost, room.id, currentUser.uid]);

  const currentRoundGuesses = useMemo(() => {
    if (!match) return [];
    return guesses.filter(
      (g) => g.matchId === match.matchId && g.roundIndex === match.roundIndex,
    );
  }, [guesses, match?.matchId, match?.roundIndex]);

  const rankedStandings = useMemo(() => {
    if (!match) return [];
    const uids = Array.from(new Set([...match.turnOrder, ...Object.keys(match.playerScores || {})]));
    return rankPictureRevealPlayers({
      playerUids: uids,
      playerScores: match.playerScores || {},
      playerCorrectCount: match.playerCorrectCount || {},
      playerTilesRevealed: match.playerTilesRevealed || {},
    });
  }, [match]);

  const potentialPointsNow = useMemo(() => {
    if (!match) return 0;
    const elapsedSec = Math.max(1, Math.floor((nowMs - (match.roundStartedAtMs || nowMs)) / 1000));
    return computePictureRevealPoints({
      difficulty: match.difficulty,
      totalTiles: match.totalTiles,
      revealedCount: match.revealedTiles.length,
      attemptsRemaining: match.attemptsRemaining,
      responseSec: elapsedSec,
      hintsUsed: match.hintsUsed,
    });
  }, [match, nowMs]);

  const handleStartMatch = async (overrideSetup?: PictureRevealSetupSelection) => {
    const activeCfg = overrideSetup || setup;
    setBusyAction('start');
    setFeedback(null);
    try {
      await startPictureRevealMatch({
        room,
        hostUid: currentUser.uid,
        existingMatch: match,
        config: activeCfg,
      });
      await onSyncState({
        phase: 'in_progress',
        payload: {
          preferredPictureRevealMode: activeCfg.mode,
          difficulty: activeCfg.difficulty,
          categoryFilter: activeCfg.categoryFilter,
        },
      });
      setShowSetup(false);
      setResultsDismissedForMatchId(null);
      setGuessInput('');
    } catch (err) {
      setFeedback({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Unable to start Picture Reveal match.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleRevealTile = async (tileIndex: number) => {
    if (!canRevealTile || busyAction) return;
    setBusyAction(`tile:${tileIndex}`);
    setFeedback(null);
    playPictureRevealSfx('tile', muted);
    const res = await revealPictureTile({
      roomId: room.id,
      myUid: currentUser.uid,
      myName: currentUser.displayName,
      tileIndex,
    });
    if (!res.ok && res.reason) {
      setFeedback({ kind: 'error', text: res.reason });
    }
    setBusyAction(null);
  };

  const handleUseHint = async (hintType: PictureRevealHintType) => {
    if (!canSubmitOrHint || busyAction) return;
    setBusyAction(`hint:${hintType}`);
    setFeedback(null);
    const res = await applyPictureRevealHint({
      roomId: room.id,
      myUid: currentUser.uid,
      myName: currentUser.displayName,
      hintType,
    });
    if (res.ok) {
      playPictureRevealSfx('hint', muted);
    } else if (res.reason) {
      setFeedback({ kind: 'error', text: res.reason });
    }
    setBusyAction(null);
  };

  const handleSubmitGuess = async (rawText: string) => {
    const trimmed = rawText.trim();
    if (!trimmed || !canSubmitOrHint || busyAction) return;
    setBusyAction('guess');
    setFeedback(null);
    const res = await submitPictureRevealGuess({
      roomId: room.id,
      myUid: currentUser.uid,
      myName: currentUser.displayName,
      guessText: trimmed,
    });
    if (!res.ok) {
      setFeedback({ kind: 'error', text: res.reason || 'Could not submit guess.' });
    } else if (res.correct) {
      playPictureRevealSfx('correct', muted);
      setGuessInput('');
      setFeedback({
        kind: 'success',
        text: `Spot on! +${res.pointsAwarded || 0} verified points awarded.`,
      });
    } else {
      playPictureRevealSfx('wrong', muted);
      setGuessInput('');
      setFeedback({ kind: 'info', text: `"${trimmed}" wasn't it — keep looking!` });
    }
    setBusyAction(null);
  };

  const handlePassTurn = async () => {
    if (!match || !isMyTurn || match.mode !== 'battle' || busyAction) return;
    setBusyAction('pass');
    await advanceBattleTurn({
      roomId: room.id,
      myUid: currentUser.uid,
      myName: currentUser.displayName,
      isTimeout: false,
    });
    setBusyAction(null);
  };

  const handleNextRoundNow = async () => {
    if (busyAction) return;
    setBusyAction('next_round');
    await advanceToNextPictureRound({
      roomId: room.id,
      myUid: currentUser.uid,
    });
    setBusyAction(null);
  };

  if (loading) {
    return (
      <div className="py-10 text-center text-sm text-[var(--zapp-muted)]">
        Connecting to Picture Reveal Challenge...
      </div>
    );
  }

  // Lobby / Setup View (before first match or when host reconfigures)
  if (!match || (isHost && showSetup)) {
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-extrabold font-display tracking-tight">
              Picture Reveal Challenge
            </h2>
            <p className="text-xs text-[var(--zapp-muted)] mt-0.5">
              Uncover tiles one by one and identify the hidden image before anyone else.
            </p>
          </div>
          {match && showSetup && (
            <button
              type="button"
              onClick={() => setShowSetup(false)}
              className="zapp-btn-secondary h-9 px-3.5 rounded-xl text-xs font-semibold"
            >
              Back to Match
            </button>
          )}
        </div>

        {isHost ? (
          <PictureRevealLobbySetup
            value={setup}
            onChange={setSetup}
            onStart={() => void handleStartMatch()}
            showMultiplayerMode
            memberCount={players.length || room.members.length}
            busy={busyAction === 'start'}
            startLabel={
              setup.mode === 'coop' ? 'Start Co-op Challenge' : 'Start Friend Battle'
            }
          />
        ) : (
          <div className="rounded-2xl border border-[var(--zapp-border)] p-8 text-center space-y-3">
            <Sparkles className="w-8 h-8 zapp-icon-accent mx-auto" />
            <p className="text-sm font-bold">Waiting for the room host to start the match</p>
            <p className="text-xs text-[var(--zapp-muted)] max-w-md mx-auto">
              Once started, the hidden image, tile grid, turns, guesses, and scores synchronize live across every player in this room.
            </p>
          </div>
        )}
      </div>
    );
  }

  const activeTurnName =
    playerProfileMap[match.turnUid]?.displayName ||
    (match.turnUid === currentUser.uid ? currentUser.displayName : 'Player');

  const hintsRemaining = Math.max(0, diff.maxHints - match.hintsUsed);
  const canUseAnyHint = canSubmitOrHint && hintsRemaining > 0 && !busyAction;

  const resultEntries: PictureRevealResultEntry[] = rankedStandings.map((s) => ({
    uid: s.uid,
    displayName: playerProfileMap[s.uid]?.displayName || 'Player',
    photoUrl: playerProfileMap[s.uid]?.photoUrl,
    score: s.score,
    correctCount: s.correctCount,
    tilesRevealed: s.tilesRevealed,
    isCurrentUser: s.uid === currentUser.uid,
  }));

  const showResultsModal =
    match.status === 'completed' && resultsDismissedForMatchId !== match.matchId;

  return (
    <div className="space-y-4">
      {/* Top Match Telemetry & Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[var(--zapp-border)]">
        <div className="space-y-0.5">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-semibold">
            <span className="inline-flex items-center gap-1.5 text-[var(--zapp-text)]">
              {match.mode === 'coop' ? (
                <Users className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <Swords className="w-3.5 h-3.5 text-amber-400" />
              )}
              {match.mode === 'coop' ? 'Cooperative Mode' : 'Competitive Battle'}
            </span>
            <span className="text-[var(--zapp-muted)]">·</span>
            <span className="tabular-nums text-[var(--zapp-text)]">
              Round {match.roundIndex + 1} / {match.roundCount}
            </span>
            <span className="text-[var(--zapp-muted)]">·</span>
            <span className="text-[var(--zapp-muted)]">{diff.label}</span>
          </div>
          <p className="text-xs text-[var(--zapp-muted)]">{match.lastActionLabel}</p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setMuted((m) => !m)}
            aria-label={muted ? 'Unmute game sound effects' : 'Mute game sound effects'}
            className="zapp-btn-secondary h-9 w-9 rounded-xl inline-flex items-center justify-center"
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
          {isHost && (
            <button
              type="button"
              onClick={() => setShowSetup(true)}
              className="zapp-btn-secondary h-9 px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>New Match</span>
            </button>
          )}
        </div>
      </div>

      {/* Turn / Co-op Status Banner */}
      {match.status === 'playing' && (
        <div
          className={`rounded-2xl border px-4 py-3 flex flex-wrap items-center justify-between gap-3 ${
            match.mode === 'coop'
              ? 'border-emerald-500/35 bg-emerald-500/10'
              : isMyTurn
                ? 'border-sky-500/45 bg-sky-500/10'
                : 'border-[var(--zapp-border)] bg-black/5 dark:bg-white/5'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            {match.mode === 'coop' ? (
              <Users className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : (
              <Sparkles
                className={`w-4 h-4 shrink-0 ${isMyTurn ? 'text-sky-400' : 'text-[var(--zapp-muted)]'}`}
              />
            )}
            <p className="text-xs sm:text-sm font-bold truncate">
              {match.mode === 'coop'
                ? 'Team Turn — Anyone can uncover a tile or submit a guess!'
                : isMyTurn
                  ? match.turnHasRevealed
                    ? 'Your Turn — Tile revealed! Submit a guess or pass turn.'
                    : 'Your Turn — Tap 1 covered tile to reveal, or guess right away!'
                  : `Waiting for ${activeTurnName}'s turn...`}
            </p>
          </div>

          <div className="flex items-center gap-4 text-xs tabular-nums shrink-0">
            <span className="text-[var(--zapp-muted)]">
              Attempts:{' '}
              <strong className="text-[var(--zapp-text)]">{match.attemptsRemaining}</strong>
            </span>
            <span className="text-[var(--zapp-muted)]">
              Potential:{' '}
              <strong className="text-[var(--zapp-accent)]">
                +{potentialPointsNow.toLocaleString()}
              </strong>
            </span>
            {match.mode === 'battle' && (
              <span
                className={`inline-flex items-center gap-1 font-bold ${
                  turnSecondsLeft <= 7 ? 'text-rose-400' : 'text-[var(--zapp-text)]'
                }`}
              >
                <Clock className="w-3.5 h-3.5" />
                {turnSecondsLeft}s
              </span>
            )}
          </div>
        </div>
      )}

      {/* Round Summary Banner (between rounds) */}
      {match.status === 'round_summary' && currentItem && (
        <div className="rounded-2xl border border-amber-400/40 bg-amber-500/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs font-semibold text-amber-300">
              {match.lastRoundOutcome === 'guessed'
                ? `${playerProfileMap[match.lastRoundWinnerUid]?.displayName || 'Player'} solved Round ${match.roundIndex + 1} (+${match.lastRoundPoints} pts)!`
                : `Round ${match.roundIndex + 1} ended — out of attempts`}
            </p>
            <h3 className="text-lg font-extrabold font-display">
              Answer: {currentItem.answer}
            </h3>
            <p className="text-xs text-[var(--zapp-muted)]">
              {currentCategory?.label} · {currentItem.clue}
            </p>
          </div>
          <button
            type="button"
            disabled={busyAction === 'next_round'}
            onClick={() => void handleNextRoundNow()}
            className="zapp-btn-primary h-10 px-4 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 shrink-0 tabular-nums"
          >
            <span>Next Round ({roundCountdown}s)</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Main Split Game Arena */}
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.45fr)_minmax(290px,1fr)] gap-5 items-start">
        {/* Left: Hidden Image Grid + Active Clues + 4 Hint Controls */}
        <div className="space-y-4">
          {currentItem && (
            <PictureRevealBoard
              itemId={currentItem.id}
              gridCols={match.gridCols}
              gridRows={match.gridRows}
              revealedTiles={match.revealedTiles}
              canReveal={canRevealTile}
              fullyRevealed={match.status !== 'playing'}
              busy={Boolean(busyAction)}
              revealBlockedLabel={
                match.mode === 'battle'
                  ? isMyTurn && match.turnHasRevealed
                    ? '1 tile revealed this turn — guess now or pass turn'
                    : `Waiting for ${activeTurnName} to play`
                  : undefined
              }
              onRevealTile={(idx) => void handleRevealTile(idx)}
            />
          )}

          {/* Revealed Hints Display */}
          {currentItem && (match.hintCategoryShown || match.hintFirstLetterShown) && (
            <div className="rounded-2xl border border-[var(--zapp-border)] bg-black/5 dark:bg-white/5 px-4 py-3 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs">
              {match.hintCategoryShown && (
                <span className="inline-flex items-center gap-1.5">
                  <Tag className="w-3.5 h-3.5 text-amber-400" />
                  <span className="text-[var(--zapp-muted)]">Category:</span>
                  <strong className="text-[var(--zapp-text)]">
                    {currentCategory?.label || currentItem.categoryId}
                  </strong>
                </span>
              )}
              {match.hintFirstLetterShown && (
                <span className="inline-flex items-center gap-1.5">
                  <Type className="w-3.5 h-3.5 text-sky-400" />
                  <span className="text-[var(--zapp-muted)]">Pattern:</span>
                  <strong className="font-mono tracking-wider text-[var(--zapp-text)]">
                    {buildFirstLetterHint(currentItem.answer)}
                  </strong>
                </span>
              )}
            </div>
          )}

          {/* 4 Limited Hints Bar */}
          {match.status === 'playing' && (
            <div className="rounded-2xl border border-[var(--zapp-border)] p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-bold inline-flex items-center gap-1.5">
                  <Lightbulb className="w-3.5 h-3.5 text-amber-400" />
                  <span>Hints</span>
                </span>
                <span className="text-[var(--zapp-muted)] tabular-nums">
                  {hintsRemaining} of {diff.maxHints} left this round
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <button
                  type="button"
                  disabled={!canUseAnyHint || match.revealedTiles.length >= match.totalTiles}
                  onClick={() => void handleUseHint('reveal_tile')}
                  className="zapp-btn-secondary px-2.5 py-2 rounded-xl text-[11px] font-semibold flex flex-col items-center gap-0.5 disabled:opacity-40"
                >
                  <span className="inline-flex items-center gap-1">
                    <Eye className="w-3.5 h-3.5 text-sky-400" />
                    Bonus Tile
                  </span>
                  <span className="text-[10px] text-[var(--zapp-muted)] tabular-nums">
                    -{PICTURE_REVEAL_HINT_COSTS.reveal_tile} pts
                  </span>
                </button>

                <button
                  type="button"
                  disabled={!canUseAnyHint || match.hintCategoryShown}
                  onClick={() => void handleUseHint('show_category')}
                  className="zapp-btn-secondary px-2.5 py-2 rounded-xl text-[11px] font-semibold flex flex-col items-center gap-0.5 disabled:opacity-40"
                >
                  <span className="inline-flex items-center gap-1">
                    <Tag className="w-3.5 h-3.5 text-amber-400" />
                    Category
                  </span>
                  <span className="text-[10px] text-[var(--zapp-muted)] tabular-nums">
                    -{PICTURE_REVEAL_HINT_COSTS.show_category} pts
                  </span>
                </button>

                <button
                  type="button"
                  disabled={!canUseAnyHint || match.hintFirstLetterShown}
                  onClick={() => void handleUseHint('first_letter')}
                  className="zapp-btn-secondary px-2.5 py-2 rounded-xl text-[11px] font-semibold flex flex-col items-center gap-0.5 disabled:opacity-40"
                >
                  <span className="inline-flex items-center gap-1">
                    <HelpCircle className="w-3.5 h-3.5 text-indigo-400" />
                    First Letter
                  </span>
                  <span className="text-[10px] text-[var(--zapp-muted)] tabular-nums">
                    -{PICTURE_REVEAL_HINT_COSTS.first_letter} pts
                  </span>
                </button>

                <button
                  type="button"
                  disabled={
                    !canUseAnyHint ||
                    !match.multipleChoice ||
                    match.eliminatedOptionIndexes.length >= 2
                  }
                  onClick={() => void handleUseHint('remove_options')}
                  className="zapp-btn-secondary px-2.5 py-2 rounded-xl text-[11px] font-semibold flex flex-col items-center gap-0.5 disabled:opacity-40"
                >
                  <span className="inline-flex items-center gap-1">
                    <Layers className="w-3.5 h-3.5 text-emerald-400" />
                    50/50 Cut
                  </span>
                  <span className="text-[10px] text-[var(--zapp-muted)] tabular-nums">
                    -{PICTURE_REVEAL_HINT_COSTS.remove_options} pts
                  </span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Right: Guessing Controls + Live Scoreboard + Live Guess Log */}
        <div className="space-y-4">
          {/* Guess Submission Panel */}
          {match.status === 'playing' && (
            <div className="rounded-2xl border border-[var(--zapp-border)] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold">Submit Your Guess</h3>
                {match.mode === 'battle' && isMyTurn && match.turnHasRevealed && (
                  <button
                    type="button"
                    disabled={Boolean(busyAction)}
                    onClick={() => void handlePassTurn()}
                    className="text-xs font-semibold text-[var(--zapp-accent)] hover:underline inline-flex items-center gap-1 disabled:opacity-50"
                  >
                    <SkipForward className="w-3.5 h-3.5" />
                    <span>Pass Turn</span>
                  </button>
                )}
              </div>

              {/* Multiple Choice Buttons */}
              {match.multipleChoice && choiceOptions.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {choiceOptions.map((opt, idx) => {
                    const eliminated = match.eliminatedOptionIndexes.includes(idx);
                    return (
                      <button
                        key={opt}
                        type="button"
                        disabled={!canSubmitOrHint || eliminated || Boolean(busyAction)}
                        onClick={() => void handleSubmitGuess(opt)}
                        className={`px-3 py-2.5 rounded-xl border text-xs font-semibold text-left transition-all ${
                          eliminated
                            ? 'border-[var(--zapp-border)] opacity-30 line-through cursor-not-allowed'
                            : canSubmitOrHint
                              ? 'border-[var(--zapp-border)] hover:border-[var(--zapp-primary)] hover:bg-[var(--zapp-primary)]/10'
                              : 'border-[var(--zapp-border)] opacity-50 cursor-not-allowed'
                        }`}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Free-Text Guess Input */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleSubmitGuess(guessInput);
                }}
                className="flex items-center gap-2"
              >
                <input
                  type="text"
                  value={guessInput}
                  onChange={(e) => setGuessInput(e.target.value)}
                  disabled={!canSubmitOrHint || Boolean(busyAction)}
                  placeholder={
                    canSubmitOrHint
                      ? 'Type what the picture shows...'
                      : `Wait for ${activeTurnName}'s turn...`
                  }
                  maxLength={80}
                  className="zapp-input flex-1 h-10 px-3.5 rounded-xl text-xs sm:text-sm disabled:opacity-50"
                />
                <button
                  type="submit"
                  disabled={!canSubmitOrHint || !guessInput.trim() || Boolean(busyAction)}
                  className="zapp-btn-primary h-10 px-4 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-45 shrink-0"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Guess</span>
                </button>
              </form>

              {feedback && (
                <p
                  className={`text-xs font-medium ${
                    feedback.kind === 'error'
                      ? 'text-rose-400'
                      : feedback.kind === 'success'
                        ? 'text-emerald-400'
                        : 'text-[var(--zapp-muted)]'
                  }`}
                >
                  {feedback.text}
                </p>
              )}
            </div>
          )}

          {/* Completed quick-view bar when results modal was closed */}
          {match.status === 'completed' && !showResultsModal && (
            <div className="rounded-2xl border border-amber-400/40 bg-amber-500/10 p-4 flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-bold">Match Finished</p>
                <p className="text-xs text-[var(--zapp-muted)]">
                  View final verified scores or start a rematch.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setResultsDismissedForMatchId(null)}
                className="zapp-btn-primary h-9 px-3.5 rounded-xl text-xs font-bold"
              >
                View Results
              </button>
            </div>
          )}

          {/* Live Scoreboard */}
          <div className="rounded-2xl border border-[var(--zapp-border)] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold inline-flex items-center gap-1.5">
                <Trophy className="w-4 h-4 text-amber-400" />
                <span>{match.mode === 'coop' ? 'Team Scoreboard' : 'Live Standings'}</span>
              </h3>
              {match.mode === 'coop' && (
                <span className="text-xs font-extrabold tabular-nums text-emerald-400">
                  Team: {match.teamScore.toLocaleString()} pts
                </span>
              )}
            </div>

            <div className="space-y-2">
              {rankedStandings.map((entry, idx) => {
                const profile = playerProfileMap[entry.uid];
                const isTurnNow =
                  match.status === 'playing' &&
                  match.mode === 'battle' &&
                  match.turnUid === entry.uid;
                return (
                  <div
                    key={entry.uid}
                    className={`rounded-xl px-3 py-2 flex items-center justify-between gap-2 border transition-colors ${
                      isTurnNow
                        ? 'border-sky-500/50 bg-sky-500/10'
                        : 'border-transparent bg-black/5 dark:bg-white/5'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="text-[11px] font-bold text-[var(--zapp-muted)] tabular-nums w-4">
                        #{idx + 1}
                      </span>
                      <UserAvatar
                        photoUrl={profile?.photoUrl}
                        name={profile?.displayName || 'Player'}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-bold truncate">
                          {profile?.displayName || 'Player'}
                          {entry.uid === currentUser.uid ? ' (You)' : ''}
                        </p>
                        <p className="text-[11px] text-[var(--zapp-muted)] tabular-nums">
                          {entry.correctCount} solved · {entry.tilesRevealed} tiles
                        </p>
                      </div>
                    </div>
                    <span className="text-xs font-extrabold tabular-nums shrink-0">
                      {entry.score.toLocaleString()} pts
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Live Round Guess Feed */}
          <div className="rounded-2xl border border-[var(--zapp-border)] p-4 space-y-2.5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--zapp-muted)]">
              Round {match.roundIndex + 1} Guesses
            </h3>
            {currentRoundGuesses.length === 0 ? (
              <p className="text-xs text-[var(--zapp-muted)]">
                No guesses yet this round. Uncover a tile or take a shot!
              </p>
            ) : (
              <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1">
                {currentRoundGuesses.map((g) => (
                  <div
                    key={g.id || `${g.uid}_${g.guessText}`}
                    className="flex items-center justify-between gap-2 text-xs py-1 border-b border-[var(--zapp-border)]/60 last:border-b-0"
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      {g.isCorrect ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      ) : (
                        <XCircle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                      )}
                      <span className="font-semibold truncate">{g.displayName}:</span>
                      <span className="truncate text-[var(--zapp-muted)]">“{g.guessText}”</span>
                    </div>
                    {g.isCorrect && (
                      <span className="text-emerald-400 font-bold tabular-nums shrink-0">
                        +{g.pointsAwarded}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Match Results Modal */}
      {showResultsModal && (
        <PictureRevealResultsModal
          mode={match.mode}
          difficultyLabel={diff.label}
          roundCount={match.roundCount}
          teamScore={match.teamScore}
          entries={resultEntries}
          canRestart={isHost}
          restartBusy={busyAction === 'start'}
          onPlayAgain={
            isHost
              ? () =>
                  void handleStartMatch({
                    mode: match.mode,
                    difficulty: match.difficulty,
                    categoryFilter: match.categoryFilter,
                    multipleChoice: match.multipleChoice,
                  })
              : undefined
          }
          onChangeSettings={
            isHost
              ? () => {
                  setResultsDismissedForMatchId(match.matchId);
                  setShowSetup(true);
                }
              : undefined
          }
          onClose={() => setResultsDismissedForMatchId(match.matchId)}
        />
      )}
    </div>
  );
};
