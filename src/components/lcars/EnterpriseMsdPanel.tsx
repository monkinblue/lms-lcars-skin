import React, { useId, useMemo } from 'react';
import type { LcarsTheme, PlaybackMode, Player, SyncGroup } from '@/lms/types';
import { getLcarsPalette, type LcarsThemeColors } from './themePalette';

export interface EnterpriseMsdPanelProps {
  players: Player[];
  syncGroups: SyncGroup[];
  activePlayerId: string | null;
  mode: PlaybackMode;
  theme: LcarsTheme;
  motionEffects?: boolean;
  compact?: boolean;
  onSelectPlayer?: (playerId: string) => void;
  onToggleSync?: (playerId: string) => void;
  className?: string;
}

interface MsdStation {
  id: string;
  label: string;
  deckCode: string;
  row: 'top' | 'bottom';
  /** Exact cutaway feature anchor on 16:9 lcars-msd-enterprise.jpg */
  xPct: number;
  yPct: number;
  /** Clean pure-black margin callout anchor so labels never cover ship hull */
  pillXPct: number;
  pillYPct: number;
  keywords: string[];
}

/**
 * 10 canonical Galaxy-Class Enterprise-D deck callout stations:
 * 5 evenly distributed along the top margin (x: 10%, 30%, 50%, 70%, 90%)
 * and 5 evenly distributed along the bottom margin (x: 10%, 30%, 50%, 70%, 90%),
 * ordered strictly left-to-right per row so SVG leader lines never cross.
 */
const MSD_STATIONS: MsdStation[] = [
  // TOP ROW (left -> right)
  {
    id: 'forward-sensors',
    label: 'Fwd Sensors',
    deckCode: 'DECK 06',
    row: 'top',
    xPct: 17.5,
    yPct: 35.5,
    pillXPct: 10.0,
    pillYPct: 12.0,
    keywords: ['sensor', 'astrometrics', 'cartography', 'stellar', 'front', 'foyer', 'entry'],
  },
  {
    id: 'bridge',
    label: 'Main Bridge',
    deckCode: 'DECK 01',
    row: 'top',
    xPct: 28.5,
    yPct: 31.0,
    pillXPct: 30.0,
    pillYPct: 12.0,
    keywords: ['bridge', 'command', 'main', 'office', 'desk', 'study', 'studio'],
  },
  {
    id: 'ready-room',
    label: 'Ready Room',
    deckCode: 'DECK 02',
    row: 'top',
    xPct: 35.5,
    yPct: 34.0,
    pillXPct: 50.0,
    pillYPct: 12.0,
    keywords: ['ready', 'dorsal', 'lab', 'conference', 'briefing', 'library', 'master', 'bedroom', 'suite'],
  },
  {
    id: 'shuttlebay',
    label: 'Main Shuttlebay',
    deckCode: 'DECK 04',
    row: 'top',
    xPct: 46.0,
    yPct: 39.5,
    pillXPct: 70.0,
    pillYPct: 12.0,
    keywords: ['shuttle', 'impulse', 'hangar', 'bay', 'guest', 'hall', 'patio', 'garage'],
  },
  {
    id: 'nacelle',
    label: 'Warp Nacelle',
    deckCode: 'WARP COIL',
    row: 'top',
    xPct: 80.0,
    yPct: 36.0,
    pillXPct: 90.0,
    pillYPct: 12.0,
    keywords: ['nacelle', 'starboard', 'port', 'outdoor', 'yard', 'garden', 'balcony', 'terrace'],
  },
  // BOTTOM ROW (left -> right)
  {
    id: 'tenforward',
    label: 'Ten Forward',
    deckCode: 'DECK 10',
    row: 'bottom',
    xPct: 11.0,
    yPct: 39.5,
    pillXPct: 10.0,
    pillYPct: 88.0,
    keywords: ['forward', 'lounge', 'living', 'family', 'bar', 'kitchen', 'dining'],
  },
  {
    id: 'sickbay',
    label: 'Sickbay',
    deckCode: 'DECK 12',
    row: 'bottom',
    xPct: 28.5,
    yPct: 46.5,
    pillXPct: 30.0,
    pillYPct: 88.0,
    keywords: ['sickbay', 'medical', 'holodeck', 'lower', 'saucer', 'bath', 'gym', 'nursery'],
  },
  {
    id: 'deflector',
    label: 'Deflector Array',
    deckCode: 'DECK 31',
    row: 'bottom',
    xPct: 50.5,
    yPct: 61.5,
    pillXPct: 50.0,
    pillYPct: 88.0,
    keywords: ['deflector', 'array', 'battle', 'tactical', 'loft', 'attic', 'play', 'game'],
  },
  {
    id: 'engineering',
    label: 'Main Engineering',
    deckCode: 'WARP CORE',
    row: 'bottom',
    xPct: 64.2,
    yPct: 59.5,
    pillXPct: 70.0,
    pillYPct: 88.0,
    keywords: ['engineer', 'warp', 'core', 'basement', 'workshop', 'theater', 'media', 'den'],
  },
  {
    id: 'aft-torpedo',
    label: 'Aft Torpedo Bay',
    deckCode: 'DECK 38',
    row: 'bottom',
    xPct: 79.0,
    yPct: 61.5,
    pillXPct: 90.0,
    pillYPct: 88.0,
    keywords: ['torpedo', 'aft', 'cargo', 'armory', 'phaser', 'back', 'shed', 'pool', 'rear'],
  },
];

interface StationAssignment {
  station: MsdStation;
  player: Player | null;
  groupIndex: number; // -1 if standalone
  isLeader: boolean;
}

interface OverflowAssignment {
  player: Player;
  groupIndex: number;
  isLeader: boolean;
}

const GROUP_BUS_COLORS = ['#FFCC66', '#66CCFF', '#CC99CC', '#FF9966'] as const;
const COMPACT_ROW_SLOTS = [18.0, 50.0, 82.0] as const;

interface MsdDeckPillProps {
  player: Player;
  isActive: boolean;
  groupIndex: number;
  isLeader: boolean;
  palette: LcarsThemeColors;
  compact: boolean;
  canShowInlineSync: boolean;
  onSelectPlayer?: (playerId: string) => void;
  onToggleSync?: (playerId: string) => void;
  placement: 'ship' | 'overflow';
  style?: React.CSSProperties;
  className?: string;
}

/**
 * Shared deck pill used for BOTH the 10 on-ship callout stations and >10 overflow decks
 * so height, border, glow, dot, volume, MASTER tag, and inline LINK/ISO toggle are 100% identical.
 */
const MsdDeckPill: React.FC<MsdDeckPillProps> = ({
  player,
  isActive,
  groupIndex,
  isLeader,
  palette,
  compact,
  canShowInlineSync,
  onSelectPlayer,
  onToggleSync,
  placement,
  style,
  className = '',
}) => {
  const isSynced = groupIndex >= 0;
  const accent = isActive
    ? palette.gold
    : isSynced
      ? GROUP_BUS_COLORS[groupIndex % GROUP_BUS_COLORS.length]
      : palette.cyan;

  const shortName = player.name.split('//')[0]?.trim() || player.name;
  const showSyncAction = canShowInlineSync && player.connected && (isSynced || !isActive);

  return (
    <div
      data-msd-pill={placement}
      className={`items-center gap-1 whitespace-nowrap rounded-full border transition-transform duration-100 ${
        compact ? 'h-[22px] px-1.5' : 'h-[28px] px-2'
      } ${className}`}
      style={{
        backgroundColor: isActive ? palette.gold : 'rgba(5, 7, 12, 0.94)',
        borderColor: accent,
        color: isActive ? palette.ink : '#F2F5FA',
        boxShadow: isActive
          ? `0 0 14px ${palette.gold}`
          : '0 2px 10px rgba(0, 0, 0, 0.85)',
        ...style,
      }}
    >
      <button
        type="button"
        onClick={() => onSelectPlayer?.(player.id)}
        disabled={!onSelectPlayer}
        aria-pressed={isActive}
        aria-label={`Select deck ${player.name}, volume ${Math.round(player.volume)} percent${
          isLeader ? ', sync master' : ''
        }${player.isPlaying ? ', playing' : ''}`}
        className={`flex min-w-0 flex-1 items-center gap-1 whitespace-nowrap rounded-full text-left focus-visible:outline-2 ${
          onSelectPlayer ? 'cursor-pointer' : 'cursor-default'
        }`}
      >
        <span
          className={`shrink-0 rounded-full ${compact ? 'h-1.5 w-1.5' : 'h-2 w-2'}`}
          style={{
            backgroundColor: isActive
              ? palette.ink
              : player.isPlaying
                ? palette.cyan
                : palette.peach,
          }}
          aria-hidden="true"
        />
        <span
          className={`lcars-display min-w-0 truncate font-bold tracking-[0.04em] ${
            compact ? 'text-[9px]' : 'text-[11px]'
          }`}
        >
          {shortName}
        </span>
        <span
          className={`lcars-mono shrink-0 font-semibold ${
            compact ? 'text-[8px]' : 'text-[10px]'
          }`}
          style={{
            color: isActive ? palette.ink : palette.almond,
          }}
        >
          {player.muted ? 'MUTE' : `${Math.round(player.volume)}%`}
        </span>
        {!compact && isLeader && (
          <span
            className="lcars-mono hidden shrink-0 rounded-full px-1 py-[1px] text-[8px] leading-none font-bold lg:inline"
            style={{
              backgroundColor: isActive ? palette.ink : palette.peach,
              color: isActive ? palette.gold : palette.ink,
            }}
          >
            MASTER
          </span>
        )}
      </button>

      {showSyncAction && (
        <button
          type="button"
          onClick={() => onToggleSync?.(player.id)}
          aria-label={
            isSynced
              ? `Isolate ${player.name} from sync bus`
              : `Link ${player.name} to active acoustic bus`
          }
          title={isSynced ? 'Isolate deck from sync bus' : 'Link deck to active deck'}
          className="lcars-mono shrink-0 cursor-pointer whitespace-nowrap rounded-full px-1.5 py-[2px] text-[8px] leading-none font-bold tracking-wider transition-opacity hover:opacity-90"
          style={{
            backgroundColor: isSynced
              ? isActive
                ? palette.ink
                : palette.peach
              : palette.cyan,
            color: isSynced && isActive ? palette.gold : palette.ink,
          }}
        >
          {isSynced ? 'ISO' : 'LINK'}
        </button>
      )}
    </div>
  );
};

export const EnterpriseMsdPanel: React.FC<EnterpriseMsdPanelProps> = ({
  players,
  syncGroups,
  activePlayerId,
  mode,
  theme,
  motionEffects = true,
  compact = false,
  onSelectPlayer,
  onToggleSync,
  className = '',
}) => {
  const glowFilterId = `lcarsMsdGlow-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const palette = getLcarsPalette(theme);
  const activeLower = activePlayerId?.toLowerCase() ?? null;

  const { assignments, overflowAssignments, syncedLinks } = useMemo(() => {
    const groupLookup = new Map<string, { groupIndex: number; isLeader: boolean }>();
    let multiGroupCounter = 0;
    for (const group of syncGroups) {
      if (group.members.length > 1) {
        const gIdx = multiGroupCounter;
        multiGroupCounter += 1;
        for (const member of group.members) {
          const norm = member.id.toLowerCase();
          groupLookup.set(norm, {
            groupIndex: gIdx,
            isLeader: norm === group.leader.id.toLowerCase(),
          });
        }
      }
    }

    const usedStationIds = new Set<string>();
    const playerToStation = new Map<string, MsdStation>();
    const unmatchedPlayers: Player[] = [];

    // Pass 1: Intelligent keyword match by LMS player name
    for (const player of players) {
      const lowerName = player.name.toLowerCase();
      const matched = MSD_STATIONS.find(
        (st) =>
          !usedStationIds.has(st.id) &&
          st.keywords.some((kw) => lowerName.includes(kw)),
      );
      if (matched) {
        usedStationIds.add(matched.id);
        playerToStation.set(player.id.toLowerCase(), matched);
      } else {
        unmatchedPlayers.push(player);
      }
    }

    // Pass 2: Clean fallback assignment onto remaining open ship stations (up to 10)
    const overflow: OverflowAssignment[] = [];
    for (const player of unmatchedPlayers) {
      const openStation = MSD_STATIONS.find((st) => !usedStationIds.has(st.id));
      if (openStation) {
        usedStationIds.add(openStation.id);
        playerToStation.set(player.id.toLowerCase(), openStation);
      } else {
        const gInfo = groupLookup.get(player.id.toLowerCase());
        overflow.push({
          player,
          groupIndex: gInfo?.groupIndex ?? -1,
          isLeader: gInfo?.isLeader ?? false,
        });
      }
    }

    const stationToPlayer = new Map<string, Player>();
    for (const player of players) {
      const st = playerToStation.get(player.id.toLowerCase());
      if (st) stationToPlayer.set(st.id, player);
    }

    const stationList: StationAssignment[] = MSD_STATIONS.map((station) => {
      const player = stationToPlayer.get(station.id) ?? null;
      const gInfo = player ? groupLookup.get(player.id.toLowerCase()) : undefined;
      return {
        station,
        player,
        groupIndex: gInfo?.groupIndex ?? -1,
        isLeader: gInfo?.isLeader ?? false,
      };
    });

    // Compute acoustic routing bus links between synced group members
    const links: Array<{
      key: string;
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      color: string;
      playing: boolean;
    }> = [];

    let syncColorIdx = 0;
    for (const group of syncGroups) {
      if (group.members.length < 2) continue;
      const leaderSt = playerToStation.get(group.leader.id.toLowerCase());
      const color = GROUP_BUS_COLORS[syncColorIdx % GROUP_BUS_COLORS.length];
      syncColorIdx += 1;
      if (!leaderSt) continue;

      for (const member of group.members) {
        if (member.id.toLowerCase() === group.leader.id.toLowerCase()) continue;
        const memberSt = playerToStation.get(member.id.toLowerCase());
        if (!memberSt) continue;
        links.push({
          key: `${group.leader.id}->${member.id}`,
          x1: leaderSt.xPct * 10,
          y1: leaderSt.yPct * 5.625,
          x2: memberSt.xPct * 10,
          y2: memberSt.yPct * 5.625,
          color,
          playing: group.isPlaying,
        });
      }
    }

    return {
      assignments: stationList,
      overflowAssignments: overflow,
      syncedLinks: links,
    };
  }, [players, syncGroups]);

  // In compact mode (Bridge Wall right column), show at most 3 callout pills per row (6 max)
  // spaced cleanly at [18%, 50%, 82%] so compact labels never crowd or overlap while all 10 hull
  // anchor dots and plasma links remain visible on the cutaway.
  const compactPillLayout = useMemo(() => {
    if (!compact) return null;
    const score = (a: StationAssignment): number => {
      if (!a.player) return -1;
      if (a.player.id.toLowerCase() === activeLower) return 100;
      if (a.isLeader) return 80;
      if (a.groupIndex >= 0) return 60;
      if (a.player.isPlaying) return 40;
      return 10;
    };

    const pickRow = (row: 'top' | 'bottom') => {
      const populated = assignments.filter((a) => a.station.row === row && a.player !== null);
      const selected = [...populated]
        .sort((a, b) => score(b) - score(a))
        .slice(0, 3)
        .sort((a, b) => a.station.xPct - b.station.xPct);

      const slots =
        selected.length === 1
          ? [Math.min(82, Math.max(18, selected[0].station.pillXPct))]
          : selected.length === 2
            ? [24.0, 76.0]
            : [...COMPACT_ROW_SLOTS];

      return selected.map((item, idx) => ({
        stationId: item.station.id,
        pillXPct: slots[idx] ?? item.station.pillXPct,
        pillYPct: row === 'top' ? 13.0 : 87.0,
      }));
    };

    const map = new Map<string, { pillXPct: number; pillYPct: number }>();
    for (const entry of [...pickRow('top'), ...pickRow('bottom')]) {
      map.set(entry.stationId, { pillXPct: entry.pillXPct, pillYPct: entry.pillYPct });
    }
    return map;
  }, [assignments, activeLower, compact]);

  const syncedDeckCount = useMemo(
    () =>
      syncGroups
        .filter((g) => g.members.length > 1)
        .reduce((acc, g) => acc + g.members.length, 0),
    [syncGroups],
  );

  const warpActive = mode === 'play';
  const canShowInlineSync = Boolean(onToggleSync && !compact && players.length > 1);

  return (
    <section
      className={`overflow-hidden rounded-2xl border border-[var(--lcars-border)] bg-black ${className}`}
      aria-label="USS Enterprise NCC-1701-D Master Systems Display acoustic routing schematic"
    >
      {/* Top Okuda MSD Header Trim */}
      <div className="flex items-stretch gap-[5px] bg-black px-2 pt-2 pb-1">
        <span
          className="w-6 shrink-0 rounded-l-full"
          style={{ backgroundColor: palette.peach }}
          aria-hidden="true"
        />
        <div className="flex min-w-0 flex-1 items-center justify-between gap-2 px-1">
          <span className="lcars-display truncate text-sm tracking-[0.07em] text-[var(--lcars-gold)] sm:text-base">
            {compact ? 'MSD // NCC-1701-D' : 'MASTER SYSTEMS DISPLAY // NCC-1701-D'}
          </span>
          {!compact && (
            <span className="lcars-mono hidden shrink-0 text-[10px] font-semibold tracking-wider text-[var(--lcars-cyan)] sm:inline">
              {players.length} DECKS ONLINE · {syncedDeckCount} SYNCED
            </span>
          )}
        </div>
        <span
          className="lcars-mono flex shrink-0 items-center rounded-r-full px-2.5 text-[10px] font-bold"
          style={{
            backgroundColor: warpActive ? palette.cyan : palette.lavender,
            color: palette.ink,
          }}
        >
          {warpActive ? 'WARP ACTIVE' : 'STANDBY'}
        </span>
      </div>

      {/* Exact 16:9 Locked Cutaway Coordinate Container */}
      <div className="relative aspect-[16/9] w-full overflow-hidden bg-black">
        <img
          src="./html/assets/lcars-msd-enterprise.jpg"
          alt="USS Enterprise NCC-1701-D Galaxy-Class Master Systems Display cutaway schematic"
          className="pointer-events-none block h-full w-full object-fill select-none"
          draggable={false}
        />

        {/* SVG Precision Overlay Layer (1000 x 562.5 == exact 16:9) */}
        <svg
          viewBox="0 0 1000 562.5"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-0 h-full w-full"
          aria-hidden="true"
        >
          <defs>
            <filter id={glowFilterId} x="-40%" y="-40%" width="180%" height="180%">
              <feGaussianBlur stdDeviation="3.5" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {/* Luminous Synced Acoustic Routing Bus Lines with Animated Plasma Flow */}
          {syncedLinks.map((link) => (
            <g key={link.key}>
              <line
                x1={link.x1}
                y1={link.y1}
                x2={link.x2}
                y2={link.y2}
                stroke={link.color}
                strokeWidth={link.playing ? 3.8 : 2.2}
                strokeOpacity={0.35}
                filter={`url(#${glowFilterId})`}
              />
              <line
                x1={link.x1}
                y1={link.y1}
                x2={link.x2}
                y2={link.y2}
                stroke={link.color}
                strokeWidth={2.2}
                strokeDasharray={link.playing ? '10 5' : '5 6'}
                strokeLinecap="round"
                className={
                  link.playing && motionEffects ? 'lcars-msd-plasma-flow' : undefined
                }
              />
            </g>
          ))}

          {/* Main Engineering Warp Core Pulse Ring at (64.2%, 59.5%) */}
          <g transform="translate(642, 334.7)">
            <circle
              r={warpActive ? 26 : 16}
              fill="none"
              stroke={palette.cyan}
              strokeWidth={warpActive ? 2.5 : 1.2}
              strokeOpacity={warpActive ? 0.85 : 0.35}
              className={warpActive && motionEffects ? 'lcars-msd-ring' : undefined}
              filter={`url(#${glowFilterId})`}
            />
            {warpActive && (
              <circle
                r={14}
                fill={palette.cyan}
                fillOpacity={0.28}
                className={motionEffects ? 'lcars-pulse-soft' : undefined}
              />
            )}
          </g>

          {/* Leader Lines + Hull Feature Anchor Dots for Every Station */}
          {assignments.map(({ station, player, groupIndex }) => {
            const hx = station.xPct * 10;
            const hy = station.yPct * 5.625;
            const compactPos = compact ? compactPillLayout?.get(station.id) : undefined;
            const px = (compactPos?.pillXPct ?? station.pillXPct) * 10;
            const py = (compactPos?.pillYPct ?? station.pillYPct) * 5.625;
            const isActive =
              Boolean(player) && player?.id.toLowerCase() === activeLower;
            const isSynced = groupIndex >= 0;
            const dotColor = isActive
              ? palette.gold
              : isSynced
                ? GROUP_BUS_COLORS[groupIndex % GROUP_BUS_COLORS.length]
                : player
                  ? palette.cyan
                  : 'rgba(169, 184, 206, 0.45)';

            if (!player && compact) return null;
            const drawLeader = !compact || Boolean(compactPos);

            return (
              <g key={station.id}>
                {drawLeader && (
                  <polyline
                    points={`${hx},${hy} ${hx},${(hy + py) / 2} ${px},${py}`}
                    fill="none"
                    stroke={dotColor}
                    strokeWidth={isActive ? 2 : player ? 1.4 : 0.9}
                    strokeOpacity={player ? 0.85 : 0.32}
                    className={compact ? undefined : 'hidden sm:inline'}
                  />
                )}
                {isActive && (
                  <circle
                    cx={hx}
                    cy={hy}
                    r={11}
                    fill="none"
                    stroke={palette.gold}
                    strokeWidth={2}
                    className={motionEffects ? 'lcars-msd-ring' : undefined}
                  />
                )}
                <circle
                  cx={hx}
                  cy={hy}
                  r={player ? 5.5 : 3.2}
                  fill={dotColor}
                  stroke="#000000"
                  strokeWidth={1.6}
                />
              </g>
            );
          })}
        </svg>

        {/* Interactive High-Contrast Station Callout Pills (Up to 10 On-Ship Decks) */}
        {assignments.map(({ station, player, groupIndex, isLeader }) => {
          if (!player) {
            if (compact) return null;
            return (
              <div
                key={station.id}
                className="pointer-events-none absolute hidden max-w-[18.5%] -translate-x-1/2 -translate-y-1/2 truncate whitespace-nowrap rounded-full border border-[var(--lcars-border)] bg-black/82 px-2 py-0.5 text-[9px] font-medium tracking-wider text-[var(--lcars-text-muted)] opacity-60 sm:block"
                style={{
                  left: `${station.pillXPct}%`,
                  top: `${station.pillYPct}%`,
                }}
              >
                <span className="lcars-mono uppercase">{station.label}</span>
              </div>
            );
          }

          const compactPos = compact ? compactPillLayout?.get(station.id) : undefined;
          if (compact && !compactPos) return null;

          const isActive = player.id.toLowerCase() === activeLower;

          return (
            <MsdDeckPill
              key={station.id}
              player={player}
              isActive={isActive}
              groupIndex={groupIndex}
              isLeader={isLeader}
              palette={palette}
              compact={compact}
              canShowInlineSync={canShowInlineSync}
              onSelectPlayer={onSelectPlayer}
              onToggleSync={onToggleSync}
              placement="ship"
              className={
                compact
                  ? 'absolute inline-flex max-w-[30%] -translate-x-1/2 -translate-y-1/2'
                  : 'absolute hidden max-w-[19%] -translate-x-1/2 -translate-y-1/2 sm:inline-flex'
              }
              style={{
                left: `${compactPos?.pillXPct ?? station.pillXPct}%`,
                top: `${compactPos?.pillYPct ?? station.pillYPct}%`,
                zIndex: isActive ? 20 : 10,
              }}
            />
          );
        })}
      </div>

      {/* Narrow Mobile (< sm) Below-Cutaway Station Selector Grid (Zero Overlap / 44px Touch Targets) */}
      {!compact && players.length > 0 && (
        <div className="grid grid-cols-2 gap-1.5 bg-black px-2 pt-2 pb-1 sm:hidden">
          {assignments
            .filter((item): item is StationAssignment & { player: Player } => item.player !== null)
            .map(({ station, player, groupIndex, isLeader }) => {
              const isActive = player.id.toLowerCase() === activeLower;
              const isSynced = groupIndex >= 0;
              const accent = isActive
                ? palette.gold
                : isSynced
                  ? GROUP_BUS_COLORS[groupIndex % GROUP_BUS_COLORS.length]
                  : palette.cyan;
              const shortName = player.name.split('//')[0]?.trim() || player.name;
              const showSyncAction =
                canShowInlineSync && player.connected && (isSynced || !isActive);

              return (
                <div
                  key={`mobile-${station.id}`}
                  className="flex min-w-0 flex-col justify-between gap-1 rounded-xl border px-2.5 py-1.5"
                  style={{
                    backgroundColor: isActive ? palette.gold : '#070A12',
                    borderColor: accent,
                    color: isActive ? palette.ink : '#F2F5FA',
                  }}
                >
                  <button
                    type="button"
                    onClick={() => onSelectPlayer?.(player.id)}
                    disabled={!onSelectPlayer}
                    aria-pressed={isActive}
                    className="flex min-h-[2.25rem] min-w-0 flex-col justify-center text-left"
                  >
                    <div className="flex min-w-0 items-center justify-between gap-1">
                      <span className="lcars-display truncate text-xs font-bold">
                        {shortName}
                      </span>
                      <span
                        className="lcars-mono shrink-0 text-[10px] font-semibold"
                        style={{ color: isActive ? palette.ink : palette.almond }}
                      >
                        {player.muted ? 'MUTE' : `${Math.round(player.volume)}%`}
                      </span>
                    </div>
                    <span
                      className="lcars-mono truncate text-[9px] uppercase"
                      style={{ color: isActive ? palette.ink : palette.muted }}
                    >
                      {station.deckCode}
                      {isLeader ? ' · MASTER' : player.isPlaying ? ' · PLAY' : ''}
                    </span>
                  </button>

                  {showSyncAction && (
                    <button
                      type="button"
                      onClick={() => onToggleSync?.(player.id)}
                      className="lcars-mono lcars-pill-compact-touch mt-0.5 w-full rounded-full py-1 text-center text-[10px] font-bold tracking-wider"
                      style={{
                        backgroundColor: isSynced
                          ? isActive
                            ? palette.ink
                            : palette.peach
                          : palette.cyan,
                        color: isSynced && isActive ? palette.gold : palette.ink,
                      }}
                    >
                      {isSynced ? 'ISOLATE BUS' : 'LINK TO BUS'}
                    </button>
                  )}
                </div>
              );
            })}
        </div>
      )}

      {/* Dedicated Auxiliary Overflow Deck Tray (>10 Decks — Identical MsdDeckPill Design) */}
      {!compact && overflowAssignments.length > 0 && (
        <div
          aria-label="Additional Ship Decks"
          className="flex flex-wrap items-center gap-2 border-t border-[var(--lcars-border)]/70 bg-black px-3 py-2"
        >
          <span className="lcars-mono shrink-0 text-[9px] font-bold tracking-[0.14em] text-[var(--lcars-text-muted)] uppercase">
            AUXILIARY DECKS (+{overflowAssignments.length})
          </span>
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
            {overflowAssignments.map(({ player, groupIndex, isLeader }) => (
              <MsdDeckPill
                key={player.id}
                player={player}
                isActive={player.id.toLowerCase() === activeLower}
                groupIndex={groupIndex}
                isLeader={isLeader}
                palette={palette}
                compact={false}
                canShowInlineSync={canShowInlineSync}
                onSelectPlayer={onSelectPlayer}
                onToggleSync={onToggleSync}
                placement="overflow"
                className="inline-flex max-w-full sm:max-w-[210px]"
              />
            ))}
          </div>
        </div>
      )}

      {/* Balanced Bottom Okuda MSD Footer Strip */}
      <div className="flex items-center gap-[5px] bg-black px-2 pt-1 pb-2">
        <span
          className="h-2.5 w-8 shrink-0 rounded-l-full"
          style={{ backgroundColor: palette.periwinkle }}
          aria-hidden="true"
        />
        <span
          className="h-2.5 flex-1"
          style={{ backgroundColor: palette.lavender, opacity: 0.7 }}
          aria-hidden="true"
        />
        <span className="lcars-mono hidden shrink-0 px-2 text-[9px] font-semibold tracking-[0.16em] text-[var(--lcars-text-muted)] sm:inline">
          GALAXY-CLASS ACOUSTIC TOPOLOGY
        </span>
        <span
          className="h-2.5 flex-1"
          style={{ backgroundColor: palette.lavender, opacity: 0.7 }}
          aria-hidden="true"
        />
        <span
          className="h-2.5 w-10 shrink-0 rounded-r-full"
          style={{ backgroundColor: palette.gold }}
          aria-hidden="true"
        />
      </div>
    </section>
  );
};
