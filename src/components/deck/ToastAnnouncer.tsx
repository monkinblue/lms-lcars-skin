import React from 'react';
import { X } from 'lucide-react';
import type { StatusLogEntry } from '@/lms/types';
import { useLms } from '@/state';

function toastAccent(level: StatusLogEntry['level']): {
  bar: string;
  badge: string;
  border: string;
} {
  switch (level) {
    case 'error':
      return {
        bar: 'bg-[var(--lcars-red)]',
        badge: 'lcars-badge lcars-badge-red',
        border: 'border-[var(--lcars-red)]/60',
      };
    case 'warn':
      return {
        bar: 'bg-[var(--lcars-gold)]',
        badge: 'lcars-badge lcars-badge-gold',
        border: 'border-[var(--lcars-gold)]/60',
      };
    case 'success':
      return {
        bar: 'bg-[var(--lcars-cyan)]',
        badge: 'lcars-badge lcars-badge-cyan',
        border: 'border-[var(--lcars-cyan)]/55',
      };
    default:
      return {
        bar: 'bg-[var(--lcars-lavender)]',
        badge: 'lcars-badge lcars-badge-lavender',
        border: 'border-[var(--lcars-lavender)]/55',
      };
  }
}

/**
 * Single centralized `aria-live="polite"` toast announcer positioned generously clear
 * of the persistent bottom `LcarsTransportDeck` on both 1440x900 desktop and 390x844 mobile.
 */
export const ToastAnnouncer: React.FC = () => {
  const { toasts, dismissToast, triggerChirp } = useLms();

  return (
    <div
      aria-live="polite"
      aria-atomic="false"
      className="pointer-events-none fixed bottom-60 right-3 z-40 flex w-[calc(100%-1.5rem)] max-w-sm flex-col gap-2 sm:bottom-44 sm:right-8 sm:w-96"
    >
      {toasts.map((toast) => {
        const accent = toastAccent(toast.level);
        return (
          <div
            key={toast.id}
            className={`pointer-events-auto flex items-stretch overflow-hidden rounded-2xl border bg-[#060910]/95 shadow-2xl backdrop-blur-sm ${accent.border}`}
          >
            <span aria-hidden="true" className={`w-2.5 shrink-0 ${accent.bar}`} />
            <div className="flex min-w-0 flex-1 items-start justify-between gap-2 px-3 py-2.5">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className={accent.badge}>{toast.source}</span>
                  <span className="lcars-mono text-[10px] uppercase text-[var(--lcars-text-muted)]">
                    {toast.level}
                  </span>
                </div>
                <p className="mt-1 break-words text-xs font-medium leading-snug text-[var(--lcars-text)]">
                  {toast.message}
                </p>
              </div>
              <button
                type="button"
                aria-label={`Dismiss notification: ${toast.message}`}
                onClick={() => {
                  triggerChirp('tap');
                  dismissToast(toast.id);
                }}
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[var(--lcars-border)] text-[var(--lcars-text-muted)] transition-colors hover:border-[var(--lcars-gold)] hover:text-[var(--lcars-gold)]"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
};
