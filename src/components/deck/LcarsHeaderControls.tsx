import React, { useId } from 'react';
import {
  Activity,
  Monitor,
  Moon,
  Radio,
  Settings,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { formatSleepCountdown } from '@/lms/seekInterpolation';
import { useLms } from '@/state';

export interface LcarsHeaderControlsProps {
  onOpenSettings: () => void;
  onJumpToOps?: () => void;
}

export const LcarsHeaderControls: React.FC<LcarsHeaderControlsProps> = ({
  onOpenSettings,
  onJumpToOps,
}) => {
  const deckSelectId = useId();
  const {
    players,
    activePlayerId,
    selectPlayer,
    connectionStatus,
    rescanProgress,
    serverStatus,
    status,
    preferences,
    updatePreferences,
    engageScreensaver,
    triggerChirp,
  } = useLms();

  const isScanning = Boolean(
    rescanProgress?.rescanning || serverStatus?.libraryStats.scanning,
  );
  const scanPercent =
    rescanProgress?.percent !== undefined
      ? Math.round(rescanProgress.percent)
      : undefined;
  const sleepSec = status?.sleepRemainingSec ?? 0;

  const linkMeta = (() => {
    switch (connectionStatus) {
      case 'connected':
        return {
          label: 'ONLINE',
          className: 'lcars-badge lcars-badge-cyan',
        };
      case 'demo':
        return {
          label: 'SIM CORE',
          className: 'lcars-badge lcars-badge-lavender',
        };
      case 'connecting':
        return {
          label: 'LINKING',
          className: 'lcars-badge lcars-badge-gold',
        };
      default:
        return {
          label: 'OFFLINE',
          className: 'lcars-badge lcars-badge-red',
        };
    }
  })();

  const handleToggleChirps = () => {
    const next = !preferences.audioChirps;
    updatePreferences({ audioChirps: next });
    if (next) {
      // Trigger directly once enabled (state updates async, so allow subtle audible cue via context next click or immediately)
      setTimeout(() => {
        triggerChirp('confirm');
      }, 20);
    }
  };

  return (
    <header
      aria-label="LCARS Telemetry Controls"
      className="flex w-full flex-wrap items-center justify-between gap-1.5 sm:w-auto sm:justify-end"
    >
      {/* Active Deck / Player Selector — wraps cleanly to full width on < sm */}
      <label className="sr-only" htmlFor={deckSelectId}>
        Active acoustic deck
      </label>
      <select
        id={deckSelectId}
        aria-label="Active acoustic deck"
        value={activePlayerId ?? ''}
        onChange={(e) => {
          triggerChirp('tap');
          if (e.target.value) {
            selectPlayer(e.target.value);
          }
        }}
        disabled={players.length === 0}
        className="lcars-input min-h-[32px] w-full min-w-0 truncate rounded-full px-3 py-1 text-xs font-semibold sm:w-auto sm:max-w-[230px]"
      >
        {players.length === 0 ? (
          <option value="">NO ACTIVE DECKS</option>
        ) : (
          players.map((p) => (
            <option key={p.id} value={p.id}>
              {p.connected ? '● ' : '○ '}
              {p.name}
              {p.isPlaying ? ' [PLAY]' : !p.power ? ' [STBY]' : ''}
            </option>
          ))
        )}
      </select>

      {/* Link Status Indicator */}
      <span
        className={`${linkMeta.className} inline-flex min-h-[28px] items-center gap-1 whitespace-nowrap px-2.5`}
        title={`LMS Link: ${connectionStatus.toUpperCase()}`}
      >
        <Radio className="h-3 w-3" aria-hidden="true" />
        <span>{linkMeta.label}</span>
      </span>

      {/* Live Rescan Progress Pill */}
      {isScanning && (
        <button
          type="button"
          onClick={() => {
            triggerChirp('nav');
            onJumpToOps?.();
          }}
          className="lcars-pill lcars-pill-gold inline-flex min-h-[30px] items-center gap-1 whitespace-nowrap px-2.5 text-[11px] font-bold tracking-[0.06em]"
          title="Library rescan in progress — open Engineering Ops"
        >
          <Activity className="h-3.5 w-3.5" aria-hidden="true" />
          <span>SCAN{scanPercent !== undefined ? ` ${scanPercent}%` : ''}</span>
        </button>
      )}

      {/* Live Sleep Timer Countdown Pill */}
      {sleepSec > 0 && (
        <button
          type="button"
          onClick={() => {
            triggerChirp('nav');
            onJumpToOps?.();
          }}
          className="lcars-pill lcars-pill-lavender inline-flex min-h-[30px] items-center gap-1 whitespace-nowrap px-2.5 text-[11px] font-bold tracking-[0.06em]"
          title="Active sleep standby timer — open Engineering Ops"
        >
          <Moon className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="lcars-mono">{formatSleepCountdown(sleepSec)}</span>
        </button>
      )}

      {/* Quick Audio Chirp Toggle Pill */}
      <button
        type="button"
        aria-pressed={preferences.audioChirps}
        onClick={handleToggleChirps}
        title={
          preferences.audioChirps
            ? 'LCARS keypad audio chirps enabled (click to mute)'
            : 'LCARS keypad audio chirps muted (click to enable)'
        }
        className={`lcars-pill inline-flex min-h-[30px] items-center gap-1 whitespace-nowrap px-2.5 text-[11px] font-bold tracking-[0.06em] ${
          preferences.audioChirps ? 'lcars-pill-cyan' : 'lcars-pill-outline'
        }`}
      >
        {preferences.audioChirps ? (
          <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
        ) : (
          <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />
        )}
        <span>CHIRP</span>
      </button>

      {/* Wall Display Screensaver Pill */}
      <button
        type="button"
        onClick={() => {
          triggerChirp('engage');
          engageScreensaver();
        }}
        title="Engage Bridge Ambient Wall Display (Shortcut: S)"
        className="lcars-pill lcars-pill-peach inline-flex min-h-[30px] items-center gap-1 whitespace-nowrap px-2.5 text-[11px] font-bold tracking-[0.06em]"
      >
        <Monitor className="h-3.5 w-3.5" aria-hidden="true" />
        <span>WALL</span>
      </button>

      {/* System Settings Dialog Pill */}
      <button
        type="button"
        onClick={() => {
          triggerChirp('tap');
          onOpenSettings();
        }}
        title="Open LCARS Console Settings"
        className="lcars-pill lcars-pill-gold inline-flex min-h-[30px] items-center gap-1 whitespace-nowrap px-2.5 text-[11px] font-bold tracking-[0.06em]"
      >
        <Settings className="h-3.5 w-3.5" aria-hidden="true" />
        <span>SYS</span>
      </button>
    </header>
  );
};
