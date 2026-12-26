import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Clock,
  Shuffle,
  SlidersHorizontal,
  Swords,
  Trophy,
  User,
  Users,
} from 'lucide-react';
import {
  GlassSurface,
  NeonPillButton,
  SegmentedPillTabs,
} from '../../../components/ui';
import { AppUser, JigsawDifficultyId, JigsawMultiplayerMode } from '../../../models/types';
import { jigsawAudio, JigsawStudioPreferences } from './jigsawAudio';
import { JigsawBoardCanvas } from './JigsawBoardCanvas';
import { JigsawCompletionModal } from './JigsawCompletionModal';
import {
  computeJigsawScore,
  createInitialPieces,
  createMatchSeed,
  formatJigsawTime,
  generatePuzzleBlueprint,
  JigsawPieceState,
  MAX_JIGSAW_HINTS,
} from './jigsawEngine';
import {
  getBuiltinThumbnailUrl,
  JIGSAW_NATURE_STUDIO_PHOTOS,
  JIGSAW_STUDIO_HERO_URL,
  renderPuzzleSourceToCanvas,
} from './jigsawImages';
import { JigsawLobbySetup, JigsawSetupSelection } from './JigsawLobbySetup';
import { JigsawStudioSettingsDrawer } from './JigsawStudioSettingsDrawer';

const SOLO_BEST_STORAGE_KEY = 'zapp_jigsaw_solo_best_v1';

interface SoloBestRecord {
  bestScore: number;
  bestTimeSec: number;
  completedCount: number;
}

function loadSoloBests(): Record<string, SoloBestRecord> {
  try {
    const raw = localStorage.getItem(SOLO_BEST_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, SoloBestRecord>) : {};
  } catch {
    return {};
  }
}

function saveSoloBest(difficulty: JigsawDifficultyId, score: number, timeSec: number) {
  try {
    const all = loadSoloBests();
    const prev = all[difficulty];
    all[difficulty] = {
      bestScore: Math.max(prev?.bestScore || 0, score),
      bestTimeSec: prev?.bestTimeSec ? Math.min(prev.bestTimeSec, timeSec) : timeSec,
      completedCount: (prev?.completedCount || 0) + 1,
    };
    localStorage.setItem(SOLO_BEST_STORAGE_KEY, JSON.stringify(all));
  } catch {
    // Ignore storage quota errors
  }
}

interface SoloActiveSession {
  difficulty: JigsawDifficultyId;
  imageId: string;
  imageTitle: string;
  customImageDataUrl: string;
  rotationEnabled: boolean;
  seed: number;
}

/**
 * Nature Puzzle Studio — Full-Screen Photorealistic Jigsaw Studio.
 * Simple, calm, unmistakable flow:
 * 1. Solo / Multiplayer
 * 2. Select Picture
 * 3. Difficulty
 * 4. Play -> starts immediately with fixed stable board.
 */
export const JigsawStandaloneView: React.FC<{
  currentUser: AppUser;
  busyAction: string | null;
  onBack: () => void;
  onLaunchMultiplayerRoom: (params: {
    mode: 'private' | 'quick_match';
    jigsawMode: JigsawMultiplayerMode;
    roomName: string;
  }) => void;
}> = ({ currentUser, busyAction, onBack, onLaunchMultiplayerRoom }) => {
  const [studioTab, setStudioTab] = useState<'solo' | 'multiplayer'>('solo');
  const [backdropUrl, setBackdropUrl] = useState<string>(
    () => getBuiltinThumbnailUrl(JIGSAW_NATURE_STUDIO_PHOTOS[0].id) || JIGSAW_STUDIO_HERO_URL,
  );
  const [soloSession, setSoloSession] = useState<SoloActiveSession | null>(null);
  const [sourceCanvas, setSourceCanvas] = useState<HTMLCanvasElement | null>(null);
  const [pieces, setPieces] = useState<JigsawPieceState[]>([]);
  const [hintsUsed, setHintsUsed] = useState(0);
  const [comboCount, setComboCount] = useState(0);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [paused, setPaused] = useState(false);
  const [completed, setCompleted] = useState(false);
  const [showResults, setShowResults] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [prefs, setPrefs] = useState<JigsawStudioPreferences>(() => jigsawAudio.getPreferences());

  useEffect(() => jigsawAudio.subscribePreferences(setPrefs), []);

  useEffect(() => {
    return () => {
      jigsawAudio.stopMusic();
    };
  }, []);

  const blueprint = useMemo(() => {
    if (!soloSession) return null;
    return generatePuzzleBlueprint(soloSession.difficulty, soloSession.seed);
  }, [soloSession?.difficulty, soloSession?.seed]);

  // Render high-resolution source photograph whenever solo session starts
  useEffect(() => {
    if (!soloSession) {
      setSourceCanvas(null);
      return;
    }
    let cancelled = false;
    void renderPuzzleSourceToCanvas({
      imageId: soloSession.imageId,
      customImageDataUrl: soloSession.customImageDataUrl,
      width: 1200,
      height: 900,
    }).then((c) => {
      if (!cancelled) setSourceCanvas(c);
    });
    return () => {
      cancelled = true;
    };
  }, [soloSession]);

  // Solo active timer
  useEffect(() => {
    if (!soloSession || paused || completed) return;
    const t = setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [soloSession, paused, completed]);

  const startSoloPuzzle = (sel: JigsawSetupSelection) => {
    const seed = createMatchSeed();
    const bp = generatePuzzleBlueprint(sel.difficulty, seed);
    const initial = createInitialPieces(bp, sel.rotationEnabled, seed);
    setSoloSession({
      difficulty: sel.difficulty,
      imageId: sel.imageId,
      imageTitle: sel.imageTitle,
      customImageDataUrl: sel.customImageDataUrl,
      rotationEnabled: sel.rotationEnabled,
      seed,
    });
    setPieces(initial);
    setHintsUsed(0);
    setComboCount(0);
    setElapsedSec(0);
    setPaused(false);
    setCompleted(false);
    setShowResults(false);
  };

  const handleRestartSolo = () => {
    if (!soloSession) return;
    startSoloPuzzle({
      mode: 'battle',
      difficulty: soloSession.difficulty,
      imageId: soloSession.imageId,
      imageTitle: soloSession.imageTitle,
      customImageDataUrl: soloSession.customImageDataUrl,
      rotationEnabled: soloSession.rotationEnabled,
    });
  };

  const handleDropSolo = useCallback(
    (result: {
      nextPieces: JigsawPieceState[];
      affectedPieces: JigsawPieceState[];
      newlyLockedIds: number[];
      mergedCount: number;
    }) => {
      if (!soloSession || !blueprint) return;
      const nextCombo =
        result.newlyLockedIds.length > 0 ? comboCount + result.newlyLockedIds.length : comboCount;
      if (result.newlyLockedIds.length > 0) {
        setComboCount(nextCombo);
      }

      const lockedCount = result.nextPieces.filter((p) => p.locked).length;
      if (lockedCount >= blueprint.totalPieces && !completed) {
        const finalScore = computeJigsawScore({
          placedCount: lockedCount,
          totalPieces: blueprint.totalPieces,
          difficulty: soloSession.difficulty,
          comboCount: nextCombo,
          hintsUsed,
          elapsedSec,
          completed: true,
        });
        saveSoloBest(soloSession.difficulty, finalScore, Math.max(1, elapsedSec));
        setCompleted(true);
        jigsawAudio.play('victory');
        window.setTimeout(() => setShowResults(true), 450);
      }
    },
    [soloSession, blueprint, comboCount, hintsUsed, elapsedSec, completed],
  );

  const handleUseHint = useCallback(() => {
    if (hintsUsed >= MAX_JIGSAW_HINTS) return false;
    setHintsUsed((h) => h + 1);
    return true;
  }, [hintsUsed]);

  const lockedCount = useMemo(() => pieces.filter((p) => p.locked).length, [pieces]);
  const liveScore = useMemo(() => {
    if (!soloSession || !blueprint) return 0;
    return computeJigsawScore({
      placedCount: lockedCount,
      totalPieces: blueprint.totalPieces,
      difficulty: soloSession.difficulty,
      comboCount,
      hintsUsed,
      elapsedSec,
      completed,
    });
  }, [soloSession, blueprint, lockedCount, comboCount, hintsUsed, elapsedSec, completed]);

  const completedImageUrl = useMemo(() => {
    if (!sourceCanvas) return '';
    try {
      return sourceCanvas.toDataURL('image/jpeg', 0.9);
    } catch {
      return '';
    }
  }, [sourceCanvas]);

  // Active Solo Gameplay View (Full-screen nature studio backdrop + stable board)
  if (soloSession && blueprint) {
    const pct = Math.min(100, Math.round((lockedCount / blueprint.totalPieces) * 100));
    return (
      <div className="relative min-h-[calc(100vh-4rem)] w-full overflow-hidden">
        <img
          src={backdropUrl || JIGSAW_STUDIO_HERO_URL}
          alt=""
          referrerPolicy="no-referrer"
          className="fixed inset-0 w-full h-full object-cover scale-105 opacity-25 pointer-events-none select-none"
        />
        <div className="fixed inset-0 bg-gradient-to-b from-[#04101d]/88 via-[#051828]/82 to-[#040d18]/94 pointer-events-none" />

        <div className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-4 pb-24 lg:pb-8 space-y-4">
          <div className="zapp-glass-elevated rounded-2xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3 text-white">
            <div className="flex items-center gap-3 min-w-0">
              <NeonPillButton
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setSoloSession(null)}
                leadingIcon={<ArrowLeft className="w-4 h-4" />}
                className="shrink-0"
              >
                Back
              </NeonPillButton>
              <h1 className="text-base sm:text-lg font-bold tracking-tight truncate zapp-title-glow">
                {soloSession.imageTitle}
              </h1>
            </div>

            <div className="flex items-center gap-3 text-xs font-bold tabular-nums">
              {prefs.showTimer && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/8 border border-white/12 px-3 py-1.5 text-slate-100">
                  <Clock className="w-3.5 h-3.5 text-cyan-300" />
                  {formatJigsawTime(elapsedSec)}
                </span>
              )}
              <span className="rounded-full bg-cyan-400/15 border border-cyan-300/35 px-3 py-1.5 text-cyan-200">
                {lockedCount}/{blueprint.totalPieces} ({pct}%)
              </span>
              {completed && (
                <NeonPillButton
                  type="button"
                  variant="primary"
                  size="sm"
                  onClick={() => setShowResults(true)}
                  leadingIcon={<Trophy className="w-3.5 h-3.5" />}
                >
                  Results
                </NeonPillButton>
              )}
            </div>
          </div>

          <JigsawBoardCanvas
            blueprint={blueprint}
            sourceCanvas={sourceCanvas}
            pieces={pieces}
            currentUid={currentUser.uid}
            rotationEnabled={soloSession.rotationEnabled}
            paused={paused}
            completed={completed}
            hintsUsed={hintsUsed}
            comboCount={comboCount}
            canRestart
            onPiecesChange={setPieces}
            onDropGroup={handleDropSolo}
            onUseHint={handleUseHint}
            onTogglePause={() => setPaused((p) => !p)}
            onRestart={handleRestartSolo}
          />
        </div>

        {showResults && (
          <JigsawCompletionModal
            mode="single"
            imageTitle={soloSession.imageTitle}
            completedImageUrl={completedImageUrl}
            totalPieces={blueprint.totalPieces}
            elapsedSec={elapsedSec}
            hintsUsed={hintsUsed}
            soloScore={liveScore}
            currentUid={currentUser.uid}
            canPlayAgain
            onPlayAgain={handleRestartSolo}
            onConfigureNew={() => {
              setShowResults(false);
              setSoloSession(null);
            }}
            onClose={() => setShowResults(false)}
          />
        )}
      </div>
    );
  }

  // Main Nature Puzzle Studio Lobby (Full-Screen Photorealistic Backdrop + 5 Core Controls Only)
  return (
    <div className="relative min-h-[calc(100vh-4rem)] w-full overflow-hidden">
      {/* Full-Screen Authentic Nature Photograph Backdrop */}
      <img
        src={backdropUrl || JIGSAW_STUDIO_HERO_URL}
        alt="Nature Puzzle Studio backdrop"
        referrerPolicy="no-referrer"
        className="fixed inset-0 w-full h-full object-cover transition-opacity duration-500 pointer-events-none select-none"
      />
      <div className="fixed inset-0 bg-gradient-to-b from-[#04101d]/74 via-[#051828]/68 to-[#040d18]/92 pointer-events-none" />

      <div className="relative z-10 max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-5 pb-24 lg:pb-10 space-y-6">
        {/* Clean Minimal Studio Top Bar */}
        <div className="flex items-center justify-between gap-4">
          <NeonPillButton
            type="button"
            variant="secondary"
            size="sm"
            onClick={onBack}
            leadingIcon={<ArrowLeft className="w-4 h-4" />}
          >
            Back
          </NeonPillButton>

          <NeonPillButton
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => setShowSettings(true)}
            leadingIcon={<SlidersHorizontal className="w-4 h-4 text-cyan-300" />}
          >
            Settings
          </NeonPillButton>
        </div>

        {/* Studio Title & Clean Solo / Multiplayer Switch */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <h1 className="text-3xl sm:text-4xl font-black tracking-tight text-white font-display zapp-title-glow">
            Nature Puzzle Studio
          </h1>

          <SegmentedPillTabs
            ariaLabel="Puzzle studio mode"
            value={studioTab}
            onChange={(next) => {
              jigsawAudio.play('ui_click');
              setStudioTab(next);
            }}
            items={[
              { id: 'solo', label: 'Solo', icon: <User className="w-4 h-4" /> },
              { id: 'multiplayer', label: 'Multiplayer', icon: <Users className="w-4 h-4" /> },
            ]}
          />
        </div>

        {/* Main Translucent Studio Panel */}
        <GlassSurface variant="elevated" radius="3xl" padding="lg" featured className="shadow-2xl">
          {studioTab === 'solo' ? (
            <JigsawLobbySetup
              showModePicker={false}
              forMultiplayer={false}
              startLabel="Play"
              onSelectPreviewUrl={setBackdropUrl}
              onStart={startSoloPuzzle}
            />
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 py-2">
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => {
                  jigsawAudio.play('ui_click');
                  onLaunchMultiplayerRoom({
                    mode: 'private',
                    jigsawMode: 'battle',
                    roomName: `${currentUser.displayName.split(' ')[0]}'s Nature Battle`,
                  });
                }}
                className="group rounded-2xl zapp-glass border border-white/15 hover:border-cyan-300/60 hover:shadow-[0_0_24px_rgba(34,211,238,0.18)] p-6 text-left space-y-3 transition-all disabled:opacity-50"
              >
                <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-cyan-400/25 to-teal-500/20 border border-cyan-300/35 text-cyan-200 flex items-center justify-center shadow-[0_0_18px_rgba(34,211,238,0.2)]">
                  <Swords className="w-6 h-6" />
                </div>
                <h2 className="text-lg font-extrabold text-white">Friend Battle</h2>
                <span className="text-xs font-bold text-cyan-300 inline-block group-hover:translate-x-0.5 transition-transform">
                  Create Private Room →
                </span>
              </button>

              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => {
                  jigsawAudio.play('ui_click');
                  onLaunchMultiplayerRoom({
                    mode: 'private',
                    jigsawMode: 'coop',
                    roomName: `${currentUser.displayName.split(' ')[0]}'s Co-op Puzzle`,
                  });
                }}
                className="group rounded-2xl zapp-glass border border-white/15 hover:border-sky-300/60 hover:shadow-[0_0_24px_rgba(56,189,248,0.18)] p-6 text-left space-y-3 transition-all disabled:opacity-50"
              >
                <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-sky-400/25 to-cyan-500/20 border border-sky-300/35 text-sky-200 flex items-center justify-center shadow-[0_0_18px_rgba(56,189,248,0.2)]">
                  <Users className="w-6 h-6" />
                </div>
                <h2 className="text-lg font-extrabold text-white">Co-op Puzzle</h2>
                <span className="text-xs font-bold text-sky-300 inline-block group-hover:translate-x-0.5 transition-transform">
                  Shared Board Room →
                </span>
              </button>

              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => {
                  jigsawAudio.play('ui_click');
                  onLaunchMultiplayerRoom({
                    mode: 'quick_match',
                    jigsawMode: 'battle',
                    roomName: 'Nature Online Battle',
                  });
                }}
                className="group rounded-2xl zapp-glass border border-white/15 hover:border-amber-300/60 hover:shadow-[0_0_24px_rgba(251,191,36,0.18)] p-6 text-left space-y-3 transition-all disabled:opacity-50"
              >
                <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-amber-400/25 to-orange-500/20 border border-amber-300/35 text-amber-200 flex items-center justify-center shadow-[0_0_18px_rgba(251,191,36,0.2)]">
                  <Shuffle className="w-6 h-6" />
                </div>
                <h2 className="text-lg font-extrabold text-white">Online Battle</h2>
                <span className="text-xs font-bold text-amber-300 inline-block group-hover:translate-x-0.5 transition-transform">
                  Quick Match →
                </span>
              </button>
            </div>
          )}
        </GlassSurface>
      </div>

      <JigsawStudioSettingsDrawer open={showSettings} onClose={() => setShowSettings(false)} />
    </div>
  );
};
