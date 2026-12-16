// ============================================================================
// LCARS 47 // Squeeze-LX Native Host Bridge (window.NativeReceiver)
// Pure zero-dependency helper — dynamic lookup on every call, fail-silent.
// ============================================================================

import type { LcarsTheme } from './types';

export interface NativeReceiver {
  updatePlayer?: (playerId: string, playerName: string) => void;
  updateTheme?: (themeName: LcarsTheme) => void;
  updateWall?: (isShown: boolean, isDocked: boolean) => void;
}

declare global {
  interface Window {
    NativeReceiver?: NativeReceiver;
  }
}

/**
 * Safely invoke a method on `window.NativeReceiver` when running inside the
 * Squeeze-LX host webview.
 *
 * - Always resolves `window.NativeReceiver` dynamically at call time (never cached).
 * - Silently no-ops in regular browsers, SSR, or when the specific method is absent.
 * - Swallows any host-thrown exception so the web skin never freezes or shows an error.
 */
export function notifyHost(functionName: string, ...args: unknown[]): void {
  if (typeof window === 'undefined') return;
  try {
    const receiver: unknown = window.NativeReceiver;
    if (!receiver || (typeof receiver !== 'object' && typeof receiver !== 'function')) {
      return;
    }
    const fn = (receiver as Record<string, unknown>)[functionName];
    if (typeof fn !== 'function') return;
    fn.apply(receiver, args);
  } catch {
    // Host bridge errors must never break or freeze the skin
  }
}
