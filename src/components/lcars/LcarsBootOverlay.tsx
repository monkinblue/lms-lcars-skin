import React, { useCallback, useEffect, useRef, useState } from 'react';
import { playLcarsChirp } from '@/lms/lcarsAudio';
import type { LcarsChirpKind, LcarsTheme } from '@/lms/types';
import { getLcarsPalette } from './themePalette';

export interface LcarsBootOverlayProps {
  active: boolean;
  theme: LcarsTheme;
  stardate: string;
  audioChirps?: boolean;
  onComplete: () => void;
  onDisableFuture?: () => void;
}

const BOOT_DURATION_MS = 2400;

const BOOT_STAGES: ReadonlyArray<{
  code: string;
  label: string;
  delayMs: number;
  chirp: LcarsChirpKind;
}> = [
  { code: '47-01', label: 'OPTICAL DATA NETWORK INITIALIZED', delayMs: 120, chirp: 'tap' },
  { code: '47-02', label: 'ISOLINEAR AUDIO BUFFER VERIFIED', delayMs: 560, chirp: 'nav' },
  { code: '47-03', label: 'SUBSPACE DECK ROUTING ONLINE', delayMs: 1080, chirp: 'nav' },
  { code: '47-04', label: 'STARFLEET LCARS 47.4 ENGAGED', delayMs: 1620, chirp: 'engage' },
];

export const LcarsBootOverlay: React.FC<LcarsBootOverlayProps> = ({
  active,
  theme,
  stardate,
  audioChirps = false,
  onComplete,
  onDisableFuture,
}) => {
  const palette = getLcarsPalette(theme);
  const [stageIndex, setStageIndex] = useState(0);
  const completedRef = useRef(false);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;
  const audioChirpsRef = useRef(audioChirps);
  audioChirpsRef.current = audioChirps;

  const finishOnce = useCallback(() => {
    if (completedRef.current) return;
    completedRef.current = true;
    onCompleteRef.current();
  }, []);

  useEffect(() => {
    if (!active) {
      completedRef.current = false;
      setStageIndex(0);
      return;
    }

    completedRef.current = false;
    setStageIndex(0);

    const timers: number[] = [];
    BOOT_STAGES.forEach((stage, idx) => {
      const id = window.setTimeout(() => {
        setStageIndex(idx + 1);
        if (audioChirpsRef.current) {
          playLcarsChirp(stage.chirp, true);
        }
      }, stage.delayMs);
      timers.push(id);
    });

    const completeTimer = window.setTimeout(() => {
      finishOnce();
    }, BOOT_DURATION_MS);
    timers.push(completeTimer);

    const onKeyDown = (event: KeyboardEvent) => {
      if (
        event.key === 'Escape' ||
        event.key === 'Enter' ||
        event.key === ' '
      ) {
        event.preventDefault();
        finishOnce();
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      for (const t of timers) {
        window.clearTimeout(t);
      }
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [active, finishOnce]);

  if (!active) return null;

  const barColors = [
    palette.peach,
    palette.lavender,
    palette.cyan,
    palette.gold,
  ];

  return (
    <div
      className="lcars-safe-overlay fixed inset-0 z-50 flex h-[100dvh] w-full flex-col justify-between overflow-hidden bg-black text-[var(--lcars-text)]"
      data-theme={theme}
      role="status"
      aria-live="polite"
      aria-label="Starfleet LCARS 47.4 initialization sequence"
      onClick={() => finishOnce()}
    >
      {/* Top Okuda Sweeping Boot Bar */}
      <div
        className="flex h-9 w-full items-stretch gap-[6px]"
        aria-hidden="true"
      >
        <div
          className="flex w-28 shrink-0 items-center justify-end rounded-tl-[26px] pr-3 sm:w-40"
          style={{ backgroundColor: palette.peach }}
        >
          <span
            className="lcars-display text-xs font-bold tracking-[0.09em]"
            style={{ color: palette.ink }}
          >
            LCARS 47.4
          </span>
        </div>
        <div
          className="lcars-boot-bar flex-1"
          style={{ backgroundColor: palette.lavender, animationDelay: '60ms' }}
        />
        <div
          className="lcars-boot-bar hidden w-24 sm:block"
          style={{ backgroundColor: palette.cyan, animationDelay: '180ms' }}
        />
        <div
          className="lcars-mono flex shrink-0 items-center rounded-r-full px-3.5 text-xs font-semibold"
          style={{ backgroundColor: palette.gold, color: palette.ink }}
        >
          SD {stardate}
        </div>
      </div>

      {/* Central Starfleet Emblem Crest + Sequential Okuda Diagnostics */}
      <div className="mx-auto flex w-full max-w-2xl flex-col items-center gap-5 px-2">
        <div className="relative aspect-square w-40 overflow-hidden rounded-full border-2 border-[var(--lcars-border)] bg-black p-2 shadow-[0_0_48px_rgba(255,153,102,0.18)] sm:w-52">
          <img
            src="./html/assets/lcars-emblem-crest.jpg"
            alt="United Federation of Planets Starfleet LCARS Emblem"
            className="block h-full w-full object-contain"
          />
        </div>

        <div className="text-center">
          <p className="lcars-mono text-[11px] font-semibold tracking-[0.14em] text-[var(--lcars-cyan)] uppercase sm:text-xs">
            UNITED FEDERATION OF PLANETS //{' '}
            <span className="whitespace-nowrap">USS ENTERPRISE</span>{' '}
            <span className="whitespace-nowrap">NCC-1701-D</span>
          </p>
          <h2 className="lcars-display mt-1 text-3xl tracking-[0.08em] text-[var(--lcars-gold)] sm:text-4xl">
            LCARS 47.4 INITIALIZATION
          </h2>
        </div>

        {/* Sequential Okuda Bar Illumination */}
        <div className="flex w-full flex-col gap-2">
          {BOOT_STAGES.map((stage, idx) => {
            const lit = stageIndex > idx;
            const barColor = barColors[idx % barColors.length];
            return (
              <div
                key={stage.code}
                className="flex items-center gap-2 transition-opacity duration-200"
                style={{ opacity: lit ? 1 : 0.24 }}
              >
                <span
                  className="lcars-mono flex h-7 w-14 shrink-0 items-center justify-center rounded-l-full text-[11px] font-bold"
                  style={{
                    backgroundColor: lit ? barColor : '#1E2738',
                    color: lit ? palette.ink : '#A9B8CE',
                  }}
                >
                  {stage.code}
                </span>
                <div className="flex h-7 min-w-0 flex-1 items-center justify-between rounded-r-full border border-[var(--lcars-border)] bg-[#060910] px-3">
                  <span className="lcars-mono truncate text-xs font-medium tracking-wider text-[var(--lcars-text)]">
                    {stage.label}
                  </span>
                  <span
                    className="lcars-mono ml-2 shrink-0 text-[10px] font-bold"
                    style={{ color: lit ? barColor : '#6B7A94' }}
                  >
                    {lit ? 'OK' : '...'}
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        {/* Skip & Disable Controls */}
        <div
          className="mt-1 flex flex-wrap items-center justify-center gap-2.5"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            onClick={() => finishOnce()}
            className="lcars-pill lcars-pill-gold px-5"
          >
            BYPASS
          </button>
          {onDisableFuture && (
            <button
              type="button"
              onClick={() => {
                onDisableFuture();
                finishOnce();
              }}
              className="lcars-pill lcars-pill-outline px-5"
            >
              DISABLE ON LAUNCH
            </button>
          )}
        </div>
        <p className="lcars-mono text-[11px] tracking-wider text-[var(--lcars-text-muted)]">
          PRESS SPACE / ENTER / ESC OR CLICK ANYWHERE TO BYPASS
        </p>
      </div>

      {/* Bottom Okuda Sweeping Boot Bar */}
      <div
        className="flex h-6 w-full items-stretch gap-[6px]"
        aria-hidden="true"
      >
        <div
          className="w-28 shrink-0 rounded-bl-[22px] sm:w-40"
          style={{ backgroundColor: palette.periwinkle }}
        />
        <div
          className="flex-1"
          style={{ backgroundColor: palette.peach }}
        />
        <div
          className="w-20 rounded-r-full"
          style={{ backgroundColor: palette.cyan }}
        />
      </div>
    </div>
  );
};
