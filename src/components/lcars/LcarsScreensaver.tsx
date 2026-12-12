import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  computeSeekProgress,
  formatDuration,
  formatRemainingTime,
} from '@/lms/seekInterpolation';
import { computeTngStardate } from '@/lms/stardate';
import { useLms } from '@/state';
import { EnterpriseMsdPanel } from './EnterpriseMsdPanel';
import { LcarsArtwork } from './LcarsArtwork';
import { getLcarsPalette } from './themePalette';
import { WarpCoreConduit } from './WarpCoreConduit';
import { WarpSpectrumCanvas } from './WarpSpectrumCanvas';

export interface LcarsScreensaverProps {
  active: boolean;
  onDismiss: () => void;
}

const DISMISS_GRACE_MS = 450;
const POINTER_MOVE_THRESHOLD_PX = 12;

function formatShipClock(date: Date): string {
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  const ss = String(date.getSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

export const LcarsScreensaver: React.FC<LcarsScreensaverProps> = ({
  active,
  onDismiss,
}) => {
  const {
    status,
    elapsedTime,
    players,
    syncGroups,
    activePlayer,
    activePlayerId,
    preferences,
    isDemoMode,
  } = useLms();

  const [nowDate, setNowDate] = useState<Date>(() => new Date());
  const mountedAtRef = useRef<number>(0);
  const pointerOriginRef = useRef<{ x: number; y: number } | null>(null);
  const dismissedRef = useRef<boolean>(false);

  const dismissOnce = useCallback(() => {
    if (dismissedRef.current) return;
    if (performance.now() - mountedAtRef.current < DISMISS_GRACE_MS) return;
    dismissedRef.current = true;
    onDismiss();
  }, [onDismiss]);

  // Live 1s chronometer while screensaver is active
  useEffect(() => {
    if (!active) return;
    setNowDate(new Date());
    const id = window.setInterval(() => {
      setNowDate(new Date());
    }, 1000);
    return () => window.clearInterval(id);
  }, [active]);

  // 450ms mount grace window + >12px pointermove / click / keydown dismissal
  useEffect(() => {
    if (!active) {
      dismissedRef.current = false;
      pointerOriginRef.current = null;
      return;
    }

    mountedAtRef.current = performance.now();
    dismissedRef.current = false;
    pointerOriginRef.current = null;

    const handlePointerMove = (e: PointerEvent) => {
      if (performance.now() - mountedAtRef.current < DISMISS_GRACE_MS) return;
      const origin = pointerOriginRef.current;
      if (!origin) {
        pointerOriginRef.current = { x: e.clientX, y: e.clientY };
        return;
      }
      const dist = Math.hypot(e.clientX - origin.x, e.clientY - origin.y);
      if (dist > POINTER_MOVE_THRESHOLD_PX) {
        dismissOnce();
      }
    };

    const handlePointerDown = () => {
      dismissOnce();
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (performance.now() - mountedAtRef.current < DISMISS_GRACE_MS) return;
      e.preventDefault();
      dismissOnce();
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [active, dismissOnce]);

  const stardate = useMemo(() => computeTngStardate(nowDate), [nowDate]);
  const shipTime = useMemo(() => formatShipClock(nowDate), [nowDate]);

  if (!active) return null;

  const theme = preferences.theme;
  const palette = getLcarsPalette(theme);
  const track = status?.currentTrack ?? null;
  const mode = status?.mode ?? 'stop';
  const duration = status?.duration ?? track?.duration ?? 0;
  const volume = status?.volume ?? activePlayer?.volume ?? 0;
  const muted = status?.muted ?? activePlayer?.muted ?? false;
  const progressPct = computeSeekProgress(elapsedTime, duration);
  const isLive = duration <= 0 && Boolean(track);

  const telemetry = track?.telemetry;
  const formatVal = telemetry?.codec && telemetry.codec !== '---' ? telemetry.codec : 'STANDBY';
  const resolutionVal =
    telemetry &&
    (telemetry.bitDepthLabel !== '---' || telemetry.sampleRateLabel !== '---')
      ? [
          telemetry.bitDepthLabel !== '---' ? telemetry.bitDepthLabel : null,
          telemetry.sampleRateLabel !== '---' ? telemetry.sampleRateLabel : null,
        ]
          .filter(Boolean)
          .join(' / ')
      : 'STD PCM';
  const bitrateVal =
    telemetry?.bitrateLabel && telemetry.bitrateLabel !== '---'
      ? telemetry.bitrateLabel
      : '---';
  const gainVal = muted ? 'MUTED' : `${Math.round(volume)}%`;

  const syncedIds = new Set<string>();
  for (const g of syncGroups) {
    if (g.members.length > 1) {
      for (const m of g.members) syncedIds.add(m.id.toLowerCase());
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex h-[100dvh] w-full flex-col overflow-hidden bg-black p-2.5 text-[var(--lcars-text)] sm:p-4"
      data-theme={theme}
      data-motion={preferences.motionEffects ? 'on' : 'off'}
      role="region"
      aria-label="LCARS Bridge Ambient Wall Display"
      onClick={() => dismissOnce()}
    >
      {/* ====================================================================
       * TOP SWEEPING OKUDA ELBOW HEADER (Flush 36px / h-9 bar alignment)
       * ==================================================================== */}
      <div className="flex h-9 shrink-0 items-stretch gap-[6px]">
        <div
          className="flex w-28 shrink-0 items-center justify-end rounded-tl-[28px] pr-3 sm:w-44"
          style={{ backgroundColor: palette.peach }}
        >
          <span
            className="lcars-display text-sm font-bold tracking-[0.09em]"
            style={{ color: palette.ink }}
          >
            LCARS 47
          </span>
        </div>

        <div className="flex min-w-0 flex-1 items-stretch gap-[6px]">
          <div className="lcars-display flex min-w-0 items-center truncate px-1.5 text-lg leading-none tracking-[0.07em] text-[var(--lcars-gold)] sm:text-2xl">
            BRIDGE WALL DISPLAY // {activePlayer?.name ?? 'USS ENTERPRISE-D'}
          </div>
          <div
            className="hidden min-w-[20px] flex-1 md:block"
            style={{ backgroundColor: palette.lavender }}
            aria-hidden="true"
          />
          {isDemoMode && (
            <span
              className="lcars-mono hidden shrink-0 items-center px-2.5 text-[11px] font-bold lg:flex"
              style={{
                backgroundColor: palette.periwinkle,
                color: 'var(--lcars-ink-on-blue)',
              }}
            >
              HOLODECK SIM
            </span>
          )}
          <div
            className="lcars-mono flex shrink-0 items-center px-3 text-xs font-bold sm:text-sm"
            style={{ backgroundColor: palette.cyan, color: palette.ink }}
          >
            SD {stardate}
          </div>
          <div
            className="lcars-mono flex shrink-0 items-center rounded-r-full px-3.5 text-xs font-bold sm:text-sm"
            style={{ backgroundColor: palette.gold, color: palette.ink }}
          >
            {shipTime}
          </div>
        </div>
      </div>

      {/* ====================================================================
       * MAIN AMBIENT WALL DISPLAY BODY (0 overflow, balanced across-room legibility)
       * ==================================================================== */}
      <div className="mt-2.5 grid min-h-0 flex-1 grid-cols-1 gap-3 overflow-hidden lg:grid-cols-[minmax(0,1.45fr)_minmax(0,0.95fr)]">
        {/* LEFT HERO: Artwork + Oversized Title + Progress + 4 Telemetry Capsules + Oversized Spectrum */}
        <div className="flex min-h-0 flex-col gap-3 overflow-hidden">
          {/* Now Playing Banner */}
          <div className="lcars-panel-bracket flex shrink-0 items-center gap-4 p-3 sm:p-4">
            <LcarsArtwork
              src={track?.artworkUrl}
              alt={track ? `${track.title} by ${track.artist}` : 'Starfleet Emblem'}
              badge={telemetry?.isHiRes ? 'HI-RES' : telemetry?.isLossless ? 'LOSSLESS' : undefined}
              className="w-24 sm:w-32 md:w-36"
            />
            <div className="flex min-w-0 flex-1 flex-col justify-center gap-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="lcars-badge lcars-badge-cyan">
                  {mode === 'play'
                    ? 'SUBSPACE SIGNAL LOCKED'
                    : mode === 'pause'
                      ? 'CARRIER PAUSED'
                      : 'STANDBY'}
                </span>
                {track?.year ? (
                  <span className="lcars-badge lcars-badge-gold">{track.year}</span>
                ) : null}
              </div>

              <h1
                className="lcars-display line-clamp-2 tracking-[0.04em] text-[var(--lcars-text)]"
                style={{ fontSize: 'clamp(1.5rem, 3.1vw, 2.85rem)' }}
              >
                {track?.title ?? 'AWAITING AUDIO TRANSMISSION'}
              </h1>

              <p className="truncate text-base font-semibold text-[var(--lcars-gold)] sm:text-xl">
                {track?.artist ?? 'USS Enterprise NCC-1701-D Acoustic Core'}
              </p>

              <p className="truncate text-sm text-[var(--lcars-text-muted)] sm:text-base">
                {track?.album ?? 'Select an archive recording or subspace stream'}
              </p>
            </div>
          </div>

          {/* Glowing LCARS Progress Bar */}
          <div className="flex shrink-0 items-center gap-2">
            <span
              className="lcars-mono flex h-7 min-w-[4.2rem] shrink-0 items-center justify-center rounded-l-full px-3 text-xs font-bold"
              style={{ backgroundColor: palette.peach, color: palette.ink }}
            >
              {formatDuration(elapsedTime)}
            </span>
            <div className="relative h-4 min-w-0 flex-1 overflow-hidden rounded-full border border-[var(--lcars-border)] bg-[#0A0E17]">
              <div
                className="h-full rounded-full transition-[width] duration-200"
                style={{
                  width: `${isLive ? 100 : progressPct}%`,
                  background: `linear-gradient(90deg, ${palette.periwinkle} 0%, ${palette.cyan} 65%, ${palette.gold} 100%)`,
                  boxShadow: `0 0 14px ${palette.cyan}`,
                }}
              />
            </div>
            <span
              className="lcars-mono flex h-7 min-w-[4.4rem] shrink-0 items-center justify-center rounded-r-full px-3 text-xs font-bold"
              style={{ backgroundColor: palette.lavender, color: palette.ink }}
            >
              {formatRemainingTime(elapsedTime, duration)}
            </span>
          </div>

          {/* 4-Capsule Signal Telemetry Readout (FORMAT, RESOLUTION, BITRATE, GAIN) */}
          <div className="grid shrink-0 grid-cols-2 gap-2 sm:grid-cols-4">
            {[
              { label: 'FORMAT', value: formatVal, color: palette.peach },
              { label: 'RESOLUTION', value: resolutionVal, color: palette.cyan },
              { label: 'BITRATE', value: bitrateVal, color: palette.lavender },
              { label: 'GAIN', value: gainVal, color: palette.gold },
            ].map((cell) => (
              <div
                key={cell.label}
                className="flex flex-col justify-between overflow-hidden rounded-xl border border-[var(--lcars-border)] bg-[#05080F] px-3 py-2"
                style={{ borderLeft: `6px solid ${cell.color}` }}
              >
                <span className="lcars-mono text-[10px] font-semibold tracking-[0.14em] text-[var(--lcars-text-muted)]">
                  {cell.label}
                </span>
                <span
                  className="lcars-display mt-0.5 truncate text-lg sm:text-xl"
                  style={{ color: cell.color }}
                >
                  {cell.value}
                </span>
              </div>
            ))}
          </div>

          {/* Oversized Screensaver Warp Spectrum Analyzer */}
          <WarpSpectrumCanvas
            mode={mode}
            elapsedTime={elapsedTime}
            duration={duration}
            volume={volume}
            muted={muted}
            trackId={track?.id}
            sampleRate={track?.sampleRate}
            bitrate={track?.bitrate}
            codec={telemetry?.codec}
            theme={theme}
            visualizerMode={preferences.visualizerMode}
            motionEffects={preferences.motionEffects}
            variant="screensaver"
            className="min-h-[160px] flex-1"
          />
        </div>

        {/* RIGHT TACTICAL COLUMN: Vertical Warp Core Conduit + Compact Enterprise-D MSD */}
        <div className="hidden min-h-0 flex-col gap-3 overflow-hidden lg:flex">
          <div className="flex min-h-0 flex-1 items-stretch gap-3 overflow-hidden">
            <WarpCoreConduit
              mode={mode}
              volume={volume}
              muted={muted}
              theme={theme}
              motionEffects={preferences.motionEffects}
              orientation="vertical"
              className="w-16 shrink-0"
            />
            <div className="flex min-h-0 min-w-0 flex-1 flex-col justify-between gap-3 overflow-hidden">
              <EnterpriseMsdPanel
                players={players}
                syncGroups={syncGroups}
                activePlayerId={activePlayerId}
                mode={mode}
                theme={theme}
                motionEffects={preferences.motionEffects}
                compact
                className="shrink-0"
              />

              {/* Bridge Ready-Room System Telemetry Matrix (Balanced 2x3 Grid) */}
              <div className="lcars-panel flex min-h-0 flex-1 flex-col justify-between p-3">
                <div className="flex shrink-0 items-center justify-between border-b border-[var(--lcars-border)] pb-1.5">
                  <span className="lcars-display text-sm tracking-[0.08em] text-[var(--lcars-peach)]">
                    ACOUSTIC TELEMETRY MATRIX
                  </span>
                  <span className="lcars-mono text-[10px] font-semibold text-[var(--lcars-cyan)]">
                    {syncGroups.filter((g) => g.members.length > 1).length} SYNC BUS
                  </span>
                </div>

                <div className="lcars-mono grid min-h-0 flex-1 grid-cols-2 grid-rows-3 gap-2 py-2 text-xs">
                  <div className="flex flex-col justify-center rounded-lg border border-[var(--lcars-border)]/70 bg-black/75 px-2.5 py-1.5">
                    <div className="text-[10px] text-[var(--lcars-text-muted)]">ACTIVE DECK</div>
                    <div className="truncate font-semibold text-[var(--lcars-gold)]">
                      {activePlayer?.name.split('//')[0]?.trim() || activePlayer?.name || 'OFFLINE'}
                    </div>
                  </div>

                  <div className="flex flex-col justify-center rounded-lg border border-[var(--lcars-border)]/70 bg-black/75 px-2.5 py-1.5">
                    <div className="text-[10px] text-[var(--lcars-text-muted)]">QUEUE DEPTH</div>
                    <div className="truncate font-semibold text-[var(--lcars-cyan)]">
                      {status
                        ? `${status.playlistCurIndex + 1} / ${Math.max(1, status.playlistTracks)} TRACKS`
                        : '0 / 0 TRACKS'}
                    </div>
                  </div>

                  <div className="flex flex-col justify-center rounded-lg border border-[var(--lcars-border)]/70 bg-black/75 px-2.5 py-1.5">
                    <div className="text-[10px] text-[var(--lcars-text-muted)]">SYNC TOPOLOGY</div>
                    <div className="truncate font-semibold text-[var(--lcars-peach)]">
                      {syncedIds.size > 0
                        ? `${syncedIds.size} DECKS LINKED`
                        : 'STANDALONE DECK'}
                    </div>
                  </div>

                  <div className="flex flex-col justify-center rounded-lg border border-[var(--lcars-border)]/70 bg-black/75 px-2.5 py-1.5">
                    <div className="text-[10px] text-[var(--lcars-text-muted)]">SIGNAL CLASS</div>
                    <div className="truncate font-semibold text-[var(--lcars-lavender)]">
                      {telemetry?.isHiRes
                        ? 'HI-RES MASTER'
                        : telemetry?.isLossless
                          ? 'LOSSLESS PCM'
                          : telemetry?.isLiveStream
                            ? 'LIVE SUBSPACE'
                            : 'STANDARD STREAM'}
                    </div>
                  </div>

                  <div className="flex flex-col justify-center rounded-lg border border-[var(--lcars-border)]/70 bg-black/75 px-2.5 py-1.5">
                    <div className="text-[10px] text-[var(--lcars-text-muted)]">DECK HARDWARE</div>
                    <div className="truncate font-semibold text-[var(--lcars-almond)]">
                      {activePlayer?.modelName || activePlayer?.model || 'UNKNOWN'}
                    </div>
                  </div>

                  <div className="flex flex-col justify-center rounded-lg border border-[var(--lcars-border)]/70 bg-black/75 px-2.5 py-1.5">
                    <div className="text-[10px] text-[var(--lcars-text-muted)]">SOURCE CORE</div>
                    <div className="truncate font-semibold text-[var(--lcars-cyan)]">
                      {isDemoMode ? 'ENTERPRISE SIM' : 'LIVE LMS RPC'}
                    </div>
                  </div>
                </div>

                <div className="lcars-mono flex shrink-0 items-center justify-between border-t border-[var(--lcars-border)] pt-1.5 text-[10px] tracking-widest text-[var(--lcars-text-muted)]">
                  <span>NCC-1701-D // GALAXY CLASS</span>
                  <span style={{ color: palette.gold }}>LCARS 47.4</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ====================================================================
       * BOTTOM SWEEPING ELBOW + DECK-BY-DECK ACOUSTIC ROUTING STRIP
       * ==================================================================== */}
      <div className="mt-2.5 flex shrink-0 flex-col gap-1.5">
        <div className="flex items-center gap-2 overflow-hidden">
          <span
            className="lcars-display flex h-7 shrink-0 items-center rounded-l-full px-3 text-xs font-bold tracking-[0.07em]"
            style={{
              backgroundColor: palette.periwinkle,
              color: 'var(--lcars-ink-on-blue)',
            }}
          >
            DECK ROUTING
          </span>
          <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-hidden">
            {players.length === 0 ? (
              <span className="lcars-mono text-xs text-[var(--lcars-text-muted)]">
                NO DECKS LINKED
              </span>
            ) : (
              players.map((p) => {
                const isAct = p.id.toLowerCase() === activePlayerId?.toLowerCase();
                const isSync = syncedIds.has(p.id.toLowerCase());
                return (
                  <div
                    key={p.id}
                    className="flex min-w-0 shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs"
                    style={{
                      backgroundColor: isAct ? palette.gold : '#070A12',
                      borderColor: isAct
                        ? palette.gold
                        : isSync
                          ? palette.cyan
                          : 'var(--lcars-border)',
                      color: isAct ? palette.ink : 'var(--lcars-text)',
                    }}
                  >
                    <span
                      className="h-2 w-2 shrink-0 rounded-full"
                      style={{
                        backgroundColor: isAct
                          ? palette.ink
                          : p.isPlaying
                            ? palette.cyan
                            : palette.peach,
                      }}
                    />
                    <span className="lcars-display max-w-[120px] truncate text-xs font-bold">
                      {p.name.split('//')[0]?.trim() || p.name}
                    </span>
                    <span className="lcars-mono text-[10px] font-semibold">
                      {p.muted ? 'MUTE' : `${Math.round(p.volume)}%`}
                    </span>
                    {isSync && (
                      <span
                        className="lcars-mono rounded-full px-1.5 text-[9px] font-bold"
                        style={{
                          backgroundColor: isAct ? palette.ink : palette.cyan,
                          color: isAct ? palette.gold : palette.ink,
                        }}
                      >
                        SYNC
                      </span>
                    )}
                  </div>
                );
              })
            )}
          </div>
          <span className="lcars-mono hidden shrink-0 text-[10px] tracking-wider text-[var(--lcars-text-muted)] md:inline">
            MOVE POINTER OR PRESS ANY KEY TO EXIT
          </span>
          <span
            className="h-7 w-12 shrink-0 rounded-r-full"
            style={{ backgroundColor: palette.peach }}
            aria-hidden="true"
          />
        </div>
      </div>
    </div>
  );
};
