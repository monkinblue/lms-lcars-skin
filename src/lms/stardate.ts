// ============================================================================
// LCARS 47 // Authentic TNG Stardate & Okuda Telemetry Code Generators
// Pure deterministic helpers — Zero DOM or Node runtime dependencies
// ============================================================================

const TNG_EPOCH_YEAR = 2020;
const TNG_EPOCH_STARDATE = 41000; // 2020 -> 41xxx.x, 2026 -> 47xxx.x (TNG Season 7 / LCARS 47)
const FALLBACK_STARDATE = '47470.0';

/**
 * Computes an authentic Star Trek: The Next Generation Stardate string (`XXXXX.X`).
 *
 * Uses a continuous UTC year-fraction formula anchored so 2020 = 41000.0 and 2026 = 47xxx.x,
 * advancing smoothly in real time across leap and non-leap years.
 */
export function computeTngStardate(date: Date = new Date()): string {
  const timeMs = date instanceof Date ? date.getTime() : Number.NaN;
  if (!Number.isFinite(timeMs)) {
    return FALLBACK_STARDATE;
  }

  const year = date.getUTCFullYear();
  const yearStartMs = Date.UTC(year, 0, 1, 0, 0, 0, 0);
  const nextYearStartMs = Date.UTC(year + 1, 0, 1, 0, 0, 0, 0);
  const yearDurationMs = Math.max(1, nextYearStartMs - yearStartMs);
  const yearFraction = Math.min(1, Math.max(0, (timeMs - yearStartMs) / yearDurationMs));

  const rawStardate =
    TNG_EPOCH_STARDATE + (year - TNG_EPOCH_YEAR) * 1000 + yearFraction * 1000;

  if (!Number.isFinite(rawStardate) || rawStardate < 0) {
    return FALLBACK_STARDATE;
  }

  // Round to 1 decimal place and preserve at least 5 integer digits (XXXXX.X)
  const roundedTenths = Math.floor(rawStardate * 10) / 10;
  const wholePart = Math.floor(roundedTenths);
  const decimalDigit = Math.round((roundedTenths - wholePart) * 10) % 10;
  return `${String(wholePart).padStart(5, '0')}.${decimalDigit}`;
}

/**
 * Produces a deterministic 5-digit Okuda numeric telemetry code (`"00000"`..`"99999"`)
 * from an arbitrary numeric seed using a pure 32-bit integer avalanche mix.
 */
export function formatOkudaCode(seed: number): string {
  const normalized = Number.isFinite(seed) ? Math.trunc(seed) : 47;
  let h = (normalized ^ 0x47474747) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
  h = (h ^ (h >>> 16)) >>> 0;
  return String(h % 100000).padStart(5, '0');
}

/**
 * Generates an array of `count` deterministic 5-digit Okuda telemetry codes
 * suitable for LCARS sidebars and active mainframe data cascades.
 */
export function generateOkudaCascade(seed: number, count = 8): string[] {
  const safeCount = Math.max(0, Math.min(128, Math.floor(Number.isFinite(count) ? count : 0)));
  const baseSeed = Number.isFinite(seed) ? Math.trunc(seed) : 47;
  const rows: string[] = [];
  for (let i = 0; i < safeCount; i += 1) {
    rows.push(formatOkudaCode(baseSeed * 31 + i * 17 + 47));
  }
  return rows;
}

/**
 * Formats a classic two-part LCARS panel reference ID (e.g. `"47-8392"`).
 */
export function formatOkudaBlockCode(seed: number): string {
  const five = formatOkudaCode(seed);
  const prefix = formatOkudaCode(seed + 1701).slice(0, 2);
  return `${prefix}-${five.slice(1)}`;
}
