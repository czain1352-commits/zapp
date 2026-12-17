import React, { useEffect, useRef, useState } from 'react';
import { loadVisualMediaBlob } from '../services/visualMediaStorage';
import { getVisualBackgroundEffectById } from '../theme/visualStudioPresets';
import {
  VisualAnimationSpeed,
  VisualBackgroundConfig,
  VisualBackgroundEffectId,
} from '../theme/visualStudioTypes';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  angle: number;
  spin: number;
  hue: number;
  phase: number;
}

function getSpeedMultiplier(speed: VisualAnimationSpeed): number {
  if (speed === 'off') return 0;
  if (speed === 'slow') return 0.45;
  if (speed === 'lively') return 1.55;
  return 1;
}

function createParticles(
  effectId: VisualBackgroundEffectId,
  width: number,
  height: number,
  count: number,
): Particle[] {
  const list: Particle[] = [];
  for (let i = 0; i < count; i++) {
    const rand = (min: number, max: number) => min + Math.random() * (max - min);
    if (effectId === 'rain') {
      list.push({
        x: rand(0, width),
        y: rand(0, height),
        vx: rand(-1.2, -0.5),
        vy: rand(6.5, 11.5),
        size: rand(10, 22),
        alpha: rand(0.18, 0.48),
        angle: 0,
        spin: 0,
        hue: 205,
        phase: rand(0, Math.PI * 2),
      });
    } else if (effectId === 'snowfall') {
      list.push({
        x: rand(0, width),
        y: rand(0, height),
        vx: rand(-0.4, 0.4),
        vy: rand(0.55, 1.75),
        size: rand(1.8, 5.2),
        alpha: rand(0.35, 0.85),
        angle: 0,
        spin: 0,
        hue: 200,
        phase: rand(0, Math.PI * 2),
      });
    } else if (effectId === 'leaves') {
      list.push({
        x: rand(0, width),
        y: rand(0, height),
        vx: rand(0.4, 1.3),
        vy: rand(0.7, 1.6),
        size: rand(6, 13),
        alpha: rand(0.55, 0.9),
        angle: rand(0, Math.PI * 2),
        spin: rand(-0.025, 0.025),
        hue: [18, 28, 38, 8, 44][i % 5],
        phase: rand(0, Math.PI * 2),
      });
    } else if (effectId === 'clouds') {
      list.push({
        x: rand(-80, width + 80),
        y: rand(height * 0.08, height * 0.85),
        vx: rand(0.16, 0.48),
        vy: 0,
        size: rand(Math.max(55, width * 0.09), Math.max(120, width * 0.22)),
        alpha: rand(0.14, 0.34),
        angle: 0,
        spin: 0,
        hue: 210,
        phase: rand(0, Math.PI * 2),
      });
    } else if (effectId === 'nature') {
      list.push({
        x: rand(0, width),
        y: rand(0, height),
        vx: rand(0.15, 0.5),
        vy: rand(-0.2, 0.35),
        size: rand(2.5, 6.5),
        alpha: rand(0.25, 0.72),
        angle: rand(0, Math.PI * 2),
        spin: rand(-0.015, 0.015),
        hue: [130, 145, 95, 52][i % 4],
        phase: rand(0, Math.PI * 2),
      });
    } else {
      // fireflies / aurora stars
      list.push({
        x: rand(0, width),
        y: rand(0, height),
        vx: rand(-0.35, 0.35),
        vy: rand(-0.3, 0.3),
        size: rand(2, 5),
        alpha: rand(0.25, 0.85),
        angle: 0,
        spin: 0,
        hue: effectId === 'aurora' ? (i % 2 === 0 ? 170 : 275) : 45,
        phase: rand(0, Math.PI * 2),
      });
    }
  }
  return list;
}

export const VisualStudioBackdrop: React.FC<{
  config: VisualBackgroundConfig;
  isDark: boolean;
  animationSpeed: VisualAnimationSpeed;
  lowPerformanceMode: boolean;
  scope?: 'fixed' | 'absolute';
  /** Optional direct object URL for immediate live preview before committing */
  previewVideoUrl?: string | null;
}> = ({
  config,
  isDark,
  animationSpeed,
  lowPerformanceMode,
  scope = 'fixed',
  previewVideoUrl = null,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [resolvedMediaUrl, setResolvedMediaUrl] = useState<string | null>(null);

  const effectDef = getVisualBackgroundEffectById(config.effectId);

  // Hydrate IndexedDB blob URL when user uploaded a video or large image
  useEffect(() => {
    if (previewVideoUrl && config.source === 'video') {
      setResolvedMediaUrl(previewVideoUrl);
      return;
    }
    if ((config.source !== 'video' && config.source !== 'image') || !config.mediaId) {
      setResolvedMediaUrl(null);
      return;
    }

    let cancelled = false;
    let objectUrl: string | null = null;

    loadVisualMediaBlob(config.mediaId).then((blob) => {
      if (cancelled || !blob) return;
      objectUrl = URL.createObjectURL(blob);
      setResolvedMediaUrl(objectUrl);
    });

    return () => {
      cancelled = true;
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [config.mediaId, config.source, previewVideoUrl]);

  // Pause uploaded video cleanly in Low-Performance Mode, animation Off, or hidden tab
  useEffect(() => {
    const vid = videoRef.current;
    if (!vid) return;
    const shouldPause = lowPerformanceMode || animationSpeed === 'off';
    if (shouldPause) {
      vid.pause();
    } else {
      vid.play().catch(() => {
        // Autoplay may wait for gesture; muted playsInline succeeds on mobile
      });
    }

    const onVis = () => {
      if (!videoRef.current) return;
      if (document.hidden || shouldPause) {
        videoRef.current.pause();
      } else {
        videoRef.current.play().catch(() => {});
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [lowPerformanceMode, animationSpeed, resolvedMediaUrl]);

  // Lightweight 2D Canvas animation for built-in environmental effects
  useEffect(() => {
    if (config.source !== 'animated' || config.effectId === 'none') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const speedMult = lowPerformanceMode || prefersReduced ? 0 : getSpeedMultiplier(animationSpeed);

    let rafId = 0;
    let width = 0;
    let height = 0;
    let particles: Particle[] = [];

    const resize = () => {
      const parent = canvas.parentElement;
      const rect = parent ? parent.getBoundingClientRect() : { width: window.innerWidth, height: window.innerHeight };
      // Cap DPR to 1.25 for crisp yet ultra-low GPU overhead on mobile
      const dpr = Math.min(1.25, window.devicePixelRatio || 1);
      width = Math.max(160, Math.round(rect.width));
      height = Math.max(160, Math.round(rect.height));
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const baseCount =
        config.effectId === 'rain'
          ? 52
          : config.effectId === 'clouds'
            ? 9
            : config.effectId === 'leaves'
              ? 22
              : config.effectId === 'snowfall'
                ? 44
                : config.effectId === 'nature'
                  ? 26
                  : 28;
      const scaledCount = scope === 'absolute' ? Math.max(6, Math.round(baseCount * 0.55)) : baseCount;
      particles = createParticles(config.effectId, width, height, scaledCount);
    };

    resize();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
    if (ro && canvas.parentElement) ro.observe(canvas.parentElement);

    let t = 0;
    let lastTs = performance.now();

    const drawFrame = (now: number) => {
      const dt = Math.min(48, now - lastTs) / 16.67;
      lastTs = now;
      t += 0.016 * dt * speedMult;

      ctx.clearRect(0, 0, width, height);

      if (config.effectId === 'ocean') {
        const waveColors = isDark
          ? ['rgba(56,189,248,0.18)', 'rgba(14,165,233,0.22)', 'rgba(99,102,241,0.16)']
          : ['rgba(255,255,255,0.34)', 'rgba(186,230,253,0.42)', 'rgba(56,189,248,0.24)'];
        waveColors.forEach((fill, idx) => {
          ctx.beginPath();
          const baseY = height * (0.56 + idx * 0.13);
          const amp = 14 + idx * 7;
          ctx.moveTo(0, height);
          for (let x = 0; x <= width + 24; x += 24) {
            const y =
              baseY +
              Math.sin(x * (0.008 + idx * 0.002) + t * (1.2 + idx * 0.45) + idx) * amp +
              Math.cos(x * 0.004 - t * 0.7) * (amp * 0.4);
            ctx.lineTo(x, y);
          }
          ctx.lineTo(width, height);
          ctx.closePath();
          ctx.fillStyle = fill;
          ctx.fill();
        });
      } else if (config.effectId === 'aurora') {
        const bands = [
          { y: height * 0.28, color: 'rgba(45, 212, 191, 0.24)', freq: 0.005, amp: 36, offset: 0 },
          { y: height * 0.42, color: 'rgba(56, 189, 248, 0.20)', freq: 0.006, amp: 44, offset: 2 },
          { y: height * 0.54, color: 'rgba(168, 85, 247, 0.22)', freq: 0.0045, amp: 38, offset: 4 },
        ];
        bands.forEach((b) => {
          ctx.beginPath();
          for (let x = 0; x <= width + 20; x += 20) {
            const y = b.y + Math.sin(x * b.freq + t * 0.9 + b.offset) * b.amp;
            if (x === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.lineTo(width, b.y + 110);
          ctx.lineTo(0, b.y + 110);
          ctx.closePath();
          ctx.fillStyle = b.color;
          ctx.fill();
        });
      }

      // Draw particles for all environmental scenes
      for (const p of particles) {
        p.x += p.vx * dt * speedMult;
        p.y += p.vy * dt * speedMult;
        p.angle += p.spin * dt * speedMult;

        if (config.effectId === 'snowfall' || config.effectId === 'leaves') {
          p.x += Math.sin(t * 1.4 + p.phase) * 0.45 * dt * speedMult;
        }

        if (p.y > height + 30) {
          p.y = -24;
          p.x = Math.random() * width;
        } else if (p.y < -30) {
          p.y = height + 24;
        }
        if (p.x > width + p.size + 40) p.x = -p.size - 20;
        if (p.x < -p.size - 40) p.x = width + p.size + 20;

        if (config.effectId === 'rain') {
          ctx.strokeStyle = isDark
            ? `rgba(186, 230, 253, ${p.alpha})`
            : `rgba(51, 65, 85, ${p.alpha * 0.85})`;
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x - 3, p.y + p.size);
          ctx.stroke();
        } else if (config.effectId === 'clouds') {
          const grad = ctx.createRadialGradient(p.x, p.y, p.size * 0.1, p.x, p.y, p.size);
          grad.addColorStop(
            0,
            isDark ? `rgba(224, 231, 255, ${p.alpha})` : `rgba(255, 255, 255, ${Math.min(0.7, p.alpha * 1.9)})`,
          );
          grad.addColorStop(1, 'rgba(255,255,255,0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.ellipse(p.x, p.y, p.size * 1.25, p.size * 0.62, 0, 0, Math.PI * 2);
          ctx.fill();
        } else if (config.effectId === 'leaves') {
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.angle);
          ctx.fillStyle = `hsla(${p.hue}, 82%, ${isDark ? 60 : 52}%, ${p.alpha})`;
          ctx.beginPath();
          ctx.ellipse(0, 0, p.size, p.size * 0.48, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        } else if (config.effectId === 'snowfall') {
          ctx.fillStyle = isDark
            ? `rgba(240, 249, 255, ${p.alpha})`
            : `rgba(255, 255, 255, ${Math.min(0.95, p.alpha + 0.15)})`;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
        } else if (config.effectId === 'nature') {
          const glow = 0.55 + 0.45 * Math.sin(t * 2 + p.phase);
          ctx.fillStyle = `hsla(${p.hue}, 78%, ${isDark ? 68 : 48}%, ${p.alpha * glow})`;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
        } else {
          // fireflies / aurora shimmer
          const pulse = 0.4 + 0.6 * Math.sin(t * 2.4 + p.phase);
          ctx.fillStyle = `hsla(${p.hue}, 92%, ${isDark ? 72 : 55}%, ${p.alpha * pulse})`;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * (0.85 + pulse * 0.35), 0, Math.PI * 2);
          ctx.fill();
        }
      }

      if (speedMult > 0 && !document.hidden) {
        rafId = window.requestAnimationFrame(drawFrame);
      }
    };

    drawFrame(performance.now());

    const onVisibility = () => {
      if (!document.hidden && speedMult > 0) {
        lastTs = performance.now();
        cancelAnimationFrame(rafId);
        rafId = window.requestAnimationFrame(drawFrame);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      cancelAnimationFrame(rafId);
      document.removeEventListener('visibilitychange', onVisibility);
      ro?.disconnect();
    };
  }, [config.source, config.effectId, isDark, animationSpeed, lowPerformanceMode, scope]);

  if (config.source === 'none') {
    return null;
  }

  const filterCss = `brightness(${config.brightness}%)${config.blur > 0 ? ` blur(${config.blur}px)` : ''}`;
  const imageSrc = config.source === 'image' ? config.imageDataUrl || resolvedMediaUrl : null;
  const videoSrc = config.source === 'video' ? resolvedMediaUrl : null;

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none ${scope} inset-0 overflow-hidden z-0 select-none`}
    >
      {/* Base gradient canvas (always present as instant fallback behind video/animation) */}
      <div
        className="absolute inset-0 transition-opacity duration-300"
        style={{
          background: isDark ? effectDef.gradientDark : effectDef.gradientLight,
          filter: config.source === 'animated' ? filterCss : undefined,
        }}
      />

      {/* Uploaded Gallery Image */}
      {config.source === 'image' && imageSrc && (
        <img
          src={imageSrc}
          alt=""
          className="absolute inset-0 w-full h-full object-cover scale-[1.03]"
          style={{ filter: filterCss }}
        />
      )}

      {/* Uploaded Animated Video Background (mobile-safe muted inline loop) */}
      {config.source === 'video' && videoSrc && (
        <video
          ref={videoRef}
          src={videoSrc}
          autoPlay={!lowPerformanceMode && animationSpeed !== 'off'}
          muted
          loop
          playsInline
          preload="metadata"
          className="absolute inset-0 w-full h-full object-cover scale-[1.03]"
          style={{ filter: filterCss }}
        />
      )}

      {/* Built-in Optimized Environmental Canvas Animation */}
      {config.source === 'animated' && config.effectId !== 'none' && (
        <canvas
          ref={canvasRef}
          className="absolute inset-0 w-full h-full"
          style={{ filter: filterCss }}
        />
      )}

      {/* Subtle readability veil so chats, menus, and call controls remain crisp */}
      <div
        className="absolute inset-0"
        style={{
          background: isDark
            ? 'radial-gradient(circle at 50% 0%, rgba(8,10,20,0.14), rgba(6,8,16,0.34))'
            : 'radial-gradient(circle at 50% 0%, rgba(255,255,255,0.12), rgba(240,245,255,0.22))',
        }}
      />
    </div>
  );
};
