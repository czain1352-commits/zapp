import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  Eye,
  HelpCircle,
  Layers,
  Lightbulb,
  RotateCcw,
  Send,
  Shuffle,
  Swords,
  Tag,
  Trophy,
  Type,
  Users,
  Volume2,
  VolumeX,
  XCircle,
} from 'lucide-react';
import { AppUser, PictureRevealMultiplayerMode } from '../../../models/types';
import {
  getPictureRevealCategory,
  getPictureRevealItem,
} from './pictureRevealCatalog';
import {
  buildFirstLetterHint,
  computePictureRevealPoints,
  getMultipleChoiceOptions,
  getPictureRevealDifficulty,
  isGuessCorrect,
  PICTURE_REVEAL_HINT_COSTS,
  pickEliminatedOptionIndexes,
  pickHelpfulUnrevealedTile,
  PictureRevealHintType,
  selectRoundItemIds,
} from './pictureRevealEngine';
import { PictureRevealBoard, playPictureRevealSfx } from './PictureRevealBoard';
import {
  PictureRevealLobbySetup,
  PictureRevealSetupSelection,
} from './PictureRevealLobbySetup';
import { PictureRevealResultsModal } from './PictureRevealResultsModal';

const SOLO_BEST_STORAGE_KEY = 'zapp_picture_reveal_best_v1';

function loadSoloBest(): number {
  try {
    const raw = window.localStorage.getItem(SOLO_BEST_STORAGE_KEY);
    const num = raw ? Number(raw) : 0;
    return Number.isFinite(num) && num > 0 ? Math.floor(num) : 0;
  } catch {
    return 0;
  }
}

function saveSoloBest(score: number): void {
  try {
    window.localStorage.setItem(SOLO_BEST_STORAGE_KEY, String(Math.floor(score)));
  } catch {
    // Ignore storage quota issues
  }
}

interface SoloGuessLog {
  text: string;
  correct: boolean;
  points: number;
}

interface SoloRunState {
  seed: number;
  setup: PictureRevealSetupSelection;
  roundItemIds: string[];
  roundIndex: number;
  revealedTiles: number[];
  attemptsRemaining: number;
  hintsUsed: number;
  hintCategoryShown: boolean;
  hintFirstLetterShown: boolean;
  eliminatedOptionIndexes: number[];
  score: number;
  correctCount: number;
  totalTilesRevealed: number;
  roundStartedAtMs: number;
  status: 'playing' | 'round_summary' | 'completed';
  lastOutcome: 'none' | 'guessed' | 'exhausted';
  lastPoints: number;
  guesses: SoloGuessLog[];
  isNewBest: boolean;
}

export const PictureRevealStandaloneView: React.FC<{
  currentUser: AppUser;
  busyAction: string | null;
  onBack: () => void;
  onLaunchMultiplayerRoom: (params: {
    mode: 'private' | 'quick_match';
    pictureRevealMode: PictureRevealMultiplayerMode;
    roomName: string;
  }) => void;
}> = ({ currentUser, busyAction, onBack, onLaunchMultiplayerRoom }) => {
  const [setup, setSetup] = useState<PictureRevealSetupSelection>({
    mode: 'battle',
    difficulty: 'normal',
    categoryFilter: 'all',
    multipleChoice: true,
  });
  const [soloRun, setSoloRun] = useState<SoloRunState | null>(null);
  const [bestScore, setBestScore] = useState<number>(() => loadSoloBest());
  const [guessInput, setGuessInput] = useState('');
  const [feedback, setFeedback] = useState<{ kind: 'info' | 'error' | 'success'; text: string } | null>(
    null,
  );
  const [muted, setMuted] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [showResults, setShowResults] = useState(false);

  useEffect(() => {
    if (!soloRun || soloRun.status !== 'playing') return;
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 500);
    return () => window.clearInterval(id);
  }, [soloRun?.status, soloRun?.roundIndex]);

  const startSoloGame = (override?: PictureRevealSetupSelection) => {
    const cfg = override || setup;
    const diff = getPictureRevealDifficulty(cfg.difficulty);
    const seed = Math.max(1, Math.floor(Math.random() * 2_000_000_000));
    const roundItemIds = selectRoundItemIds({
      categoryFilter: cfg.categoryFilter,
      difficulty: diff.id,
      roundCount: diff.roundCount,
      seed,
    });
    setSoloRun({
      seed,
      setup: cfg,
      roundItemIds,
      roundIndex: 0,
      revealedTiles: [],
      attemptsRemaining: diff.maxAttempts,
      hintsUsed: 0,
      hintCategoryShown: false,
      hintFirstLetterShown: false,
      eliminatedOptionIndexes: [],
      score: 0,
      correctCount: 0,
      totalTilesRevealed: 0,
      roundStartedAtMs: Date.now(),
      status: 'playing',
      lastOutcome: 'none',
      lastPoints: 0,
      guesses: [],
      isNewBest: false,
    });
    setGuessInput('');
    setFeedback(null);
    setShowResults(false);
  };

  const diff = useMemo(
    () => getPictureRevealDifficulty(soloRun?.setup.difficulty || setup.difficulty),
    [soloRun?.setup.difficulty, setup.difficulty],
  );

  const currentItem = useMemo(() => {
    if (!soloRun) return null;
    const id = soloRun.roundItemIds[soloRun.roundIndex];
    return id ? getPictureRevealItem(id) : null;
  }, [soloRun]);

  const currentCategory = useMemo(
    () => (currentItem ? getPictureRevealCategory(currentItem.categoryId) : undefined),
    [currentItem],
  );

  const choiceOptions = useMemo(() => {
    if (!soloRun || !currentItem || !soloRun.setup.multipleChoice) return [];
    return getMultipleChoiceOptions(currentItem, `solo_${soloRun.seed}_${soloRun.roundIndex}`);
  }, [soloRun?.seed, soloRun?.roundIndex, soloRun?.setup.multipleChoice, currentItem]);

  const potentialPoints = useMemo(() => {
    if (!soloRun) return 0;
    const elapsedSec = Math.max(1, Math.floor((nowMs - soloRun.roundStartedAtMs) / 1000));
    return computePictureRevealPoints({
      difficulty: soloRun.setup.difficulty,
      totalTiles: diff.totalTiles,
      revealedCount: soloRun.revealedTiles.length,
      attemptsRemaining: soloRun.attemptsRemaining,
      responseSec: elapsedSec,
      hintsUsed: soloRun.hintsUsed,
    });
  }, [soloRun, diff.totalTiles, nowMs]);

  const elapsedRoundSec = soloRun
    ? Math.max(0, Math.floor((nowMs - soloRun.roundStartedAtMs) / 1000))
    : 0;

  const handleSoloRevealTile = (tileIndex: number) => {
    if (!soloRun || soloRun.status !== 'playing') return;
    if (soloRun.revealedTiles.includes(tileIndex)) return;
    playPictureRevealSfx('tile', muted);
    setSoloRun((prev) =>
      prev
        ? {
            ...prev,
            revealedTiles: [...prev.revealedTiles, tileIndex],
            totalTilesRevealed: prev.totalTilesRevealed + 1,
          }
        : prev,
    );
  };

  const handleSoloHint = (hintType: PictureRevealHintType) => {
    if (!soloRun || soloRun.status !== 'playing' || !currentItem) return;
    if (soloRun.hintsUsed >= diff.maxHints) return;

    if (hintType === 'reveal_tile') {
      const picked = pickHelpfulUnrevealedTile(diff.gridCols, diff.gridRows, soloRun.revealedTiles);
      if (picked === null) return;
      playPictureRevealSfx('hint', muted);
      setSoloRun((prev) =>
        prev
          ? {
              ...prev,
              hintsUsed: prev.hintsUsed + 1,
              revealedTiles: [...prev.revealedTiles, picked],
              totalTilesRevealed: prev.totalTilesRevealed + 1,
            }
          : prev,
      );
    } else if (hintType === 'show_category' && !soloRun.hintCategoryShown) {
      playPictureRevealSfx('hint', muted);
      setSoloRun((prev) =>
        prev ? { ...prev, hintsUsed: prev.hintsUsed + 1, hintCategoryShown: true } : prev,
      );
    } else if (hintType === 'first_letter' && !soloRun.hintFirstLetterShown) {
      playPictureRevealSfx('hint', muted);
      setSoloRun((prev) =>
        prev ? { ...prev, hintsUsed: prev.hintsUsed + 1, hintFirstLetterShown: true } : prev,
      );
    } else if (
      hintType === 'remove_options' &&
      soloRun.setup.multipleChoice &&
      soloRun.eliminatedOptionIndexes.length < 2
    ) {
      const nextElim = pickEliminatedOptionIndexes(
        choiceOptions,
        currentItem.answer,
        soloRun.eliminatedOptionIndexes,
      );
      playPictureRevealSfx('hint', muted);
      setSoloRun((prev) =>
        prev
          ? { ...prev, hintsUsed: prev.hintsUsed + 1, eliminatedOptionIndexes: nextElim }
          : prev,
      );
    }
  };

  const handleSoloGuess = (rawText: string) => {
    const trimmed = rawText.trim();
    if (!trimmed || !soloRun || soloRun.status !== 'playing' || !currentItem) return;

    const correct = isGuessCorrect(trimmed, currentItem);
    const isLastRound = soloRun.roundIndex + 1 >= soloRun.roundItemIds.length;
    const allTiles = Array.from({ length: diff.totalTiles }, (_, i) => i);

    if (correct) {
      const responseSec = Math.max(1, Math.floor((Date.now() - soloRun.roundStartedAtMs) / 1000));
      const pts = computePictureRevealPoints({
        difficulty: soloRun.setup.difficulty,
        totalTiles: diff.totalTiles,
        revealedCount: soloRun.revealedTiles.length,
        attemptsRemaining: soloRun.attemptsRemaining,
        responseSec,
        hintsUsed: soloRun.hintsUsed,
      });
      const nextScore = soloRun.score + pts;
      const newBest = isLastRound && nextScore > bestScore;
      if (newBest) {
        setBestScore(nextScore);
        saveSoloBest(nextScore);
      }
      playPictureRevealSfx(isLastRound ? 'win' : 'correct', muted);
      setFeedback({ kind: 'success', text: `Correct! +${pts.toLocaleString()} pts` });
      setGuessInput('');
      setSoloRun((prev) =>
        prev
          ? {
              ...prev,
              score: nextScore,
              correctCount: prev.correctCount + 1,
              revealedTiles: allTiles,
              status: isLastRound ? 'completed' : 'round_summary',
              lastOutcome: 'guessed',
              lastPoints: pts,
              guesses: [{ text: trimmed, correct: true, points: pts }, ...prev.guesses],
              isNewBest: newBest,
            }
          : prev,
      );
      if (isLastRound) setShowResults(true);
    } else {
      playPictureRevealSfx('wrong', muted);
      const nextAttempts = Math.max(0, soloRun.attemptsRemaining - 1);
      const nextScore = Math.max(0, soloRun.score - diff.wrongGuessPenalty);
      const exhausted = nextAttempts <= 0;
      const newBest = exhausted && isLastRound && nextScore > bestScore;
      if (newBest) {
        setBestScore(nextScore);
        saveSoloBest(nextScore);
      }
      setGuessInput('');
      setFeedback({
        kind: 'info',
        text: exhausted
          ? `Out of attempts! The answer was "${currentItem.answer}".`
          : `"${trimmed}" wasn't right (-${diff.wrongGuessPenalty} pts).`,
      });
      setSoloRun((prev) =>
        prev
          ? {
              ...prev,
              score: nextScore,
              attemptsRemaining: nextAttempts,
              revealedTiles: exhausted ? allTiles : prev.revealedTiles,
              status: exhausted ? (isLastRound ? 'completed' : 'round_summary') : 'playing',
              lastOutcome: exhausted ? 'exhausted' : 'none',
              lastPoints: 0,
              guesses: [{ text: trimmed, correct: false, points: 0 }, ...prev.guesses],
              isNewBest: newBest,
            }
          : prev,
      );
      if (exhausted && isLastRound) setShowResults(true);
    }
  };

  const handleSoloNextRound = () => {
    if (!soloRun) return;
    const nextIdx = soloRun.roundIndex + 1;
    if (nextIdx >= soloRun.roundItemIds.length) {
      setShowResults(true);
      return;
    }
    setFeedback(null);
    setGuessInput('');
    setSoloRun((prev) =>
      prev
        ? {
            ...prev,
            roundIndex: nextIdx,
            revealedTiles: [],
            attemptsRemaining: diff.maxAttempts,
            hintsUsed: 0,
            hintCategoryShown: false,
            hintFirstLetterShown: false,
            eliminatedOptionIndexes: [],
            roundStartedAtMs: Date.now(),
            status: 'playing',
            lastOutcome: 'none',
            lastPoints: 0,
            guesses: [],
          }
        : prev,
    );
  };

  // Mode Hub & Solo Setup Screen
  if (!soloRun) {
    return (
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-24 md:pb-10 space-y-6 zapp-enter">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--zapp-muted)] hover:text-[var(--zapp-text)]"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Challenge Games</span>
          </button>
          {bestScore > 0 && (
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--zapp-accent)] tabular-nums">
              <Trophy className="w-3.5 h-3.5 text-amber-400" />
              Solo Best: {bestScore.toLocaleString()} pts
            </span>
          )}
        </div>

        {/* Hero & Multiplayer Quick Launchers */}
        <section className="zapp-card rounded-2xl border p-6 space-y-5">
          <div className="space-y-1.5">
            <p className="text-xs font-semibold text-[var(--zapp-muted)]">
              Challenge Games · Real-Time Multiplayer &amp; Voice Ready
            </p>
            <h1 className="text-2xl sm:text-3xl font-extrabold font-display tracking-tight">
              Picture Reveal Challenge
            </h1>
            <p className="text-sm text-[var(--zapp-muted)] max-w-2xl leading-relaxed">
              Uncover a hidden picture tile by tile and guess what it represents using as few tiles as possible. Compete head-to-head with a Zapp friend, team up cooperatively with live voice chat, or sharpen your skills solo.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
            <button
              type="button"
              disabled={Boolean(busyAction)}
              onClick={() =>
                onLaunchMultiplayerRoom({
                  mode: 'private',
                  pictureRevealMode: 'battle',
                  roomName: `${currentUser.displayName}'s Picture Battle`,
                })
              }
              className="rounded-2xl border border-[var(--zapp-border)] p-4 text-left hover:border-amber-400/60 hover:-translate-y-0.5 transition-all disabled:opacity-50"
            >
              <div className="flex items-center justify-between gap-2">
                <Swords className="w-5 h-5 text-amber-400" />
                <span className="text-[11px] font-semibold text-[var(--zapp-accent)]">
                  Private Room
                </span>
              </div>
              <p className="text-sm font-extrabold font-display mt-3">Friend Battle</p>
              <p className="text-xs text-[var(--zapp-muted)] mt-1 leading-relaxed">
                Invite a Zapp friend to take turns revealing tiles and compete for the highest verified score.
              </p>
            </button>

            <button
              type="button"
              disabled={Boolean(busyAction)}
              onClick={() =>
                onLaunchMultiplayerRoom({
                  mode: 'private',
                  pictureRevealMode: 'coop',
                  roomName: `${currentUser.displayName}'s Co-op Reveal`,
                })
              }
              className="rounded-2xl border border-[var(--zapp-border)] p-4 text-left hover:border-emerald-400/60 hover:-translate-y-0.5 transition-all disabled:opacity-50"
            >
              <div className="flex items-center justify-between gap-2">
                <Users className="w-5 h-5 text-emerald-400" />
                <span className="text-[11px] font-semibold text-[var(--zapp-accent)]">
                  Shared Board
                </span>
              </div>
              <p className="text-sm font-extrabold font-display mt-3">Cooperative Mode</p>
              <p className="text-xs text-[var(--zapp-muted)] mt-1 leading-relaxed">
                Team up on one synchronized picture, talk through clues over voice chat, and earn team points.
              </p>
            </button>

            <button
              type="button"
              disabled={Boolean(busyAction)}
              onClick={() =>
                onLaunchMultiplayerRoom({
                  mode: 'quick_match',
                  pictureRevealMode: 'battle',
                  roomName: 'Picture Reveal Quick Match',
                })
              }
              className="rounded-2xl border border-[var(--zapp-border)] p-4 text-left hover:border-sky-400/60 hover:-translate-y-0.5 transition-all disabled:opacity-50"
            >
              <div className="flex items-center justify-between gap-2">
                <Shuffle className="w-5 h-5 text-sky-400" />
                <span className="text-[11px] font-semibold text-[var(--zapp-accent)]">
                  Online Match
                </span>
              </div>
              <p className="text-sm font-extrabold font-display mt-3">Quick Match</p>
              <p className="text-xs text-[var(--zapp-muted)] mt-1 leading-relaxed">
                Jump into an open online Picture Reveal room with another Zapp player right away.
              </p>
            </button>
          </div>
        </section>

        {/* Single Player Setup Card */}
        <section className="zapp-card rounded-2xl border p-6 space-y-5">
          <div>
            <h2 className="text-lg font-extrabold font-display tracking-tight">
              Single Player Challenge
            </h2>
            <p className="text-xs text-[var(--zapp-muted)] mt-0.5">
              Customize your grid difficulty, image category, and guessing style, then start instantly.
            </p>
          </div>

          <PictureRevealLobbySetup
            value={setup}
            onChange={setSetup}
            onStart={() => startSoloGame()}
            showMultiplayerMode={false}
            startLabel="Start Single Player"
          />
        </section>
      </div>
    );
  }

  // Active Single Player Gameplay
  const hintsRemaining = Math.max(0, diff.maxHints - soloRun.hintsUsed);
  const canUseHint = soloRun.status === 'playing' && hintsRemaining > 0;

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-24 md:pb-10 space-y-5 zapp-enter">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setSoloRun(null)}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--zapp-muted)] hover:text-[var(--zapp-text)]"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Mode Hub</span>
        </button>

        <div className="flex flex-wrap items-center gap-4 text-xs tabular-nums">
          <span>
            Round <strong>{soloRun.roundIndex + 1}</strong> / {soloRun.roundItemIds.length}
          </span>
          <span>
            Score:{' '}
            <strong className="text-[var(--zapp-accent)]">
              {soloRun.score.toLocaleString()} pts
            </strong>
          </span>
          <span>
            Attempts: <strong>{soloRun.attemptsRemaining}</strong>
          </span>
          <span className="inline-flex items-center gap-1 text-[var(--zapp-muted)]">
            <Clock className="w-3.5 h-3.5" />
            {elapsedRoundSec}s
          </span>
          <button
            type="button"
            onClick={() => setMuted((m) => !m)}
            aria-label={muted ? 'Unmute sounds' : 'Mute sounds'}
            className="zapp-btn-secondary h-8 w-8 rounded-xl inline-flex items-center justify-center"
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={() => startSoloGame(soloRun.setup)}
            className="zapp-btn-secondary h-8 px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Restart</span>
          </button>
        </div>
      </div>

      {/* Round Summary Banner */}
      {soloRun.status === 'round_summary' && currentItem && (
        <div className="zapp-card rounded-2xl border border-amber-400/40 bg-amber-500/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs font-semibold text-amber-300">
              {soloRun.lastOutcome === 'guessed'
                ? `Solved! +${soloRun.lastPoints.toLocaleString()} points earned`
                : 'Out of attempts this round'}
            </p>
            <h2 className="text-lg font-extrabold font-display">
              Answer: {currentItem.answer}
            </h2>
            <p className="text-xs text-[var(--zapp-muted)]">
              {currentCategory?.label} · {currentItem.clue}
            </p>
          </div>
          <button
            type="button"
            onClick={handleSoloNextRound}
            className="zapp-btn-primary h-10 px-5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 shrink-0"
          >
            <span>Next Picture</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Main Split Solo Board */}
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.45fr)_minmax(290px,1fr)] gap-5 items-start">
        <div className="zapp-card rounded-2xl border p-4 sm:p-5 space-y-4">
          {currentItem && (
            <PictureRevealBoard
              itemId={currentItem.id}
              gridCols={diff.gridCols}
              gridRows={diff.gridRows}
              revealedTiles={soloRun.revealedTiles}
              canReveal={soloRun.status === 'playing'}
              fullyRevealed={soloRun.status !== 'playing'}
              onRevealTile={handleSoloRevealTile}
            />
          )}

          {/* Active Hint Clues */}
          {currentItem && (soloRun.hintCategoryShown || soloRun.hintFirstLetterShown) && (
            <div className="rounded-xl border border-[var(--zapp-border)] bg-black/5 dark:bg-white/5 px-3.5 py-2.5 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs">
              {soloRun.hintCategoryShown && (
                <span className="inline-flex items-center gap-1.5">
                  <Tag className="w-3.5 h-3.5 text-amber-400" />
                  <span className="text-[var(--zapp-muted)]">Category:</span>
                  <strong>{currentCategory?.label}</strong>
                </span>
              )}
              {soloRun.hintFirstLetterShown && (
                <span className="inline-flex items-center gap-1.5">
                  <Type className="w-3.5 h-3.5 text-sky-400" />
                  <span className="text-[var(--zapp-muted)]">Pattern:</span>
                  <strong className="font-mono tracking-wider">
                    {buildFirstLetterHint(currentItem.answer)}
                  </strong>
                </span>
              )}
            </div>
          )}

          {/* Hints Bar */}
          {soloRun.status === 'playing' && (
            <div className="space-y-2 pt-1">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold inline-flex items-center gap-1.5">
                  <Lightbulb className="w-3.5 h-3.5 text-amber-400" />
                  <span>Hints</span>
                </span>
                <span className="text-[var(--zapp-muted)] tabular-nums">
                  {hintsRemaining} / {diff.maxHints} remaining · Worth +{potentialPoints.toLocaleString()} pts now
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <button
                  type="button"
                  disabled={!canUseHint || soloRun.revealedTiles.length >= diff.totalTiles}
                  onClick={() => handleSoloHint('reveal_tile')}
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
                  disabled={!canUseHint || soloRun.hintCategoryShown}
                  onClick={() => handleSoloHint('show_category')}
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
                  disabled={!canUseHint || soloRun.hintFirstLetterShown}
                  onClick={() => handleSoloHint('first_letter')}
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
                    !canUseHint ||
                    !soloRun.setup.multipleChoice ||
                    soloRun.eliminatedOptionIndexes.length >= 2
                  }
                  onClick={() => handleSoloHint('remove_options')}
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

        {/* Right Guessing & History Card */}
        <div className="space-y-4">
          {soloRun.status === 'playing' && (
            <div className="zapp-card rounded-2xl border p-4 space-y-3">
              <h3 className="text-sm font-bold">What is in the picture?</h3>

              {soloRun.setup.multipleChoice && choiceOptions.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {choiceOptions.map((opt, idx) => {
                    const eliminated = soloRun.eliminatedOptionIndexes.includes(idx);
                    return (
                      <button
                        key={opt}
                        type="button"
                        disabled={eliminated}
                        onClick={() => handleSoloGuess(opt)}
                        className={`px-3 py-2.5 rounded-xl border text-xs font-semibold text-left transition-all ${
                          eliminated
                            ? 'border-[var(--zapp-border)] opacity-30 line-through cursor-not-allowed'
                            : 'border-[var(--zapp-border)] hover:border-[var(--zapp-primary)] hover:bg-[var(--zapp-primary)]/10'
                        }`}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>
              )}

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleSoloGuess(guessInput);
                }}
                className="flex items-center gap-2"
              >
                <input
                  type="text"
                  value={guessInput}
                  onChange={(e) => setGuessInput(e.target.value)}
                  placeholder="Type your guess..."
                  maxLength={80}
                  className="zapp-input flex-1 h-10 px-3.5 rounded-xl text-xs sm:text-sm"
                />
                <button
                  type="submit"
                  disabled={!guessInput.trim()}
                  className="zapp-btn-primary h-10 px-4 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-45 shrink-0"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Guess</span>
                </button>
              </form>

              {feedback && (
                <p
                  className={`text-xs font-medium ${
                    feedback.kind === 'success'
                      ? 'text-emerald-400'
                      : feedback.kind === 'error'
                        ? 'text-rose-400'
                        : 'text-[var(--zapp-muted)]'
                  }`}
                >
                  {feedback.text}
                </p>
              )}
            </div>
          )}

          {soloRun.status === 'completed' && !showResults && (
            <div className="zapp-card rounded-2xl border p-4 flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-bold">Challenge Complete!</p>
                <p className="text-xs text-[var(--zapp-muted)] tabular-nums">
                  Final Score: {soloRun.score.toLocaleString()} pts
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowResults(true)}
                className="zapp-btn-primary h-9 px-4 rounded-xl text-xs font-bold"
              >
                View Summary
              </button>
            </div>
          )}

          {/* Round Guesses Log */}
          <div className="zapp-card rounded-2xl border p-4 space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--zapp-muted)]">
              Your Guesses This Round
            </h3>
            {soloRun.guesses.length === 0 ? (
              <p className="text-xs text-[var(--zapp-muted)]">
                Tap any numbered tile to start revealing the hidden artwork.
              </p>
            ) : (
              <div className="space-y-1.5">
                {soloRun.guesses.map((g, idx) => (
                  <div
                    key={`${g.text}_${idx}`}
                    className="flex items-center justify-between text-xs py-1 border-b border-[var(--zapp-border)]/60 last:border-b-0"
                  >
                    <span className="inline-flex items-center gap-1.5 truncate">
                      {g.correct ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      ) : (
                        <XCircle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                      )}
                      <span className="truncate">{g.text}</span>
                    </span>
                    {g.correct && (
                      <span className="font-bold text-emerald-400 tabular-nums shrink-0">
                        +{g.points}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Solo Completion Summary Modal */}
      {showResults && (
        <PictureRevealResultsModal
          mode="solo"
          difficultyLabel={diff.label}
          roundCount={soloRun.roundItemIds.length}
          teamScore={soloRun.score}
          isNewPersonalBest={soloRun.isNewBest}
          entries={[
            {
              uid: currentUser.uid,
              displayName: currentUser.displayName,
              photoUrl: currentUser.photoUrl,
              score: soloRun.score,
              correctCount: soloRun.correctCount,
              tilesRevealed: soloRun.totalTilesRevealed,
              isCurrentUser: true,
            },
          ]}
          onPlayAgain={() => startSoloGame(soloRun.setup)}
          onChangeSettings={() => {
            setShowResults(false);
            setSoloRun(null);
          }}
          onClose={() => setShowResults(false)}
        />
      )}
    </div>
  );
};
