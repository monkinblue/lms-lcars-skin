import { describe, expect, it, vi } from 'vitest';
import { LmsJsonRpcClient } from '../src/lms/jsonRpc';
import {
  LiveLmsApi,
  buildXmlBrowserActionCommand,
  buildXmlBrowserBrowseCommand,
  computeQueueWindowStart,
  parseRescanProgress,
} from '../src/lms/lmsApi';
import type { XmlBrowserItem } from '../src/lms/types';

function createMockApi(
  handler: (playerId: string, command: (string | number)[]) => Record<string, unknown>,
) {
  const calls: Array<[string, (string | number)[]]> = [];
  const fetchImpl = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body)) as {
      id: number;
      params: [string, (string | number)[]];
    };
    const [playerId, command] = body.params;
    calls.push([playerId, command]);
    const result = handler(playerId, command);
    return new Response(JSON.stringify({ id: body.id, method: 'slim.request', result }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }) as unknown as typeof fetch;

  const client = new LmsJsonRpcClient({ fetchImpl });
  return { api: new LiveLmsApi(client), calls };
}

describe('LiveLmsApi — Queue Windowing, Sync, Album Context, Rescan & XMLBrowser', () => {
  it('centers queue window around playlist_cur_index for large queues (>100 tracks)', () => {
    expect(computeQueueWindowStart(5, 50, 100)).toBe(0);
    expect(computeQueueWindowStart(40, 300, 100)).toBe(0);
    expect(computeQueueWindowStart(120, 300, 100)).toBe(100);
    expect(computeQueueWindowStart(295, 300, 100)).toBe(200);
  });

  it('fetches centered queue window, decodes muted negative volume, sleep timer, and Hi-Res telemetry', async () => {
    const { api, calls } = createMockApi((_playerId, cmd) => {
      if (cmd[0] === 'status' && cmd[1] === 0) {
        return {
          player_name: 'Bridge Deck 01 // Main Viewer',
          power: 1,
          mode: 'play',
          time: 82.4,
          duration: 342,
          'mixer volume': -42,
          'playlist shuffle': 1,
          'playlist repeat': 2,
          playlist_tracks: 250,
          playlist_cur_index: 150,
          will_sleep_in: 1199.6,
          sync_master: '02:17:01:0d:00:01',
          sync_slaves: '02:17:01:0d:00:02',
          playlist_loop: [],
        };
      }
      if (cmd[0] === 'status' && cmd[1] === 130) {
        return {
          playlist_loop: [
            {
              'playlist index': 150,
              id: 'trk-150',
              title: 'Main Title (Enterprise-D Fanfare)',
              artist: 'Jerry Goldsmith',
              album: 'Star Trek: The Next Generation — Main Title Suite',
              duration: 342,
              coverid: 'cov999',
              type: 'flc',
              bitrate: '5210kbps',
              samplerate: '192000',
              samplesize: '24',
            },
          ],
        };
      }
      return {};
    });

    const status = await api.getPlayerStatus('02:17:01:0d:00:01', 100);
    expect(calls[0][1].slice(0, 3)).toEqual(['status', 0, 100]);
    expect(calls[1][1].slice(0, 3)).toEqual(['status', 130, 100]);
    expect(status.muted).toBe(true);
    expect(status.volume).toBe(42);
    expect(status.sleepRemainingSec).toBe(1200);
    expect(status.queueWindowStart).toBe(130);
    expect(status.currentTrack?.title).toBe('Main Title (Enterprise-D Fanfare)');
    expect(status.currentTrack?.artworkUrl).toBe('/music/cov999/cover_600x600_o');
    expect(status.currentTrack?.telemetry.codec).toBe('FLAC');
    expect(status.currentTrack?.telemetry.isHiRes).toBe(true);
    expect(status.syncedWith).toEqual(['02:17:01:0d:00:02']);
  });

  it('uses hintWindowStart to avoid double 200-track status fetches on large queues', async () => {
    const { api, calls } = createMockApi((_playerId, cmd) => {
      if (cmd[0] === 'status' && cmd[1] === 130) {
        return {
          player_name: 'Bridge Deck 01',
          power: 1,
          mode: 'play',
          time: 12,
          duration: 240,
          'mixer volume': 55,
          playlist_tracks: 250,
          playlist_cur_index: 150,
          playlist_loop: [
            {
              'playlist index': 150,
              id: 'trk-150',
              title: 'Hinted Track 150',
              artist: 'Jerry Goldsmith',
              duration: 240,
              coverid: 'cov150',
            },
          ],
        };
      }
      return {};
    });

    const status = await api.getPlayerStatus('02:17:01:0d:00:01', 100, 130);
    expect(calls).toHaveLength(1);
    expect(calls[0][1].slice(0, 3)).toEqual(['status', 130, 100]);
    expect(status.queueWindowStart).toBe(130);
    expect(status.currentTrack?.title).toBe('Hinted Track 150');
  });

  it('merges remoteMeta preserving duration and preferring remoteMeta.title over combined ICY current_title', async () => {
    const { api } = createMockApi(() => ({
      player_name: 'Bridge Deck 01',
      power: 1,
      mode: 'play',
      time: 42,
      duration: 275,
      remote: 1,
      current_title: 'Pink Floyd - Time (Radio Paradise FLAC)',
      'mixer volume': 60,
      playlist_tracks: 1,
      playlist_cur_index: 0,
      remoteMeta: {
        id: 'rem-99',
        title: 'Time',
        artist: 'Pink Floyd',
        album: 'The Dark Side of the Moon',
        duration: 275,
        artwork_url: 'imageproxy/http%3A%2F%2Frp.test%2Fcover.jpg/image.png',
        type: 'flc',
      },
      playlist_loop: [
        {
          'playlist index': 0,
          id: 'rem-99',
          title: 'Radio Paradise Main Mix',
          duration: 0,
          remote: 1,
          type: 'flc',
        },
      ],
    }));

    const status = await api.getPlayerStatus('02:17:01:0d:00:01');
    expect(status.duration).toBe(275);
    expect(status.currentTrack?.duration).toBe(275);
    expect(status.currentTrack?.title).toBe('Time');
    expect(status.currentTrack?.artist).toBe('Pink Floyd');
    expect(status.currentTrack?.album).toBe('The Dark Side of the Moon');
    expect(status.currentTrack?.artworkUrl).toBe(
      '/imageproxy/http%3A%2F%2Frp.test%2Fcover.jpg/image.png',
    );
  });

  it('sends atomic play_index album/playlist commands, favorites add/delete, sync, queue ops, sleep & rescan', async () => {
    const { api, calls } = createMockApi(() => ({}));
    const p1 = '02:17:01:0d:00:01';
    const p2 = '02:17:01:0d:00:02';

    await api.syncPlayers(p1, p2);
    await api.unsyncPlayer(p2);
    await api.playAlbumFromTrack(p1, 'alb-42', 3);
    await api.playAlbumFromTrack(p1, 'alb-42', 0);
    await api.playPlaylistFromTrack(p1, 'pl-7', 2);
    await api.playFavorite(p1, 'fav-1', 'load');
    await api.addFavorite('file:///music/track.flac', 'Main Title');
    await api.deleteFavorite('fav-1');
    await api.moveQueueItem(p1, 5, 1);
    await api.removeQueueIndex(p1, 2);
    await api.clearQueue(p1);
    await api.setSleepTimer(p1, 1800);
    await api.triggerRescan('rescan');
    await api.triggerRescan('wipecache');

    expect(calls).toEqual([
      [p1, ['sync', p2]],
      [p2, ['sync', '-']],
      [p1, ['playlistcontrol', 'cmd:load', 'album_id:alb-42', 'play_index:3']],
      [p1, ['playlistcontrol', 'cmd:load', 'album_id:alb-42', 'play_index:0']],
      [p1, ['playlistcontrol', 'cmd:load', 'playlist_id:pl-7', 'play_index:2']],
      [p1, ['favorites', 'playlist', 'play', 'item_id:fav-1']],
      ['', ['favorites', 'add', 'url:file:///music/track.flac', 'title:Main Title']],
      ['', ['favorites', 'delete', 'item_id:fav-1']],
      [p1, ['playlist', 'move', 5, 1]],
      [p1, ['playlist', 'delete', 2]],
      [p1, ['playlist', 'clear']],
      [p1, ['sleep', 1800]],
      ['', ['rescan']],
      ['', ['wipecache']],
    ]);
  });

  it('uses 300px cover size for album grids and caches libraryname once per connection', async () => {
    let libNameQueries = 0;
    const { api } = createMockApi((_playerId, cmd) => {
      if (cmd[0] === 'albums') {
        return {
          count: 1,
          albums_loop: [
            {
              id: 'alb-1',
              album: 'First Contact',
              artist: 'Jerry Goldsmith',
              artwork_track_id: 'trk-101',
              year: 1996,
            },
          ],
        };
      }
      if (cmd[0] === 'serverstatus') {
        return {
          version: '9.0.2',
          uuid: 'srv-uuid-47',
          players_loop: [],
        };
      }
      if (cmd[0] === 'pref' && cmd[1] === 'libraryname') {
        libNameQueries += 1;
        return { _p2: 'USS Enterprise Library' };
      }
      return {};
    });

    const albums = await api.getAlbums();
    expect(albums.items[0].artworkUrl).toBe('/music/trk-101/cover_300x300_o');

    const srv1 = await api.getServerStatus();
    const srv2 = await api.getServerStatus();
    expect(srv1.serverName).toBe('USS Enterprise Library');
    expect(srv2.serverName).toBe('USS Enterprise Library');
    expect(libNameQueries).toBe(1);

    api.resetConnectionCaches();
    await api.getServerStatus();
    expect(libNameQueries).toBe(2);
  });

  it('parses serverstatus players and enriches connected decks with volume and sync topology', async () => {
    const { api } = createMockApi((playerId, cmd) => {
      if (cmd[0] === 'serverstatus') {
        return {
          version: '9.0.2',
          uuid: 'srv-uuid-47',
          server_name: 'LCARS Mainframe Server',
          'info total songs': 4200,
          'info total albums': 310,
          'info total artists': 120,
          'info total genres': 18,
          'info total duration': 1234567,
          players_loop: [
            {
              playerid: '02:17:01:0d:00:01',
              name: 'Bridge Deck 01',
              model: 'squeezelite',
              modelname: 'Squeezelite-JR',
              ip: '10.17.1.10:51234',
              connected: 1,
              power: 1,
              isplaying: 1,
            },
          ],
        };
      }
      if (playerId === '02:17:01:0d:00:01' && cmd[0] === 'status') {
        return {
          power: 1,
          mode: 'play',
          'mixer volume': 64,
          'mixer muting': 0,
          sync_slaves: '02:17:01:0d:00:02',
        };
      }
      return {};
    });

    const srv = await api.getServerStatus();
    expect(srv.serverName).toBe('LCARS Mainframe Server');
    expect(srv.libraryStats.totalAlbums).toBe(310);
    expect(srv.players).toHaveLength(1);
    expect(srv.players[0].ip).toBe('10.17.1.10');
    expect(srv.players[0].volume).toBe(64);
    expect(srv.players[0].syncSlaves).toEqual(['02:17:01:0d:00:02']);
  });

  it('parses rescanprogress payload into structured step progress with done/total counts', () => {
    const parsed = parseRescanProgress({
      rescan: 1,
      totaltime: '00:01:42',
      steps: 'discovering_files,directory,artwork',
      discovering_files: '100',
      directory: '45/100',
      artwork: '0',
      artwork_done: 0,
      artwork_total: 320,
    });

    expect(parsed.rescanning).toBe(true);
    expect(parsed.totalTime).toBe('00:01:42');
    expect(parsed.activeStep).toBe('directory');
    expect(parsed.percent).toBe(45);
    expect(parsed.steps).toEqual([
      { name: 'discovering_files', progress: 100 },
      { name: 'directory', progress: 45, done: 45, total: 100 },
      { name: 'artwork', progress: 0, done: 0, total: 320 },
    ]);

    const topLevelDoneTotal = parseRescanProgress({
      rescan: 1,
      steps: 'directory',
      directory: '50',
      progressdone: 250,
      progresstotal: 500,
    });
    expect(topLevelDoneTotal.steps[0]).toEqual({
      name: 'directory',
      progress: 50,
      done: 250,
      total: 500,
    });
  });

  it('builds XMLBrowser SlimBrowse (menu:1) commands, substitutes __TAGGEDINPUT__ search, and resolves actions', async () => {
    expect(
      buildXmlBrowserBrowseCommand('pyrrha', {
        itemId: '0.2',
        useMenuMode: true,
        start: 0,
        limit: 50,
      }),
    ).toEqual(['pyrrha', 'items', 0, 50, 'want_url:1', 'menu:1', 'item_id:0.2']);

    const searchItem: XmlBrowserItem = {
      id: '0.1',
      name: 'Create Station',
      cmd: 'pyrrha',
      kind: 'item',
      type: 'search',
      hasItems: true,
      isAudio: false,
      isSearch: true,
      params: { item_id: '0.1' },
      actions: {
        go: {
          cmd: ['pyrrha', 'items'],
          params: { menu: 1, search: '__TAGGEDINPUT__' },
          itemsParams: 'params',
        },
      },
    };

    expect(
      buildXmlBrowserActionCommand(searchItem, 'go', { searchTerm: 'Jerry Goldsmith', limit: 40 }),
    ).toEqual([
      'pyrrha',
      'items',
      0,
      40,
      'menu:1',
      'search:Jerry Goldsmith',
      'item_id:0.1',
      'want_url:1',
    ]);

    const stationItem: XmlBrowserItem = {
      id: 'station-7',
      name: 'Jerry Goldsmith Radio',
      cmd: 'pyrrha',
      kind: 'item',
      type: 'audio',
      style: 'itemplay',
      hasItems: false,
      isAudio: true,
      isSearch: false,
      commonParams: { station_token: 'tok-47' },
      namedParamSets: { playParams: { item_id: '0.3' } },
      baseActions: {
        play: {
          cmd: ['pyrrha', 'playlist', 'play'],
          params: { menu: 1 },
          itemsParams: 'playParams',
        },
      },
    };

    expect(buildXmlBrowserActionCommand(stationItem, 'play')).toEqual([
      'pyrrha',
      'playlist',
      'play',
      'menu:1',
      'station_token:tok-47',
      'item_id:0.3',
    ]);

    const { api, calls } = createMockApi((_playerId, cmd) => {
      if (cmd[0] === 'pyrrha' && cmd[1] === 'items') {
        return {
          title: 'Pyrrha',
          count: 2,
          offset: 0,
          base: {
            actions: {
              go: { cmd: ['pyrrha', 'items'], params: { menu: 1 }, itemsParams: 'params' },
              play: {
                cmd: ['pyrrha', 'playlist', 'play'],
                params: { menu: 1 },
                itemsParams: 'params',
              },
            },
          },
          item_loop: [
            {
              text: 'Search Stations',
              input: { len: 1, title: 'Search Pandora' },
              params: { item_id: '0.0' },
              actions: {
                go: {
                  cmd: ['pyrrha', 'items'],
                  params: { menu: 1, search: '__TAGGEDINPUT__' },
                  itemsParams: 'params',
                },
              },
            },
            {
              text: 'Ten Forward Jazz Radio\nPandora Station',
              style: 'itemplay',
              icon: 'plugins/Pyrrha/html/images/icon.png',
              params: { item_id: '0.1' },
            },
          ],
        };
      }
      return {};
    });

    const page = await api.browseXmlBrowser('pyrrha', { playerId: '02:17:01:0d:00:01' });
    expect(calls[0]).toEqual([
      '02:17:01:0d:00:01',
      ['pyrrha', 'items', 0, 120, 'want_url:1', 'menu:1'],
    ]);
    expect(page.items).toHaveLength(2);
    expect(page.items[0].isSearch).toBe(true);
    expect(page.items[0].inputPrompt).toBe('Search Pandora');
    expect(page.items[1].name).toBe('Ten Forward Jazz Radio');
    expect(page.items[1].subtitle).toBe('Pandora Station');
    expect(page.items[1].isAudio).toBe(true);
    expect(page.items[1].icon).toBe('/plugins/Pyrrha/html/images/icon.png');
  });

  it('keeps Jive menu:1 items browsable when both go & play actions exist, parses titles_loop/albums_loop, preserves textkey subtitle, and retains actionSpec for pagination', async () => {
    const { api } = createMockApi((_playerId, cmd) => {
      if (cmd[0] === 'spotty' && cmd[1] === 'items') {
        return {
          title: 'Spotty Albums',
          count: 3,
          offset: 0,
          base: {
            actions: {
              go: { cmd: ['spotty', 'items'], params: { menu: 1 }, itemsParams: 'params' },
              play: {
                cmd: ['spotty', 'playlist', 'play'],
                params: { menu: 1 },
                itemsParams: 'params',
              },
            },
          },
          item_loop: [
            {
              text: 'First Contact\nJerry Goldsmith',
              textkey: 'F',
              params: { item_id: '0.0', album_id: 'sp-1' },
              presetParams: { favorites_url: 'spotify:album:sp-1' },
            },
          ],
        };
      }
      if (cmd[0] === 'spotty' && cmd[1] === 'albums') {
        return {
          title: 'Artist Albums',
          count: 1,
          offset: 0,
          albums_loop: [
            {
              id: 'alb-sp-2',
              album: 'Insurrection',
              artist: 'Jerry Goldsmith',
              artwork_track_id: 'trk-sp-2',
            },
          ],
        };
      }
      if (cmd[0] === 'spotty' && cmd[1] === 'tracks') {
        return {
          title: 'Track Listing',
          count: 1,
          offset: 0,
          titles_loop: [
            {
              id: 't-1',
              title: 'Main Title / Locutus',
              artist: 'Jerry Goldsmith',
              coverid: 'cov-sp-1',
            },
          ],
        };
      }
      return {};
    });

    const page = await api.browseXmlBrowser('spotty', { playerId: '02:17:01:0d:00:01' });
    expect(page.items).toHaveLength(1);
    const albumNode = page.items[0];
    // P0: Jive item with BOTH go and play/favorites_url MUST stay browsable (hasItems=true) AND playable (isAudio=true)
    expect(albumNode.hasItems).toBe(true);
    expect(albumNode.isAudio).toBe(true);
    // textkey MUST NOT suppress subtitle
    expect(albumNode.subtitle).toBe('Jerry Goldsmith');
    expect(albumNode.url).toBe('spotify:album:sp-1');

    // Execute go action and verify actionSpec/itemParams/commonParams are persisted on returned page
    const drillTarget: XmlBrowserItem = {
      id: '0.0',
      name: 'Track Listing',
      cmd: 'spotty',
      kind: 'item',
      hasItems: true,
      isAudio: false,
      isSearch: false,
      params: { album_id: 'sp-1' },
      commonParams: { account: 'picard' },
      actions: {
        go: {
          cmd: ['spotty', 'tracks'],
          params: { menu: 1 },
          itemsParams: 'params',
        },
      },
    };

    const drilled = await api.executeXmlBrowserAction('02:17:01:0d:00:01', drillTarget, 'go');
    expect(drilled && 'items' in drilled).toBe(true);
    if (drilled && 'items' in drilled) {
      expect(drilled.items).toHaveLength(1);
      expect(drilled.items[0].name).toBe('Main Title / Locutus');
      expect(drilled.items[0].subtitle).toBe('Jerry Goldsmith');
      expect(drilled.items[0].icon).toBe('/music/cov-sp-1/cover_300x300_o');
      expect(drilled.actionSpec?.cmd).toEqual(['spotty', 'tracks']);
      expect(drilled.itemParams).toEqual({ album_id: 'sp-1' });
      expect(drilled.commonParams).toEqual({ account: 'picard' });
    }

    const albumsTarget: XmlBrowserItem = {
      id: '0.1',
      name: 'Artist Albums',
      cmd: 'spotty',
      kind: 'item',
      hasItems: true,
      isAudio: false,
      isSearch: false,
      actions: {
        go: {
          cmd: ['spotty', 'albums'],
          params: { menu: 1 },
        },
      },
    };
    const albumsDrilled = await api.executeXmlBrowserAction(
      '02:17:01:0d:00:01',
      albumsTarget,
      'go',
    );
    expect(albumsDrilled && 'items' in albumsDrilled).toBe(true);
    if (albumsDrilled && 'items' in albumsDrilled) {
      expect(albumsDrilled.items).toHaveLength(1);
      expect(albumsDrilled.items[0].name).toBe('Insurrection');
      expect(albumsDrilled.items[0].subtitle).toBe('Jerry Goldsmith');
      expect(albumsDrilled.items[0].icon).toBe('/music/trk-sp-2/cover_300x300_o');
    }
  });
});
