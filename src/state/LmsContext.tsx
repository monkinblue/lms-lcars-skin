import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { LmsRpcError } from '../lms/jsonRpc';
import { playLcarsChirp } from '../lms/lcarsAudio';
import { LiveLmsApi, type LmsApi, type XmlBrowserBrowseOptions } from '../lms/lmsApi';
import { notifyHost } from '../lms/nativeHost';
import {
  DEMO_INITIAL_PLAYER_ID,
  getInitialPlayerQueryParam,
  isDemoQueryParamEnabled,
} from '../lms/queryParams';
import {
  createSeekClockState,
  reconcileSeekHeartbeat,
  recordPendingSeek,
  sampleSeekClock,
  type SeekClockState,
} from '../lms/seekInterpolation';
import {
  buildSyncGroups,
  captureRoomPreset,
  computeProportionalGroupVolumes,
  planGroupAll,
  planLeaderSwitch,
  planPresetSyncOperations,
  planToggleSyncMember,
  planUngroupAll,
} from '../lms/syncMath';
import type {
  Album,
  AlbumQueryOptions,
  Artist,
  CliHistoryEntry,
  ConnectionStatus,
  Favorite,
  Genre,
  LcarsChirpKind,
  LcarsPreferences,
  LcarsTheme,
  MusicFolderItem,
  PagedResult,
  PlaybackAction,
  PlaybackStatus,
  Player,
  PlayerAudioPrefs,
  Playlist,
  QueueCommand,
  RepeatMode,
  RescanProgress,
  RoomPreset,
  SearchResults,
  ServerStatus,
  ShuffleMode,
  StatusLogEntry,
  StatusLogLevel,
  SyncGroup,
  SyncOperationPlan,
  Track,
  XmlBrowserActionKind,
  XmlBrowserItem,
  XmlBrowserPage,
} from '../lms/types';
import { PlaybackClockProvider } from './PlaybackClockContext';
import {
  loadPreferences,
  updatePreferences as persistUpdatedPreferences,
  type StorageLike,
} from './preferences';

const POLL_STATUS_PLAYING_MS = 2500;
const POLL_STATUS_IDLE_MS = 5000;
const POLL_SERVER_NORMAL_MS = 10000;
const POLL_SERVER_SCANNING_MS = 2500;
const SEEK_TICK_MS = 250;
const MAX_CONSECUTIVE_POLL_FAILURES = 3;
const INITIAL_RECONNECT_DELAY_MS = 3000;
const MAX_RECONNECT_DELAY_MS = 30000;
const MAX_CLI_HISTORY = 120;
const MAX_CLI_CMD_HISTORY = 40;
const CLI_CMD_HISTORY_STORAGE_KEY = 'lms-lcars-skin.cli-history.v1';
const MAX_STATUS_LOGS = 80;
const MAX_TOASTS = 4;
const TOAST_TTL_MS = 4500;
const SCREENSAVER_ENGAGE_GRACE_MS = 350;
const ACTIVITY_THROTTLE_MS = 300;
export const WALL_DOCKED_STORAGE_KEY = 'lms-lcars-skin.screensaver-docked.v1';

const CLI_SERVER_REFRESH_VERBS = new Set([
  'sync',
  'power',
  'name',
  'rescan',
  'wipecache',
  'abortscan',
]);

export function computeReconnectDelayMs(attempt: number): number {
  const safeAttempt = Math.max(1, Math.floor(attempt));
  return Math.min(
    MAX_RECONNECT_DELAY_MS,
    INITIAL_RECONNECT_DELAY_MS * Math.pow(2, safeAttempt - 1),
  );
}

export interface PollFailureDecision {
  ignored: boolean;
  nextSessionToken: number;
  nextConsecutiveFailures: number;
  nextStatus: 'keep' | 'error' | 'auth_error';
  haltPolling: boolean;
  scheduleReconnect: boolean;
  playAlertChirp: boolean;
}

/**
 * Pure poll-failure transition evaluator (unit-tested for P0 offline poll-storm
 * session-token invalidation and HTTP 401/403 AUTH handling).
 */
export function evaluatePollFailure(params: {
  err: unknown;
  session: number;
  currentSession: number;
  consecutiveFailures: number;
  maxConsecutiveFailures?: number;
  immediate?: boolean;
  isDemoMode?: boolean;
}): PollFailureDecision {
  const {
    err,
    session,
    currentSession,
    consecutiveFailures,
    maxConsecutiveFailures = MAX_CONSECUTIVE_POLL_FAILURES,
    immediate = false,
    isDemoMode = false,
  } = params;

  if (session !== currentSession || isDemoMode) {
    return {
      ignored: true,
      nextSessionToken: currentSession,
      nextConsecutiveFailures: consecutiveFailures,
      nextStatus: 'keep',
      haltPolling: false,
      scheduleReconnect: false,
      playAlertChirp: false,
    };
  }

  if (err instanceof LmsRpcError && err.code === 'AUTH') {
    return {
      ignored: false,
      nextSessionToken: currentSession + 1,
      nextConsecutiveFailures: 0,
      nextStatus: 'auth_error',
      haltPolling: true,
      scheduleReconnect: false,
      playAlertChirp: true,
    };
  }

  const nextFailures = consecutiveFailures + 1;
  if (immediate || nextFailures >= maxConsecutiveFailures) {
    return {
      ignored: false,
      nextSessionToken: currentSession + 1,
      nextConsecutiveFailures: nextFailures,
      nextStatus: 'error',
      haltPolling: true,
      scheduleReconnect: true,
      playAlertChirp: false,
    };
  }

  return {
    ignored: false,
    nextSessionToken: currentSession,
    nextConsecutiveFailures: nextFailures,
    nextStatus: 'keep',
    haltPolling: false,
    scheduleReconnect: false,
    playAlertChirp: false,
  };
}

function formatError(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

function trackKeyFromStatus(status: PlaybackStatus | null): string {
  if (!status?.currentTrack) return '';
  const t = status.currentTrack;
  return `${t.id}|${t.title}|${t.playlistIndex ?? ''}`;
}

function normalizeFavUrl(url?: string): string {
  return (url ?? '').trim().toLowerCase();
}

function loadCliCommandHistory(): string[] {
  try {
    if (typeof globalThis === 'undefined' || !('localStorage' in globalThis)) {
      return [];
    }
    const raw = globalThis.localStorage.getItem(CLI_CMD_HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
      .slice(0, MAX_CLI_CMD_HISTORY);
  } catch {
    return [];
  }
}

function saveCliCommandHistory(list: string[]): void {
  try {
    if (typeof globalThis === 'undefined' || !('localStorage' in globalThis)) {
      return;
    }
    globalThis.localStorage.setItem(
      CLI_CMD_HISTORY_STORAGE_KEY,
      JSON.stringify(list.slice(0, MAX_CLI_CMD_HISTORY)),
    );
  } catch {
    // Ignore storage quota or security errors
  }
}

export function loadWallDockedPref(storage?: StorageLike | null): boolean {
  try {
    const store =
      storage !== undefined
        ? storage
        : typeof globalThis !== 'undefined' && 'localStorage' in globalThis
          ? globalThis.localStorage
          : null;
    if (!store) return false;
    return store.getItem(WALL_DOCKED_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function saveWallDockedPref(docked: boolean, storage?: StorageLike | null): void {
  try {
    const store =
      storage !== undefined
        ? storage
        : typeof globalThis !== 'undefined' && 'localStorage' in globalThis
          ? globalThis.localStorage
          : null;
    if (!store) return;
    store.setItem(WALL_DOCKED_STORAGE_KEY, docked ? '1' : '0');
  } catch {
    // Ignore storage quota or security errors
  }
}

function isEditableElement(el: Element | null): boolean {
  if (!el) return false;
  const tag = el.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
    return true;
  }
  return (el as HTMLElement).isContentEditable === true;
}

export interface LmsContextValue {
  // Connection & Server
  connectionStatus: ConnectionStatus;
  connectionError: string | null;
  isDemoMode: boolean;
  reconnectAttempt: number;
  nextRetryAt: number | null;
  serverStatus: ServerStatus | null;
  rescanProgress: RescanProgress | null;
  enableDemoMode: () => void;
  disableDemoMode: () => void;
  retryConnection: () => Promise<void>;
  refreshNow: () => Promise<void>;

  // Players & Multi-Deck Sync
  players: Player[];
  syncGroups: SyncGroup[];
  activePlayerId: string | null;
  activePlayer: Player | null;
  activeGroup: SyncGroup | null;
  selectPlayer: (playerId: string) => void;
  syncRoomToLeader: (leaderId: string, joiningId: string) => Promise<void>;
  unsyncRoom: (playerId: string) => Promise<void>;
  toggleRoomSync: (leaderId: string, memberId: string) => Promise<void>;
  switchGroupLeader: (memberIds: string[], newLeaderId: string) => Promise<void>;
  groupAllRooms: (leaderId?: string) => Promise<void>;
  ungroupAllRooms: () => Promise<void>;
  setGroupMasterVolume: (
    baseVolumes: Record<string, number>,
    targetMasterVolume: number,
  ) => Promise<void>;
  setGroupMute: (memberIds: string[], muted: boolean) => Promise<void>;
  saveRoomPreset: (
    name: string,
    leaderId?: string,
    includeVolumes?: boolean,
  ) => RoomPreset | null;
  applyRoomPreset: (presetId: string) => Promise<void>;
  deleteRoomPreset: (presetId: string) => void;
  renamePlayer: (playerId: string, name: string) => Promise<void>;

  // Active Playback & Smooth Seek (elapsedTime lives in PlaybackClockContext)
  status: PlaybackStatus | null;
  getElapsedTime: () => number;
  playbackControl: (action: PlaybackAction, playerId?: string) => Promise<void>;
  seek: (seconds: number, playerId?: string) => Promise<void>;
  setVolume: (volume: number, playerId?: string) => Promise<void>;
  adjustVolume: (delta: number, playerId?: string) => Promise<void>;
  setMute: (muted: boolean | 'toggle', playerId?: string) => Promise<void>;
  setPower: (power: boolean, playerId?: string) => Promise<void>;
  setShuffle: (mode: ShuffleMode, playerId?: string) => Promise<void>;
  cycleShuffle: (playerId?: string) => Promise<void>;
  setRepeat: (mode: RepeatMode, playerId?: string) => Promise<void>;
  cycleRepeat: (playerId?: string) => Promise<void>;
  setSleepTimer: (seconds: number, playerId?: string) => Promise<void>;
  getPlayerAudioPrefs: (playerId?: string) => Promise<PlayerAudioPrefs>;
  setPlayerAudioPrefs: (
    patch: Partial<PlayerAudioPrefs>,
    playerId?: string,
  ) => Promise<PlayerAudioPrefs>;

  // Queue Operations
  jumpToQueueIndex: (index: number, playerId?: string) => Promise<void>;
  moveQueueItem: (fromIndex: number, toIndex: number, playerId?: string) => Promise<void>;
  removeQueueIndex: (index: number, playerId?: string) => Promise<void>;
  clearQueue: (playerId?: string) => Promise<void>;
  saveQueueAsPlaylist: (name: string, playerId?: string) => Promise<void>;
  loadQueueSlice: (start: number, limit?: number, playerId?: string) => Promise<Track[]>;

  // Starfleet Archive, Favorites & XMLBrowser (Pyrrha, Radio Paradise, TuneIn, etc.)
  getAlbums: (options?: AlbumQueryOptions) => Promise<PagedResult<Album>>;
  getAlbumTracks: (albumId: string) => Promise<Track[]>;
  getArtists: (start?: number, limit?: number, search?: string) => Promise<PagedResult<Artist>>;
  getGenres: (start?: number, limit?: number) => Promise<PagedResult<Genre>>;
  getPlaylists: (start?: number, limit?: number) => Promise<PagedResult<Playlist>>;
  getPlaylistTracks: (playlistId: string) => Promise<Track[]>;
  getFavorites: (itemId?: string) => Promise<Favorite[]>;
  favoriteUrls: ReadonlySet<string>;
  isFavoriteUrl: (url?: string) => boolean;
  refreshFavorites: () => Promise<void>;
  addFavorite: (
    url: string,
    title: string,
    options?: { type?: string; icon?: string },
  ) => Promise<void>;
  deleteFavorite: (itemId: string) => Promise<void>;
  toggleFavorite: (item: {
    url?: string;
    title: string;
    type?: string;
    icon?: string;
  }) => Promise<boolean>;
  getMusicFolder: (folderId?: string) => Promise<MusicFolderItem[]>;
  searchLibrary: (term: string, limit?: number) => Promise<SearchResults>;
  queueAlbum: (albumId: string, cmd?: QueueCommand, playerId?: string) => Promise<void>;
  playAlbumFromTrack: (
    albumId: string,
    trackIndex: number,
    playerId?: string,
  ) => Promise<void>;
  queueArtist: (artistId: string, cmd?: QueueCommand, playerId?: string) => Promise<void>;
  queueGenre: (genreId: string, cmd?: QueueCommand, playerId?: string) => Promise<void>;
  queueTrack: (trackId: string, cmd?: QueueCommand, playerId?: string) => Promise<void>;
  queuePlaylist: (playlistId: string, cmd?: QueueCommand, playerId?: string) => Promise<void>;
  playPlaylistFromTrack: (
    playlistId: string,
    trackIndex: number,
    playerId?: string,
  ) => Promise<void>;
  playFavorite: (favoriteId: string, cmd?: QueueCommand, playerId?: string) => Promise<void>;
  playFolderItem: (
    item: MusicFolderItem,
    cmd?: QueueCommand,
    playerId?: string,
  ) => Promise<void>;
  getAppsAndRadios: (playerId?: string) => Promise<XmlBrowserItem[]>;
  browseXmlBrowser: (
    cmd: string,
    options?: XmlBrowserBrowseOptions,
  ) => Promise<XmlBrowserPage>;
  executeXmlBrowserAction: (
    item: XmlBrowserItem,
    action: XmlBrowserActionKind,
    searchTerm?: string,
    playerId?: string,
  ) => Promise<XmlBrowserPage | void>;

  // Mainframe Diagnostics Utilities & CLI Console
  triggerRescan: (mode?: 'rescan' | 'wipecache') => Promise<void>;
  abortRescan: () => Promise<void>;
  cliHistory: CliHistoryEntry[];
  cliCommandHistory: string[];
  executeCli: (rawInput: string) => Promise<CliHistoryEntry>;
  clearCliHistory: () => void;

  // LCARS Preferences, Audio Chirps, Screensaver & Status Feed
  preferences: LcarsPreferences;
  updatePreferences: (patch: Partial<LcarsPreferences>) => void;
  triggerChirp: (kind?: LcarsChirpKind) => boolean;
  screensaverActive: boolean;
  engageScreensaver: () => void;
  dismissScreensaver: (immediate?: boolean) => void;
  wallDocked: boolean;
  setWallDocked: (docked: boolean) => void;
  toggleWallDocked: () => void;
  setBootOverlayActive: (active: boolean) => void;
  toasts: StatusLogEntry[];
  statusLogs: StatusLogEntry[];
  pushLog: (
    level: StatusLogLevel,
    source: string,
    message: string,
    options?: { toast?: boolean },
  ) => void;
  dismissToast: (id: string) => void;
  clearStatusLogs: () => void;

  // Underlying API handle
  api: LmsApi;
}

const LmsContext = createContext<LmsContextValue | null>(null);

export interface LmsProviderProps {
  children: React.ReactNode;
  /** Optional custom live API instance (primarily for testing). */
  liveApi?: LmsApi;
  /** Optional custom demo API instance (primarily for testing). */
  demoApi?: LmsApi;
}

export const LmsProvider: React.FC<LmsProviderProps> = ({
  children,
  liveApi: injectedLiveApi,
  demoApi: injectedDemoApi,
}) => {
  const liveApiRef = useRef<LmsApi>(injectedLiveApi ?? new LiveLmsApi());
  const demoApiRef = useRef<LmsApi | null>(injectedDemoApi ?? null);
  const demoApiPromiseRef = useRef<Promise<LmsApi> | null>(null);
  const [loadedDemoApi, setLoadedDemoApi] = useState<LmsApi | null>(injectedDemoApi ?? null);

  const initialDemo = isDemoQueryParamEnabled();
  const initialUrlPlayerRef = useRef<string | null>(getInitialPlayerQueryParam());

  const [preferences, setPreferencesState] = useState<LcarsPreferences>(() =>
    loadPreferences(),
  );
  const [isDemoMode, setIsDemoMode] = useState<boolean>(initialDemo);
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>(
    initialDemo ? 'demo' : 'connecting',
  );
  const [connectionError, setConnectionError] = useState<string | null>(null);
  const [reconnectAttempt, setReconnectAttempt] = useState<number>(0);
  const [nextRetryAt, setNextRetryAt] = useState<number | null>(null);

  const [serverStatus, setServerStatus] = useState<ServerStatus | null>(null);
  const [rescanProgress, setRescanProgress] = useState<RescanProgress | null>(null);
  const [players, setPlayers] = useState<Player[]>([]);
  const [activePlayerId, setActivePlayerId] = useState<string | null>(() =>
    initialDemo
      ? (initialUrlPlayerRef.current ?? DEMO_INITIAL_PLAYER_ID)
      : (initialUrlPlayerRef.current ?? preferences.lastPlayerId),
  );
  const [status, setStatus] = useState<PlaybackStatus | null>(null);
  const [elapsedTime, setElapsedTime] = useState<number>(0);

  const [favoriteUrls, setFavoriteUrls] = useState<Set<string>>(() => new Set());
  const favoriteIdByUrlRef = useRef<Map<string, string>>(new Map());

  const [cliHistory, setCliHistory] = useState<CliHistoryEntry[]>([]);
  const [cliCommandHistory, setCliCommandHistory] = useState<string[]>(() =>
    loadCliCommandHistory(),
  );
  const [statusLogs, setStatusLogs] = useState<StatusLogEntry[]>([]);
  const [toasts, setToasts] = useState<StatusLogEntry[]>([]);
  const [screensaverActive, setScreensaverActive] = useState<boolean>(false);
  const [wallDocked, setWallDockedState] = useState<boolean>(() => loadWallDockedPref());

  const api = isDemoMode ? (loadedDemoApi ?? liveApiRef.current) : liveApiRef.current;

  const activePlayerIdRef = useRef<string | null>(activePlayerId);
  activePlayerIdRef.current = activePlayerId;

  const playersRef = useRef<Player[]>(players);
  playersRef.current = players;

  const statusRef = useRef<PlaybackStatus | null>(status);
  statusRef.current = status;

  const preferencesRef = useRef<LcarsPreferences>(preferences);
  preferencesRef.current = preferences;

  const isDemoModeRef = useRef<boolean>(isDemoMode);
  isDemoModeRef.current = isDemoMode;

  const isScanningRef = useRef<boolean>(false);
  isScanningRef.current = Boolean(
    serverStatus?.libraryStats.scanning || rescanProgress?.rescanning,
  );

  const connectionStatusRef = useRef<ConnectionStatus>(connectionStatus);
  connectionStatusRef.current = connectionStatus;

  const seekClockRef = useRef<SeekClockState>(createSeekClockState(null));
  const consecutiveFailuresRef = useRef<number>(0);
  const reconnectAttemptRef = useRef<number>(0);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const statusPollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const serverPollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mountedRef = useRef<boolean>(true);
  const sessionTokenRef = useRef<number>(0);
  const statusReqSeqRef = useRef<number>(0);
  const serverReqSeqRef = useRef<number>(0);
  const bootOverlayActiveRef = useRef<boolean>(preferences.bootSequence);

  const toastTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const logSeqRef = useRef<number>(0);
  const screensaverEngagedAtRef = useRef<number>(0);
  const screensaverTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastActivityMarkRef = useRef<number>(0);
  const lastNotifiedPlayerIdRef = useRef<string | null>(null);
  const lastNotifiedThemeRef = useRef<LcarsTheme | null>(null);
  const lastNotifiedWallRef = useRef<{ shown: boolean; docked: boolean } | null>(null);

  // Lazy-load DemoLmsApi chunk on demand so live users never download demo bundle
  const getActiveApi = useCallback(async (): Promise<LmsApi> => {
    if (!isDemoModeRef.current) {
      return liveApiRef.current;
    }
    if (demoApiRef.current) {
      return demoApiRef.current;
    }
    if (!demoApiPromiseRef.current) {
      demoApiPromiseRef.current = import('../lms/demoMock')
        .then((mod) => {
          const instance = new mod.DemoLmsApi();
          demoApiRef.current = instance;
          if (mountedRef.current) {
            setLoadedDemoApi(instance);
          }
          return instance;
        })
        .catch((err) => {
          demoApiPromiseRef.current = null;
          throw err;
        });
    }
    return demoApiPromiseRef.current;
  }, []);

  const setBootOverlayActive = useCallback((active: boolean) => {
    bootOverlayActiveRef.current = active;
  }, []);

  const getElapsedTime = useCallback(
    (): number => sampleSeekClock(seekClockRef.current, Date.now()),
    [],
  );

  // --------------------------------------------------------------------------
  // Status Log & Toast Announcer
  // --------------------------------------------------------------------------

  const dismissToast = useCallback((id: string) => {
    const timer = toastTimersRef.current.get(id);
    if (timer) {
      clearTimeout(timer);
      toastTimersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushLog = useCallback(
    (
      level: StatusLogLevel,
      source: string,
      message: string,
      options?: { toast?: boolean },
    ) => {
      logSeqRef.current += 1;
      const entry: StatusLogEntry = {
        id: `log-${Date.now()}-${logSeqRef.current}`,
        timestamp: Date.now(),
        level,
        source: source.toUpperCase(),
        message,
      };
      setStatusLogs((prev) => [...prev.slice(-(MAX_STATUS_LOGS - 1)), entry]);

      const shouldToast = options?.toast ?? (level === 'error' || level === 'warn');
      if (shouldToast) {
        setToasts((prev) => [...prev.slice(-(MAX_TOASTS - 1)), entry]);
        const timer = setTimeout(() => {
          toastTimersRef.current.delete(entry.id);
          setToasts((prev) => prev.filter((t) => t.id !== entry.id));
        }, TOAST_TTL_MS);
        toastTimersRef.current.set(entry.id, timer);
      }
    },
    [],
  );

  const clearStatusLogs = useCallback(() => {
    setStatusLogs([]);
  }, []);

  useEffect(() => {
    const timers = toastTimersRef.current;
    return () => {
      for (const timer of timers.values()) {
        clearTimeout(timer);
      }
      timers.clear();
    };
  }, []);

  // --------------------------------------------------------------------------
  // Preferences Persistence & Opt-In LCARS Audio Chirps
  // --------------------------------------------------------------------------

  const updatePreferences = useCallback((patch: Partial<LcarsPreferences>) => {
    setPreferencesState((prev) => persistUpdatedPreferences(prev, patch));
  }, []);

  const triggerChirp = useCallback((kind: LcarsChirpKind = 'tap'): boolean => {
    if (!preferencesRef.current.audioChirps) {
      return false;
    }
    return playLcarsChirp(kind, true);
  }, []);

  // --------------------------------------------------------------------------
  // Derived Player & Ship Deck Sync Group Views
  // --------------------------------------------------------------------------

  const syncGroups = useMemo<SyncGroup[]>(
    () => buildSyncGroups(players, activePlayerId),
    [players, activePlayerId],
  );

  const activePlayer = useMemo<Player | null>(() => {
    if (players.length === 0) return null;
    if (activePlayerId) {
      const match = players.find(
        (p) => p.id.toLowerCase() === activePlayerId.toLowerCase(),
      );
      if (match) return match;
    }
    return players.find((p) => p.connected) ?? players[0] ?? null;
  }, [players, activePlayerId]);

  const activePlayerRef = useRef<Player | null>(activePlayer);
  activePlayerRef.current = activePlayer;

  const activeGroup = useMemo<SyncGroup | null>(() => {
    if (!activePlayer) return null;
    const targetLower = activePlayer.id.toLowerCase();
    return (
      syncGroups.find((g) =>
        g.members.some((m) => m.id.toLowerCase() === targetLower),
      ) ?? null
    );
  }, [syncGroups, activePlayer]);

  // --------------------------------------------------------------------------
  // Squeeze-LX Native Host Notifications (window.NativeReceiver)
  // --------------------------------------------------------------------------

  const activePlayerKey = activePlayer?.id ?? null;

  useEffect(() => {
    const current = activePlayerRef.current;
    if (!current?.id) return;
    const normalizedId = current.id.toLowerCase();
    if (lastNotifiedPlayerIdRef.current === normalizedId) return;
    lastNotifiedPlayerIdRef.current = normalizedId;
    notifyHost('updatePlayer', current.id, current.name);
  }, [activePlayerKey]);

  useEffect(() => {
    const theme = preferences.theme;
    if (lastNotifiedThemeRef.current === theme) return;
    lastNotifiedThemeRef.current = theme;
    notifyHost('updateTheme', theme);
  }, [preferences.theme]);

  useEffect(() => {
    const shown = Boolean(screensaverActive);
    const docked = Boolean(wallDocked);
    const prev = lastNotifiedWallRef.current;
    if (prev && prev.shown === shown && prev.docked === docked) return;
    lastNotifiedWallRef.current = { shown, docked };
    notifyHost('updateWall', shown, docked);
  }, [screensaverActive, wallDocked]);

  // --------------------------------------------------------------------------
  // Timers & Reconcilers
  // --------------------------------------------------------------------------

  const clearPollTimers = useCallback(() => {
    if (statusPollTimerRef.current) {
      clearTimeout(statusPollTimerRef.current);
      statusPollTimerRef.current = null;
    }
    if (serverPollTimerRef.current) {
      clearTimeout(serverPollTimerRef.current);
      serverPollTimerRef.current = null;
    }
  }, []);

  const clearReconnectTimer = useCallback(() => {
    if (reconnectTimerRef.current) {
      clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
  }, []);

  const reconcileActivePlayerId = useCallback((nextPlayers: Player[]): string | null => {
    if (nextPlayers.length === 0) return null;

    // Honor ?player=<id-or-name> startup parameter on initial discovery
    const urlPlayer = initialUrlPlayerRef.current;
    if (urlPlayer) {
      initialUrlPlayerRef.current = null;
      const lowerUrl = urlPlayer.toLowerCase();
      const matched = nextPlayers.find(
        (p) => p.id.toLowerCase() === lowerUrl || p.name.toLowerCase() === lowerUrl,
      );
      if (matched) return matched.id;
    }

    const current = activePlayerIdRef.current;
    if (current) {
      const exact = nextPlayers.find((p) => p.id.toLowerCase() === current.toLowerCase());
      if (exact) return exact.id;
    }
    const saved = preferencesRef.current.lastPlayerId;
    if (saved) {
      const remembered = nextPlayers.find((p) => p.id.toLowerCase() === saved.toLowerCase());
      if (remembered) return remembered.id;
    }
    const playing = nextPlayers.find((p) => p.connected && p.isPlaying);
    if (playing) return playing.id;
    const connected = nextPlayers.find((p) => p.connected);
    return connected?.id ?? nextPlayers[0].id;
  }, []);

  const applyPlaybackSnapshot = useCallback((nextStatus: PlaybackStatus | null) => {
    setStatus(nextStatus);
    if (!nextStatus) {
      seekClockRef.current = createSeekClockState(null);
      setElapsedTime(0);
      return;
    }
    const now = Date.now();
    seekClockRef.current = reconcileSeekHeartbeat(
      seekClockRef.current,
      {
        mode: nextStatus.mode,
        time: nextStatus.time,
        duration: nextStatus.duration,
        rate: nextStatus.rate,
        updatedAt: nextStatus.updatedAt,
        playerId: nextStatus.playerId,
        trackKey: trackKeyFromStatus(nextStatus),
      },
      now,
    );
    setElapsedTime(sampleSeekClock(seekClockRef.current, now));

    // Keep player snapshot in sync immediately between serverstatus polls
    setPlayers((prev) => {
      const idx = prev.findIndex(
        (p) => p.id.toLowerCase() === nextStatus.playerId.toLowerCase(),
      );
      if (idx === -1) return prev;
      const existing = prev[idx];
      if (
        existing.power === nextStatus.power &&
        existing.mode === nextStatus.mode &&
        existing.volume === nextStatus.volume &&
        existing.muted === nextStatus.muted &&
        existing.name === nextStatus.playerName
      ) {
        return prev;
      }
      const next = [...prev];
      next[idx] = {
        ...existing,
        name: nextStatus.playerName || existing.name,
        power: nextStatus.power,
        mode: nextStatus.mode,
        isPlaying: nextStatus.mode === 'play',
        volume: nextStatus.volume,
        muted: nextStatus.muted,
      };
      return next;
    });
  }, []);

  const fetchActiveStatus = useCallback(
    async (explicitPlayerId?: string, expectedSession?: number): Promise<PlaybackStatus | null> => {
      const session = expectedSession ?? sessionTokenRef.current;
      const targetId = explicitPlayerId ?? activePlayerIdRef.current;
      if (!targetId) {
        applyPlaybackSnapshot(null);
        return null;
      }

      const seq = ++statusReqSeqRef.current;
      const activeApi = await getActiveApi();
      if (!mountedRef.current || session !== sessionTokenRef.current || seq !== statusReqSeqRef.current) {
        return null;
      }

      // Pass hintWindowStart to avoid double 200-track fetch on >100-track queues
      const currentStatus = statusRef.current;
      const hintWindowStart =
        currentStatus && currentStatus.playerId.toLowerCase() === targetId.toLowerCase()
          ? currentStatus.queueWindowStart
          : 0;

      const nextStatus = await activeApi.getPlayerStatus(targetId, undefined, hintWindowStart);
      if (!mountedRef.current || session !== sessionTokenRef.current || seq !== statusReqSeqRef.current) {
        return null;
      }

      consecutiveFailuresRef.current = 0;
      applyPlaybackSnapshot(nextStatus);
      return nextStatus;
    },
    [applyPlaybackSnapshot, getActiveApi],
  );

  const scheduleReconnectRef = useRef<(reason: string) => void>(() => {});
  const startPollingLoopsRef = useRef<(session: number) => void>(() => {});
  const rescheduleServerPollRef = useRef<() => void>(() => {});

  const refreshFavorites = useCallback(async () => {
    try {
      const activeApi = await getActiveApi();
      const rootFavs = await activeApi.getFavorites();
      const urlSet = new Set<string>();
      const idMap = new Map<string, string>();

      const record = (list: Favorite[]) => {
        for (const fav of list) {
          const norm = normalizeFavUrl(fav.url);
          if (norm) {
            urlSet.add(norm);
            if (!idMap.has(norm)) {
              idMap.set(norm, fav.id);
            }
          }
        }
      };

      record(rootFavs);

      // Walk 1st-level favorite folders in parallel (capped to 8 folders) so nested presets reflect star state
      const folders = rootFavs.filter((f) => f.hasItems).slice(0, 8);
      if (folders.length > 0) {
        const subResults = await Promise.allSettled(
          folders.map((folder) => activeApi.getFavorites(folder.id)),
        );
        for (const res of subResults) {
          if (res.status === 'fulfilled') {
            record(res.value);
          }
        }
      }

      if (mountedRef.current) {
        favoriteIdByUrlRef.current = idMap;
        setFavoriteUrls(urlSet);
      }
    } catch {
      // Non-fatal: favorites star indicator stays cleanly synced on next refresh
    }
  }, [getActiveApi]);

  const fetchServerAndPlayers = useCallback(
    async (
      expectedSession?: number,
      options?: { skipStatusFetch?: boolean },
    ): Promise<ServerStatus | null> => {
      const session = expectedSession ?? sessionTokenRef.current;
      const seq = ++serverReqSeqRef.current;
      const activeApi = await getActiveApi();
      if (!mountedRef.current || session !== sessionTokenRef.current || seq !== serverReqSeqRef.current) {
        return null;
      }

      const srv = await activeApi.getServerStatus();
      if (!mountedRef.current || session !== sessionTokenRef.current || seq !== serverReqSeqRef.current) {
        return null;
      }

      consecutiveFailuresRef.current = 0;
      reconnectAttemptRef.current = 0;
      setReconnectAttempt(0);
      setNextRetryAt(null);
      setConnectionError(null);
      setConnectionStatus(isDemoModeRef.current ? 'demo' : 'connected');
      setServerStatus(srv);
      setRescanProgress(srv.rescanProgress ?? null);
      setPlayers(srv.players);

      const resolvedPlayerId = reconcileActivePlayerId(srv.players);
      const changedPlayer = resolvedPlayerId !== activePlayerIdRef.current;
      if (changedPlayer) {
        activePlayerIdRef.current = resolvedPlayerId;
        setActivePlayerId(resolvedPlayerId);
        if (resolvedPlayerId && !isDemoModeRef.current) {
          updatePreferences({ lastPlayerId: resolvedPlayerId });
        }
      }

      if (!options?.skipStatusFetch) {
        if (resolvedPlayerId && (!statusRef.current || changedPlayer)) {
          await fetchActiveStatus(resolvedPlayerId, session);
        } else if (!resolvedPlayerId) {
          applyPlaybackSnapshot(null);
        }
      } else if (!resolvedPlayerId) {
        applyPlaybackSnapshot(null);
      }

      return srv;
    },
    [
      applyPlaybackSnapshot,
      fetchActiveStatus,
      getActiveApi,
      reconcileActivePlayerId,
      updatePreferences,
    ],
  );

  const handlePollFailure = useCallback(
    (err: unknown, session: number, immediate = false) => {
      if (!mountedRef.current) return;

      const decision = evaluatePollFailure({
        err,
        session,
        currentSession: sessionTokenRef.current,
        consecutiveFailures: consecutiveFailuresRef.current,
        immediate,
        isDemoMode: isDemoModeRef.current,
      });

      if (decision.ignored) return;

      // CRITICAL P0 FIX: increment sessionTokenRef BEFORE clearing timers or scheduling reconnect
      // so any in-flight poll promise's `.finally()` block NEVER re-arms polling during backoff/auth_error.
      sessionTokenRef.current = decision.nextSessionToken;
      consecutiveFailuresRef.current = decision.nextConsecutiveFailures;

      if (!decision.haltPolling) return;

      clearPollTimers();
      const msg = formatError(err);

      // Freeze local seek clock while offline/unauthenticated
      const frozenTime = sampleSeekClock(seekClockRef.current, Date.now());
      seekClockRef.current = {
        ...seekClockRef.current,
        baseTime: frozenTime,
        anchorMs: Date.now(),
        rate: 0,
      };
      setElapsedTime(frozenTime);

      if (decision.nextStatus === 'auth_error') {
        clearReconnectTimer();
        reconnectAttemptRef.current = 0;
        setReconnectAttempt(0);
        setNextRetryAt(null);
        setConnectionStatus('auth_error');
        setConnectionError(msg);
        if (decision.playAlertChirp) {
          triggerChirp('alert');
        }
        pushLog('error', 'SECURITY', `HTTP authentication required: ${msg}`);
        return;
      }

      if (decision.nextStatus === 'error') {
        setConnectionStatus('error');
        setConnectionError(msg);
        pushLog('error', 'SUBSPACE', `LMS mainframe link lost: ${msg}`);
        if (decision.scheduleReconnect) {
          scheduleReconnectRef.current(msg);
        }
      }
    },
    [clearPollTimers, clearReconnectTimer, pushLog, triggerChirp],
  );

  const connectAndStart = useCallback(
    async (isAutoRetry = false) => {
      const session = ++sessionTokenRef.current;
      clearPollTimers();
      clearReconnectTimer();

      if (!isAutoRetry) {
        reconnectAttemptRef.current = 0;
        setReconnectAttempt(0);
        setNextRetryAt(null);
      }

      if (!isDemoModeRef.current) {
        liveApiRef.current.resetConnectionCaches?.();
      }

      setConnectionStatus(isDemoModeRef.current ? 'demo' : 'connecting');
      setConnectionError(null);

      try {
        // skipStatusFetch avoids duplicate fetchActiveStatus() during initial handshake
        const srv = await fetchServerAndPlayers(session, { skipStatusFetch: true });
        if (!mountedRef.current || session !== sessionTokenRef.current || !srv) return;
        if (activePlayerIdRef.current) {
          await fetchActiveStatus(activePlayerIdRef.current, session);
        }
        if (!mountedRef.current || session !== sessionTokenRef.current) return;
        void refreshFavorites();
        pushLog(
          'success',
          isDemoModeRef.current ? 'HOLODECK' : 'LCARS',
          isDemoModeRef.current
            ? `Enterprise-D Simulation Core online (${srv.players.length} decks)`
            : `Linked to ${srv.serverName} v${srv.serverVersion || '?'} (${srv.players.length} decks)`,
          { toast: false },
        );
        startPollingLoopsRef.current(session);
      } catch (err) {
        handlePollFailure(err, session, true);
      }
    },
    [
      clearPollTimers,
      clearReconnectTimer,
      fetchActiveStatus,
      fetchServerAndPlayers,
      handlePollFailure,
      pushLog,
      refreshFavorites,
    ],
  );

  scheduleReconnectRef.current = (_reason: string) => {
    clearReconnectTimer();
    if (!mountedRef.current || isDemoModeRef.current) return;

    reconnectAttemptRef.current += 1;
    const attempt = reconnectAttemptRef.current;
    const delayMs = computeReconnectDelayMs(attempt);
    const retryAt = Date.now() + delayMs;

    setReconnectAttempt(attempt);
    setNextRetryAt(retryAt);

    reconnectTimerRef.current = setTimeout(() => {
      reconnectTimerRef.current = null;
      if (!mountedRef.current || isDemoModeRef.current) return;
      void connectAndStart(true);
    }, delayMs);
  };

  startPollingLoopsRef.current = (session: number) => {
    const scheduleStatus = () => {
      if (statusPollTimerRef.current) {
        clearTimeout(statusPollTimerRef.current);
        statusPollTimerRef.current = null;
      }
      if (!mountedRef.current || session !== sessionTokenRef.current) return;
      // Suspend poll timers cleanly while tab is hidden (visibilitychange resumes them)
      if (typeof document !== 'undefined' && document.hidden) return;

      const delay =
        statusRef.current?.mode === 'play' ? POLL_STATUS_PLAYING_MS : POLL_STATUS_IDLE_MS;

      statusPollTimerRef.current = setTimeout(() => {
        statusPollTimerRef.current = null;
        if (!mountedRef.current || session !== sessionTokenRef.current) return;
        if (typeof document !== 'undefined' && document.hidden) return;

        void fetchActiveStatus(undefined, session)
          .catch((err) => handlePollFailure(err, session, false))
          .finally(() => {
            if (mountedRef.current && session === sessionTokenRef.current) {
              scheduleStatus();
            }
          });
      }, delay);
    };

    const scheduleServer = () => {
      if (serverPollTimerRef.current) {
        clearTimeout(serverPollTimerRef.current);
        serverPollTimerRef.current = null;
      }
      if (!mountedRef.current || session !== sessionTokenRef.current) return;
      if (typeof document !== 'undefined' && document.hidden) return;

      const delay = isScanningRef.current ? POLL_SERVER_SCANNING_MS : POLL_SERVER_NORMAL_MS;

      serverPollTimerRef.current = setTimeout(() => {
        serverPollTimerRef.current = null;
        if (!mountedRef.current || session !== sessionTokenRef.current) return;
        if (typeof document !== 'undefined' && document.hidden) return;

        void fetchServerAndPlayers(session)
          .catch((err) => handlePollFailure(err, session, false))
          .finally(() => {
            if (mountedRef.current && session === sessionTokenRef.current) {
              scheduleServer();
            }
          });
      }, delay);
    };

    rescheduleServerPollRef.current = () => {
      if (mountedRef.current && session === sessionTokenRef.current) {
        scheduleServer();
      }
    };

    scheduleStatus();
    scheduleServer();
  };

  const retryConnection = useCallback(async () => {
    await connectAndStart(false);
  }, [connectAndStart]);

  // Lifecycle boot, tab visibility wake & browser online recovery
  useEffect(() => {
    mountedRef.current = true;
    void connectAndStart(false);

    const onVisibilityChange = () => {
      if (typeof document === 'undefined') return;
      if (document.hidden) {
        clearPollTimers();
        return;
      }
      const curState = connectionStatusRef.current;
      if (curState === 'error' || curState === 'disconnected') {
        void retryConnection();
        return;
      }
      if (curState === 'connected' || curState === 'demo') {
        const activeSession = sessionTokenRef.current;
        void fetchServerAndPlayers(activeSession, { skipStatusFetch: true })
          .then(() => fetchActiveStatus(undefined, activeSession))
          .catch((err) => handlePollFailure(err, activeSession, false));
        startPollingLoopsRef.current(activeSession);
      }
    };

    const onOnline = () => {
      if (!mountedRef.current || isDemoModeRef.current) return;
      const curState = connectionStatusRef.current;
      if (curState === 'error' || curState === 'disconnected') {
        pushLog('info', 'SUBSPACE', 'Network link restored — reconnecting LMS mainframe', {
          toast: true,
        });
        void retryConnection();
      }
    };

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', onVisibilityChange);
    }
    if (typeof window !== 'undefined') {
      window.addEventListener('online', onOnline);
    }

    return () => {
      mountedRef.current = false;
      clearPollTimers();
      clearReconnectTimer();
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onVisibilityChange);
      }
      if (typeof window !== 'undefined') {
        window.removeEventListener('online', onOnline);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isDemoMode]);

  // Smooth 250ms seek interpolation ticker — paused while error/auth_error or tab hidden
  useEffect(() => {
    const clockPaused =
      connectionStatus === 'error' || connectionStatus === 'auth_error';
    if (status?.mode !== 'play' || clockPaused) return;
    const interval = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      setElapsedTime(sampleSeekClock(seekClockRef.current, Date.now()));
    }, SEEK_TICK_MS);
    return () => clearInterval(interval);
  }, [status?.mode, status?.playerId, status?.currentTrack?.id, connectionStatus]);

  // --------------------------------------------------------------------------
  // Screensaver (Auto-Engage Bridge Wall Display on Inactivity While Playing)
  // --------------------------------------------------------------------------

  const engageScreensaver = useCallback(() => {
    if (screensaverTimerRef.current) {
      clearTimeout(screensaverTimerRef.current);
      screensaverTimerRef.current = null;
    }
    screensaverEngagedAtRef.current = Date.now();
    setScreensaverActive(true);
  }, []);

  const dismissScreensaver = useCallback((immediate = false) => {
    if (
      !immediate &&
      Date.now() - screensaverEngagedAtRef.current < SCREENSAVER_ENGAGE_GRACE_MS
    ) {
      return;
    }
    setScreensaverActive(false);
    lastActivityMarkRef.current = Date.now();
  }, []);

  const setWallDocked = useCallback((docked: boolean) => {
    const next = Boolean(docked);
    saveWallDockedPref(next);
    setWallDockedState(next);
  }, []);

  const toggleWallDocked = useCallback(() => {
    setWallDockedState((prev) => {
      const next = !prev;
      saveWallDockedPref(next);
      return next;
    });
  }, []);

  useEffect(() => {
    const clearTimer = () => {
      if (screensaverTimerRef.current) {
        clearTimeout(screensaverTimerRef.current);
        screensaverTimerRef.current = null;
      }
    };

    if (
      !preferences.screensaverEnabled ||
      status?.mode !== 'play' ||
      screensaverActive ||
      typeof window === 'undefined'
    ) {
      clearTimer();
      return clearTimer;
    }

    const timeoutMs = Math.max(10, preferences.screensaverTimeoutSec) * 1000;

    const shouldSkipAutoEngage = (): boolean => {
      if (bootOverlayActiveRef.current) return true;
      if (typeof document === 'undefined') return false;
      if (document.hidden) return true;
      if (document.querySelector('dialog[open]')) return true;
      if (isEditableElement(document.activeElement)) return true;
      return false;
    };

    const armTimer = () => {
      clearTimer();
      screensaverTimerRef.current = setTimeout(() => {
        screensaverTimerRef.current = null;
        if (
          !mountedRef.current ||
          statusRef.current?.mode !== 'play' ||
          !preferencesRef.current.screensaverEnabled
        ) {
          return;
        }
        if (shouldSkipAutoEngage()) {
          // If hidden, wait for visibilitychange; otherwise re-arm so dialog/input completion later engages
          if (typeof document === 'undefined' || !document.hidden) {
            armTimer();
          }
          return;
        }
        screensaverEngagedAtRef.current = Date.now();
        setScreensaverActive(true);
      }, timeoutMs);
    };

    const onUserActivity = () => {
      const now = Date.now();
      if (now - lastActivityMarkRef.current < ACTIVITY_THROTTLE_MS) return;
      lastActivityMarkRef.current = now;
      armTimer();
    };

    // Re-arm screensaver timer cleanly if it expired while the tab was hidden
    const onVisibility = () => {
      if (typeof document !== 'undefined' && !document.hidden && !screensaverTimerRef.current) {
        armTimer();
      }
    };

    armTimer();
    const events: Array<keyof WindowEventMap> = [
      'pointerdown',
      'pointermove',
      'keydown',
      'wheel',
      'touchstart',
    ];
    for (const evt of events) {
      window.addEventListener(evt, onUserActivity, { passive: true });
    }
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', onVisibility);
    }

    return () => {
      clearTimer();
      for (const evt of events) {
        window.removeEventListener(evt, onUserActivity);
      }
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onVisibility);
      }
    };
  }, [
    preferences.screensaverEnabled,
    preferences.screensaverTimeoutSec,
    status?.mode,
    screensaverActive,
  ]);

  // --------------------------------------------------------------------------
  // Mode & Connection Controls
  // --------------------------------------------------------------------------

  const enableDemoMode = useCallback(() => {
    sessionTokenRef.current += 1;
    clearPollTimers();
    clearReconnectTimer();
    isDemoModeRef.current = true;
    activePlayerIdRef.current = DEMO_INITIAL_PLAYER_ID;
    setActivePlayerId(DEMO_INITIAL_PLAYER_ID);
    setIsDemoMode(true);
    pushLog('info', 'HOLODECK', 'Engaged USS Enterprise-D Simulation Core', { toast: true });
  }, [clearPollTimers, clearReconnectTimer, pushLog]);

  const disableDemoMode = useCallback(() => {
    sessionTokenRef.current += 1;
    clearPollTimers();
    clearReconnectTimer();
    isDemoModeRef.current = false;

    // Demo Hygiene: purge mock telemetry, players, server snapshot & reset seek clock
    setStatus(null);
    setPlayers([]);
    setServerStatus(null);
    setRescanProgress(null);
    favoriteIdByUrlRef.current = new Map();
    setFavoriteUrls(new Set());
    seekClockRef.current = createSeekClockState(null);
    setElapsedTime(0);

    activePlayerIdRef.current = preferencesRef.current.lastPlayerId;
    setActivePlayerId(preferencesRef.current.lastPlayerId);
    setIsDemoMode(false);
    pushLog('info', 'LCARS', 'Reconnecting live same-origin /jsonrpc.js link', { toast: true });
  }, [clearPollTimers, clearReconnectTimer, pushLog]);

  const refreshNow = useCallback(async () => {
    try {
      await fetchServerAndPlayers(undefined, { skipStatusFetch: true });
      await fetchActiveStatus();
    } catch (err) {
      pushLog('error', 'SUBSPACE', `Telemetry refresh failed: ${formatError(err)}`);
    }
  }, [fetchActiveStatus, fetchServerAndPlayers, pushLog]);

  // --------------------------------------------------------------------------
  // Helper: Require Player & Refresh After Mutation
  // --------------------------------------------------------------------------

  const resolveTargetPlayerId = useCallback((explicitPlayerId?: string): string => {
    const resolved = explicitPlayerId ?? activePlayerIdRef.current ?? playersRef.current[0]?.id;
    if (!resolved) {
      throw new Error('No active LMS deck available');
    }
    return resolved;
  }, []);

  const refreshAfterMutation = useCallback(
    async (targetPlayerId?: string, includeServer = false) => {
      try {
        if (includeServer) {
          await fetchServerAndPlayers(undefined, { skipStatusFetch: true });
        }
        const activeId = activePlayerIdRef.current;
        if (!targetPlayerId || (activeId && targetPlayerId.toLowerCase() === activeId.toLowerCase())) {
          await fetchActiveStatus();
        } else if (!includeServer) {
          await fetchServerAndPlayers(undefined, { skipStatusFetch: true });
        }
      } catch {
        // Polling loop will reconcile on next tick
      }
    },
    [fetchActiveStatus, fetchServerAndPlayers],
  );

  // --------------------------------------------------------------------------
  // Player Selection & Transport Actions
  // --------------------------------------------------------------------------

  const selectPlayer = useCallback(
    (playerId: string) => {
      activePlayerIdRef.current = playerId;
      setActivePlayerId(playerId);
      if (!isDemoModeRef.current) {
        updatePreferences({ lastPlayerId: playerId });
      }
      void fetchActiveStatus(playerId).catch((err) => {
        pushLog('error', 'DECK', `Failed switching acoustic deck: ${formatError(err)}`);
      });
    },
    [fetchActiveStatus, pushLog, updatePreferences],
  );

  const playbackControl = useCallback(
    async (action: PlaybackAction, playerId?: string) => {
      try {
        const target = resolveTargetPlayerId(playerId);
        const activeApi = await getActiveApi();
        await activeApi.playbackControl(target, action);
        await refreshAfterMutation(target);
      } catch (err) {
        pushLog('error', 'TRANSPORT', `Command "${action}" failed: ${formatError(err)}`);
      }
    },
    [getActiveApi, pushLog, refreshAfterMutation, resolveTargetPlayerId],
  );

  const seek = useCallback(
    async (seconds: number, playerId?: string) => {
      try {
        const target = resolveTargetPlayerId(playerId);
        if (!playerId || playerId.toLowerCase() === activePlayerIdRef.current?.toLowerCase()) {
          seekClockRef.current = recordPendingSeek(seekClockRef.current, seconds, Date.now());
          setElapsedTime(sampleSeekClock(seekClockRef.current, Date.now()));
        }
        const activeApi = await getActiveApi();
        await activeApi.seek(target, seconds);
        await refreshAfterMutation(target);
      } catch (err) {
        pushLog('error', 'TRANSPORT', `Seek failed: ${formatError(err)}`);
      }
    },
    [getActiveApi, pushLog, refreshAfterMutation, resolveTargetPlayerId],
  );

  const setVolume = useCallback(
    async (volume: number, playerId?: string) => {
      try {
        const target = resolveTargetPlayerId(playerId);
        const clamped = Math.min(100, Math.max(0, Math.round(volume)));
        setPlayers((prev) =>
          prev.map((p) =>
            p.id.toLowerCase() === target.toLowerCase()
              ? { ...p, volume: clamped, muted: clamped > 0 ? false : p.muted }
              : p,
          ),
        );
        if (statusRef.current?.playerId.toLowerCase() === target.toLowerCase()) {
          setStatus((prev) =>
            prev ? { ...prev, volume: clamped, muted: clamped > 0 ? false : prev.muted } : prev,
          );
        }
        const activeApi = await getActiveApi();
        await activeApi.setVolume(target, clamped);
      } catch (err) {
        pushLog('error', 'GAIN', `Acoustic gain adjustment failed: ${formatError(err)}`);
      }
    },
    [getActiveApi, pushLog, resolveTargetPlayerId],
  );

  const adjustVolume = useCallback(
    async (delta: number, playerId?: string) => {
      try {
        const target = resolveTargetPlayerId(playerId);
        const activeApi = await getActiveApi();
        await activeApi.adjustVolume(target, delta);
        await refreshAfterMutation(target);
      } catch (err) {
        pushLog('error', 'GAIN', `Gain step failed: ${formatError(err)}`);
      }
    },
    [getActiveApi, pushLog, refreshAfterMutation, resolveTargetPlayerId],
  );

  const setMute = useCallback(
    async (muted: boolean | 'toggle', playerId?: string) => {
      try {
        const target = resolveTargetPlayerId(playerId);
        const activeApi = await getActiveApi();
        await activeApi.setMute(target, muted);
        await refreshAfterMutation(target);
      } catch (err) {
        pushLog('error', 'GAIN', `Audio mute relay failed: ${formatError(err)}`);
      }
    },
    [getActiveApi, pushLog, refreshAfterMutation, resolveTargetPlayerId],
  );

  const setPower = useCallback(
    async (power: boolean, playerId?: string) => {
      try {
        const target = resolveTargetPlayerId(playerId);
        const activeApi = await getActiveApi();
        await activeApi.setPower(target, power);
        await refreshAfterMutation(target, true);
      } catch (err) {
        pushLog('error', 'POWER', `Deck power conduit failed: ${formatError(err)}`);
      }
    },
    [getActiveApi, pushLog, refreshAfterMutation, resolveTargetPlayerId],
  );

  const setShuffle = useCallback(
    async (mode: ShuffleMode, playerId?: string) => {
      try {
        const target = resolveTargetPlayerId(playerId);
        const activeApi = await getActiveApi();
        await activeApi.setShuffle(target, mode);
        await refreshAfterMutation(target);
      } catch (err) {
        pushLog('error', 'TRANSPORT', `Shuffle protocol failed: ${formatError(err)}`);
      }
    },
    [getActiveApi, pushLog, refreshAfterMutation, resolveTargetPlayerId],
  );

  const cycleShuffle = useCallback(
    async (playerId?: string) => {
      const current = statusRef.current?.shuffle ?? 0;
      const next = ((current + 1) % 3) as ShuffleMode;
      await setShuffle(next, playerId);
    },
    [setShuffle],
  );

  const setRepeat = useCallback(
    async (mode: RepeatMode, playerId?: string) => {
      try {
        const target = resolveTargetPlayerId(playerId);
        const activeApi = await getActiveApi();
        await activeApi.setRepeat(target, mode);
        await refreshAfterMutation(target);
      } catch (err) {
        pushLog('error', 'TRANSPORT', `Repeat protocol failed: ${formatError(err)}`);
      }
    },
    [getActiveApi, pushLog, refreshAfterMutation, resolveTargetPlayerId],
  );

  const cycleRepeat = useCallback(
    async (playerId?: string) => {
      const current = statusRef.current?.repeat ?? 0;
      const next = ((current + 1) % 3) as RepeatMode;
      await setRepeat(next, playerId);
    },
    [setRepeat],
  );

  const setSleepTimer = useCallback(
    async (seconds: number, playerId?: string) => {
      try {
        const target = resolveTargetPlayerId(playerId);
        const activeApi = await getActiveApi();
        await activeApi.setSleepTimer(target, seconds);
        pushLog(
          'success',
          'CHRONO',
          seconds > 0
            ? `Deck standby timer armed: ${Math.round(seconds / 60)} min`
            : 'Deck standby timer cleared',
          { toast: true },
        );
        await refreshAfterMutation(target);
      } catch (err) {
        pushLog('error', 'CHRONO', `Standby timer failed: ${formatError(err)}`);
      }
    },
    [getActiveApi, pushLog, refreshAfterMutation, resolveTargetPlayerId],
  );

  const renamePlayer = useCallback(
    async (playerId: string, name: string) => {
      const trimmed = name.trim();
      if (!trimmed) return;
      try {
        const activeApi = await getActiveApi();
        await activeApi.renamePlayer(playerId, trimmed);
        pushLog('success', 'DECK', `Designated acoustic deck as ${trimmed}`, { toast: true });
        await refreshAfterMutation(playerId, true);
      } catch (err) {
        pushLog('error', 'DECK', `Deck designation update failed: ${formatError(err)}`);
      }
    },
    [getActiveApi, pushLog, refreshAfterMutation],
  );

  const getPlayerAudioPrefs = useCallback(
    async (playerId?: string) => {
      const target = resolveTargetPlayerId(playerId);
      const activeApi = await getActiveApi();
      return activeApi.getPlayerAudioPrefs(target);
    },
    [getActiveApi, resolveTargetPlayerId],
  );

  const setPlayerAudioPrefs = useCallback(
    async (patch: Partial<PlayerAudioPrefs>, playerId?: string) => {
      const target = resolveTargetPlayerId(playerId);
      const activeApi = await getActiveApi();
      const updated = await activeApi.setPlayerAudioPrefs(target, patch);
      pushLog('success', 'AUDIO', 'Deck audio matrix parameters stored', { toast: true });
      return updated;
    },
    [getActiveApi, pushLog, resolveTargetPlayerId],
  );

  // --------------------------------------------------------------------------
  // Multi-Deck Acoustic Sync & Presets
  // --------------------------------------------------------------------------

  const executeSyncPlan = useCallback(
    async (plan: SyncOperationPlan, label: string) => {
      const activeApi = await getActiveApi();
      for (const roomId of plan.toUnsync) {
        await activeApi.unsyncPlayer(roomId);
      }
      for (const op of plan.toSync) {
        await activeApi.syncPlayers(op.leaderPlayerId, op.joiningPlayerId);
      }
      pushLog('success', 'MSD', label, { toast: true });
      await fetchServerAndPlayers(undefined, { skipStatusFetch: true });
      await fetchActiveStatus();
    },
    [fetchActiveStatus, fetchServerAndPlayers, getActiveApi, pushLog],
  );

  const syncRoomToLeader = useCallback(
    async (leaderId: string, joiningId: string) => {
      try {
        const activeApi = await getActiveApi();
        await activeApi.syncPlayers(leaderId, joiningId);
        pushLog('success', 'MSD', 'Deck linked to lead acoustic bus', { toast: true });
        await fetchServerAndPlayers(undefined, { skipStatusFetch: true });
        await fetchActiveStatus();
      } catch (err) {
        pushLog('error', 'MSD', `Deck sync failed: ${formatError(err)}`);
      }
    },
    [fetchActiveStatus, fetchServerAndPlayers, getActiveApi, pushLog],
  );

  const unsyncRoom = useCallback(
    async (playerId: string) => {
      try {
        const activeApi = await getActiveApi();
        await activeApi.unsyncPlayer(playerId);
        pushLog('info', 'MSD', 'Deck decoupled from sync bus', { toast: true });
        await fetchServerAndPlayers(undefined, { skipStatusFetch: true });
        await fetchActiveStatus();
      } catch (err) {
        pushLog('error', 'MSD', `Deck decouple failed: ${formatError(err)}`);
      }
    },
    [fetchActiveStatus, fetchServerAndPlayers, getActiveApi, pushLog],
  );

  const toggleRoomSync = useCallback(
    async (leaderId: string, memberId: string) => {
      try {
        const plan = planToggleSyncMember(playersRef.current, leaderId, memberId);
        if (plan.toSync.length === 0 && plan.toUnsync.length === 0) return;
        const label =
          plan.toSync.length > 0 ? 'Deck linked to sync bus' : 'Deck decoupled from sync bus';
        await executeSyncPlan(plan, label);
      } catch (err) {
        pushLog('error', 'MSD', `Deck routing toggle failed: ${formatError(err)}`);
      }
    },
    [executeSyncPlan, pushLog],
  );

  const switchGroupLeader = useCallback(
    async (memberIds: string[], newLeaderId: string) => {
      try {
        const plan = planLeaderSwitch(playersRef.current, memberIds, newLeaderId);
        if (!plan.effectiveLeaderId) return;
        if (plan.toUnsync.length > 0 || plan.toSync.length > 0) {
          await executeSyncPlan(plan, 'Lead acoustic deck reassigned');
        } else {
          pushLog('success', 'MSD', 'Lead acoustic deck focused (active sync preserved)', {
            toast: true,
          });
        }
        selectPlayer(plan.effectiveLeaderId);
      } catch (err) {
        pushLog('error', 'MSD', `Lead deck reassignment failed: ${formatError(err)}`);
      }
    },
    [executeSyncPlan, pushLog, selectPlayer],
  );

  const groupAllRooms = useCallback(
    async (leaderId?: string) => {
      try {
        const plan = planGroupAll(playersRef.current, leaderId ?? activePlayerIdRef.current);
        if (!plan.effectiveLeaderId) return;
        await executeSyncPlan(plan, 'All decks linked (ship-wide acoustic sync)');
      } catch (err) {
        pushLog('error', 'MSD', `Ship-wide sync failed: ${formatError(err)}`);
      }
    },
    [executeSyncPlan, pushLog],
  );

  const ungroupAllRooms = useCallback(async () => {
    try {
      const plan = planUngroupAll(playersRef.current);
      if (plan.toUnsync.length === 0) return;
      await executeSyncPlan(plan, 'All deck sync groups isolated');
    } catch (err) {
      pushLog('error', 'MSD', `Isolate all decks failed: ${formatError(err)}`);
    }
  }, [executeSyncPlan, pushLog]);

  const setGroupMasterVolume = useCallback(
    async (baseVolumes: Record<string, number>, targetMasterVolume: number) => {
      try {
        // Exclude muted members from proportional group scaling so muted rooms stay muted
        const mutedIds = playersRef.current
          .filter((p) => p.muted)
          .map((p) => p.id);
        const nextMap = computeProportionalGroupVolumes(
          baseVolumes,
          targetMasterVolume,
          mutedIds,
        );
        const entries = Object.entries(nextMap);
        if (entries.length === 0) return;

        const nextByLower = new Map<string, number>(
          entries.map(([id, vol]) => [id.toLowerCase(), vol]),
        );

        setPlayers((prev) =>
          prev.map((p) => {
            const nextVol = nextByLower.get(p.id.toLowerCase());
            if (nextVol === undefined) return p;
            return { ...p, volume: nextVol, muted: nextVol > 0 ? false : p.muted };
          }),
        );

        // Optimistically keep active status.volume in sync with group master slider
        const curStatusPlayer = statusRef.current?.playerId.toLowerCase();
        if (curStatusPlayer) {
          const activeNextVol = nextByLower.get(curStatusPlayer);
          if (activeNextVol !== undefined) {
            setStatus((prev) =>
              prev
                ? {
                    ...prev,
                    volume: activeNextVol,
                    muted: activeNextVol > 0 ? false : prev.muted,
                  }
                : prev,
            );
          }
        }

        const activeApi = await getActiveApi();
        await Promise.all(entries.map(([id, vol]) => activeApi.setVolume(id, vol)));
      } catch (err) {
        pushLog('error', 'GAIN', `Group master gain failed: ${formatError(err)}`);
      }
    },
    [getActiveApi, pushLog],
  );

  const setGroupMute = useCallback(
    async (memberIds: string[], muted: boolean) => {
      try {
        const activeApi = await getActiveApi();
        await Promise.all(memberIds.map((id) => activeApi.setMute(id, muted)));
        await refreshAfterMutation(undefined, true);
      } catch (err) {
        pushLog('error', 'GAIN', `Group mute failed: ${formatError(err)}`);
      }
    },
    [getActiveApi, pushLog, refreshAfterMutation],
  );

  const saveRoomPreset = useCallback(
    (name: string, leaderId?: string, includeVolumes = true): RoomPreset | null => {
      const targetLeader = leaderId ?? activePlayerIdRef.current;
      if (!targetLeader) return null;
      const preset = captureRoomPreset(name, playersRef.current, targetLeader, {
        includeVolumes,
      });
      if (!preset) return null;

      updatePreferences({
        roomPresets: [preset, ...preferencesRef.current.roomPresets],
      });
      pushLog('success', 'PRESET', `Stored deck matrix preset "${preset.name}"`, { toast: true });
      return preset;
    },
    [pushLog, updatePreferences],
  );

  const applyRoomPreset = useCallback(
    async (presetId: string) => {
      const preset = preferencesRef.current.roomPresets.find((p) => p.id === presetId);
      if (!preset) return;
      try {
        const plan = planPresetSyncOperations(playersRef.current, preset);
        if (!plan.effectiveLeaderId) {
          pushLog('warn', 'PRESET', `No decks from preset "${preset.name}" are online`, {
            toast: true,
          });
          return;
        }
        await executeSyncPlan(plan, `Engaged deck preset "${preset.name}"`);
        if (preset.memberVolumes) {
          const onlineByLower = new Map<string, string>(
            playersRef.current
              .filter((p) => p.connected)
              .map((p) => [p.id.toLowerCase(), p.id]),
          );
          const volumeOps = Object.entries(preset.memberVolumes)
            .map(([id, vol]) => ({ canonicalId: onlineByLower.get(id.toLowerCase()), vol }))
            .filter(
              (entry): entry is { canonicalId: string; vol: number } =>
                entry.canonicalId !== undefined,
            );
          if (volumeOps.length > 0) {
            const activeApi = await getActiveApi();
            await Promise.all(
              volumeOps.map(({ canonicalId, vol }) => activeApi.setVolume(canonicalId, vol)),
            );
            await fetchServerAndPlayers(undefined, { skipStatusFetch: true });
          }
        }
        selectPlayer(plan.effectiveLeaderId);
      } catch (err) {
        pushLog('error', 'PRESET', `Deck preset recall failed: ${formatError(err)}`);
      }
    },
    [executeSyncPlan, fetchServerAndPlayers, getActiveApi, pushLog, selectPlayer],
  );

  const deleteRoomPreset = useCallback(
    (presetId: string) => {
      updatePreferences({
        roomPresets: preferencesRef.current.roomPresets.filter((p) => p.id !== presetId),
      });
      pushLog('info', 'PRESET', 'Deck preset purged', { toast: true });
    },
    [pushLog, updatePreferences],
  );

  // --------------------------------------------------------------------------
  // Queue Operations
  // --------------------------------------------------------------------------

  const jumpToQueueIndex = useCallback(
    async (index: number, playerId?: string) => {
      try {
        const target = resolveTargetPlayerId(playerId);
        const activeApi = await getActiveApi();
        await activeApi.jumpToQueueIndex(target, index);
        await refreshAfterMutation(target);
      } catch (err) {
        pushLog('error', 'QUEUE', `Engage track #${index + 1} failed: ${formatError(err)}`);
      }
    },
    [getActiveApi, pushLog, refreshAfterMutation, resolveTargetPlayerId],
  );

  const moveQueueItem = useCallback(
    async (fromIndex: number, toIndex: number, playerId?: string) => {
      try {
        const target = resolveTargetPlayerId(playerId);
        const activeApi = await getActiveApi();
        await activeApi.moveQueueItem(target, fromIndex, toIndex);
        await refreshAfterMutation(target);
      } catch (err) {
        pushLog('error', 'QUEUE', `Reorder queue failed: ${formatError(err)}`);
      }
    },
    [getActiveApi, pushLog, refreshAfterMutation, resolveTargetPlayerId],
  );

  const removeQueueIndex = useCallback(
    async (index: number, playerId?: string) => {
      try {
        const target = resolveTargetPlayerId(playerId);
        const activeApi = await getActiveApi();
        await activeApi.removeQueueIndex(target, index);
        await refreshAfterMutation(target);
      } catch (err) {
        pushLog('error', 'QUEUE', `Purge track failed: ${formatError(err)}`);
      }
    },
    [getActiveApi, pushLog, refreshAfterMutation, resolveTargetPlayerId],
  );

  const clearQueue = useCallback(
    async (playerId?: string) => {
      try {
        const target = resolveTargetPlayerId(playerId);
        const activeApi = await getActiveApi();
        await activeApi.clearQueue(target);
        pushLog('info', 'QUEUE', 'Active playback buffer cleared', { toast: true });
        await refreshAfterMutation(target);
      } catch (err) {
        pushLog('error', 'QUEUE', `Clear buffer failed: ${formatError(err)}`);
      }
    },
    [getActiveApi, pushLog, refreshAfterMutation, resolveTargetPlayerId],
  );

  const saveQueueAsPlaylist = useCallback(
    async (name: string, playerId?: string) => {
      try {
        const target = resolveTargetPlayerId(playerId);
        const activeApi = await getActiveApi();
        await activeApi.saveQueueAsPlaylist(target, name);
        pushLog('success', 'QUEUE', `Archived buffer as playlist "${name.trim()}"`, {
          toast: true,
        });
      } catch (err) {
        pushLog('error', 'QUEUE', `Archive playlist failed: ${formatError(err)}`);
      }
    },
    [getActiveApi, pushLog, resolveTargetPlayerId],
  );

  const loadQueueSlice = useCallback(
    async (start: number, limit = 100, playerId?: string) => {
      const target = resolveTargetPlayerId(playerId);
      const activeApi = await getActiveApi();
      return activeApi.getQueueSlice(target, start, limit);
    },
    [getActiveApi, resolveTargetPlayerId],
  );

  // --------------------------------------------------------------------------
  // Archive, Favorites & XMLBrowser Actions
  // --------------------------------------------------------------------------

  const getAlbums = useCallback(
    async (options?: AlbumQueryOptions) => (await getActiveApi()).getAlbums(options),
    [getActiveApi],
  );
  const getAlbumTracks = useCallback(
    async (albumId: string) => (await getActiveApi()).getAlbumTracks(albumId),
    [getActiveApi],
  );
  const getArtists = useCallback(
    async (start?: number, limit?: number, search?: string) =>
      (await getActiveApi()).getArtists(start, limit, search),
    [getActiveApi],
  );
  const getGenres = useCallback(
    async (start?: number, limit?: number) => (await getActiveApi()).getGenres(start, limit),
    [getActiveApi],
  );
  const getPlaylists = useCallback(
    async (start?: number, limit?: number) => (await getActiveApi()).getPlaylists(start, limit),
    [getActiveApi],
  );
  const getPlaylistTracks = useCallback(
    async (playlistId: string) => (await getActiveApi()).getPlaylistTracks(playlistId),
    [getActiveApi],
  );
  const getFavorites = useCallback(
    async (itemId?: string) => (await getActiveApi()).getFavorites(itemId),
    [getActiveApi],
  );
  const getMusicFolder = useCallback(
    async (folderId?: string) => (await getActiveApi()).getMusicFolder(folderId),
    [getActiveApi],
  );
  const searchLibrary = useCallback(
    async (term: string, limit?: number) => (await getActiveApi()).search(term, limit),
    [getActiveApi],
  );

  const isFavoriteUrl = useCallback(
    (url?: string): boolean => {
      const norm = normalizeFavUrl(url);
      return Boolean(norm) && favoriteUrls.has(norm);
    },
    [favoriteUrls],
  );

  const addFavorite = useCallback(
    async (url: string, title: string, options?: { type?: string; icon?: string }) => {
      try {
        const activeApi = await getActiveApi();
        await activeApi.addFavorite(url, title, options);
        pushLog('success', 'PRESET', `Stored favorite "${title}"`, { toast: true });
        await refreshFavorites();
      } catch (err) {
        pushLog('error', 'PRESET', `Add favorite failed: ${formatError(err)}`);
      }
    },
    [getActiveApi, pushLog, refreshFavorites],
  );

  const deleteFavorite = useCallback(
    async (itemId: string) => {
      try {
        const activeApi = await getActiveApi();
        await activeApi.deleteFavorite(itemId);
        pushLog('info', 'PRESET', 'Removed from LMS favorites', { toast: true });
        await refreshFavorites();
      } catch (err) {
        pushLog('error', 'PRESET', `Remove favorite failed: ${formatError(err)}`);
      }
    },
    [getActiveApi, pushLog, refreshFavorites],
  );

  const toggleFavorite = useCallback(
    async (item: {
      url?: string;
      title: string;
      type?: string;
      icon?: string;
    }): Promise<boolean> => {
      const norm = normalizeFavUrl(item.url);
      if (!norm || !item.url) {
        pushLog('warn', 'PRESET', 'Item has no playable URL to store as favorite', {
          toast: true,
        });
        return false;
      }
      const existingId = favoriteIdByUrlRef.current.get(norm);
      if (existingId) {
        await deleteFavorite(existingId);
        return false;
      }
      await addFavorite(item.url, item.title, { type: item.type, icon: item.icon });
      return true;
    },
    [addFavorite, deleteFavorite, pushLog],
  );

  const queueAlbum = useCallback(
    async (albumId: string, cmd: QueueCommand = 'load', playerId?: string) => {
      try {
        const target = resolveTargetPlayerId(playerId);
        const activeApi = await getActiveApi();
        await activeApi.queueAlbum(target, albumId, cmd);
        pushLog(
          'success',
          'ARCHIVE',
          cmd === 'load'
            ? 'Album engaged on deck'
            : cmd === 'insert'
              ? 'Album queued next'
              : 'Album appended to buffer',
          { toast: true },
        );
        await refreshAfterMutation(target);
      } catch (err) {
        pushLog('error', 'ARCHIVE', `Album load failed: ${formatError(err)}`);
      }
    },
    [getActiveApi, pushLog, refreshAfterMutation, resolveTargetPlayerId],
  );

  const playAlbumFromTrack = useCallback(
    async (albumId: string, trackIndex: number, playerId?: string) => {
      try {
        const target = resolveTargetPlayerId(playerId);
        const activeApi = await getActiveApi();
        await activeApi.playAlbumFromTrack(target, albumId, trackIndex);
        pushLog('success', 'ARCHIVE', `Engaged album at track #${trackIndex + 1}`, {
          toast: true,
        });
        await refreshAfterMutation(target);
      } catch (err) {
        pushLog('error', 'ARCHIVE', `Album track engage failed: ${formatError(err)}`);
      }
    },
    [getActiveApi, pushLog, refreshAfterMutation, resolveTargetPlayerId],
  );

  const queueArtist = useCallback(
    async (artistId: string, cmd: QueueCommand = 'load', playerId?: string) => {
      try {
        const target = resolveTargetPlayerId(playerId);
        const activeApi = await getActiveApi();
        await activeApi.queueArtist(target, artistId, cmd);
        pushLog('success', 'ARCHIVE', 'Artist archive queued', { toast: true });
        await refreshAfterMutation(target);
      } catch (err) {
        pushLog('error', 'ARCHIVE', `Artist load failed: ${formatError(err)}`);
      }
    },
    [getActiveApi, pushLog, refreshAfterMutation, resolveTargetPlayerId],
  );

  const queueGenre = useCallback(
    async (genreId: string, cmd: QueueCommand = 'load', playerId?: string) => {
      try {
        const target = resolveTargetPlayerId(playerId);
        const activeApi = await getActiveApi();
        await activeApi.queueGenre(target, genreId, cmd);
        pushLog('success', 'ARCHIVE', 'Genre compilation queued', { toast: true });
        await refreshAfterMutation(target);
      } catch (err) {
        pushLog('error', 'ARCHIVE', `Genre load failed: ${formatError(err)}`);
      }
    },
    [getActiveApi, pushLog, refreshAfterMutation, resolveTargetPlayerId],
  );

  const queueTrack = useCallback(
    async (trackId: string, cmd: QueueCommand = 'load', playerId?: string) => {
      try {
        const target = resolveTargetPlayerId(playerId);
        const activeApi = await getActiveApi();
        await activeApi.queueTrack(target, trackId, cmd);
        pushLog(
          'success',
          'ARCHIVE',
          cmd === 'load'
            ? 'Track engaged on deck'
            : cmd === 'insert'
              ? 'Track queued next'
              : 'Track appended to buffer',
          { toast: true },
        );
        await refreshAfterMutation(target);
      } catch (err) {
        pushLog('error', 'ARCHIVE', `Track load failed: ${formatError(err)}`);
      }
    },
    [getActiveApi, pushLog, refreshAfterMutation, resolveTargetPlayerId],
  );

  const queuePlaylist = useCallback(
    async (playlistId: string, cmd: QueueCommand = 'load', playerId?: string) => {
      try {
        const target = resolveTargetPlayerId(playerId);
        const activeApi = await getActiveApi();
        await activeApi.queuePlaylist(target, playlistId, cmd);
        pushLog('success', 'ARCHIVE', 'Playlist loaded to deck', { toast: true });
        await refreshAfterMutation(target);
      } catch (err) {
        pushLog('error', 'ARCHIVE', `Playlist load failed: ${formatError(err)}`);
      }
    },
    [getActiveApi, pushLog, refreshAfterMutation, resolveTargetPlayerId],
  );

  const playPlaylistFromTrack = useCallback(
    async (playlistId: string, trackIndex: number, playerId?: string) => {
      try {
        const target = resolveTargetPlayerId(playerId);
        const activeApi = await getActiveApi();
        await activeApi.playPlaylistFromTrack(target, playlistId, trackIndex);
        pushLog('success', 'ARCHIVE', `Engaged playlist at track #${trackIndex + 1}`, {
          toast: true,
        });
        await refreshAfterMutation(target);
      } catch (err) {
        pushLog('error', 'ARCHIVE', `Playlist track engage failed: ${formatError(err)}`);
      }
    },
    [getActiveApi, pushLog, refreshAfterMutation, resolveTargetPlayerId],
  );

  const playFavorite = useCallback(
    async (favoriteId: string, cmd: QueueCommand = 'load', playerId?: string) => {
      try {
        const target = resolveTargetPlayerId(playerId);
        const activeApi = await getActiveApi();
        await activeApi.playFavorite(target, favoriteId, cmd);
        pushLog('success', 'PRESET', 'Favorite engaged on deck', { toast: true });
        await refreshAfterMutation(target);
      } catch (err) {
        pushLog('error', 'PRESET', `Favorite engage failed: ${formatError(err)}`);
      }
    },
    [getActiveApi, pushLog, refreshAfterMutation, resolveTargetPlayerId],
  );

  const playFolderItem = useCallback(
    async (item: MusicFolderItem, cmd: QueueCommand = 'load', playerId?: string) => {
      try {
        const target = resolveTargetPlayerId(playerId);
        const activeApi = await getActiveApi();
        await activeApi.playFolderItem(target, item, cmd);
        pushLog('success', 'ARCHIVE', `Engaged "${item.name}"`, { toast: true });
        await refreshAfterMutation(target);
      } catch (err) {
        pushLog('error', 'ARCHIVE', `Directory load failed: ${formatError(err)}`);
      }
    },
    [getActiveApi, pushLog, refreshAfterMutation, resolveTargetPlayerId],
  );

  const getAppsAndRadios = useCallback(
    async (playerId?: string) =>
      (await getActiveApi()).getAppsAndRadios(playerId ?? activePlayerIdRef.current ?? ''),
    [getActiveApi],
  );

  const browseXmlBrowser = useCallback(
    async (cmd: string, options?: XmlBrowserBrowseOptions) =>
      (await getActiveApi()).browseXmlBrowser(cmd, {
        ...options,
        playerId: options?.playerId ?? activePlayerIdRef.current ?? '',
      }),
    [getActiveApi],
  );

  const executeXmlBrowserAction = useCallback(
    async (
      item: XmlBrowserItem,
      action: XmlBrowserActionKind,
      searchTerm?: string,
      playerId?: string,
    ): Promise<XmlBrowserPage | void> => {
      try {
        const target = playerId ?? activePlayerIdRef.current ?? '';
        // Guard 0-player playback cleanly — never send "" with a false green toast
        if (action !== 'go' && !target) {
          const msg = 'No active LMS deck selected — select a player before starting playback';
          pushLog('warn', 'SUBSPACE', msg, { toast: true });
          throw new Error(msg);
        }
        const activeApi = await getActiveApi();
        const maybePage = await activeApi.executeXmlBrowserAction(
          target,
          item,
          action,
          searchTerm,
        );
        if (action !== 'go') {
          pushLog('success', 'SUBSPACE', `${action.toUpperCase()}: ${item.name}`, { toast: true });
          await refreshAfterMutation(target);
        }
        return maybePage;
      } catch (err) {
        if (
          !(
            err instanceof Error &&
            err.message.includes('No active LMS deck selected')
          )
        ) {
          pushLog('error', 'SUBSPACE', `Subspace relay action failed: ${formatError(err)}`);
        }
        throw err;
      }
    },
    [getActiveApi, pushLog, refreshAfterMutation],
  );

  // --------------------------------------------------------------------------
  // Mainframe Diagnostics Utilities: Rescan & Live CLI Console
  // --------------------------------------------------------------------------

  const triggerRescan = useCallback(
    async (mode: 'rescan' | 'wipecache' = 'rescan') => {
      try {
        const activeApi = await getActiveApi();
        await activeApi.triggerRescan(mode);
        isScanningRef.current = true;
        // Reschedule serverPollTimerRef immediately at fast scanning cadence (2.5s)
        rescheduleServerPollRef.current();
        pushLog(
          'warn',
          'DIAGNOSTICS',
          mode === 'wipecache'
            ? 'Full archive wipe & rebuild initiated'
            : 'Incremental archive rescan initiated',
          { toast: true },
        );
        setTimeout(() => {
          void fetchServerAndPlayers(undefined, { skipStatusFetch: true }).catch(() => {});
        }, 400);
      } catch (err) {
        pushLog('error', 'DIAGNOSTICS', `Archive rescan failed: ${formatError(err)}`);
      }
    },
    [fetchServerAndPlayers, getActiveApi, pushLog],
  );

  const abortRescan = useCallback(async () => {
    try {
      const activeApi = await getActiveApi();
      await activeApi.abortRescan();
      pushLog('info', 'DIAGNOSTICS', 'Archive rescan aborted', { toast: true });
      await fetchServerAndPlayers(undefined, { skipStatusFetch: true });
    } catch (err) {
      pushLog('error', 'DIAGNOSTICS', `Abort rescan failed: ${formatError(err)}`);
    }
  }, [fetchServerAndPlayers, getActiveApi, pushLog]);

  const executeCli = useCallback(
    async (rawInput: string): Promise<CliHistoryEntry> => {
      const trimmed = rawInput.trim();
      const startedAt = Date.now();
      const id = `cli-${startedAt}-${Math.random().toString(36).slice(2, 6)}`;

      if (trimmed) {
        setCliCommandHistory((prev) => {
          const next = [trimmed, ...prev.filter((c) => c !== trimmed)].slice(
            0,
            MAX_CLI_CMD_HISTORY,
          );
          saveCliCommandHistory(next);
          return next;
        });
      }

      try {
        const activeApi = await getActiveApi();
        const res = await activeApi.executeRawCli(rawInput, {
          activePlayerId: activePlayerIdRef.current,
          knownPlayerIds: playersRef.current.map((p) => p.id),
        });
        if (res.warning) {
          pushLog('warn', 'CLI', res.warning, { toast: true });
        }
        const entry: CliHistoryEntry = {
          id,
          timestamp: Date.now(),
          rawInput,
          playerId: res.playerId,
          command: res.command,
          ok: true,
          result: res.result,
          ...(res.warning ? { warning: res.warning } : {}),
          durationMs: res.durationMs,
        };
        setCliHistory((prev) => [...prev.slice(-(MAX_CLI_HISTORY - 1)), entry]);

        const cmdVerb = String(res.command[0] ?? '').toLowerCase();
        const needsServerRefresh = CLI_SERVER_REFRESH_VERBS.has(cmdVerb);
        if (cmdVerb === 'rescan' || cmdVerb === 'wipecache') {
          isScanningRef.current = true;
          rescheduleServerPollRef.current();
        }
        void refreshAfterMutation(res.playerId || undefined, needsServerRefresh);
        return entry;
      } catch (err) {
        const entry: CliHistoryEntry = {
          id,
          timestamp: Date.now(),
          rawInput,
          playerId: activePlayerIdRef.current ?? '',
          command: [],
          ok: false,
          error: formatError(err),
          durationMs: Math.max(0, Date.now() - startedAt),
        };
        setCliHistory((prev) => [...prev.slice(-(MAX_CLI_HISTORY - 1)), entry]);
        return entry;
      }
    },
    [getActiveApi, pushLog, refreshAfterMutation],
  );

  const clearCliHistory = useCallback(() => {
    setCliHistory([]);
  }, []);

  // --------------------------------------------------------------------------
  // Context Value Memo (ZERO 4 Hz dependencies!)
  // --------------------------------------------------------------------------

  const value = useMemo<LmsContextValue>(
    () => ({
      connectionStatus,
      connectionError,
      isDemoMode,
      reconnectAttempt,
      nextRetryAt,
      serverStatus,
      rescanProgress,
      enableDemoMode,
      disableDemoMode,
      retryConnection,
      refreshNow,

      players,
      syncGroups,
      activePlayerId: activePlayer?.id ?? activePlayerId,
      activePlayer,
      activeGroup,
      selectPlayer,
      syncRoomToLeader,
      unsyncRoom,
      toggleRoomSync,
      switchGroupLeader,
      groupAllRooms,
      ungroupAllRooms,
      setGroupMasterVolume,
      setGroupMute,
      saveRoomPreset,
      applyRoomPreset,
      deleteRoomPreset,
      renamePlayer,

      status,
      getElapsedTime,
      playbackControl,
      seek,
      setVolume,
      adjustVolume,
      setMute,
      setPower,
      setShuffle,
      cycleShuffle,
      setRepeat,
      cycleRepeat,
      setSleepTimer,
      getPlayerAudioPrefs,
      setPlayerAudioPrefs,

      jumpToQueueIndex,
      moveQueueItem,
      removeQueueIndex,
      clearQueue,
      saveQueueAsPlaylist,
      loadQueueSlice,

      getAlbums,
      getAlbumTracks,
      getArtists,
      getGenres,
      getPlaylists,
      getPlaylistTracks,
      getFavorites,
      favoriteUrls,
      isFavoriteUrl,
      refreshFavorites,
      addFavorite,
      deleteFavorite,
      toggleFavorite,
      getMusicFolder,
      searchLibrary,
      queueAlbum,
      playAlbumFromTrack,
      queueArtist,
      queueGenre,
      queueTrack,
      queuePlaylist,
      playPlaylistFromTrack,
      playFavorite,
      playFolderItem,
      getAppsAndRadios,
      browseXmlBrowser,
      executeXmlBrowserAction,

      triggerRescan,
      abortRescan,
      cliHistory,
      cliCommandHistory,
      executeCli,
      clearCliHistory,

      preferences,
      updatePreferences,
      triggerChirp,
      screensaverActive,
      engageScreensaver,
      dismissScreensaver,
      wallDocked,
      setWallDocked,
      toggleWallDocked,
      setBootOverlayActive,
      toasts,
      statusLogs,
      pushLog,
      dismissToast,
      clearStatusLogs,

      api,
    }),
    [
      connectionStatus,
      connectionError,
      isDemoMode,
      reconnectAttempt,
      nextRetryAt,
      serverStatus,
      rescanProgress,
      enableDemoMode,
      disableDemoMode,
      retryConnection,
      refreshNow,
      players,
      syncGroups,
      activePlayer,
      activePlayerId,
      activeGroup,
      selectPlayer,
      syncRoomToLeader,
      unsyncRoom,
      toggleRoomSync,
      switchGroupLeader,
      groupAllRooms,
      ungroupAllRooms,
      setGroupMasterVolume,
      setGroupMute,
      saveRoomPreset,
      applyRoomPreset,
      deleteRoomPreset,
      renamePlayer,
      status,
      getElapsedTime,
      playbackControl,
      seek,
      setVolume,
      adjustVolume,
      setMute,
      setPower,
      setShuffle,
      cycleShuffle,
      setRepeat,
      cycleRepeat,
      setSleepTimer,
      getPlayerAudioPrefs,
      setPlayerAudioPrefs,
      jumpToQueueIndex,
      moveQueueItem,
      removeQueueIndex,
      clearQueue,
      saveQueueAsPlaylist,
      loadQueueSlice,
      getAlbums,
      getAlbumTracks,
      getArtists,
      getGenres,
      getPlaylists,
      getPlaylistTracks,
      getFavorites,
      favoriteUrls,
      isFavoriteUrl,
      refreshFavorites,
      addFavorite,
      deleteFavorite,
      toggleFavorite,
      getMusicFolder,
      searchLibrary,
      queueAlbum,
      playAlbumFromTrack,
      queueArtist,
      queueGenre,
      queueTrack,
      queuePlaylist,
      playPlaylistFromTrack,
      playFavorite,
      playFolderItem,
      getAppsAndRadios,
      browseXmlBrowser,
      executeXmlBrowserAction,
      triggerRescan,
      abortRescan,
      cliHistory,
      cliCommandHistory,
      executeCli,
      clearCliHistory,
      preferences,
      updatePreferences,
      triggerChirp,
      screensaverActive,
      engageScreensaver,
      dismissScreensaver,
      wallDocked,
      setWallDocked,
      toggleWallDocked,
      setBootOverlayActive,
      toasts,
      statusLogs,
      pushLog,
      dismissToast,
      clearStatusLogs,
      api,
    ],
  );

  return (
    <LmsContext.Provider value={value}>
      <PlaybackClockProvider elapsedTime={elapsedTime}>
        {children}
      </PlaybackClockProvider>
    </LmsContext.Provider>
  );
};

export function useLms(): LmsContextValue {
  const ctx = useContext(LmsContext);
  if (!ctx) {
    throw new Error('useLms() must be used inside <LmsProvider>');
  }
  return ctx;
}
