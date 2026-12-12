import React, { useEffect, useId, useRef } from 'react';
import { AlertTriangle, ShieldAlert } from 'lucide-react';
import { useLms } from '@/state';

export interface ConfirmDialogProps {
  open: boolean;
  title: string;
  code?: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

/**
 * Native `<dialog>` confirmation modal following Modern Web Guidance:
 * - Opened via `.showModal()` (top-layer, native Escape, native inert background)
 * - Named with `aria-labelledby` pointing to an `<h1>`
 * - `autoFocus` on the safe Cancel button for destructive actions
 * - Reads `dialog.returnValue` on `close` and resets it immediately
 * - Zero `role="dialog"`, `aria-modal`, custom focus traps, or body scroll hacks
 */
export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  open,
  title,
  code = 'LCARS-47 // CONFIRMATION',
  description,
  confirmLabel = 'CONFIRM',
  cancelLabel = 'CANCEL',
  destructive = false,
  onConfirm,
  onCancel,
}) => {
  const { triggerChirp } = useLms();
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const cancelBtnRef = useRef<HTMLButtonElement | null>(null);
  const titleId = useId();
  const descId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open) {
      if (!dialog.open) {
        dialog.returnValue = '';
        dialog.showModal();
        cancelBtnRef.current?.focus();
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

    if (outcome === 'confirm') {
      triggerChirp(destructive ? 'alert' : 'confirm');
      onConfirm();
    } else {
      onCancel();
    }
  };

  const handleBackdropClick = (e: React.MouseEvent<HTMLDialogElement>) => {
    const dialog = dialogRef.current;
    if (!dialog || e.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    const inside =
      e.clientX >= rect.left &&
      e.clientX <= rect.right &&
      e.clientY >= rect.top &&
      e.clientY <= rect.bottom;
    if (!inside) {
      triggerChirp('tap');
      dialog.close('cancel');
    }
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={descId}
      onClose={handleClose}
      onClick={handleBackdropClick}
      className={destructive ? 'lcars-dialog lcars-dialog-red' : 'lcars-dialog'}
    >
      <div className="flex flex-col gap-4 p-5 sm:p-6">
        <div className="flex items-start gap-3 border-b border-[var(--lcars-border)] pb-3">
          <span
            aria-hidden="true"
            className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
              destructive
                ? 'bg-[var(--lcars-red)] text-[var(--lcars-ink)]'
                : 'bg-[var(--lcars-gold)] text-[var(--lcars-ink)]'
            }`}
          >
            {destructive ? <ShieldAlert className="h-5 w-5" /> : <AlertTriangle className="h-5 w-5" />}
          </span>
          <div className="min-w-0 flex-1">
            <p className="lcars-mono text-[11px] uppercase tracking-[0.2em] text-[var(--lcars-peach)]">
              {code}
            </p>
            <h1
              id={titleId}
              className="lcars-display mt-0.5 text-xl font-bold uppercase tracking-[0.06em] text-[var(--lcars-text)] sm:text-2xl"
            >
              {title}
            </h1>
          </div>
        </div>

        <p
          id={descId}
          className="text-sm leading-relaxed text-[var(--lcars-text)]"
        >
          {description}
        </p>

        <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
          <button
            ref={cancelBtnRef}
            type="button"
            autoFocus
            onClick={() => {
              triggerChirp('tap');
              dialogRef.current?.close('cancel');
            }}
            className="lcars-pill lcars-pill-outline min-h-[40px] px-5 text-sm font-semibold tracking-[0.08em]"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={() => {
              dialogRef.current?.close('confirm');
            }}
            className={`lcars-pill min-h-[40px] px-5 text-sm font-bold tracking-[0.08em] ${
              destructive ? 'lcars-pill-red' : 'lcars-pill-gold'
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </dialog>
  );
};
