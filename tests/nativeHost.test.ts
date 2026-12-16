import { afterEach, describe, expect, it, vi } from 'vitest';
import { notifyHost as notifyHostFromBarrel } from '../src/lms';
import { notifyHost, type NativeReceiver } from '../src/lms/nativeHost';
import {
  WALL_DOCKED_STORAGE_KEY,
  loadWallDockedPref,
  saveWallDockedPref,
} from '../src/state/LmsContext';
import type { StorageLike } from '../src/state/preferences';

const globalObj = globalThis as Record<string, unknown>;
const originalWindowDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'window');

function setMockWindow(value: unknown): void {
  Object.defineProperty(globalThis, 'window', {
    value,
    configurable: true,
    writable: true,
    enumerable: true,
  });
}

function restoreWindow(): void {
  if (originalWindowDescriptor) {
    Object.defineProperty(globalThis, 'window', originalWindowDescriptor);
  } else {
    delete globalObj.window;
  }
}

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
}

afterEach(() => {
  restoreWindow();
  vi.restoreAllMocks();
});

describe('Squeeze-LX Native Host Bridge (notifyHost)', () => {
  it('is re-exported from src/lms/index.ts', () => {
    expect(notifyHostFromBarrel).toBe(notifyHost);
  });

  it('silently does nothing when window is undefined (Node / SSR)', () => {
    delete globalObj.window;
    expect(typeof window).toBe('undefined');
    expect(() => notifyHost('updatePlayer', '02:17:01:0d:00:01', 'Bridge')).not.toThrow();
    expect(() => notifyHost('updateTheme', 'tng')).not.toThrow();
    expect(() => notifyHost('updateWall', true, false)).not.toThrow();
  });

  it('silently does nothing when window exists but NativeReceiver is missing or null', () => {
    setMockWindow({});
    expect(() => notifyHost('updatePlayer', '02:17:01:0d:00:01', 'Bridge')).not.toThrow();
    expect(() => notifyHost('updateTheme', 'sovereign')).not.toThrow();
    expect(() => notifyHost('updateWall', false, false)).not.toThrow();

    setMockWindow({ NativeReceiver: null });
    expect(() => notifyHost('updateTheme', 'redalert')).not.toThrow();

    setMockWindow({ NativeReceiver: 'not-an-object' });
    expect(() => notifyHost('updateTheme', 'tng')).not.toThrow();
  });

  it('dynamically looks up window.NativeReceiver on every call (attaching, replacing, and removing AFTER import)', () => {
    // 1. No NativeReceiver yet right after module import
    const mockWin: { NativeReceiver?: NativeReceiver } = {};
    setMockWindow(mockWin);
    expect(() => notifyHost('updateTheme', 'tng')).not.toThrow();

    // 2. Attach NativeReceiver AFTER module import
    const firstUpdateTheme = vi.fn();
    mockWin.NativeReceiver = {
      updateTheme: firstUpdateTheme,
    };
    notifyHost('updateTheme', 'sovereign');
    expect(firstUpdateTheme).toHaveBeenCalledTimes(1);
    expect(firstUpdateTheme).toHaveBeenCalledWith('sovereign');

    // 3. Replace NativeReceiver with a new instance (proves nothing was cached)
    const secondUpdateTheme = vi.fn();
    mockWin.NativeReceiver = {
      updateTheme: secondUpdateTheme,
    };
    notifyHost('updateTheme', 'redalert');
    expect(firstUpdateTheme).toHaveBeenCalledTimes(1);
    expect(secondUpdateTheme).toHaveBeenCalledTimes(1);
    expect(secondUpdateTheme).toHaveBeenCalledWith('redalert');

    // 4. Detach NativeReceiver completely
    delete mockWin.NativeReceiver;
    expect(() => notifyHost('updateTheme', 'tng')).not.toThrow();
    expect(secondUpdateTheme).toHaveBeenCalledTimes(1);
  });

  it('supports a partial NativeReceiver (e.g. only updatePlayer defined) without throwing on missing methods', () => {
    const updatePlayer = vi.fn();
    setMockWindow({
      NativeReceiver: {
        updatePlayer,
        // Non-function property should also be safely ignored
        updateWall: 'not-a-function',
      },
    });

    notifyHost('updatePlayer', '02:17:01:0d:00:02', 'Ten Forward Lounge // Deck 10');
    expect(updatePlayer).toHaveBeenCalledTimes(1);
    expect(updatePlayer).toHaveBeenCalledWith(
      '02:17:01:0d:00:02',
      'Ten Forward Lounge // Deck 10',
    );

    expect(() => notifyHost('updateTheme', 'tng')).not.toThrow();
    expect(() => notifyHost('updateWall', true, true)).not.toThrow();
  });

  it('forwards exact argument types (including real booleans) and preserves `this` binding on NativeReceiver', () => {
    let observedThis: unknown;
    const calls: Array<{ method: string; args: unknown[] }> = [];

    const receiver: NativeReceiver = {
      updatePlayer(playerId: string, playerName: string) {
        observedThis = this;
        calls.push({ method: 'updatePlayer', args: [playerId, playerName] });
      },
      updateTheme(themeName) {
        observedThis = this;
        calls.push({ method: 'updateTheme', args: [themeName] });
      },
      updateWall(isShown: boolean, isDocked: boolean) {
        observedThis = this;
        calls.push({ method: 'updateWall', args: [isShown, isDocked] });
      },
    };

    setMockWindow({ NativeReceiver: receiver });

    notifyHost('updatePlayer', '02:17:01:0d:00:01', 'Bridge Deck 01 // Main Viewer');
    expect(observedThis).toBe(receiver);

    notifyHost('updateTheme', 'sovereign');
    expect(observedThis).toBe(receiver);

    notifyHost('updateWall', true, false);
    expect(observedThis).toBe(receiver);

    expect(calls).toEqual([
      {
        method: 'updatePlayer',
        args: ['02:17:01:0d:00:01', 'Bridge Deck 01 // Main Viewer'],
      },
      {
        method: 'updateTheme',
        args: ['sovereign'],
      },
      {
        method: 'updateWall',
        args: [true, false],
      },
    ]);

    // Explicitly verify real JavaScript booleans (never strings)
    const wallArgs = calls[2].args;
    expect(typeof wallArgs[0]).toBe('boolean');
    expect(typeof wallArgs[1]).toBe('boolean');
    expect(wallArgs[0]).toBe(true);
    expect(wallArgs[1]).toBe(false);
  });

  it('swallows synchronous exceptions thrown by host methods or broken bridge getters', () => {
    const throwingUpdatePlayer = vi.fn(() => {
      throw new Error('Qt WebChannel disconnected');
    });
    const throwingNonError = vi.fn(() => {
      throw 'bridge-fault';
    });

    setMockWindow({
      NativeReceiver: {
        updatePlayer: throwingUpdatePlayer,
        updateWall: throwingNonError,
      },
    });

    expect(() => notifyHost('updatePlayer', '02:17:01:0d:00:01', 'Bridge')).not.toThrow();
    expect(throwingUpdatePlayer).toHaveBeenCalledTimes(1);

    expect(() => notifyHost('updateWall', true, true)).not.toThrow();
    expect(throwingNonError).toHaveBeenCalledTimes(1);

    // Throwing property getter on window.NativeReceiver itself
    const brokenWin = {};
    Object.defineProperty(brokenWin, 'NativeReceiver', {
      get() {
        throw new Error('restricted host bridge');
      },
    });
    setMockWindow(brokenWin);
    expect(() => notifyHost('updateTheme', 'redalert')).not.toThrow();
  });
});

describe('Bridge Wall Docked Persistence Helpers', () => {
  it('uses exact storage key lms-lcars-skin.screensaver-docked.v1 with "1"/"0" semantics', () => {
    const storage = createMemoryStorage();
    expect(WALL_DOCKED_STORAGE_KEY).toBe('lms-lcars-skin.screensaver-docked.v1');
    expect(loadWallDockedPref(storage)).toBe(false);

    saveWallDockedPref(true, storage);
    expect(storage.getItem(WALL_DOCKED_STORAGE_KEY)).toBe('1');
    expect(loadWallDockedPref(storage)).toBe(true);

    saveWallDockedPref(false, storage);
    expect(storage.getItem(WALL_DOCKED_STORAGE_KEY)).toBe('0');
    expect(loadWallDockedPref(storage)).toBe(false);
  });

  it('fails safely when storage is unavailable or throws', () => {
    expect(loadWallDockedPref(null)).toBe(false);
    expect(() => saveWallDockedPref(true, null)).not.toThrow();

    const brokenStorage: StorageLike = {
      getItem: () => {
        throw new Error('SecurityError');
      },
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
    };
    expect(loadWallDockedPref(brokenStorage)).toBe(false);
    expect(() => saveWallDockedPref(true, brokenStorage)).not.toThrow();
  });
});
