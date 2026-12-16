import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import {
  BookmarkPlus,
  ChevronDown,
  Crown,
  Link2,
  Power,
  RefreshCw,
  Trash2,
  Unlink,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { EnterpriseMsdPanel } from '@/components/lcars';
import type { Player, SyncGroup } from '@/lms/types';
import { useLms } from '@/state';

const VOLUME_THROTTLE_MS = 85;

interface GroupMasterSliderProps {
  group: SyncGroup;
  onMasterVolume: (baseVolumes: Record<string, number>, target: number) => Promise<void>;
  onGroupMute: (memberIds: string[], muted: boolean) => Promise<void>;
  onChirp: (kind?: 'tap' | 'confirm') => void;
}

const GroupMasterSlider: React.FC<GroupMasterSliderProps> = ({
  group,
  onMasterVolume,
  onGroupMute,
  onChirp,
}) => {
  const [draggingVal, setDraggingVal] = useState<number | null>(null);
  const draggingValRef = useRef<number | null>(null);
  const pointerDraggingRef = useRef<boolean>(false);
  const baseVolsRef = useRef<Record<string, number> | null>(null);
  const lastSentAtRef = useRef<number>(0);
  const pendingValRef = useRef<number | null>(null);
  const trailingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearTrailing = useCallback(() => {
    if (trailingTimerRef.current) {
      clearTimeout(trailingTimerRef.current);
      trailingTimerRef.current = null;
    }
    pendingValRef.current = null;
  }, []);

  useEffect(() => {
    clearTrailing();
    pointerDraggingRef.current = false;
    draggingValRef.current = null;
    setDraggingVal(null);
    baseVolsRef.current = null;
  }, [group.id, clearTrailing]);

  useEffect(() => clearTrailing, [clearTrailing]);

  const displayed = draggingVal ?? group.averageVolume;

  const ensureSnapshot = useCallback(() => {
    if (!baseVolsRef.current) {
      const unmuted = group.members.filter((m) => !m.muted);
      const targets = unmuted.length > 0 ? unmuted : group.members;
      const snap: Record<string, number> = {};
      for (const m of targets) {
        snap[m.id] = m.volume;
      }
      baseVolsRef.current = snap;
    }
  }, [group.members]);

  const sendNow = useCallback(
    (val: number) => {
      lastSentAtRef.current = Date.now();
      ensureSnapshot();
      if (baseVolsRef.current) {
        void onMasterVolume(baseVolsRef.current, val);
      }
    },
    [ensureSnapshot, onMasterVolume],
  );

  const commit = useCallback(
    (val: number, force = false) => {
      if (force) {
        clearTrailing();
        sendNow(val);
        return;
      }
      const now = Date.now();
      const elapsed = now - lastSentAtRef.current;
      if (elapsed >= VOLUME_THROTTLE_MS) {
        clearTrailing();
        sendNow(val);
        return;
      }
      pendingValRef.current = val;
      if (!trailingTimerRef.current) {
        trailingTimerRef.current = setTimeout(() => {
          trailingTimerRef.current = null;
          const latest = pendingValRef.current;
          pendingValRef.current = null;
          if (latest !== null) {
            sendNow(latest);
          }
        }, VOLUME_THROTTLE_MS - elapsed);
      }
    },
    [clearTrailing, sendNow],
  );

  const finishDrag = useCallback(
    (explicitVal?: number) => {
      const finalVal = explicitVal ?? draggingValRef.current;
      pointerDraggingRef.current = false;
      draggingValRef.current = null;
      if (finalVal !== null) {
        commit(finalVal, true);
      }
      setDraggingVal(null);
      baseVolsRef.current = null;
    },
    [commit],
  );

  useEffect(() => {
    if (draggingVal === null || typeof window === 'undefined') return;
    const onGlobalRelease = () => {
      if (pointerDraggingRef.current) {
        finishDrag();
      }
    };
    window.addEventListener('pointerup', onGlobalRelease);
    window.addEventListener('pointercancel', onGlobalRelease);
    return () => {
      window.removeEventListener('pointerup', onGlobalRelease);
      window.removeEventListener('pointercancel', onGlobalRelease);
    };
  }, [draggingVal, finishDrag]);

  return (
    <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[var(--lcars-gold)]/45 bg-[#0a0f1a] px-3.5 py-2.5">
      <button
        type="button"
        aria-pressed={group.allMuted}
        onClick={() => {
          onChirp('tap');
          void onGroupMute(
            group.members.map((m) => m.id),
            !group.allMuted,
          );
        }}
        className={`lcars-pill inline-flex min-h-[34px] shrink-0 items-center gap-1.5 px-3 text-xs font-bold tracking-[0.06em] ${
          group.allMuted ? 'lcars-pill-red' : 'lcars-pill-gold'
        }`}
      >
        {group.allMuted ? (
          <VolumeX className="h-4 w-4" aria-hidden="true" />
        ) : (
          <Volume2 className="h-4 w-4" aria-hidden="true" />
        )}
        <span>{group.allMuted ? 'UNMUTE BUS' : 'MUTE BUS'}</span>
      </button>

      <div className="min-w-[180px] flex-1">
        <div className="flex items-center justify-between text-[11px] uppercase tracking-[0.12em]">
          <span className="lcars-mono text-[var(--lcars-gold)]">
            PROPORTIONAL MASTER GROUP GAIN ({group.members.length} DECKS)
          </span>
          <span className="lcars-mono font-bold text-[var(--lcars-text)]">
            {displayed}%
          </span>
        </div>
        <input
          type="range"
          min={0}
          max={100}
          step={1}
          value={displayed}
          aria-label={`Master group gain for ${group.leader.name} sync group`}
          aria-valuetext={`${displayed}%`}
          style={
            {
              '--slider-progress': `${displayed}%`,
            } as React.CSSProperties
          }
          onPointerDown={() => {
            pointerDraggingRef.current = true;
            ensureSnapshot();
          }}
          onKeyDown={() => ensureSnapshot()}
          onChange={(e) => {
            const v = Number(e.target.value);
            draggingValRef.current = v;
            setDraggingVal(v);
            commit(v, false);
          }}
          onPointerUp={(e) => finishDrag(Number(e.currentTarget.value))}
          onKeyUp={(e) => finishDrag(Number(e.currentTarget.value))}
          onBlur={(e) => {
            if (draggingValRef.current !== null) {
              finishDrag(Number(e.currentTarget.value));
            }
          }}
          className="lcars-range lcars-range-gold w-full"
        />
      </div>
    </div>
  );
};

interface DeckVolumeSliderProps {
  deck: Player;
  onSetVolume: (vol: number, playerId: string) => Promise<void>;
}

const DeckVolumeSlider: React.FC<DeckVolumeSliderProps> = ({ deck, onSetVolume }) => {
  const [localVol, setLocalVol] = useState<number | null>(null);
  const localVolRef = useRef<number | null>(null);
  const pointerDraggingRef = useRef<boolean>(false);
  const lastSentAtRef = useRef<number>(0);
  const pendingValRef = useRef<number | null>(null);
  const trailingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearTrailing = useCallback(() => {
    if (trailingTimerRef.current) {
      clearTimeout(trailingTimerRef.current);
      trailingTimerRef.current = null;
    }
    pendingValRef.current = null;
  }, []);

  useEffect(() => clearTrailing, [clearTrailing]);

  const displayed = localVol ?? deck.volume;

  const sendNow = useCallback(
    (val: number) => {
      lastSentAtRef.current = Date.now();
      void onSetVolume(val, deck.id);
    },
    [deck.id, onSetVolume],
  );

  const commit = useCallback(
    (val: number, force = false) => {
      if (force) {
        clearTrailing();
        sendNow(val);
        return;
      }
      const now = Date.now();
      const elapsed = now - lastSentAtRef.current;
      if (elapsed >= VOLUME_THROTTLE_MS) {
        clearTrailing();
        sendNow(val);
        return;
      }
      pendingValRef.current = val;
      if (!trailingTimerRef.current) {
        trailingTimerRef.current = setTimeout(() => {
          trailingTimerRef.current = null;
          const latest = pendingValRef.current;
          pendingValRef.current = null;
          if (latest !== null) {
            sendNow(latest);
          }
        }, VOLUME_THROTTLE_MS - elapsed);
      }
    },
    [clearTrailing, sendNow],
  );

  const finishDrag = useCallback(
    (explicitVal?: number) => {
      const finalVal = explicitVal ?? localVolRef.current;
      pointerDraggingRef.current = false;
      localVolRef.current = null;
      if (finalVal !== null) {
        commit(finalVal, true);
      }
      setLocalVol(null);
    },
    [commit],
  );

  useEffect(() => {
    if (localVol === null || typeof window === 'undefined') return;
    const onGlobalRelease = () => {
      if (pointerDraggingRef.current) {
        finishDrag();
      }
    };
    window.addEventListener('pointerup', onGlobalRelease);
    window.addEventListener('pointercancel', onGlobalRelease);
    return () => {
      window.removeEventListener('pointerup', onGlobalRelease);
      window.removeEventListener('pointercancel', onGlobalRelease);
    };
  }, [localVol, finishDrag]);

  return (
    <div className="min-w-0 flex-1">
      <div className="flex items-center justify-between text-[10px] uppercase tracking-[0.12em]">
        <span className="lcars-mono text-[var(--lcars-text-muted)]">DECK GAIN</span>
        <span className="lcars-mono font-semibold text-[var(--lcars-cyan)]">
          {deck.muted ? 'MUTED' : `${displayed}%`}
        </span>
      </div>
      <input
        type="range"
        min={0}
        max={100}
        step={1}
        disabled={!deck.connected}
        value={displayed}
        aria-label={`${deck.name} volume`}
        aria-valuetext={deck.muted ? 'Muted' : `${displayed}%`}
        style={
          {
            '--slider-progress': `${displayed}%`,
          } as React.CSSProperties
        }
        onPointerDown={() => {
          pointerDraggingRef.current = true;
        }}
        onChange={(e) => {
          const v = Number(e.target.value);
          localVolRef.current = v;
          setLocalVol(v);
          commit(v, false);
        }}
        onPointerUp={(e) => finishDrag(Number(e.currentTarget.value))}
        onKeyUp={(e) => finishDrag(Number(e.currentTarget.value))}
        onBlur={(e) => {
          if (localVolRef.current !== null) {
            finishDrag(Number(e.currentTarget.value));
          }
        }}
        className="lcars-range w-full"
      />
    </div>
  );
};

interface DeckPickerDialogProps {
  open: boolean;
  eyebrow: string;
  title: string;
  players: Player[];
  selectedId: string;
  onSelect: (playerId: string) => void;
  onClose: () => void;
  onChirp: (kind?: 'tap' | 'confirm') => void;
}

const DeckPickerDialog: React.FC<DeckPickerDialogProps> = ({
  open,
  eyebrow,
  title,
  players,
  selectedId,
  onSelect,
  onClose,
  onChirp,
}) => {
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
      onChirp('tap');
      dialog.close('cancel');
    }
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={handleBackdropClick}
      className="lcars-dialog w-[min(92vw,520px)] max-h-[82dvh]"
    >
      <div className="flex max-h-[82dvh] flex-col">
        <div className="flex items-center justify-between gap-3 border-b border-[var(--lcars-border)] px-5 py-3.5">
          <div className="min-w-0">
            <p className="lcars-mono text-[10px] uppercase tracking-[0.18em] text-[var(--lcars-peach)]">
              {eyebrow}
            </p>
            <h2
              id={titleId}
              className="lcars-display truncate text-xl font-bold uppercase tracking-[0.06em] text-[var(--lcars-text)]"
            >
              {title}
            </h2>
          </div>
          <button
            type="button"
            aria-label="Close deck selector"
            onClick={() => {
              onChirp('tap');
              dialogRef.current?.close('close');
            }}
            className="lcars-pill lcars-pill-peach inline-flex min-h-[34px] shrink-0 items-center gap-1 px-3.5 text-xs font-bold tracking-[0.08em]"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
            <span>CLOSE</span>
          </button>
        </div>

        <div className="lcars-scroll flex flex-1 flex-col gap-2 overflow-y-auto px-5 py-4">
          {players.map((p) => {
            const isSelected = p.id.toLowerCase() === selectedId.toLowerCase();
            return (
              <button
                key={p.id}
                type="button"
                aria-pressed={isSelected}
                onClick={() => {
                  onChirp('confirm');
                  onSelect(p.id);
                  dialogRef.current?.close('select');
                }}
                className={`flex min-w-0 items-center justify-between gap-3 rounded-2xl border px-3.5 py-2.5 text-left transition-all ${
                  isSelected
                    ? 'border-[var(--lcars-gold)] bg-[#141c2c] ring-1 ring-[var(--lcars-gold)]'
                    : 'border-[var(--lcars-border)] bg-[#070b12] hover:border-[var(--lcars-cyan)]/70'
                }`}
              >
                <div className="flex min-w-0 flex-1 items-center gap-2.5">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{
                      backgroundColor: isSelected
                        ? 'var(--lcars-gold)'
                        : p.isPlaying
                          ? 'var(--lcars-cyan)'
                          : 'var(--lcars-peach)',
                    }}
                    aria-hidden="true"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="lcars-display truncate text-sm font-bold uppercase tracking-[0.05em] text-[var(--lcars-text)]">
                      {p.name}
                    </p>
                    <p className="lcars-mono truncate text-[10px] text-[var(--lcars-text-muted)]">
                      {p.modelName || p.model} · {p.muted ? 'MUTED' : `${Math.round(p.volume)}%`}
                      {p.isPlaying ? ' · PLAYING' : !p.power ? ' · STANDBY' : ''}
                    </p>
                  </div>
                </div>
                {isSelected && (
                  <span className="lcars-badge lcars-badge-gold shrink-0">SELECTED</span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </dialog>
  );
};

export const DeckRoutingView: React.FC = () => {
  const {
    players,
    syncGroups,
    activePlayerId,
    activePlayer,
    status,
    preferences,
    selectPlayer,
    syncRoomToLeader,
    unsyncRoom,
    toggleRoomSync,
    switchGroupLeader,
    groupAllRooms,
    ungroupAllRooms,
    setGroupMasterVolume,
    setGroupMute,
    setVolume,
    setMute,
    setPower,
    saveRoomPreset,
    applyRoomPreset,
    deleteRoomPreset,
    refreshNow,
    triggerChirp,
  } = useLms();

  const [linkAllLeaderId, setLinkAllLeaderId] = useState<string>('');
  const [joinTargetByDeck, setJoinTargetByDeck] = useState<Record<string, string>>({});
  const [deckPickerState, setDeckPickerState] = useState<
    | { kind: 'master' }
    | { kind: 'join'; deckId: string; deckName: string }
    | null
  >(null);
  const [presetName, setPresetName] = useState<string>('');
  const [includeVolumes, setIncludeVolumes] = useState<boolean>(true);

  const connectedPlayers = players.filter((p) => p.connected);
  const syncedGroups = syncGroups.filter((g) => g.isGroup);
  const standaloneGroups = syncGroups.filter((g) => !g.isGroup);
  const mode = status?.mode ?? activePlayer?.mode ?? 'stop';

  const effectiveLinkAllLeader =
    linkAllLeaderId ||
    activePlayer?.id ||
    connectedPlayers[0]?.id ||
    '';

  const effectiveLinkAllLeaderPlayer =
    connectedPlayers.find(
      (p) => p.id.toLowerCase() === effectiveLinkAllLeader.toLowerCase(),
    ) ?? connectedPlayers[0];

  const shortDeckName = (name?: string) => name?.split('//')[0]?.trim() || name || 'NONE';

  const handleSavePreset = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = presetName.trim();
    if (!cleaned) return;
    const saved = saveRoomPreset(cleaned, activePlayerId ?? undefined, includeVolumes);
    if (saved) {
      triggerChirp('confirm');
      setPresetName('');
    }
  };

  return (
    <div className="flex flex-col gap-3">
      {/* Top Header + Global Ship-Wide Sync Action Bar */}
      <section aria-label="MSD Acoustic Routing Controls" className="lcars-panel px-4 py-2.5">
        <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="lcars-badge lcars-badge-gold">47-04</span>
              <h1 className="lcars-display text-lg font-bold uppercase tracking-[0.12em] text-[var(--lcars-peach)]">
                ENTERPRISE-D MSD ACOUSTIC ROUTING &amp; SYNC MATRIX
              </h1>
            </div>
            <p className="mt-0.5 text-xs text-[var(--lcars-text-muted)]">
              Select any cutaway station to focus its deck. Linking always preserves the chosen Master deck&apos;s playback sequence.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              id="lcars-link-all-master"
              disabled={connectedPlayers.length < 2}
              aria-haspopup="dialog"
              aria-label={`Master deck for Link All: ${effectiveLinkAllLeaderPlayer?.name ?? 'None'}`}
              onClick={() => {
                triggerChirp('tap');
                setDeckPickerState({ kind: 'master' });
              }}
              className="lcars-pill lcars-pill-outline inline-flex min-h-[34px] max-w-[235px] items-center gap-1.5 px-3 text-xs font-bold tracking-[0.06em]"
            >
              <Crown className="h-3.5 w-3.5 shrink-0 text-[var(--lcars-gold)]" aria-hidden="true" />
              <span className="truncate">
                MASTER: {shortDeckName(effectiveLinkAllLeaderPlayer?.name)}
              </span>
              <ChevronDown className="h-3.5 w-3.5 shrink-0 opacity-80" aria-hidden="true" />
            </button>

            <button
              type="button"
              disabled={connectedPlayers.length < 2 || !effectiveLinkAllLeader}
              onClick={() => {
                triggerChirp('engage');
                void groupAllRooms(effectiveLinkAllLeader);
              }}
              className="lcars-pill lcars-pill-cyan inline-flex min-h-[34px] items-center gap-1.5 px-4 text-xs font-bold tracking-[0.08em]"
            >
              <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>LINK ALL DECKS</span>
            </button>

            <button
              type="button"
              disabled={syncedGroups.length === 0}
              onClick={() => {
                triggerChirp('tap');
                void ungroupAllRooms();
              }}
              className="lcars-pill lcars-pill-peach inline-flex min-h-[34px] items-center gap-1.5 px-4 text-xs font-bold tracking-[0.08em]"
            >
              <Unlink className="h-3.5 w-3.5" aria-hidden="true" />
              <span>ISOLATE ALL</span>
            </button>

            <button
              type="button"
              onClick={() => {
                triggerChirp('tap');
                void refreshNow();
              }}
              aria-label="Refresh deck telemetry"
              className="lcars-pill lcars-pill-outline inline-flex min-h-[34px] items-center gap-1 px-3 text-xs font-bold"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">SYNC SCAN</span>
            </button>
          </div>
        </div>
      </section>

      {/* Centerpiece Enterprise-D Master Systems Display Cutaway (Interactive Sync Bus) */}
      <section aria-label="USS Enterprise-D Master Systems Display" className="mx-auto w-full max-w-[960px]">
        <EnterpriseMsdPanel
          players={players}
          syncGroups={syncGroups}
          activePlayerId={activePlayerId}
          mode={mode}
          theme={preferences.theme}
          motionEffects={preferences.motionEffects}
          onSelectPlayer={(playerId) => {
            triggerChirp('tap');
            selectPlayer(playerId);
          }}
          onToggleSync={(playerId) => {
            const inMultiGroup = syncGroups.some(
              (g) =>
                g.isGroup &&
                g.members.some((m) => m.id.toLowerCase() === playerId.toLowerCase()),
            );
            if (inMultiGroup) {
              triggerChirp('tap');
              void unsyncRoom(playerId);
            } else {
              const targetLeader = activePlayerId ?? connectedPlayers[0]?.id;
              if (targetLeader && targetLeader.toLowerCase() !== playerId.toLowerCase()) {
                triggerChirp('engage');
                void toggleRoomSync(targetLeader, playerId);
              }
            }
          }}
          className="w-full"
        />
      </section>

      {/* Synced Deck Groups */}
      <section aria-label="Active Synced Deck Groups" className="flex flex-col gap-3">
        <div className="flex items-center justify-between px-1">
          <h2 className="lcars-display text-sm font-bold uppercase tracking-[0.14em] text-[var(--lcars-cyan)]">
            SYNCED ACOUSTIC BUSES ({syncedGroups.length})
          </h2>
        </div>

        {syncedGroups.length === 0 ? (
          <div className="lcars-panel p-5 text-xs text-[var(--lcars-text-muted)]">
            All decks are currently operating independently. Use <strong className="text-[var(--lcars-gold)]">LINK DECK</strong> below or <strong className="text-[var(--lcars-cyan)]">LINK ALL DECKS</strong> above to establish a synchronized ship-wide acoustic bus.
          </div>
        ) : (
          syncedGroups.map((group) => {
            const memberIds = group.members.map((m) => m.id);
            return (
              <div
                key={group.id}
                className="lcars-panel lcars-panel-bracket flex flex-col gap-3 p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="lcars-badge lcars-badge-cyan">
                      SYNC BUS · {group.members.length} DECKS
                    </span>
                    <h3 className="lcars-display text-base font-bold uppercase tracking-[0.06em] text-[var(--lcars-text)]">
                      LEAD: {group.leader.name}
                    </h3>
                  </div>
                  <span className="lcars-mono text-xs text-[var(--lcars-gold)]">
                    {group.isPlaying ? 'TRANSMITTING' : 'STANDBY'}
                  </span>
                </div>

                <GroupMasterSlider
                  group={group}
                  onMasterVolume={setGroupMasterVolume}
                  onGroupMute={setGroupMute}
                  onChirp={(k) => triggerChirp(k)}
                />

                <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
                  {group.members.map((deck) => {
                    const isLeader =
                      deck.id.toLowerCase() === group.leader.id.toLowerCase();
                    const isActive =
                      deck.id.toLowerCase() === activePlayerId?.toLowerCase();

                    return (
                      <div
                        key={deck.id}
                        className={`flex flex-col gap-2.5 rounded-2xl border p-3.5 ${
                          isActive
                            ? 'border-[var(--lcars-cyan)] bg-[#0a1624]'
                            : 'border-[var(--lcars-border)] bg-[#05080f]'
                        }`}
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={`lcars-badge ${
                                  isLeader ? 'lcars-badge-gold' : 'lcars-badge-lavender'
                                }`}
                              >
                                {isLeader ? 'MASTER' : 'FOLLOWER'}
                              </span>
                              {isActive && (
                                <span className="lcars-badge lcars-badge-cyan">FOCUSED</span>
                              )}
                            </div>
                            <p className="lcars-display mt-1 truncate text-base font-bold uppercase tracking-[0.05em] text-[var(--lcars-text)]">
                              {deck.name}
                            </p>
                            <p className="lcars-mono truncate text-[11px] text-[var(--lcars-text-muted)]">
                              {deck.modelName || deck.model} · {deck.ip || deck.id}
                            </p>
                          </div>

                          <button
                            type="button"
                            aria-label={`${deck.power ? 'Power off' : 'Power on'} ${deck.name}`}
                            aria-pressed={deck.power}
                            onClick={() => {
                              triggerChirp('tap');
                              void setPower(!deck.power, deck.id);
                            }}
                            className={`lcars-pill inline-flex min-h-[30px] items-center gap-1 px-2.5 text-[11px] font-bold ${
                              deck.power ? 'lcars-pill-cyan' : 'lcars-pill-outline'
                            }`}
                          >
                            <Power className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{deck.power ? 'ON' : 'STBY'}</span>
                          </button>
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            aria-label={deck.muted ? `Unmute ${deck.name}` : `Mute ${deck.name}`}
                            aria-pressed={deck.muted}
                            onClick={() => {
                              triggerChirp('tap');
                              void setMute('toggle', deck.id);
                            }}
                            className={`lcars-pill inline-flex min-h-[32px] shrink-0 items-center justify-center px-2.5 ${
                              deck.muted ? 'lcars-pill-red' : 'lcars-pill-outline'
                            }`}
                          >
                            {deck.muted ? (
                              <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />
                            ) : (
                              <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                            )}
                          </button>
                          <DeckVolumeSlider deck={deck} onSetVolume={setVolume} />
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 pt-1">
                          <button
                            type="button"
                            onClick={() => {
                              triggerChirp('tap');
                              selectPlayer(deck.id);
                            }}
                            className={`lcars-pill min-h-[30px] px-3 text-[11px] font-bold ${
                              isActive ? 'lcars-pill-cyan' : 'lcars-pill-outline'
                            }`}
                          >
                            {isActive ? 'ACTIVE DECK' : 'SELECT DECK'}
                          </button>

                          {!isLeader && (
                            <button
                              type="button"
                              onClick={() => {
                                triggerChirp('confirm');
                                void switchGroupLeader(memberIds, deck.id);
                              }}
                              className="lcars-pill lcars-pill-gold inline-flex min-h-[30px] items-center gap-1 px-3 text-[11px] font-bold"
                            >
                              <Crown className="h-3 w-3" aria-hidden="true" />
                              <span>ASSIGN MASTER</span>
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => {
                              triggerChirp('tap');
                              void unsyncRoom(deck.id);
                            }}
                            className="lcars-pill lcars-pill-peach inline-flex min-h-[30px] items-center gap-1 px-3 text-[11px] font-bold"
                          >
                            <Unlink className="h-3 w-3" aria-hidden="true" />
                            <span>ISOLATE</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })
        )}
      </section>

      {/* Standalone Decks */}
      <section aria-label="Standalone Audio Decks" className="flex flex-col gap-3">
        <h2 className="lcars-display px-1 text-sm font-bold uppercase tracking-[0.14em] text-[var(--lcars-gold)]">
          STANDALONE DECKS ({standaloneGroups.length})
        </h2>

        {standaloneGroups.length === 0 ? (
          <div className="lcars-panel p-5 text-xs text-[var(--lcars-text-muted)]">
            Every detected deck is currently assigned to an active sync group.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {standaloneGroups.map((group) => {
              const deck = group.leader;
              const isActive = deck.id.toLowerCase() === activePlayerId?.toLowerCase();
              const candidateLeaders = connectedPlayers.filter(
                (p) => p.id.toLowerCase() !== deck.id.toLowerCase(),
              );
              const selectedLeader =
                joinTargetByDeck[deck.id] ??
                (activePlayer && activePlayer.id.toLowerCase() !== deck.id.toLowerCase()
                  ? activePlayer.id
                  : candidateLeaders[0]?.id ?? '');

              return (
                <div
                  key={deck.id}
                  className={`lcars-panel flex flex-col gap-3 p-4 ${
                    isActive ? 'ring-1 ring-[var(--lcars-cyan)]' : ''
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`lcars-badge ${
                            deck.connected ? 'lcars-badge-gold' : 'lcars-badge-red'
                          }`}
                        >
                          {deck.connected ? 'ISOLATED' : 'OFFLINE'}
                        </span>
                        {deck.isPlaying && (
                          <span className="lcars-badge lcars-badge-cyan">PLAYING</span>
                        )}
                        {isActive && (
                          <span className="lcars-badge lcars-badge-lavender">ACTIVE</span>
                        )}
                      </div>
                      <h3 className="lcars-display mt-1 truncate text-base font-bold uppercase tracking-[0.05em] text-[var(--lcars-text)]">
                        {deck.name}
                      </h3>
                      <p className="lcars-mono truncate text-[11px] text-[var(--lcars-text-muted)]">
                        {deck.modelName || deck.model} · {deck.ip || deck.id}
                      </p>
                    </div>

                    <button
                      type="button"
                      aria-label={`${deck.power ? 'Power off' : 'Power on'} ${deck.name}`}
                      aria-pressed={deck.power}
                      onClick={() => {
                        triggerChirp('tap');
                        void setPower(!deck.power, deck.id);
                      }}
                      className={`lcars-pill inline-flex min-h-[30px] items-center gap-1 px-2.5 text-[11px] font-bold ${
                        deck.power ? 'lcars-pill-cyan' : 'lcars-pill-outline'
                      }`}
                    >
                      <Power className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{deck.power ? 'ON' : 'STBY'}</span>
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      aria-label={deck.muted ? `Unmute ${deck.name}` : `Mute ${deck.name}`}
                      aria-pressed={deck.muted}
                      onClick={() => {
                        triggerChirp('tap');
                        void setMute('toggle', deck.id);
                      }}
                      className={`lcars-pill inline-flex min-h-[32px] shrink-0 items-center justify-center px-2.5 ${
                        deck.muted ? 'lcars-pill-red' : 'lcars-pill-outline'
                      }`}
                    >
                      {deck.muted ? (
                        <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                    </button>
                    <DeckVolumeSlider deck={deck} onSetVolume={setVolume} />
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        triggerChirp('tap');
                        selectPlayer(deck.id);
                      }}
                      className={`lcars-pill min-h-[32px] px-3 text-[11px] font-bold ${
                        isActive ? 'lcars-pill-cyan' : 'lcars-pill-outline'
                      }`}
                    >
                      {isActive ? 'ACTIVE' : 'SELECT'}
                    </button>

                    {candidateLeaders.length > 0 && deck.connected && (
                      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          id={`join-leader-${deck.id}`}
                          aria-haspopup="dialog"
                          aria-label={`Target master deck to link ${deck.name} into`}
                          onClick={() => {
                            triggerChirp('tap');
                            setDeckPickerState({
                              kind: 'join',
                              deckId: deck.id,
                              deckName: deck.name,
                            });
                          }}
                          className="lcars-pill lcars-pill-outline inline-flex min-h-[32px] min-w-[120px] flex-1 items-center justify-between gap-1.5 px-3 text-[11px] font-bold"
                        >
                          <span className="truncate">
                            JOIN:{' '}
                            {shortDeckName(
                              candidateLeaders.find(
                                (c) => c.id.toLowerCase() === selectedLeader.toLowerCase(),
                              )?.name,
                            )}
                          </span>
                          <ChevronDown className="h-3.5 w-3.5 shrink-0 opacity-80" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          disabled={!selectedLeader}
                          onClick={() => {
                            if (!selectedLeader) return;
                            triggerChirp('engage');
                            void syncRoomToLeader(selectedLeader, deck.id);
                          }}
                          className="lcars-pill lcars-pill-gold inline-flex min-h-[32px] shrink-0 items-center gap-1 px-3 text-[11px] font-bold"
                        >
                          <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>LINK DECK</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Local Acoustic Routing Presets */}
      <section aria-label="Local Acoustic Routing Presets" className="lcars-panel lcars-panel-bracket p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="lcars-display text-sm font-bold uppercase tracking-[0.14em] text-[var(--lcars-lavender)]">
              LOCAL ACOUSTIC ROUTING PRESETS
            </h2>
            <p className="text-xs text-[var(--lcars-text-muted)]">
              Capture the active deck&apos;s current sync group topology &amp; relative gains for one-tap recall.
            </p>
          </div>
        </div>

        <form
          onSubmit={handleSavePreset}
          className="mb-4 flex flex-wrap items-center gap-2 rounded-2xl border border-[var(--lcars-border)] bg-[#05080f] p-3"
        >
          <input
            type="text"
            aria-label="New routing preset name"
            value={presetName}
            onChange={(e) => setPresetName(e.target.value)}
            placeholder="Preset designation (e.g. Bridge + Ten Forward Evening)"
            className="lcars-input min-w-[200px] flex-1 rounded-full px-3.5 py-1.5 text-xs"
          />
          <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-[var(--lcars-text)]">
            <input
              type="checkbox"
              checked={includeVolumes}
              onChange={(e) => setIncludeVolumes(e.target.checked)}
              className="h-4 w-4 accent-[var(--lcars-gold)]"
            />
            <span>Store gain levels</span>
          </label>
          <button
            type="submit"
            disabled={!presetName.trim() || !activePlayerId}
            className="lcars-pill lcars-pill-lavender inline-flex min-h-[34px] items-center gap-1.5 px-4 text-xs font-bold tracking-[0.08em]"
          >
            <BookmarkPlus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>STORE PRESET</span>
          </button>
        </form>

        {preferences.roomPresets.length === 0 ? (
          <p className="text-xs text-[var(--lcars-text-muted)]">
            No routing presets saved yet.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {preferences.roomPresets.map((preset) => {
              const memberNames = preset.memberIds.map(
                (id) =>
                  players.find((p) => p.id.toLowerCase() === id.toLowerCase())?.name ??
                  id,
              );
              return (
                <div
                  key={preset.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--lcars-border)] bg-[#05080f] px-3.5 py-2.5"
                >
                  <div className="min-w-0 flex-1">
                    <p className="lcars-display truncate text-sm font-bold uppercase tracking-[0.05em] text-[var(--lcars-text)]">
                      {preset.name}
                    </p>
                    <p className="lcars-mono truncate text-[11px] text-[var(--lcars-text-muted)]">
                      {memberNames.length} DECKS: {memberNames.join(' + ')}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        triggerChirp('engage');
                        void applyRoomPreset(preset.id);
                      }}
                      className="lcars-pill lcars-pill-cyan min-h-[30px] px-3 text-[11px] font-bold"
                    >
                      ENGAGE
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete preset ${preset.name}`}
                      onClick={() => {
                        triggerChirp('tap');
                        deleteRoomPreset(preset.id);
                      }}
                      className="lcars-pill lcars-pill-red inline-flex min-h-[30px] items-center justify-center px-2.5"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <DeckPickerDialog
        open={deckPickerState !== null}
        eyebrow={
          deckPickerState?.kind === 'join'
            ? 'LCARS 47-04 // SYNC BUS TARGET'
            : 'LCARS 47-04 // SHIP-WIDE MASTER DECK'
        }
        title={
          deckPickerState?.kind === 'join'
            ? `LINK ${shortDeckName(deckPickerState.deckName)} TO MASTER`
            : 'SELECT MASTER DECK FOR LINK ALL'
        }
        players={
          deckPickerState?.kind === 'join'
            ? connectedPlayers.filter(
                (p) => p.id.toLowerCase() !== deckPickerState.deckId.toLowerCase(),
              )
            : connectedPlayers
        }
        selectedId={
          deckPickerState?.kind === 'join'
            ? (joinTargetByDeck[deckPickerState.deckId] ??
                (activePlayer &&
                activePlayer.id.toLowerCase() !== deckPickerState.deckId.toLowerCase()
                  ? activePlayer.id
                  : connectedPlayers.find(
                      (p) => p.id.toLowerCase() !== deckPickerState.deckId.toLowerCase(),
                    )?.id ?? ''))
            : effectiveLinkAllLeader
        }
        onSelect={(playerId) => {
          if (deckPickerState?.kind === 'join') {
            setJoinTargetByDeck((prev) => ({
              ...prev,
              [deckPickerState.deckId]: playerId,
            }));
          } else {
            setLinkAllLeaderId(playerId);
          }
        }}
        onClose={() => setDeckPickerState(null)}
        onChirp={(k) => triggerChirp(k)}
      />
    </div>
  );
};
