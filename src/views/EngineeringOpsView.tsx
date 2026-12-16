import React, { useEffect, useState } from 'react';
import {
  Activity,
  Check,
  Database,
  Edit3,
  Moon,
  Power,
  RefreshCw,
  Sliders,
  Terminal,
  Trash2,
  XCircle,
} from 'lucide-react';
import { ConfirmDialog } from '@/components/deck/ConfirmDialog';
import { formatLibraryDuration } from '@/lms/seekInterpolation';
import type { PlayerAudioPrefs } from '@/lms/types';
import { useLms, useSleepCountdown } from '@/state';

const SLEEP_PRESETS_MIN = [15, 30, 45, 60, 90];

const CLI_MACROS = [
  { label: 'SERVERSTATUS', cmd: 'serverstatus 0 10' },
  { label: 'DECK STATUS', cmd: 'status - 10' },
  { label: 'PLAYERS', cmd: 'players 0 10' },
  { label: 'RESCAN', cmd: 'rescanprogress' },
  { label: 'VOLUME ?', cmd: 'mixer volume ?' },
  { label: 'SYNC ?', cmd: 'sync ?' },
];

export const EngineeringOpsView: React.FC = () => {
  const {
    serverStatus,
    rescanProgress,
    players,
    activePlayer,
    status,
    triggerRescan,
    abortRescan,
    setSleepTimer,
    setPower,
    renamePlayer,
    getPlayerAudioPrefs,
    setPlayerAudioPrefs,
    cliHistory,
    cliCommandHistory,
    executeCli,
    clearCliHistory,
    statusLogs,
    clearStatusLogs,
    pushLog,
    triggerChirp,
  } = useLms();

  const [confirmWipeOpen, setConfirmWipeOpen] = useState<boolean>(false);
  const [customSleepMin, setCustomSleepMin] = useState<string>('20');

  // Deck rename inline form state
  const [renameDraft, setRenameDraft] = useState<string>('');
  const [renaming, setRenaming] = useState<boolean>(false);

  // CLI Console state (uses persistent cliCommandHistory from LmsContext!)
  const [cliInput, setCliInput] = useState<string>('');
  const [cliRunning, setCliRunning] = useState<boolean>(false);
  const [historyCursor, setHistoryCursor] = useState<number>(-1);

  // Active Deck Audio Matrix prefs (all 5 LMS playerpref controls)
  const [audioPrefs, setAudioPrefs] = useState<PlayerAudioPrefs | null>(null);
  const [audioPrefsSaving, setAudioPrefsSaving] = useState<boolean>(false);

  const activePlayerId = activePlayer?.id ?? null;
  const activePlayerName = activePlayer?.name ?? '';

  useEffect(() => {
    setRenameDraft(activePlayerName);
  }, [activePlayerId, activePlayerName]);

  // Depend ONLY on activePlayerId (primitive string) — prevents 5-RPC spam on every 10s poll!
  useEffect(() => {
    if (!activePlayerId) {
      setAudioPrefs(null);
      return;
    }
    let cancelled = false;
    void getPlayerAudioPrefs(activePlayerId)
      .then((prefs) => {
        if (!cancelled) setAudioPrefs(prefs);
      })
      .catch(() => {
        if (!cancelled) setAudioPrefs(null);
      });
    return () => {
      cancelled = true;
    };
  }, [activePlayerId, getPlayerAudioPrefs]);

  const stats = serverStatus?.libraryStats;
  const isScanning = Boolean(rescanProgress?.rescanning || stats?.scanning);
  const sleep = useSleepCountdown(status?.sleepRemainingSec, status?.updatedAt);

  const runCliCommand = async (raw: string) => {
    const trimmed = raw.trim();
    if (!trimmed || cliRunning) return;
    triggerChirp('tap');
    setCliRunning(true);
    setHistoryCursor(-1);
    setCliInput('');
    try {
      await executeCli(trimmed);
    } finally {
      setCliRunning(false);
    }
  };

  const handleCliKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowUp') {
      if (cliCommandHistory.length === 0) return;
      e.preventDefault();
      const nextIdx = Math.min(cliCommandHistory.length - 1, historyCursor + 1);
      setHistoryCursor(nextIdx);
      setCliInput(cliCommandHistory[nextIdx] ?? '');
    } else if (e.key === 'ArrowDown') {
      if (cliCommandHistory.length === 0) return;
      e.preventDefault();
      const nextIdx = historyCursor - 1;
      if (nextIdx < 0) {
        setHistoryCursor(-1);
        setCliInput('');
      } else {
        setHistoryCursor(nextIdx);
        setCliInput(cliCommandHistory[nextIdx] ?? '');
      }
    }
  };

  const handleUpdateAudioPrefs = async (patch: Partial<PlayerAudioPrefs>) => {
    if (!activePlayerId || audioPrefsSaving) return;
    triggerChirp('confirm');
    setAudioPrefsSaving(true);
    try {
      const updated = await setPlayerAudioPrefs(patch, activePlayerId);
      setAudioPrefs(updated);
    } catch (err) {
      pushLog(
        'error',
        'AUDIO',
        `Deck audio matrix update failed: ${err instanceof Error ? err.message : String(err)}`,
      );
    } finally {
      setAudioPrefsSaving(false);
    }
  };

  const handleRenameSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = renameDraft.trim();
    if (!activePlayerId || !cleaned || cleaned === activePlayerName || renaming) return;
    triggerChirp('confirm');
    setRenaming(true);
    try {
      await renamePlayer(activePlayerId, cleaned);
    } finally {
      setRenaming(false);
    }
  };

  const resolveCliTargetLabel = (playerId: string): string => {
    if (!playerId) return 'SERVER';
    const found = players.find((p) => p.id.toLowerCase() === playerId.toLowerCase());
    return found ? found.name.split('//')[0]?.trim() || found.name : playerId;
  };

  return (
    <div className="flex flex-col gap-4">
      {/* Header Banner */}
      <section aria-label="Engineering Operations Overview" className="lcars-panel p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="lcars-badge lcars-badge-gold">47-06</span>
              <h1 className="lcars-display text-lg font-bold uppercase tracking-[0.12em] text-[var(--lcars-gold)]">
                ENGINEERING OPERATIONS &amp; DIRECT LCARS CLI
              </h1>
            </div>
            <p className="lcars-mono mt-1 text-xs text-[var(--lcars-text-muted)]">
              MAINFRAME: {serverStatus?.serverName ?? 'LYRION MUSIC SERVER'}{' '}
              {serverStatus?.serverVersion ? `v${serverStatus.serverVersion}` : ''}{' '}
              {serverStatus?.ip ? `// ${serverStatus.ip}:${serverStatus.httpPort ?? 9000}` : ''}
            </p>
          </div>
        </div>
      </section>

      {/* Top Grid: Archive Rescan + Auto-Standby Sleep, Power, Rename & 5-Control Audio Matrix */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Library Index & Subspace Rescan */}
        <section
          aria-label="Library Index and Subspace Rescan"
          className="lcars-panel lcars-panel-bracket flex flex-col gap-3.5 p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Database className="h-4 w-4 text-[var(--lcars-peach)]" aria-hidden="true" />
              <h2 className="lcars-display text-sm font-bold uppercase tracking-[0.12em] text-[var(--lcars-peach)]">
                ARCHIVE INDEX &amp; SUBSPACE RESCAN
              </h2>
            </div>
            <span
              className={`lcars-badge ${
                isScanning ? 'lcars-badge-gold' : 'lcars-badge-cyan'
              }`}
            >
              {isScanning ? 'SCANNING' : 'INDEX READY'}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {[
              { label: 'TRACKS', val: stats ? stats.totalTracks.toLocaleString() : '---' },
              { label: 'ALBUMS', val: stats ? stats.totalAlbums.toLocaleString() : '---' },
              { label: 'ARTISTS', val: stats ? stats.totalArtists.toLocaleString() : '---' },
              { label: 'GENRES', val: stats ? stats.totalGenres.toLocaleString() : '---' },
              {
                label: 'RUNTIME',
                val: stats ? formatLibraryDuration(stats.totalDuration) : '---',
              },
              {
                label: 'DECKS',
                val: String(serverStatus?.players.length ?? 0),
              },
            ].map((cell) => (
              <div
                key={cell.label}
                className="rounded-xl border border-[var(--lcars-border)] bg-[#05080f] px-3 py-2"
              >
                <p className="lcars-mono text-[10px] uppercase tracking-[0.14em] text-[var(--lcars-text-muted)]">
                  {cell.label}
                </p>
                <p className="lcars-mono mt-0.5 text-sm font-bold text-[var(--lcars-gold)]">
                  {cell.val}
                </p>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={isScanning}
              onClick={() => {
                triggerChirp('confirm');
                void triggerRescan('rescan');
              }}
              className="lcars-pill lcars-pill-cyan inline-flex min-h-[34px] items-center gap-1.5 px-4 text-xs font-bold tracking-[0.06em]"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>INCREMENTAL SCAN</span>
            </button>

            <button
              type="button"
              disabled={isScanning}
              onClick={() => {
                triggerChirp('tap');
                setConfirmWipeOpen(true);
              }}
              className="lcars-pill lcars-pill-red inline-flex min-h-[34px] items-center gap-1.5 px-4 text-xs font-bold tracking-[0.06em]"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>WIPE &amp; FULL RESCAN</span>
            </button>

            {isScanning && (
              <button
                type="button"
                onClick={() => {
                  triggerChirp('alert');
                  void abortRescan();
                }}
                className="lcars-pill lcars-pill-gold inline-flex min-h-[34px] items-center gap-1.5 px-4 text-xs font-bold tracking-[0.06em]"
              >
                <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                <span>ABORT SCAN</span>
              </button>
            )}
          </div>

          {/* Live Rescan Progress LCARS Bars */}
          {rescanProgress && (rescanProgress.rescanning || rescanProgress.steps.length > 0) && (
            <div className="flex flex-col gap-2 rounded-2xl border border-[var(--lcars-gold)]/50 bg-[#080d16] p-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="lcars-mono font-bold text-[var(--lcars-gold)]">
                  <Activity className="mr-1 inline h-3.5 w-3.5" aria-hidden="true" />
                  {rescanProgress.activeStep ?? 'ARCHIVE SCANNER'}
                </span>
                <span className="lcars-mono text-[var(--lcars-cyan)]">
                  {rescanProgress.percent !== undefined
                    ? `${Math.round(rescanProgress.percent)}%`
                    : ''}
                  {rescanProgress.totalTime ? ` · ${rescanProgress.totalTime}` : ''}
                </span>
              </div>

              {rescanProgress.steps.map((step, i) => {
                const pct = Math.max(0, Math.min(100, Math.round(step.progress)));
                return (
                  <div key={`${step.name}-${i}`} className="flex flex-col gap-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="lcars-mono truncate text-[var(--lcars-text)]">
                        {step.name}
                      </span>
                      <span className="lcars-mono text-[var(--lcars-peach)]">
                        {step.done !== undefined && step.total !== undefined
                          ? `${step.done}/${step.total} (${pct}%)`
                          : `${pct}%`}
                      </span>
                    </div>
                    <div
                      role="progressbar"
                      aria-label={step.name}
                      aria-valuenow={pct}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      className="h-2.5 w-full overflow-hidden rounded-full bg-[#141c2c]"
                    >
                      <div
                        className="h-full rounded-full bg-[var(--lcars-gold)] transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Auto-Standby Sleep Timer, Power Relay, Rename & 5-Control Deck Audio Matrix */}
        <section
          aria-label="Sleep Timer, Deck Power Relay and Audio Matrix"
          className="lcars-panel lcars-panel-bracket flex flex-col gap-3.5 p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Moon className="h-4 w-4 text-[var(--lcars-lavender)]" aria-hidden="true" />
              <h2 className="lcars-display text-sm font-bold uppercase tracking-[0.12em] text-[var(--lcars-lavender)]">
                AUTO-STANDBY CHRONO &amp; POWER RELAY
              </h2>
            </div>
            <span
              className={`lcars-badge ${
                sleep.isFinalMinute
                  ? 'lcars-badge-gold lcars-sleep-pulse'
                  : sleep.isActive
                    ? 'lcars-badge-lavender'
                    : 'lcars-badge-gold'
              }`}
            >
              SLEEP: {sleep.isActive ? sleep.tMinusLabel : 'OFF'}
            </span>
          </div>

          {/* Power Relay + Inline Deck Rename */}
          <div className="flex flex-col gap-2.5 rounded-xl border border-[var(--lcars-border)] bg-[#05080f] px-3.5 py-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="lcars-mono text-[10px] uppercase tracking-[0.14em] text-[var(--lcars-text-muted)]">
                  ACTIVE DECK POWER RELAY
                </p>
                <p className="truncate text-sm font-semibold text-[var(--lcars-text)]">
                  {activePlayer?.name ?? 'NO DECK SELECTED'}
                </p>
              </div>
              <button
                type="button"
                disabled={!activePlayer}
                onClick={() => {
                  if (!activePlayer) return;
                  triggerChirp('confirm');
                  void setPower(!activePlayer.power, activePlayer.id);
                }}
                className={`lcars-pill inline-flex min-h-[34px] items-center gap-1.5 px-4 text-xs font-bold tracking-[0.08em] ${
                  activePlayer?.power ? 'lcars-pill-cyan' : 'lcars-pill-peach'
                }`}
              >
                <Power className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{activePlayer?.power ? 'POWER: ONLINE' : 'POWER: STANDBY'}</span>
              </button>
            </div>

            {activePlayer && (
              <form
                onSubmit={(e) => void handleRenameSubmit(e)}
                className="flex flex-wrap items-center gap-2 border-t border-[var(--lcars-border)]/70 pt-2.5"
              >
                <label
                  htmlFor="lcars-rename-deck"
                  className="lcars-mono flex items-center gap-1 text-[10px] uppercase tracking-[0.12em] text-[var(--lcars-text-muted)]"
                >
                  <Edit3 className="h-3 w-3 text-[var(--lcars-peach)]" aria-hidden="true" />
                  <span>DESIGNATION</span>
                </label>
                <input
                  id="lcars-rename-deck"
                  type="text"
                  value={renameDraft}
                  onChange={(e) => setRenameDraft(e.target.value)}
                  placeholder="Deck designation name..."
                  className="lcars-input min-w-[140px] flex-1 rounded-full px-3 py-1 text-xs"
                />
                <button
                  type="submit"
                  disabled={
                    renaming || !renameDraft.trim() || renameDraft.trim() === activePlayerName
                  }
                  className="lcars-pill lcars-pill-peach inline-flex min-h-[30px] items-center gap-1 px-3 text-[11px] font-bold"
                >
                  <Check className="h-3 w-3" aria-hidden="true" />
                  <span>{renaming ? 'SAVING...' : 'RENAME'}</span>
                </button>
              </form>
            )}
          </div>

          {/* Sleep Timer Presets + Custom */}
          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap gap-1.5">
              {SLEEP_PRESETS_MIN.map((min) => (
                <button
                  key={min}
                  type="button"
                  disabled={!activePlayer}
                  onClick={() => {
                    triggerChirp('confirm');
                    void setSleepTimer(min * 60);
                  }}
                  className="lcars-pill lcars-pill-lavender min-h-[32px] px-3.5 text-xs font-bold"
                >
                  {min}M
                </button>
              ))}
              <button
                type="button"
                disabled={!activePlayer || !sleep.isActive}
                onClick={() => {
                  triggerChirp('tap');
                  void setSleepTimer(0);
                }}
                className="lcars-pill lcars-pill-red min-h-[32px] px-3.5 text-xs font-bold"
              >
                CANCEL
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                const mins = Math.max(1, Math.min(480, Math.round(Number(customSleepMin))));
                if (!Number.isFinite(mins)) return;
                triggerChirp('confirm');
                void setSleepTimer(mins * 60);
              }}
              className="flex flex-wrap items-center gap-2"
            >
              <label htmlFor="lcars-custom-sleep" className="lcars-mono text-xs text-[var(--lcars-text-muted)]">
                CUSTOM (MIN):
              </label>
              <input
                id="lcars-custom-sleep"
                type="number"
                min={1}
                max={480}
                value={customSleepMin}
                onChange={(e) => setCustomSleepMin(e.target.value)}
                className="lcars-input w-24 rounded-full px-3 py-1 text-xs"
              />
              <button
                type="submit"
                disabled={!activePlayer}
                className="lcars-pill lcars-pill-gold min-h-[32px] px-4 text-xs font-bold"
              >
                ARM TIMER
              </button>
            </form>
          </div>

          {/* Full 5-Control Deck Audio Matrix Prefs */}
          {audioPrefs && activePlayer && (
            <div className="border-t border-[var(--lcars-border)] pt-3">
              <p className="lcars-display mb-2.5 flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.12em] text-[var(--lcars-cyan)]">
                <Sliders className="h-3.5 w-3.5" aria-hidden="true" />
                DECK AUDIO MATRIX ({activePlayer.name})
              </p>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <label className="flex flex-col gap-1 text-[11px]">
                  <span className="lcars-mono text-[var(--lcars-text-muted)]">REPLAYGAIN</span>
                  <select
                    disabled={audioPrefsSaving}
                    value={audioPrefs.replayGainMode}
                    onChange={(e) =>
                      void handleUpdateAudioPrefs({
                        replayGainMode: Number(e.target.value) as 0 | 1 | 2 | 3,
                      })
                    }
                    className="lcars-input min-h-[32px] rounded-xl px-2.5 text-xs"
                  >
                    <option value={0}>OFF</option>
                    <option value={1}>TRACK GAIN</option>
                    <option value={2}>ALBUM GAIN</option>
                    <option value={3}>SMART GAIN</option>
                  </select>
                </label>

                <label className="flex flex-col gap-1 text-[11px]">
                  <span className="lcars-mono text-[var(--lcars-text-muted)]">TRANSITION</span>
                  <select
                    disabled={audioPrefsSaving}
                    value={audioPrefs.transitionType}
                    onChange={(e) =>
                      void handleUpdateAudioPrefs({
                        transitionType: Number(e.target.value) as 0 | 1 | 2 | 3 | 4,
                      })
                    }
                    className="lcars-input min-h-[32px] rounded-xl px-2.5 text-xs"
                  >
                    <option value={0}>NONE</option>
                    <option value={1}>CROSSFADE</option>
                    <option value={2}>FADE IN</option>
                    <option value={3}>FADE OUT</option>
                    <option value={4}>FADE IN/OUT</option>
                  </select>
                </label>

                <div className="flex flex-col gap-1 rounded-xl border border-[var(--lcars-border)] bg-[#05080f] px-3 py-2 sm:col-span-2">
                  <div className="flex items-center justify-between text-[11px]">
                    <label
                      htmlFor="lcars-transition-duration"
                      className="lcars-mono text-[var(--lcars-text-muted)]"
                    >
                      TRANSITION DURATION
                    </label>
                    <span className="lcars-mono font-bold text-[var(--lcars-gold)]">
                      {audioPrefs.transitionDuration}S
                    </span>
                  </div>
                  <input
                    id="lcars-transition-duration"
                    type="range"
                    min={0}
                    max={30}
                    step={1}
                    disabled={audioPrefsSaving}
                    value={audioPrefs.transitionDuration}
                    style={
                      {
                        '--slider-progress': `${(audioPrefs.transitionDuration / 30) * 100}%`,
                      } as React.CSSProperties
                    }
                    onChange={(e) => {
                      const nextDur = Number(e.target.value);
                      setAudioPrefs((prev) =>
                        prev ? { ...prev, transitionDuration: nextDur } : prev,
                      );
                    }}
                    onPointerUp={(e) =>
                      void handleUpdateAudioPrefs({
                        transitionDuration: Number(e.currentTarget.value),
                      })
                    }
                    onKeyUp={(e) =>
                      void handleUpdateAudioPrefs({
                        transitionDuration: Number(e.currentTarget.value),
                      })
                    }
                    className="lcars-range w-full"
                  />
                </div>

                <button
                  type="button"
                  disabled={audioPrefsSaving}
                  aria-pressed={audioPrefs.syncVolume}
                  onClick={() =>
                    void handleUpdateAudioPrefs({ syncVolume: !audioPrefs.syncVolume })
                  }
                  className="flex items-center justify-between gap-2 rounded-xl border border-[var(--lcars-border)] bg-[#05080f] px-3 py-2 text-left hover:border-[var(--lcars-cyan)]/70"
                >
                  <div className="min-w-0">
                    <p className="lcars-mono text-[10px] text-[var(--lcars-text-muted)]">
                      SYNC VOLUME
                    </p>
                    <p className="text-xs font-semibold text-[var(--lcars-text)]">
                      {audioPrefs.syncVolume ? 'SYNCED GAIN' : 'INDEPENDENT'}
                    </p>
                  </div>
                  <span
                    className={`lcars-pill shrink-0 px-2.5 py-0.5 text-[10px] font-bold ${
                      audioPrefs.syncVolume ? 'lcars-pill-cyan' : 'lcars-pill-outline'
                    }`}
                  >
                    {audioPrefs.syncVolume ? 'ON' : 'OFF'}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={audioPrefsSaving}
                  aria-pressed={audioPrefs.digitalVolumeControl}
                  onClick={() =>
                    void handleUpdateAudioPrefs({
                      digitalVolumeControl: !audioPrefs.digitalVolumeControl,
                    })
                  }
                  className="flex items-center justify-between gap-2 rounded-xl border border-[var(--lcars-border)] bg-[#05080f] px-3 py-2 text-left hover:border-[var(--lcars-gold)]/70"
                >
                  <div className="min-w-0">
                    <p className="lcars-mono text-[10px] text-[var(--lcars-text-muted)]">
                      VOLUME OUTPUT
                    </p>
                    <p className="text-xs font-semibold text-[var(--lcars-text)]">
                      {audioPrefs.digitalVolumeControl ? 'DIGITAL ATTEN' : 'FIXED 100%'}
                    </p>
                  </div>
                  <span
                    className={`lcars-pill shrink-0 px-2.5 py-0.5 text-[10px] font-bold ${
                      audioPrefs.digitalVolumeControl ? 'lcars-pill-gold' : 'lcars-pill-outline'
                    }`}
                  >
                    {audioPrefs.digitalVolumeControl ? 'DIGITAL' : 'FIXED'}
                  </span>
                </button>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Live LCARS Direct Command Interface (LMS CLI / JSON-RPC Console) */}
      <section
        aria-label="LCARS Direct Command Interface"
        className="lcars-panel lcars-panel-bracket flex flex-col gap-3 p-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Terminal className="h-4 w-4 text-[var(--lcars-cyan)]" aria-hidden="true" />
            <h2 className="lcars-display text-sm font-bold uppercase tracking-[0.14em] text-[var(--lcars-cyan)]">
              LCARS DIRECT COMMAND INTERFACE // LMS JSON-RPC CLI
            </h2>
          </div>
          <button
            type="button"
            disabled={cliHistory.length === 0}
            onClick={() => {
              triggerChirp('tap');
              clearCliHistory();
            }}
            className="lcars-pill lcars-pill-outline min-h-[28px] px-3 text-[11px] font-bold"
          >
            CLEAR OUTPUT
          </button>
        </div>

        {/* Telemetry Macro Pills */}
        <div className="flex flex-wrap gap-1.5">
          {CLI_MACROS.map((macro) => (
            <button
              key={macro.cmd}
              type="button"
              onClick={() => void runCliCommand(macro.cmd)}
              className="lcars-pill lcars-pill-outline min-h-[28px] px-3 text-[11px] font-bold tracking-[0.06em]"
            >
              {macro.label}
            </button>
          ))}
        </div>

        {/* CLI Input Form */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void runCliCommand(cliInput);
          }}
          className="flex flex-wrap items-center gap-2"
        >
          <label htmlFor="lcars-cli-input" className="sr-only">
            LMS JSON-RPC CLI command
          </label>
          <input
            id="lcars-cli-input"
            type="text"
            value={cliInput}
            onChange={(e) => setCliInput(e.target.value)}
            onKeyDown={handleCliKeyDown}
            placeholder="Enter LMS CLI command (e.g. serverstatus 0 10, status - 5, mixer volume 50) — Up/Down for history"
            className="lcars-input lcars-mono min-w-[220px] flex-1 rounded-full px-4 py-2 text-xs"
          />
          <button
            type="submit"
            disabled={!cliInput.trim() || cliRunning}
            className="lcars-pill lcars-pill-cyan min-h-[38px] px-5 text-xs font-bold tracking-[0.1em]"
          >
            {cliRunning ? 'TRANSMITTING...' : 'EXECUTE'}
          </button>
        </form>

        {/* Formatted CLI Output Feed with Target Player & Warning Badges */}
        <div className="lcars-scroll max-h-80 overflow-y-auto rounded-2xl border border-[var(--lcars-border)] bg-[#030509] p-3">
          {cliHistory.length === 0 ? (
            <p className="lcars-mono text-xs text-[var(--lcars-text-muted)]">
              &gt; READY. Select a telemetry macro above or submit any LMS JSON-RPC command.
            </p>
          ) : (
            <div className="flex flex-col gap-3">
              {[...cliHistory].reverse().map((entry) => {
                const targetLabel = resolveCliTargetLabel(entry.playerId);
                return (
                  <div
                    key={entry.id}
                    className="rounded-xl border border-[var(--lcars-border)] bg-[#060a12] p-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--lcars-border)] pb-1.5">
                      <span className="lcars-mono break-all text-xs font-semibold text-[var(--lcars-gold)]">
                        &gt; {entry.rawInput}
                      </span>
                      <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                        <span
                          className={`lcars-badge ${
                            entry.playerId ? 'lcars-badge-lavender' : 'lcars-badge-gold'
                          }`}
                          title={entry.playerId ? `Target player: ${entry.playerId}` : 'Server-scoped command'}
                        >
                          {targetLabel}
                        </span>
                        <span
                          className={`lcars-badge ${
                            entry.ok ? 'lcars-badge-cyan' : 'lcars-badge-red'
                          }`}
                        >
                          {entry.ok ? 'OK' : 'ERR'}
                        </span>
                        <span className="lcars-mono text-[11px] text-[var(--lcars-text-muted)]">
                          {entry.durationMs}ms
                        </span>
                      </div>
                    </div>
                    {entry.warning && (
                      <p className="lcars-mono mt-1.5 rounded-lg border border-[var(--lcars-gold)]/50 bg-[#181206] px-2.5 py-1 text-[11px] text-[var(--lcars-gold)]">
                        WARN: {entry.warning}
                      </p>
                    )}
                    <pre className="lcars-mono mt-2 max-h-48 overflow-auto whitespace-pre-wrap break-words text-[11px] leading-relaxed text-[var(--lcars-text)]">
                      {entry.ok
                        ? JSON.stringify(entry.result, null, 2)
                        : entry.error ?? 'Unknown error'}
                    </pre>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* System Telemetry Log */}
      <section aria-label="System Telemetry Log" className="lcars-panel p-4">
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <h2 className="lcars-display text-sm font-bold uppercase tracking-[0.14em] text-[var(--lcars-peach)]">
            SYSTEM TELEMETRY LOG ({statusLogs.length})
          </h2>
          <button
            type="button"
            disabled={statusLogs.length === 0}
            onClick={() => {
              triggerChirp('tap');
              clearStatusLogs();
            }}
            className="lcars-pill lcars-pill-outline min-h-[28px] px-3 text-[11px] font-bold"
          >
            CLEAR LOG
          </button>
        </div>

        <div className="lcars-scroll max-h-56 overflow-y-auto rounded-xl border border-[var(--lcars-border)] bg-[#030509] p-2.5">
          {statusLogs.length === 0 ? (
            <p className="lcars-mono text-xs text-[var(--lcars-text-muted)]">
              No telemetry events recorded.
            </p>
          ) : (
            <ul className="flex flex-col gap-1">
              {[...statusLogs].reverse().map((log) => (
                <li
                  key={log.id}
                  className="lcars-mono flex flex-wrap items-baseline gap-2 border-b border-[var(--lcars-border)]/40 py-1 text-[11px] last:border-none"
                >
                  <span className="text-[var(--lcars-text-muted)]">
                    {new Date(log.timestamp).toLocaleTimeString([], { hour12: false })}
                  </span>
                  <span
                    className={`lcars-badge ${
                      log.level === 'error'
                        ? 'lcars-badge-red'
                        : log.level === 'warn'
                          ? 'lcars-badge-gold'
                          : log.level === 'success'
                            ? 'lcars-badge-cyan'
                            : 'lcars-badge-lavender'
                    }`}
                  >
                    {log.source}
                  </span>
                  <span className="min-w-0 flex-1 break-words text-[var(--lcars-text)]">
                    {log.message}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      <ConfirmDialog
        open={confirmWipeOpen}
        title="WIPE ARCHIVE CACHE & FULL RESCAN?"
        code="LCARS 47-06 // MAINFRAME REBUILD"
        description="This instructs Lyrion Music Server to erase its existing media index and perform a full archive scan from scratch. Large libraries may take several minutes."
        confirmLabel="INITIATE FULL WIPE"
        cancelLabel="ABORT"
        destructive
        onConfirm={() => {
          setConfirmWipeOpen(false);
          void triggerRescan('wipecache');
        }}
        onCancel={() => setConfirmWipeOpen(false)}
      />
    </div>
  );
};
