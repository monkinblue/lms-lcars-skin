import React from 'react';
import {
  ArrowUpRight,
  Disc3,
  ListMusic,
  Play,
  Radio,
  SlidersHorizontal,
  Star,
  Waves,
} from 'lucide-react';
import {
  LcarsArtwork,
  WarpCoreConduit,
  WarpSpectrumCanvas,
} from '@/components/lcars';
import { formatDuration } from '@/lms/seekInterpolation';
import type { LcarsVisualizerMode } from '@/lms/types';
import { useLms, usePlaybackClock } from '@/state';

export type DeckSectionId = 'bridge' | 'archive' | 'routing' | 'sequence' | 'ops';

export interface ArchiveJumpTarget {
  kind: 'artist' | 'album';
  id?: string;
  name: string;
  artistName?: string;
  nonce: number;
}

export interface BridgeDeckViewProps {
  isSeeking: boolean;
  suspendCanvas?: boolean;
  onNavigate: (section: DeckSectionId) => void;
  onJumpToArchive?: (target: ArchiveJumpTarget) => void;
}

const VIZ_MODES: Array<{ id: LcarsVisualizerMode; label: string }> = [
  { id: 'hybrid', label: 'HYBRID' },
  { id: 'spectrum', label: 'BARS' },
  { id: 'waveform', label: 'WAVE' },
];

/**
 * Isolated 4 Hz timecode pill so `BridgeDeckView` itself never re-renders 4x/sec.
 */
const BridgeTimecodeBadge: React.FC<{ duration: number; isLive: boolean }> = ({
  duration,
  isLive,
}) => {
  const elapsedTime = usePlaybackClock();
  return (
    <span className="lcars-mono text-xs font-semibold text-[var(--lcars-gold)]">
      {formatDuration(elapsedTime)} / {isLive || duration <= 0 ? 'LIVE' : formatDuration(duration)}
    </span>
  );
};

export const BridgeDeckView: React.FC<BridgeDeckViewProps> = ({
  isSeeking,
  suspendCanvas = false,
  onNavigate,
  onJumpToArchive,
}) => {
  const {
    status,
    activePlayer,
    activeGroup,
    players,
    preferences,
    updatePreferences,
    jumpToQueueIndex,
    selectPlayer,
    isFavoriteUrl,
    toggleFavorite,
    triggerChirp,
  } = useLms();

  const currentTrack = status?.currentTrack ?? null;
  const mode = status?.mode ?? activePlayer?.mode ?? 'stop';
  const duration = status?.duration ?? currentTrack?.duration ?? 0;
  const volume = status?.volume ?? activePlayer?.volume ?? 0;
  const muted = Boolean(status?.muted ?? activePlayer?.muted);

  const telemetry = currentTrack?.telemetry;
  const isFavorited = isFavoriteUrl(currentTrack?.url);

  const sourceLabel = currentTrack?.remote
    ? currentTrack.remoteTitle || 'SUBSPACE STREAM'
    : currentTrack
      ? 'LOCAL ARCHIVE'
      : 'STANDBY';
  const syncBusLabel = activeGroup?.isGroup
    ? `${activeGroup.members.length} DECKS LINKED`
    : 'ISOLATED';
  const statusLabel =
    mode === 'play'
      ? telemetry?.isLiveStream
        ? 'LIVE STREAM'
        : 'ENGAGED'
      : mode === 'pause'
        ? 'PAUSED'
        : 'STANDBY';

  const telemetryCells = [
    {
      label: 'CODEC',
      value: telemetry?.codec ?? '---',
      accent: 'text-[var(--lcars-gold)]',
      bar: 'bg-[var(--lcars-gold)]',
    },
    {
      label: 'BITRATE',
      value: telemetry?.bitrateLabel ?? '---',
      accent: 'text-[var(--lcars-peach)]',
      bar: 'bg-[var(--lcars-peach)]',
    },
    {
      label: 'SAMPLE RATE',
      value: telemetry?.sampleRateLabel ?? '---',
      accent: 'text-[var(--lcars-cyan)]',
      bar: 'bg-[var(--lcars-cyan)]',
    },
    {
      label: 'BIT DEPTH',
      value: telemetry?.bitDepthLabel ?? '---',
      accent: 'text-[var(--lcars-lavender)]',
      bar: 'bg-[var(--lcars-lavender)]',
    },
    {
      label: 'SOURCE',
      value: sourceLabel,
      accent: 'text-[var(--lcars-text)]',
      bar: 'bg-[var(--lcars-periwinkle)]',
    },
    {
      label: 'DECK UNIT',
      value: activePlayer?.name ?? 'UNASSIGNED',
      accent: 'text-[var(--lcars-gold)]',
      bar: 'bg-[var(--lcars-orange)]',
    },
    {
      label: 'SYNC BUS',
      value: syncBusLabel,
      accent: activeGroup?.isGroup ? 'text-[var(--lcars-cyan)]' : 'text-[var(--lcars-text-muted)]',
      bar: activeGroup?.isGroup ? 'bg-[var(--lcars-cyan)]' : 'bg-[var(--lcars-border)]',
    },
    {
      label: 'STATUS',
      value: statusLabel,
      accent:
        mode === 'play'
          ? 'text-[var(--lcars-cyan)]'
          : mode === 'pause'
            ? 'text-[var(--lcars-gold)]'
            : 'text-[var(--lcars-text-muted)]',
      bar:
        mode === 'play'
          ? 'bg-[var(--lcars-cyan)]'
          : mode === 'pause'
            ? 'bg-[var(--lcars-gold)]'
            : 'bg-[var(--lcars-border)]',
    },
  ];

  // Up-Next 5-track jump sequence from current queue window
  const queue = status?.queue ?? [];
  const curIdx = status?.playlistCurIndex ?? 0;
  const windowStart = status?.queueWindowStart ?? 0;
  const upcomingTracks = queue
    .map((track, i) => ({
      track,
      absoluteIndex: track.playlistIndex ?? windowStart + i,
    }))
    .filter((entry) => entry.absoluteIndex > curIdx)
    .slice(0, 5);

  const artworkBadge = telemetry?.isHiRes
    ? 'HI-RES'
    : telemetry?.isLossless
      ? telemetry.codec
      : telemetry?.isLiveStream
        ? 'LIVE'
        : undefined;

  return (
    <div className="flex flex-col gap-4">
      {/* Main Bridge Hero Bay + Warp Core Conduit */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_96px]">
        <div className="flex min-w-0 flex-col gap-4">
          {/* Hero Now Playing Panel */}
          <section
            aria-label="Now Playing Primary Console"
            className="lcars-panel lcars-panel-bracket p-4 sm:p-5"
          >
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--lcars-border)] pb-2">
              <div className="flex items-center gap-2">
                <span className="lcars-badge lcars-badge-gold">47-01</span>
                <h2 className="lcars-display text-sm font-bold uppercase tracking-[0.14em] text-[var(--lcars-peach)]">
                  MAIN BRIDGE AUDIO CONSOLE
                </h2>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                {currentTrack && (
                  <BridgeTimecodeBadge
                    duration={duration}
                    isLive={Boolean(telemetry?.isLiveStream)}
                  />
                )}
                <span className="lcars-mono text-xs text-[var(--lcars-cyan)]">
                  {telemetry?.summary ?? 'STANDBY // AWAITING SIGNAL'}
                </span>
                {currentTrack?.url && (
                  <button
                    type="button"
                    aria-pressed={isFavorited}
                    aria-label={
                      isFavorited
                        ? `Remove ${currentTrack.title} from LMS favorites`
                        : `Save ${currentTrack.title} to LMS favorites`
                    }
                    onClick={() => {
                      triggerChirp('confirm');
                      void toggleFavorite({
                        url: currentTrack.url,
                        title: currentTrack.artist
                          ? `${currentTrack.title} — ${currentTrack.artist}`
                          : currentTrack.title,
                        type: 'audio',
                        icon: currentTrack.artworkUrl,
                      });
                    }}
                    className={`lcars-pill inline-flex min-h-[28px] items-center gap-1 px-2.5 text-[11px] font-bold tracking-[0.06em] ${
                      isFavorited ? 'lcars-pill-gold' : 'lcars-pill-outline'
                    }`}
                  >
                    <Star
                      className={`h-3.5 w-3.5 ${isFavorited ? 'fill-current' : ''}`}
                      aria-hidden="true"
                    />
                    <span>{isFavorited ? 'FAV' : 'STAR'}</span>
                  </button>
                )}
              </div>
            </div>

            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:gap-5">
              {/* Hero Cover Art */}
              <div className="mx-auto w-44 shrink-0 sm:mx-0 sm:w-48 md:w-52">
                <LcarsArtwork
                  src={currentTrack?.artworkUrl}
                  alt={
                    currentTrack
                      ? `${currentTrack.title} album artwork`
                      : 'Starfleet LCARS Emblem'
                  }
                  badge={artworkBadge}
                  className="w-full"
                />
              </div>

              {/* Track Title & Actionable Artist/Album Metadata Plates */}
              <div className="flex min-w-0 flex-1 flex-col gap-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`lcars-badge ${
                      mode === 'play'
                        ? 'lcars-badge-cyan'
                        : mode === 'pause'
                          ? 'lcars-badge-gold'
                          : 'lcars-badge-lavender'
                    }`}
                  >
                    {statusLabel}
                  </span>
                  {currentTrack?.year && (
                    <span className="lcars-badge lcars-badge-lavender">
                      YEAR {currentTrack.year}
                    </span>
                  )}
                  {currentTrack?.genre && (
                    <span className="lcars-badge lcars-badge-gold">
                      {currentTrack.genre}
                    </span>
                  )}
                  {status && status.playlistTracks > 0 && (
                    <span className="lcars-mono text-xs text-[var(--lcars-text-muted)]">
                      SEQ {status.playlistCurIndex + 1} / {status.playlistTracks}
                    </span>
                  )}
                </div>

                <h1 className="lcars-display break-words text-2xl font-bold uppercase leading-tight tracking-[0.04em] text-[var(--lcars-text)] sm:text-3xl lg:text-4xl">
                  {currentTrack?.title ?? 'BRIDGE AUDIO STANDBY'}
                </h1>

                <div className="flex flex-col items-start gap-1">
                  {currentTrack?.artist && onJumpToArchive && !currentTrack.remote ? (
                    <button
                      type="button"
                      onClick={() => {
                        triggerChirp('nav');
                        onJumpToArchive({
                          kind: 'artist',
                          id: currentTrack.artistId,
                          name: currentTrack.artist,
                          nonce: Date.now(),
                        });
                      }}
                      title={`Browse ${currentTrack.artist} in Starfleet Archive`}
                      className="group inline-flex max-w-full cursor-pointer items-center gap-1 text-left text-base font-semibold text-[var(--lcars-gold)] hover:underline sm:text-lg"
                    >
                      <span className="truncate">{currentTrack.artist}</span>
                      <ArrowUpRight
                        className="h-4 w-4 shrink-0 opacity-70 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:opacity-100"
                        aria-hidden="true"
                      />
                    </button>
                  ) : (
                    <p className="max-w-full truncate text-base font-semibold text-[var(--lcars-gold)] sm:text-lg">
                      {currentTrack?.artist ?? 'No active acoustic feed loaded'}
                    </p>
                  )}

                  {currentTrack?.album && onJumpToArchive && !currentTrack.remote ? (
                    <button
                      type="button"
                      onClick={() => {
                        triggerChirp('nav');
                        onJumpToArchive({
                          kind: 'album',
                          id: currentTrack.albumId,
                          name: currentTrack.album,
                          artistName: currentTrack.artist,
                          nonce: Date.now(),
                        });
                      }}
                      title={`Open album "${currentTrack.album}" in Starfleet Archive`}
                      className="group inline-flex max-w-full cursor-pointer items-center gap-1 text-left text-sm text-[var(--lcars-peach)] hover:underline"
                    >
                      <span className="truncate">{currentTrack.album}</span>
                      <ArrowUpRight
                        className="h-3.5 w-3.5 shrink-0 opacity-70 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:opacity-100"
                        aria-hidden="true"
                      />
                    </button>
                  ) : (
                    <p className="max-w-full truncate text-sm text-[var(--lcars-peach)]">
                      {currentTrack?.album ??
                        'Open 47-02 Archive or Subspace Apps to engage playback'}
                    </p>
                  )}
                </div>

                {/* 8-Capsule Signal Telemetry Matrix */}
                <div
                  aria-label="Signal Telemetry Matrix"
                  className="mt-1 grid grid-cols-2 gap-2 sm:grid-cols-4"
                >
                  {telemetryCells.map((cell) => (
                    <div
                      key={cell.label}
                      className="flex min-w-0 items-stretch overflow-hidden rounded-xl border border-[var(--lcars-border)] bg-[#04060b]"
                    >
                      <span aria-hidden="true" className={`w-1.5 shrink-0 ${cell.bar}`} />
                      <div className="min-w-0 flex-1 px-2.5 py-1.5">
                        <p className="lcars-mono text-[10px] uppercase tracking-[0.12em] text-[var(--lcars-text-muted)]">
                          {cell.label}
                        </p>
                        <p
                          className={`lcars-mono truncate text-xs font-semibold uppercase ${cell.accent}`}
                          title={cell.value}
                        >
                          {cell.value}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </section>

          {/* Full-Width Warp Spectrum Analyzer */}
          <section
            aria-label="Subspace Audio Spectrum Analyzer"
            className="lcars-panel p-3.5 sm:p-4"
          >
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Waves className="h-4 w-4 text-[var(--lcars-cyan)]" aria-hidden="true" />
                <h2 className="lcars-display text-sm font-bold uppercase tracking-[0.12em] text-[var(--lcars-cyan)]">
                  SUBSPACE HARMONIC ANALYZER
                </h2>
              </div>
              <div className="flex items-center gap-1.5" role="group" aria-label="Visualizer mode">
                {VIZ_MODES.map((opt) => {
                  const active = preferences.visualizerMode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => {
                        triggerChirp('tap');
                        updatePreferences({ visualizerMode: opt.id });
                      }}
                      className={`lcars-pill min-h-[28px] px-3 text-[11px] font-bold tracking-[0.08em] ${
                        active ? 'lcars-pill-cyan' : 'lcars-pill-outline'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <WarpSpectrumCanvas
              mode={mode}
              duration={duration}
              volume={volume}
              muted={muted}
              trackId={currentTrack?.id}
              sampleRate={currentTrack?.sampleRate}
              bitrate={currentTrack?.bitrate}
              codec={telemetry?.codec}
              theme={preferences.theme}
              visualizerMode={preferences.visualizerMode}
              motionEffects={preferences.motionEffects}
              suspended={suspendCanvas}
              variant="deck"
              className="h-40 w-full rounded-xl sm:h-48"
            />
          </section>
        </div>

        {/* Dilithium Warp Core Plasma Conduit (Vertical on xl, Horizontal on < xl) */}
        <aside
          aria-label="Dilithium Warp Core Acoustic Conduit"
          className="lcars-panel flex flex-col items-center justify-between gap-2 p-3"
        >
          <p className="lcars-mono text-center text-[10px] uppercase tracking-[0.16em] text-[var(--lcars-cyan)]">
            WARP CORE
          </p>
          <div className="hidden w-full flex-1 xl:flex">
            <WarpCoreConduit
              mode={mode}
              volume={volume}
              muted={muted}
              isSeeking={isSeeking}
              theme={preferences.theme}
              motionEffects={preferences.motionEffects && !suspendCanvas}
              orientation="vertical"
              className="h-full min-h-[280px] w-full"
            />
          </div>
          <div className="w-full xl:hidden">
            <WarpCoreConduit
              mode={mode}
              volume={volume}
              muted={muted}
              isSeeking={isSeeking}
              theme={preferences.theme}
              motionEffects={preferences.motionEffects && !suspendCanvas}
              orientation="horizontal"
              className="h-12 w-full"
            />
          </div>
          <p className="lcars-mono text-[10px] uppercase tracking-[0.12em] text-[var(--lcars-gold)]">
            {muted ? 'DAMPED' : `${volume}% PWR`}
          </p>
        </aside>
      </div>

      {/* Bottom Row: Up-Next Jump Sequence + Active Deck Routing Strip */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        {/* Up-Next 5-Track Sequence */}
        <section
          aria-label="Up Next Playback Sequence"
          className="lcars-panel lcars-panel-bracket p-4"
        >
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ListMusic className="h-4 w-4 text-[var(--lcars-lavender)]" aria-hidden="true" />
              <h2 className="lcars-display text-sm font-bold uppercase tracking-[0.12em] text-[var(--lcars-lavender)]">
                UP NEXT // SEQUENCE BUFFER
              </h2>
            </div>
            <button
              type="button"
              onClick={() => {
                triggerChirp('nav');
                onNavigate('sequence');
              }}
              className="lcars-pill lcars-pill-lavender min-h-[28px] px-3 text-[11px] font-bold tracking-[0.08em]"
            >
              FULL SEQUENCE ({status?.playlistTracks ?? 0})
            </button>
          </div>

          {upcomingTracks.length === 0 ? (
            <div className="flex flex-col items-start gap-2 rounded-xl border border-dashed border-[var(--lcars-border)] bg-[#04060b] p-4">
              <p className="text-xs text-[var(--lcars-text-muted)]">
                No queued tracks following current selection.
              </p>
              <button
                type="button"
                onClick={() => {
                  triggerChirp('nav');
                  onNavigate('archive');
                }}
                className="lcars-pill lcars-pill-peach min-h-[32px] px-3.5 text-xs font-bold tracking-[0.08em]"
              >
                <Disc3 className="mr-1.5 inline h-3.5 w-3.5" aria-hidden="true" />
                BROWSE STARFLEET ARCHIVE
              </button>
            </div>
          ) : (
            <ol className="flex flex-col gap-1.5">
              {upcomingTracks.map(({ track, absoluteIndex }) => (
                <li key={`${track.id}-${absoluteIndex}`}>
                  <button
                    type="button"
                    onClick={() => {
                      triggerChirp('engage');
                      void jumpToQueueIndex(absoluteIndex);
                    }}
                    className="group flex w-full min-w-0 items-center justify-between gap-2.5 rounded-xl border border-[var(--lcars-border)] bg-[#05080f] px-3 py-2 text-left transition-colors hover:border-[var(--lcars-gold)] hover:bg-[#0d1422]"
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-2.5">
                      <span className="lcars-mono w-7 shrink-0 text-xs font-semibold text-[var(--lcars-peach)]">
                        #{absoluteIndex + 1}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-semibold text-[var(--lcars-text)] group-hover:text-[var(--lcars-gold)]">
                          {track.title}
                        </p>
                        <p className="truncate text-[11px] text-[var(--lcars-text-muted)]">
                          {track.artist}
                          {track.album ? ` · ${track.album}` : ''}
                        </p>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <span className="lcars-mono text-[11px] text-[var(--lcars-text-muted)]">
                        {track.duration > 0 ? formatDuration(track.duration) : 'LIVE'}
                      </span>
                      <span
                        aria-hidden="true"
                        className="flex h-6 w-6 items-center justify-center rounded-full bg-[var(--lcars-gold)]/15 text-[var(--lcars-gold)] group-hover:bg-[var(--lcars-gold)] group-hover:text-[var(--lcars-ink)]"
                      >
                        <Play className="h-3 w-3" />
                      </span>
                    </div>
                  </button>
                </li>
              ))}
            </ol>
          )}
        </section>

        {/* Active Deck Routing Quick Strip */}
        <section
          aria-label="Active Deck Acoustic Routing"
          className="lcars-panel lcars-panel-bracket flex flex-col justify-between gap-3 p-4"
        >
          <div>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Radio className="h-4 w-4 text-[var(--lcars-peach)]" aria-hidden="true" />
                <h2 className="lcars-display text-sm font-bold uppercase tracking-[0.12em] text-[var(--lcars-peach)]">
                  DECK ACOUSTIC ROUTING
                </h2>
              </div>
              <button
                type="button"
                onClick={() => {
                  triggerChirp('nav');
                  onNavigate('routing');
                }}
                className="lcars-pill lcars-pill-peach min-h-[28px] px-3 text-[11px] font-bold tracking-[0.08em]"
              >
                <SlidersHorizontal className="mr-1 inline h-3 w-3" aria-hidden="true" />
                OPEN MSD ROUTING
              </button>
            </div>

            {players.length === 0 ? (
              <p className="text-xs text-[var(--lcars-text-muted)]">
                No LMS decks detected on subspace bus.
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-1">
                {players.map((deck) => {
                  const isActive = deck.id.toLowerCase() === activePlayer?.id.toLowerCase();
                  const inActiveGroup = Boolean(
                    activeGroup?.isGroup &&
                      activeGroup.members.some(
                        (m) => m.id.toLowerCase() === deck.id.toLowerCase(),
                      ),
                  );
                  return (
                    <button
                      key={deck.id}
                      type="button"
                      onClick={() => {
                        triggerChirp('tap');
                        selectPlayer(deck.id);
                      }}
                      className={`flex w-full min-w-0 items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left transition-colors ${
                        isActive
                          ? 'border-[var(--lcars-cyan)] bg-[#0b1927]'
                          : 'border-[var(--lcars-border)] bg-[#05080f] hover:border-[var(--lcars-peach)]/70'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span
                            aria-hidden="true"
                            className={`h-2 w-2 shrink-0 rounded-full ${
                              deck.isPlaying
                                ? 'bg-[var(--lcars-cyan)]'
                                : deck.connected
                                  ? 'bg-[var(--lcars-gold)]'
                                  : 'bg-[var(--lcars-red)]'
                            }`}
                          />
                          <p className="truncate text-xs font-semibold text-[var(--lcars-text)]">
                            {deck.name}
                          </p>
                        </div>
                        <p className="lcars-mono mt-0.5 truncate text-[10px] text-[var(--lcars-text-muted)]">
                          {deck.modelName || deck.model}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        {inActiveGroup && (
                          <span className="lcars-badge lcars-badge-cyan">SYNC</span>
                        )}
                        {isActive && (
                          <span className="lcars-badge lcars-badge-gold">ACTIVE</span>
                        )}
                        <span className="lcars-mono text-xs font-semibold text-[var(--lcars-gold)]">
                          {deck.muted ? 'MUTE' : `${deck.volume}%`}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
