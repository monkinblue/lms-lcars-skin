import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Lock,
  LogOut,
  Moon,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Unlock,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  computeSeekProgress,
  formatDuration,
  formatRemainingTime,
} from '@/lms/seekInterpolation';
import { computeTngStardate } from '@/lms/stardate';
import { useLms, usePlaybackClock, useSleepCountdown } from '@/state';
import { EnterpriseMsdPanel } from './EnterpriseMsdPanel';
import { LcarsArtwork } from './LcarsArtwork';
import { getLcarsPalette } from './themePalette';
import { WarpCoreConduit } from './WarpCoreConduit';
import { WarpSpectrumCanvas } from './WarpSpectrumCanvas';

export interface LcarsScreensaverProps {
  active: boolean;
  onDismiss: (immediate?: boolean) => void;
}

const DISMISS_GRACE_MS = 450;
const POINTER_MOVE_THRESHOLD_PX = 12;
const DOCKED_HUD_AUTO_HIDE_MS = 5000;
const DOCKED_STORAGE_KEY = 'lms-lcars-skin.screensaver-docked.v1';

function loadDockedPref(): boolean {
  try {
    if (typeof globalThis === 'undefined' || !('localStorage' in globalThis)) {
      return false;
    }
    return globalThis.localStorage.getItem(DOCKED_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function saveDockedPref(docked: boolean): void {
  try {
    if (typeof globalThis === 'undefined' || !('localStorage' in globalThis)) {
      return;
    }
    globalThis.localStorage.setItem(DOCKED_STORAGE_KEY, docked ? '1' : '0');
  } catch {
    // Ignore storage errors
  }
}

function formatShipClock(date: Date): string {
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  const ss = String(date.getSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

const LcarsScreensaverActive: React.FC<{ onDismiss: (immediate?: boolean) => void }> = ({
  onDismiss,
}) => {
  const {
    status,
    players,
    syncGroups,
    activePlayer,
    activePlayerId,
    activeGroup,
    preferences,
    isDemoMode,
    playbackControl,
    setVolume,
    setMute,
    setGroupMasterVolume,
    setGroupMute,
    triggerChirp,
  } = useLms();

  const elapsedTime = usePlaybackClock();
  const sleep = useSleepCountdown(status?.sleepRemainingSec, status?.updatedAt);

  const [nowDate, setNowDate] = useState<Date>(() => new Date());
  const [docked, setDocked] = useState<boolean>(() => loadDockedPref());
  const [hudVisible, setHudVisible] = useState<boolean>(false);

  const mountedAtRef = useRef<number>(performance.now());
  const pointerOriginRef = useRef<{ x: number; y: number } | null>(null);
  const dismissedRef = useRef<boolean>(false);
  const hudTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dockedRef = useRef<boolean>(docked);
  dockedRef.current = docked;

  const clearHudTimer = useCallback(() => {
    if (hudTimerRef.current) {
      clearTimeout(hudTimerRef.current);
      hudTimerRef.current = null;
    }
  }, []);

  const revealDockedHud = useCallback(() => {
    setHudVisible(true);
    clearHudTimer();
    hudTimerRef.current = setTimeout(() => {
      hudTimerRef.current = null;
      setHudVisible(false);
    }, DOCKED_HUD_AUTO_HIDE_MS);
  }, [clearHudTimer]);

  useEffect(() => clearHudTimer, [clearHudTimer]);

  const dismissOnce = useCallback(
    (immediate = false) => {
      if (dismissedRef.current) return;
      if (!immediate && performance.now() - mountedAtRef.current < DISMISS_GRACE_MS) return;
      dismissedRef.current = true;
      onDismiss(immediate);
    },
    [onDismiss],
  );

  // Live 1s chronometer while screensaver is active
  useEffect(() => {
    setNowDate(new Date());
    const id = window.setInterval(() => {
      setNowDate(new Date());
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  // Dismissal & Docked Wall Kiosk interaction handling
  useEffect(() => {
    mountedAtRef.current = performance.now();
    dismissedRef.current = false;
    pointerOriginRef.current = null;

    const handlePointerMove = (e: PointerEvent) => {
      if (dockedRef.current) return;
      if (performance.now() - mountedAtRef.current < DISMISS_GRACE_MS) return;
      const origin = pointerOriginRef.current;
      if (!origin) {
        pointerOriginRef.current = { x: e.clientX, y: e.clientY };
        return;
      }
      const dist = Math.hypot(e.clientX - origin.x, e.clientY - origin.y);
      if (dist > POINTER_MOVE_THRESHOLD_PX) {
        dismissOnce(false);
      }
    };

    const handleWheel = () => {
      if (dockedRef.current) return;
      dismissOnce(false);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        dismissOnce(true); // Immediate Escape dismissal bypasses grace window
        return;
      }
      if (dockedRef.current) {
        revealDockedHud();
        return;
      }
      if (performance.now() - mountedAtRef.current < DISMISS_GRACE_MS) return;
      e.preventDefault();
      dismissOnce(false);
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('wheel', handleWheel, { passive: true });
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('wheel', handleWheel);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [dismissOnce, revealDockedHud]);

  const stardate = useMemo(() => computeTngStardate(nowDate), [nowDate]);
  const shipTime = useMemo(() => formatShipClock(nowDate), [nowDate]);

  const theme = preferences.theme;
  const palette = getLcarsPalette(theme);
  const track = status?.currentTrack ?? null;
  const mode = status?.mode ?? 'stop';
  const duration = status?.duration ?? track?.duration ?? 0;
  const isSyncedGroup = Boolean(activeGroup?.isGroup);
  const volume = isSyncedGroup
    ? activeGroup?.averageVolume ?? 0
    : status?.volume ?? activePlayer?.volume ?? 0;
  const muted = isSyncedGroup
    ? Boolean(activeGroup?.allMuted)
    : status?.muted ?? activePlayer?.muted ?? false;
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

  const queueDepthLabel =
    status && status.playlistTracks > 0 && status.playlistCurIndex >= 0
      ? `${status.playlistCurIndex + 1} / ${status.playlistTracks} TRACKS`
      : '0 / 0 TRACKS';

  const syncedIds = useMemo(() => {
    const set = new Set<string>();
    for (const g of syncGroups) {
      if (g.members.length > 1) {
        for (const m of g.members) set.add(m.id.toLowerCase());
      }
    }
    return set;
  }, [syncGroups]);

  const handleToggleDocked = (e: React.MouseEvent) => {
    e.stopPropagation();
    triggerChirp('confirm');
    const next = !docked;
    setDocked(next);
    saveDockedPref(next);
    if (next) {
      revealDockedHud();
    } else {
      clearHudTimer();
      setHudVisible(false);
    }
  };

  const handleSurfacePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    // Ignore clicks on interactive controls inside the screensaver
    if ((e.target as HTMLElement | null)?.closest('button, input, [data-dock-control]')) {
      return;
    }
    if (docked) {
      revealDockedHud();
      return;
    }
    // Prevent touch ghost-clicks from falling through onto underlying console buttons
    if (e.pointerType === 'touch') {
      e.preventDefault();
    }
    dismissOnce(false);
  };

  const handleDockedVolumeChange = (nextVal: number) => {
    revealDockedHud();
    if (isSyncedGroup && activeGroup) {
      const unmuted = activeGroup.members.filter((m) => !m.muted);
      const targets = unmuted.length > 0 ? unmuted : activeGroup.members;
      const base = Object.fromEntries(targets.map((m) => [m.id, m.volume]));
      void setGroupMasterVolume(base, nextVal);
    } else {
      void setVolume(nextVal);
    }
  };

  const handleDockedMuteToggle = () => {
    revealDockedHud();
    triggerChirp('tap');
    if (isSyncedGroup && activeGroup) {
      void setGroupMute(
        activeGroup.members.map((m) => m.id),
        !muted,
      );
    } else {
      void setMute('toggle');
    }
  };

  return (
    <div
      className="lcars-safe-overlay fixed inset-0 z-50 flex h-[100dvh] w-full flex-col overflow-hidden bg-black text-[var(--lcars-text)]"
      data-theme={theme}
      data-motion={preferences.motionEffects ? 'on' : 'off'}
      role="region"
      aria-label="LCARS Bridge Ambient Wall Display"
      onPointerDown={handleSurfacePointerDown}
    >
      {/* Gentle 1–2px 60-second OLED burn-in drift container (compositor transform only) */}
      <div
        className={`flex min-h-0 flex-1 flex-col overflow-hidden ${
          preferences.motionEffects ? 'lcars-oled-drift' : ''
        }`}
      >
        {/* ====================================================================
         * TOP SWEEPING OKUDA ELBOW HEADER
         * ==================================================================== */}
        <div className="flex h-9 shrink-0 items-stretch gap-[6px]">
          <div
            className="flex w-24 shrink-0 items-center justify-end rounded-tl-[28px] pr-3 sm:w-44"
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
            <div className="lcars-display flex min-w-0 items-center truncate px-1.5 text-base leading-none tracking-[0.07em] text-[var(--lcars-gold)] sm:text-2xl">
              {docked ? 'DOCKED WALL' : 'BRIDGE WALL'} // {activePlayer?.name ?? 'USS ENTERPRISE-D'}
            </div>
            <div
              className="hidden min-w-[20px] flex-1 md:block"
              style={{ backgroundColor: palette.lavender }}
              aria-hidden="true"
            />
            {sleep.isActive && (
              <div
                className={`lcars-mono flex shrink-0 items-center gap-1 px-2.5 text-xs font-bold ${
                  sleep.isFinalMinute ? 'lcars-sleep-pulse' : ''
                }`}
                style={{
                  backgroundColor: sleep.isFinalMinute ? palette.gold : palette.lavender,
                  color: palette.ink,
                }}
              >
                <Moon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{sleep.tMinusLabel}</span>
              </div>
            )}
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
            <button
              type="button"
              data-dock-control="true"
              aria-pressed={docked}
              onClick={handleToggleDocked}
              title={
                docked
                  ? 'Docked Wall Mode active (tap screen for transport HUD; click to return to ambient screensaver)'
                  : 'Engage Docked Kiosk Wall Mode (keeps wall open & reveals transport controls on tap)'
              }
              className="lcars-mono flex shrink-0 cursor-pointer items-center gap-1 px-2.5 text-[11px] font-bold tracking-wider transition-opacity hover:opacity-90"
              style={{
                backgroundColor: docked ? palette.gold : palette.periwinkle,
                color: docked ? palette.ink : 'var(--lcars-ink-on-blue)',
              }}
            >
              {docked ? (
                <Lock className="h-3 w-3" aria-hidden="true" />
              ) : (
                <Unlock className="h-3 w-3" aria-hidden="true" />
              )}
              <span className="hidden sm:inline">{docked ? 'DOCKED WALL' : 'DOCK WALL'}</span>
            </button>
            <div
              className="lcars-mono hidden shrink-0 items-center px-3 text-xs font-bold sm:flex sm:text-sm"
              style={{ backgroundColor: palette.cyan, color: palette.ink }}
            >
              SD {stardate}
            </div>
            <div
              className="lcars-mono flex shrink-0 items-center rounded-r-full px-3 text-xs font-bold sm:px-3.5 sm:text-sm"
              style={{ backgroundColor: palette.gold, color: palette.ink }}
            >
              {shipTime}
            </div>
          </div>
        </div>

        {/* ====================================================================
         * MAIN AMBIENT WALL DISPLAY BODY
         * ==================================================================== */}
        <div className="mt-2.5 grid min-h-0 flex-1 grid-cols-1 gap-3 overflow-hidden lg:grid-cols-[minmax(0,1.45fr)_minmax(0,0.95fr)]">
          {/* LEFT HERO */}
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
                style={{
                  backgroundColor: isLive ? palette.cyan : palette.lavender,
                  color: palette.ink,
                }}
              >
                {formatRemainingTime(elapsedTime, duration)}
              </span>
            </div>

            {/* 4-Capsule Signal Telemetry Readout */}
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

          {/* RIGHT TACTICAL COLUMN */}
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

                {/* Bridge Ready-Room System Telemetry Matrix */}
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
                        {queueDepthLabel}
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
                      <div className="text-[10px] text-[var(--lcars-text-muted)]">
                        {sleep.isActive ? 'STANDBY CHRONO' : 'DECK HARDWARE'}
                      </div>
                      <div
                        className="truncate font-semibold"
                        style={{
                          color: sleep.isFinalMinute ? palette.gold : palette.almond,
                        }}
                      >
                        {sleep.isActive
                          ? sleep.tMinusLabel
                          : activePlayer?.modelName || activePlayer?.model || 'UNKNOWN'}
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
         * AUTO-HIDING DOCKED WALL KIOSK TRANSPORT & GAIN HUD STRIP
         * ==================================================================== */}
        {docked && hudVisible && (
          <div
            data-dock-control="true"
            onPointerDown={(e) => {
              e.stopPropagation();
              revealDockedHud();
            }}
            className="mt-2 flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-2xl border-2 border-[var(--lcars-gold)] bg-[#060912]/96 px-3 py-2 shadow-2xl"
          >
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                aria-label="Previous track"
                onClick={() => {
                  revealDockedHud();
                  triggerChirp('tap');
                  void playbackControl('prev');
                }}
                className="lcars-pill lcars-pill-peach min-h-[36px] px-3"
              >
                <SkipBack className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label={mode === 'play' ? 'Pause playback' : 'Play'}
                onClick={() => {
                  revealDockedHud();
                  triggerChirp(mode === 'play' ? 'tap' : 'engage');
                  void playbackControl('toggle');
                }}
                className={`lcars-pill min-h-[36px] px-4 text-xs font-bold ${
                  mode === 'play' ? 'lcars-pill-cyan' : 'lcars-pill-gold'
                }`}
              >
                {mode === 'play' ? (
                  <>
                    <Pause className="h-4 w-4" aria-hidden="true" />
                    <span>PAUSE</span>
                  </>
                ) : (
                  <>
                    <Play className="h-4 w-4" aria-hidden="true" />
                    <span>ENGAGE</span>
                  </>
                )}
              </button>
              <button
                type="button"
                aria-label="Next track"
                onClick={() => {
                  revealDockedHud();
                  triggerChirp('tap');
                  void playbackControl('next');
                }}
                className="lcars-pill lcars-pill-peach min-h-[36px] px-3"
              >
                <SkipForward className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="flex min-w-[180px] flex-1 items-center gap-2 sm:max-w-xs">
              <button
                type="button"
                aria-label={muted ? 'Unmute audio' : 'Mute audio'}
                aria-pressed={muted}
                onClick={handleDockedMuteToggle}
                className={`lcars-pill min-h-[36px] shrink-0 px-3 text-xs font-bold ${
                  muted ? 'lcars-pill-red' : 'lcars-pill-gold'
                }`}
              >
                {muted ? (
                  <VolumeX className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Volume2 className="h-4 w-4" aria-hidden="true" />
                )}
                <span className="lcars-mono">{muted ? 'MUTE' : `${Math.round(volume)}%`}</span>
              </button>
              <input
                type="range"
                min={0}
                max={100}
                step={1}
                value={Math.round(volume)}
                aria-label="Docked wall volume"
                style={{ '--slider-progress': `${Math.round(volume)}%` } as React.CSSProperties}
                onChange={(e) => handleDockedVolumeChange(Number(e.target.value))}
                className="lcars-range lcars-range-gold w-full"
              />
            </div>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                triggerChirp('tap');
                dismissOnce(true);
              }}
              className="lcars-pill lcars-pill-red inline-flex min-h-[36px] shrink-0 items-center gap-1.5 px-4 text-xs font-bold tracking-[0.08em]"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span>EXIT WALL</span>
            </button>
          </div>
        )}

        {/* ====================================================================
         * BOTTOM SWEEPING ELBOW + SCROLLABLE DECK-BY-DECK ACOUSTIC ROUTING STRIP
         * ==================================================================== */}
        <div className="mt-2.5 flex shrink-0 flex-col gap-1.5">
          <div className="flex items-center gap-2">
            <span
              className="lcars-display flex h-7 shrink-0 items-center rounded-l-full px-3 text-xs font-bold tracking-[0.07em]"
              style={{
                backgroundColor: palette.periwinkle,
                color: 'var(--lcars-ink-on-blue)',
              }}
            >
              DECK ROUTING
            </span>
            <div
              role="region"
              tabIndex={0}
              aria-label="Deck acoustic routing strip"
              data-dock-control="true"
              className="lcars-scroll flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto pb-0.5"
            >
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
              {docked
                ? 'TAP SCREEN FOR CONTROLS · ESC TO EXIT'
                : 'MOVE POINTER, SCROLL, OR PRESS ANY KEY TO EXIT'}
            </span>
            <span
              className="h-7 w-12 shrink-0 rounded-r-full"
              style={{ backgroundColor: palette.peach }}
              aria-hidden="true"
            />
          </div>
        </div>
      </div>
    </div>
  );
};

export const LcarsScreensaver: React.FC<LcarsScreensaverProps> = ({
  active,
  onDismiss,
}) => {
  if (!active) return null;
  return <LcarsScreensaverActive onDismiss={onDismiss} />;
};
