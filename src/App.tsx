import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ConnectionBanner,
  LcarsHeaderControls,
  LcarsPlayerPickerDialog,
  LcarsSettingsDialog,
  LcarsTransportDeck,
  ToastAnnouncer,
} from '@/components/deck';
import {
  LcarsBootOverlay,
  LcarsFrameShell,
  LcarsScreensaver,
  type LcarsSidebarTelemetry,
} from '@/components/lcars';
import { computeTngStardate } from '@/lms/stardate';
import { useLms } from '@/state';
import {
  ArchiveVaultView,
  BridgeDeckView,
  DeckRoutingView,
  EngineeringOpsView,
  SequenceQueueView,
  SubspaceCommsView,
  type ArchiveJumpTarget,
  type DeckSectionId,
} from '@/views';

interface NavSectionSpec {
  id: DeckSectionId;
  code: string;
  label: string;
  mobileLabel: string;
  pillClass: string;
  shortcut: string;
}

const NAV_SECTIONS: NavSectionSpec[] = [
  {
    id: 'bridge',
    code: '47-01',
    label: 'BRIDGE',
    mobileLabel: 'BRIDGE',
    pillClass: 'lcars-pill-peach',
    shortcut: '1',
  },
  {
    id: 'comms',
    code: '47-02',
    label: 'COMMS',
    mobileLabel: 'COMMS',
    pillClass: 'lcars-pill-cyan',
    shortcut: '2',
  },
  {
    id: 'library',
    code: '47-03',
    label: 'LIBRARY',
    mobileLabel: 'LIBRARY',
    pillClass: 'lcars-pill-gold',
    shortcut: '3',
  },
  {
    id: 'routing',
    code: '47-04',
    label: 'ROUTING',
    mobileLabel: 'DECKS',
    pillClass: 'lcars-pill-lavender',
    shortcut: '4',
  },
  {
    id: 'sequence',
    code: '47-05',
    label: 'SEQUENCE',
    mobileLabel: 'QUEUE',
    pillClass: 'lcars-pill-blue',
    shortcut: '5',
  },
  {
    id: 'ops',
    code: '47-06',
    label: 'ENG OPS',
    mobileLabel: 'OPS',
    pillClass: 'lcars-pill-peach',
    shortcut: '6',
  },
];

const KEYBOARD_SEEK_DEBOUNCE_MS = 220;

export const App: React.FC = () => {
  const {
    connectionStatus,
    players,
    activePlayer,
    activeGroup,
    status,
    getElapsedTime,
    rescanProgress,
    preferences,
    updatePreferences,
    playbackControl,
    seek,
    setMute,
    setGroupMute,
    screensaverActive,
    engageScreensaver,
    dismissScreensaver,
    setBootOverlayActive,
    triggerChirp,
  } = useLms();

  const [section, setSection] = useState<DeckSectionId>('bridge');
  const [archiveJump, setArchiveJump] = useState<ArchiveJumpTarget | null>(null);
  const [stardate, setStardate] = useState<string>(() => computeTngStardate());
  const [bootActive, setBootActive] = useState<boolean>(() => preferences.bootSequence);
  const [settingsOpen, setSettingsOpen] = useState<boolean>(false);
  const [playerPickerOpen, setPlayerPickerOpen] = useState<boolean>(false);
  const [isSeeking, setIsSeeking] = useState<boolean>(false);

  // Sync boot overlay flag into LmsContext so screensaver never auto-engages over boot
  useEffect(() => {
    setBootOverlayActive(bootActive);
  }, [bootActive, setBootOverlayActive]);

  // Live TNG Stardate clock (refreshed every 30 seconds)
  useEffect(() => {
    const updateClock = () => setStardate(computeTngStardate());
    const timer = setInterval(updateClock, 30_000);
    return () => clearInterval(timer);
  }, []);

  const handleSelectSection = useCallback(
    (next: DeckSectionId) => {
      triggerChirp('nav');
      setSection(next);
    },
    [triggerChirp],
  );

  const handleJumpToLibrary = useCallback((target: ArchiveJumpTarget) => {
    setArchiveJump(target);
    setSection('library');
  }, []);

  const handleConsumeArchiveJump = useCallback(() => {
    setArchiveJump(null);
  }, []);

  // Debounced keyboard ArrowLeft/ArrowRight seek accumulator
  const kbSeekTargetRef = useRef<number | null>(null);
  const kbSeekTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    return () => {
      if (kbSeekTimerRef.current) {
        clearTimeout(kbSeekTimerRef.current);
      }
    };
  }, []);

  // Latest values ref so global keydown listener NEVER rebinds 4x/sec
  const keyStateRef = useRef({
    bootActive,
    screensaverActive,
    settingsOpen,
    playerPickerOpen,
    hasPlayer: Boolean(activePlayer),
    duration: status?.duration ?? 0,
    activeGroup,
  });
  keyStateRef.current = {
    bootActive,
    screensaverActive,
    settingsOpen,
    playerPickerOpen,
    hasPlayer: Boolean(activePlayer),
    duration: status?.duration ?? 0,
    activeGroup,
  };

  // Guarded global keyboard shortcuts (bound once per callback stability, zero 4 Hz rebind!)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const ks = keyStateRef.current;
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
      if (ks.bootActive || ks.screensaverActive || ks.settingsOpen || ks.playerPickerOpen) return;
      if (typeof document !== 'undefined' && document.querySelector('dialog[open]')) {
        return;
      }

      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        target?.isContentEditable
      ) {
        return;
      }

      if (e.code === 'Space' || e.key === ' ') {
        if (target?.closest('button, a, summary, [role="button"], [role="tab"]')) return;
        if (!ks.hasPlayer || e.repeat) return;
        e.preventDefault();
        triggerChirp('engage');
        void playbackControl('toggle');
        return;
      }

      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        if (target?.closest('[role="tab"]')) return;
        if (!ks.hasPlayer || ks.duration <= 0) return;
        e.preventDefault();
        const delta = e.key === 'ArrowRight' ? 10 : -10;
        const base = kbSeekTargetRef.current ?? getElapsedTime();
        const nextSec = Math.max(0, Math.min(ks.duration, base + delta));
        kbSeekTargetRef.current = nextSec;
        triggerChirp('tap');
        if (kbSeekTimerRef.current) {
          clearTimeout(kbSeekTimerRef.current);
        }
        kbSeekTimerRef.current = setTimeout(() => {
          kbSeekTimerRef.current = null;
          const committed = kbSeekTargetRef.current;
          kbSeekTargetRef.current = null;
          if (committed !== null) {
            void seek(committed);
          }
        }, KEYBOARD_SEEK_DEBOUNCE_MS);
        return;
      }

      const lower = e.key.toLowerCase();
      if (lower === 'm') {
        if (!ks.hasPlayer || e.repeat) return;
        e.preventDefault();
        triggerChirp('tap');
        if (ks.activeGroup?.isGroup) {
          void setGroupMute(
            ks.activeGroup.members.map((m) => m.id),
            !ks.activeGroup.allMuted,
          );
        } else {
          void setMute('toggle');
        }
        return;
      }

      if (lower === 's') {
        if (e.repeat) return;
        e.preventDefault();
        triggerChirp('engage');
        engageScreensaver();
        return;
      }

      if (!e.repeat) {
        const numMatch = NAV_SECTIONS.find((item) => item.shortcut === e.key);
        if (numMatch) {
          e.preventDefault();
          handleSelectSection(numMatch.id);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    getElapsedTime,
    playbackControl,
    seek,
    setMute,
    setGroupMute,
    engageScreensaver,
    handleSelectSection,
    triggerChirp,
  ]);

  const alertState: 'normal' | 'amber' | 'red' = useMemo(() => {
    if (
      preferences.theme === 'redalert' ||
      connectionStatus === 'error' ||
      connectionStatus === 'auth_error'
    ) {
      return 'red';
    }
    if (connectionStatus === 'disconnected' || Boolean(rescanProgress?.rescanning)) {
      return 'amber';
    }
    return 'normal';
  }, [preferences.theme, connectionStatus, rescanProgress?.rescanning]);

  const sidebarTelemetry: LcarsSidebarTelemetry = useMemo(
    () => ({
      bitrate: status?.currentTrack?.telemetry.bitrateLabel,
      sampleRate: status?.currentTrack?.sampleRate,
      playerCount: players.length,
      syncCount: activeGroup?.isGroup ? activeGroup.members.length : players.length > 0 ? 1 : 0,
      queueCount: status?.playlistTracks ?? 0,
      volume: status?.volume ?? activePlayer?.volume ?? 0,
      playing: status?.mode === 'play',
    }),
    [status, players.length, activeGroup, activePlayer?.volume],
  );

  const desktopSidebarNav = (
    <nav aria-label="LCARS Main Sections" className="flex w-full flex-col gap-[6px]">
      {NAV_SECTIONS.map((item) => {
        const active = section === item.id;
        return (
          <button
            key={item.id}
            type="button"
            aria-current={active ? 'page' : undefined}
            onClick={() => handleSelectSection(item.id)}
            className={`lcars-spine-pill ${
              active ? 'lcars-pill-active' : item.pillClass
            }`}
          >
            <span className="lcars-mono text-[10px] font-bold">
              {item.code}
            </span>
            <span className="lcars-display text-sm font-bold tracking-[0.08em]">
              {item.label}
            </span>
          </button>
        );
      })}
    </nav>
  );

  return (
    <>
      <LcarsFrameShell
        theme={preferences.theme}
        consoleFrame={preferences.consoleFrame}
        motionEffects={preferences.motionEffects}
        suspendCascade={screensaverActive}
        alertState={alertState}
        stardate={stardate}
        topTitle="LCARS 47 // AUDIO DECK"
        topRightSlot={
          <LcarsHeaderControls
            onOpenPlayerPicker={() => setPlayerPickerOpen(true)}
            playerPickerOpen={playerPickerOpen}
            onOpenSettings={() => setSettingsOpen(true)}
            onJumpToOps={() => handleSelectSection('ops')}
          />
        }
        sidebarSlot={desktopSidebarNav}
        sidebarTelemetry={sidebarTelemetry}
        footerSlot={<LcarsTransportDeck onScrubStateChange={setIsSeeking} />}
      >
        {/* Compact 6-Section Mobile Navigation Grid (< md, zero overflow at 390px) */}
        <nav
          aria-label="LCARS Compact Sections"
          className="mb-2 grid shrink-0 grid-cols-3 gap-1 sm:grid-cols-6 md:hidden"
        >
          {NAV_SECTIONS.map((item) => {
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => handleSelectSection(item.id)}
                className={`lcars-pill min-h-[34px] min-w-0 truncate px-1.5 py-1 text-center text-[11px] font-bold tracking-[0.04em] ${
                  active ? `${item.pillClass} lcars-pill-active` : 'lcars-pill-outline'
                }`}
              >
                {item.mobileLabel}
              </button>
            );
          })}
        </nav>

        <main
          aria-label="LCARS Main Console"
          className="lcars-scroll flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto pb-2 pr-1"
        >
          <ConnectionBanner />

          <div className="flex min-w-0 flex-1 flex-col">
            {section === 'bridge' && (
              <BridgeDeckView
                isSeeking={isSeeking}
                suspendCanvas={screensaverActive}
                onNavigate={handleSelectSection}
                onJumpToArchive={handleJumpToLibrary}
              />
            )}
            {section === 'comms' && <SubspaceCommsView />}
            {section === 'library' && (
              <ArchiveVaultView
                jumpTarget={archiveJump}
                onConsumeJumpTarget={handleConsumeArchiveJump}
              />
            )}
            {section === 'routing' && <DeckRoutingView />}
            {section === 'sequence' && <SequenceQueueView />}
            {section === 'ops' && <EngineeringOpsView />}
          </div>
        </main>
      </LcarsFrameShell>

      <ToastAnnouncer />

      <LcarsPlayerPickerDialog
        open={playerPickerOpen}
        onClose={() => setPlayerPickerOpen(false)}
        onOpenRouting={() => handleSelectSection('routing')}
      />

      <LcarsSettingsDialog
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        onReplayBoot={() => setBootActive(true)}
      />

      <LcarsBootOverlay
        active={bootActive}
        theme={preferences.theme}
        stardate={stardate}
        audioChirps={preferences.audioChirps}
        onComplete={() => setBootActive(false)}
        onDisableFuture={() => {
          updatePreferences({ bootSequence: false });
          setBootActive(false);
        }}
      />

      <LcarsScreensaver active={screensaverActive} onDismiss={dismissScreensaver} />
    </>
  );
};

export default App;
