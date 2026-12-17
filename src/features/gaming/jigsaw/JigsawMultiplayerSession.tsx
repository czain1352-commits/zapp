import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Clock,
  Crown,
  Headphones,
  Mic,
  MicOff,
  Pause,
  PhoneOff,
  Play,
  RefreshCw,
  Settings2,
  Trophy,
  UserPlus,
  Users,
} from 'lucide-react';
import { UserAvatar } from '../../../components/UserAvatar';
import {
  GamingRoomPlayer,
  JigsawCoopPieceDoc,
  JigsawMatchDoc,
  JigsawMultiplayerMode,
  JigsawPlayerProgressDoc,
} from '../../../models/types';
import {
  acquireCoopPiecesHold,
  clearJigsawLocalBackup,
  finalizeJigsawMatchCompletion,
  loadJigsawLocalBackup,
  saveJigsawLocalBackup,
  startJigsawMultiplayerMatch,
  subscribeJigsawCoopBoard,
  subscribeJigsawMatch,
  subscribeJigsawProgress,
  syncCoopPiecesBatch,
  syncMyJigsawProgress,
  updateJigsawMatchStatus,
} from '../../../services/jigsawService';
import type { GamingSessionComponentProps } from '../gameRegistry';
import { jigsawAudio, JigsawStudioPreferences } from './jigsawAudio';
import { JigsawBoardCanvas } from './JigsawBoardCanvas';
import { JigsawCompletionModal, JigsawCompletionPlayerInfo } from './JigsawCompletionModal';
import {
  computeCoopContributions,
  computeJigsawScore,
  createInitialPieces,
  formatJigsawTime,
  generatePuzzleBlueprint,
  JigsawPieceState,
  MAX_JIGSAW_HINTS,
  normalizeRotation,
  rankBattlePlayers,
} from './jigsawEngine';
import { renderPuzzleSourceToCanvas } from './jigsawImages';
import { JigsawLobbySetup, JigsawSetupSelection } from './JigsawLobbySetup';

/**
 * Multiplayer Nature Puzzle Studio Session (Battle & Co-op).
 * Reuses Step 1's shared Firebase rooms, invitations, presence, and WebRTC voice chat.
 */
export const JigsawMultiplayerSession: React.FC<GamingSessionComponentProps> = ({
  room,
  players,
  roomState,
  currentUser,
  isHost,
  voiceControls,
  onOpenInviteModal,
  onSyncState,
}) => {
  const [match, setMatch] = useState<JigsawMatchDoc | null>(null);
  const [loadingMatch, setLoadingMatch] = useState(true);
  const [progressEntries, setProgressEntries] = useState<JigsawPlayerProgressDoc[]>([]);
  const [coopDocs, setCoopDocs] = useState<JigsawCoopPieceDoc[]>([]);
  const [pieces, setPieces] = useState<JigsawPieceState[]>([]);
  const [sourceCanvas, setSourceCanvas] = useState<HTMLCanvasElement | null>(null);
  const [startingMatch, setStartingMatch] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [showHostSetup, setShowHostSetup] = useState(false);
  const [showResultsModal, setShowResultsModal] = useState(false);
  const [prefs, setPrefs] = useState<JigsawStudioPreferences>(() => jigsawAudio.getPreferences());

  const [hintsUsed, setHintsUsed] = useState(0);
  const [comboCount, setComboCount] = useState(0);
  const [elapsedSec, setElapsedSec] = useState(0);

  const activeMatchIdRef = useRef<string>('');
  const draggingGroupIdsRef = useRef<Set<number>>(new Set());
  const completionTriggeredRef = useRef<string>('');

  useEffect(() => jigsawAudio.subscribePreferences(setPrefs), []);

  useEffect(() => {
    return () => {
      jigsawAudio.stopMusic();
    };
  }, []);

  // Sync Voice Chat output volume from Studio Settings
  useEffect(() => {
    if (!voiceControls) return;
    voiceControls.onSetVoiceVolume(prefs.voiceMuted ? 0 : prefs.voiceVolume);
  }, [voiceControls, prefs.voiceMuted, prefs.voiceVolume, voiceControls?.snapshot.active]);

  const preferredMode: JigsawMultiplayerMode = useMemo(() => {
    try {
      const parsed = roomState?.payloadJson ? JSON.parse(roomState.payloadJson) : null;
      if (parsed?.preferredJigsawMode === 'coop') return 'coop';
    } catch {
      // ignore
    }
    return 'battle';
  }, [roomState?.payloadJson]);

  // Subscribe to match & player progress
  useEffect(() => {
    setLoadingMatch(true);
    const unsubMatch = subscribeJigsawMatch(
      room.id,
      (nextMatch) => {
        setMatch(nextMatch);
        setLoadingMatch(false);
      },
      (err) => {
        setActionError(err.message || 'Unable to sync puzzle match.');
        setLoadingMatch(false);
      },
    );
    const unsubProgress = subscribeJigsawProgress(room.id, setProgressEntries);
    return () => {
      unsubMatch();
      unsubProgress();
    };
  }, [room.id]);

  // Subscribe to shared board in Co-op mode
  useEffect(() => {
    if (!match || match.mode !== 'coop') {
      setCoopDocs([]);
      return;
    }
    return subscribeJigsawCoopBoard(room.id, setCoopDocs);
  }, [room.id, match?.mode]);

  const blueprint = useMemo(() => {
    if (!match) return null;
    return generatePuzzleBlueprint(match.difficulty, match.seed);
  }, [match?.difficulty, match?.seed]);

  useEffect(() => {
    if (!match) {
      setSourceCanvas(null);
      return;
    }
    let cancelled = false;
    void renderPuzzleSourceToCanvas({
      imageId: match.imageId,
      customImageDataUrl: match.customImageDataUrl,
      width: 1200,
      height: 900,
    })
      .then((canvas) => {
        if (!cancelled) setSourceCanvas(canvas);
      })
      .catch((err) => {
        if (!cancelled) {
          setActionError(err instanceof Error ? err.message : 'Unable to load puzzle picture.');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [match?.matchId, match?.imageId, match?.customImageDataUrl]);

  // Initialize local pieces cleanly when a new match starts
  useEffect(() => {
    if (!match || !blueprint) return;
    if (activeMatchIdRef.current === match.matchId) return;
    activeMatchIdRef.current = match.matchId;
    setShowHostSetup(false);
    setActionError(null);

    if (match.mode === 'battle') {
      const backup = loadJigsawLocalBackup(match.matchId, currentUser.uid);
      if (backup && backup.pieces.length === blueprint.totalPieces) {
        setPieces(backup.pieces);
        setHintsUsed(backup.hintsUsed);
        setComboCount(backup.comboCount);
      } else {
        const fresh = createInitialPieces(blueprint, match.rotationEnabled, match.seed);
        setPieces(fresh);
        setHintsUsed(0);
        setComboCount(0);
        if (match.hostUid !== currentUser.uid) {
          void syncMyJigsawProgress(room.id, currentUser.uid, {
            uid: currentUser.uid,
            matchId: match.matchId,
            placedPieceIds: [],
            placedCount: 0,
            comboCount: 0,
            hintsUsed: 0,
            score: 0,
            completed: false,
            completedAtMs: 0,
          });
        }
      }
    } else {
      const fresh = createInitialPieces(blueprint, match.rotationEnabled, match.seed);
      setPieces(fresh);
      setHintsUsed(0);
      setComboCount(0);
      if (match.hostUid !== currentUser.uid) {
        void syncMyJigsawProgress(room.id, currentUser.uid, {
          uid: currentUser.uid,
          matchId: match.matchId,
          placedPieceIds: [],
          placedCount: 0,
          comboCount: 0,
          hintsUsed: 0,
          score: 0,
          completed: false,
          completedAtMs: 0,
        });
      }
    }
  }, [match, blueprint, currentUser.uid, room.id]);

  // Merge remote Co-op piece updates smoothly
  useEffect(() => {
    if (!match || match.mode !== 'coop' || !blueprint || coopDocs.length === 0) return;
    const validDocs = coopDocs.filter(
      (d) => d.matchId === match.matchId && d.pieceIndex >= 0 && d.pieceIndex < blueprint.totalPieces,
    );
    if (validDocs.length === 0) return;

    const remoteByIndex = new Map<number, JigsawCoopPieceDoc>();
    for (const d of validDocs) {
      remoteByIndex.set(d.pieceIndex, d);
    }

    setPieces((prev) => {
      const base =
        prev.length === blueprint.totalPieces
          ? prev
          : createInitialPieces(blueprint, match.rotationEnabled, match.seed);

      return base.map((p) => {
        const remote = remoteByIndex.get(p.pieceIndex);
        if (!remote) return p;
        if (!remote.locked && draggingGroupIdsRef.current.has(p.pieceIndex)) {
          return p;
        }
        return {
          ...p,
          x: remote.x,
          y: remote.y,
          rotation: normalizeRotation(remote.rotation),
          groupId: remote.groupId,
          locked: remote.locked,
          placedByUid: remote.placedByUid,
          heldByUid: remote.heldByUid,
          heldExpiresAtMs: remote.heldExpiresAtMs,
          zIndex: remote.locked ? 0 : p.zIndex,
        };
      });
    });
  }, [coopDocs, match, blueprint]);

  useEffect(() => {
    if (match?.status === 'completed' && completionTriggeredRef.current !== match.matchId) {
      completionTriggeredRef.current = match.matchId;
      jigsawAudio.play('victory');
      setShowResultsModal(true);
    }
  }, [match?.status, match?.matchId]);

  useEffect(() => {
    if (!match || !match.startedAtMs) {
      setElapsedSec(0);
      return;
    }
    const computeSec = () => {
      if (match.status === 'completed' && match.endedAtMs >= match.startedAtMs) {
        return Math.max(1, Math.floor((match.endedAtMs - match.startedAtMs) / 1000));
      }
      return Math.max(0, Math.floor((Date.now() - match.startedAtMs) / 1000));
    };
    setElapsedSec(computeSec());
    if (match.status !== 'playing') return;
    const timer = setInterval(() => {
      setElapsedSec(computeSec());
    }, 1000);
    return () => clearInterval(timer);
  }, [match?.matchId, match?.status, match?.startedAtMs, match?.endedAtMs]);

  const playerRecordMap = useMemo<Record<string, GamingRoomPlayer>>(() => {
    const map: Record<string, GamingRoomPlayer> = {};
    for (const p of players) map[p.uid] = p;
    return map;
  }, [players]);

  const playerInfoMap = useMemo<Record<string, JigsawCompletionPlayerInfo>>(() => {
    const map: Record<string, JigsawCompletionPlayerInfo> = {};
    for (const p of players) {
      map[p.uid] = { displayName: p.displayName, photoUrl: p.photoUrl };
    }
    if (!map[currentUser.uid]) {
      map[currentUser.uid] = {
        displayName: currentUser.displayName,
        photoUrl: currentUser.photoUrl,
      };
    }
    return map;
  }, [players, currentUser]);

  const playerNames = useMemo<Record<string, string>>(() => {
    const map: Record<string, string> = {};
    for (const [uid, info] of Object.entries(playerInfoMap)) {
      map[uid] = info.displayName;
    }
    return map;
  }, [playerInfoMap]);

  const isPlayerSpeaking = useCallback(
    (uid: string): boolean => {
      if (uid === currentUser.uid && voiceControls?.snapshot.active) {
        return voiceControls.snapshot.speaking && !voiceControls.snapshot.muted;
      }
      const p = playerRecordMap[uid];
      return Boolean(p?.voiceActive && p?.voiceSpeaking && !p?.voiceMuted);
    },
    [currentUser.uid, voiceControls?.snapshot, playerRecordMap],
  );

  const activeProgress = useMemo(() => {
    if (!match) return [];
    const byUid = new Map<string, JigsawPlayerProgressDoc>();
    for (const entry of progressEntries) {
      if (entry.matchId === match.matchId) byUid.set(entry.uid, entry);
    }
    for (const uid of room.members) {
      if (!byUid.has(uid)) {
        byUid.set(uid, {
          uid,
          matchId: match.matchId,
          placedPieceIds: [],
          placedCount: 0,
          comboCount: 0,
          hintsUsed: 0,
          score: 0,
          completed: false,
          completedAtMs: 0,
        });
      }
    }
    return Array.from(byUid.values());
  }, [progressEntries, match, room.members]);

  const battleRankings = useMemo(
    () => (match ? rankBattlePlayers(activeProgress, match.totalPieces) : []),
    [activeProgress, match],
  );

  const coopContributions = useMemo(
    () =>
      match && match.mode === 'coop'
        ? computeCoopContributions(pieces, room.members, match.difficulty, elapsedSec)
        : [],
    [match, pieces, room.members, elapsedSec],
  );

  const totalLockedCount = useMemo(() => pieces.filter((p) => p.locked).length, [pieces]);

  const handleStartNewMatch = async (selection: JigsawSetupSelection) => {
    if (!isHost) return;
    setStartingMatch(true);
    setActionError(null);
    try {
      const created = await startJigsawMultiplayerMatch({
        room,
        hostUid: currentUser.uid,
        existingMatch: match,
        config: {
          mode: selection.mode,
          difficulty: selection.difficulty,
          imageId: selection.imageId,
          imageTitle: selection.imageTitle,
          customImageDataUrl: selection.customImageDataUrl,
          rotationEnabled: selection.rotationEnabled,
        },
      });
      setShowHostSetup(false);
      setShowResultsModal(false);
      await onSyncState({
        phase: 'in_progress',
        payload: {
          jigsawMatchId: created.matchId,
          mode: created.mode,
          difficulty: created.difficulty,
        },
      });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to start match.');
    } finally {
      setStartingMatch(false);
    }
  };

  const handleDragStartGroup = useCallback(
    (groupPieces: JigsawPieceState[]) => {
      if (!match || match.mode !== 'coop') return;
      draggingGroupIdsRef.current = new Set(groupPieces.map((p) => p.pieceIndex));
      void acquireCoopPiecesHold({
        roomId: room.id,
        matchId: match.matchId,
        pieces: groupPieces,
        myUid: currentUser.uid,
      });
    },
    [match, room.id, currentUser.uid],
  );

  const handleDragMoveGroup = useCallback(
    (groupPieces: JigsawPieceState[]) => {
      if (!match || match.mode !== 'coop') return;
      void syncCoopPiecesBatch({
        roomId: room.id,
        matchId: match.matchId,
        pieces: groupPieces,
        myUid: currentUser.uid,
        keepHold: true,
      });
    },
    [match, room.id, currentUser.uid],
  );

  const handleDropGroup = useCallback(
    (result: {
      nextPieces: JigsawPieceState[];
      affectedPieces: JigsawPieceState[];
      newlyLockedIds: number[];
      mergedCount: number;
    }) => {
      if (!match || !blueprint) return;
      draggingGroupIdsRef.current.clear();

      const nextCombo =
        result.newlyLockedIds.length > 0 ? comboCount + result.newlyLockedIds.length : comboCount;
      if (result.newlyLockedIds.length > 0) setComboCount(nextCombo);

      if (match.mode === 'battle') {
        const myLockedIds = result.nextPieces.filter((p) => p.locked).map((p) => p.pieceIndex);
        const completedNow = myLockedIds.length >= blueprint.totalPieces;
        const score = computeJigsawScore({
          placedCount: myLockedIds.length,
          totalPieces: blueprint.totalPieces,
          difficulty: match.difficulty,
          comboCount: nextCombo,
          hintsUsed,
          elapsedSec,
          completed: completedNow,
        });

        saveJigsawLocalBackup({
          matchId: match.matchId,
          uid: currentUser.uid,
          pieces: result.nextPieces,
          hintsUsed,
          comboCount: nextCombo,
          elapsedSec,
          savedAtMs: Date.now(),
        });

        if (result.newlyLockedIds.length > 0 || completedNow) {
          void syncMyJigsawProgress(room.id, currentUser.uid, {
            uid: currentUser.uid,
            matchId: match.matchId,
            placedPieceIds: myLockedIds,
            placedCount: myLockedIds.length,
            comboCount: nextCombo,
            hintsUsed,
            score,
            completed: completedNow,
            completedAtMs: completedNow ? Date.now() : 0,
          }).then(() => {
            if (completedNow) {
              clearJigsawLocalBackup(match.matchId, currentUser.uid);
              void finalizeJigsawMatchCompletion({
                roomId: room.id,
                match,
                myUid: currentUser.uid,
                winnerUid: currentUser.uid,
              });
            }
          });
        }
      } else {
        void syncCoopPiecesBatch({
          roomId: room.id,
          matchId: match.matchId,
          pieces: result.affectedPieces,
          myUid: currentUser.uid,
          keepHold: false,
        });

        const myPlacedIds = result.nextPieces
          .filter((p) => p.locked && p.placedByUid === currentUser.uid)
          .map((p) => p.pieceIndex);
        const totalLocked = result.nextPieces.filter((p) => p.locked).length;
        const boardComplete = totalLocked >= blueprint.totalPieces;

        if (result.newlyLockedIds.length > 0 || boardComplete) {
          const score = computeJigsawScore({
            placedCount: myPlacedIds.length,
            totalPieces: blueprint.totalPieces,
            difficulty: match.difficulty,
            comboCount: nextCombo,
            hintsUsed,
            elapsedSec,
            completed: boardComplete,
          });
          void syncMyJigsawProgress(room.id, currentUser.uid, {
            uid: currentUser.uid,
            matchId: match.matchId,
            placedPieceIds: myPlacedIds,
            placedCount: myPlacedIds.length,
            comboCount: nextCombo,
            hintsUsed,
            score,
            completed: boardComplete,
            completedAtMs: boardComplete ? Date.now() : 0,
          });

          if (boardComplete) {
            void finalizeJigsawMatchCompletion({
              roomId: room.id,
              match,
              myUid: currentUser.uid,
              winnerUid: 'team_coop',
            });
          }
        }
      }
    },
    [match, blueprint, comboCount, hintsUsed, elapsedSec, currentUser.uid, room.id],
  );

  const handleRotateGroup = useCallback(
    (_nextPieces: JigsawPieceState[], rotatedGroupPieces: JigsawPieceState[]) => {
      if (!match || match.mode !== 'coop') return;
      void syncCoopPiecesBatch({
        roomId: room.id,
        matchId: match.matchId,
        pieces: rotatedGroupPieces,
        myUid: currentUser.uid,
        keepHold: false,
      });
    },
    [match, room.id, currentUser.uid],
  );

  const handleUseHint = useCallback(() => {
    if (!match || hintsUsed >= MAX_JIGSAW_HINTS) return false;
    const nextHints = hintsUsed + 1;
    setHintsUsed(nextHints);
    const myLockedIds =
      match.mode === 'battle'
        ? pieces.filter((p) => p.locked).map((p) => p.pieceIndex)
        : pieces.filter((p) => p.locked && p.placedByUid === currentUser.uid).map((p) => p.pieceIndex);
    const score = computeJigsawScore({
      placedCount: myLockedIds.length,
      totalPieces: match.totalPieces,
      difficulty: match.difficulty,
      comboCount,
      hintsUsed: nextHints,
      elapsedSec,
      completed: false,
    });
    void syncMyJigsawProgress(room.id, currentUser.uid, {
      uid: currentUser.uid,
      matchId: match.matchId,
      placedPieceIds: myLockedIds,
      placedCount: myLockedIds.length,
      comboCount,
      hintsUsed: nextHints,
      score,
      completed: false,
      completedAtMs: 0,
    });
    return true;
  }, [match, hintsUsed, pieces, comboCount, elapsedSec, room.id, currentUser.uid]);

  const handleTogglePause = async () => {
    if (!match || !isHost || match.status === 'completed') return;
    await updateJigsawMatchStatus({
      roomId: room.id,
      match,
      myUid: currentUser.uid,
      status: match.status === 'paused' ? 'playing' : 'paused',
    });
  };

  const handleQuickRematch = async () => {
    if (!match || !isHost) return;
    await handleStartNewMatch({
      mode: match.mode,
      difficulty: match.difficulty,
      imageId: match.imageId,
      imageTitle: match.imageTitle,
      customImageDataUrl: match.customImageDataUrl,
      rotationEnabled: match.rotationEnabled,
    });
  };

  const completedImageUrl = useMemo(() => {
    if (!sourceCanvas) return '';
    try {
      return sourceCanvas.toDataURL('image/jpeg', 0.9);
    } catch {
      return '';
    }
  }, [sourceCanvas]);

  const renderVoiceAndInviteBar = () => {
    if (!voiceControls && !onOpenInviteModal) return null;
    const snap = voiceControls?.snapshot;
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-950/70 border border-white/10 px-3.5 py-2 text-white">
        <div className="flex items-center gap-2 text-xs font-semibold">
          <Users className="w-4 h-4 text-emerald-400" />
          <span className="tabular-nums">{room.members.length} in room</span>
          {snap?.active && (
            <span className="text-emerald-400">
              · Voice {snap.muted ? 'Muted' : 'Live'}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {voiceControls &&
            (!snap?.active ? (
              <button
                type="button"
                disabled={voiceControls.busy || voiceControls.hasActiveZappCall}
                onClick={() => void voiceControls.onStartVoice()}
                className="h-8 px-3 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors disabled:opacity-40"
              >
                <Headphones className="w-3.5 h-3.5 text-emerald-400" />
                <span>{voiceControls.busy ? 'Joining...' : 'Voice Chat'}</span>
              </button>
            ) : (
              <>
                <button
                  type="button"
                  disabled={voiceControls.busy}
                  onClick={() => void voiceControls.onToggleMute()}
                  className={`h-8 px-3 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition-colors ${
                    snap.muted
                      ? 'bg-rose-500/20 text-rose-300'
                      : 'bg-emerald-500/20 text-emerald-300'
                  }`}
                >
                  {snap.muted ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                  <span>{snap.muted ? 'Muted' : 'Mic On'}</span>
                </button>
                <button
                  type="button"
                  disabled={voiceControls.busy}
                  onClick={() => void voiceControls.onStopVoice()}
                  aria-label="Leave voice chat"
                  className="h-8 w-8 rounded-lg bg-white/10 hover:bg-rose-500/25 hover:text-rose-300 flex items-center justify-center transition-colors"
                >
                  <PhoneOff className="w-3.5 h-3.5" />
                </button>
              </>
            ))}

          {onOpenInviteModal && (
            <button
              type="button"
              onClick={onOpenInviteModal}
              className="h-8 px-3 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
            >
              <UserPlus className="w-3.5 h-3.5 text-emerald-400" />
              <span>Invite</span>
            </button>
          )}
        </div>
      </div>
    );
  };

  if (loadingMatch) {
    return (
      <div className="py-12 flex items-center justify-center gap-2.5 text-sm text-[var(--zapp-muted)]">
        <RefreshCw className="w-5 h-5 animate-spin text-emerald-400" />
        <span>Loading puzzle...</span>
      </div>
    );
  }

  // Host Setup / Guest Waiting View
  if (!match || match.status === 'configuring' || (isHost && showHostSetup)) {
    return (
      <div className="space-y-4">
        {renderVoiceAndInviteBar()}

        {actionError && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-400">
            {actionError}
          </div>
        )}

        {isHost ? (
          <div className="rounded-2xl bg-slate-950/85 border border-white/12 p-5 space-y-5">
            {match && showHostSetup && (
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setShowHostSetup(false)}
                  className="h-9 px-3.5 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-semibold"
                >
                  Back to Board
                </button>
              </div>
            )}

            <JigsawLobbySetup
              showModePicker
              defaultMode={match?.mode || preferredMode}
              forMultiplayer
              busy={startingMatch}
              startLabel="Play"
              onStart={(sel) => void handleStartNewMatch(sel)}
            />
          </div>
        ) : (
          <div className="py-12 px-4 text-center space-y-3 rounded-2xl bg-slate-950/75 border border-white/12 text-white">
            <RefreshCw className="w-7 h-7 animate-spin text-emerald-400 mx-auto" />
            <h3 className="text-base font-bold">Waiting for Host</h3>
          </div>
        )}
      </div>
    );
  }

  const overallPercent =
    match.totalPieces > 0
      ? Math.min(100, Math.round((totalLockedCount / match.totalPieces) * 100))
      : 0;

  return (
    <div className="space-y-3.5">
      {actionError && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-400">
          {actionError}
        </div>
      )}

      {renderVoiceAndInviteBar()}

      {/* Clean Match Summary Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-950/75 border border-white/10 px-4 py-2.5 text-white">
        <div className="min-w-0">
          <p className="text-sm font-bold truncate">{match.imageTitle}</p>
          <p className="text-[11px] text-slate-300 tabular-nums">
            {match.mode === 'coop' ? 'Co-op' : 'Battle'} · {match.totalPieces} pcs
          </p>
        </div>

        <div className="flex items-center gap-3 text-xs font-bold tabular-nums">
          {prefs.showTimer && (
            <span className="inline-flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-emerald-400" />
              {formatJigsawTime(elapsedSec)}
            </span>
          )}
          <span className="text-emerald-400">
            {totalLockedCount}/{match.totalPieces} ({overallPercent}%)
          </span>
          {match.status === 'completed' && (
            <button
              type="button"
              onClick={() => setShowResultsModal(true)}
              className="h-8 px-3 rounded-lg bg-emerald-500 text-slate-950 text-xs font-bold inline-flex items-center gap-1"
            >
              <Trophy className="w-3.5 h-3.5" />
              <span>Results</span>
            </button>
          )}
          {isHost && (
            <button
              type="button"
              onClick={() => setShowHostSetup(true)}
              className="h-8 px-3 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold inline-flex items-center gap-1"
            >
              <Settings2 className="w-3.5 h-3.5" />
              <span>New</span>
            </button>
          )}
        </div>
      </div>

      {/* Live Player Progress & Speaking Indicators */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {match.mode === 'battle'
          ? battleRankings.map((entry) => {
              const info = playerInfoMap[entry.uid];
              const isMe = entry.uid === currentUser.uid;
              const speaking = isPlayerSpeaking(entry.uid);
              return (
                <div
                  key={entry.uid}
                  className={`rounded-xl border px-3.5 py-2.5 space-y-1.5 text-white ${
                    isMe
                      ? 'border-emerald-400/50 bg-slate-950/80'
                      : 'border-white/10 bg-slate-950/65'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <div
                        className={`rounded-full p-0.5 ${
                          speaking ? 'ring-2 ring-emerald-400' : ''
                        }`}
                      >
                        <UserAvatar
                          photoUrl={info?.photoUrl}
                          name={info?.displayName || 'Player'}
                          size="xs"
                        />
                      </div>
                      <span className="font-bold truncate">
                        {info?.displayName || 'Player'}
                        {isMe ? ' (You)' : ''}
                      </span>
                      {entry.rank === 1 && entry.placedCount > 0 && (
                        <Crown className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                      )}
                    </div>
                    <span className="font-bold text-slate-300 shrink-0 tabular-nums">
                      {entry.percent}%
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-emerald-400 transition-all duration-300"
                      style={{ width: `${entry.percent}%` }}
                    />
                  </div>
                </div>
              );
            })
          : coopContributions.map((c) => {
              const info = playerInfoMap[c.uid];
              const speaking = isPlayerSpeaking(c.uid);
              return (
                <div
                  key={c.uid}
                  className="rounded-xl border border-white/10 bg-slate-950/65 px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs text-white"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <div
                      className={`rounded-full p-0.5 ${
                        speaking ? 'ring-2 ring-emerald-400' : ''
                      }`}
                    >
                      <UserAvatar
                        photoUrl={info?.photoUrl}
                        name={info?.displayName || 'Player'}
                        size="xs"
                      />
                    </div>
                    <span className="font-bold truncate">
                      {info?.displayName || 'Player'}
                      {c.uid === currentUser.uid ? ' (You)' : ''}
                    </span>
                  </div>
                  <span className="font-semibold text-slate-300 shrink-0 tabular-nums">
                    {c.placedCount} pcs ({c.percent}%)
                  </span>
                </div>
              );
            })}
      </div>

      {match.status === 'paused' && !isHost && (
        <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-2.5 flex items-center gap-2 text-xs text-amber-300 font-medium">
          <Pause className="w-4 h-4 shrink-0" />
          <span>Paused by host</span>
        </div>
      )}

      {blueprint && (
        <JigsawBoardCanvas
          blueprint={blueprint}
          sourceCanvas={sourceCanvas}
          pieces={pieces}
          currentUid={currentUser.uid}
          playerNames={playerNames}
          rotationEnabled={match.rotationEnabled}
          isCoop={match.mode === 'coop'}
          paused={match.status === 'paused'}
          completed={match.status === 'completed'}
          hintsUsed={hintsUsed}
          comboCount={comboCount}
          canRestart={isHost}
          hasVoiceChat={Boolean(voiceControls)}
          onVoiceVolumeChange={(vol01) =>
            voiceControls?.onSetVoiceVolume(Math.round(vol01 * 100))
          }
          onPiecesChange={setPieces}
          onDragStartGroup={handleDragStartGroup}
          onDragMoveGroup={handleDragMoveGroup}
          onDropGroup={handleDropGroup}
          onRotateGroup={handleRotateGroup}
          onUseHint={handleUseHint}
          onTogglePause={isHost ? () => void handleTogglePause() : undefined}
          onRestart={isHost ? () => void handleQuickRematch() : undefined}
        />
      )}

      {match.status === 'paused' && isHost && (
        <div className="flex justify-center">
          <button
            type="button"
            onClick={() => void handleTogglePause()}
            className="h-10 px-6 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold inline-flex items-center gap-1.5"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>Resume</span>
          </button>
        </div>
      )}

      {showResultsModal && (
        <JigsawCompletionModal
          mode={match.mode}
          imageTitle={match.imageTitle}
          completedImageUrl={completedImageUrl}
          totalPieces={match.totalPieces}
          elapsedSec={elapsedSec}
          hintsUsed={hintsUsed}
          currentUid={currentUser.uid}
          winnerUid={match.winnerUid}
          battleRankings={battleRankings}
          coopContributions={coopContributions}
          playerInfoMap={playerInfoMap}
          canPlayAgain={isHost}
          onPlayAgain={isHost ? () => void handleQuickRematch() : undefined}
          onConfigureNew={
            isHost
              ? () => {
                  setShowResultsModal(false);
                  setShowHostSetup(true);
                }
              : undefined
          }
          onClose={() => setShowResultsModal(false)}
        />
      )}
    </div>
  );
};
