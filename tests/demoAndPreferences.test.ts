import { describe, expect, it } from 'vitest';
import {
  DEMO_INITIAL_PLAYER_ID,
  DemoLmsApi,
  isDemoQueryParamEnabled,
} from '../src/lms/demoMock';
import { LmsRpcError } from '../src/lms/jsonRpc';
import { getInitialPlayerQueryParam } from '../src/lms/queryParams';
import { computeReconnectDelayMs, evaluatePollFailure } from '../src/state/LmsContext';
import {
  DEFAULT_PREFERENCES,
  PREFERENCES_STORAGE_KEY,
  loadPreferences,
  normalizePreferences,
  savePreferences,
  updatePreferences,
  type StorageLike,
} from '../src/state/preferences';

function createMemoryStorage(): StorageLike {
  const store = new Map<string, string>();
  return {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, val) => {
      store.set(key, val);
    },
    removeItem: (key) => {
      store.delete(key);
    },
  };
}

describe('Enterprise-D Demo Core, LcarsPreferences Persistence & Reconnect Backoff', () => {
  it('activates demo mode ONLY when explicitly requested via ?demo=1 or ?demo=true', () => {
    expect(isDemoQueryParamEnabled('')).toBe(false);
    expect(isDemoQueryParamEnabled('?player=02:17:01:0d:00:01')).toBe(false);
    expect(isDemoQueryParamEnabled('?demo=0')).toBe(false);
    expect(isDemoQueryParamEnabled('?demo=1')).toBe(true);
    expect(isDemoQueryParamEnabled('?foo=bar&demo=true')).toBe(true);

    expect(getInitialPlayerQueryParam('')).toBeNull();
    expect(getInitialPlayerQueryParam('?player=02:17:01:0d:00:02')).toBe('02:17:01:0d:00:02');
    expect(getInitialPlayerQueryParam('?foo=1&player=%20aa%3Abb%3Acc%3Add%3Aee%3Aff%20')).toBe(
      'aa:bb:cc:dd:ee:ff',
    );
  });

  it('provides 4 Enterprise-D decks and 6 curated Star Trek Hi-Res albums with inline Okuda SVG covers', async () => {
    const demo = new DemoLmsApi();
    const srv = await demo.getServerStatus();
    expect(srv.serverName).toContain('ENTERPRISE');
    expect(srv.players.map((p) => p.name)).toEqual([
      'Bridge Deck 01 // Main Viewer',
      'Ten Forward Lounge // Deck 10',
      'Ready Room // Deck 01',
      'Main Engineering // Deck 36',
    ]);
    expect(srv.players.map((p) => p.modelName)).toEqual([
      'Squeezelite-JR',
      'WiiM Pro',
      'piCorePlayer',
      'Squeezebox Touch',
    ]);

    const albums = await demo.getAlbums();
    expect(albums.total).toBe(6);
    expect(albums.items.map((a) => a.title)).toEqual([
      'First Contact — Orchestral Score',
      'Holodeck Program 47: Dixon Hill Noir',
      'Star Trek: The Next Generation — Main Title Suite',
      'Subspace Harmonics Vol. IV',
      'Ten Forward Late Night Jazz',
      'The Inner Light — Ressikan Flute Symphony',
    ]);
    for (const album of albums.items) {
      expect(album.artworkUrl?.startsWith('data:image/svg+xml;charset=utf-8,')).toBe(true);
    }

    // Verify 24/192 and 24/88.2 Hi-Res telemetry on Enterprise-D archive albums
    const tngTracks = await demo.getAlbumTracks('alb-1');
    expect(tngTracks[0].telemetry.summary).toContain('24-BIT/192.0 KHZ');
    const holoTracks = await demo.getAlbumTracks('alb-4');
    expect(holoTracks[0].telemetry.summary).toContain('24-BIT/88.2 KHZ');
  });

  it('simulates multi-deck sync, album Track N playback, XMLBrowser search/play, and CLI execution', async () => {
    const demo = new DemoLmsApi();

    // Sync Main Engineering onto Bridge Deck 01 // Main Viewer
    const engineeringId = '02:17:01:0d:00:04';
    await demo.syncPlayers(DEMO_INITIAL_PLAYER_ID, engineeringId);
    const engStatus = await demo.getPlayerStatus(engineeringId);
    expect(engStatus.syncMaster).toBe(DEMO_INITIAL_PLAYER_ID);
    expect(engStatus.mode).toBe('play');

    // Play The Inner Light starting at Track #3 (index 2)
    await demo.playAlbumFromTrack(DEMO_INITIAL_PLAYER_ID, 'alb-2', 2);
    const bridgeStatus = await demo.getPlayerStatus(DEMO_INITIAL_PLAYER_ID);
    expect(bridgeStatus.playlistCurIndex).toBe(2);
    expect(bridgeStatus.currentTrack?.title).toBe("Batai's Song (Orchestral Suite)");
    expect(bridgeStatus.playlistTracks).toBe(4);

    // Apps & Radios: Pyrrha, Radio Paradise, TuneIn with working search
    const apps = await demo.getAppsAndRadios();
    expect(apps.map((a) => a.cmd)).toEqual(['pyrrha', 'radioparadise', 'radiotime']);

    const pyrrhaRoot = await demo.browseXmlBrowser('pyrrha');
    const pyrrhaSearch = pyrrhaRoot.items.find((i) => i.isSearch);
    expect(pyrrhaSearch).toBeDefined();
    const pyrrhaResults = await demo.executeXmlBrowserAction(
      DEMO_INITIAL_PLAYER_ID,
      pyrrhaSearch!,
      'go',
      'Jay Chattaway',
    );
    expect(pyrrhaResults && 'items' in pyrrhaResults ? pyrrhaResults.items.length : 0).toBe(2);

    const rpPage = await demo.browseXmlBrowser('radioparadise', { searchTerm: 'Mellow' });
    expect(rpPage.items).toHaveLength(1);
    expect(rpPage.items[0].name).toContain('Mellow Mix');

    // Play Radio Paradise lossless mix and verify live FLAC stream telemetry
    await demo.executeXmlBrowserAction(DEMO_INITIAL_PLAYER_ID, rpPage.items[0], 'play');
    const streamStatus = await demo.getPlayerStatus(DEMO_INITIAL_PLAYER_ID);
    expect(streamStatus.isRemote).toBe(true);
    expect(streamStatus.currentTrack?.telemetry.codec).toBe('FLAC');
    expect(streamStatus.currentTrack?.telemetry.isLiveStream).toBe(true);

    // TuneIn browse subfolder & search
    const tuneInJazz = await demo.browseXmlBrowser('radiotime', { itemId: 'rt-jazz' });
    expect(tuneInJazz.items.length).toBe(3);
    const tuneInSearch = await demo.browseXmlBrowser('radiotime', { searchTerm: 'Starfleet' });
    expect(tuneInSearch.items.length).toBe(2);

    // Execute raw CLI command
    const cli = await demo.executeRawCli('mixer volume 72', {
      activePlayerId: DEMO_INITIAL_PLAYER_ID,
    });
    expect(cli.result).toEqual({ _volume: 72 });

    // Read/write favorites & playlist track play in demo mode
    const favBefore = await demo.getFavorites();
    await demo.addFavorite('file:///enterprise/new-theme.flac', 'New Theme');
    const favAfterAdd = await demo.getFavorites();
    expect(favAfterAdd.length).toBe(favBefore.length + 1);
    const createdFav = favAfterAdd.find((f) => f.url === 'file:///enterprise/new-theme.flac');
    expect(createdFav).toBeDefined();
    await demo.deleteFavorite(createdFav!.id);
    const favAfterDel = await demo.getFavorites();
    expect(favAfterDel.length).toBe(favBefore.length);

    const playlists = await demo.getPlaylists();
    expect(playlists.items.length).toBeGreaterThan(0);
    await demo.playPlaylistFromTrack(DEMO_INITIAL_PLAYER_ID, playlists.items[0].id, 1);
    const plStatus = await demo.getPlayerStatus(DEMO_INITIAL_PLAYER_ID);
    expect(plStatus.playlistCurIndex).toBe(1);
  });

  it('persists LcarsPreferences under lms-lcars-skin.preferences.v1 with defaults, validation, and clamping', () => {
    const storage = createMemoryStorage();
    expect(PREFERENCES_STORAGE_KEY).toBe('lms-lcars-skin.preferences.v1');
    expect(loadPreferences(storage)).toEqual(DEFAULT_PREFERENCES);
    expect(DEFAULT_PREFERENCES).toEqual({
      theme: 'tng',
      consoleFrame: true,
      visualizerMode: 'hybrid',
      motionEffects: true,
      audioChirps: false,
      bootSequence: true,
      screensaverEnabled: true,
      screensaverTimeoutSec: 60,
      roomPresets: [],
      lastPlayerId: null,
    });

    const updated = updatePreferences(
      DEFAULT_PREFERENCES,
      {
        theme: 'sovereign',
        consoleFrame: false,
        visualizerMode: 'waveform',
        motionEffects: false,
        audioChirps: true,
        bootSequence: false,
        screensaverTimeoutSec: 4, // clamps to >= 10s
        lastPlayerId: '02:17:01:0d:00:01',
        roomPresets: [
          {
            id: 'p-1',
            name: 'Bridge + Ten Forward',
            leaderId: '02:17:01:0d:00:01',
            memberIds: ['02:17:01:0d:00:01', '02:17:01:0d:00:02'],
            memberVolumes: { '02:17:01:0d:00:01': 64 },
            createdAt: 47000,
          },
        ],
      },
      storage,
    );

    expect(updated.theme).toBe('sovereign');
    expect(updated.consoleFrame).toBe(false);
    expect(updated.visualizerMode).toBe('waveform');
    expect(updated.motionEffects).toBe(false);
    expect(updated.audioChirps).toBe(true);
    expect(updated.bootSequence).toBe(false);
    expect(updated.screensaverTimeoutSec).toBe(10);
    expect(loadPreferences(storage)).toEqual(updated);

    // Invalid enum values fall back safely to defaults
    const normalized = normalizePreferences({
      theme: 'borg-cube',
      visualizerMode: 'phaser',
      audioChirps: 'yes',
      screensaverTimeoutSec: 99999,
    });
    expect(normalized.theme).toBe('tng');
    expect(normalized.visualizerMode).toBe('hybrid');
    expect(normalized.audioChirps).toBe(false);
    expect(normalized.screensaverTimeoutSec).toBe(3600);

    // Red Alert & Spectrum enums persist cleanly
    const redAlert = normalizePreferences({
      theme: 'redalert',
      visualizerMode: 'spectrum',
    });
    expect(redAlert.theme).toBe('redalert');
    expect(redAlert.visualizerMode).toBe('spectrum');

    // Corrupted JSON falls back cleanly
    storage.setItem(PREFERENCES_STORAGE_KEY, '{broken-json');
    expect(loadPreferences(storage)).toEqual(DEFAULT_PREFERENCES);

    savePreferences(updated, storage);
    expect(loadPreferences(storage).lastPlayerId).toBe('02:17:01:0d:00:01');
  });

  it('computes exponential reconnect backoff capped at 30s', () => {
    expect(computeReconnectDelayMs(1)).toBe(3000);
    expect(computeReconnectDelayMs(2)).toBe(6000);
    expect(computeReconnectDelayMs(3)).toBe(12000);
    expect(computeReconnectDelayMs(4)).toBe(24000);
    expect(computeReconnectDelayMs(5)).toBe(30000);
    expect(computeReconnectDelayMs(9)).toBe(30000);
  });

  it('invalidates poll session token on offline backoff and halts auto-retry on HTTP 401/403 AUTH errors', () => {
    const netErr = new LmsRpcError('Network error', 'NETWORK');

    // Transient failure below threshold keeps current session & polling active
    const transient = evaluatePollFailure({
      err: netErr,
      session: 7,
      currentSession: 7,
      consecutiveFailures: 0,
      maxConsecutiveFailures: 2,
    });
    expect(transient).toEqual({
      ignored: false,
      nextSessionToken: 7,
      nextConsecutiveFailures: 1,
      nextStatus: 'keep',
      haltPolling: false,
      scheduleReconnect: false,
      playAlertChirp: false,
    });

    // Reaching threshold increments session token so in-flight .finally() never re-arms poll storm
    const tripOffline = evaluatePollFailure({
      err: netErr,
      session: 7,
      currentSession: 7,
      consecutiveFailures: 1,
      maxConsecutiveFailures: 2,
    });
    expect(tripOffline).toEqual({
      ignored: false,
      nextSessionToken: 8,
      nextConsecutiveFailures: 2,
      nextStatus: 'error',
      haltPolling: true,
      scheduleReconnect: true,
      playAlertChirp: false,
    });

    // Stale in-flight failure from superseded session is ignored
    const stale = evaluatePollFailure({
      err: netErr,
      session: 7,
      currentSession: 8,
      consecutiveFailures: 2,
    });
    expect(stale.ignored).toBe(true);
    expect(stale.nextSessionToken).toBe(8);

    // P0 HTTP 401/403 AUTH error sets auth_error, halts polling & auto-retry, increments session, and plays alert chirp
    const authErr = new LmsRpcError('HTTP 401 Unauthorized', 'AUTH', { httpStatus: 401 });
    const authDecision = evaluatePollFailure({
      err: authErr,
      session: 8,
      currentSession: 8,
      consecutiveFailures: 0,
    });
    expect(authDecision).toEqual({
      ignored: false,
      nextSessionToken: 9,
      nextConsecutiveFailures: 0,
      nextStatus: 'auth_error',
      haltPolling: true,
      scheduleReconnect: false,
      playAlertChirp: true,
    });
  });
});
