// ============================================================================
// LCARS 47 // Lightweight URL Query Helpers (Zero Demo Bundle Dependency)
// ============================================================================

export const DEMO_INITIAL_PLAYER_ID = '02:17:01:0d:00:01';

/**
 * Checks whether `?demo=1` or `?demo=true` is explicitly present in a query string.
 * Default skin behavior is ALWAYS live same-origin `/jsonrpc.js` unless explicitly opted in.
 */
export function isDemoQueryParamEnabled(search?: string): boolean {
  const query =
    search !== undefined
      ? search
      : typeof window !== 'undefined'
        ? window.location.search
        : '';
  if (!query) return false;
  try {
    const params = new URLSearchParams(query);
    const val = params.get('demo')?.trim().toLowerCase();
    return val === '1' || val === 'true' || val === 'yes';
  } catch {
    return false;
  }
}

/**
 * Reads an optional `?player=<id-or-name>` startup query parameter (used by
 * cross-skin quick-switchers and direct deck deep links).
 */
export function getInitialPlayerQueryParam(search?: string): string | null {
  const query =
    search !== undefined
      ? search
      : typeof window !== 'undefined'
        ? window.location.search
        : '';
  if (!query) return null;
  try {
    const params = new URLSearchParams(query);
    const val = params.get('player')?.trim();
    return val && val.length > 0 ? val : null;
  } catch {
    return null;
  }
}
