import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  LCARS_CHIRP_MAX_GAIN,
  LCARS_CHIRP_PROFILES,
  isWebAudioAvailable,
  playLcarsChirp,
  resetLcarsAudioContext,
} from '../src/lms/lcarsAudio';
import {
  computeTngStardate,
  formatOkudaBlockCode,
  formatOkudaCode,
  generateOkudaCascade,
} from '../src/lms/stardate';
import type { LcarsChirpKind } from '../src/lms/types';

describe('TNG Stardate Generator, Okuda Telemetry Codes & Web Audio Chirp Safety', () => {
  afterEach(() => {
    resetLcarsAudioContext();
    vi.unstubAllGlobals();
  });

  it('computes authentic monotonically increasing TNG stardates in XXXXX.X format', () => {
    const start2026 = computeTngStardate(new Date('2026-01-01T00:00:00Z'));
    const mid2026 = computeTngStardate(new Date('2026-07-02T12:00:00Z'));
    const end2026 = computeTngStardate(new Date('2026-12-31T23:59:59Z'));
    const start2027 = computeTngStardate(new Date('2027-01-01T00:00:00Z'));

    expect(start2026).toBe('47000.0');
    expect(mid2026).toMatch(/^4750\d\.\d$/);
    expect(end2026).toMatch(/^47999\.\d$/);
    expect(start2027).toBe('48000.0');

    expect(Number(mid2026)).toBeGreaterThan(Number(start2026));
    expect(Number(end2026)).toBeGreaterThan(Number(mid2026));
    expect(Number(start2027)).toBeGreaterThan(Number(end2026));

    // Invalid date falls back cleanly without NaN
    expect(computeTngStardate(new Date(Number.NaN))).toBe('47470.0');
  });

  it('generates deterministic 5-digit Okuda telemetry codes and cascades', () => {
    const c1 = formatOkudaCode(47);
    const c2 = formatOkudaCode(47);
    const c3 = formatOkudaCode(48);

    expect(c1).toMatch(/^\d{5}$/);
    expect(c1).toBe(c2);
    expect(c3).toMatch(/^\d{5}$/);
    expect(c3).not.toBe(c1);

    expect(formatOkudaCode(-1701)).toMatch(/^\d{5}$/);
    expect(formatOkudaCode(Number.NaN)).toBe(formatOkudaCode(47));

    const cascade = generateOkudaCascade(1701, 6);
    expect(cascade).toHaveLength(6);
    expect(cascade).toEqual(generateOkudaCascade(1701, 6));
    for (const code of cascade) {
      expect(code).toMatch(/^\d{5}$/);
    }

    expect(formatOkudaBlockCode(47)).toMatch(/^\d{2}-\d{4}$/);
  });

  it('keeps all LCARS chirp profiles within 30-65ms duration and <= 0.06 gain', () => {
    const kinds: LcarsChirpKind[] = ['tap', 'nav', 'confirm', 'alert', 'engage'];
    for (const kind of kinds) {
      const profile = LCARS_CHIRP_PROFILES[kind];
      expect(profile.totalDurationMs).toBeGreaterThanOrEqual(30);
      expect(profile.totalDurationMs).toBeLessThanOrEqual(65);
      expect(profile.segments.length).toBeGreaterThan(0);
      for (const seg of profile.segments) {
        expect(seg.gain).toBeGreaterThan(0);
        expect(seg.gain).toBeLessThanOrEqual(LCARS_CHIRP_MAX_GAIN);
        expect(seg.frequencyHz).toBeGreaterThan(200);
      }
    }
  });

  it('degrades safely in Node/SSR without AudioContext and respects enabled=false guard', () => {
    expect(isWebAudioAvailable()).toBe(false);
    expect(playLcarsChirp('tap')).toBe(false);
    expect(playLcarsChirp('engage', true)).toBe(false);
    expect(playLcarsChirp('confirm', false)).toBe(false);
  });

  it('lazily constructs AudioContext, synthesizes soft sine envelopes, and catches audio errors safely', () => {
    const startedOscillators: Array<{
      type: string;
      freq: number;
      peakGain: number;
      startedAt: number;
      stoppedAt: number;
    }> = [];
    const resumeSpy = vi.fn(() => Promise.resolve());
    const closeSpy = vi.fn(() => Promise.resolve());
    let ctorCalls = 0;

    class MockAudioContext {
      state: AudioContextState = 'suspended';
      currentTime = 1.0;
      destination = {};

      constructor() {
        ctorCalls += 1;
      }

      resume = resumeSpy;
      close = closeSpy;

      createOscillator() {
        const record = { type: '', freq: 0, peakGain: 0, startedAt: 0, stoppedAt: 0 };
        startedOscillators.push(record);
        return {
          set type(val: string) {
            record.type = val;
          },
          get type() {
            return record.type;
          },
          frequency: {
            setValueAtTime: (freq: number) => {
              record.freq = freq;
            },
          },
          connect: vi.fn(),
          disconnect: vi.fn(),
          start: (when: number) => {
            record.startedAt = when;
          },
          stop: (when: number) => {
            record.stoppedAt = when;
          },
          onended: null as (() => void) | null,
        };
      }

      createGain() {
        const currentRec = startedOscillators[startedOscillators.length - 1];
        return {
          gain: {
            setValueAtTime: vi.fn(),
            linearRampToValueAtTime: (val: number) => {
              if (currentRec) currentRec.peakGain = Math.max(currentRec.peakGain, val);
            },
            exponentialRampToValueAtTime: vi.fn(),
          },
          connect: vi.fn(),
          disconnect: vi.fn(),
        };
      }
    }

    vi.stubGlobal('AudioContext', MockAudioContext);
    expect(isWebAudioAvailable()).toBe(true);

    // When disabled, AudioContext MUST NOT even be instantiated
    expect(playLcarsChirp('tap', false)).toBe(false);
    expect(ctorCalls).toBe(0);

    // When enabled, lazily creates one AudioContext and plays smooth sine tones <= 0.06 gain
    expect(playLcarsChirp('engage', true)).toBe(true);
    expect(ctorCalls).toBe(1);
    expect(resumeSpy).toHaveBeenCalledTimes(1);
    expect(startedOscillators).toHaveLength(3);
    for (const osc of startedOscillators) {
      expect(osc.type).toBe('sine');
      expect(osc.peakGain).toBeGreaterThan(0);
      expect(osc.peakGain).toBeLessThanOrEqual(LCARS_CHIRP_MAX_GAIN);
      expect(osc.stoppedAt).toBeGreaterThan(osc.startedAt);
    }

    // Reuses cached AudioContext on subsequent chirps
    expect(playLcarsChirp('tap', true)).toBe(true);
    expect(ctorCalls).toBe(1);

    // Gracefully catches exceptions if browser blocks AudioContext construction
    resetLcarsAudioContext();
    vi.stubGlobal(
      'AudioContext',
      class BrokenAudioContext {
        constructor() {
          throw new Error('NotAllowedError');
        }
      },
    );
    expect(playLcarsChirp('alert', true)).toBe(false);
  });
});
