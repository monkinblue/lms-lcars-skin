import { describe, expect, it } from 'vitest';
import {
  buildSyncGroups,
  captureRoomPreset,
  computeProportionalGroupVolumes,
  getSyncedMemberIds,
  planGroupAll,
  planLeaderSwitch,
  planPresetSyncOperations,
  planToggleSyncMember,
  planUngroupAll,
} from '../src/lms/syncMath';
import type { Player, RoomPreset } from '../src/lms/types';

function makePlayer(overrides: Partial<Player> & { id: string; name: string }): Player {
  return {
    model: 'squeezelite',
    modelName: 'Squeezelite',
    ip: '10.17.1.10',
    connected: true,
    power: true,
    isPlaying: false,
    mode: 'stop',
    volume: 50,
    muted: false,
    syncMaster: null,
    syncSlaves: [],
    canPowerOff: true,
    ...overrides,
  };
}

describe('Multi-Deck Acoustic Sync, Proportional Volume & Deck Presets', () => {
  it('merges synced decks case-insensitively and picks the root playing leader', () => {
    const players: Player[] = [
      makePlayer({
        id: 'aa:bb:cc:00:00:01',
        name: 'Bridge Deck 01',
        isPlaying: true,
        mode: 'play',
        volume: 60,
        syncSlaves: ['AA:BB:CC:00:00:02', 'aa:bb:cc:00:00:03'],
      }),
      makePlayer({
        id: 'aa:bb:cc:00:00:02',
        name: 'Ten Forward',
        isPlaying: true,
        mode: 'play',
        volume: 40,
        syncMaster: 'aa:bb:cc:00:00:01',
      }),
      makePlayer({
        id: 'aa:bb:cc:00:00:03',
        name: 'Observation Lounge',
        isPlaying: true,
        mode: 'play',
        volume: 50,
        syncMaster: 'aa:bb:cc:00:00:01',
      }),
      makePlayer({
        id: 'aa:bb:cc:00:00:04',
        name: 'Main Engineering',
        isPlaying: false,
        mode: 'stop',
        volume: 30,
      }),
    ];

    const groups = buildSyncGroups(players, 'aa:bb:cc:00:00:01');
    expect(groups).toHaveLength(2);

    const cluster = groups[0];
    expect(cluster.isGroup).toBe(true);
    expect(cluster.leader.id).toBe('aa:bb:cc:00:00:01');
    expect(cluster.members.map((m) => m.name)).toEqual([
      'Bridge Deck 01',
      'Observation Lounge',
      'Ten Forward',
    ]);
    expect(cluster.averageVolume).toBe(50);

    expect(groups[1].isGroup).toBe(false);
    expect(groups[1].leader.name).toBe('Main Engineering');
  });

  it('plans toggle sync/unsync preserving leader playback and leader switching cleanly', () => {
    const players: Player[] = [
      makePlayer({
        id: 'p1',
        name: 'Bridge Deck 01',
        isPlaying: true,
        mode: 'play',
        syncSlaves: ['p2'],
      }),
      makePlayer({ id: 'p2', name: 'Ten Forward', syncMaster: 'p1' }),
      makePlayer({ id: 'p3', name: 'Main Engineering' }),
    ];

    const addPlan = planToggleSyncMember(players, 'p1', 'p3');
    expect(addPlan.toSync).toEqual([{ leaderPlayerId: 'p1', joiningPlayerId: 'p3' }]);
    expect(addPlan.toUnsync).toEqual([]);

    const removePlan = planToggleSyncMember(players, 'p1', 'p2');
    expect(removePlan.toUnsync).toEqual(['p2']);
    expect(removePlan.toSync).toEqual([]);

    // P0 non-destructive leader switch: switching leader between already-synced members
    // preserves active synchronized playback with ZERO unsync/stop interruptions!
    const switchInGroup = planLeaderSwitch(players, ['p1', 'p2'], 'p2');
    expect(switchInGroup.effectiveLeaderId).toBe('p2');
    expect(switchInGroup.toUnsync).toEqual([]);
    expect(switchInGroup.toSync).toEqual([]);

    // Switching leader to an unsynced deck pulls followers in cleanly without stopping them first
    const switchToUnsynced = planLeaderSwitch(players, ['p1', 'p2', 'p3'], 'p3');
    expect(switchToUnsynced.effectiveLeaderId).toBe('p3');
    expect(switchToUnsynced.toUnsync).toEqual([]);
    expect(switchToUnsynced.toSync).toEqual([
      { leaderPlayerId: 'p3', joiningPlayerId: 'p1' },
      { leaderPlayerId: 'p3', joiningPlayerId: 'p2' },
    ]);

    // If newLeader belongs to a completely unrelated sync group, only newLeader detaches
    const crossGroupPlayers: Player[] = [
      makePlayer({ id: 'a1', name: 'Deck A1', syncSlaves: ['a2'] }),
      makePlayer({ id: 'a2', name: 'Deck A2', syncMaster: 'a1' }),
      makePlayer({ id: 'b1', name: 'Deck B1', syncSlaves: ['b2'] }),
      makePlayer({ id: 'b2', name: 'Deck B2', syncMaster: 'b1' }),
    ];
    const crossSwitch = planLeaderSwitch(crossGroupPlayers, ['a1', 'a2', 'b2'], 'b2');
    expect(crossSwitch.toUnsync).toEqual(['b2']);
    expect(crossSwitch.toSync).toEqual([
      { leaderPlayerId: 'b2', joiningPlayerId: 'a1' },
      { leaderPlayerId: 'b2', joiningPlayerId: 'a2' },
    ]);
  });

  it('plans Group All and Ungroup All operations cleanly', () => {
    const players: Player[] = [
      makePlayer({
        id: 'p1',
        name: 'Bridge Deck 01',
        isPlaying: true,
        mode: 'play',
        syncSlaves: ['p2'],
      }),
      makePlayer({ id: 'p2', name: 'Ten Forward', syncMaster: 'p1' }),
      makePlayer({ id: 'p3', name: 'Ready Room' }),
      makePlayer({ id: 'p4', name: 'Shuttlebay 2', connected: false }),
    ];

    const groupAll = planGroupAll(players, 'p1');
    expect(groupAll.effectiveLeaderId).toBe('p1');
    expect(groupAll.toSync).toEqual([{ leaderPlayerId: 'p1', joiningPlayerId: 'p3' }]);
    expect(groupAll.missingIds).toEqual(['p4']);

    const ungroupAll = planUngroupAll(players);
    expect(ungroupAll.toUnsync).toEqual(['p2']);
  });

  it('scales group volumes proportionally while preserving relative deck offsets', () => {
    const base = { bridge: 60, tenForward: 30 };

    expect(computeProportionalGroupVolumes(base, 22.5)).toEqual({
      bridge: 30,
      tenForward: 15,
    });

    expect(computeProportionalGroupVolumes(base, 0)).toEqual({ bridge: 0, tenForward: 0 });
    expect(computeProportionalGroupVolumes(base, 100)).toEqual({ bridge: 100, tenForward: 100 });

    const up = computeProportionalGroupVolumes(base, 72.5);
    expect(up.bridge).toBeGreaterThan(60);
    expect(up.tenForward).toBeGreaterThan(30);
    expect(up.bridge).toBeGreaterThan(up.tenForward);

    expect(computeProportionalGroupVolumes({ bridge: 0, tenForward: 0 }, 40)).toEqual({
      bridge: 40,
      tenForward: 40,
    });

    // Muted members are excluded from proportional scaling & averageVolume
    const withMuted = computeProportionalGroupVolumes(
      { bridge: 60, tenForward: 30, readyRoom: 80 },
      22.5,
      ['readyRoom'],
    );
    expect(withMuted).toEqual({ bridge: 30, tenForward: 15 });
    expect('readyRoom' in withMuted).toBe(false);

    const mutedClusterPlayers: Player[] = [
      makePlayer({
        id: 'm1',
        name: 'Bridge',
        volume: 60,
        muted: false,
        syncSlaves: ['m2', 'm3'],
      }),
      makePlayer({
        id: 'm2',
        name: 'Ten Forward',
        volume: 40,
        muted: false,
        syncMaster: 'm1',
      }),
      makePlayer({
        id: 'm3',
        name: 'Ready Room',
        volume: 100,
        muted: true,
        syncMaster: 'm1',
      }),
    ];
    const mutedGroups = buildSyncGroups(mutedClusterPlayers, 'm1');
    expect(mutedGroups[0].averageVolume).toBe(50);
  });

  it('captures and applies deck presets with leader-first sync ordering and offline tracking', () => {
    const players: Player[] = [
      makePlayer({
        id: 'p1',
        name: 'Bridge Deck 01',
        volume: 64,
        isPlaying: true,
        mode: 'play',
        syncSlaves: ['p2'],
      }),
      makePlayer({ id: 'p2', name: 'Ten Forward', volume: 48, syncMaster: 'p1' }),
      makePlayer({ id: 'p3', name: 'Ready Room', volume: 36 }),
      makePlayer({ id: 'p4', name: 'Sickbay', connected: false }),
    ];

    const captured = captureRoomPreset('Saucer Section', players, 'p1', {
      includeVolumes: true,
      id: 'preset-saucer',
      now: 1000,
    });
    expect(captured).toEqual({
      id: 'preset-saucer',
      name: 'Saucer Section',
      leaderId: 'p1',
      memberIds: ['p1', 'p2'],
      memberVolumes: { p1: 64, p2: 48 },
      createdAt: 1000,
    });

    const preset: RoomPreset = {
      id: 'preset-2',
      name: 'Bridge + Ready Room',
      leaderId: 'p1',
      memberIds: ['p1', 'p3', 'p4'],
      createdAt: 2000,
    };

    expect(Array.from(getSyncedMemberIds(players, 'p1')).sort()).toEqual(['p1', 'p2']);

    const plan = planPresetSyncOperations(players, preset);
    expect(plan.effectiveLeaderId).toBe('p1');
    expect(plan.toUnsync).toEqual(['p2']);
    expect(plan.toSync).toEqual([{ leaderPlayerId: 'p1', joiningPlayerId: 'p3' }]);
    expect(plan.missingIds).toEqual(['p4']);
  });
});
