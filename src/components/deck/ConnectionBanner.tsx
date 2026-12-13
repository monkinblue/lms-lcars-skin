import React, { useEffect, useState } from 'react';
import { Lock, Radio, RefreshCw, Sparkles, WifiOff } from 'lucide-react';
import { useLms } from '@/state';

export const ConnectionBanner: React.FC = () => {
  const {
    connectionStatus,
    connectionError,
    isDemoMode,
    reconnectAttempt,
    nextRetryAt,
    retryConnection,
    enableDemoMode,
    disableDemoMode,
    triggerChirp,
  } = useLms();

  const [retryInSec, setRetryInSec] = useState<number>(0);

  useEffect(() => {
    if (!nextRetryAt) {
      setRetryInSec(0);
      return;
    }
    const update = () => {
      setRetryInSec(Math.max(0, Math.ceil((nextRetryAt - Date.now()) / 1000)));
    };
    update();
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, [nextRetryAt]);

  if (isDemoMode) {
    return (
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--lcars-cyan)]/45 bg-[#07101c] px-3.5 py-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <span
            aria-hidden="true"
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--lcars-cyan)] text-[var(--lcars-ink)]"
          >
            <Sparkles className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="lcars-display text-sm font-bold uppercase tracking-[0.08em] text-[var(--lcars-cyan)]">
              HOLODECK SIMULATION CORE ACTIVE // USS ENTERPRISE NCC-1701-D
            </p>
            <p className="text-xs text-[var(--lcars-text-muted)]">
              Running local Starfleet simulation telemetry. Switch back to live same-origin LMS anytime.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            triggerChirp('confirm');
            disableDemoMode();
          }}
          className="lcars-pill lcars-pill-cyan min-h-[34px] shrink-0 px-4 text-xs font-bold tracking-[0.08em]"
        >
          <Radio className="mr-1.5 inline h-3.5 w-3.5" aria-hidden="true" />
          RETURN TO LIVE LMS
        </button>
      </div>
    );
  }

  if (connectionStatus === 'auth_error') {
    return (
      <div
        role="alert"
        className="mb-3 flex flex-col gap-3 rounded-2xl border-2 border-[var(--lcars-red)] bg-[#1f060a] px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
      >
        <div className="flex min-w-0 items-start gap-3">
          <span
            aria-hidden="true"
            className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--lcars-red)] text-[var(--lcars-ink)]"
          >
            <Lock className="h-4 w-4" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="lcars-display text-sm font-bold uppercase tracking-[0.1em] text-[var(--lcars-red)]">
              CONDITION RED // HTTP AUTHENTICATION REQUIRED
            </p>
            <p className="mt-0.5 break-words text-xs text-[var(--lcars-text)]">
              {connectionError ??
                'Lyrion Music Server rejected credentials (HTTP 401/403). Auto-polling halted until authenticated.'}
            </p>
            <p className="lcars-mono mt-1 text-[11px] text-[var(--lcars-gold)]">
              SIGN IN THROUGH THE LMS ROOT CONSOLE THEN RELOAD THIS TERMINAL
            </p>
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <a
            href="/"
            onClick={() => triggerChirp('confirm')}
            className="lcars-pill lcars-pill-gold min-h-[36px] px-4 text-xs font-bold tracking-[0.08em]"
          >
            <Lock className="mr-1.5 inline h-3.5 w-3.5" aria-hidden="true" />
            SIGN IN / RELOAD
          </a>
          <button
            type="button"
            onClick={() => {
              triggerChirp('tap');
              void retryConnection();
            }}
            className="lcars-pill lcars-pill-outline min-h-[36px] px-3.5 text-xs font-bold tracking-[0.08em]"
          >
            <RefreshCw className="mr-1.5 inline h-3.5 w-3.5" aria-hidden="true" />
            RETRY
          </button>
          <button
            type="button"
            onClick={() => {
              triggerChirp('engage');
              enableDemoMode();
            }}
            className="lcars-pill lcars-pill-cyan min-h-[36px] px-3.5 text-xs font-bold tracking-[0.08em]"
          >
            <Sparkles className="mr-1.5 inline h-3.5 w-3.5" aria-hidden="true" />
            SIM CORE
          </button>
        </div>
      </div>
    );
  }

  if (connectionStatus === 'error' || connectionStatus === 'disconnected') {
    return (
      <div
        role="alert"
        className="mb-3 flex flex-col gap-3 rounded-2xl border border-[var(--lcars-red)]/70 bg-[#170709] px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
      >
        <div className="flex min-w-0 items-start gap-3">
          <span
            aria-hidden="true"
            className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--lcars-red)] text-[var(--lcars-ink)]"
          >
            <WifiOff className="h-4 w-4" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="lcars-display text-sm font-bold uppercase tracking-[0.1em] text-[var(--lcars-red)]">
              SUBSPACE UPLINK INTERRUPTED // LMS JSON-RPC UNREACHABLE
            </p>
            <p className="mt-0.5 break-words text-xs text-[var(--lcars-text)]">
              {connectionError ?? 'Unable to reach same-origin /jsonrpc.js endpoint.'}
            </p>
            <p className="lcars-mono mt-1 text-[11px] text-[var(--lcars-gold)]">
              {reconnectAttempt > 0
                ? `AUTO-RETRY #${reconnectAttempt}${retryInSec > 0 ? ` IN ${retryInSec}S` : ' PENDING'}`
                : 'STANDBY FOR MANUAL RECONNECT OR SIMULATION CORE'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              triggerChirp('tap');
              void retryConnection();
            }}
            className="lcars-pill lcars-pill-gold min-h-[36px] px-4 text-xs font-bold tracking-[0.08em]"
          >
            <RefreshCw className="mr-1.5 inline h-3.5 w-3.5" aria-hidden="true" />
            RETRY UPLINK
          </button>
          <button
            type="button"
            onClick={() => {
              triggerChirp('engage');
              enableDemoMode();
            }}
            className="lcars-pill lcars-pill-cyan min-h-[36px] px-4 text-xs font-bold tracking-[0.08em]"
          >
            <Sparkles className="mr-1.5 inline h-3.5 w-3.5" aria-hidden="true" />
            ENGAGE ENTERPRISE SIM
          </button>
        </div>
      </div>
    );
  }

  return null;
};
