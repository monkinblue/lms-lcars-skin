import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Square,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { LcarsArtwork, LcarsSeekBar } from '@/components/lcars';
import type { LcarsTheme } from '@/lms/types';
import { useLms, usePlaybackClock } from '@/state';

const VOLUME_THROTTLE_MS = 85;

export interface LcarsTransportDeckProps {
  onScrubStateChange?: (isScrubbing: boolean) => void;
}

/**
 * Isolated 4 Hz playback-clock subscriber so `LcarsTransportDeck` buttons & sliders
 * do not re-render 4 times per second while playing.
 */
const LiveTransportSeekBar: React.FC<{
  duration: number;
  disabled: boolean;
  hasSignal: boolean;
  theme: LcarsTheme;
  onSeekCommit: (sec: number) => void;
  onScrubChange?: (isScrubbing: boolean) => void;
}> = ({ duration, disabled, hasSignal, theme, onSeekCommit, onScrubChange }) => {
  const elapsedTime = usePlaybackClock();
  return (
    <LcarsSeekBar
      elapsedTime={elapsedTime}
      duration={duration}
      disabled={disabled}
      hasSignal={hasSignal}
      theme={theme}
      onSeekCommit={onSeekCommit}
      onScrubChange={onScrubChange}
    />
  );
};

export const LcarsTransportDeck: React.FC<LcarsTransportDeckProps> = ({
  onScrubStateChange,
}) => {
  const {
    status,
    activePlayer,
    activeGroup,
    preferences,
    playbackControl,
    seek,
    setVolume,
    setMute,
    setGroupMasterVolume,
    setGroupMute,
    cycleShuffle,
    cycleRepeat,
    triggerChirp,
  } = useLms();

  const isSyncedGroup = Boolean(activeGroup?.isGroup);
  const currentTrack = status?.currentTrack ?? null;
  const mode = status?.mode ?? activePlayer?.mode ?? 'stop';
  const duration = status?.duration ?? currentTrack?.duration ?? 0;

  const liveVolume = isSyncedGroup
    ? activeGroup?.averageVolume ?? 0
    : status?.volume ?? activePlayer?.volume ?? 0;
  const isMuted = isSyncedGroup
    ? Boolean(activeGroup?.allMuted)
    : Boolean(status?.muted ?? activePlayer?.muted);

  const [draggingVolume, setDraggingVolume] = useState<number | null>(null);
  const draggingValRef = useRef<number | null>(null);
  const pointerDraggingRef = useRef<boolean>(false);
  const groupBaseVolumesRef = useRef<Record<string, number> | null>(null);
  const lastSentAtRef = useRef<number>(0);
  const pendingVolRef = useRef<number | null>(null);
  const trailingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearTrailingTimer = useCallback(() => {
    if (trailingTimerRef.current) {
      clearTimeout(trailingTimerRef.current);
      trailingTimerRef.current = null;
    }
    pendingVolRef.current = null;
  }, []);

  // Clear local drag preview & trailing timers if active player/group switches
  useEffect(() => {
    clearTrailingTimer();
    pointerDraggingRef.current = false;
    draggingValRef.current = null;
    setDraggingVolume(null);
    groupBaseVolumesRef.current = null;
  }, [activePlayer?.id, activeGroup?.id, clearTrailingTimer]);

  useEffect(() => clearTrailingTimer, [clearTrailingTimer]);

  const displayedVolume = draggingVolume ?? liveVolume;
  const canControl = Boolean(activePlayer);
  const shuffleMode = status?.shuffle ?? 0;
  const repeatMode = status?.repeat ?? 0;

  const captureBaseVolumes = useCallback(() => {
    if (isSyncedGroup && activeGroup && !groupBaseVolumesRef.current) {
      // Exclude muted members so they stay muted and do not skew proportional scaling
      const unmuted = activeGroup.members.filter((m) => !m.muted);
      const targets = unmuted.length > 0 ? unmuted : activeGroup.members;
      const snapshot: Record<string, number> = {};
      for (const member of targets) {
        snapshot[member.id] = member.volume;
      }
      groupBaseVolumesRef.current = snapshot;
    }
  }, [isSyncedGroup, activeGroup]);

  const sendVolumeNow = useCallback(
    (val: number) => {
      lastSentAtRef.current = Date.now();
      if (isSyncedGroup && activeGroup) {
        captureBaseVolumes();
        if (groupBaseVolumesRef.current) {
          void setGroupMasterVolume(groupBaseVolumesRef.current, val);
        }
      } else {
        void setVolume(val);
      }
    },
    [activeGroup, captureBaseVolumes, isSyncedGroup, setGroupMasterVolume, setVolume],
  );

  const commitVolume = useCallback(
    (val: number, force = false) => {
      if (force) {
        clearTrailingTimer();
        sendVolumeNow(val);
        return;
      }
      const now = Date.now();
      const elapsed = now - lastSentAtRef.current;
      if (elapsed >= VOLUME_THROTTLE_MS) {
        clearTrailingTimer();
        sendVolumeNow(val);
        return;
      }
      // Coalesced trailing-edge throttle guarantees the latest slider position always fires
      pendingVolRef.current = val;
      if (!trailingTimerRef.current) {
        trailingTimerRef.current = setTimeout(() => {
          trailingTimerRef.current = null;
          const latest = pendingVolRef.current;
          pendingVolRef.current = null;
          if (latest !== null) {
            sendVolumeNow(latest);
          }
        }, VOLUME_THROTTLE_MS - elapsed);
      }
    },
    [clearTrailingTimer, sendVolumeNow],
  );

  const finishVolumeDrag = useCallback(
    (explicitVal?: number) => {
      const finalVal = explicitVal ?? draggingValRef.current;
      pointerDraggingRef.current = false;
      draggingValRef.current = null;
      if (finalVal !== null) {
        commitVolume(finalVal, true);
      }
      setDraggingVolume(null);
      groupBaseVolumesRef.current = null;
    },
    [commitVolume],
  );

  // Global window pointerup/pointercancel so dragging off the slider never leaks drag state
  useEffect(() => {
    if (draggingVolume === null || typeof window === 'undefined') return;
    const onGlobalRelease = () => {
      if (pointerDraggingRef.current) {
        finishVolumeDrag();
      }
    };
    window.addEventListener('pointerup', onGlobalRelease);
    window.addEventListener('pointercancel', onGlobalRelease);
    return () => {
      window.removeEventListener('pointerup', onGlobalRelease);
      window.removeEventListener('pointercancel', onGlobalRelease);
    };
  }, [draggingVolume, finishVolumeDrag]);

  const handleVolumeInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = Number(e.target.value);
    draggingValRef.current = val;
    setDraggingVolume(val);
    commitVolume(val, false);
  };

  const handleToggleMute = () => {
    triggerChirp('tap');
    if (isSyncedGroup && activeGroup) {
      void setGroupMute(
        activeGroup.members.map((m) => m.id),
        !isMuted,
      );
    } else {
      void setMute('toggle');
    }
  };

  const handleSeekCommit = useCallback(
    (sec: number) => {
      triggerChirp('tap');
      void seek(sec);
    },
    [seek, triggerChirp],
  );

  const badgeText = currentTrack?.telemetry.isHiRes
    ? 'HI-RES'
    : currentTrack?.telemetry.isLossless
      ? currentTrack.telemetry.codec
      : currentTrack?.telemetry.isLiveStream
        ? 'LIVE'
        : currentTrack?.telemetry.codec !== '---'
          ? currentTrack?.telemetry.codec
          : undefined;

  const shuffleLabel =
    shuffleMode === 1 ? 'SHF:TRK' : shuffleMode === 2 ? 'SHF:ALB' : 'SHF';
  const repeatLabel =
    repeatMode === 1 ? 'RPT:1' : repeatMode === 2 ? 'RPT:ALL' : 'RPT';

  return (
    <footer
      aria-label="LCARS Master Transport Deck"
      className="w-full min-w-0 rounded-xl border border-[var(--lcars-border)] bg-[#04060b] px-2 py-1.5 sm:px-3 sm:py-2"
    >
      <div className="flex flex-col gap-1.5 lg:grid lg:grid-cols-[minmax(210px,1.15fr)_minmax(310px,1.7fr)_minmax(200px,1fr)] lg:items-center lg:gap-4">
        {/* Left: Compact Artwork + Track Info */}
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="h-10 w-10 shrink-0 sm:h-12 sm:w-12">
            <LcarsArtwork
              src={currentTrack?.artworkUrl}
              alt={currentTrack ? `${currentTrack.title} cover` : 'LCARS standby crest'}
              className="h-full w-full"
            />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <p className="lcars-display truncate text-sm font-bold uppercase tracking-[0.05em] text-[var(--lcars-text)] sm:text-base">
                {currentTrack?.title ?? 'NO AUDIO SIGNAL'}
              </p>
              {badgeText && (
                <span
                  className={`shrink-0 ${
                    currentTrack?.telemetry.isHiRes
                      ? 'lcars-badge lcars-badge-gold'
                      : 'lcars-badge lcars-badge-cyan'
                  }`}
                >
                  {badgeText}
                </span>
              )}
            </div>
            <p className="truncate text-xs text-[var(--lcars-peach)]">
              {currentTrack
                ? `${currentTrack.artist}${currentTrack.album ? ` · ${currentTrack.album}` : ''}`
                : activePlayer
                  ? `${activePlayer.name} · STANDBY`
                  : 'SELECT DECK TO ENGAGE'}
            </p>
          </div>
        </div>

        {/* Center: Transport Capsules + Seek Bar */}
        <div className="flex min-w-0 flex-col gap-1.5">
          <div className="flex flex-wrap items-center justify-center gap-1.5">
            <button
              type="button"
              disabled={!canControl}
              aria-label={`Cycle shuffle mode (current: ${shuffleLabel})`}
              aria-pressed={shuffleMode !== 0}
              onClick={() => {
                triggerChirp('tap');
                void cycleShuffle();
              }}
              className={`lcars-pill inline-flex min-h-[32px] items-center gap-1 px-2.5 text-[11px] font-bold tracking-[0.06em] ${
                shuffleMode !== 0 ? 'lcars-pill-lavender' : 'lcars-pill-outline'
              }`}
            >
              <Shuffle className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">{shuffleLabel}</span>
            </button>

            <button
              type="button"
              disabled={!canControl}
              aria-label="Previous track"
              onClick={() => {
                triggerChirp('tap');
                void playbackControl('prev');
              }}
              className="lcars-pill lcars-pill-peach inline-flex min-h-[34px] min-w-[38px] items-center justify-center px-3"
            >
              <SkipBack className="h-4 w-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              disabled={!canControl}
              aria-label={mode === 'play' ? 'Hold playback (Pause)' : 'Engage playback (Play)'}
              title={mode === 'play' ? 'Hold playback (Pause)' : 'Engage playback (Play)'}
              onClick={() => {
                triggerChirp(mode === 'play' ? 'tap' : 'engage');
                void playbackControl('toggle');
              }}
              className={`lcars-pill inline-flex min-h-[36px] items-center justify-center gap-1.5 px-5 text-xs font-bold tracking-[0.1em] ${
                mode === 'play' ? 'lcars-pill-cyan' : 'lcars-pill-gold'
              }`}
            >
              {mode === 'play' ? (
                <>
                  <Pause className="h-4 w-4" aria-hidden="true" />
                  <span>HOLD</span>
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
              disabled={!canControl}
              aria-label="Stop playback"
              onClick={() => {
                triggerChirp('tap');
                void playbackControl('stop');
              }}
              className="lcars-pill lcars-pill-outline inline-flex min-h-[34px] min-w-[36px] items-center justify-center px-2.5"
            >
              <Square className="h-3.5 w-3.5" aria-hidden="true" />
            </button>

            <button
              type="button"
              disabled={!canControl}
              aria-label="Next track"
              onClick={() => {
                triggerChirp('tap');
                void playbackControl('next');
              }}
              className="lcars-pill lcars-pill-peach inline-flex min-h-[34px] min-w-[38px] items-center justify-center px-3"
            >
              <SkipForward className="h-4 w-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              disabled={!canControl}
              aria-label={`Cycle repeat mode (current: ${repeatLabel})`}
              aria-pressed={repeatMode !== 0}
              onClick={() => {
                triggerChirp('tap');
                void cycleRepeat();
              }}
              className={`lcars-pill inline-flex min-h-[32px] items-center gap-1 px-2.5 text-[11px] font-bold tracking-[0.06em] ${
                repeatMode !== 0 ? 'lcars-pill-blue' : 'lcars-pill-outline'
              }`}
            >
              {repeatMode === 1 ? (
                <Repeat1 className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Repeat className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span className="hidden sm:inline">{repeatLabel}</span>
            </button>
          </div>

          <LiveTransportSeekBar
            duration={duration}
            disabled={!canControl}
            hasSignal={Boolean(currentTrack || status?.isRemote)}
            theme={preferences.theme}
            onSeekCommit={handleSeekCommit}
            onScrubChange={onScrubStateChange}
          />
        </div>

        {/* Right: Master Group / Deck Gain + Mute Pill */}
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            disabled={!canControl}
            aria-label={isMuted ? 'Unmute audio' : 'Mute audio'}
            aria-pressed={isMuted}
            onClick={handleToggleMute}
            className={`lcars-pill inline-flex min-h-[34px] shrink-0 items-center gap-1 px-3 text-xs font-bold tracking-[0.06em] ${
              isMuted ? 'lcars-pill-red' : 'lcars-pill-gold'
            }`}
          >
            {isMuted ? (
              <VolumeX className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Volume2 className="h-4 w-4" aria-hidden="true" />
            )}
            <span className="lcars-mono w-8 text-right">
              {isMuted ? 'MUTE' : `${displayedVolume}%`}
            </span>
          </button>

          <div className="flex min-w-0 flex-1 flex-col">
            <div className="flex items-center justify-between text-[10px] uppercase tracking-[0.14em] text-[var(--lcars-text-muted)]">
              <span className="lcars-mono truncate">
                {isSyncedGroup
                  ? `GROUP GAIN (${activeGroup?.members.length ?? 2})`
                  : 'DECK GAIN'}
              </span>
              <span className="lcars-mono text-[var(--lcars-gold)]">
                {displayedVolume}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              step={1}
              disabled={!canControl}
              value={displayedVolume}
              aria-label={isSyncedGroup ? 'Master sync group gain' : 'Active deck gain'}
              aria-valuetext={isMuted ? 'Muted' : `${displayedVolume}%`}
              style={
                {
                  '--slider-progress': `${displayedVolume}%`,
                } as React.CSSProperties
              }
              onPointerDown={() => {
                pointerDraggingRef.current = true;
                captureBaseVolumes();
              }}
              onKeyDown={() => captureBaseVolumes()}
              onChange={handleVolumeInput}
              onPointerUp={(e) => finishVolumeDrag(Number(e.currentTarget.value))}
              onKeyUp={(e) => finishVolumeDrag(Number(e.currentTarget.value))}
              onBlur={(e) => {
                if (draggingValRef.current !== null) {
                  finishVolumeDrag(Number(e.currentTarget.value));
                }
              }}
              className="lcars-range lcars-range-gold w-full"
            />
          </div>
        </div>
      </div>
    </footer>
  );
};
