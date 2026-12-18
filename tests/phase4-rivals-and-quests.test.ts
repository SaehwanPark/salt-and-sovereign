import { describe, expect, it } from 'vitest';
import {
  abandonHuntQuest,
  acceptHuntQuest,
  applyBattleResolution,
  createInitialGameState,
  createNavalBattle,
  describeAttackConsequence,
  isFleetHostileToPlayer,
  loadStaticGameData,
  parseSaveJson,
  refreshQuests,
  serializeSave,
  WORLD_CONSTANTS,
} from '../src/core/index.ts';
import type { PortId } from '../src/core/index.ts';

const data = loadStaticGameData();

describe('Phase 4 named rival fleets and dynamic hunt quests', () => {
  it('spawns legendary pirates and named rival fleets and populates dynamic quests', () => {
    const state = createInitialGameState(data, { startingPortId: 'lisbon' as PortId, seed: 2026 });
    const legendary = state.npcFleets.filter((f) => f.kind === 'named_pirate');
    const rivals = state.npcFleets.filter((f) => f.kind === 'rival');

    expect(legendary.length).toBe(WORLD_CONSTANTS.NPC_TARGET_NAMED_PIRATES);
    expect(rivals.length).toBe(WORLD_CONSTANTS.NPC_TARGET_RIVALS);
    expect(state.quests.length).toBeGreaterThanOrEqual(4);
    expect(state.quests.some((q) => q.kind === 'legendary_pirate')).toBe(true);
    expect(state.quests.some((q) => q.kind === 'rival_fleet')).toBe(true);

    // Rivals do not ambush unprovoked players.
    for (const r of rivals) {
      expect(isFleetHostileToPlayer(r, state.diplomacy)).toBe(false);
      const conseq = describeAttackConsequence(state, data, r);
      expect(conseq.bountyDelta).toBeNull();
    }
  });

  it('enforces max active quests, allows abandon, and persists across v4 save round-trip', () => {
    let state = createInitialGameState(data, { startingPortId: 'lisbon' as PortId, seed: 77 });
    const first4 = state.quests.slice(0, 4);
    expect(first4.length).toBe(4);

    for (let i = 0; i < WORLD_CONSTANTS.MAX_ACTIVE_QUESTS; i++) {
      const res = acceptHuntQuest(state, first4[i]!.id);
      expect(res.ok).toBe(true);
      if (res.ok) state = res.value;
    }

    const overflow = acceptHuntQuest(state, first4[3]!.id);
    expect(overflow.ok).toBe(false);
    if (!overflow.ok) expect(overflow.error).toBe('MAX_ACTIVE_QUESTS');

    const raw = serializeSave(state, '2026-12-18T00:00:00.000Z');
    const loaded = parseSaveJson(raw, data);
    expect(loaded.ok).toBe(true);
    if (!loaded.ok) return;
    expect(loaded.value.state.quests.filter((q) => q.status === 'active').length).toBe(
      WORLD_CONSTANTS.MAX_ACTIVE_QUESTS,
    );

    const dropped = abandonHuntQuest(loaded.value.state, first4[0]!.id);
    expect(dropped.ok).toBe(true);
    if (!dropped.ok) return;
    expect(dropped.value.quests.filter((q) => q.status === 'active').length).toBe(
      WORLD_CONSTANTS.MAX_ACTIVE_QUESTS - 1,
    );
  });

  it('completes active quest automatically when target fleet is defeated in naval combat', () => {
    const base = createInitialGameState(data, { startingPortId: 'lisbon' as PortId, seed: 303 });
    const quest = base.quests[0]!;
    const accepted = acceptHuntQuest(base, quest.id);
    expect(accepted.ok).toBe(true);
    if (!accepted.ok) return;
    const state = accepted.value;
    const targetFleet = state.npcFleets.find((f) => f.id === quest.targetFleetId)!;
    const startDucats = state.ducats;

    const battle = createNavalBattle(state, data, targetFleet);
    const wonBattle = {
      ...battle,
      phase: {
        kind: 'victory_sunk' as const,
        loot: { ducats: 300, cargo: {}, prizeShipValue: 0 },
      },
    };
    const resolved = applyBattleResolution(state, data, wonBattle);
    expect(resolved.ok).toBe(true);
    if (!resolved.ok) return;

    expect(resolved.value.stats.questsCompleted).toBe(1);
    expect(resolved.value.ducats).toBeGreaterThanOrEqual(startDucats + 300 + quest.rewardDucats);
    expect(
      resolved.value.npcFleets.some((f) => f.id === targetFleet.id),
    ).toBe(false);

    // Refresh drops completed quest and keeps board filled with remaining live fleets.
    const nextBoard = refreshQuests(resolved.value, data);
    expect(nextBoard.quests.some((q) => q.id === quest.id)).toBe(false);
    expect(nextBoard.quests.length).toBeGreaterThanOrEqual(3);
  });
});
