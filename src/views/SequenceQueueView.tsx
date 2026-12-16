import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  Crosshair,
  Play,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import { ConfirmDialog } from '@/components/deck/ConfirmDialog';
import { formatDuration } from '@/lms/seekInterpolation';
import type { Track } from '@/lms/types';
import { useLms } from '@/state';

const SLICE_SIZE = 100;

export const SequenceQueueView: React.FC = () => {
  const {
    status,
    activePlayer,
    jumpToQueueIndex,
    moveQueueItem,
    removeQueueIndex,
    clearQueue,
    saveQueueAsPlaylist,
    loadQueueSlice,
    pushLog,
    triggerChirp,
  } = useLms();

  const [manualSlice, setManualSlice] = useState<{
    start: number;
    tracks: Track[];
  } | null>(null);
  const [sliceLoading, setSliceLoading] = useState<boolean>(false);
  const [isMutating, setIsMutating] = useState<boolean>(false);
  const [playlistName, setPlaylistName] = useState<string>('');
  const [confirmPurgeOpen, setConfirmPurgeOpen] = useState<boolean>(false);
  const sliceSeqRef = useRef<number>(0);

  // Reset manual slice whenever active player changes
  useEffect(() => {
    sliceSeqRef.current += 1;
    setManualSlice(null);
  }, [activePlayer?.id]);

  const totalTracks = status?.playlistTracks ?? 0;
  const currentIndex = status?.playlistCurIndex ?? -1;
  const activeStart = manualSlice ? manualSlice.start : (status?.queueWindowStart ?? 0);
  const displayedTracks = manualSlice ? manualSlice.tracks : (status?.queue ?? []);
  const rangeEnd = Math.min(totalTracks, activeStart + displayedTracks.length);

  // Auto-clamp stale manual slice if the queue shrank below the viewed window
  useEffect(() => {
    if (!manualSlice) return;
    if (totalTracks <= 0 || totalTracks <= SLICE_SIZE) {
      setManualSlice(null);
      return;
    }
    if (manualSlice.start >= totalTracks) {
      const clampedStart = Math.max(0, Math.floor((totalTracks - 1) / SLICE_SIZE) * SLICE_SIZE);
      const seq = ++sliceSeqRef.current;
      setSliceLoading(true);
      void loadQueueSlice(clampedStart, SLICE_SIZE)
        .then((tracks) => {
          if (seq === sliceSeqRef.current) {
            setManualSlice({ start: clampedStart, tracks });
          }
        })
        .catch(() => {
          if (seq === sliceSeqRef.current) {
            setManualSlice(null);
          }
        })
        .finally(() => {
          if (seq === sliceSeqRef.current) {
            setSliceLoading(false);
          }
        });
    }
  }, [totalTracks, manualSlice, loadQueueSlice]);

  const handleLoadSlice = async (targetStart: number) => {
    const clampedStart = Math.max(0, Math.min(Math.max(0, totalTracks - 1), targetStart));
    const seq = ++sliceSeqRef.current;
    triggerChirp('nav');
    setSliceLoading(true);
    try {
      const tracks = await loadQueueSlice(clampedStart, SLICE_SIZE);
      if (seq === sliceSeqRef.current) {
        setManualSlice({ start: clampedStart, tracks });
      }
    } catch (err) {
      pushLog(
        'error',
        'QUEUE',
        `Failed loading sequence slice: ${err instanceof Error ? err.message : String(err)}`,
      );
    } finally {
      if (seq === sliceSeqRef.current) {
        setSliceLoading(false);
      }
    }
  };

  const handleCenterActive = () => {
    sliceSeqRef.current += 1;
    triggerChirp('nav');
    setManualSlice(null);
  };

  const handleSavePlaylist = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = playlistName.trim();
    if (!cleaned || isMutating) return;
    triggerChirp('confirm');
    setIsMutating(true);
    try {
      await saveQueueAsPlaylist(cleaned);
      setPlaylistName('');
    } finally {
      setIsMutating(false);
    }
  };

  // Serialized mutation lock prevents rapid clicks from shifting/deleting wrong indices
  const handleQueueMutation = async (fn: () => Promise<void>) => {
    if (isMutating) return;
    setIsMutating(true);
    try {
      await fn();
      if (manualSlice) {
        const seq = ++sliceSeqRef.current;
        const refreshed = await loadQueueSlice(manualSlice.start, SLICE_SIZE);
        if (seq === sliceSeqRef.current) {
          if (refreshed.length === 0 && manualSlice.start > 0) {
            setManualSlice(null);
          } else {
            setManualSlice({ start: manualSlice.start, tracks: refreshed });
          }
        }
      }
    } catch (err) {
      pushLog(
        'error',
        'QUEUE',
        `Sequence update failed: ${err instanceof Error ? err.message : String(err)}`,
      );
    } finally {
      setIsMutating(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      {/* Sequence Header & Controls */}
      <section aria-label="Playback Sequence Controls" className="lcars-panel p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="lcars-badge lcars-badge-lavender">47-05</span>
              <h1 className="lcars-display text-lg font-bold uppercase tracking-[0.12em] text-[var(--lcars-lavender)]">
                ACTIVE PLAYBACK SEQUENCE
              </h1>
              <span className="lcars-mono text-xs text-[var(--lcars-gold)]">
                {totalTracks} TRACKS · {activePlayer?.name ?? 'NO DECK'}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-[var(--lcars-text-muted)]">
              {totalTracks > 0
                ? `Displaying window #${activeStart + 1}–#${rangeEnd} of ${totalTracks}${
                    manualSlice ? ' (manual slice)' : ' (centered on active track)'
                  }.`
                : 'Playback sequence buffer is empty.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              disabled={sliceLoading || isMutating || activeStart <= 0}
              onClick={() => void handleLoadSlice(Math.max(0, activeStart - SLICE_SIZE))}
              className="lcars-pill lcars-pill-outline inline-flex min-h-[34px] items-center gap-1 px-3 text-xs font-bold"
            >
              <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>PREV SLICE</span>
            </button>

            <button
              type="button"
              disabled={sliceLoading || isMutating || totalTracks === 0}
              onClick={handleCenterActive}
              className={`lcars-pill inline-flex min-h-[34px] items-center gap-1 px-3 text-xs font-bold ${
                !manualSlice ? 'lcars-pill-cyan' : 'lcars-pill-outline'
              }`}
            >
              <Crosshair className="h-3.5 w-3.5" aria-hidden="true" />
              <span>CENTER ACTIVE</span>
            </button>

            <button
              type="button"
              disabled={sliceLoading || isMutating || activeStart + SLICE_SIZE >= totalTracks}
              onClick={() => void handleLoadSlice(activeStart + SLICE_SIZE)}
              className="lcars-pill lcars-pill-outline inline-flex min-h-[34px] items-center gap-1 px-3 text-xs font-bold"
            >
              <span>NEXT SLICE</span>
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>

            <button
              type="button"
              disabled={totalTracks === 0 || isMutating}
              onClick={() => {
                triggerChirp('tap');
                setConfirmPurgeOpen(true);
              }}
              className="lcars-pill lcars-pill-red inline-flex min-h-[34px] items-center gap-1.5 px-3.5 text-xs font-bold tracking-[0.06em]"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>PURGE SEQUENCE</span>
            </button>
          </div>
        </div>

        {/* Save Sequence as Playlist */}
        <form
          onSubmit={(e) => void handleSavePlaylist(e)}
          className="mt-3 flex flex-wrap items-center gap-2 border-t border-[var(--lcars-border)] pt-3"
        >
          <input
            type="text"
            aria-label="Save sequence as playlist name"
            value={playlistName}
            onChange={(e) => setPlaylistName(e.target.value)}
            placeholder="Archive active sequence as playlist..."
            className="lcars-input min-w-[200px] flex-1 rounded-full px-3.5 py-1.5 text-xs"
          />
          <button
            type="submit"
            disabled={!playlistName.trim() || totalTracks === 0 || isMutating}
            className="lcars-pill lcars-pill-gold inline-flex min-h-[34px] items-center gap-1.5 px-4 text-xs font-bold tracking-[0.08em]"
          >
            <Save className="h-3.5 w-3.5" aria-hidden="true" />
            <span>SAVE AS PLAYLIST</span>
          </button>
        </form>
      </section>

      {/* Queue List */}
      <section aria-label="Queued Tracks List" className="lcars-panel lcars-panel-bracket p-3 sm:p-4">
        {sliceLoading ? (
          <p className="lcars-mono py-8 text-center text-xs uppercase tracking-[0.2em] text-[var(--lcars-cyan)]">
            LOADING SEQUENCE SLICE...
          </p>
        ) : displayedTracks.length === 0 ? (
          <div className="py-10 text-center">
            <p className="lcars-display text-lg font-bold uppercase tracking-[0.1em] text-[var(--lcars-peach)]">
              SEQUENCE BUFFER EMPTY
            </p>
            <p className="mt-1 text-xs text-[var(--lcars-text-muted)]">
              Load an album, playlist, or subspace stream from 47-03 Library or 47-02 Comms to populate this deck.
            </p>
          </div>
        ) : (
          <ol className="flex flex-col gap-1.5">
            {displayedTracks.map((track, idx) => {
              const absIndex = track.playlistIndex ?? activeStart + idx;
              const isCurrent = absIndex === currentIndex;

              return (
                <li
                  key={`${track.id}-${absIndex}`}
                  className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 transition-colors ${
                    isCurrent
                      ? 'border-[var(--lcars-cyan)] bg-[#0b1a2a]'
                      : 'border-[var(--lcars-border)] bg-[#05080f] hover:border-[var(--lcars-gold)]/70'
                  }`}
                >
                  <button
                    type="button"
                    disabled={isMutating}
                    onClick={() => {
                      triggerChirp('engage');
                      void jumpToQueueIndex(absIndex);
                    }}
                    className="flex min-w-0 flex-1 items-center gap-3 text-left"
                  >
                    <span
                      className={`lcars-mono w-9 shrink-0 text-xs font-bold ${
                        isCurrent ? 'text-[var(--lcars-cyan)]' : 'text-[var(--lcars-peach)]'
                      }`}
                    >
                      #{absIndex + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        {isCurrent && (
                          <span className="lcars-badge lcars-badge-cyan shrink-0">NOW</span>
                        )}
                        <p
                          className={`truncate text-sm font-semibold ${
                            isCurrent ? 'text-[var(--lcars-cyan)]' : 'text-[var(--lcars-text)]'
                          }`}
                        >
                          {track.title}
                        </p>
                      </div>
                      <p className="truncate text-xs text-[var(--lcars-text-muted)]">
                        {track.artist}
                        {track.album ? ` · ${track.album}` : ''}
                      </p>
                    </div>
                  </button>

                  <div className="flex shrink-0 items-center gap-1">
                    {track.telemetry.codec !== '---' && (
                      <span className="lcars-badge lcars-badge-gold hidden sm:inline-flex">
                        {track.telemetry.codec}
                      </span>
                    )}
                    <span className="lcars-mono mr-1 text-xs text-[var(--lcars-text-muted)]">
                      {track.duration > 0 ? formatDuration(track.duration) : 'LIVE'}
                    </span>

                    <button
                      type="button"
                      disabled={isMutating}
                      aria-label={`Play ${track.title}`}
                      onClick={() => {
                        triggerChirp('engage');
                        void jumpToQueueIndex(absIndex);
                      }}
                      className="lcars-pill lcars-pill-gold inline-flex min-h-[28px] min-w-[28px] items-center justify-center px-2"
                    >
                      <Play className="h-3 w-3" aria-hidden="true" />
                    </button>

                    <button
                      type="button"
                      disabled={isMutating || absIndex <= 0}
                      aria-label={`Move ${track.title} up`}
                      onClick={() => {
                        triggerChirp('tap');
                        void handleQueueMutation(() => moveQueueItem(absIndex, absIndex - 1));
                      }}
                      className="lcars-pill lcars-pill-outline inline-flex min-h-[28px] min-w-[28px] items-center justify-center px-2"
                    >
                      <ArrowUp className="h-3 w-3" aria-hidden="true" />
                    </button>

                    <button
                      type="button"
                      disabled={isMutating || absIndex >= totalTracks - 1}
                      aria-label={`Move ${track.title} down`}
                      onClick={() => {
                        triggerChirp('tap');
                        void handleQueueMutation(() => moveQueueItem(absIndex, absIndex + 1));
                      }}
                      className="lcars-pill lcars-pill-outline inline-flex min-h-[28px] min-w-[28px] items-center justify-center px-2"
                    >
                      <ArrowDown className="h-3 w-3" aria-hidden="true" />
                    </button>

                    <button
                      type="button"
                      disabled={isMutating}
                      aria-label={`Remove ${track.title} from sequence`}
                      onClick={() => {
                        triggerChirp('tap');
                        void handleQueueMutation(() => removeQueueIndex(absIndex));
                      }}
                      className="lcars-pill lcars-pill-red inline-flex min-h-[28px] min-w-[28px] items-center justify-center px-2"
                    >
                      <X className="h-3 w-3" aria-hidden="true" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </section>

      <ConfirmDialog
        open={confirmPurgeOpen}
        title="PURGE ACTIVE SEQUENCE BUFFER?"
        code="LCARS 47-05 // DESTRUCTIVE ACTION"
        description={`This will clear all ${totalTracks} queued tracks from ${
          activePlayer?.name ?? 'the active deck'
        } and halt current playback.`}
        confirmLabel="PURGE SEQUENCE"
        cancelLabel="RETAIN BUFFER"
        destructive
        onConfirm={() => {
          setConfirmPurgeOpen(false);
          setManualSlice(null);
          void handleQueueMutation(() => clearQueue());
        }}
        onCancel={() => setConfirmPurgeOpen(false)}
      />
    </div>
  );
};
