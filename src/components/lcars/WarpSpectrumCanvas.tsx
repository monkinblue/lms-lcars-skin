import React, { useEffect, useMemo, useRef } from 'react';
import { formatSampleRate } from '@/lms/seekInterpolation';
import type { LcarsTheme, LcarsVisualizerMode, PlaybackMode } from '@/lms/types';
import { usePlaybackClock } from '@/state/PlaybackClockContext';
import { getLcarsPalette } from './themePalette';

export interface WarpSpectrumCanvasProps {
  mode: PlaybackMode;
  elapsedTime?: number;
  duration: number;
  volume: number;
  muted: boolean;
  trackId?: string;
  sampleRate?: number;
  bitrate?: string;
  codec?: string;
  theme: LcarsTheme;
  visualizerMode: LcarsVisualizerMode;
  motionEffects?: boolean;
  suspended?: boolean;
  variant?: 'deck' | 'screensaver';
  className?: string;
}

const BAND_COUNT = 32;
const FREQ_TICKS = [
  { band: 0, label: '32Hz' },
  { band: 4, label: '64Hz' },
  { band: 8, label: '125Hz' },
  { band: 12, label: '250Hz' },
  { band: 16, label: '500Hz' },
  { band: 20, label: '1kHz' },
  { band: 24, label: '2kHz' },
  { band: 27, label: '4kHz' },
  { band: 29, label: '8kHz' },
  { band: 31, label: '16kHz' },
] as const;

function hashString(input: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

export const WarpSpectrumCanvas: React.FC<WarpSpectrumCanvasProps> = ({
  mode,
  elapsedTime: elapsedTimeProp,
  duration,
  volume,
  muted,
  trackId,
  sampleRate,
  bitrate,
  codec,
  theme,
  visualizerMode,
  motionEffects = true,
  suspended = false,
  variant = 'deck',
  className = '',
}) => {
  const clockElapsed = usePlaybackClock();
  const elapsedTime = elapsedTimeProp ?? clockElapsed;

  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const repaintStaticRef = useRef<(() => void) | null>(null);

  // Memoize track hash once per track change (never per 60 FPS animation frame)
  const trackSeed = useMemo(() => hashString(trackId ?? 'enterprise-d-47'), [trackId]);

  const propsRef = useRef({
    mode,
    elapsedTime,
    duration,
    volume,
    muted,
    trackSeed,
    sampleRate,
    bitrate,
    codec,
    theme,
    visualizerMode,
    motionEffects,
    suspended,
    variant,
  });
  propsRef.current = {
    mode,
    elapsedTime,
    duration,
    volume,
    muted,
    trackSeed,
    sampleRate,
    bitrate,
    codec,
    theme,
    visualizerMode,
    motionEffects,
    suspended,
    variant,
  };

  // Pre-allocated typed arrays — zero GC churn during 60 FPS rendering
  const levelsRef = useRef<Float32Array>(new Float32Array(BAND_COUNT));
  const peaksRef = useRef<Float32Array>(new Float32Array(BAND_COUNT));
  const targetsRef = useRef<Float32Array>(new Float32Array(BAND_COUNT));
  const phaseRef = useRef<number>(0);

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId: number | null = null;
    let lastTimestamp = performance.now();
    let cssW = 0;
    let cssH = 0;
    let dpr = 1;

    // Cache prefers-reduced-motion via matchMedia 'change' event (never polled 60x/sec)
    const reduceQuery =
      typeof window !== 'undefined' && typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null;
    let reducedMotion = reduceQuery?.matches ?? false;

    const syncCanvasSize = (): boolean => {
      const nextW = Math.max(1, container.clientWidth);
      const nextH = Math.max(1, container.clientHeight);
      const nextDpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetPixelW = Math.round(nextW * nextDpr);
      const targetPixelH = Math.round(nextH * nextDpr);

      const changed =
        canvas.width !== targetPixelW ||
        canvas.height !== targetPixelH ||
        cssW !== nextW ||
        cssH !== nextH ||
        dpr !== nextDpr;

      if (changed) {
        if (canvas.width !== targetPixelW) canvas.width = targetPixelW;
        if (canvas.height !== targetPixelH) canvas.height = targetPixelH;
        cssW = nextW;
        cssH = nextH;
        dpr = nextDpr;
      }
      return changed;
    };

    const computeTargetBands = (simTime: number): Float32Array => {
      const p = propsRef.current;
      const targets = targetsRef.current;
      const isPlaying = p.mode === 'play';
      const gain = p.muted
        ? 0.22
        : 0.34 + (Math.max(0, Math.min(100, p.volume)) / 100) * 0.66;
      const seed = p.trackSeed;
      const seedPhase = ((seed % 1000) / 1000) * Math.PI * 2;
      const hiResLift = p.sampleRate && p.sampleRate >= 88200 ? 0.12 : 0;

      if (!isPlaying) {
        for (let i = 0; i < BAND_COUNT; i += 1) {
          const norm = i / (BAND_COUNT - 1);
          targets[i] = 0.04 + 0.025 * Math.sin(norm * Math.PI * 3 + seedPhase);
        }
        return targets;
      }

      // Musical harmonic envelope: tempo beat pulse + melodic contour + upper overtones
      const tempoHz = 1.6 + ((seed >> 4) % 7) * 0.14;
      const beat = Math.pow(0.5 + 0.5 * Math.sin(simTime * tempoHz * Math.PI * 2), 2.2);
      const swell = 0.55 + 0.45 * Math.sin(simTime * 0.65 + seedPhase);

      for (let i = 0; i < BAND_COUNT; i += 1) {
        const norm = i / (BAND_COUNT - 1);
        const bassCurve = Math.exp(-Math.pow((norm - 0.12) / 0.19, 2)) * (0.48 + 0.42 * beat);
        const midCurve =
          Math.exp(-Math.pow((norm - 0.44) / 0.26, 2)) *
          (0.36 + 0.34 * Math.sin(simTime * 2.4 + i * 0.42 + seedPhase));
        const highCurve =
          Math.exp(-Math.pow((norm - 0.78) / 0.22, 2)) *
          (0.24 + hiResLift + 0.26 * Math.cos(simTime * 3.8 + i * 0.65 + seedPhase));
        const ripple =
          0.11 * Math.sin(simTime * 4.5 + i * 0.9 + seedPhase) +
          0.07 * Math.cos(simTime * 7.1 - i * 1.25);

        const raw = (bassCurve + midCurve + highCurve + ripple) * (0.78 + 0.22 * swell) * gain;
        targets[i] = Math.max(0.06, Math.min(0.98, raw));
      }
      return targets;
    };

    const paint = (dtSec: number, advancePhase: boolean) => {
      syncCanvasSize();
      const p = propsRef.current;
      const palette = getLcarsPalette(p.theme);
      const isPlaying = p.mode === 'play';
      const isScreensaver = p.variant === 'screensaver';

      if (advancePhase && isPlaying) {
        phaseRef.current += dtSec;
      }
      const simTime = phaseRef.current + (p.elapsedTime || 0) * 0.35;

      const targets = computeTargetBands(simTime);
      const levels = levelsRef.current;
      const peaks = peaksRef.current;
      const attack = advancePhase ? Math.min(1, dtSec * 14) : 1;
      const release = advancePhase ? Math.min(1, dtSec * 6.5) : 1;
      const peakFall = advancePhase ? dtSec * 0.38 : 0;

      for (let i = 0; i < BAND_COUNT; i += 1) {
        const target = targets[i];
        const curr = levels[i];
        const next = target > curr
          ? curr + (target - curr) * attack
          : curr + (target - curr) * release;
        levels[i] = next;
        if (!advancePhase) {
          peaks[i] = isPlaying ? Math.min(0.99, next + 0.04) : next;
        } else if (next >= peaks[i]) {
          peaks[i] = next;
        } else {
          peaks[i] = Math.max(next, peaks[i] - peakFall);
        }
      }

      ctx.save();
      ctx.scale(dpr, dpr);

      // Pure #000000 LCARS backlit acrylic void
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, cssW, cssH);

      const padX = isScreensaver ? 18 : 12;
      const padTop = isScreensaver ? 28 : 22;
      const padBottom = isScreensaver ? 24 : 20;
      const plotX = padX;
      const plotY = padTop;
      const plotW = Math.max(20, cssW - padX * 2);
      const plotH = Math.max(20, cssH - padTop - padBottom);

      // Subtle Okuda horizontal dB reference gridlines
      ctx.strokeStyle = 'rgba(153, 153, 255, 0.14)';
      ctx.lineWidth = 1;
      const gridLines = 4;
      for (let g = 0; g <= gridLines; g += 1) {
        const gy = Math.round(plotY + (plotH * g) / gridLines) + 0.5;
        ctx.beginPath();
        ctx.moveTo(plotX, gy);
        ctx.lineTo(plotX + plotW, gy);
        ctx.stroke();
      }

      // Vertical octave guide ticks
      ctx.strokeStyle = 'rgba(102, 204, 255, 0.08)';
      for (let v = 1; v < 8; v += 1) {
        const vx = Math.round(plotX + (plotW * v) / 8) + 0.5;
        ctx.beginPath();
        ctx.moveTo(vx, plotY);
        ctx.lineTo(vx, plotY + plotH);
        ctx.stroke();
      }

      // Top HUD telemetry micro-header
      const hudFontSize = isScreensaver ? 11 : 10;
      ctx.font = `600 ${hudFontSize}px "IBM Plex Mono", ui-monospace, monospace`;
      ctx.textBaseline = 'top';
      ctx.fillStyle = palette.almond;
      const modeTitle =
        p.visualizerMode === 'hybrid'
          ? 'SUBSPACE ACOUSTIC // HYBRID 32-BAND'
          : p.visualizerMode === 'spectrum'
            ? 'SUBSPACE SPECTRUM // 32-BAND OKUDA'
            : 'SUBSPACE PHASE // HARMONIC WAVEFORM';
      ctx.textAlign = 'left';
      ctx.fillText(modeTitle, plotX, 6);

      const telemetryPieces: string[] = [];
      if (p.codec && p.codec !== '---') telemetryPieces.push(p.codec.toUpperCase());
      if (p.sampleRate && p.sampleRate > 0) telemetryPieces.push(formatSampleRate(p.sampleRate));
      if (p.bitrate) telemetryPieces.push(p.bitrate.toUpperCase());
      const rightHud =
        telemetryPieces.length > 0
          ? telemetryPieces.join(' · ')
          : isPlaying
            ? 'SIGNAL LOCK'
            : 'CARRIER STANDBY';

      ctx.textAlign = 'right';
      ctx.fillStyle = isPlaying ? palette.cyan : palette.muted;
      ctx.fillText(rightHud, plotX + plotW, 6);

      const showBars = p.visualizerMode === 'spectrum' || p.visualizerMode === 'hybrid';
      const showWave = p.visualizerMode === 'waveform' || p.visualizerMode === 'hybrid';

      // ======================================================================
      // 32-BAND SEGMENTED OKUDA LCARS CAPSULE SPECTRUM
      // ======================================================================
      if (showBars) {
        const bandGap = plotW < 340 ? 2 : 3.5;
        const barW = Math.max(3, (plotW - bandGap * (BAND_COUNT - 1)) / BAND_COUNT);
        const segGap = 2.2;
        const segCount = isScreensaver ? 18 : 14;
        const segH = Math.max(2.5, (plotH - segGap * (segCount - 1)) / segCount);

        for (let b = 0; b < BAND_COUNT; b += 1) {
          const bx = plotX + b * (barW + bandGap);
          const level = levels[b];
          const litCount = Math.max(
            isPlaying ? 1 : 0,
            Math.round(level * segCount),
          );

          for (let s = 0; s < segCount; s += 1) {
            const sy = plotY + plotH - (s + 1) * segH - s * segGap;
            const ratio = (s + 1) / segCount;

            if (s < litCount) {
              let segColor = palette.periwinkle;
              if (ratio > 0.9) segColor = palette.red;
              else if (ratio > 0.76) segColor = palette.gold;
              else if (ratio > 0.56) segColor = palette.peach;
              else if (ratio > 0.36) segColor = palette.lavender;
              else if (ratio > 0.18) segColor = palette.cyan;

              ctx.fillStyle = segColor;
              ctx.globalAlpha = p.visualizerMode === 'hybrid' ? 0.86 : 0.96;
              drawRoundedRect(ctx, bx, sy, barW, segH, Math.min(3, barW * 0.4));
              ctx.fill();
            } else {
              // Subtle dark unlit LCARS acrylic cell
              ctx.fillStyle = 'rgba(255, 255, 255, 0.045)';
              ctx.globalAlpha = 1;
              drawRoundedRect(ctx, bx, sy, barW, segH, Math.min(2, barW * 0.35));
              ctx.fill();
            }
          }

          // Peak-hold capsule indicator
          if (isPlaying && peaks[b] > 0.08) {
            const peakSeg = Math.min(segCount - 1, Math.floor(peaks[b] * segCount));
            const py = plotY + plotH - (peakSeg + 1) * segH - peakSeg * segGap;
            ctx.globalAlpha = 0.98;
            ctx.fillStyle = peakSeg >= segCount - 2 ? palette.red : '#FFFFFF';
            drawRoundedRect(ctx, bx, py, barW, Math.max(2, segH * 0.55), 2);
            ctx.fill();
          }
        }
        ctx.globalAlpha = 1;
      }

      // ======================================================================
      // GLOWING TWIN SUBSPACE PHASE WAVEFORMS
      // ======================================================================
      if (showWave) {
        const waveCenterY =
          p.visualizerMode === 'hybrid'
            ? plotY + plotH * 0.36
            : plotY + plotH * 0.5;
        const maxAmp =
          p.visualizerMode === 'hybrid'
            ? plotH * 0.24
            : plotH * 0.38;
        const gain = p.muted
          ? 0.2
          : 0.32 + (Math.max(0, Math.min(100, p.volume)) / 100) * 0.68;
        const seedOffset = ((p.trackSeed % 360) / 180) * Math.PI;
        const samples = Math.min(180, Math.max(64, Math.floor(plotW / 4)));

        // Calm carrier centerline in waveform mode or when standby
        if (!isPlaying || p.visualizerMode === 'waveform') {
          ctx.strokeStyle = 'rgba(102, 204, 255, 0.22)';
          ctx.lineWidth = 1;
          ctx.setLineDash([4, 6]);
          ctx.beginPath();
          ctx.moveTo(plotX, waveCenterY);
          ctx.lineTo(plotX + plotW, waveCenterY);
          ctx.stroke();
          ctx.setLineDash([]);
        }

        const drawWave = (
          color: string,
          phaseShift: number,
          freqScale: number,
          ampScale: number,
          lineW: number,
        ) => {
          ctx.save();
          ctx.strokeStyle = color;
          ctx.lineWidth = lineW;
          ctx.shadowColor = color;
          ctx.shadowBlur = isPlaying ? 10 : 4;
          ctx.beginPath();

          for (let i = 0; i <= samples; i += 1) {
            const u = i / samples;
            const x = plotX + u * plotW;
            // Smooth Hann taper at edges so wave locks cleanly to Okuda frame
            const edgeWindow = Math.sin(u * Math.PI);
            let yOffset = 0;

            if (isPlaying) {
              const bandIdx = Math.min(BAND_COUNT - 1, Math.floor(u * BAND_COUNT));
              const localEnergy = 0.4 + levels[bandIdx] * 0.85;
              const carrier =
                Math.sin(u * Math.PI * 6 * freqScale + simTime * 3.4 + phaseShift + seedOffset) * 0.55 +
                Math.sin(u * Math.PI * 13 * freqScale - simTime * 5.2 + phaseShift * 1.4) * 0.3 +
                Math.cos(u * Math.PI * 21 * freqScale + simTime * 2.1) * 0.15;
              yOffset = carrier * maxAmp * ampScale * edgeWindow * gain * localEnergy;
            } else {
              // Calm cyan standby subspace carrier baseline
              yOffset =
                Math.sin(u * Math.PI * 4 + phaseShift) *
                Math.min(4, maxAmp * 0.08) *
                edgeWindow;
            }

            const y = waveCenterY + yOffset;
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }

          ctx.stroke();
          ctx.restore();
        };

        // Secondary warm peach/gold phase harmonic
        drawWave(
          palette.gold,
          1.35,
          1.25,
          isPlaying ? 0.72 : 0.45,
          isScreensaver ? 2.2 : 1.7,
        );
        // Primary glowing subspace cyan carrier
        drawWave(
          palette.cyan,
          0,
          1.0,
          1.0,
          isScreensaver ? 2.8 : 2.1,
        );
      }

      // Standby status pill right on baseline when paused/stopped
      if (!isPlaying) {
        ctx.font = `600 ${isScreensaver ? 12 : 10}px "IBM Plex Mono", ui-monospace, monospace`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const standbyText =
          p.mode === 'pause'
            ? 'SUBSPACE CARRIER PAUSED // STANDBY'
            : 'CARRIER STANDBY // AWAITING SIGNAL';
        const metrics = ctx.measureText(standbyText);
        const boxW = metrics.width + 20;
        const boxH = isScreensaver ? 24 : 20;
        const boxX = plotX + plotW / 2 - boxW / 2;
        const boxY = plotY + plotH * 0.5 - boxH / 2;
        ctx.fillStyle = 'rgba(0, 0, 0, 0.84)';
        drawRoundedRect(ctx, boxX, boxY, boxW, boxH, boxH / 2);
        ctx.fill();
        ctx.strokeStyle = palette.cyan;
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = palette.cyan;
        ctx.fillText(standbyText, plotX + plotW / 2, plotY + plotH * 0.5 + 0.5);
      }

      // Bottom frequency scale ruler ticks
      ctx.font = `500 ${isScreensaver ? 10 : 9}px "IBM Plex Mono", ui-monospace, monospace`;
      ctx.fillStyle = palette.muted;
      ctx.textBaseline = 'bottom';
      const minTickSpacing = plotW < 420 ? 2 : 1;
      for (let t = 0; t < FREQ_TICKS.length; t += minTickSpacing) {
        const tick = FREQ_TICKS[t];
        const ratio = tick.band / (BAND_COUNT - 1);
        const tx = plotX + ratio * plotW;
        ctx.textAlign = t === 0 ? 'left' : t >= FREQ_TICKS.length - minTickSpacing ? 'right' : 'center';
        ctx.fillText(tick.label, tx, cssH - 4);
      }

      ctx.restore();
    };

    const shouldAnimate = (): boolean => {
      const p = propsRef.current;
      if (p.suspended) return false;
      if (!p.motionEffects) return false;
      if (p.mode !== 'play') return false;
      if (typeof document !== 'undefined' && document.hidden) return false;
      if (reducedMotion) return false;
      return true;
    };

    const stopLoop = () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
    };

    const tick = (now: number) => {
      if (!shouldAnimate()) {
        stopLoop();
        if (!propsRef.current.suspended) {
          paint(0, false);
        }
        return;
      }
      const dtSec = Math.min(0.1, Math.max(0.008, (now - lastTimestamp) / 1000));
      lastTimestamp = now;
      paint(dtSec, true);
      rafId = window.requestAnimationFrame(tick);
    };

    const startOrPaint = () => {
      stopLoop();
      if (propsRef.current.suspended) return;
      lastTimestamp = performance.now();
      paint(0, false);
      if (shouldAnimate()) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    repaintStaticRef.current = () => {
      if (rafId === null && !propsRef.current.suspended) {
        paint(0, false);
      }
    };

    const resizeObserver =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            if (!propsRef.current.suspended && syncCanvasSize()) {
              paint(0, false);
            }
          })
        : null;

    resizeObserver?.observe(container);

    const onVisibility = () => {
      if (document.hidden) {
        stopLoop();
      } else {
        startOrPaint();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    const onReducedMotionChange = (e: MediaQueryListEvent) => {
      reducedMotion = e.matches;
      startOrPaint();
    };
    reduceQuery?.addEventListener('change', onReducedMotionChange);

    startOrPaint();

    return () => {
      repaintStaticRef.current = null;
      stopLoop();
      resizeObserver?.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
      reduceQuery?.removeEventListener('change', onReducedMotionChange);
    };
  }, [
    mode,
    theme,
    visualizerMode,
    motionEffects,
    suspended,
    variant,
    trackSeed,
    muted,
    sampleRate,
    bitrate,
    codec,
  ]);

  // Repaint static/paused canvas on volume change without tearing down RAF/ResizeObserver
  useEffect(() => {
    repaintStaticRef.current?.();
  }, [volume]);

  return (
    <div
      ref={containerRef}
      className={`relative overflow-hidden rounded-xl border border-[var(--lcars-border)] bg-black ${
        variant === 'screensaver' ? 'min-h-[210px]' : 'min-h-[148px]'
      } ${className}`}
      role="img"
      aria-label={`Subspace acoustic ${visualizerMode} analyzer: ${
        mode === 'play' ? 'signal active' : mode === 'pause' ? 'paused standby' : 'standby'
      }`}
    >
      <canvas
        ref={canvasRef}
        className="absolute inset-0 block h-full w-full"
        aria-hidden="true"
      />
    </div>
  );
};
