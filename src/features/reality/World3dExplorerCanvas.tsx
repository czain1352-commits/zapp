import React, { useEffect, useRef } from 'react';
import { renderRealityBackground } from './backgroundLibrary';
import {
  ArSettings,
  clampWorld3dCamera,
  ResolvedQualityTier,
  World3dCameraPose,
} from './realityTypes';
import { getWorld3dById } from './worlds3dMeta';
import { getPresetById } from './backgroundLibrary';
import { Reality3dEngine } from '../../services/reality3dEngine';

export interface World3dExplorerCanvasProps {
  worldId: string;
  quality: ResolvedQualityTier;
  cameraPose: World3dCameraPose;
  brightnessPct: number;
  arSettings?: ArSettings;
  onChangeCamera: (next: World3dCameraPose) => void;
  onFallbackNotice?: (reason: string) => void;
}

/**
 * Interactive 3D World preview canvas supporting pointer drag rotation & zoom
 * before applying the world to the active call. Automatically falls back to the
 * mapped Phase 1 animated scene if WebGL is unsupported or sluggish.
 */
export const World3dExplorerCanvas: React.FC<World3dExplorerCanvasProps> = ({
  worldId,
  quality,
  cameraPose,
  brightnessPct,
  arSettings,
  onChangeCamera,
  onFallbackNotice,
}) => {
  const displayCanvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<Reality3dEngine | null>(null);
  const dragStateRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    startPose: World3dCameraPose;
  } | null>(null);

  const latestPropsRef = useRef({
    worldId,
    quality,
    cameraPose,
    brightnessPct,
    arSettings,
    onFallbackNotice,
  });
  latestPropsRef.current = {
    worldId,
    quality,
    cameraPose,
    brightnessPct,
    arSettings,
    onFallbackNotice,
  };

  useEffect(() => {
    const engine = new Reality3dEngine();
    engineRef.current = engine;
    let rafId = 0;
    let lastDraw = 0;
    let notifiedFallback = false;

    const tick = (nowMs: number) => {
      const target = displayCanvasRef.current;
      const props = latestPropsRef.current;
      if (target && nowMs - lastDraw >= 38) {
        lastDraw = nowMs;
        const w = target.width || 480;
        const h = target.height || 270;
        const glCanvas = engine.renderFrame({
          worldId: props.worldId,
          quality: props.quality,
          width: w,
          height: h,
          timeSec: nowMs / 1000,
          cameraPose: props.cameraPose,
          brightnessPct: props.brightnessPct,
          arSettings: props.arSettings,
          arLayerFilter: 'all',
        });

        const ctx = target.getContext('2d', { alpha: false });
        if (ctx) {
          if (glCanvas && glCanvas.width > 0 && glCanvas.height > 0) {
            ctx.drawImage(glCanvas, 0, 0, w, h);
          } else {
            const worldMeta = getWorld3dById(props.worldId);
            const fallbackPreset = getPresetById(worldMeta.fallbackPresetId);
            renderRealityBackground(ctx, w, h, fallbackPreset, nowMs / 1000, true, props.brightnessPct);
            if (!notifiedFallback && engine.isFallbackActive()) {
              notifiedFallback = true;
              props.onFallbackNotice?.(engine.getFallbackReason());
            }
          }
        }
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStateRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      startPose: cameraPose,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = dragStateRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    onChangeCamera(
      clampWorld3dCamera({
        yaw: drag.startPose.yaw - dx * 0.45,
        pitch: drag.startPose.pitch + dy * 0.25,
        zoom: drag.startPose.zoom,
      }),
    );
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (dragStateRef.current?.pointerId === e.pointerId) {
      dragStateRef.current = null;
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    }
  };

  return (
    <canvas
      ref={displayCanvasRef}
      width={560}
      height={315}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      aria-label="Interactive 3D world preview — drag to rotate"
      className="w-full h-full object-cover touch-none cursor-grab active:cursor-grabbing select-none"
    />
  );
};
