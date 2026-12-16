import React, { useEffect, useId, useRef, useState } from 'react';
import { Link2, Radio, SlidersHorizontal, Unlink, X } from 'lucide-react';
import { useLms } from '@/state';

export interface LcarsPlayerPickerDialogProps {
  open: boolean;
  onClose: () => void;
  onOpenRouting?: () => void;
}

/**
 * Native `<dialog>` LCARS Acoustic Deck Picker following Modern Web Guidance:
 * - Opened via `.showModal()` (top-layer, native Escape, native inert background,
 *   automatic focus return to the header trigger pill on close)
 * - Light-dismiss enabled declaratively via `closedby="any"` with a pointer
 *   bounding-box fallback for browsers lacking `HTMLDialogElement.prototype.closedBy`
 * - Named with `aria-labelledby` pointing to an `<h1>` heading
 * - Zero `role="dialog"`, `aria-modal`, custom focus traps, or body scroll hacks
 */
export const LcarsPlayerPickerDialog: React.FC<LcarsPlayerPickerDialogProps> = ({
  open,
  onClose,
  onOpenRouting,
}) => {
  const {
    players,
    syncGroups,
    activePlayer,
    activeGroup,
    selectPlayer,
    toggleRoomSync,
    unsyncRoom,
    triggerChirp,
  } = useLms();

  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const initialFocusRef = useRef<HTMLButtonElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const [busySyncId, setBusySyncId] = useState<string | null>(null);
  const titleId = useId();

  // Enable declarative light-dismiss (`closedby="any"`) + Safari pointer fallback
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    dialog.setAttribute('closedby', 'any');

    if (
      typeof HTMLDialogElement !== 'undefined' &&
      'closedBy' in HTMLDialogElement.prototype
    ) {
      return;
    }

    const isOutside = (e: PointerEvent) => {
      const rect = dialog.getBoundingClientRect();
      return (
        e.clientX < rect.left ||
        e.clientX > rect.right ||
        e.clientY < rect.top ||
        e.clientY > rect.bottom
      );
    };

    let pressedOutside = false;
    const onPointerDown = (e: PointerEvent) => {
      pressedOutside = isOutside(e);
    };
    const onPointerUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e) && dialog.open) {
        pressedOutside = false;
        triggerChirp('tap');
        dialog.close('cancel');
      } else {
        pressedOutside = false;
      }
    };

    dialog.addEventListener('pointerdown', onPointerDown);
    dialog.addEventListener('pointerup', onPointerUp);
    return () => {
      dialog.removeEventListener('pointerdown', onPointerDown);
      dialog.removeEventListener('pointerup', onPointerUp);
    };
  }, [triggerChirp]);

  // Synchronize open prop with native modal top-layer state
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open) {
      if (!dialog.open) {
        dialog.returnValue = '';
        dialog.showModal();
        (initialFocusRef.current ?? closeBtnRef.current)?.focus();
      }
    } else if (dialog.open) {
      dialog.close('dismiss');
    }
  }, [open]);

  const handleClose = () => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const outcome = dialog.returnValue;
    dialog.returnValue = '';
    onClose();
    if (outcome === 'routing') {
      onOpenRouting?.();
    }
  };

  const handleToggleSync = async (deckId: string, inMultiGroup: boolean) => {
    if (busySyncId) return;
    setBusySyncId(deckId);
    try {
      if (inMultiGroup) {
        triggerChirp('tap');
        await unsyncRoom(deckId);
      } else {
        const targetLeader = activePlayer?.id ?? players[0]?.id;
        if (targetLeader && targetLeader.toLowerCase() !== deckId.toLowerCase()) {
          triggerChirp('engage');
          await toggleRoomSync(targetLeader, deckId);
        }
      }
    } finally {
      setBusySyncId(null);
    }
  };

  const activeLower = activePlayer?.id.toLowerCase() ?? null;
  const activeIndex = players.findIndex((p) => p.id.toLowerCase() === activeLower);
  const focusTargetIndex = activeIndex >= 0 ? activeIndex : 0;

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onClose={handleClose}
      className="lcars-dialog w-[min(94vw,560px)] max-h-[86dvh]"
    >
      <div className="flex max-h-[86dvh] flex-col">
        {/* Header Bar */}
        <div className="flex items-center justify-between gap-3 border-b border-[var(--lcars-border)] px-5 py-4">
          <div className="min-w-0">
            <p className="lcars-mono flex items-center gap-1.5 text-[11px] uppercase tracking-[0.2em] text-[var(--lcars-peach)]">
              <Radio className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>LCARS 47 // ACOUSTIC DECK SELECTOR</span>
            </p>
            <h1
              id={titleId}
              className="lcars-display mt-0.5 text-2xl font-bold uppercase tracking-[0.06em] text-[var(--lcars-text)]"
            >
              SELECT ACOUSTIC DECK
            </h1>
            <p className="lcars-mono mt-0.5 text-[11px] uppercase tracking-[0.1em] text-[var(--lcars-text-muted)]">
              {players.length} DECK{players.length === 1 ? '' : 'S'} ONLINE
              {activeGroup?.isGroup
                ? ` · ${activeGroup.members.length} LINKED ON SYNC BUS`
                : ''}
            </p>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            aria-label="Close acoustic deck selector"
            onClick={() => {
              triggerChirp('tap');
              dialogRef.current?.close('close');
            }}
            className="lcars-pill lcars-pill-peach inline-flex min-h-[38px] shrink-0 items-center gap-1.5 px-4 text-xs font-bold tracking-[0.08em]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
            <span>CLOSE</span>
          </button>
        </div>

        {/* Scrollable Deck List */}
        <div className="lcars-scroll flex flex-1 flex-col gap-2 overflow-y-auto px-5 py-4">
          {players.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[var(--lcars-border)] bg-[#05080f] p-6 text-center text-xs text-[var(--lcars-text-muted)]">
              No LMS decks detected on subspace bus.
            </div>
          ) : (
            <ul className="flex flex-col gap-2" aria-label="Connected acoustic decks">
              {players.map((deck, index) => {
                const deckLower = deck.id.toLowerCase();
                const isActive = deckLower === activeLower;
                const deckGroup = syncGroups.find((g) =>
                  g.members.some((m) => m.id.toLowerCase() === deckLower),
                );
                const inMultiGroup = Boolean(deckGroup?.isGroup);
                const isGroupLeader = Boolean(
                  inMultiGroup && deckGroup?.leader.id.toLowerCase() === deckLower,
                );
                const showSyncAction =
                  players.length > 1 && (inMultiGroup || (!isActive && Boolean(activePlayer)));
                const isSyncBusy = busySyncId === deck.id;

                const statusText = deck.isPlaying
                  ? 'PLAY'
                  : !deck.power
                    ? 'STBY'
                    : deck.connected
                      ? 'RDY'
                      : 'OFF';

                return (
                  <li
                    key={deck.id}
                    className={`flex min-w-0 items-center gap-2 rounded-2xl border p-1.5 transition-colors ${
                      isActive
                        ? 'border-[var(--lcars-cyan)] bg-[#0b1927] ring-1 ring-[var(--lcars-cyan)]/45'
                        : 'border-[var(--lcars-border)] bg-[#05080f] hover:border-[var(--lcars-peach)]/75'
                    }`}
                  >
                    <button
                      ref={index === focusTargetIndex ? initialFocusRef : undefined}
                      type="button"
                      aria-current={isActive ? 'true' : undefined}
                      onClick={() => {
                        triggerChirp('tap');
                        selectPlayer(deck.id);
                        dialogRef.current?.close('select');
                      }}
                      className="flex min-w-0 flex-1 items-center justify-between gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors hover:bg-white/[0.04]"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span
                            aria-hidden="true"
                            className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                              deck.isPlaying
                                ? 'bg-[var(--lcars-cyan)] shadow-[0_0_8px_var(--lcars-cyan)]'
                                : deck.connected && deck.power
                                  ? 'bg-[var(--lcars-gold)]'
                                  : deck.connected
                                    ? 'bg-[var(--lcars-peach)] opacity-75'
                                    : 'bg-[var(--lcars-red)]'
                            }`}
                          />
                          <span className="lcars-display truncate text-base font-bold uppercase tracking-[0.05em] text-[var(--lcars-text)]">
                            {deck.name}
                          </span>
                        </div>
                        <p className="lcars-mono mt-0.5 truncate pl-4.5 text-[10px] uppercase tracking-[0.08em] text-[var(--lcars-text-muted)]">
                          {deck.modelName || deck.model}
                        </p>
                      </div>

                      <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5">
                        {inMultiGroup && (
                          <span className="lcars-badge lcars-badge-cyan">
                            {isGroupLeader ? 'MASTER' : 'SYNC'}
                          </span>
                        )}
                        {isActive && (
                          <span className="lcars-badge lcars-badge-gold">ACTIVE</span>
                        )}
                        <span
                          className={`lcars-badge ${
                            deck.isPlaying
                              ? 'lcars-badge-cyan'
                              : !deck.power
                                ? 'lcars-badge-lavender'
                                : !deck.connected
                                  ? 'lcars-badge-red'
                                  : ''
                          }`}
                        >
                          {statusText}
                        </span>
                        <span className="lcars-mono w-10 text-right text-xs font-semibold text-[var(--lcars-gold)]">
                          {deck.muted ? 'MUTE' : `${deck.volume}%`}
                        </span>
                      </div>
                    </button>

                    {showSyncAction && (
                      <button
                        type="button"
                        disabled={isSyncBusy}
                        aria-label={
                          inMultiGroup
                            ? `Isolate ${deck.name} from sync bus`
                            : `Link ${deck.name} to ${activePlayer?.name ?? 'active deck'}`
                        }
                        title={
                          inMultiGroup
                            ? `Isolate ${deck.name} from sync bus`
                            : `Link ${deck.name} to ${activePlayer?.name ?? 'active deck'}`
                        }
                        onClick={() => void handleToggleSync(deck.id, inMultiGroup)}
                        className={`lcars-pill inline-flex min-h-[34px] shrink-0 items-center gap-1 px-3 text-[11px] font-bold tracking-[0.06em] ${
                          inMultiGroup ? 'lcars-pill-peach' : 'lcars-pill-cyan'
                        }`}
                      >
                        {inMultiGroup ? (
                          <>
                            <Unlink className="h-3 w-3" aria-hidden="true" />
                            <span>ISO</span>
                          </>
                        ) : (
                          <>
                            <Link2 className="h-3 w-3" aria-hidden="true" />
                            <span>LINK</span>
                          </>
                        )}
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Footer Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--lcars-border)] px-5 py-3">
          <span className="lcars-mono text-[10px] uppercase tracking-[0.12em] text-[var(--lcars-text-muted)]">
            SELECT DECK TO SWITCH · ESC OR BACKDROP TO DISMISS
          </span>
          {onOpenRouting && (
            <button
              type="button"
              onClick={() => {
                triggerChirp('nav');
                dialogRef.current?.close('routing');
              }}
              className="lcars-pill lcars-pill-peach inline-flex min-h-[36px] items-center gap-1.5 px-4 text-xs font-bold tracking-[0.08em]"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
              <span>OPEN MSD ROUTING</span>
            </button>
          )}
        </div>
      </div>
    </dialog>
  );
};
