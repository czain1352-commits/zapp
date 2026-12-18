import {
  collection,
  doc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { COLLECTIONS } from '../core/constants';
import { db } from '../core/firebase';
import {
  GamingRoom,
  JigsawCoopPieceDoc,
  JigsawDifficultyId,
  JigsawMatchDoc,
  JigsawMatchStatus,
  JigsawMultiplayerMode,
  JigsawPlayerProgressDoc,
} from '../models/types';
import {
  clampBoardCoord,
  createInitialPieces,
  createMatchSeed,
  generatePuzzleBlueprint,
  getDifficultyConfig,
  JigsawPieceState,
  MAX_JIGSAW_HINTS,
  MAX_JIGSAW_SCORE,
  normalizeRotation,
} from '../features/gaming/jigsaw/jigsawEngine';
import { MAX_MULTIPLAYER_IMAGE_DATA_URL_LEN } from '../features/gaming/jigsaw/jigsawImages';

export const JIGSAW_MATCH_DOC_ID = 'active';
export const COOP_HOLD_DURATION_MS = 12_000;

export function coopPieceDocId(pieceIndex: number): string {
  return `p_${pieceIndex}`;
}

export function createJigsawMatchId(): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `jm_${Date.now()}_${rand}`;
}

function matchRef(roomId: string) {
  return doc(db, COLLECTIONS.GAMING_ROOMS, roomId, COLLECTIONS.JIGSAW_MATCH, JIGSAW_MATCH_DOC_ID);
}

function progressCollectionRef(roomId: string) {
  return collection(db, COLLECTIONS.GAMING_ROOMS, roomId, COLLECTIONS.JIGSAW_PROGRESS);
}

function progressDocRef(roomId: string, uid: string) {
  return doc(db, COLLECTIONS.GAMING_ROOMS, roomId, COLLECTIONS.JIGSAW_PROGRESS, uid);
}

function coopBoardCollectionRef(roomId: string) {
  return collection(db, COLLECTIONS.GAMING_ROOMS, roomId, COLLECTIONS.JIGSAW_BOARD);
}

function coopPieceRef(roomId: string, pieceIndex: number) {
  return doc(
    db,
    COLLECTIONS.GAMING_ROOMS,
    roomId,
    COLLECTIONS.JIGSAW_BOARD,
    coopPieceDocId(pieceIndex),
  );
}

export interface StartJigsawMatchConfig {
  mode: JigsawMultiplayerMode;
  difficulty: JigsawDifficultyId;
  imageId: string;
  imageTitle: string;
  customImageDataUrl?: string;
  rotationEnabled: boolean;
}

/**
 * Host creates or restarts an authoritative Jigsaw match inside an existing
 * Gaming World room. Initializes host progress and (for Co-op mode) seeds the
 * shared interlocking piece board in a single atomic batch.
 */
export async function startJigsawMultiplayerMatch(params: {
  room: GamingRoom;
  hostUid: string;
  existingMatch: JigsawMatchDoc | null;
  config: StartJigsawMatchConfig;
}): Promise<JigsawMatchDoc> {
  const { room, hostUid, existingMatch, config } = params;
  const diffCfg = getDifficultyConfig(config.difficulty);
  const seed = createMatchSeed();
  const matchId = createJigsawMatchId();
  const nowMs = Date.now();
  const safeCustomUrl = (config.customImageDataUrl || '').slice(
    0,
    MAX_MULTIPLAYER_IMAGE_DATA_URL_LEN,
  );
  const safeImageId = config.imageId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64) || 'custom_upload';
  const safeTitle = (config.imageTitle || 'Jigsaw Puzzle').trim().slice(0, 80) || 'Jigsaw Puzzle';
  const playerUids = room.members.slice(0, 8);
  const nextRevision = (existingMatch?.revision || 0) + 1;

  const matchPayload: Omit<JigsawMatchDoc, 'updatedAt'> = {
    matchId,
    roomId: room.id,
    mode: config.mode,
    status: 'playing',
    difficulty: diffCfg.id,
    cols: diffCfg.cols,
    rows: diffCfg.rows,
    totalPieces: diffCfg.totalPieces,
    imageId: safeImageId,
    imageTitle: safeTitle,
    customImageDataUrl: safeCustomUrl,
    rotationEnabled: Boolean(config.rotationEnabled),
    seed,
    hostUid,
    playerUids: playerUids.length > 0 ? playerUids : [hostUid],
    startedAtMs: nowMs,
    endedAtMs: 0,
    winnerUid: '',
    revision: nextRevision,
    updatedByUid: hostUid,
  };

  // 1. Write authoritative match document
  await setDoc(matchRef(room.id), {
    ...matchPayload,
    updatedAt: serverTimestamp(),
  });

  // 2. Reset host's own progress for this matchId
  await syncMyJigsawProgress(room.id, hostUid, {
    uid: hostUid,
    matchId,
    placedPieceIds: [],
    placedCount: 0,
    comboCount: 0,
    hintsUsed: 0,
    score: 0,
    completed: false,
    completedAtMs: 0,
  });

  // 3. In Co-op mode, seed every piece doc on the shared board (max 150 <= 500 batch limit)
  if (config.mode === 'coop') {
    const blueprint = generatePuzzleBlueprint(diffCfg.id, seed);
    const initialPieces = createInitialPieces(blueprint, config.rotationEnabled, seed);
    const batch = writeBatch(db);
    for (const p of initialPieces) {
      const clamped = clampBoardCoord(p.x, p.y);
      const docData: Omit<JigsawCoopPieceDoc, 'updatedAt'> = {
        pieceIndex: p.pieceIndex,
        matchId,
        x: clamped.x,
        y: clamped.y,
        rotation: normalizeRotation(p.rotation),
        groupId: p.groupId,
        locked: false,
        placedByUid: '',
        heldByUid: '',
        heldExpiresAtMs: 0,
        updatedByUid: hostUid,
      };
      batch.set(coopPieceRef(room.id, p.pieceIndex), {
        ...docData,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();

    // Best-effort cleanup of stale piece docs from larger prior matches
    void cleanupStaleCoopPieces(room.id, matchId, diffCfg.totalPieces);
  }

  return matchPayload;
}

async function cleanupStaleCoopPieces(
  roomId: string,
  activeMatchId: string,
  totalPieces: number,
): Promise<void> {
  try {
    const snap = await getDocs(coopBoardCollectionRef(roomId));
    const stale = snap.docs.filter((d) => {
      const data = d.data() as JigsawCoopPieceDoc;
      return data.matchId !== activeMatchId || data.pieceIndex >= totalPieces;
    });
    if (stale.length === 0) return;
    const batch = writeBatch(db);
    stale.slice(0, 200).forEach((d) => batch.delete(d.ref));
    await batch.commit();
  } catch {
    // Non-critical background cleanup
  }
}

/**
 * Host updates match status (playing / paused / configuring / completed).
 */
export async function updateJigsawMatchStatus(params: {
  roomId: string;
  match: JigsawMatchDoc;
  myUid: string;
  status: JigsawMatchStatus;
  winnerUid?: string;
}): Promise<void> {
  const { roomId, match, myUid, status, winnerUid } = params;
  const nowMs = Date.now();
  await updateDoc(matchRef(roomId), {
    status,
    endedAtMs: status === 'completed' ? match.endedAtMs || nowMs : 0,
    winnerUid: status === 'completed' ? winnerUid ?? match.winnerUid ?? '' : '',
    revision: Math.min(1_000_000, (match.revision || 1) + 1),
    updatedByUid: myUid,
    updatedAt: serverTimestamp(),
  });
}

/**
 * Any room member can mark an active match completed once verified completion occurs
 * (strictly matching firestore.rules non-host completion fields).
 */
export async function finalizeJigsawMatchCompletion(params: {
  roomId: string;
  match: JigsawMatchDoc;
  myUid: string;
  winnerUid: string;
}): Promise<void> {
  const { roomId, match, myUid, winnerUid } = params;
  if (match.status !== 'playing') return;
  await updateDoc(matchRef(roomId), {
    status: 'completed',
    endedAtMs: Date.now(),
    winnerUid: winnerUid.slice(0, 128),
    revision: Math.min(1_000_000, (match.revision || 1) + 1),
    updatedByUid: myUid,
    updatedAt: serverTimestamp(),
  });
}

export function subscribeJigsawMatch(
  roomId: string,
  onData: (match: JigsawMatchDoc | null) => void,
  onError?: (err: Error) => void,
): () => void {
  return onSnapshot(
    matchRef(roomId),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      onData(snap.data() as JigsawMatchDoc);
    },
    (err) => {
      console.error('Jigsaw match subscription error:', err);
      onError?.(err);
    },
  );
}

export function subscribeJigsawProgress(
  roomId: string,
  onData: (entries: JigsawPlayerProgressDoc[]) => void,
): () => void {
  return onSnapshot(
    query(progressCollectionRef(roomId), limit(16)),
    (snap) => {
      const list = snap.docs.map((d) => d.data() as JigsawPlayerProgressDoc);
      onData(list);
    },
    (err) => console.error('Jigsaw progress subscription error:', err),
  );
}

export function subscribeJigsawCoopBoard(
  roomId: string,
  onData: (pieces: JigsawCoopPieceDoc[]) => void,
): () => void {
  return onSnapshot(
    query(coopBoardCollectionRef(roomId), limit(160)),
    (snap) => {
      const list = snap.docs.map((d) => d.data() as JigsawCoopPieceDoc);
      onData(list);
    },
    (err) => console.error('Jigsaw co-op board subscription error:', err),
  );
}

/**
 * Syncs the current user's verified progress document to Firestore.
 */
export async function syncMyJigsawProgress(
  roomId: string,
  uid: string,
  progress: Omit<JigsawPlayerProgressDoc, 'lastActionAt'>,
): Promise<void> {
  const uniqueIds = Array.from(
    new Set(
      progress.placedPieceIds
        .map((id) => Math.floor(id))
        .filter((id) => Number.isFinite(id) && id >= 0 && id < 150),
    ),
  ).sort((a, b) => a - b);

  const safePayload: Omit<JigsawPlayerProgressDoc, 'lastActionAt'> = {
    uid,
    matchId: progress.matchId,
    placedPieceIds: uniqueIds,
    placedCount: uniqueIds.length,
    comboCount: Math.max(0, Math.min(150, Math.floor(progress.comboCount))),
    hintsUsed: Math.max(0, Math.min(MAX_JIGSAW_HINTS, Math.floor(progress.hintsUsed))),
    score: Math.max(0, Math.min(MAX_JIGSAW_SCORE, Math.floor(progress.score))),
    completed: Boolean(progress.completed),
    completedAtMs: progress.completed ? Math.max(1, Math.floor(progress.completedAtMs || Date.now())) : 0,
  };

  await setDoc(progressDocRef(roomId, uid), {
    ...safePayload,
    lastActionAt: serverTimestamp(),
  });
}

/**
 * Acquires a short-lived drag hold on a piece/cluster in Co-op mode so teammates
 * see who is moving the piece and cannot simultaneously pull it away.
 */
export async function acquireCoopPiecesHold(params: {
  roomId: string;
  matchId: string;
  pieces: readonly JigsawPieceState[];
  myUid: string;
}): Promise<void> {
  const { roomId, matchId, pieces, myUid } = params;
  const unlocked = pieces.filter((p) => !p.locked);
  if (unlocked.length === 0) return;

  const expiresAtMs = Date.now() + COOP_HOLD_DURATION_MS;
  const batch = writeBatch(db);
  for (const p of unlocked) {
    const clamped = clampBoardCoord(p.x, p.y);
    const data: Omit<JigsawCoopPieceDoc, 'updatedAt'> = {
      pieceIndex: p.pieceIndex,
      matchId,
      x: clamped.x,
      y: clamped.y,
      rotation: normalizeRotation(p.rotation),
      groupId: p.groupId,
      locked: false,
      placedByUid: p.placedByUid || '',
      heldByUid: myUid,
      heldExpiresAtMs: expiresAtMs,
      updatedByUid: myUid,
    };
    batch.set(coopPieceRef(roomId, p.pieceIndex), {
      ...data,
      updatedAt: serverTimestamp(),
    });
  }
  await batch.commit();
}

/**
 * Broadcasts piece positions, cluster merges, rotations, or permanent locks in Co-op mode.
 */
export async function syncCoopPiecesBatch(params: {
  roomId: string;
  matchId: string;
  pieces: readonly JigsawPieceState[];
  myUid: string;
  keepHold?: boolean;
}): Promise<void> {
  const { roomId, matchId, pieces, myUid, keepHold = false } = params;
  if (pieces.length === 0) return;

  const expiresAtMs = keepHold ? Date.now() + COOP_HOLD_DURATION_MS : 0;
  const batch = writeBatch(db);
  for (const p of pieces) {
    const clamped = clampBoardCoord(p.x, p.y);
    const data: Omit<JigsawCoopPieceDoc, 'updatedAt'> = {
      pieceIndex: p.pieceIndex,
      matchId,
      x: clamped.x,
      y: clamped.y,
      rotation: normalizeRotation(p.rotation),
      groupId: p.groupId,
      locked: Boolean(p.locked),
      placedByUid: p.locked ? p.placedByUid || myUid : '',
      heldByUid: p.locked || !keepHold ? '' : myUid,
      heldExpiresAtMs: p.locked || !keepHold ? 0 : expiresAtMs,
      updatedByUid: myUid,
    };
    batch.set(coopPieceRef(roomId, p.pieceIndex), {
      ...data,
      updatedAt: serverTimestamp(),
    });
  }
  await batch.commit();
}

// ---------------------------------------------------------------------------
// Local Battle / Solo Session Backup (Seamless Refresh / Reconnect Recovery)
// ---------------------------------------------------------------------------

export interface JigsawLocalBackup {
  matchId: string;
  uid: string;
  pieces: JigsawPieceState[];
  hintsUsed: number;
  comboCount: number;
  elapsedSec: number;
  savedAtMs: number;
}

function backupKey(matchId: string, uid: string): string {
  return `zapp_jigsaw_backup_v1_${matchId}_${uid}`;
}

export function saveJigsawLocalBackup(backup: JigsawLocalBackup): void {
  try {
    if (typeof sessionStorage === 'undefined') return;
    sessionStorage.setItem(backupKey(backup.matchId, backup.uid), JSON.stringify(backup));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadJigsawLocalBackup(matchId: string, uid: string): JigsawLocalBackup | null {
  try {
    if (typeof sessionStorage === 'undefined') return null;
    const raw = sessionStorage.getItem(backupKey(matchId, uid));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as JigsawLocalBackup;
    if (!parsed || parsed.matchId !== matchId || !Array.isArray(parsed.pieces)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function clearJigsawLocalBackup(matchId: string, uid: string): void {
  try {
    if (typeof sessionStorage === 'undefined') return;
    sessionStorage.removeItem(backupKey(matchId, uid));
  } catch {
    // Ignore
  }
}
