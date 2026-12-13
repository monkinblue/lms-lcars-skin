import { useEffect, useState } from 'react';
import { formatSleepCountdown } from '@/lms/seekInterpolation';

export interface SleepCountdownState {
  remainingSec: number;
  isActive: boolean;
  isFinalMinute: boolean;
  label: string;
  tMinusLabel: string;
}

function computeRemaining(baseSec: number, updatedAt: number, nowMs: number): number {
  if (!Number.isFinite(baseSec) || baseSec <= 0) return 0;
  const anchor = Number.isFinite(updatedAt) && updatedAt > 0 ? updatedAt : nowMs;
  const elapsed = Math.max(0, (nowMs - anchor) / 1000);
  return Math.max(0, Math.round(baseSec - elapsed));
}

/**
 * Shared 1 Hz sleep-timer countdown hook used across Header Controls, Engineering Ops,
 * and Bridge Ambient Wall Display Screensaver. Flags the final 60 seconds (`isFinalMinute`)
 * for LCARS Condition Yellow `"T-MINUS 00:59"` visual warning pulses.
 */
export function useSleepCountdown(
  sleepRemainingSec: number | null | undefined,
  updatedAt: number | null | undefined,
): SleepCountdownState {
  const baseSec =
    typeof sleepRemainingSec === 'number' && Number.isFinite(sleepRemainingSec) && sleepRemainingSec > 0
      ? sleepRemainingSec
      : 0;
  const anchorMs =
    typeof updatedAt === 'number' && Number.isFinite(updatedAt) && updatedAt > 0
      ? updatedAt
      : Date.now();

  const [remainingSec, setRemainingSec] = useState<number>(() =>
    computeRemaining(baseSec, anchorMs, Date.now()),
  );

  useEffect(() => {
    if (baseSec <= 0) {
      setRemainingSec(0);
      return;
    }

    const sync = () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      setRemainingSec(computeRemaining(baseSec, anchorMs, Date.now()));
    };

    setRemainingSec(computeRemaining(baseSec, anchorMs, Date.now()));

    const intervalId = setInterval(sync, 1000);
    const onVisibility = () => {
      if (typeof document !== 'undefined' && !document.hidden) {
        setRemainingSec(computeRemaining(baseSec, anchorMs, Date.now()));
      }
    };
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', onVisibility);
    }

    return () => {
      clearInterval(intervalId);
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onVisibility);
      }
    };
  }, [baseSec, anchorMs]);

  const isActive = remainingSec > 0;
  const isFinalMinute = isActive && remainingSec <= 60;
  const label = formatSleepCountdown(remainingSec);
  const tMinusLabel = isFinalMinute ? `T-MINUS ${label}` : label;

  return {
    remainingSec,
    isActive,
    isFinalMinute,
    label,
    tMinusLabel,
  };
}
