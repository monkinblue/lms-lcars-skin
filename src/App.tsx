import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ConnectionBanner,
  LcarsHeaderControls,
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
    id: 'archive',
    code: '47-02',
    label: 'ARCHIVE',
    mobileLabel: 'VAULT',
    pillClass: 'lcars-pill-gold',
    shortcut: '2',
  },
  {
    id: 'routing',
    code: '47-03',
    label: 'ROUTING',
    mobileLabel: 'DECKS',
    pillClass: 'lcars-pill-lavender',
    shortcut: '3',
  },
  {
    id: 'sequence',
    code: '47-04',
    label: 'SEQUENCE',
    mobileLabel: 'QUEUE',
    pillClass: 'lcars-pill-blue',
    shortcut: '4',
  },
  {
    id: 'ops',
    code: '47-05',
    label: 'ENG OPS',
    mobileLabel: 'OPS',
    pillClass: 'lcars-pill-cyan',
    shortcut: '5',
  },
];

export const App: React.FC = () => {
  const {
    connectionStatus,
    players,
    activePlayer,
    activeGroup,
    status,
    elapsedTime,
    rescanProgress,
    preferences,
    updatePreferences,
    playbackControl,
    seek,
    setMute,
    screensaverActive,
    engageScreensaver,
    dismissScreensaver,
    triggerChirp,
  } = useLms();

  const [section, setSection] = useState<DeckSectionId>('bridge');
  const [stardate, setStardate] = useState<string>(() => computeTngStardate());
  const [bootActive, setBootActive] = useState<boolean>(() => preferences.bootSequence);
  const [settingsOpen, setSettingsOpen] = useState<boolean>(false);
  const [isSeeking, setIsSeeking] = useState<boolean>(false);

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

  // Guarded global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
      if (bootActive || screensaverActive || settingsOpen) return;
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
        if (tag === 'BUTTON' || tag === 'A') return;
        e.preventDefault();
        triggerChirp('engage');
        void playbackControl('toggle');
        return;
      }

      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        const dur = status?.duration ?? 0;
        if (dur <= 0) return;
        e.preventDefault();
        const delta = e.key === 'ArrowRight' ? 10 : -10;
        const nextSec = Math.max(0, Math.min(dur, elapsedTime + delta));
        triggerChirp('tap');
        void seek(nextSec);
        return;
      }

      const lower = e.key.toLowerCase();
      if (lower === 'm') {
        e.preventDefault();
        triggerChirp('tap');
        void setMute('toggle');
        return;
      }

      if (lower === 's') {
        e.preventDefault();
        triggerChirp('engage');
        engageScreensaver();
        return;
      }

      const numMatch = NAV_SECTIONS.find((item) => item.shortcut === e.key);
      if (numMatch) {
        e.preventDefault();
        handleSelectSection(numMatch.id);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    bootActive,
    screensaverActive,
    settingsOpen,
    status?.duration,
    elapsedTime,
    playbackControl,
    seek,
    setMute,
    engageScreensaver,
    handleSelectSection,
    triggerChirp,
  ]);

  const alertState: 'normal' | 'amber' | 'red' = useMemo(() => {
    if (preferences.theme === 'redalert' || connectionStatus === 'error') {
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
        alertState={alertState}
        stardate={stardate}
        topTitle="LCARS 47 // AUDIO DECK"
        topRightSlot={
          <LcarsHeaderControls
            onOpenSettings={() => setSettingsOpen(true)}
            onJumpToOps={() => handleSelectSection('ops')}
          />
        }
        sidebarSlot={desktopSidebarNav}
        sidebarTelemetry={sidebarTelemetry}
        footerSlot={<LcarsTransportDeck onScrubStateChange={setIsSeeking} />}
      >
        {/* Compact 5-Column Mobile Navigation Strip (< md) — fits 390px cleanly with zero clipping */}
        <nav
          aria-label="LCARS Compact Sections"
          className="mb-2 grid shrink-0 grid-cols-5 gap-1 md:hidden"
        >
          {NAV_SECTIONS.map((item) => {
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => handleSelectSection(item.id)}
                className={`lcars-pill min-h-[34px] min-w-0 truncate px-1 py-1 text-center text-[11px] font-bold tracking-[0.04em] ${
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

          <div className="min-w-0 flex-1">
            {section === 'bridge' && (
              <BridgeDeckView isSeeking={isSeeking} onNavigate={handleSelectSection} />
            )}
            {section === 'archive' && <ArchiveVaultView />}
            {section === 'routing' && <DeckRoutingView />}
            {section === 'sequence' && <SequenceQueueView />}
            {section === 'ops' && <EngineeringOpsView />}
          </div>
        </main>
      </LcarsFrameShell>

      <ToastAnnouncer />

      <LcarsSettingsDialog
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        onReplayBoot={() => setBootActive(true)}
      />

      <LcarsBootOverlay
        active={bootActive}
        theme={preferences.theme}
        stardate={stardate}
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
