import { JigsawDifficultyId, JigsawPlayerProgressDoc } from '../../../models/types';

export interface JigsawDifficultyConfig {
  id: JigsawDifficultyId;
  label: string;
  cols: number;
  rows: number;
  totalPieces: number;
  tagline: string;
  scoreMultiplier: number;
  snapToleranceRatio: number;
}

export const JIGSAW_DIFFICULTIES: readonly JigsawDifficultyConfig[] = [
  {
    id: 'easy',
    label: 'Easy',
    cols: 4,
    rows: 3,
    totalPieces: 12,
    tagline: 'Relaxed warm-up · 4 × 3 grid',
    scoreMultiplier: 1.0,
    snapToleranceRatio: 0.34,
  },
  {
    id: 'normal',
    label: 'Normal',
    cols: 6,
    rows: 4,
    totalPieces: 24,
    tagline: 'Balanced classic · 6 × 4 grid',
    scoreMultiplier: 1.35,
    snapToleranceRatio: 0.32,
  },
  {
    id: 'medium',
    label: 'Medium',
    cols: 8,
    rows: 6,
    totalPieces: 48,
    tagline: 'Engaging duel · 8 × 6 grid',
    scoreMultiplier: 1.75,
    snapToleranceRatio: 0.3,
  },
  {
    id: 'hard',
    label: 'Hard',
    cols: 12,
    rows: 8,
    totalPieces: 96,
    tagline: 'Master assembly · 12 × 8 grid',
    scoreMultiplier: 2.35,
    snapToleranceRatio: 0.28,
  },
  {
    id: 'expert',
    label: 'Expert',
    cols: 15,
    rows: 10,
    totalPieces: 150,
    tagline: 'Grand challenge · 15 × 10 grid',
    scoreMultiplier: 3.1,
    snapToleranceRatio: 0.27,
  },
] as const;

export const MAX_JIGSAW_HINTS = 3;
export const MAX_JIGSAW_SCORE = 60000;

/**
 * Shared logical world coordinate space used identically on desktop and mobile.
 * Fits strictly inside Firestore rule bounds: x in [-400, 1800], y in [-400, 1400].
 */
export const BOARD_WORLD = {
  minX: -260,
  maxX: 1460,
  minY: -180,
  maxY: 1080,
  width: 1720,
  height: 1260,
} as const;

export const BOARD_FRAME = {
  x: 200,
  y: 120,
  width: 800,
  height: 600,
} as const;

/**
 * Edge polarity:
 *   0  = flat outer border edge
 *  +1  = outward tab (knob)
 *  -1  = inward blank (socket)
 */
export type JigsawEdgePolarity = -1 | 0 | 1;

export interface JigsawPieceEdges {
  top: JigsawEdgePolarity;
  right: JigsawEdgePolarity;
  bottom: JigsawEdgePolarity;
  left: JigsawEdgePolarity;
}

export interface JigsawPieceBlueprint {
  index: number;
  row: number;
  col: number;
  targetX: number;
  targetY: number;
  edges: JigsawPieceEdges;
}

export interface JigsawBlueprint {
  difficulty: JigsawDifficultyId;
  cols: number;
  rows: number;
  totalPieces: number;
  pieceWidth: number;
  pieceHeight: number;
  tabSize: number;
  seed: number;
  pieces: JigsawPieceBlueprint[];
}

export type JigsawRotation = 0 | 90 | 180 | 270;

export interface JigsawPieceState {
  pieceIndex: number;
  row: number;
  col: number;
  /** Top-left logical coordinate of the piece's base cell (excluding protruding tabs) */
  x: number;
  y: number;
  rotation: JigsawRotation;
  groupId: number;
  locked: boolean;
  placedByUid: string;
  heldByUid: string;
  heldExpiresAtMs: number;
  zIndex: number;
}

export function getDifficultyConfig(difficulty: JigsawDifficultyId): JigsawDifficultyConfig {
  return JIGSAW_DIFFICULTIES.find((d) => d.id === difficulty) || JIGSAW_DIFFICULTIES[0];
}

/**
 * Deterministic 32-bit PRNG (Mulberry32) so all multiplayer participants sharing
 * the same `seed` produce identical interlocking tab/blank geometry and initial scatter.
 */
export function mulberry32(seed: number): () => number {
  let state = (seed >>> 0) || 1;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createMatchSeed(): number {
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const arr = new Uint32Array(1);
    crypto.getRandomValues(arr);
    return Math.max(1, arr[0] % 2147483640);
  }
  return Math.max(1, Math.floor(Math.random() * 2147483640));
}

export function clampBoardCoord(x: number, y: number): { x: number; y: number } {
  return {
    x: Math.round(Math.max(BOARD_WORLD.minX, Math.min(BOARD_WORLD.maxX, x)) * 10) / 10,
    y: Math.round(Math.max(BOARD_WORLD.minY, Math.min(BOARD_WORLD.maxY, y)) * 10) / 10,
  };
}

export function normalizeRotation(deg: number): JigsawRotation {
  const m = ((Math.round(deg / 90) * 90) % 360 + 360) % 360;
  if (m === 90 || m === 180 || m === 270) return m;
  return 0;
}

/**
 * Generates an exact interlocking jigsaw blueprint where every shared internal
 * edge has strictly opposing polarity:
 *   piece(r, c).right  === -piece(r, c+1).left
 *   piece(r, c).bottom === -piece(r+1, c).top
 * and all outer boundary edges are flat (0).
 */
export function generatePuzzleBlueprint(
  difficulty: JigsawDifficultyId,
  seed: number,
): JigsawBlueprint {
  const cfg = getDifficultyConfig(difficulty);
  const rand = mulberry32(seed);
  const pieceWidth = BOARD_FRAME.width / cfg.cols;
  const pieceHeight = BOARD_FRAME.height / cfg.rows;
  const tabSize = Math.min(pieceWidth, pieceHeight) * 0.24;

  // Vertical internal seams: rows x (cols - 1)
  const vEdges: JigsawEdgePolarity[][] = Array.from({ length: cfg.rows }, () =>
    Array.from({ length: Math.max(0, cfg.cols - 1) }, () => (rand() >= 0.5 ? 1 : -1)),
  );
  // Horizontal internal seams: (rows - 1) x cols
  const hEdges: JigsawEdgePolarity[][] = Array.from({ length: Math.max(0, cfg.rows - 1) }, () =>
    Array.from({ length: cfg.cols }, () => (rand() >= 0.5 ? 1 : -1)),
  );

  const pieces: JigsawPieceBlueprint[] = [];
  for (let row = 0; row < cfg.rows; row++) {
    for (let col = 0; col < cfg.cols; col++) {
      const index = row * cfg.cols + col;
      const top: JigsawEdgePolarity = row === 0 ? 0 : ((-hEdges[row - 1][col]) as JigsawEdgePolarity);
      const bottom: JigsawEdgePolarity = row === cfg.rows - 1 ? 0 : hEdges[row][col];
      const left: JigsawEdgePolarity = col === 0 ? 0 : ((-vEdges[row][col - 1]) as JigsawEdgePolarity);
      const right: JigsawEdgePolarity = col === cfg.cols - 1 ? 0 : vEdges[row][col];

      pieces.push({
        index,
        row,
        col,
        targetX: BOARD_FRAME.x + col * pieceWidth,
        targetY: BOARD_FRAME.y + row * pieceHeight,
        edges: { top, right, bottom, left },
      });
    }
  }

  return {
    difficulty: cfg.id,
    cols: cfg.cols,
    rows: cfg.rows,
    totalPieces: cfg.totalPieces,
    pieceWidth,
    pieceHeight,
    tabSize,
    seed,
    pieces,
  };
}

/**
 * Scatters pieces into organized perimeter tray bands around the central frame
 * (left tray, right tray, bottom tray, and top edge for larger counts) using a
 * deterministic Fisher-Yates shuffle driven by `seed`.
 */
export function createInitialPieces(
  blueprint: JigsawBlueprint,
  rotationEnabled: boolean,
  seed: number,
): JigsawPieceState[] {
  const rand = mulberry32((seed ^ 0x9e3779b9) >>> 0);
  const indices = blueprint.pieces.map((p) => p.index);

  for (let i = indices.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [indices[i], indices[j]] = [indices[j], indices[i]];
  }

  const pw = blueprint.pieceWidth;
  const ph = blueprint.pieceHeight;

  // Build candidate tray zones strictly outside BOARD_FRAME
  const zones = [
    // Left tray
    { xMin: -210, xMax: Math.max(-160, BOARD_FRAME.x - pw - 24), yMin: 40, yMax: 780 },
    // Right tray
    { xMin: BOARD_FRAME.x + BOARD_FRAME.width + 24, xMax: Math.max(1060, 1410 - pw), yMin: 40, yMax: 780 },
    // Bottom tray
    { xMin: 80, xMax: Math.max(200, 1120 - pw), yMin: BOARD_FRAME.y + BOARD_FRAME.height + 28, yMax: Math.max(820, 1020 - ph) },
    // Top tray (used gracefully when piece count is large)
    { xMin: 120, xMax: Math.max(220, 1080 - pw), yMin: -130, yMax: Math.max(-90, BOARD_FRAME.y - ph - 26) },
  ];

  const zoneWeights = blueprint.totalPieces >= 48 ? [0.3, 0.3, 0.28, 0.12] : [0.34, 0.34, 0.32, 0];

  const statesByIndex = new Map<number, JigsawPieceState>();
  const rotations: JigsawRotation[] = [0, 90, 180, 270];

  indices.forEach((pieceIndex, orderIdx) => {
    const bp = blueprint.pieces[pieceIndex];
    const rZone = rand();
    let acc = 0;
    let pickedZone = zones[0];
    for (let z = 0; z < zones.length; z++) {
      acc += zoneWeights[z];
      if (rZone <= acc) {
        pickedZone = zones[z];
        break;
      }
    }

    const rawX = pickedZone.xMin + rand() * Math.max(10, pickedZone.xMax - pickedZone.xMin);
    const rawY = pickedZone.yMin + rand() * Math.max(10, pickedZone.yMax - pickedZone.yMin);
    const { x, y } = clampBoardCoord(rawX, rawY);
    const rotation: JigsawRotation = rotationEnabled
      ? rotations[Math.floor(rand() * rotations.length)]
      : 0;

    statesByIndex.set(pieceIndex, {
      pieceIndex,
      row: bp.row,
      col: bp.col,
      x,
      y,
      rotation,
      groupId: pieceIndex,
      locked: false,
      placedByUid: '',
      heldByUid: '',
      heldExpiresAtMs: 0,
      zIndex: orderIdx + 1,
    });
  });

  return blueprint.pieces.map((bp) => statesByIndex.get(bp.index)!);
}

/**
 * Draws an authentic smooth cubic-Bezier jigsaw piece path with realistic
 * pinched neck, rounded knob bulb, and soft shoulders for all 4 edges.
 * Local coordinates: (0, 0) to (w, h).
 */
export function buildJigsawPiecePath(
  ctx: CanvasRenderingContext2D | Path2D,
  w: number,
  h: number,
  edges: JigsawPieceEdges,
): void {
  const drawEdge = (
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    polarity: JigsawEdgePolarity,
  ) => {
    if (polarity === 0) {
      ctx.lineTo(x2, y2);
      return;
    }

    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy);
    if (len === 0) return;

    // Unit tangent along edge
    const ux = dx / len;
    const uy = dy / len;
    // Outward normal for clockwise perimeter traversal: (uy, -ux)
    const nx = uy * polarity;
    const ny = -ux * polarity;

    // Tab proportions relative to edge length (classic wooden jigsaw silhouette)
    const tabH = Math.min(w, h) * 0.23;

    const pt = (t: number, n: number): [number, number] => [
      x1 + ux * (len * t) + nx * (tabH * n),
      y1 + uy * (len * t) + ny * (tabH * n),
    ];

    // Segment 1: flat shoulder approaching neck
    const [p1x, p1y] = pt(0.36, -0.02);
    const [c1x, c1y] = pt(0.18, 0.0);
    const [c2x, c2y] = pt(0.32, -0.14);
    ctx.bezierCurveTo(c1x, c1y, c2x, c2y, p1x, p1y);

    // Segment 2: left side of neck expanding into bulb apex
    const [p2x, p2y] = pt(0.5, 1.0);
    const [c3x, c3y] = pt(0.41, 0.16);
    const [c4x, c4y] = pt(0.29, 1.0);
    ctx.bezierCurveTo(c3x, c3y, c4x, c4y, p2x, p2y);

    // Segment 3: bulb apex back to right neck pinch
    const [p3x, p3y] = pt(0.64, -0.02);
    const [c5x, c5y] = pt(0.71, 1.0);
    const [c6x, c6y] = pt(0.59, 0.16);
    ctx.bezierCurveTo(c5x, c5y, c6x, c6y, p3x, p3y);

    // Segment 4: shoulder returning to end corner
    const [c7x, c7y] = pt(0.68, -0.14);
    const [c8x, c8y] = pt(0.82, 0.0);
    ctx.bezierCurveTo(c7x, c7y, c8x, c8y, x2, y2);
  };

  ctx.moveTo(0, 0);
  drawEdge(0, 0, w, 0, edges.top);
  drawEdge(w, 0, w, h, edges.right);
  drawEdge(w, h, 0, h, edges.bottom);
  drawEdge(0, h, 0, 0, edges.left);
  ctx.closePath();
}

export function getGroupPieces(
  pieces: readonly JigsawPieceState[],
  groupId: number,
): JigsawPieceState[] {
  return pieces.filter((p) => p.groupId === groupId);
}

export function bringGroupToFront(
  pieces: readonly JigsawPieceState[],
  groupId: number,
): JigsawPieceState[] {
  let maxZ = 0;
  for (const p of pieces) {
    if (p.zIndex > maxZ) maxZ = p.zIndex;
  }
  let nextZ = maxZ + 1;
  return pieces.map((p) =>
    p.groupId === groupId && !p.locked ? { ...p, zIndex: nextZ++ } : p,
  );
}

/**
 * Translates an entire unlocked piece cluster by (dx, dy) within board world bounds.
 */
export function movePieceGroup(
  pieces: readonly JigsawPieceState[],
  groupId: number,
  dx: number,
  dy: number,
): JigsawPieceState[] {
  const cluster = pieces.filter((p) => p.groupId === groupId && !p.locked);
  if (cluster.length === 0) return [...pieces];

  // Clamp delta so no piece in cluster leaves world bounds
  let clampedDx = dx;
  let clampedDy = dy;
  for (const p of cluster) {
    if (p.x + clampedDx < BOARD_WORLD.minX) clampedDx = BOARD_WORLD.minX - p.x;
    if (p.x + clampedDx > BOARD_WORLD.maxX) clampedDx = BOARD_WORLD.maxX - p.x;
    if (p.y + clampedDy < BOARD_WORLD.minY) clampedDy = BOARD_WORLD.minY - p.y;
    if (p.y + clampedDy > BOARD_WORLD.maxY) clampedDy = BOARD_WORLD.maxY - p.y;
  }

  return pieces.map((p) => {
    if (p.groupId !== groupId || p.locked) return p;
    return {
      ...p,
      x: Math.round((p.x + clampedDx) * 10) / 10,
      y: Math.round((p.y + clampedDy) * 10) / 10,
    };
  });
}

/**
 * Rotates an unlocked piece (or cluster) 90° clockwise around its center.
 */
export function rotatePieceGroup(
  pieces: readonly JigsawPieceState[],
  groupId: number,
  blueprint: JigsawBlueprint,
): JigsawPieceState[] {
  const cluster = pieces.filter((p) => p.groupId === groupId && !p.locked);
  if (cluster.length === 0) return [...pieces];

  if (cluster.length === 1) {
    return pieces.map((p) =>
      p.groupId === groupId && !p.locked
        ? { ...p, rotation: normalizeRotation(p.rotation + 90) }
        : p,
    );
  }

  // Rotate multi-piece cluster around its centroid
  const halfW = blueprint.pieceWidth / 2;
  const halfH = blueprint.pieceHeight / 2;
  let cx = 0;
  let cy = 0;
  for (const p of cluster) {
    cx += p.x + halfW;
    cy += p.y + halfH;
  }
  cx /= cluster.length;
  cy /= cluster.length;

  return pieces.map((p) => {
    if (p.groupId !== groupId || p.locked) return p;
    const relX = p.x + halfW - cx;
    const relY = p.y + halfH - cy;
    // 90° clockwise: (x, y) -> (-y, x)
    const nextCenterX = cx - relY;
    const nextCenterY = cy + relX;
    const clamped = clampBoardCoord(nextCenterX - halfW, nextCenterY - halfH);
    return {
      ...p,
      x: clamped.x,
      y: clamped.y,
      rotation: normalizeRotation(p.rotation + 90),
    };
  });
}

export interface SnapResult {
  pieces: JigsawPieceState[];
  newlyLockedIds: number[];
  mergedCount: number;
  snapped: boolean;
  affectedPieceIds: number[];
}

/**
 * Evaluates snapping after a piece/cluster is dropped:
 * 1. If the group is upright (rotation === 0) and within tolerance of its true
 *    board slot, snaps and permanently locks the entire group onto the board.
 * 2. Otherwise, checks all 4 cardinal neighbors of every piece in the group:
 *    - If an adjacent piece is already locked and matches offset, snaps & locks the group!
 *    - If an adjacent unlocked piece has rotation === 0 and matches offset, merges the clusters!
 */
export function trySnapAndMerge(
  pieces: readonly JigsawPieceState[],
  movedGroupId: number,
  blueprint: JigsawBlueprint,
  placedByUid: string,
  customTolerance?: number,
): SnapResult {
  const cfg = getDifficultyConfig(blueprint.difficulty);
  const tolerance =
    customTolerance ?? Math.min(blueprint.pieceWidth, blueprint.pieceHeight) * cfg.snapToleranceRatio;

  const next = pieces.map((p) => ({ ...p }));
  const byIndex = new Map<number, JigsawPieceState>();
  for (const p of next) {
    byIndex.set(p.pieceIndex, p);
  }

  const groupMembers = next.filter((p) => p.groupId === movedGroupId && !p.locked);
  if (groupMembers.length === 0) {
    return { pieces: next, newlyLockedIds: [], mergedCount: 0, snapped: false, affectedPieceIds: [] };
  }

  // Only upright pieces can lock to the board or merge with upright neighbors
  if (groupMembers[0].rotation !== 0) {
    return { pieces: next, newlyLockedIds: [], mergedCount: 0, snapped: false, affectedPieceIds: [] };
  }

  // 1. Check direct snap to board slot
  let snapToBoard = false;
  for (const p of groupMembers) {
    const bp = blueprint.pieces[p.pieceIndex];
    const dist = Math.hypot(p.x - bp.targetX, p.y - bp.targetY);
    if (dist <= tolerance) {
      snapToBoard = true;
      break;
    }
  }

  if (snapToBoard) {
    const newlyLockedIds: number[] = [];
    for (const p of groupMembers) {
      const bp = blueprint.pieces[p.pieceIndex];
      p.x = bp.targetX;
      p.y = bp.targetY;
      p.rotation = 0;
      p.locked = true;
      p.groupId = p.pieceIndex;
      p.placedByUid = p.placedByUid || placedByUid;
      p.heldByUid = '';
      p.heldExpiresAtMs = 0;
      p.zIndex = 0;
      newlyLockedIds.push(p.pieceIndex);
    }
    return {
      pieces: next,
      newlyLockedIds,
      mergedCount: 0,
      snapped: true,
      affectedPieceIds: newlyLockedIds,
    };
  }

  // 2. Check snap against cardinal neighbors (locked or unlocked)
  const dirs: ReadonlyArray<[number, number]> = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
  ];

  let mergedCount = 0;
  let lockedViaNeighbor = false;
  const newlyLockedIds: number[] = [];
  const affectedSet = new Set<number>(groupMembers.map((p) => p.pieceIndex));
  let currentGroupId = movedGroupId;

  // Iterate until no additional neighbors snap in this drop
  let changed = true;
  let guard = 0;
  while (changed && guard < 8) {
    changed = false;
    guard++;
    const activeCluster = next.filter((p) => p.groupId === currentGroupId && !p.locked);
    if (activeCluster.length === 0) break;

    for (const p of activeCluster) {
      for (const [dr, dc] of dirs) {
        const nr = p.row + dr;
        const nc = p.col + dc;
        if (nr < 0 || nr >= blueprint.rows || nc < 0 || nc >= blueprint.cols) continue;
        const neighborIdx = nr * blueprint.cols + nc;
        const neighbor = byIndex.get(neighborIdx);
        if (!neighbor) continue;
        if (!neighbor.locked && neighbor.groupId === currentGroupId) continue;
        if (neighbor.rotation !== 0) continue;

        const expectedX = neighbor.x - dc * blueprint.pieceWidth;
        const expectedY = neighbor.y - dr * blueprint.pieceHeight;
        const dist = Math.hypot(p.x - expectedX, p.y - expectedY);

        if (dist <= tolerance) {
          if (neighbor.locked) {
            // Lock entire active cluster directly to true board coordinates
            for (const m of activeCluster) {
              const bp = blueprint.pieces[m.pieceIndex];
              m.x = bp.targetX;
              m.y = bp.targetY;
              m.rotation = 0;
              m.locked = true;
              m.groupId = m.pieceIndex;
              m.placedByUid = m.placedByUid || placedByUid;
              m.heldByUid = '';
              m.heldExpiresAtMs = 0;
              m.zIndex = 0;
              newlyLockedIds.push(m.pieceIndex);
              affectedSet.add(m.pieceIndex);
            }
            lockedViaNeighbor = true;
            changed = false;
            break;
          } else {
            // Merge unlocked neighbor's cluster into active cluster
            const shiftX = expectedX - p.x;
            const shiftY = expectedY - p.y;
            const targetGroupId = Math.min(currentGroupId, neighbor.groupId);
            const neighborGroupId = neighbor.groupId;

            for (const m of activeCluster) {
              const clamped = clampBoardCoord(m.x + shiftX, m.y + shiftY);
              m.x = clamped.x;
              m.y = clamped.y;
              m.groupId = targetGroupId;
              affectedSet.add(m.pieceIndex);
            }
            for (const other of next) {
              if (!other.locked && other.groupId === neighborGroupId) {
                other.groupId = targetGroupId;
                affectedSet.add(other.pieceIndex);
              }
            }
            currentGroupId = targetGroupId;
            mergedCount++;
            changed = true;
            break;
          }
        }
      }
      if (changed || lockedViaNeighbor) break;
    }
  }

  return {
    pieces: next,
    newlyLockedIds,
    mergedCount,
    snapped: lockedViaNeighbor || mergedCount > 0,
    affectedPieceIds: Array.from(affectedSet),
  };
}

/**
 * Deterministic, bounded score calculation verifiable on all clients.
 */
export function computeJigsawScore(params: {
  placedCount: number;
  totalPieces: number;
  difficulty: JigsawDifficultyId;
  comboCount: number;
  hintsUsed: number;
  elapsedSec: number;
  completed: boolean;
}): number {
  const cfg = getDifficultyConfig(params.difficulty);
  const clampedPlaced = Math.max(0, Math.min(params.totalPieces, Math.floor(params.placedCount)));
  const clampedHints = Math.max(0, Math.min(MAX_JIGSAW_HINTS, Math.floor(params.hintsUsed)));
  const clampedCombo = Math.max(0, Math.min(params.totalPieces, Math.floor(params.comboCount)));

  const basePerPiece = 100 * cfg.scoreMultiplier;
  const piecePoints = clampedPlaced * basePerPiece;
  const comboBonus = clampedCombo * 20 * cfg.scoreMultiplier;
  const hintPenalty = clampedHints * 180;

  let completionBonus = 0;
  if (params.completed && clampedPlaced >= params.totalPieces) {
    // Expected par time scales cleanly with piece count
    const parSec = Math.max(45, params.totalPieces * 9);
    const speedRatio = Math.max(0, Math.min(1, (parSec * 2 - Math.max(1, params.elapsedSec)) / (parSec * 2)));
    completionBonus = Math.round((800 + 1800 * speedRatio) * cfg.scoreMultiplier);
  }

  const raw = Math.round(piecePoints + comboBonus + completionBonus - hintPenalty);
  return Math.max(0, Math.min(MAX_JIGSAW_SCORE, raw));
}

export interface BattleRankingEntry {
  uid: string;
  placedCount: number;
  percent: number;
  score: number;
  completed: boolean;
  completedAtMs: number;
  rank: number;
}

/**
 * Authoritative deterministic ranking & winner resolution for Competitive Friend Battle:
 * 1. Completed players rank above incomplete players (earlier completedAtMs wins tie).
 * 2. Otherwise higher verified `placedCount`, then higher `score`, then stable uid tie-breaker.
 */
export function rankBattlePlayers(
  progressList: readonly JigsawPlayerProgressDoc[],
  totalPieces: number,
): BattleRankingEntry[] {
  const sorted = [...progressList].sort((a, b) => {
    if (a.completed !== b.completed) return a.completed ? -1 : 1;
    if (a.completed && b.completed) {
      if (a.completedAtMs !== b.completedAtMs) {
        return (a.completedAtMs || Number.MAX_SAFE_INTEGER) - (b.completedAtMs || Number.MAX_SAFE_INTEGER);
      }
    }
    if (b.placedCount !== a.placedCount) return b.placedCount - a.placedCount;
    if (b.score !== a.score) return b.score - a.score;
    return a.uid.localeCompare(b.uid);
  });

  return sorted.map((p, idx) => ({
    uid: p.uid,
    placedCount: p.placedCount,
    percent: totalPieces > 0 ? Math.min(100, Math.round((p.placedCount / totalPieces) * 100)) : 0,
    score: p.score,
    completed: p.completed,
    completedAtMs: p.completedAtMs,
    rank: idx + 1,
  }));
}

export function determineBattleWinner(
  progressList: readonly JigsawPlayerProgressDoc[],
  totalPieces: number,
): string {
  const ranked = rankBattlePlayers(progressList, totalPieces);
  return ranked.length > 0 ? ranked[0].uid : '';
}

export interface CoopContributionEntry {
  uid: string;
  placedCount: number;
  percent: number;
  score: number;
}

/**
 * Computes per-player contribution breakdown in Cooperative Mode based on
 * who placed each locked piece on the shared board.
 */
export function computeCoopContributions(
  pieces: readonly JigsawPieceState[],
  playerUids: readonly string[],
  difficulty: JigsawDifficultyId,
  elapsedSec: number,
): CoopContributionEntry[] {
  const counts = new Map<string, number>();
  for (const uid of playerUids) {
    counts.set(uid, 0);
  }
  let totalLocked = 0;
  for (const p of pieces) {
    if (p.locked) {
      totalLocked++;
      if (p.placedByUid) {
        counts.set(p.placedByUid, (counts.get(p.placedByUid) || 0) + 1);
      }
    }
  }

  const totalPieces = pieces.length;
  const completed = totalLocked >= totalPieces && totalPieces > 0;

  return Array.from(counts.entries())
    .map(([uid, placedCount]) => ({
      uid,
      placedCount,
      percent: totalPieces > 0 ? Math.round((placedCount / totalPieces) * 100) : 0,
      score: computeJigsawScore({
        placedCount,
        totalPieces,
        difficulty,
        comboCount: Math.floor(placedCount / 3),
        hintsUsed: 0,
        elapsedSec,
        completed: completed && placedCount > 0,
      }),
    }))
    .sort((a, b) => b.placedCount - a.placedCount || a.uid.localeCompare(b.uid));
}

export function formatJigsawTime(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}
