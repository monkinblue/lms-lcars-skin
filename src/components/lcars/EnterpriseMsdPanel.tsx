import React, { useId, useMemo } from 'react';
import type { LcarsTheme, PlaybackMode, Player, SyncGroup } from '@/lms/types';
import { getLcarsPalette } from './themePalette';

export interface EnterpriseMsdPanelProps {
  players: Player[];
  syncGroups: SyncGroup[];
  activePlayerId: string | null;
  mode: PlaybackMode;
  theme: LcarsTheme;
  motionEffects?: boolean;
  compact?: boolean;
  onSelectPlayer?: (playerId: string) => void;
  className?: string;
}

interface MsdStation {
  id: string;
  label: string;
  deckCode: string;
  /** Exact cutaway feature anchor on 16:9 lcars-msd-enterprise.jpg */
  xPct: number;
  yPct: number;
  /** Clean pure-black margin callout anchor so labels never cover ship hull */
  pillXPct: number;
  pillYPct: number;
  keywords: string[];
}

const MSD_STATIONS: MsdStation[] = [
  {
    id: 'bridge',
    label: 'Bridge',
    deckCode: 'DECK 01',
    xPct: 28.5,
    yPct: 31.0,
    pillXPct: 20.0,
    pillYPct: 13.5,
    keywords: ['bridge', 'command', 'main', 'office', 'desk', 'study', 'studio'],
  },
  {
    id: 'tenforward',
    label: 'Ten Forward',
    deckCode: 'DECK 10',
    xPct: 11.5,
    yPct: 39.0,
    pillXPct: 18.0,
    pillYPct: 86.0,
    keywords: ['forward', 'lounge', 'living', 'family', 'bar', 'kitchen', 'dining'],
  },
  {
    id: 'engineering',
    label: 'Main Engineering',
    deckCode: 'WARP CORE',
    xPct: 64.2,
    yPct: 59.5,
    pillXPct: 80.5,
    pillYPct: 86.0,
    keywords: ['engineer', 'warp', 'core', 'basement', 'garage', 'workshop', 'theater', 'media', 'den'],
  },
  {
    id: 'shuttlebay',
    label: 'Main Shuttlebay',
    deckCode: 'DECK 04',
    xPct: 38.5,
    yPct: 41.5,
    pillXPct: 51.0,
    pillYPct: 13.5,
    keywords: ['shuttle', 'ready', 'bay', 'bedroom', 'master', 'guest', 'patio', 'porch', 'hall'],
  },
  {
    id: 'deflector',
    label: 'Deflector Array',
    deckCode: 'DECK 31',
    xPct: 50.5,
    yPct: 61.5,
    pillXPct: 49.0,
    pillYPct: 86.0,
    keywords: ['deflector', 'array', 'bath', 'gym', 'loft', 'attic', 'play'],
  },
  {
    id: 'nacelle',
    label: 'Starboard Nacelle',
    deckCode: 'WARP COIL',
    xPct: 80.0,
    yPct: 36.0,
    pillXPct: 82.0,
    pillYPct: 13.5,
    keywords: ['nacelle', 'starboard', 'port', 'outdoor', 'yard', 'garden', 'balcony'],
  },
];

interface StationAssignment {
  station: MsdStation;
  player: Player | null;
  groupIndex: number; // -1 if standalone
  isLeader: boolean;
}

const GROUP_BUS_COLORS = ['#FFCC66', '#66CCFF', '#CC99CC', '#FF9966'] as const;

export const EnterpriseMsdPanel: React.FC<EnterpriseMsdPanelProps> = ({
  players,
  syncGroups,
  activePlayerId,
  mode,
  theme,
  motionEffects = true,
  compact = false,
  onSelectPlayer,
  className = '',
}) => {
  const glowFilterId = `lcarsMsdGlow-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const palette = getLcarsPalette(theme);
  const activeLower = activePlayerId?.toLowerCase() ?? null;

  const { assignments, overflowPlayers, syncedLinks } = useMemo(() => {
    const groupLookup = new Map<string, { groupIndex: number; isLeader: boolean }>();
    let multiGroupCounter = 0;
    for (const group of syncGroups) {
      if (group.members.length > 1) {
        const gIdx = multiGroupCounter;
        multiGroupCounter += 1;
        for (const member of group.members) {
          groupLookup.set(member.id.toLowerCase(), {
            groupIndex: gIdx,
            isLeader: member.id.toLowerCase() === group.leader.id.toLowerCase(),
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

    // Pass 2: Clean fallback assignment onto remaining open ship stations
    const overflow: Player[] = [];
    for (const player of unmatchedPlayers) {
      const openStation = MSD_STATIONS.find((st) => !usedStationIds.has(st.id));
      if (openStation) {
        usedStationIds.add(openStation.id);
        playerToStation.set(player.id.toLowerCase(), openStation);
      } else {
        overflow.push(player);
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
      overflowPlayers: overflow,
      syncedLinks: links,
    };
  }, [players, syncGroups]);

  const syncedDeckCount = useMemo(
    () =>
      syncGroups
        .filter((g) => g.members.length > 1)
        .reduce((acc, g) => acc + g.members.length, 0),
    [syncGroups],
  );

  const warpActive = mode === 'play';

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

          {/* Luminous Synced Acoustic Routing Bus Lines */}
          {syncedLinks.map((link) => (
            <g key={link.key}>
              <line
                x1={link.x1}
                y1={link.y1}
                x2={link.x2}
                y2={link.y2}
                stroke={link.color}
                strokeWidth={link.playing ? 3.5 : 2.2}
                strokeOpacity={0.35}
                filter={`url(#${glowFilterId})`}
              />
              <line
                x1={link.x1}
                y1={link.y1}
                x2={link.x2}
                y2={link.y2}
                stroke={link.color}
                strokeWidth={2}
                strokeDasharray={link.playing ? '10 5' : '5 6'}
                strokeLinecap="round"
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
            const px = station.pillXPct * 10;
            const py = station.pillYPct * 5.625;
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

            return (
              <g key={station.id}>
                <polyline
                  points={`${hx},${hy} ${hx},${(hy + py) / 2} ${px},${py}`}
                  fill="none"
                  stroke={dotColor}
                  strokeWidth={isActive ? 2 : player ? 1.4 : 0.9}
                  strokeOpacity={player ? 0.85 : 0.32}
                  className={compact ? undefined : 'hidden sm:inline'}
                />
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

        {/* Interactive High-Contrast Clickable Station Pills in Clean Perimeter Margins
         * Hidden on narrow mobile (< sm) in full mode, where a dedicated 2-col deck grid
         * below the cutaway guarantees 0 overlap and 44px touch targets. */}
        {assignments.map(({ station, player, groupIndex, isLeader }) => {
          if (!player) {
            if (compact) return null;
            return (
              <div
                key={station.id}
                className="pointer-events-none absolute hidden -translate-x-1/2 -translate-y-1/2 rounded-full border border-[var(--lcars-border)] bg-black/82 px-2 py-0.5 text-[9px] font-medium tracking-wider text-[var(--lcars-text-muted)] opacity-65 sm:block"
                style={{
                  left: `${station.pillXPct}%`,
                  top: `${station.pillYPct}%`,
                }}
              >
                <span className="lcars-mono uppercase">{station.label}</span>
              </div>
            );
          }

          const isActive = player.id.toLowerCase() === activeLower;
          const isSynced = groupIndex >= 0;
          const accent = isActive
            ? palette.gold
            : isSynced
              ? GROUP_BUS_COLORS[groupIndex % GROUP_BUS_COLORS.length]
              : palette.cyan;

          // Short crisp display name so pills never clip on desktop or compact screensaver
          const shortName =
            player.name.split('//')[0]?.trim() || player.name;

          return (
            <button
              key={station.id}
              type="button"
              onClick={() => onSelectPlayer?.(player.id)}
              disabled={!onSelectPlayer}
              aria-pressed={isActive}
              aria-label={`Select deck ${player.name}, volume ${Math.round(player.volume)} percent${
                isLeader ? ', sync master' : ''
              }${player.isPlaying ? ', playing' : ''}`}
              className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-full border text-left transition-transform duration-100 focus-visible:z-30 ${
                onSelectPlayer ? 'cursor-pointer hover:scale-[1.03]' : 'cursor-default'
              } ${
                compact
                  ? 'max-w-[26%] px-1.5 py-0.5'
                  : 'hidden max-w-[27%] px-2.5 py-1 sm:block sm:px-3'
              }`}
              style={{
                left: `${station.pillXPct}%`,
                top: `${station.pillYPct}%`,
                backgroundColor: isActive ? palette.gold : 'rgba(5, 7, 12, 0.94)',
                borderColor: accent,
                color: isActive ? palette.ink : '#F2F5FA',
                boxShadow: isActive
                  ? `0 0 14px ${palette.gold}`
                  : `0 2px 10px rgba(0, 0, 0, 0.85)`,
                zIndex: isActive ? 20 : 10,
              }}
            >
              <div className="flex items-center gap-1">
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
                  className={`lcars-display truncate font-bold tracking-[0.04em] ${
                    compact ? 'text-[9px]' : 'text-[11px] sm:text-xs'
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
                    className="lcars-mono hidden shrink-0 rounded-full px-1.5 py-0.5 text-[8px] font-bold md:inline"
                    style={{
                      backgroundColor: isActive ? palette.ink : palette.peach,
                      color: isActive ? palette.gold : palette.ink,
                    }}
                  >
                    MASTER
                  </span>
                )}
                {!compact && !isLeader && player.isPlaying && (
                  <span
                    className="lcars-mono hidden shrink-0 rounded-full px-1.5 py-0.5 text-[8px] font-bold md:inline"
                    style={{
                      backgroundColor: isActive ? palette.ink : palette.cyan,
                      color: isActive ? palette.gold : palette.ink,
                    }}
                  >
                    PLAY
                  </span>
                )}
              </div>
            </button>
          );
        })}
      </div>

      {/* Narrow Mobile (< sm) Below-Cutaway Station Selector Grid (Zero Overlap / Zero Clipping) */}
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

              return (
                <button
                  key={`mobile-${station.id}`}
                  type="button"
                  onClick={() => onSelectPlayer?.(player.id)}
                  disabled={!onSelectPlayer}
                  aria-pressed={isActive}
                  className="flex min-h-[2.75rem] min-w-0 flex-col justify-center rounded-xl border px-2.5 py-1.5 text-left"
                  style={{
                    backgroundColor: isActive ? palette.gold : '#070A12',
                    borderColor: accent,
                    color: isActive ? palette.ink : '#F2F5FA',
                  }}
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
                  <div className="mt-0.5 flex items-center justify-between gap-1">
                    <span
                      className="lcars-mono truncate text-[9px] uppercase"
                      style={{ color: isActive ? palette.ink : palette.muted }}
                    >
                      {station.deckCode}
                    </span>
                    {isLeader ? (
                      <span
                        className="lcars-mono shrink-0 rounded-full px-1.5 text-[8px] font-bold"
                        style={{
                          backgroundColor: isActive ? palette.ink : palette.peach,
                          color: isActive ? palette.gold : palette.ink,
                        }}
                      >
                        MASTER
                      </span>
                    ) : player.isPlaying ? (
                      <span
                        className="lcars-mono shrink-0 rounded-full px-1.5 text-[8px] font-bold"
                        style={{
                          backgroundColor: isActive ? palette.ink : palette.cyan,
                          color: isActive ? palette.gold : palette.ink,
                        }}
                      >
                        PLAY
                      </span>
                    ) : null}
                  </div>
                </button>
              );
            })}
        </div>
      )}

      {/* Bottom Okuda MSD Footer Trim + Overflow Decks (if > 6 players) */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-black px-2 pt-1 pb-2">
        <div className="flex min-w-0 flex-1 items-center gap-[5px]">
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
          <span className="lcars-mono hidden shrink-0 text-[9px] font-semibold tracking-widest text-[var(--lcars-text-muted)] md:inline">
            GALAXY-CLASS ACOUSTIC TOPOLOGY
          </span>
          <span
            className="h-2.5 w-10 shrink-0 rounded-r-full"
            style={{ backgroundColor: palette.gold }}
            aria-hidden="true"
          />
        </div>

        {overflowPlayers.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            {overflowPlayers.map((p) => {
              const isActive = p.id.toLowerCase() === activeLower;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onSelectPlayer?.(p.id)}
                  className={`lcars-pill py-0.5 text-xs ${
                    isActive ? 'lcars-pill-active' : 'lcars-pill-outline'
                  }`}
                >
                  {p.name} ({Math.round(p.volume)}%)
                </button>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
};
