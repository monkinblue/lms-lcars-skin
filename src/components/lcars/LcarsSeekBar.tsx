import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import {
  computeSeekProgress,
  formatDuration,
  formatRemainingTime,
} from '@/lms/seekInterpolation';
import type { LcarsTheme } from '@/lms/types';

const KEYBOARD_SEEK_DEBOUNCE_MS = 220;

export interface LcarsSeekBarProps {
  elapsedTime: number;
  duration: number;
  disabled?: boolean;
  hasSignal?: boolean;
  theme: LcarsTheme;
  onSeekCommit: (seconds: number) => void;
  onScrubChange?: (isScrubbing: boolean, previewSeconds: number) => void;
  className?: string;
}

export const LcarsSeekBar: React.FC<LcarsSeekBarProps> = ({
  elapsedTime,
  duration,
  disabled = false,
  hasSignal = true,
  theme,
  onSeekCommit,
  onScrubChange,
  className = '',
}) => {
  const inputId = useId();
  const safeDuration = Number.isFinite(duration) && duration > 0 ? duration : 0;
  const safeElapsed = Number.isFinite(elapsedTime) ? Math.max(0, elapsedTime) : 0;
  const clampedElapsed =
    safeDuration > 0 ? Math.min(safeDuration, safeElapsed) : safeElapsed;

  const isStandby = disabled || (!hasSignal && safeDuration <= 0);
  const isLiveStream = !disabled && hasSignal && safeDuration <= 0;
  const effectiveDisabled = disabled || safeDuration <= 0;

  const [isScrubbing, setIsScrubbing] = useState(false);
  const [previewSec, setPreviewSec] = useState(clampedElapsed);
  const pointerActiveRef = useRef(false);
  const previewRef = useRef(clampedElapsed);
  const kbSeekTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearKbSeekTimer = useCallback(() => {
    if (kbSeekTimerRef.current) {
      clearTimeout(kbSeekTimerRef.current);
      kbSeekTimerRef.current = null;
    }
  }, []);

  useEffect(() => clearKbSeekTimer, [clearKbSeekTimer]);

  useEffect(() => {
    if (!isScrubbing) {
      setPreviewSec(clampedElapsed);
      previewRef.current = clampedElapsed;
    }
  }, [clampedElapsed, isScrubbing]);

  const commitScrub = useCallback(() => {
    if (!pointerActiveRef.current) return;
    pointerActiveRef.current = false;
    setIsScrubbing(false);
    const target = previewRef.current;
    onScrubChange?.(false, target);
    onSeekCommit(target);
  }, [onScrubChange, onSeekCommit]);

  useEffect(() => {
    if (!isScrubbing || !pointerActiveRef.current || typeof window === 'undefined') return;
    const handleGlobalUp = () => commitScrub();
    window.addEventListener('pointerup', handleGlobalUp);
    window.addEventListener('pointercancel', handleGlobalUp);
    return () => {
      window.removeEventListener('pointerup', handleGlobalUp);
      window.removeEventListener('pointercancel', handleGlobalUp);
    };
  }, [isScrubbing, commitScrub]);

  const displayedElapsed = isScrubbing ? previewSec : clampedElapsed;
  const pct = computeSeekProgress(displayedElapsed, safeDuration);

  const elapsedLabel = isStandby ? '00:00' : formatDuration(displayedElapsed);
  const remainingLabel = isStandby
    ? '--:--'
    : formatRemainingTime(displayedElapsed, safeDuration);

  const ariaValueText = isStandby
    ? 'Standby, no active signal'
    : isLiveStream
      ? `Live stream, elapsed ${elapsedLabel}`
      : `${elapsedLabel} of ${formatDuration(safeDuration)}`;

  const handlePointerDown = () => {
    if (effectiveDisabled) return;
    clearKbSeekTimer();
    pointerActiveRef.current = true;
    setIsScrubbing(true);
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (effectiveDisabled) return;
    const nextVal = Number(e.target.value);
    if (!Number.isFinite(nextVal)) return;
    previewRef.current = nextVal;
    setPreviewSec(nextVal);
    if (pointerActiveRef.current) {
      onScrubChange?.(true, nextVal);
    } else {
      // 220ms keyboard seek debounce (batches rapid ArrowLeft/ArrowRight presses into 1 RPC)
      setIsScrubbing(true);
      onScrubChange?.(true, nextVal);
      clearKbSeekTimer();
      kbSeekTimerRef.current = setTimeout(() => {
        kbSeekTimerRef.current = null;
        setIsScrubbing(false);
        const committed = previewRef.current;
        onScrubChange?.(false, committed);
        onSeekCommit(committed);
      }, KEYBOARD_SEEK_DEBOUNCE_MS);
    }
  };

  return (
    <div
      className={`flex min-w-0 items-center gap-1.5 ${className}`}
      data-theme={theme}
    >
      {/* Left LCARS Rounded Elapsed Cap */}
      <label
        htmlFor={inputId}
        className="lcars-mono flex h-7 min-w-[3.6rem] shrink-0 items-center justify-center rounded-l-full px-2.5 text-xs font-semibold"
        style={{
          backgroundColor: isScrubbing
            ? 'var(--lcars-gold)'
            : 'var(--lcars-peach)',
          color: 'var(--lcars-ink)',
        }}
      >
        {elapsedLabel}
      </label>

      {/* Center Interactive Capsule Track */}
      <div className="relative flex min-w-0 flex-1 flex-col justify-center">
        {isStandby ? (
          <div className="relative flex h-10 items-center justify-center rounded-md border border-[var(--lcars-border)] bg-[#04060B] px-3">
            <span className="lcars-mono truncate text-[11px] font-semibold tracking-[0.16em] text-[var(--lcars-text-muted)] uppercase">
              STANDBY // NO SIGNAL
            </span>
            <input
              id={inputId}
              type="range"
              min={0}
              max={100}
              step={1}
              value={0}
              disabled
              aria-label="Track playback position"
              aria-valuetext={ariaValueText}
              onChange={() => {}}
              className="sr-only"
            />
          </div>
        ) : (
          <div className="relative flex min-h-10 items-center">
            <input
              id={inputId}
              type="range"
              min={0}
              max={safeDuration > 0 ? safeDuration : 1}
              step={1}
              value={safeDuration > 0 ? Math.min(safeDuration, displayedElapsed) : 0}
              disabled={effectiveDisabled}
              aria-label="Track playback position"
              aria-valuetext={ariaValueText}
              onPointerDown={handlePointerDown}
              onPointerUp={commitScrub}
              onPointerCancel={commitScrub}
              onChange={handleChange}
              className={isScrubbing ? 'lcars-range-gold' : 'lcars-range'}
              style={
                {
                  '--slider-progress': `${isLiveStream ? 100 : pct}%`,
                } as React.CSSProperties
              }
            />
            {/* Decorative Okuda Sub-Scale Ticks underneath track */}
            <div
              className="pointer-events-none absolute right-1 bottom-0.5 left-1 flex justify-between opacity-45"
              aria-hidden="true"
            >
              <span className="h-1 w-[2px] bg-[var(--lcars-peach)]" />
              <span className="h-1 w-[1px] bg-[var(--lcars-text-muted)]" />
              <span className="h-1 w-[2px] bg-[var(--lcars-cyan)]" />
              <span className="h-1 w-[1px] bg-[var(--lcars-text-muted)]" />
              <span className="h-1 w-[2px] bg-[var(--lcars-gold)]" />
              <span className="h-1 w-[1px] bg-[var(--lcars-text-muted)]" />
              <span className="h-1 w-[2px] bg-[var(--lcars-cyan)]" />
              <span className="h-1 w-[1px] bg-[var(--lcars-text-muted)]" />
              <span className="h-1 w-[2px] bg-[var(--lcars-peach)]" />
            </div>
          </div>
        )}
      </div>

      {/* Right LCARS Rounded Remaining / Glowing LIVE Cap */}
      <span
        className={`lcars-mono flex h-7 min-w-[3.8rem] shrink-0 items-center justify-center rounded-r-full px-2.5 text-xs font-semibold ${
          isLiveStream ? 'lcars-pulse-soft' : ''
        }`}
        style={{
          backgroundColor: isLiveStream
            ? 'var(--lcars-cyan)'
            : 'var(--lcars-lavender)',
          color: 'var(--lcars-ink)',
          boxShadow: isLiveStream ? '0 0 12px var(--lcars-glow-cyan)' : undefined,
        }}
        aria-hidden="true"
      >
        {remainingLabel}
      </span>
    </div>
  );
};
