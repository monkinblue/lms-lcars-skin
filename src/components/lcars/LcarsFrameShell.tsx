import React, { useEffect, useMemo, useState } from 'react';
import { formatSampleRate } from '@/lms/seekInterpolation';
import { formatOkudaBlockCode, generateOkudaCascade } from '@/lms/stardate';
import type { LcarsTheme } from '@/lms/types';

export interface LcarsSidebarTelemetry {
  bitrate?: string;
  sampleRate?: number;
  playerCount: number;
  syncCount: number;
  queueCount: number;
  volume: number;
  playing: boolean;
}

export interface LcarsFrameShellProps {
  theme: LcarsTheme;
  consoleFrame: boolean;
  motionEffects: boolean;
  suspendCascade?: boolean;
  alertState?: 'normal' | 'amber' | 'red';
  stardate: string;
  topTitle?: string;
  topRightSlot?: React.ReactNode;
  sidebarSlot?: React.ReactNode;
  sidebarTelemetry?: LcarsSidebarTelemetry;
  footerSlot?: React.ReactNode;
  children: React.ReactNode;
}

export const LcarsFrameShell: React.FC<LcarsFrameShellProps> = ({
  theme,
  consoleFrame,
  motionEffects,
  suspendCascade = false,
  alertState = 'normal',
  stardate,
  topTitle = 'LCARS 47 // NCC-1701-D',
  topRightSlot,
  sidebarSlot,
  sidebarTelemetry,
  footerSlot,
  children,
}) => {
  const [cascadeTick, setCascadeTick] = useState(0);

  // Sync theme, frame, and motion attributes onto <html> so native top-layer
  // <dialog> modals inherit every CSS variable and motion gate cleanly.
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    root.setAttribute('data-theme', theme);
    root.setAttribute('data-frame', consoleFrame ? 'on' : 'off');
    root.setAttribute('data-motion', motionEffects ? 'on' : 'off');
  }, [theme, consoleFrame, motionEffects]);

  // Subtle slow Okuda numeric telemetry cascade (pauses when hidden, static, screensaver active, or < md mobile)
  useEffect(() => {
    if (!motionEffects || suspendCascade || typeof window === 'undefined') return;

    const reduceQuery =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null;
    const desktopQuery =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(min-width: 768px)')
        : null;

    let timerId: number | null = null;
    const intervalMs = sidebarTelemetry?.playing ? 1850 : 3400;

    const stop = () => {
      if (timerId !== null) {
        window.clearInterval(timerId);
        timerId = null;
      }
    };

    const startIfVisible = () => {
      stop();
      if (reduceQuery?.matches) return;
      if (desktopQuery && !desktopQuery.matches) return;
      timerId = window.setInterval(() => {
        if (typeof document !== 'undefined' && document.hidden) return;
        setCascadeTick((prev) => (prev + 1) % 9999);
      }, intervalMs);
    };

    startIfVisible();
    reduceQuery?.addEventListener('change', startIfVisible);
    desktopQuery?.addEventListener('change', startIfVisible);

    return () => {
      stop();
      reduceQuery?.removeEventListener('change', startIfVisible);
      desktopQuery?.removeEventListener('change', startIfVisible);
    };
  }, [motionEffects, suspendCascade, sidebarTelemetry?.playing]);

  const cascadeCodes = useMemo(() => {
    const seed =
      4700 +
      cascadeTick * 7 +
      (sidebarTelemetry?.playerCount ?? 0) * 13 +
      (sidebarTelemetry?.queueCount ?? 0) * 3 +
      Math.round(sidebarTelemetry?.volume ?? 0);
    return generateOkudaCascade(seed, 7);
  }, [
    cascadeTick,
    sidebarTelemetry?.playerCount,
    sidebarTelemetry?.queueCount,
    sidebarTelemetry?.volume,
  ]);

  const panelCode = useMemo(
    () => formatOkudaBlockCode(1701 + (sidebarTelemetry?.syncCount ?? 0) * 47),
    [sidebarTelemetry?.syncCount],
  );

  const topElbowColor =
    alertState === 'red'
      ? 'var(--lcars-red)'
      : alertState === 'amber'
        ? 'var(--lcars-gold)'
        : 'var(--lcars-peach)';

  const bottomElbowColor =
    alertState === 'red'
      ? 'var(--lcars-red)'
      : alertState === 'amber'
        ? 'var(--lcars-orange)'
        : 'var(--lcars-periwinkle)';

  // Guarantee WCAG AA >= 4.5:1 text contrast across all 3 themes x 3 alert states:
  // - red (--lcars-red: #EE5555/#FF3333) -> dark ink (#050508 = 5.3–5.6:1)
  // - amber (--lcars-orange: #FF9900/#5588CC/#CC2222) -> ink-on-orange
  // - normal (--lcars-periwinkle: #9999FF/#5577BB/#BB3333) -> ink-on-blue
  const bottomElbowTextColor =
    alertState === 'red'
      ? 'var(--lcars-ink)'
      : alertState === 'amber'
        ? 'var(--lcars-ink-on-orange)'
        : 'var(--lcars-ink-on-blue)';

  const alertStatusText =
    alertState === 'red'
      ? 'RED ALERT'
      : alertState === 'amber'
        ? 'STANDBY'
        : 'NCC-1701-D';

  const alertChipColor =
    alertState === 'red'
      ? 'var(--lcars-red)'
      : alertState === 'amber'
        ? 'var(--lcars-gold)'
        : 'var(--lcars-cyan)';

  const sampleLabel = sidebarTelemetry?.sampleRate
    ? formatSampleRate(sidebarTelemetry.sampleRate)
    : null;

  return (
    <div
      className="lcars-bulkhead-outer flex h-[100dvh] w-full flex-col overflow-hidden bg-black text-[var(--lcars-text)]"
      data-theme={theme}
      data-frame={consoleFrame ? 'on' : 'off'}
      data-motion={motionEffects ? 'on' : 'off'}
      data-alert={alertState}
    >
      <div className="lcars-bulkhead-inner flex min-h-0 flex-1 flex-col overflow-hidden bg-black">
        {/* ====================================================================
         * MOBILE COMPACT TOP BAR (< md / 390px safe, zero horizontal overflow)
         * ==================================================================== */}
        <div className="flex shrink-0 flex-col gap-1.5 border-b border-[var(--lcars-border)] bg-black px-2 pt-1.5 pb-1.5 md:hidden">
          <div className="flex h-7 items-stretch gap-[5px]">
            <span
              className="w-6 shrink-0 rounded-l-full"
              style={{ backgroundColor: topElbowColor }}
              aria-hidden="true"
            />
            <div className="lcars-display flex min-w-0 flex-1 items-center truncate px-1 text-base tracking-[0.06em] text-[var(--lcars-gold)]">
              {topTitle}
            </div>
            <div
              className="lcars-mono flex shrink-0 items-center rounded-r-full px-2.5 text-[11px] font-semibold"
              style={{
                backgroundColor: alertChipColor,
                color: 'var(--lcars-ink)',
              }}
              aria-label={`Stardate ${stardate}`}
            >
              SD {stardate}
            </div>
          </div>
          {topRightSlot && <div className="min-w-0">{topRightSlot}</div>}
        </div>

        {/* ====================================================================
         * DESKTOP DUAL-ELBOW OKUDA SHELL (>= md) + UNIFIED CONTENT BAY
         * ==================================================================== */}
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden md:grid md:grid-cols-[156px_minmax(0,1fr)] md:grid-rows-[auto_minmax(0,1fr)_auto]">
          {/* ROW 1, COL 1: Top-Left 90-degree LCARS Outer Elbow Cap */}
          <div
            className="hidden md:flex md:flex-col md:justify-end"
            style={{
              backgroundColor: topElbowColor,
              borderTopLeftRadius: '38px',
            }}
          >
            <div className="flex items-end justify-between px-3 pb-1.5 pt-2">
              <span
                className="lcars-mono text-[10px] font-semibold tracking-wider opacity-85"
                style={{ color: 'var(--lcars-ink)' }}
              >
                SYS
              </span>
              <span
                className="lcars-display text-sm font-bold tracking-[0.08em]"
                style={{ color: 'var(--lcars-ink)' }}
              >
                LCARS 47
              </span>
            </div>
          </div>

          {/* ROW 1, COL 2: Top Segmented Horizontal Okuda Header Bar + Concave Inner Fillet */}
          <div className="hidden min-w-0 flex-col md:flex">
            {/* Upper 32px Segmented Okuda Bar */}
            <div className="relative flex h-8 items-stretch gap-[6px]">
              {/* Seamless stub connected to Top-Left Elbow + SVG Concave Inner Fillet */}
              <div
                className="relative w-7 shrink-0"
                style={{ backgroundColor: topElbowColor }}
                aria-hidden="true"
              >
                <svg
                  width="24"
                  height="24"
                  viewBox="0 0 24 24"
                  className="pointer-events-none absolute top-full left-0 block"
                  aria-hidden="true"
                >
                  <path
                    d="M 0 0 L 24 0 A 24 24 0 0 0 0 24 Z"
                    fill={topElbowColor}
                  />
                </svg>
              </div>

              {/* Bold Antonio Title Cutout on Pure Black */}
              <div className="flex min-w-0 items-center bg-black px-2">
                <span className="lcars-display truncate text-[21px] leading-none tracking-[0.06em] text-[var(--lcars-gold)]">
                  {topTitle}
                </span>
              </div>

              {/* Decorative Segmented Okuda Color Bars */}
              <div
                className="min-w-[16px] flex-1"
                style={{ backgroundColor: 'var(--lcars-lavender)' }}
                aria-hidden="true"
              />
              <div
                className="hidden w-12 shrink-0 lg:block"
                style={{ backgroundColor: 'var(--lcars-periwinkle)' }}
                aria-hidden="true"
              />

              {/* Ship Registry / Alert Readout Segment */}
              <div
                className="lcars-display flex shrink-0 items-center px-3 text-xs tracking-[0.09em]"
                style={{
                  backgroundColor: alertChipColor,
                  color: 'var(--lcars-ink)',
                }}
              >
                {alertStatusText}
              </div>

              {/* Stardate Rounded End-Cap */}
              <div
                className="lcars-mono flex shrink-0 items-center rounded-r-full px-3.5 text-xs font-semibold tracking-wider"
                style={{
                  backgroundColor: 'var(--lcars-gold)',
                  color: 'var(--lcars-ink)',
                }}
                aria-label={`Stardate ${stardate}`}
              >
                SD {stardate}
              </div>
            </div>

            {/* Top Command Slot tucked cleanly beside the concave fillet */}
            {topRightSlot && (
              <div className="min-w-0 py-1.5 pl-8 pr-2">{topRightSlot}</div>
            )}
          </div>

          {/* ROW 2, COL 1: Left Vertical LCARS Spine (Nav Pills + Okuda Numeric Cascade) */}
          <div className="hidden min-h-0 flex-col gap-[6px] py-[6px] md:flex">
            {sidebarSlot && (
              <div className="flex shrink-0 flex-col gap-[6px]">
                {sidebarSlot}
              </div>
            )}

            {/* Okuda Live Telemetry Block + Numeric Cascade */}
            <div className="flex min-h-0 flex-1 flex-col gap-[6px] overflow-hidden">
              {/* Accent Separator Pill */}
              <div
                className="flex h-6 shrink-0 items-center justify-between px-2.5"
                style={{ backgroundColor: 'var(--lcars-lavender)' }}
                aria-hidden="true"
              >
                <span
                  className="lcars-mono text-[10px] font-bold"
                  style={{ color: 'var(--lcars-ink)' }}
                >
                  {panelCode}
                </span>
                <span
                  className="lcars-display text-[11px] font-bold"
                  style={{ color: 'var(--lcars-ink)' }}
                >
                  {sidebarTelemetry?.playing ? 'ACTIVE' : 'IDLE'}
                </span>
              </div>

              {/* Recessed Telemetry Cascade Window */}
              <div
                className="flex min-h-0 flex-1 flex-col justify-between overflow-hidden border-l-[6px] bg-[#04060B] px-2 py-2"
                style={{ borderLeftColor: 'var(--lcars-cyan)' }}
                aria-hidden="true"
              >
                {sidebarTelemetry ? (
                  <div className="lcars-mono grid grid-cols-2 gap-x-2 gap-y-1 text-[10px] leading-tight">
                    <span className="text-[var(--lcars-text-muted)]">DECKS</span>
                    <span className="text-right font-semibold text-[var(--lcars-gold)]">
                      {String(sidebarTelemetry.playerCount).padStart(2, '0')}
                    </span>
                    <span className="text-[var(--lcars-text-muted)]">SYNC</span>
                    <span className="text-right font-semibold text-[var(--lcars-cyan)]">
                      {String(sidebarTelemetry.syncCount).padStart(2, '0')}
                    </span>
                    <span className="text-[var(--lcars-text-muted)]">SEQ</span>
                    <span className="text-right font-semibold text-[var(--lcars-peach)]">
                      {String(sidebarTelemetry.queueCount).padStart(3, '0')}
                    </span>
                    <span className="text-[var(--lcars-text-muted)]">GAIN</span>
                    <span className="text-right font-semibold text-[var(--lcars-almond)]">
                      {Math.round(sidebarTelemetry.volume)}%
                    </span>
                    {(sidebarTelemetry.bitrate || sampleLabel) && (
                      <>
                        <span className="col-span-2 mt-0.5 truncate border-t border-[var(--lcars-border)] pt-1 text-[9px] font-semibold text-[var(--lcars-cyan)]">
                          {sampleLabel ?? sidebarTelemetry.bitrate}
                        </span>
                      </>
                    )}
                  </div>
                ) : null}

                {/* Classic Okuda 5-digit Data Cascade */}
                <div className="lcars-mono mt-2 flex flex-col gap-0.5 overflow-hidden text-[10px] leading-tight">
                  {cascadeCodes.map((code, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between"
                      style={{
                        color:
                          idx === 0
                            ? 'var(--lcars-gold)'
                            : idx % 3 === 0
                              ? 'var(--lcars-cyan)'
                              : idx % 2 === 0
                                ? 'var(--lcars-peach)'
                                : 'var(--lcars-text-muted)',
                        opacity: idx > 4 ? 0.65 : 0.92,
                      }}
                    >
                      <span>{String(47 + idx).padStart(2, '0')}</span>
                      <span>{code}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Lower Spine Accent Block */}
              <div
                className="h-3.5 shrink-0"
                style={{ backgroundColor: 'var(--lcars-gold)' }}
                aria-hidden="true"
              />
            </div>
          </div>

          {/* ROW 2, COL 2 (and Primary Bay on Mobile): Main Content Area */}
          <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-black px-2 py-1.5 md:pl-4 md:pr-2 md:py-1.5">
            {children}
          </div>

          {/* ROW 3, COL 1: Bottom-Left 90-degree LCARS Outer Elbow Cap */}
          <div
            className="hidden md:flex md:flex-col md:justify-between"
            style={{
              backgroundColor: bottomElbowColor,
              borderBottomLeftRadius: '38px',
            }}
          >
            <div className="px-3 pt-2 text-right">
              <span
                className="lcars-mono text-[10px] font-semibold"
                style={{ color: bottomElbowTextColor }}
              >
                DECK BUS
              </span>
            </div>
            <div className="flex items-end justify-between px-3 pb-1.5">
              <span
                className="lcars-mono text-[10px] font-bold"
                style={{ color: bottomElbowTextColor }}
              >
                47-1701
              </span>
              <span
                className="lcars-display text-xs font-bold"
                style={{ color: bottomElbowTextColor }}
              >
                AUDIO
              </span>
            </div>
          </div>

          {/* ROW 3, COL 2: Footer Transport Bay + Bottom Segmented LCARS Bar */}
          <div className="flex min-w-0 shrink-0 flex-col justify-end border-t-2 border-[var(--lcars-peach)] bg-[#030508] md:border-t-0 md:bg-black">
            {footerSlot && (
              <div className="min-w-0 px-2 py-1.5 md:pt-1.5 md:pb-2 md:pl-8 md:pr-2">
                {footerSlot}
              </div>
            )}

            {/* Desktop Bottom Segmented Bar + Upward Concave Inner Fillet */}
            <div
              className="relative hidden h-[22px] items-stretch gap-[6px] md:flex"
              aria-hidden="true"
            >
              {/* Flush stub connected to Bottom-Left Elbow + Upward Concave Inner Fillet */}
              <div
                className="relative w-7 shrink-0"
                style={{ backgroundColor: bottomElbowColor }}
              >
                <svg
                  width="24"
                  height="24"
                  viewBox="0 0 24 24"
                  className="pointer-events-none absolute bottom-full left-0 block"
                  aria-hidden="true"
                >
                  <path
                    d="M 0 24 L 0 0 A 24 24 0 0 0 24 24 Z"
                    fill={bottomElbowColor}
                  />
                </svg>
              </div>
              <div
                className="w-16 shrink-0"
                style={{ backgroundColor: 'var(--lcars-peach)' }}
              />
              <div
                className="min-w-[20px] flex-1"
                style={{ backgroundColor: 'var(--lcars-lavender)' }}
              />
              <div className="lcars-mono flex shrink-0 items-center bg-black px-2 text-[10px] font-semibold tracking-widest text-[var(--lcars-almond)]">
                SUBSPACE ACOUSTIC MATRIX // OKUDA 47
              </div>
              <div
                className="w-14 shrink-0"
                style={{ backgroundColor: 'var(--lcars-gold)' }}
              />
              <div
                className="w-10 shrink-0 rounded-r-full"
                style={{ backgroundColor: 'var(--lcars-cyan)' }}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
