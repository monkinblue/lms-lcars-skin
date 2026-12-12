// ============================================================================
// LCARS 47 // Zero-Dependency Web Audio TNG Console Chirp Synthesizer
// Strictly guarded, lazy AudioContext, subtle 30-65ms sine tones at <= 0.06 gain
// ============================================================================

import type { LcarsChirpKind } from './types';

export interface ChirpSegment {
  frequencyHz: number;
  durationMs: number;
  gain: number;
}

export interface ChirpProfile {
  kind: LcarsChirpKind;
  totalDurationMs: number;
  segments: readonly ChirpSegment[];
}

export const LCARS_CHIRP_MAX_GAIN = 0.06;

/**
 * Authentic subtle Starfleet TNG LCARS keypad tone profiles.
 * Every profile stays within 30-65ms total duration and <= 0.06 peak gain
 * with smooth attack/release ramps to guarantee zero clicks or pops.
 */
export const LCARS_CHIRP_PROFILES: Record<LcarsChirpKind, ChirpProfile> = {
  tap: {
    kind: 'tap',
    totalDurationMs: 36,
    segments: [{ frequencyHz: 1046.5, durationMs: 36, gain: 0.048 }],
  },
  nav: {
    kind: 'nav',
    totalDurationMs: 48,
    segments: [
      { frequencyHz: 880, durationMs: 22, gain: 0.05 },
      { frequencyHz: 1174.66, durationMs: 26, gain: 0.052 },
    ],
  },
  confirm: {
    kind: 'confirm',
    totalDurationMs: 56,
    segments: [
      { frequencyHz: 987.77, durationMs: 24, gain: 0.052 },
      { frequencyHz: 1318.51, durationMs: 32, gain: 0.058 },
    ],
  },
  alert: {
    kind: 'alert',
    totalDurationMs: 60,
    segments: [
      { frequencyHz: 659.25, durationMs: 28, gain: 0.058 },
      { frequencyHz: 493.88, durationMs: 32, gain: 0.06 },
    ],
  },
  engage: {
    kind: 'engage',
    totalDurationMs: 64,
    segments: [
      { frequencyHz: 783.99, durationMs: 18, gain: 0.05 },
      { frequencyHz: 1046.5, durationMs: 20, gain: 0.055 },
      { frequencyHz: 1567.98, durationMs: 26, gain: 0.06 },
    ],
  },
};

type AudioContextConstructor = new () => AudioContext;

let cachedAudioContext: AudioContext | null = null;

function resolveAudioContextCtor(): AudioContextConstructor | null {
  try {
    if (typeof globalThis === 'undefined') return null;
    const g = globalThis as unknown as {
      AudioContext?: AudioContextConstructor;
      webkitAudioContext?: AudioContextConstructor;
    };
    return g.AudioContext ?? g.webkitAudioContext ?? null;
  } catch {
    return null;
  }
}

/**
 * Returns true if the current runtime exposes a Web Audio `AudioContext` constructor.
 */
export function isWebAudioAvailable(): boolean {
  return resolveAudioContextCtor() !== null;
}

/**
 * Resets the lazily-created singleton `AudioContext` (primarily for unit tests).
 */
export function resetLcarsAudioContext(): void {
  if (cachedAudioContext) {
    try {
      if (typeof cachedAudioContext.close === 'function' && cachedAudioContext.state !== 'closed') {
        const maybePromise = cachedAudioContext.close();
        if (maybePromise && typeof maybePromise.catch === 'function') {
          maybePromise.catch(() => {});
        }
      }
    } catch {
      // Ignore cleanup errors
    }
    cachedAudioContext = null;
  }
}

function getOrCreateAudioContext(): AudioContext | null {
  try {
    if (cachedAudioContext && cachedAudioContext.state !== 'closed') {
      return cachedAudioContext;
    }
    const Ctor = resolveAudioContextCtor();
    if (!Ctor) return null;
    cachedAudioContext = new Ctor();
    return cachedAudioContext;
  } catch {
    return null;
  }
}

/**
 * Synthesizes an authentic subtle Starfleet TNG LCARS console chirp via Web Audio API.
 *
 * - Strictly guarded with `try/catch` (safe in SSR, Node, jsdom, or muted autoplay browsers).
 * - Uses lazy `AudioContext` creation so zero audio resources are allocated unless enabled.
 * - Short 30-65ms pure sine tones at low gain (`<= 0.06`) with smooth envelope ramps.
 * - Pass `enabled = false` (or guard via `preferences.audioChirps`) to ensure silent operation.
 *
 * @returns `true` if the chirp was scheduled on an AudioContext, `false` otherwise.
 */
export function playLcarsChirp(kind: LcarsChirpKind = 'tap', enabled = true): boolean {
  if (!enabled) {
    return false;
  }

  try {
    const ctx = getOrCreateAudioContext();
    if (!ctx) {
      return false;
    }

    if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
      const resumeResult = ctx.resume();
      if (resumeResult && typeof resumeResult.catch === 'function') {
        resumeResult.catch(() => {});
      }
    }

    const profile = LCARS_CHIRP_PROFILES[kind] ?? LCARS_CHIRP_PROFILES.tap;
    const now = typeof ctx.currentTime === 'number' && Number.isFinite(ctx.currentTime)
      ? ctx.currentTime
      : 0;

    let cursor = now + 0.002; // tiny 2ms lookahead avoids sample-0 clicks

    for (const seg of profile.segments) {
      const osc = ctx.createOscillator();
      const gainNode = ctx.createGain();

      const segSec = Math.max(0.015, seg.durationMs / 1000);
      const peakGain = Math.min(LCARS_CHIRP_MAX_GAIN, Math.max(0.005, seg.gain));
      const attackSec = Math.min(0.006, segSec * 0.25);
      const releaseSec = Math.min(0.01, segSec * 0.35);
      const startTime = cursor;
      const endTime = startTime + segSec;
      const sustainEnd = Math.max(startTime + attackSec, endTime - releaseSec);

      osc.type = 'sine';
      osc.frequency.setValueAtTime(seg.frequencyHz, startTime);

      // Click-free smooth attack -> sustain -> release envelope
      gainNode.gain.setValueAtTime(0.0001, startTime);
      gainNode.gain.linearRampToValueAtTime(peakGain, startTime + attackSec);
      gainNode.gain.setValueAtTime(peakGain, sustainEnd);
      gainNode.gain.exponentialRampToValueAtTime(0.0001, endTime);

      osc.connect(gainNode);
      gainNode.connect(ctx.destination);

      osc.onended = () => {
        try {
          osc.disconnect();
          gainNode.disconnect();
        } catch {
          // Ignore disconnect errors
        }
      };

      osc.start(startTime);
      osc.stop(endTime + 0.002);

      cursor = endTime + 0.002;
    }

    return true;
  } catch {
    return false;
  }
}
