import React from 'react';
import {
  Activity,
  ChevronDown,
  Monitor,
  Moon,
  Palette,
  Radio,
  Settings,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { playLcarsChirp } from '@/lms/lcarsAudio';
import type { LcarsTheme } from '@/lms/types';
import { useLms, useSleepCountdown } from '@/state';

const THEME_CYCLE: readonly LcarsTheme[] = ['tng', 'sovereign', 'redalert'];
const THEME_BADGE: Record<LcarsTheme, { short: string; label: string; pill: string }> = {
  tng: { short: 'TNG', label: 'TNG Classic (click to switch to Sovereign)', pill: 'lcars-pill-peach' },
  sovereign: { short: 'SOV', label: 'Sovereign (click to switch to Red Alert)', pill: 'lcars-pill-blue' },
  redalert: { short: 'RED', label: 'Red Alert (click to switch to TNG Classic)', pill: 'lcars-pill-red' },
};

export interface LcarsHeaderControlsProps {
  onOpenPlayerPicker: () => void;
  playerPickerOpen?: boolean;
  onOpenSettings: () => void;
  onJumpToOps?: () => void;
}

export const LcarsHeaderControls: React.FC<LcarsHeaderControlsProps> = ({
  onOpenPlayerPicker,
  playerPickerOpen = false,
  onOpenSettings,
  onJumpToOps,
}) => {
  const {
    players,
    activePlayer,
    activeGroup,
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
  const sleep = useSleepCountdown(status?.sleepRemainingSec, status?.updatedAt);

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
      case 'auth_error':
        return {
          label: 'AUTH REQ',
          className: 'lcars-badge lcars-badge-red',
        };
      default:
        return {
          label: 'OFFLINE',
          className: 'lcars-badge lcars-badge-red',
        };
    }
  })();

  // Synchronous Web Audio unlock inside user click gesture (iOS Safari safe!)
  const handleToggleChirps = () => {
    const next = !preferences.audioChirps;
    updatePreferences({ audioChirps: next });
    if (next) {
      playLcarsChirp('confirm', true);
    }
  };

  const handleCycleTheme = () => {
    const idx = THEME_CYCLE.indexOf(preferences.theme);
    const nextTheme = THEME_CYCLE[(idx + 1) % THEME_CYCLE.length];
    triggerChirp('confirm');
    updatePreferences({ theme: nextTheme });
  };

  const themeMeta = THEME_BADGE[preferences.theme] ?? THEME_BADGE.tng;
  const activePlaying = status?.mode === 'play' || Boolean(activePlayer?.isPlaying);
  const deckStatusTag = activeGroup?.isGroup
    ? `SYNC ${activeGroup.members.length}`
    : activePlaying
      ? '[PLAY]'
      : activePlayer && !activePlayer.power
        ? '[STBY]'
        : players.length > 1
          ? `${players.length} DECKS`
          : null;

  return (
    <header
      aria-label="LCARS Telemetry Controls"
      className="flex w-full flex-wrap items-center justify-between gap-1.5 sm:w-auto sm:justify-end"
    >
      {/* Active Deck / Player LCARS Selector Pill — opens native <dialog> picker */}
      <button
        type="button"
        disabled={players.length === 0}
        aria-haspopup="dialog"
        aria-expanded={playerPickerOpen}
        aria-label={
          activePlayer
            ? `Active acoustic deck: ${activePlayer.name}. Open deck selector`
            : 'No active acoustic decks'
        }
        title={
          activePlayer
            ? `${activePlayer.name} — Click to switch acoustic deck`
            : 'No active acoustic decks'
        }
        onClick={() => {
          triggerChirp('tap');
          onOpenPlayerPicker();
        }}
        className="lcars-pill lcars-pill-outline flex min-h-[32px] w-full min-w-0 items-center justify-between gap-2 px-3 py-1 text-left sm:w-auto sm:max-w-[260px]"
      >
        <span className="flex min-w-0 items-center gap-2">
          <span
            aria-hidden="true"
            className={`h-2 w-2 shrink-0 rounded-full ${
              !activePlayer
                ? 'bg-[var(--lcars-red)]'
                : activePlaying
                  ? 'bg-[var(--lcars-cyan)] shadow-[0_0_6px_var(--lcars-cyan)]'
                  : activePlayer.connected && activePlayer.power
                    ? 'bg-[var(--lcars-gold)]'
                    : activePlayer.connected
                      ? 'bg-[var(--lcars-peach)]'
                      : 'bg-[var(--lcars-red)]'
            }`}
          />
          <span className="lcars-display truncate text-xs font-bold tracking-[0.06em] text-[var(--lcars-text)]">
            {activePlayer ? activePlayer.name : 'NO ACTIVE DECKS'}
          </span>
        </span>
        <span className="flex shrink-0 items-center gap-1.5">
          {deckStatusTag && (
            <span
              className={`lcars-mono text-[10px] font-bold tracking-[0.05em] ${
                activeGroup?.isGroup || activePlaying
                  ? 'text-[var(--lcars-cyan)]'
                  : activePlayer && !activePlayer.power
                    ? 'text-[var(--lcars-peach)]'
                    : 'text-[var(--lcars-gold)]'
              }`}
            >
              {deckStatusTag}
            </span>
          )}
          <ChevronDown
            className="h-3.5 w-3.5 shrink-0 text-[var(--lcars-peach)]"
            aria-hidden="true"
          />
        </span>
      </button>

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

      {/* Live 1 Hz Sleep Timer Countdown Pill (Condition Yellow Pulse in Final 60s) */}
      {sleep.isActive && (
        <button
          type="button"
          onClick={() => {
            triggerChirp('nav');
            onJumpToOps?.();
          }}
          className={`lcars-pill inline-flex min-h-[30px] items-center gap-1 whitespace-nowrap px-2.5 text-[11px] font-bold tracking-[0.06em] ${
            sleep.isFinalMinute
              ? 'lcars-pill-gold lcars-sleep-pulse'
              : 'lcars-pill-lavender'
          }`}
          title="Active sleep standby timer — open Engineering Ops"
        >
          <Moon className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="lcars-mono">{sleep.tMinusLabel}</span>
        </button>
      )}

      {/* 1-Tap LCARS Illumination Palette Cycle Pill (TNG / SOV / RED) */}
      <button
        type="button"
        onClick={handleCycleTheme}
        title={`Palette: ${themeMeta.label}`}
        aria-label={`Cycle LCARS palette (current: ${themeMeta.short})`}
        className={`lcars-pill inline-flex min-h-[30px] items-center gap-1 whitespace-nowrap px-2.5 text-[11px] font-bold tracking-[0.06em] ${themeMeta.pill}`}
      >
        <Palette className="h-3.5 w-3.5" aria-hidden="true" />
        <span>{themeMeta.short}</span>
      </button>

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
