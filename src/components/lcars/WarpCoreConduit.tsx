import React from 'react';
import type { LcarsTheme, PlaybackMode } from '@/lms/types';
import { getLcarsPalette } from './themePalette';

export interface WarpCoreConduitProps {
  mode: PlaybackMode;
  volume: number;
  muted: boolean;
  isSeeking?: boolean;
  theme: LcarsTheme;
  motionEffects?: boolean;
  orientation?: 'vertical' | 'horizontal';
  className?: string;
}

const COIL_INDICES = [0, 1, 2, 3, 4] as const;

export const WarpCoreConduit: React.FC<WarpCoreConduitProps> = ({
  mode,
  volume,
  muted,
  isSeeking = false,
  theme,
  motionEffects = true,
  orientation = 'vertical',
  className = '',
}) => {
  const palette = getLcarsPalette(theme);
  const isPlaying = mode === 'play';
  const animate = isPlaying && motionEffects;
  const clampedVol = Math.max(0, Math.min(100, Number.isFinite(volume) ? volume : 0));
  const energy = isPlaying
    ? muted
      ? 0.34
      : 0.44 + (clampedVol / 100) * 0.56
    : 0.22;

  const coreColor =
    theme === 'redalert'
      ? palette.gold
      : palette.cyan;
  const chamberBorder = isSeeking ? palette.gold : coreColor;
  const cycleDuration = isSeeking ? '1.1s' : '1.65s';

  const isVertical = orientation === 'vertical';

  const renderCoil = (index: number, fromOuterToInner: number) => {
    // Coils pulse symmetrically from outer injectors inward toward central dilithium chamber
    const delaySec = fromOuterToInner * (isSeeking ? 0.14 : 0.22);
    const activeGlow = isPlaying
      ? `0 0 ${Math.round(8 + energy * 10)}px ${coreColor}`
      : 'none';

    return (
      <div
        key={`${index}-${fromOuterToInner}`}
        className={`relative rounded-full transition-opacity duration-300 ${
          animate ? 'lcars-conduit-active' : ''
        } ${isVertical ? 'h-3 w-full' : 'h-full w-3 flex-1'}`}
        style={{
          background: isPlaying
            ? `linear-gradient(${isVertical ? '90deg' : '180deg'}, rgba(255,255,255,0.22) 0%, ${coreColor} 35%, #FFFFFF 50%, ${coreColor} 65%, rgba(255,255,255,0.22) 100%)`
            : `linear-gradient(${isVertical ? '90deg' : '180deg'}, rgba(102,204,255,0.12) 0%, ${coreColor} 50%, rgba(102,204,255,0.12) 100%)`,
          opacity: isPlaying ? Math.min(1, energy + 0.15) : 0.26,
          boxShadow: activeGlow,
          animationDuration: animate ? cycleDuration : undefined,
          animationDelay: animate ? `${delaySec.toFixed(2)}s` : undefined,
        }}
      />
    );
  };

  return (
    <div
      className={`flex items-center justify-between gap-1.5 rounded-2xl border border-[var(--lcars-border)] bg-[#03060C] p-2 ${
        isVertical
          ? 'h-full min-h-[180px] w-14 flex-col'
          : 'h-14 w-full min-w-[200px] flex-row'
      } ${className}`}
      role="img"
      aria-label={`Enterprise-D Warp Core conduit: ${
        isPlaying ? (muted ? 'active muted' : `active at ${Math.round(clampedVol)} percent output`) : 'standby'
      }`}
    >
      {/* Matter Injector Cap */}
      <div
        className={`flex shrink-0 items-center justify-center rounded-full ${
          isVertical ? 'h-5 w-full' : 'h-full w-8'
        }`}
        style={{ backgroundColor: palette.peach }}
        aria-hidden="true"
      >
        <span
          className="lcars-mono text-[8px] font-bold tracking-tight"
          style={{ color: palette.ink }}
        >
          M+
        </span>
      </div>

      {/* Upper / Left Matter Plasma Coils */}
      <div
        className={`flex flex-1 items-center justify-around gap-1.5 ${
          isVertical ? 'w-full flex-col px-1' : 'h-full flex-row py-1'
        }`}
        aria-hidden="true"
      >
        {COIL_INDICES.map((i) => renderCoil(i, i))}
      </div>

      {/* Central Dilithium Articulation Chamber */}
      <div
        className={`relative flex shrink-0 items-center justify-center rounded-xl border-2 bg-black ${
          isVertical ? 'h-12 w-full' : 'h-full w-14'
        } ${animate ? 'lcars-pulse-soft' : ''}`}
        style={{
          borderColor: chamberBorder,
          boxShadow: isPlaying
            ? `inset 0 0 14px ${coreColor}, 0 0 18px ${coreColor}`
            : `inset 0 0 6px rgba(102, 204, 255, 0.2)`,
        }}
        aria-hidden="true"
      >
        {/* Inner glowing plasma crystal diamond */}
        <span
          className="h-5 w-5 rotate-45 rounded-[4px]"
          style={{
            background: isPlaying
              ? `radial-gradient(circle, #FFFFFF 15%, ${coreColor} 70%, transparent 100%)`
              : `radial-gradient(circle, ${coreColor} 10%, transparent 90%)`,
            opacity: isPlaying ? 0.95 : 0.35,
          }}
        />
        <span className="lcars-mono pointer-events-none absolute inset-x-0 bottom-0.5 text-center text-[7px] font-bold tracking-widest text-[var(--lcars-almond)]">
          {isPlaying ? 'WARP' : 'IDLE'}
        </span>
      </div>

      {/* Lower / Right Antimatter Plasma Coils (mirror symmetry inward) */}
      <div
        className={`flex flex-1 items-center justify-around gap-1.5 ${
          isVertical ? 'w-full flex-col px-1' : 'h-full flex-row py-1'
        }`}
        aria-hidden="true"
      >
        {COIL_INDICES.map((i) => renderCoil(i + 10, COIL_INDICES.length - 1 - i))}
      </div>

      {/* Antimatter Containment Cap */}
      <div
        className={`flex shrink-0 items-center justify-center rounded-full ${
          isVertical ? 'h-5 w-full' : 'h-full w-8'
        }`}
        style={{ backgroundColor: palette.lavender }}
        aria-hidden="true"
      >
        <span
          className="lcars-mono text-[8px] font-bold tracking-tight"
          style={{ color: palette.ink }}
        >
          AM-
        </span>
      </div>
    </div>
  );
};
