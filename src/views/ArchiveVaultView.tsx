import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  ChevronRight,
  Disc3,
  FolderOpen,
  Grid2x2,
  List,
  ListPlus,
  Play,
  Plus,
  Search,
  Star,
} from 'lucide-react';
import { LcarsArtwork } from '@/components/lcars';
import { formatDuration } from '@/lms/seekInterpolation';
import type {
  Album,
  AlbumSortOption,
  Artist,
  Favorite,
  Genre,
  Playlist,
  SearchResults,
  Track,
} from '@/lms/types';
import { useLms } from '@/state';
import { SubspaceAppsSection } from './SubspaceAppsSection';

type ArchiveTab =
  | 'albums'
  | 'artists'
  | 'genres'
  | 'search'
  | 'playlists'
  | 'favorites'
  | 'subspace';

const ARCHIVE_TABS: Array<{ id: ArchiveTab; label: string; color: string }> = [
  { id: 'albums', label: 'ALBUMS', color: 'lcars-pill-peach' },
  { id: 'artists', label: 'ARTISTS', color: 'lcars-pill-gold' },
  { id: 'genres', label: 'GENRES', color: 'lcars-pill-lavender' },
  { id: 'search', label: 'SEARCH', color: 'lcars-pill-cyan' },
  { id: 'playlists', label: 'PLAYLISTS', color: 'lcars-pill-blue' },
  { id: 'favorites', label: 'FAVORITES', color: 'lcars-pill-gold' },
  { id: 'subspace', label: 'SUBSPACE / APPS', color: 'lcars-pill-cyan' },
];

const PAGE_SIZE = 48;

export const ArchiveVaultView: React.FC = () => {
  const {
    isDemoMode,
    getAlbums,
    getAlbumTracks,
    getArtists,
    getGenres,
    getPlaylists,
    getPlaylistTracks,
    getFavorites,
    searchLibrary,
    queueAlbum,
    playAlbumFromTrack,
    queueArtist,
    queueGenre,
    queueTrack,
    queuePlaylist,
    playFavorite,
    triggerChirp,
  } = useLms();

  const [tab, setTab] = useState<ArchiveTab>('albums');

  // Albums state
  const [albums, setAlbums] = useState<Album[]>([]);
  const [albumsTotal, setAlbumsTotal] = useState<number>(0);
  const [albumSort, setAlbumSort] = useState<AlbumSortOption>('album');
  const [albumFilter, setAlbumFilter] = useState<string>('');
  const [albumViewMode, setAlbumViewMode] = useState<'grid' | 'list'>('grid');
  const [albumScope, setAlbumScope] = useState<{
    kind: 'artist' | 'genre';
    id: string;
    name: string;
  } | null>(null);
  const [albumsLoading, setAlbumsLoading] = useState<boolean>(false);

  // Album Detail state
  const [selectedAlbum, setSelectedAlbum] = useState<Album | null>(null);
  const [albumTracks, setAlbumTracks] = useState<Track[]>([]);
  const [albumTracksLoading, setAlbumTracksLoading] = useState<boolean>(false);

  // Artists state
  const [artists, setArtists] = useState<Artist[]>([]);
  const [artistsTotal, setArtistsTotal] = useState<number>(0);
  const [artistFilter, setArtistFilter] = useState<string>('');
  const [artistsLoading, setArtistsLoading] = useState<boolean>(false);

  // Genres state
  const [genres, setGenres] = useState<Genre[]>([]);
  const [genresTotal, setGenresTotal] = useState<number>(0);
  const [genresLoading, setGenresLoading] = useState<boolean>(false);

  // Playlists state
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [playlistsLoading, setPlaylistsLoading] = useState<boolean>(false);
  const [selectedPlaylist, setSelectedPlaylist] = useState<Playlist | null>(null);
  const [playlistTracks, setPlaylistTracks] = useState<Track[]>([]);
  const [playlistTracksLoading, setPlaylistTracksLoading] = useState<boolean>(false);

  // Favorites state
  const [favPath, setFavPath] = useState<Array<{ id: string; name: string }>>([]);
  const [favorites, setFavorites] = useState<Favorite[]>([]);
  const [favoritesLoading, setFavoritesLoading] = useState<boolean>(false);

  // Global Search state
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [searchResults, setSearchResults] = useState<SearchResults | null>(null);
  const [searchLoading, setSearchLoading] = useState<boolean>(false);

  const fetchAlbums = useCallback(
    async (start = 0, append = false) => {
      setAlbumsLoading(true);
      try {
        const res = await getAlbums({
          start,
          limit: PAGE_SIZE,
          sort: albumSort,
          search: albumFilter.trim() || undefined,
          artistId: albumScope?.kind === 'artist' ? albumScope.id : undefined,
          genreId: albumScope?.kind === 'genre' ? albumScope.id : undefined,
        });
        setAlbums((prev) => (append ? [...prev, ...res.items] : res.items));
        setAlbumsTotal(res.total);
      } finally {
        setAlbumsLoading(false);
      }
    },
    [getAlbums, albumSort, albumFilter, albumScope],
  );

  useEffect(() => {
    if (tab !== 'albums') return;
    const handle = setTimeout(() => {
      void fetchAlbums(0, false);
    }, albumFilter ? 220 : 0);
    return () => clearTimeout(handle);
  }, [tab, fetchAlbums, albumFilter, isDemoMode]);

  const openAlbumDetail = async (album: Album) => {
    triggerChirp('nav');
    setSelectedAlbum(album);
    setAlbumTracks([]);
    setAlbumTracksLoading(true);
    try {
      const tracks = await getAlbumTracks(album.id);
      setAlbumTracks(tracks);
    } finally {
      setAlbumTracksLoading(false);
    }
  };

  // Load Artists
  const fetchArtists = useCallback(
    async (start = 0, append = false) => {
      setArtistsLoading(true);
      try {
        const res = await getArtists(start, PAGE_SIZE, artistFilter.trim() || undefined);
        setArtists((prev) => (append ? [...prev, ...res.items] : res.items));
        setArtistsTotal(res.total);
      } finally {
        setArtistsLoading(false);
      }
    },
    [getArtists, artistFilter],
  );

  useEffect(() => {
    if (tab !== 'artists') return;
    const handle = setTimeout(() => {
      void fetchArtists(0, false);
    }, artistFilter ? 220 : 0);
    return () => clearTimeout(handle);
  }, [tab, fetchArtists, artistFilter, isDemoMode]);

  // Load Genres
  const fetchGenres = useCallback(
    async (start = 0, append = false) => {
      setGenresLoading(true);
      try {
        const res = await getGenres(start, 100);
        setGenres((prev) => (append ? [...prev, ...res.items] : res.items));
        setGenresTotal(res.total);
      } finally {
        setGenresLoading(false);
      }
    },
    [getGenres],
  );

  useEffect(() => {
    if (tab !== 'genres') return;
    void fetchGenres(0, false);
  }, [tab, fetchGenres, isDemoMode]);

  // Load Playlists
  useEffect(() => {
    if (tab !== 'playlists') return;
    setPlaylistsLoading(true);
    void getPlaylists(0, 100)
      .then((res) => setPlaylists(res.items))
      .finally(() => setPlaylistsLoading(false));
  }, [tab, getPlaylists, isDemoMode]);

  // Load Favorites
  const currentFavFolderId = favPath.length > 0 ? favPath[favPath.length - 1].id : undefined;
  useEffect(() => {
    if (tab !== 'favorites') return;
    setFavoritesLoading(true);
    void getFavorites(currentFavFolderId)
      .then((items) => setFavorites(items))
      .finally(() => setFavoritesLoading(false));
  }, [tab, getFavorites, currentFavFolderId, isDemoMode]);

  const handleRunSearch = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const q = searchTerm.trim();
    if (!q) return;
    triggerChirp('tap');
    setSearchLoading(true);
    try {
      const res = await searchLibrary(q, 24);
      setSearchResults(res);
    } finally {
      setSearchLoading(false);
    }
  };

  const openPlaylistDetail = async (pl: Playlist) => {
    triggerChirp('nav');
    setSelectedPlaylist(pl);
    setPlaylistTracks([]);
    setPlaylistTracksLoading(true);
    try {
      const tracks = await getPlaylistTracks(pl.id);
      setPlaylistTracks(tracks);
    } finally {
      setPlaylistTracksLoading(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      {/* Archive Sub-Navigation Strip */}
      <section aria-label="Starfleet Music Archive Navigation" className="lcars-panel p-3">
        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="lcars-badge lcars-badge-cyan">47-02</span>
            <h1 className="lcars-display text-base font-bold uppercase tracking-[0.12em] text-[var(--lcars-peach)]">
              STARFLEET MUSIC ARCHIVE &amp; SUBSPACE COMMS
            </h1>
          </div>
          {albumScope && tab === 'albums' && (
            <button
              type="button"
              onClick={() => {
                triggerChirp('tap');
                setAlbumScope(null);
              }}
              className="lcars-pill lcars-pill-gold inline-flex min-h-[28px] items-center gap-1 px-3 text-[11px] font-bold"
            >
              <ArrowLeft className="h-3 w-3" aria-hidden="true" />
              <span>FILTER: {albumScope.name} (CLEAR)</span>
            </button>
          )}
        </div>

        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Archive sections">
          {ARCHIVE_TABS.map((t) => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  triggerChirp('nav');
                  setTab(t.id);
                  if (t.id !== 'albums') {
                    setSelectedAlbum(null);
                  }
                  if (t.id !== 'playlists') {
                    setSelectedPlaylist(null);
                  }
                }}
                className={`lcars-pill min-h-[34px] px-3.5 text-xs font-bold tracking-[0.08em] ${
                  active ? `${t.color} lcars-pill-active` : 'lcars-pill-outline'
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>
      </section>

      {/* ================================================================ */}
      {/* TAB 1: ALBUMS (+ Album Detail Drill-Down)                        */}
      {/* ================================================================ */}
      {tab === 'albums' &&
        (selectedAlbum ? (
          <section
            aria-label={`Album detail: ${selectedAlbum.title}`}
            className="lcars-panel lcars-panel-bracket flex flex-col gap-4 p-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--lcars-border)] pb-3">
              <button
                type="button"
                onClick={() => {
                  triggerChirp('nav');
                  setSelectedAlbum(null);
                }}
                className="lcars-pill lcars-pill-outline inline-flex min-h-[34px] items-center gap-1.5 px-3.5 text-xs font-bold tracking-[0.08em]"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span>BACK TO ALBUMS</span>
              </button>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    triggerChirp('engage');
                    void queueAlbum(selectedAlbum.id, 'load');
                  }}
                  className="lcars-pill lcars-pill-gold inline-flex min-h-[34px] items-center gap-1.5 px-4 text-xs font-bold tracking-[0.08em]"
                >
                  <Play className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>PLAY ALBUM</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    triggerChirp('tap');
                    void queueAlbum(selectedAlbum.id, 'insert');
                  }}
                  className="lcars-pill lcars-pill-cyan inline-flex min-h-[34px] items-center gap-1 px-3 text-xs font-bold tracking-[0.08em]"
                >
                  <ListPlus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>PLAY NEXT</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    triggerChirp('tap');
                    void queueAlbum(selectedAlbum.id, 'add');
                  }}
                  className="lcars-pill lcars-pill-outline inline-flex min-h-[34px] items-center gap-1 px-3 text-xs font-bold tracking-[0.08em]"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>APPEND</span>
                </button>
              </div>
            </div>

            <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
              <div className="w-36 shrink-0 sm:w-44">
                <LcarsArtwork
                  src={selectedAlbum.artworkUrl}
                  alt={selectedAlbum.title}
                  badge={selectedAlbum.year ? String(selectedAlbum.year) : undefined}
                />
              </div>
              <div className="min-w-0 flex-1">
                <p className="lcars-mono text-xs uppercase tracking-[0.16em] text-[var(--lcars-peach)]">
                  ARCHIVE RECORD // {selectedAlbum.trackCount ?? albumTracks.length} TRACKS
                </p>
                <h2 className="lcars-display mt-1 text-2xl font-bold uppercase tracking-[0.05em] text-[var(--lcars-text)] sm:text-3xl">
                  {selectedAlbum.title}
                </h2>
                <p className="mt-1 text-base font-medium text-[var(--lcars-gold)]">
                  {selectedAlbum.artist}
                </p>
                <p className="mt-2 text-xs text-[var(--lcars-text-muted)]">
                  Click any track below to load the full album and begin playback from that track.
                </p>
              </div>
            </div>

            {albumTracksLoading ? (
              <p className="lcars-mono py-6 text-center text-xs uppercase tracking-[0.18em] text-[var(--lcars-cyan)]">
                LOADING TRACK INDEX...
              </p>
            ) : (
              <ol className="flex flex-col gap-1.5">
                {albumTracks.map((track, idx) => (
                  <li
                    key={`${track.id}-${idx}`}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--lcars-border)] bg-[#05080f] px-3 py-2 hover:border-[var(--lcars-gold)]/75"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        triggerChirp('engage');
                        void playAlbumFromTrack(selectedAlbum.id, idx);
                      }}
                      className="flex min-w-0 flex-1 items-center gap-3 text-left"
                    >
                      <span className="lcars-mono w-7 shrink-0 text-xs font-bold text-[var(--lcars-peach)]">
                        {String(track.trackNumber ?? idx + 1).padStart(2, '0')}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-[var(--lcars-text)] hover:text-[var(--lcars-gold)]">
                          {track.title}
                        </p>
                        <p className="lcars-mono truncate text-[11px] text-[var(--lcars-text-muted)]">
                          {track.artist} · {track.telemetry.summary}
                        </p>
                      </div>
                    </button>

                    <div className="flex shrink-0 items-center gap-1.5">
                      <span className="lcars-mono text-xs text-[var(--lcars-text-muted)]">
                        {formatDuration(track.duration)}
                      </span>
                      <button
                        type="button"
                        aria-label={`Play ${track.title} next`}
                        onClick={() => {
                          triggerChirp('tap');
                          void queueTrack(track.id, 'insert');
                        }}
                        className="lcars-pill lcars-pill-outline min-h-[28px] px-2.5 text-[10px] font-bold"
                      >
                        NEXT
                      </button>
                      <button
                        type="button"
                        aria-label={`Add ${track.title} to sequence`}
                        onClick={() => {
                          triggerChirp('tap');
                          void queueTrack(track.id, 'add');
                        }}
                        className="lcars-pill lcars-pill-outline min-h-[28px] px-2.5 text-[10px] font-bold"
                      >
                        ADD
                      </button>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </section>
        ) : (
          <section aria-label="Albums Catalog" className="flex flex-col gap-3">
            {/* Filter & Sort Controls */}
            <div className="lcars-panel flex flex-wrap items-center gap-2 p-3">
              <div className="relative min-w-[180px] flex-1">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--lcars-peach)]"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  aria-label="Filter albums"
                  value={albumFilter}
                  onChange={(e) => setAlbumFilter(e.target.value)}
                  placeholder="Filter archive albums..."
                  className="lcars-input w-full rounded-full py-1.5 pl-9 pr-3 text-xs"
                />
              </div>

              <label className="sr-only" htmlFor="lcars-album-sort">
                Sort albums
              </label>
              <select
                id="lcars-album-sort"
                value={albumSort}
                onChange={(e) => {
                  triggerChirp('tap');
                  setAlbumSort(e.target.value as AlbumSortOption);
                }}
                className="lcars-input min-h-[34px] rounded-full px-3 text-xs font-semibold"
              >
                <option value="album">SORT: TITLE (A-Z)</option>
                <option value="artflow">SORT: ARTIST + YEAR</option>
                <option value="new">SORT: RECENTLY ADDED</option>
                <option value="yearalbum">SORT: RELEASE YEAR</option>
                <option value="random">SORT: RANDOM MATRIX</option>
              </select>

              <div className="flex items-center gap-1" role="group" aria-label="Album layout">
                <button
                  type="button"
                  aria-pressed={albumViewMode === 'grid'}
                  aria-label="Grid view"
                  onClick={() => {
                    triggerChirp('tap');
                    setAlbumViewMode('grid');
                  }}
                  className={`lcars-pill min-h-[34px] px-3 ${
                    albumViewMode === 'grid' ? 'lcars-pill-peach' : 'lcars-pill-outline'
                  }`}
                >
                  <Grid2x2 className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  aria-pressed={albumViewMode === 'list'}
                  aria-label="List view"
                  onClick={() => {
                    triggerChirp('tap');
                    setAlbumViewMode('list');
                  }}
                  className={`lcars-pill min-h-[34px] px-3 ${
                    albumViewMode === 'list' ? 'lcars-pill-peach' : 'lcars-pill-outline'
                  }`}
                >
                  <List className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              <span className="lcars-mono text-xs text-[var(--lcars-text-muted)]">
                {albums.length} / {albumsTotal}
              </span>
            </div>

            {albumsLoading && albums.length === 0 ? (
              <div className="lcars-panel p-8 text-center">
                <p className="lcars-mono text-xs uppercase tracking-[0.2em] text-[var(--lcars-cyan)]">
                  QUERYING ARCHIVE DATABASE...
                </p>
              </div>
            ) : albums.length === 0 ? (
              <div className="lcars-panel p-8 text-center text-xs text-[var(--lcars-text-muted)]">
                No matching albums in archive.
              </div>
            ) : albumViewMode === 'grid' ? (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
                {albums.map((album) => (
                  <article
                    key={album.id}
                    className="group flex min-w-0 flex-col justify-between overflow-hidden rounded-2xl border border-[var(--lcars-border)] bg-[#060911] p-2.5 transition-colors hover:border-[var(--lcars-gold)]"
                  >
                    <button
                      type="button"
                      onClick={() => void openAlbumDetail(album)}
                      className="flex min-w-0 flex-col text-left"
                    >
                      <LcarsArtwork
                        src={album.artworkUrl}
                        alt={album.title}
                        badge={album.year ? String(album.year) : undefined}
                        className="w-full"
                      />
                      <h3 className="lcars-display mt-2 truncate text-sm font-bold uppercase tracking-[0.04em] text-[var(--lcars-text)] group-hover:text-[var(--lcars-gold)]">
                        {album.title}
                      </h3>
                      <p className="truncate text-xs text-[var(--lcars-peach)]">
                        {album.artist}
                      </p>
                    </button>
                    <div className="mt-2.5 flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          triggerChirp('engage');
                          void queueAlbum(album.id, 'load');
                        }}
                        className="lcars-pill lcars-pill-gold flex-1 min-h-[28px] px-2 text-[11px] font-bold"
                      >
                        PLAY
                      </button>
                      <button
                        type="button"
                        aria-label={`Add ${album.title} to sequence`}
                        onClick={() => {
                          triggerChirp('tap');
                          void queueAlbum(album.id, 'add');
                        }}
                        className="lcars-pill lcars-pill-outline min-h-[28px] px-2.5 text-[11px] font-bold"
                      >
                        +
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <div className="flex flex-col gap-1.5">
                {albums.map((album) => (
                  <div
                    key={album.id}
                    className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-[var(--lcars-border)] bg-[#060911] px-3 py-2 hover:border-[var(--lcars-gold)]"
                  >
                    <button
                      type="button"
                      onClick={() => void openAlbumDetail(album)}
                      className="flex min-w-0 flex-1 items-center gap-3 text-left"
                    >
                      <div className="h-11 w-11 shrink-0">
                        <LcarsArtwork src={album.artworkUrl} alt={album.title} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="lcars-display truncate text-sm font-bold uppercase tracking-[0.05em] text-[var(--lcars-text)]">
                          {album.title}
                        </p>
                        <p className="truncate text-xs text-[var(--lcars-peach)]">
                          {album.artist}
                          {album.year ? ` · ${album.year}` : ''}
                        </p>
                      </div>
                    </button>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          triggerChirp('engage');
                          void queueAlbum(album.id, 'load');
                        }}
                        className="lcars-pill lcars-pill-gold min-h-[30px] px-3 text-[11px] font-bold"
                      >
                        PLAY
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          triggerChirp('tap');
                          void queueAlbum(album.id, 'add');
                        }}
                        className="lcars-pill lcars-pill-outline min-h-[30px] px-3 text-[11px] font-bold"
                      >
                        ADD
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {albums.length < albumsTotal && (
              <div className="flex justify-center pt-1">
                <button
                  type="button"
                  disabled={albumsLoading}
                  onClick={() => {
                    triggerChirp('tap');
                    void fetchAlbums(albums.length, true);
                  }}
                  className="lcars-pill lcars-pill-peach min-h-[36px] px-5 text-xs font-bold tracking-[0.08em]"
                >
                  {albumsLoading
                    ? 'LOADING...'
                    : `LOAD MORE ALBUMS (${albums.length} / ${albumsTotal})`}
                </button>
              </div>
            )}
          </section>
        ))}

      {/* ================================================================ */}
      {/* TAB 2: ARTISTS                                                   */}
      {/* ================================================================ */}
      {tab === 'artists' && (
        <section aria-label="Artists Directory" className="flex flex-col gap-3">
          <div className="lcars-panel flex flex-wrap items-center gap-2 p-3">
            <div className="relative min-w-[180px] flex-1">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--lcars-gold)]"
                aria-hidden="true"
              />
              <input
                type="search"
                aria-label="Filter artists"
                value={artistFilter}
                onChange={(e) => setArtistFilter(e.target.value)}
                placeholder="Filter composers & artists..."
                className="lcars-input w-full rounded-full py-1.5 pl-9 pr-3 text-xs"
              />
            </div>
            <span className="lcars-mono text-xs text-[var(--lcars-text-muted)]">
              {artists.length} / {artistsTotal}
            </span>
          </div>

          {artistsLoading && artists.length === 0 ? (
            <div className="lcars-panel p-8 text-center">
              <p className="lcars-mono text-xs uppercase tracking-[0.2em] text-[var(--lcars-gold)]">
                LOADING ARTISTS...
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {artists.map((artist) => (
                <div
                  key={artist.id}
                  className="flex min-w-0 items-center justify-between gap-2 rounded-2xl border border-[var(--lcars-border)] bg-[#060911] px-3.5 py-2.5 hover:border-[var(--lcars-gold)]"
                >
                  <button
                    type="button"
                    onClick={() => {
                      triggerChirp('nav');
                      setAlbumScope({ kind: 'artist', id: artist.id, name: artist.name });
                      setSelectedAlbum(null);
                      setTab('albums');
                    }}
                    className="min-w-0 flex-1 text-left"
                  >
                    <p className="lcars-display truncate text-base font-bold uppercase tracking-[0.04em] text-[var(--lcars-text)] hover:text-[var(--lcars-gold)]">
                      {artist.name}
                    </p>
                    {artist.albumCount !== undefined && (
                      <p className="lcars-mono text-[11px] text-[var(--lcars-text-muted)]">
                        {artist.albumCount} ALBUMS
                      </p>
                    )}
                  </button>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        triggerChirp('engage');
                        void queueArtist(artist.id, 'load');
                      }}
                      className="lcars-pill lcars-pill-gold min-h-[30px] px-3 text-[11px] font-bold"
                    >
                      PLAY
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        triggerChirp('tap');
                        void queueArtist(artist.id, 'add');
                      }}
                      className="lcars-pill lcars-pill-outline min-h-[30px] px-2.5 text-[11px] font-bold"
                    >
                      +
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {artists.length < artistsTotal && (
            <div className="flex justify-center pt-1">
              <button
                type="button"
                disabled={artistsLoading}
                onClick={() => {
                  triggerChirp('tap');
                  void fetchArtists(artists.length, true);
                }}
                className="lcars-pill lcars-pill-gold min-h-[36px] px-5 text-xs font-bold tracking-[0.08em]"
              >
                LOAD MORE ARTISTS ({artists.length} / {artistsTotal})
              </button>
            </div>
          )}
        </section>
      )}

      {/* ================================================================ */}
      {/* TAB 3: GENRES                                                    */}
      {/* ================================================================ */}
      {tab === 'genres' && (
        <section aria-label="Genres Catalog" className="flex flex-col gap-3">
          {genresLoading && genres.length === 0 ? (
            <div className="lcars-panel p-8 text-center">
              <p className="lcars-mono text-xs uppercase tracking-[0.2em] text-[var(--lcars-lavender)]">
                LOADING GENRE INDEX...
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {genres.map((genre) => (
                <div
                  key={genre.id}
                  className="flex min-w-0 items-center justify-between gap-2 rounded-2xl border border-[var(--lcars-border)] bg-[#060911] px-3.5 py-2.5 hover:border-[var(--lcars-lavender)]"
                >
                  <button
                    type="button"
                    onClick={() => {
                      triggerChirp('nav');
                      setAlbumScope({ kind: 'genre', id: genre.id, name: genre.name });
                      setSelectedAlbum(null);
                      setTab('albums');
                    }}
                    className="min-w-0 flex-1 text-left"
                  >
                    <p className="lcars-display truncate text-base font-bold uppercase tracking-[0.05em] text-[var(--lcars-text)] hover:text-[var(--lcars-lavender)]">
                      {genre.name}
                    </p>
                  </button>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        triggerChirp('engage');
                        void queueGenre(genre.id, 'load');
                      }}
                      className="lcars-pill lcars-pill-lavender min-h-[30px] px-3 text-[11px] font-bold"
                    >
                      PLAY
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        triggerChirp('tap');
                        void queueGenre(genre.id, 'add');
                      }}
                      className="lcars-pill lcars-pill-outline min-h-[30px] px-2.5 text-[11px] font-bold"
                    >
                      +
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {genres.length < genresTotal && (
            <div className="flex justify-center">
              <button
                type="button"
                onClick={() => {
                  triggerChirp('tap');
                  void fetchGenres(genres.length, true);
                }}
                className="lcars-pill lcars-pill-lavender min-h-[36px] px-5 text-xs font-bold tracking-[0.08em]"
              >
                LOAD MORE GENRES
              </button>
            </div>
          )}
        </section>
      )}

      {/* ================================================================ */}
      {/* TAB 4: LIBRARY SEARCH                                            */}
      {/* ================================================================ */}
      {tab === 'search' && (
        <section aria-label="Archive Search" className="flex flex-col gap-4">
          <form
            onSubmit={(e) => void handleRunSearch(e)}
            className="lcars-panel flex flex-wrap items-center gap-2 p-3"
          >
            <div className="relative min-w-[200px] flex-1">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--lcars-cyan)]"
                aria-hidden="true"
              />
              <input
                type="search"
                aria-label="Search Starfleet music archive"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search albums, artists, tracks, playlists..."
                className="lcars-input w-full rounded-full py-2 pl-9 pr-3 text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={!searchTerm.trim() || searchLoading}
              className="lcars-pill lcars-pill-cyan min-h-[38px] px-5 text-xs font-bold tracking-[0.1em]"
            >
              {searchLoading ? 'SCANNING...' : 'QUERY ARCHIVE'}
            </button>
          </form>

          {searchResults && (
            <div className="flex flex-col gap-4">
              {/* Tracks */}
              {searchResults.tracks.length > 0 && (
                <div className="lcars-panel p-4">
                  <h2 className="lcars-display mb-2.5 text-sm font-bold uppercase tracking-[0.12em] text-[var(--lcars-cyan)]">
                    TRACKS ({searchResults.tracks.length})
                  </h2>
                  <div className="flex flex-col gap-1.5">
                    {searchResults.tracks.map((track) => (
                      <div
                        key={track.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--lcars-border)] bg-[#05080f] px-3 py-2"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold text-[var(--lcars-text)]">
                            {track.title}
                          </p>
                          <p className="truncate text-xs text-[var(--lcars-text-muted)]">
                            {track.artist}
                            {track.album ? ` · ${track.album}` : ''}
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              triggerChirp('engage');
                              void queueTrack(track.id, 'load');
                            }}
                            className="lcars-pill lcars-pill-gold min-h-[28px] px-3 text-[11px] font-bold"
                          >
                            PLAY
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              triggerChirp('tap');
                              void queueTrack(track.id, 'insert');
                            }}
                            className="lcars-pill lcars-pill-outline min-h-[28px] px-2.5 text-[11px] font-bold"
                          >
                            NEXT
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              triggerChirp('tap');
                              void queueTrack(track.id, 'add');
                            }}
                            className="lcars-pill lcars-pill-outline min-h-[28px] px-2.5 text-[11px] font-bold"
                          >
                            ADD
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Albums */}
              {searchResults.albums.length > 0 && (
                <div className="lcars-panel p-4">
                  <h2 className="lcars-display mb-2.5 text-sm font-bold uppercase tracking-[0.12em] text-[var(--lcars-peach)]">
                    ALBUMS ({searchResults.albums.length})
                  </h2>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {searchResults.albums.map((album) => (
                      <div
                        key={album.id}
                        className="flex min-w-0 items-center justify-between gap-2 rounded-xl border border-[var(--lcars-border)] bg-[#05080f] p-2.5"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setTab('albums');
                            void openAlbumDetail(album);
                          }}
                          className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                        >
                          <div className="h-10 w-10 shrink-0">
                            <LcarsArtwork src={album.artworkUrl} alt={album.title} />
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-xs font-bold text-[var(--lcars-text)]">
                              {album.title}
                            </p>
                            <p className="truncate text-[11px] text-[var(--lcars-peach)]">
                              {album.artist}
                            </p>
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            triggerChirp('engage');
                            void queueAlbum(album.id, 'load');
                          }}
                          className="lcars-pill lcars-pill-gold min-h-[28px] px-3 text-[11px] font-bold"
                        >
                          PLAY
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Artists */}
              {searchResults.artists.length > 0 && (
                <div className="lcars-panel p-4">
                  <h2 className="lcars-display mb-2.5 text-sm font-bold uppercase tracking-[0.12em] text-[var(--lcars-gold)]">
                    ARTISTS ({searchResults.artists.length})
                  </h2>
                  <div className="flex flex-wrap gap-2">
                    {searchResults.artists.map((artist) => (
                      <button
                        key={artist.id}
                        type="button"
                        onClick={() => {
                          triggerChirp('nav');
                          setAlbumScope({ kind: 'artist', id: artist.id, name: artist.name });
                          setSelectedAlbum(null);
                          setTab('albums');
                        }}
                        className="lcars-pill lcars-pill-outline min-h-[32px] px-3.5 text-xs font-bold"
                      >
                        {artist.name}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Playlists */}
              {searchResults.playlists.length > 0 && (
                <div className="lcars-panel p-4">
                  <h2 className="lcars-display mb-2.5 text-sm font-bold uppercase tracking-[0.12em] text-[var(--lcars-lavender)]">
                    PLAYLISTS ({searchResults.playlists.length})
                  </h2>
                  <div className="flex flex-wrap gap-2">
                    {searchResults.playlists.map((pl) => (
                      <button
                        key={pl.id}
                        type="button"
                        onClick={() => {
                          triggerChirp('engage');
                          void queuePlaylist(pl.id, 'load');
                        }}
                        className="lcars-pill lcars-pill-lavender min-h-[32px] px-3.5 text-xs font-bold"
                      >
                        <Play className="mr-1 inline h-3 w-3" aria-hidden="true" />
                        {pl.name}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {searchResults.tracks.length === 0 &&
                searchResults.albums.length === 0 &&
                searchResults.artists.length === 0 &&
                searchResults.playlists.length === 0 && (
                  <div className="lcars-panel p-6 text-center text-xs text-[var(--lcars-text-muted)]">
                    Zero archive matches found for &ldquo;{searchTerm}&rdquo;.
                  </div>
                )}
            </div>
          )}
        </section>
      )}

      {/* ================================================================ */}
      {/* TAB 5: PLAYLISTS                                                 */}
      {/* ================================================================ */}
      {tab === 'playlists' &&
        (selectedPlaylist ? (
          <section className="lcars-panel lcars-panel-bracket flex flex-col gap-3 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--lcars-border)] pb-3">
              <button
                type="button"
                onClick={() => {
                  triggerChirp('nav');
                  setSelectedPlaylist(null);
                }}
                className="lcars-pill lcars-pill-outline inline-flex min-h-[34px] items-center gap-1.5 px-3.5 text-xs font-bold"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span>ALL PLAYLISTS</span>
              </button>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    triggerChirp('engage');
                    void queuePlaylist(selectedPlaylist.id, 'load');
                  }}
                  className="lcars-pill lcars-pill-gold min-h-[34px] px-4 text-xs font-bold"
                >
                  PLAY ALL
                </button>
                <button
                  type="button"
                  onClick={() => {
                    triggerChirp('tap');
                    void queuePlaylist(selectedPlaylist.id, 'add');
                  }}
                  className="lcars-pill lcars-pill-outline min-h-[34px] px-3 text-xs font-bold"
                >
                  APPEND
                </button>
              </div>
            </div>

            <h2 className="lcars-display text-xl font-bold uppercase tracking-[0.06em] text-[var(--lcars-text)]">
              {selectedPlaylist.name}
            </h2>

            {playlistTracksLoading ? (
              <p className="lcars-mono py-4 text-center text-xs text-[var(--lcars-cyan)]">
                LOADING PLAYLIST TRACKS...
              </p>
            ) : (
              <ol className="flex flex-col gap-1.5">
                {playlistTracks.map((t, idx) => (
                  <li
                    key={`${t.id}-${idx}`}
                    className="flex items-center justify-between gap-2 rounded-xl border border-[var(--lcars-border)] bg-[#05080f] px-3 py-2"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-[var(--lcars-text)]">
                        {t.title}
                      </p>
                      <p className="truncate text-xs text-[var(--lcars-text-muted)]">
                        {t.artist}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        triggerChirp('engage');
                        void queueTrack(t.id, 'load');
                      }}
                      className="lcars-pill lcars-pill-gold min-h-[28px] px-3 text-[11px] font-bold"
                    >
                      PLAY
                    </button>
                  </li>
                ))}
              </ol>
            )}
          </section>
        ) : (
          <section aria-label="Saved Playlists" className="flex flex-col gap-2">
            {playlistsLoading ? (
              <div className="lcars-panel p-8 text-center">
                <p className="lcars-mono text-xs uppercase tracking-[0.2em] text-[var(--lcars-cyan)]">
                  LOADING ARCHIVED PLAYLISTS...
                </p>
              </div>
            ) : playlists.length === 0 ? (
              <div className="lcars-panel p-6 text-center text-xs text-[var(--lcars-text-muted)]">
                No saved playlists found on LMS server.
              </div>
            ) : (
              playlists.map((pl) => (
                <div
                  key={pl.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--lcars-border)] bg-[#060911] px-3.5 py-2.5 hover:border-[var(--lcars-periwinkle)]"
                >
                  <button
                    type="button"
                    onClick={() => void openPlaylistDetail(pl)}
                    className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                  >
                    <Disc3 className="h-4 w-4 shrink-0 text-[var(--lcars-periwinkle)]" aria-hidden="true" />
                    <span className="lcars-display truncate text-base font-bold uppercase tracking-[0.05em] text-[var(--lcars-text)]">
                      {pl.name}
                    </span>
                  </button>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        triggerChirp('engage');
                        void queuePlaylist(pl.id, 'load');
                      }}
                      className="lcars-pill lcars-pill-gold min-h-[30px] px-3 text-[11px] font-bold"
                    >
                      PLAY
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        triggerChirp('tap');
                        void queuePlaylist(pl.id, 'insert');
                      }}
                      className="lcars-pill lcars-pill-outline min-h-[30px] px-2.5 text-[11px] font-bold"
                    >
                      NEXT
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        triggerChirp('tap');
                        void queuePlaylist(pl.id, 'add');
                      }}
                      className="lcars-pill lcars-pill-outline min-h-[30px] px-2.5 text-[11px] font-bold"
                    >
                      ADD
                    </button>
                  </div>
                </div>
              ))
            )}
          </section>
        ))}

      {/* ================================================================ */}
      {/* TAB 6: FAVORITES (Nested Folders + Breadcrumbs)                  */}
      {/* ================================================================ */}
      {tab === 'favorites' && (
        <section aria-label="LMS Favorites" className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-1 rounded-2xl border border-[var(--lcars-border)] bg-[#05080f] px-3 py-2">
            <button
              type="button"
              onClick={() => {
                triggerChirp('nav');
                setFavPath([]);
              }}
              className={`lcars-pill min-h-[28px] px-3 text-[11px] font-bold ${
                favPath.length === 0 ? 'lcars-pill-gold' : 'lcars-pill-outline'
              }`}
            >
              FAVORITES ROOT
            </button>
            {favPath.map((node, index) => (
              <React.Fragment key={`${node.id}-${index}`}>
                <ChevronRight className="h-3.5 w-3.5 text-[var(--lcars-peach)]" aria-hidden="true" />
                <button
                  type="button"
                  onClick={() => {
                    triggerChirp('nav');
                    setFavPath((prev) => prev.slice(0, index + 1));
                  }}
                  className={`lcars-pill min-h-[28px] px-3 text-[11px] font-bold ${
                    index === favPath.length - 1 ? 'lcars-pill-gold' : 'lcars-pill-outline'
                  }`}
                >
                  {node.name}
                </button>
              </React.Fragment>
            ))}
          </div>

          {favoritesLoading ? (
            <div className="lcars-panel p-8 text-center">
              <p className="lcars-mono text-xs uppercase tracking-[0.2em] text-[var(--lcars-gold)]">
                LOADING FAVORITES...
              </p>
            </div>
          ) : favorites.length === 0 ? (
            <div className="lcars-panel p-6 text-center text-xs text-[var(--lcars-text-muted)]">
              No favorites stored in this folder.
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              {favorites.map((fav) => (
                <div
                  key={fav.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--lcars-border)] bg-[#060911] px-3.5 py-2.5 hover:border-[var(--lcars-gold)]"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-2.5">
                    {fav.hasItems ? (
                      <FolderOpen className="h-4 w-4 shrink-0 text-[var(--lcars-cyan)]" aria-hidden="true" />
                    ) : (
                      <Star className="h-4 w-4 shrink-0 text-[var(--lcars-gold)]" aria-hidden="true" />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-[var(--lcars-text)]">
                        {fav.name}
                      </p>
                      <p className="lcars-mono text-[10px] uppercase text-[var(--lcars-text-muted)]">
                        {fav.hasItems ? 'FOLDER' : fav.type || 'AUDIO PRESET'}
                      </p>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    {fav.hasItems ? (
                      <button
                        type="button"
                        onClick={() => {
                          triggerChirp('nav');
                          setFavPath((prev) => [...prev, { id: fav.id, name: fav.name }]);
                        }}
                        className="lcars-pill lcars-pill-cyan inline-flex min-h-[30px] items-center gap-1 px-3 text-[11px] font-bold"
                      >
                        <span>OPEN</span>
                        <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            triggerChirp('engage');
                            void playFavorite(fav.id, 'load');
                          }}
                          className="lcars-pill lcars-pill-gold min-h-[30px] px-3 text-[11px] font-bold"
                        >
                          PLAY
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            triggerChirp('tap');
                            void playFavorite(fav.id, 'insert');
                          }}
                          className="lcars-pill lcars-pill-outline min-h-[30px] px-2.5 text-[11px] font-bold"
                        >
                          NEXT
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            triggerChirp('tap');
                            void playFavorite(fav.id, 'add');
                          }}
                          className="lcars-pill lcars-pill-outline min-h-[30px] px-2.5 text-[11px] font-bold"
                        >
                          ADD
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* ================================================================ */}
      {/* TAB 7: SUBSPACE / APPS (Full Recursive XMLBrowser)               */}
      {/* ================================================================ */}
      {tab === 'subspace' && <SubspaceAppsSection />}
    </div>
  );
};
