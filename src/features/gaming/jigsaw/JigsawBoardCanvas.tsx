import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Eye,
  EyeOff,
  Image as ImageIcon,
  Lightbulb,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  SlidersHorizontal,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { jigsawAudio, JigsawStudioPreferences } from './jigsawAudio';
import {
  BOARD_FRAME,
  BOARD_WORLD,
  bringGroupToFront,
  buildJigsawPiecePath,
  JigsawBlueprint,
  JigsawPieceState,
  MAX_JIGSAW_HINTS,
  movePieceGroup,
  rotatePieceGroup,
  trySnapAndMerge,
} from './jigsawEngine';
import { JigsawStudioSettingsDrawer } from './JigsawStudioSettingsDrawer';

interface PieceBitmap {
  canvas: HTMLCanvasElement;
  padX: number;
  padY: number;
  drawW: number;
  drawH: number;
}

interface SnapPulse {
  x: number;
  y: number;
  startedAt: number;
  duration: number;
  color: string;
}

export interface JigsawBoardCanvasProps {
  blueprint: JigsawBlueprint;
  sourceCanvas: HTMLCanvasElement | null;
  pieces: JigsawPieceState[];
  currentUid: string;
  playerNames?: Record<string, string>;
  rotationEnabled: boolean;
  isCoop?: boolean;
  paused?: boolean;
  completed?: boolean;
  hintsUsed: number;
  comboCount?: number;
  canRestart?: boolean;
  hasVoiceChat?: boolean;
  onVoiceVolumeChange?: (volume01: number) => void;
  onPiecesChange: (nextPieces: JigsawPieceState[]) => void;
  onDragStartGroup?: (groupPieces: JigsawPieceState[]) => void;
  onDragMoveGroup?: (groupPieces: JigsawPieceState[]) => void;
  onDropGroup?: (result: {
    nextPieces: JigsawPieceState[];
    affectedPieces: JigsawPieceState[];
    newlyLockedIds: number[];
    mergedCount: number;
  }) => void;
  onRotateGroup?: (nextPieces: JigsawPieceState[], rotatedGroupPieces: JigsawPieceState[]) => void;
  onUseHint: () => boolean;
  onTogglePause?: () => void;
  onRestart?: () => void;
}

const PLAYER_BADGE_COLORS = ['#0ea5e9', '#f59e0b', '#ec4899', '#10b981', '#8b5cf6', '#f97316'];

function colorForUid(uid: string): string {
  let hash = 0;
  for (let i = 0; i < uid.length; i++) {
    hash = (hash * 31 + uid.charCodeAt(i)) | 0;
  }
  return PLAYER_BADGE_COLORS[Math.abs(hash) % PLAYER_BADGE_COLORS.length];
}

const WORLD_SPAN_W = BOARD_WORLD.maxX - BOARD_WORLD.minX;
const WORLD_SPAN_H = BOARD_WORLD.maxY - BOARD_WORLD.minY;
const WORLD_CENTER_X = BOARD_FRAME.x + BOARD_FRAME.width / 2;
const WORLD_CENTER_Y = BOARD_FRAME.y + BOARD_FRAME.height / 2 + 20;

/**
 * Stable, Fixed-Camera Nature Puzzle Board Canvas.
 * - Zero automatic zooming, bouncing, or camera drift.
 * - Puzzle board remains fixed in one clear centered position.
 * - Zoom only changes when the player deliberately uses +/- controls or 2-finger pinch.
 */
export const JigsawBoardCanvas: React.FC<JigsawBoardCanvasProps> = ({
  blueprint,
  sourceCanvas,
  pieces,
  currentUid,
  playerNames = {},
  rotationEnabled,
  isCoop = false,
  paused = false,
  completed = false,
  hintsUsed,
  comboCount = 0,
  canRestart = false,
  hasVoiceChat = false,
  onVoiceVolumeChange,
  onPiecesChange,
  onDragStartGroup,
  onDragMoveGroup,
  onDropGroup,
  onRotateGroup,
  onUseHint,
  onTogglePause,
  onRestart,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [prefs, setPrefs] = useState<JigsawStudioPreferences>(() => jigsawAudio.getPreferences());
  useEffect(() => jigsawAudio.subscribePreferences(setPrefs), []);

  // Fixed-position viewport with strictly deliberate user zoom (1.0 = fixed default full view)
  const [viewportSize, setViewportSize] = useState({ width: 960, height: 600 });
  const [userZoom, setUserZoom] = useState(1);
  const [userPan, setUserPan] = useState({ x: 0, y: 0 });
  const [animTick, setAnimTick] = useState(0);

  const [showReferenceModal, setShowReferenceModal] = useState(false);
  const [showSettingsDrawer, setShowSettingsDrawer] = useState(false);
  const [selectedGroupId, setSelectedGroupId] = useState<number | null>(null);
  const [hintPieceIndex, setHintPieceIndex] = useState<number | null>(null);

  const piecesRef = useRef<JigsawPieceState[]>(pieces);
  piecesRef.current = pieces;

  const snapPulsesRef = useRef<SnapPulse[]>([]);
  const activePointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchStartRef = useRef<{ dist: number; startUserZoom: number } | null>(null);

  const dragRef = useRef<{
    kind: 'piece' | 'pan';
    pointerId: number;
    groupId?: number;
    lastScreenX: number;
    lastScreenY: number;
    movedPx: number;
    lastSyncAt: number;
  } | null>(null);

  // Compute deterministic fixed camera from viewport size + deliberate user zoom/pan
  const camera = useMemo(() => {
    const padX = 24;
    const padY = 20;
    const fitW = Math.max(120, viewportSize.width - padX * 2);
    const fitH = Math.max(120, viewportSize.height - padY * 2);
    const baseZoom = Math.max(0.2, Math.min(1.05, Math.min(fitW / 1680, fitH / 1140)));
    const zoom = baseZoom * userZoom;

    // Clamp pan strictly within board world boundaries so the table can never drift off-screen
    const maxPanX = userZoom > 1.01 ? ((WORLD_SPAN_W * zoom) / 2) * 0.55 : 0;
    const maxPanY = userZoom > 1.01 ? ((WORLD_SPAN_H * zoom) / 2) * 0.55 : 0;
    const clampedPanX = Math.max(-maxPanX, Math.min(maxPanX, userPan.x));
    const clampedPanY = Math.max(-maxPanY, Math.min(maxPanY, userPan.y));

    return {
      zoom,
      offsetX: viewportSize.width / 2 - WORLD_CENTER_X * zoom + clampedPanX,
      offsetY: viewportSize.height / 2 - WORLD_CENTER_Y * zoom + clampedPanY,
    };
  }, [viewportSize.width, viewportSize.height, userZoom, userPan.x, userPan.y]);

  const cameraRef = useRef(camera);
  cameraRef.current = camera;

  // Reset user zoom to 100% only when switching to a brand new puzzle seed
  useEffect(() => {
    setUserZoom(1);
    setUserPan({ x: 0, y: 0 });
    setSelectedGroupId(null);
    setHintPieceIndex(null);
  }, [blueprint.seed, blueprint.totalPieces]);

  // Measure container cleanly without triggering zoom animations
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      const w = Math.max(300, Math.round(rect.width));
      const h = Math.max(380, Math.round(rect.height));
      setViewportSize((prev) => (prev.width === w && prev.height === h ? prev : { width: w, height: h }));
    };

    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Pre-render razor-sharp interlocking die-cut piece bitmaps from the high-res photograph
  const bitmaps = useMemo<Map<number, PieceBitmap>>(() => {
    const map = new Map<number, PieceBitmap>();
    if (!sourceCanvas || typeof document === 'undefined') return map;

    const pw = blueprint.pieceWidth;
    const ph = blueprint.pieceHeight;
    const tabMargin = Math.ceil(Math.min(pw, ph) * 0.34);
    const scale = blueprint.totalPieces >= 96 ? 1.35 : 1.75;
    const imgScaleX = sourceCanvas.width / BOARD_FRAME.width;
    const imgScaleY = sourceCanvas.height / BOARD_FRAME.height;

    for (const bp of blueprint.pieces) {
      const drawW = pw + tabMargin * 2;
      const drawH = ph + tabMargin * 2;
      const off = document.createElement('canvas');
      off.width = Math.max(8, Math.ceil(drawW * scale));
      off.height = Math.max(8, Math.ceil(drawH * scale));
      const octx = off.getContext('2d');
      if (!octx) continue;

      octx.save();
      octx.scale(scale, scale);
      octx.translate(tabMargin, tabMargin);

      // Clip exact interlocking piece silhouette and render photographic segment
      octx.beginPath();
      buildJigsawPiecePath(octx, pw, ph, bp.edges);
      octx.save();
      octx.clip();

      const srcX = (bp.col * pw - tabMargin) * imgScaleX;
      const srcY = (bp.row * ph - tabMargin) * imgScaleY;
      const srcW = drawW * imgScaleX;
      const srcH = drawH * imgScaleY;
      octx.drawImage(sourceCanvas, srcX, srcY, srcW, srcH, -tabMargin, -tabMargin, drawW, drawH);

      // Subtle natural cut-edge highlight (top-left) and edge depth (bottom-right)
      octx.save();
      octx.translate(-0.75, -0.75);
      octx.beginPath();
      buildJigsawPiecePath(octx, pw, ph, bp.edges);
      octx.strokeStyle = 'rgba(255, 255, 255, 0.42)';
      octx.lineWidth = 1.6;
      octx.stroke();
      octx.restore();

      octx.save();
      octx.translate(0.9, 0.9);
      octx.beginPath();
      buildJigsawPiecePath(octx, pw, ph, bp.edges);
      octx.strokeStyle = 'rgba(0, 0, 0, 0.45)';
      octx.lineWidth = 1.6;
      octx.stroke();
      octx.restore();

      octx.restore();

      // Clean die-cut seam outline
      octx.beginPath();
      buildJigsawPiecePath(octx, pw, ph, bp.edges);
      octx.strokeStyle = 'rgba(15, 23, 42, 0.5)';
      octx.lineWidth = 0.9;
      octx.stroke();

      octx.restore();
      map.set(bp.index, {
        canvas: off,
        padX: tabMargin,
        padY: tabMargin,
        drawW,
        drawH,
      });
    }

    return map;
  }, [sourceCanvas, blueprint]);

  const referenceDataUrl = useMemo(() => {
    if (!sourceCanvas) return '';
    try {
      return sourceCanvas.toDataURL('image/jpeg', 0.9);
    } catch {
      return '';
    }
  }, [sourceCanvas]);

  // Clear hint once the hinted piece locks
  useEffect(() => {
    if (hintPieceIndex === null) return;
    const p = pieces.find((item) => item.pieceIndex === hintPieceIndex);
    if (!p || p.locked) {
      setHintPieceIndex(null);
    }
  }, [pieces, hintPieceIndex]);

  const screenToWorld = useCallback((sx: number, sy: number) => {
    const cam = cameraRef.current;
    return {
      x: (sx - cam.offsetX) / cam.zoom,
      y: (sy - cam.offsetY) / cam.zoom,
    };
  }, []);

  // Deliberate zoom button handlers (stepped, clean, never auto-triggered)
  const handleZoomIn = useCallback(() => {
    setUserZoom((z) => Math.min(2.2, Number((z + 0.25).toFixed(2))));
  }, []);

  const handleZoomOut = useCallback(() => {
    setUserZoom((z) => {
      const next = Math.max(1, Number((z - 0.25).toFixed(2)));
      if (next <= 1.01) setUserPan({ x: 0, y: 0 });
      return next;
    });
  }, []);

  const handleResetZoom = useCallback(() => {
    setUserZoom(1);
    setUserPan({ x: 0, y: 0 });
  }, []);

  // Hit-test unlocked pieces from highest zIndex downwards
  const hitTestPiece = useCallback(
    (worldX: number, worldY: number): JigsawPieceState | null => {
      const sorted = [...piecesRef.current]
        .filter((p) => !p.locked)
        .sort((a, b) => b.zIndex - a.zIndex);

      const pw = blueprint.pieceWidth;
      const ph = blueprint.pieceHeight;
      const margin = Math.min(pw, ph) * 0.2;

      for (const p of sorted) {
        const cx = p.x + pw / 2;
        const cy = p.y + ph / 2;
        const dx = worldX - cx;
        const dy = worldY - cy;
        const rad = (-p.rotation * Math.PI) / 180;
        const localX = dx * Math.cos(rad) - dy * Math.sin(rad) + pw / 2;
        const localY = dx * Math.sin(rad) + dy * Math.cos(rad) + ph / 2;

        if (
          localX >= -margin &&
          localX <= pw + margin &&
          localY >= -margin &&
          localY <= ph + margin
        ) {
          return p;
        }
      }
      return null;
    },
    [blueprint.pieceWidth, blueprint.pieceHeight],
  );

  const triggerSnapPulse = useCallback(
    (pieceIds: number[], isLock: boolean) => {
      const now = performance.now();
      for (const id of pieceIds) {
        const bp = blueprint.pieces[id];
        const piece = piecesRef.current.find((p) => p.pieceIndex === id);
        if (!bp) continue;
        snapPulsesRef.current.push({
          x: (isLock ? bp.targetX : piece?.x ?? bp.targetX) + blueprint.pieceWidth / 2,
          y: (isLock ? bp.targetY : piece?.y ?? bp.targetY) + blueprint.pieceHeight / 2,
          startedAt: now,
          duration: 420,
          color: isLock ? '#34d399' : '#38bdf8',
        });
      }
      setAnimTick((t) => (t + 1) % 100000);
    },
    [blueprint],
  );

  // Trigger a clean hint highlight WITHOUT moving or zooming the camera
  const handleHintClick = useCallback(() => {
    if (paused || completed || hintsUsed >= MAX_JIGSAW_HINTS) return;
    const unplaced = piecesRef.current.filter((p) => !p.locked);
    if (unplaced.length === 0) return;

    const now = Date.now();
    const available = unplaced.filter(
      (p) => !p.heldByUid || p.heldByUid === currentUid || p.heldExpiresAtMs < now,
    );
    const chosen = available[0] || unplaced[0];
    if (!chosen) return;

    const accepted = onUseHint();
    if (!accepted) return;

    jigsawAudio.play('hint');
    setHintPieceIndex(chosen.pieceIndex);
    setSelectedGroupId(chosen.groupId);
    onPiecesChange(bringGroupToFront(piecesRef.current, chosen.groupId));
  }, [paused, completed, hintsUsed, currentUid, onUseHint, onPiecesChange]);

  const handleRotateSelected = useCallback(() => {
    if (!rotationEnabled || paused || completed || selectedGroupId === null) return;
    const targetGroup = piecesRef.current.filter(
      (p) => p.groupId === selectedGroupId && !p.locked,
    );
    if (targetGroup.length === 0) return;
    const now = Date.now();
    if (
      isCoop &&
      targetGroup.some(
        (p) => p.heldByUid && p.heldByUid !== currentUid && p.heldExpiresAtMs > now,
      )
    ) {
      return;
    }

    const rotated = rotatePieceGroup(piecesRef.current, selectedGroupId, blueprint);
    const snapRes = trySnapAndMerge(rotated, selectedGroupId, blueprint, currentUid);
    if (snapRes.newlyLockedIds.length > 0) {
      const allLocked = snapRes.pieces.every((p) => p.locked);
      jigsawAudio.play(allLocked ? 'complete' : 'snap_lock', { combo: comboCount + 1 });
      triggerSnapPulse(snapRes.newlyLockedIds, true);
      onDropGroup?.({
        nextPieces: snapRes.pieces,
        affectedPieces: snapRes.pieces.filter((p) => snapRes.affectedPieceIds.includes(p.pieceIndex)),
        newlyLockedIds: snapRes.newlyLockedIds,
        mergedCount: snapRes.mergedCount,
      });
    } else {
      jigsawAudio.play('rotate');
      onPiecesChange(snapRes.pieces);
      const updatedGroup = snapRes.pieces.filter((p) => p.groupId === selectedGroupId);
      onRotateGroup?.(snapRes.pieces, updatedGroup);
    }
  }, [
    rotationEnabled,
    paused,
    completed,
    selectedGroupId,
    isCoop,
    currentUid,
    blueprint,
    comboCount,
    triggerSnapPulse,
    onDropGroup,
    onPiecesChange,
    onRotateGroup,
  ]);

  // Pointer Events (Smooth Piece Drag + Deliberate 2-Finger Pinch Zoom; Board Fixed at 100%)
  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (paused || completed) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;

    canvas.setPointerCapture(e.pointerId);
    activePointersRef.current.set(e.pointerId, { x: sx, y: sy });

    // Deliberate 2-finger pinch zoom on touchscreens
    if (activePointersRef.current.size === 2) {
      dragRef.current = null;
      const pts = Array.from(activePointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      pinchStartRef.current = {
        dist: Math.max(12, dist),
        startUserZoom: userZoom,
      };
      return;
    }

    const world = screenToWorld(sx, sy);
    const hit = hitTestPiece(world.x, world.y);

    if (hit) {
      const now = Date.now();
      const groupMembers = piecesRef.current.filter((p) => p.groupId === hit.groupId && !p.locked);
      const blockedByOther =
        isCoop &&
        groupMembers.some(
          (p) => p.heldByUid && p.heldByUid !== currentUid && p.heldExpiresAtMs > now,
        );

      if (blockedByOther) return;

      jigsawAudio.play('pickup');
      const raised = bringGroupToFront(piecesRef.current, hit.groupId);
      piecesRef.current = raised;
      onPiecesChange(raised);
      setSelectedGroupId(hit.groupId);

      const raisedGroup = raised.filter((p) => p.groupId === hit.groupId && !p.locked);
      onDragStartGroup?.(raisedGroup);

      dragRef.current = {
        kind: 'piece',
        pointerId: e.pointerId,
        groupId: hit.groupId,
        lastScreenX: sx,
        lastScreenY: sy,
        movedPx: 0,
        lastSyncAt: performance.now(),
      };
    } else {
      setSelectedGroupId(null);
      // Only allow panning when the player has deliberately zoomed in above 100%
      if (userZoom > 1.02) {
        dragRef.current = {
          kind: 'pan',
          pointerId: e.pointerId,
          lastScreenX: sx,
          lastScreenY: sy,
          movedPx: 0,
          lastSyncAt: 0,
        };
      }
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;

    if (activePointersRef.current.has(e.pointerId)) {
      activePointersRef.current.set(e.pointerId, { x: sx, y: sy });
    }

    // Deliberate 2-finger pinch zoom
    if (activePointersRef.current.size === 2 && pinchStartRef.current) {
      const pts = Array.from(activePointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const nextZoom = Math.max(
        1,
        Math.min(2.2, Number((pinchStartRef.current.startUserZoom * (dist / pinchStartRef.current.dist)).toFixed(2))),
      );
      setUserZoom(nextZoom);
      if (nextZoom <= 1.01) setUserPan({ x: 0, y: 0 });
      return;
    }

    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;

    const dxScreen = sx - drag.lastScreenX;
    const dyScreen = sy - drag.lastScreenY;
    drag.lastScreenX = sx;
    drag.lastScreenY = sy;
    drag.movedPx += Math.hypot(dxScreen, dyScreen);

    if (drag.kind === 'pan') {
      setUserPan((prev) => ({
        x: prev.x + dxScreen,
        y: prev.y + dyScreen,
      }));
      return;
    }

    if (drag.kind === 'piece' && drag.groupId !== undefined) {
      const dxWorld = dxScreen / cameraRef.current.zoom;
      const dyWorld = dyScreen / cameraRef.current.zoom;
      const moved = movePieceGroup(piecesRef.current, drag.groupId, dxWorld, dyWorld);
      piecesRef.current = moved;
      onPiecesChange(moved);

      const now = performance.now();
      if (isCoop && onDragMoveGroup && now - drag.lastSyncAt > 160) {
        drag.lastSyncAt = now;
        const movedGroup = moved.filter((p) => p.groupId === drag.groupId && !p.locked);
        onDragMoveGroup(movedGroup);
      }
    }
  };

  const finishPointerDrag = (e: React.PointerEvent<HTMLCanvasElement>) => {
    activePointersRef.current.delete(e.pointerId);
    if (activePointersRef.current.size < 2) {
      pinchStartRef.current = null;
    }

    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    dragRef.current = null;

    if (drag.kind === 'piece' && drag.groupId !== undefined) {
      let working = piecesRef.current;

      if (rotationEnabled && drag.movedPx < 8) {
        working = rotatePieceGroup(working, drag.groupId, blueprint);
        jigsawAudio.play('rotate');
      }

      const snapRes = trySnapAndMerge(working, drag.groupId, blueprint, currentUid);
      piecesRef.current = snapRes.pieces;
      onPiecesChange(snapRes.pieces);

      if (snapRes.newlyLockedIds.length > 0) {
        const allLocked = snapRes.pieces.every((p) => p.locked);
        jigsawAudio.play(allLocked ? 'complete' : 'snap_lock', {
          combo: comboCount + snapRes.newlyLockedIds.length,
        });
        triggerSnapPulse(snapRes.newlyLockedIds, true);
        setSelectedGroupId(null);
      } else if (snapRes.mergedCount > 0) {
        jigsawAudio.play('merge');
        triggerSnapPulse(snapRes.affectedPieceIds.slice(0, 3), false);
      }

      const affectedSet = new Set(snapRes.affectedPieceIds);
      const groupMembersNow = snapRes.pieces.filter(
        (p) => p.groupId === drag.groupId || affectedSet.has(p.pieceIndex),
      );
      onDropGroup?.({
        nextPieces: snapRes.pieces,
        affectedPieces: groupMembersNow,
        newlyLockedIds: snapRes.newlyLockedIds,
        mergedCount: snapRes.mergedCount,
      });
    }
  };

  // Crisp, lightweight render loop (0 idle frames when nothing is pulsing)
  useEffect(() => {
    let rafId = 0;

    const draw = () => {
      const animNow = performance.now();
      const canvas = canvasRef.current;
      if (!canvas) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetW = Math.round(viewportSize.width * dpr);
      const targetH = Math.round(viewportSize.height * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.save();
      ctx.scale(dpr, dpr);

      // Calm deep evergreen-slate matte puzzle table (high contrast for nature photography)
      const bgGrad = ctx.createRadialGradient(
        viewportSize.width * 0.5,
        viewportSize.height * 0.45,
        40,
        viewportSize.width * 0.5,
        viewportSize.height * 0.5,
        Math.max(viewportSize.width, viewportSize.height) * 0.8,
      );
      bgGrad.addColorStop(0, '#13201d');
      bgGrad.addColorStop(1, '#08100e');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, viewportSize.width, viewportSize.height);

      // Apply stable camera transform
      const cam = cameraRef.current;
      ctx.translate(cam.offsetX, cam.offsetY);
      ctx.scale(cam.zoom, cam.zoom);

      // Clean recessed puzzle frame
      ctx.save();
      ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
      ctx.shadowBlur = 32;
      ctx.shadowOffsetY = 12;
      ctx.fillStyle = '#0d1715';
      ctx.beginPath();
      ctx.roundRect(
        BOARD_FRAME.x - 16,
        BOARD_FRAME.y - 16,
        BOARD_FRAME.width + 32,
        BOARD_FRAME.height + 32,
        14,
      );
      ctx.fill();
      ctx.restore();

      ctx.fillStyle = '#070e0c';
      ctx.fillRect(BOARD_FRAME.x, BOARD_FRAME.y, BOARD_FRAME.width, BOARD_FRAME.height);

      ctx.strokeStyle = 'rgba(209, 250, 229, 0.24)';
      ctx.lineWidth = 2;
      ctx.strokeRect(
        BOARD_FRAME.x - 1,
        BOARD_FRAME.y - 1,
        BOARD_FRAME.width + 2,
        BOARD_FRAME.height + 2,
      );

      // Optional faint guide photo or subtle grid lines
      if (prefs.showGhostGuide && sourceCanvas) {
        ctx.save();
        ctx.globalAlpha = 0.22;
        ctx.drawImage(
          sourceCanvas,
          BOARD_FRAME.x,
          BOARD_FRAME.y,
          BOARD_FRAME.width,
          BOARD_FRAME.height,
        );
        ctx.restore();
      } else {
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
        ctx.lineWidth = 1;
        for (let c = 1; c < blueprint.cols; c++) {
          const x = BOARD_FRAME.x + c * blueprint.pieceWidth;
          ctx.beginPath();
          ctx.moveTo(x, BOARD_FRAME.y);
          ctx.lineTo(x, BOARD_FRAME.y + BOARD_FRAME.height);
          ctx.stroke();
        }
        for (let r = 1; r < blueprint.rows; r++) {
          const y = BOARD_FRAME.y + r * blueprint.pieceHeight;
          ctx.beginPath();
          ctx.moveTo(BOARD_FRAME.x, y);
          ctx.lineTo(BOARD_FRAME.x + BOARD_FRAME.width, y);
          ctx.stroke();
        }
      }

      // Draw locked pieces flush first, then loose pieces sorted by zIndex
      const allPieces = piecesRef.current;
      const lockedList: JigsawPieceState[] = [];
      const unlockedList: JigsawPieceState[] = [];
      for (const p of allPieces) {
        if (p.locked) lockedList.push(p);
        else unlockedList.push(p);
      }
      unlockedList.sort((a, b) => a.zIndex - b.zIndex);

      const pw = blueprint.pieceWidth;
      const ph = blueprint.pieceHeight;
      const nowEpoch = Date.now();

      const drawPiece = (p: JigsawPieceState, isLocked: boolean) => {
        const bmp = bitmaps.get(p.pieceIndex);
        if (!bmp) return;

        const isDraggingThis =
          dragRef.current?.kind === 'piece' && dragRef.current.groupId === p.groupId;
        const isSelected = !isLocked && selectedGroupId === p.groupId;
        const isHeldByTeammate =
          isCoop &&
          !isLocked &&
          p.heldByUid &&
          p.heldByUid !== currentUid &&
          p.heldExpiresAtMs > nowEpoch;

        ctx.save();
        ctx.translate(p.x + pw / 2, p.y + ph / 2);
        if (p.rotation !== 0) {
          ctx.rotate((p.rotation * Math.PI) / 180);
        }

        // Natural resting or lifted shadow (NO bouncing scale distortion!)
        if (isDraggingThis) {
          ctx.shadowColor = 'rgba(0, 0, 0, 0.56)';
          ctx.shadowBlur = 20;
          ctx.shadowOffsetX = 4;
          ctx.shadowOffsetY = 10;
        } else if (!isLocked) {
          ctx.shadowColor = 'rgba(0, 0, 0, 0.38)';
          ctx.shadowBlur = 8;
          ctx.shadowOffsetX = 1;
          ctx.shadowOffsetY = 4;
        }

        ctx.drawImage(
          bmp.canvas,
          -pw / 2 - bmp.padX,
          -ph / 2 - bmp.padY,
          bmp.drawW,
          bmp.drawH,
        );

        if (isHeldByTeammate || isSelected || hintPieceIndex === p.pieceIndex) {
          ctx.shadowColor = 'transparent';
          ctx.translate(-pw / 2, -ph / 2);
          ctx.beginPath();
          buildJigsawPiecePath(ctx, pw, ph, blueprint.pieces[p.pieceIndex].edges);
          if (isHeldByTeammate) {
            ctx.strokeStyle = colorForUid(p.heldByUid);
            ctx.lineWidth = 4;
          } else if (hintPieceIndex === p.pieceIndex) {
            const pulse = 0.55 + 0.45 * Math.sin(animNow / 200);
            ctx.strokeStyle = `rgba(251, 191, 36, ${pulse})`;
            ctx.lineWidth = 4.5;
          } else {
            ctx.strokeStyle = 'rgba(52, 211, 153, 0.9)';
            ctx.lineWidth = 3;
          }
          ctx.stroke();
        }
        ctx.restore();

        if (isHeldByTeammate) {
          const label = (playerNames[p.heldByUid] || 'Teammate').slice(0, 14);
          const badgeColor = colorForUid(p.heldByUid);
          ctx.save();
          ctx.font = 'bold 14px system-ui, sans-serif';
          const textW = ctx.measureText(label).width;
          const bx = p.x + pw / 2 - (textW + 16) / 2;
          const by = p.y - 26;
          ctx.fillStyle = badgeColor;
          ctx.beginPath();
          ctx.roundRect(bx, by, textW + 16, 22, 6);
          ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.textBaseline = 'middle';
          ctx.fillText(label, bx + 8, by + 11);
          ctx.restore();
        }
      };

      for (const p of lockedList) drawPiece(p, true);
      for (const p of unlockedList) drawPiece(p, false);

      // Pulsing hint destination slot on the board
      if (hintPieceIndex !== null) {
        const hbp = blueprint.pieces[hintPieceIndex];
        if (hbp) {
          const pulse = 0.45 + 0.55 * Math.sin(animNow / 200);
          ctx.save();
          ctx.translate(hbp.targetX, hbp.targetY);
          ctx.beginPath();
          buildJigsawPiecePath(ctx, pw, ph, hbp.edges);
          ctx.fillStyle = `rgba(251, 191, 36, ${0.18 * pulse})`;
          ctx.fill();
          ctx.strokeStyle = `rgba(251, 191, 36, ${0.55 + 0.45 * pulse})`;
          ctx.lineWidth = 4;
          ctx.stroke();
          ctx.restore();
        }
      }

      // Subtle clean connection ring feedback on snap/merge (clamped positive radii)
      snapPulsesRef.current = snapPulsesRef.current.filter(
        (s) => animNow - s.startedAt < s.duration,
      );
      for (const sp of snapPulsesRef.current) {
        const t = Math.max(0, Math.min(1, (animNow - sp.startedAt) / sp.duration));
        const radius = Math.max(1, 12 + t * Math.max(pw, ph) * 0.55);
        ctx.save();
        ctx.globalAlpha = Math.max(0, (1 - t) * 0.85);
        ctx.strokeStyle = sp.color;
        ctx.lineWidth = Math.max(1, 3.5 * (1 - t));
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, radius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      ctx.restore();

      if (snapPulsesRef.current.length > 0 || hintPieceIndex !== null) {
        rafId = requestAnimationFrame(draw);
      }
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [
    viewportSize,
    camera,
    pieces,
    bitmaps,
    blueprint,
    sourceCanvas,
    prefs.showGhostGuide,
    selectedGroupId,
    hintPieceIndex,
    isCoop,
    currentUid,
    playerNames,
    animTick,
  ]);

  const hintsRemaining = Math.max(0, MAX_JIGSAW_HINTS - hintsUsed);
  const zoomPercent = Math.round(userZoom * 100);

  return (
    <div className="space-y-3">
      {/* Clean Minimal Board Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-950/75 backdrop-blur-md border border-white/10 px-3 py-2 text-white">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={userZoom <= 1}
            onClick={handleZoomOut}
            aria-label="Zoom out"
            className="h-9 w-9 rounded-lg bg-white/10 hover:bg-white/15 flex items-center justify-center transition-colors disabled:opacity-35"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <button
            type="button"
            disabled={userZoom <= 1}
            onClick={handleResetZoom}
            aria-label="Reset zoom to 100%"
            className="h-9 px-2.5 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-bold tabular-nums transition-colors disabled:opacity-60"
          >
            {zoomPercent}%
          </button>
          <button
            type="button"
            disabled={userZoom >= 2.2}
            onClick={handleZoomIn}
            aria-label="Zoom in"
            className="h-9 w-9 rounded-lg bg-white/10 hover:bg-white/15 flex items-center justify-center transition-colors disabled:opacity-35"
          >
            <ZoomIn className="w-4 h-4" />
          </button>

          {rotationEnabled && (
            <button
              type="button"
              disabled={selectedGroupId === null || paused || completed}
              onClick={handleRotateSelected}
              className="h-9 px-3 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors disabled:opacity-40 ml-1"
            >
              <RotateCw className="w-3.5 h-3.5 text-emerald-400" />
              <span>Rotate</span>
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() =>
              jigsawAudio.updatePreferences({ showGhostGuide: !prefs.showGhostGuide })
            }
            className={`h-9 px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
              prefs.showGhostGuide
                ? 'bg-emerald-500 text-slate-950 font-bold'
                : 'bg-white/10 hover:bg-white/15 text-white'
            }`}
          >
            {prefs.showGhostGuide ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
            <span className="hidden sm:inline">Guide</span>
          </button>

          <button
            type="button"
            onClick={() => setShowReferenceModal(true)}
            className="h-9 px-3 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
          >
            <ImageIcon className="w-3.5 h-3.5 text-emerald-400" />
            <span className="hidden sm:inline">Picture</span>
          </button>

          <button
            type="button"
            disabled={hintsRemaining <= 0 || paused || completed}
            onClick={handleHintClick}
            className="h-9 px-3 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors disabled:opacity-40"
          >
            <Lightbulb className="w-3.5 h-3.5 text-amber-400" />
            <span className="tabular-nums">Hint ({hintsRemaining})</span>
          </button>

          <button
            type="button"
            onClick={() => setShowSettingsDrawer(true)}
            aria-label="Settings"
            className="h-9 px-3 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Settings</span>
          </button>

          {onTogglePause && !completed && (
            <button
              type="button"
              onClick={onTogglePause}
              aria-label={paused ? 'Resume' : 'Pause'}
              className="h-9 w-9 rounded-lg bg-white/10 hover:bg-white/15 flex items-center justify-center transition-colors"
            >
              {paused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
            </button>
          )}

          {canRestart && onRestart && (
            <button
              type="button"
              onClick={onRestart}
              aria-label="Restart puzzle"
              className="h-9 w-9 rounded-lg bg-white/10 hover:bg-rose-500/25 hover:text-rose-300 flex items-center justify-center transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Stable Fixed-Position Puzzle Board Canvas */}
      <div
        ref={containerRef}
        className="relative w-full h-[66vh] min-h-[420px] max-h-[760px] rounded-2xl overflow-hidden border border-white/12 select-none shadow-2xl bg-[#08100e]"
      >
        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={finishPointerDrag}
          onPointerCancel={finishPointerDrag}
          className="w-full h-full block touch-none cursor-grab active:cursor-grabbing"
        />

        {/* Pause Veil */}
        {paused && !completed && (
          <div className="absolute inset-0 bg-slate-950/80 backdrop-blur-md flex flex-col items-center justify-center gap-4 p-6 text-center text-white">
            <h3 className="text-xl font-bold tracking-tight">Paused</h3>
            {onTogglePause && (
              <button
                type="button"
                onClick={onTogglePause}
                className="h-12 px-8 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-sm font-bold inline-flex items-center gap-2 transition-colors"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Resume</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Reference Photograph Modal */}
      {showReferenceModal && referenceDataUrl && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Reference nature photograph"
          onClick={() => setShowReferenceModal(false)}
        >
          <div
            className="max-w-3xl w-full rounded-2xl border border-white/15 bg-slate-950 overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between text-white">
              <span className="text-sm font-bold">Original Picture</span>
              <button
                type="button"
                onClick={() => setShowReferenceModal(false)}
                aria-label="Close picture preview"
                className="w-9 h-9 rounded-lg bg-white/10 hover:bg-white/15 flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-3 bg-black flex items-center justify-center">
              <img
                src={referenceDataUrl}
                alt="Complete reference photograph"
                referrerPolicy="no-referrer"
                className="w-full h-auto max-h-[75vh] object-contain rounded-xl"
              />
            </div>
          </div>
        </div>
      )}

      {/* Focused Settings Drawer */}
      <JigsawStudioSettingsDrawer
        open={showSettingsDrawer}
        onClose={() => setShowSettingsDrawer(false)}
        hasVoiceChat={hasVoiceChat}
        onVoiceVolumeChange={onVoiceVolumeChange}
      />
    </div>
  );
};
