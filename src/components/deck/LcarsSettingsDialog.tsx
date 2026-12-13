import React, { useEffect, useId, useRef } from 'react';
import { Monitor, RotateCcw, Sparkles, Volume2, X } from 'lucide-react';
import { playLcarsChirp } from '@/lms/lcarsAudio';
import type { LcarsTheme, LcarsVisualizerMode } from '@/lms/types';
import { useLms } from '@/state';
import { SkinSwitcher } from './SkinSwitcher';

export interface LcarsSettingsDialogProps {
  open: boolean;
  onClose: () => void;
  onReplayBoot: () => void;
}

const THEME_OPTIONS: Array<{
  id: LcarsTheme;
  name: string;
  era: string;
  desc: string;
  swatches: string[];
}> = [
  {
    id: 'tng',
    name: 'TNG CLASSIC',
    era: '2364–2370 // NCC-1701-D',
    desc: 'Authentic Michael Okuda peach, gold, lavender, and sky-blue acrylic bars.',
    swatches: ['#FF9966', '#FFCC66', '#CC99CC', '#66CCFF'],
  },
  {
    id: 'sovereign',
    name: 'FIRST CONTACT SOVEREIGN',
    era: '2373–2379 // NCC-1701-E',
    desc: 'Cool slate-blue, periwinkle, and warm amber tactical console palette.',
    swatches: ['#7799DD', '#FFCC66', '#99AADD', '#88DDFF'],
  },
  {
    id: 'redalert',
    name: 'RED ALERT TACTICAL',
    era: 'BATTLE BRIDGE // CONDITION RED',
    desc: 'High-contrast crimson and amber emergency bridge illumination.',
    swatches: ['#EE4444', '#FF9944', '#DD6666', '#FFBB66'],
  },
];

const VISUALIZER_OPTIONS: Array<{
  id: LcarsVisualizerMode;
  label: string;
  desc: string;
}> = [
  {
    id: 'hybrid',
    label: 'HYBRID',
    desc: '32-band LCARS capsule spectrum + twin subspace phase waveforms.',
  },
  {
    id: 'spectrum',
    label: 'SPECTRUM',
    desc: 'Classic segmented Okuda frequency bar matrix with peak-hold caps.',
  },
  {
    id: 'waveform',
    label: 'WAVEFORM',
    desc: 'Dual luminous subspace carrier wave oscilloscope traces.',
  },
];

const SCREENSAVER_TIMEOUTS = [
  { sec: 30, label: '30S' },
  { sec: 60, label: '60S' },
  { sec: 120, label: '120S' },
  { sec: 300, label: '300S' },
];

/**
 * Native `<dialog>` LCARS Console Settings panel.
 * Multi-line option cards explicitly apply `whitespace-normal text-left min-w-0`
 * so descriptions wrap cleanly inside capsule borders without overflow.
 */
export const LcarsSettingsDialog: React.FC<LcarsSettingsDialogProps> = ({
  open,
  onClose,
  onReplayBoot,
}) => {
  const {
    preferences,
    updatePreferences,
    isDemoMode,
    enableDemoMode,
    disableDemoMode,
    engageScreensaver,
    triggerChirp,
  } = useLms();

  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open) {
      if (!dialog.open) {
        dialog.returnValue = '';
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close('dismiss');
    }
  }, [open]);

  const handleClose = () => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    dialog.returnValue = '';
    onClose();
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
      onClose={handleClose}
      onClick={handleBackdropClick}
      className="lcars-dialog w-[min(94vw,760px)] max-h-[88dvh]"
    >
      <div className="flex max-h-[88dvh] flex-col">
        {/* Header Bar */}
        <div className="flex items-center justify-between gap-3 border-b border-[var(--lcars-border)] px-5 py-4">
          <div className="min-w-0">
            <p className="lcars-mono text-[11px] uppercase tracking-[0.2em] text-[var(--lcars-peach)]">
              LCARS 47 // SYSTEM PREFERENCES
            </p>
            <h1
              id={titleId}
              className="lcars-display text-2xl font-bold uppercase tracking-[0.06em] text-[var(--lcars-text)]"
            >
              BRIDGE CONSOLE CONFIGURATION
            </h1>
          </div>
          <button
            type="button"
            aria-label="Close settings"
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

        {/* Scrollable Body */}
        <div className="lcars-scroll flex flex-1 flex-col gap-5 overflow-y-auto px-5 py-4">
          {/* Palette Selection */}
          <section aria-label="LCARS Color Palette">
            <h2 className="lcars-display mb-2.5 text-sm font-bold uppercase tracking-[0.14em] text-[var(--lcars-gold)]">
              01 // LCARS ILLUMINATION PALETTE
            </h2>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              {THEME_OPTIONS.map((opt) => {
                const selected = preferences.theme === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => {
                      triggerChirp('confirm');
                      updatePreferences({ theme: opt.id });
                    }}
                    className={`min-w-0 whitespace-normal rounded-2xl border p-3.5 text-left transition-all ${
                      selected
                        ? 'border-[var(--lcars-gold)] bg-[#141c2c] ring-1 ring-[var(--lcars-gold)]'
                        : 'border-[var(--lcars-border)] bg-[#070b12] hover:border-[var(--lcars-peach)]/70'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="lcars-display text-base font-bold uppercase tracking-[0.06em] text-[var(--lcars-text)]">
                        {opt.name}
                      </span>
                      {selected && (
                        <span className="lcars-badge lcars-badge-gold shrink-0">ACTIVE</span>
                      )}
                    </div>
                    <p className="lcars-mono mt-0.5 text-[10px] uppercase tracking-[0.12em] text-[var(--lcars-peach)]">
                      {opt.era}
                    </p>
                    <p className="mt-1.5 text-xs leading-relaxed text-[var(--lcars-text-muted)]">
                      {opt.desc}
                    </p>
                    <div className="mt-2.5 flex items-center gap-1.5" aria-hidden="true">
                      {opt.swatches.map((hex) => (
                        <span
                          key={hex}
                          className="h-2.5 flex-1 rounded-full"
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Visualizer Mode */}
          <section aria-label="Audio Spectrum Visualizer Mode">
            <h2 className="lcars-display mb-2.5 text-sm font-bold uppercase tracking-[0.14em] text-[var(--lcars-gold)]">
              02 // WARP SPECTRUM ANALYZER MODE
            </h2>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              {VISUALIZER_OPTIONS.map((opt) => {
                const selected = preferences.visualizerMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => {
                      triggerChirp('confirm');
                      updatePreferences({ visualizerMode: opt.id });
                    }}
                    className={`min-w-0 whitespace-normal rounded-2xl border p-3 text-left transition-all ${
                      selected
                        ? 'border-[var(--lcars-cyan)] bg-[#0c1926] ring-1 ring-[var(--lcars-cyan)]'
                        : 'border-[var(--lcars-border)] bg-[#070b12] hover:border-[var(--lcars-cyan)]/60'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="lcars-display text-sm font-bold uppercase tracking-[0.08em] text-[var(--lcars-text)]">
                        {opt.label}
                      </span>
                      {selected && (
                        <span className="lcars-badge lcars-badge-cyan shrink-0">ENGAGED</span>
                      )}
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-[var(--lcars-text-muted)]">
                      {opt.desc}
                    </p>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Toggle Matrix: Frame, Motion, Chirps, Boot */}
          <section aria-label="Console Behavior Toggles">
            <h2 className="lcars-display mb-2.5 text-sm font-bold uppercase tracking-[0.14em] text-[var(--lcars-gold)]">
              03 // CONSOLE HARDWARE &amp; FEEDBACK
            </h2>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <button
                type="button"
                aria-pressed={preferences.consoleFrame}
                onClick={() => {
                  triggerChirp('tap');
                  updatePreferences({ consoleFrame: !preferences.consoleFrame });
                }}
                className="flex min-w-0 items-start justify-between gap-3 whitespace-normal rounded-2xl border border-[var(--lcars-border)] bg-[#070b12] p-3.5 text-left hover:border-[var(--lcars-peach)]/70"
              >
                <div className="min-w-0 flex-1">
                  <p className="lcars-display text-sm font-bold uppercase tracking-[0.06em] text-[var(--lcars-text)]">
                    CONSOLE BULKHEAD FRAME
                  </p>
                  <p className="mt-0.5 text-xs leading-relaxed text-[var(--lcars-text-muted)]">
                    24th-century obsidian bridge bezel on desktop displays.
                  </p>
                </div>
                <span
                  className={`lcars-pill shrink-0 px-3 py-1 text-xs font-bold ${
                    preferences.consoleFrame ? 'lcars-pill-peach' : 'lcars-pill-outline'
                  }`}
                >
                  {preferences.consoleFrame ? 'ON' : 'OFF'}
                </span>
              </button>

              <button
                type="button"
                aria-pressed={preferences.motionEffects}
                onClick={() => {
                  triggerChirp('tap');
                  updatePreferences({ motionEffects: !preferences.motionEffects });
                }}
                className="flex min-w-0 items-start justify-between gap-3 whitespace-normal rounded-2xl border border-[var(--lcars-border)] bg-[#070b12] p-3.5 text-left hover:border-[var(--lcars-cyan)]/70"
              >
                <div className="min-w-0 flex-1">
                  <p className="lcars-display text-sm font-bold uppercase tracking-[0.06em] text-[var(--lcars-text)]">
                    MOTION &amp; DATA CASCADE
                  </p>
                  <p className="mt-0.5 text-xs leading-relaxed text-[var(--lcars-text-muted)]">
                    Live canvas spectrum, warp core pulse, and Okuda numeric telemetry.
                  </p>
                </div>
                <span
                  className={`lcars-pill shrink-0 px-3 py-1 text-xs font-bold ${
                    preferences.motionEffects ? 'lcars-pill-cyan' : 'lcars-pill-outline'
                  }`}
                >
                  {preferences.motionEffects ? 'ON' : 'STATIC'}
                </span>
              </button>

              <button
                type="button"
                aria-pressed={preferences.audioChirps}
                onClick={() => {
                  const next = !preferences.audioChirps;
                  updatePreferences({ audioChirps: next });
                  if (next) {
                    // Synchronous inside click handler for iOS Safari Web Audio unlock
                    playLcarsChirp('confirm', true);
                  }
                }}
                className="flex min-w-0 items-start justify-between gap-3 whitespace-normal rounded-2xl border border-[var(--lcars-border)] bg-[#070b12] p-3.5 text-left hover:border-[var(--lcars-lavender)]/70"
              >
                <div className="min-w-0 flex-1">
                  <p className="lcars-display flex items-center gap-1.5 text-sm font-bold uppercase tracking-[0.06em] text-[var(--lcars-text)]">
                    <Volume2 className="h-4 w-4 text-[var(--lcars-lavender)]" aria-hidden="true" />
                    LCARS AUDIO CHIRPS
                  </p>
                  <p className="mt-0.5 text-xs leading-relaxed text-[var(--lcars-text-muted)]">
                    Opt-in soft Web Audio keypad tones on navigation and engage events.
                  </p>
                </div>
                <span
                  className={`lcars-pill shrink-0 px-3 py-1 text-xs font-bold ${
                    preferences.audioChirps ? 'lcars-pill-lavender' : 'lcars-pill-outline'
                  }`}
                >
                  {preferences.audioChirps ? 'ON' : 'MUTED'}
                </span>
              </button>

              <div className="flex min-w-0 flex-col justify-between gap-2.5 rounded-2xl border border-[var(--lcars-border)] bg-[#070b12] p-3.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="lcars-display text-sm font-bold uppercase tracking-[0.06em] text-[var(--lcars-text)]">
                      LAUNCH BOOT SEQUENCE
                    </p>
                    <p className="mt-0.5 text-xs leading-relaxed text-[var(--lcars-text-muted)]">
                      Skippable Starfleet LCARS 47.4 initialization check on load.
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-pressed={preferences.bootSequence}
                    onClick={() => {
                      triggerChirp('tap');
                      updatePreferences({ bootSequence: !preferences.bootSequence });
                    }}
                    className={`lcars-pill shrink-0 px-3 py-1 text-xs font-bold ${
                      preferences.bootSequence ? 'lcars-pill-gold' : 'lcars-pill-outline'
                    }`}
                  >
                    {preferences.bootSequence ? 'ON' : 'OFF'}
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    triggerChirp('engage');
                    dialogRef.current?.close('replay');
                    onReplayBoot();
                  }}
                  className="lcars-pill lcars-pill-outline inline-flex min-h-[32px] w-fit items-center gap-1.5 px-3 text-[11px] font-bold tracking-[0.08em]"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>REPLAY BOOT SEQUENCE</span>
                </button>
              </div>
            </div>
          </section>

          {/* Ambient Wall Display Screensaver */}
          <section aria-label="Ambient Wall Display Screensaver">
            <h2 className="lcars-display mb-2.5 text-sm font-bold uppercase tracking-[0.14em] text-[var(--lcars-gold)]">
              04 // AMBIENT BRIDGE WALL DISPLAY (SCREENSAVER)
            </h2>
            <div className="rounded-2xl border border-[var(--lcars-border)] bg-[#070b12] p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-[var(--lcars-text-muted)]">
                  Auto-engages during playback inactivity for living-room &amp; ready-room displays.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    triggerChirp('engage');
                    dialogRef.current?.close('screensaver');
                    engageScreensaver();
                  }}
                  className="lcars-pill lcars-pill-peach inline-flex min-h-[34px] items-center gap-1.5 px-4 text-xs font-bold tracking-[0.08em]"
                >
                  <Monitor className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>ENGAGE NOW</span>
                </button>
              </div>

              <div className="mt-3 flex flex-wrap gap-2">
                {SCREENSAVER_TIMEOUTS.map((opt) => {
                  const active =
                    preferences.screensaverEnabled &&
                    preferences.screensaverTimeoutSec === opt.sec;
                  return (
                    <button
                      key={opt.sec}
                      type="button"
                      aria-pressed={active}
                      onClick={() => {
                        triggerChirp('confirm');
                        updatePreferences({
                          screensaverEnabled: true,
                          screensaverTimeoutSec: opt.sec,
                        });
                      }}
                      className={`lcars-pill min-h-[34px] px-4 text-xs font-bold tracking-[0.08em] ${
                        active ? 'lcars-pill-gold' : 'lcars-pill-outline'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
                <button
                  type="button"
                  aria-pressed={!preferences.screensaverEnabled}
                  onClick={() => {
                    triggerChirp('tap');
                    updatePreferences({ screensaverEnabled: false });
                  }}
                  className={`lcars-pill min-h-[34px] px-4 text-xs font-bold tracking-[0.08em] ${
                    !preferences.screensaverEnabled ? 'lcars-pill-red' : 'lcars-pill-outline'
                  }`}
                >
                  OFF
                </button>
              </div>
            </div>
          </section>

          {/* Data Source: Live LMS vs Enterprise Sim */}
          <section aria-label="LMS Mainframe Telemetry Source">
            <h2 className="lcars-display mb-2.5 text-sm font-bold uppercase tracking-[0.14em] text-[var(--lcars-gold)]">
              05 // TELEMETRY DATA SOURCE
            </h2>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <button
                type="button"
                aria-pressed={!isDemoMode}
                onClick={() => {
                  triggerChirp('confirm');
                  if (isDemoMode) disableDemoMode();
                }}
                className={`min-w-0 whitespace-normal rounded-2xl border p-3.5 text-left transition-all ${
                  !isDemoMode
                    ? 'border-[var(--lcars-cyan)] bg-[#0c1926] ring-1 ring-[var(--lcars-cyan)]'
                    : 'border-[var(--lcars-border)] bg-[#070b12] hover:border-[var(--lcars-cyan)]/60'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="lcars-display text-sm font-bold uppercase tracking-[0.08em] text-[var(--lcars-text)]">
                    LIVE LYRION MUSIC SERVER
                  </span>
                  {!isDemoMode && (
                    <span className="lcars-badge lcars-badge-cyan shrink-0">LINKED</span>
                  )}
                </div>
                <p className="mt-1 text-xs leading-relaxed text-[var(--lcars-text-muted)]">
                  Same-origin <code className="lcars-mono text-[var(--lcars-cyan)]">/jsonrpc.js</code> uplink for live LMS hardware and Squeezebox decks.
                </p>
              </button>

              <button
                type="button"
                aria-pressed={isDemoMode}
                onClick={() => {
                  triggerChirp('engage');
                  if (!isDemoMode) enableDemoMode();
                }}
                className={`min-w-0 whitespace-normal rounded-2xl border p-3.5 text-left transition-all ${
                  isDemoMode
                    ? 'border-[var(--lcars-lavender)] bg-[#191224] ring-1 ring-[var(--lcars-lavender)]'
                    : 'border-[var(--lcars-border)] bg-[#070b12] hover:border-[var(--lcars-lavender)]/60'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="lcars-display flex items-center gap-1.5 text-sm font-bold uppercase tracking-[0.08em] text-[var(--lcars-text)]">
                    <Sparkles className="h-4 w-4 text-[var(--lcars-lavender)]" aria-hidden="true" />
                    ENTERPRISE-D SIMULATION CORE
                  </span>
                  {isDemoMode && (
                    <span className="lcars-badge lcars-badge-lavender shrink-0">ACTIVE</span>
                  )}
                </div>
                <p className="mt-1 text-xs leading-relaxed text-[var(--lcars-text-muted)]">
                  4 virtual Enterprise-D audio decks, Starfleet Hi-Res FLAC archive, and simulated subspace radio.
                </p>
              </button>
            </div>
          </section>

          {/* Installed LMS Skins Quick-Switcher */}
          <SkinSwitcher />
        </div>
      </div>
    </dialog>
  );
};
