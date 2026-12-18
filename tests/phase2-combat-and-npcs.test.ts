import { describe, expect, it } from 'vitest';
import {
  advanceNpcFleets,
  applyBattleResolution,
  createInitialGameState,
  createInitialNpcFleets,
  createNavalBattle,
  executeBattleAction,
  findHostileEncounter,
  getBroadsideTiles,
  getUsedCargo,
  isPointOnLand,
  loadStaticGameData,
  parseSaveJson,
  serializeSave,
  setSail,
  WORLD_CONSTANTS,
} from '../src/core/index.ts';
import type { NpcFleetState, PortId } from '../src/core/index.ts';

const data = loadStaticGameData();

describe('Phase 2 NPC fleets (Waypoint micro layer)', () => {
  it('spawns balanced merchants, pirates, and named pirate bosses on open sea', () => {
    const startPort = data.portsById.get('lisbon' as PortId)!;
    const spawned = createInitialNpcFleets(data, 123456, startPort.x, startPort.y);
    const merchants = spawned.npcFleets.filter((f) => f.kind === 'merchant');
    const pirates = spawned.npcFleets.filter((f) => f.kind === 'pirate');
    const named = spawned.npcFleets.filter((f) => f.kind === 'named_pirate');

    expect(merchants.length).toBe(WORLD_CONSTANTS.NPC_TARGET_MERCHANTS);
    expect(pirates.length).toBe(WORLD_CONSTANTS.NPC_TARGET_PIRATES);
    expect(named.length).toBe(WORLD_CONSTANTS.NPC_TARGET_NAMED_PIRATES);

    // Advance many steps and verify every NPC fleet stays strictly in navigable water.
    let fleets = spawned.npcFleets;
    let rng = spawned.rngState;
    for (let i = 0; i < 60; i++) {
      const step = advanceNpcFleets(fleets, data, 0.8, rng);
      fleets = step.npcFleets;
      rng = step.rngState;
      for (const f of fleets) {
        expect(isPointOnLand(f.x, f.y, data.geometry), `${f.id} on land`).toBe(false);
      }
    }
  });

  it('ignores merchants for automatic hostile encounters and respects cooldowns', () => {
    const start = createInitialGameState(data, { seed: 99 });
    const merchant = start.npcFleets.find((f) => f.kind === 'merchant')!;
    const pirate = start.npcFleets.find((f) => f.kind === 'pirate')!;

    expect(findHostileEncounter([merchant], merchant.x, merchant.y, 1)).toBeNull();
    expect(findHostileEncounter([pirate], pirate.x, pirate.y, 1)?.id).toBe(pirate.id);
    expect(
      findHostileEncounter([{ ...pirate, cooldownUntilDay: 5 }], pirate.x, pirate.y, 3),
    ).toBeNull();
  });
});

describe('Phase 2 turn-based tactical naval combat', () => {
  function makeTestBattle(overrides?: Partial<NpcFleetState>) {
    const base = createInitialGameState(data, { startingPortId: 'lisbon' as PortId, seed: 42 });
    const sailingRes = setSail(base, data);
    expect(sailingRes.ok).toBe(true);
    const state = sailingRes.ok ? sailingRes.value : base;
    const fleet: NpcFleetState = {
      ...state.npcFleets.find((f) => f.kind === 'pirate')!,
      x: state.ship.x + 20,
      y: state.ship.y,
      hull: 50,
      maxHull: 60,
      crew: 6,
      cannons: 4,
      ducats: 500,
      cargo: { spices: 4 },
      ...overrides,
    };
    return {
      state: { ...state, npcFleets: [fleet] },
      fleet,
      battle: createNavalBattle(state, data, fleet),
    };
  }

  it('validates broadside arcs and sinks enemy when hull reaches 0', () => {
    const { state, battle } = makeTestBattle();
    // Initially player is at (1,3) facing East and enemy at (7,3) -> out of broadside range.
    expect(executeBattleAction(battle, { type: 'broadside_port' }).ok).toBe(false);
    expect(executeBattleAction(battle, { type: 'board' }).ok).toBe(false);

    // Position enemy cleanly in player's starboard firing arc at range 1 with low hull.
    const aligned = {
      ...battle,
      enemy: { ...battle.enemy, x: battle.player.x, y: battle.player.y + 1, hull: 5 },
      player: { ...battle.player, cannons: 12 },
    };
    const lanes = getBroadsideTiles(aligned.player, 'starboard');
    expect(lanes.some((t) => t.x === aligned.enemy.x && t.y === aligned.enemy.y)).toBe(true);

    const shot = executeBattleAction(aligned, { type: 'broadside_starboard' });
    expect(shot.ok).toBe(true);
    if (!shot.ok) return;
    expect(shot.value.phase.kind).toBe('victory_sunk');

    const resolved = applyBattleResolution(state, data, shot.value);
    expect(resolved.ok).toBe(true);
    if (!resolved.ok) return;
    expect(resolved.value.ducats).toBeGreaterThan(state.ducats);
    expect(resolved.value.stats.battlesWon).toBe(1);
    expect(resolved.value.stats.shipsSunk).toBe(1);
    expect(resolved.value.npcFleets.length).toBe(0);
  });

  it('captures enemy ship via boarding and handles sell_prize vs keep_ship choices', () => {
    const { state, battle } = makeTestBattle({ shipId: 'cog' as NpcFleetState['shipId'] });
    const adjacent = {
      ...battle,
      player: { ...battle.player, crew: 18, morale: 100 },
      enemy: { ...battle.enemy, x: battle.player.x + 1, y: battle.player.y, crew: 4, morale: 30 },
    };

    const boarded = executeBattleAction(adjacent, { type: 'board' });
    expect(boarded.ok).toBe(true);
    if (!boarded.ok) return;
    expect(boarded.value.phase.kind).toBe('victory_captured');

    const sold = applyBattleResolution(state, data, boarded.value, 'sell_prize');
    expect(sold.ok).toBe(true);
    if (sold.ok) {
      expect(sold.value.stats.shipsCaptured).toBe(1);
      expect(sold.value.ducats).toBeGreaterThan(state.ducats + 500);
      expect(sold.value.ship.shipId).toBe(state.ship.shipId);
    }

    const kept = applyBattleResolution(state, data, boarded.value, 'keep_ship');
    expect(kept.ok).toBe(true);
    if (kept.ok) {
      expect(kept.value.ship.shipId).toBe('cog');
      expect(kept.value.stats.shipsCaptured).toBe(1);
    }
  });

  it('grants cooldown on flee and rescues safely to nearest port on defeat', () => {
    const { state, fleet, battle } = makeTestBattle();

    const fledBattle = { ...battle, phase: { kind: 'fled' as const } };
    const fledState = applyBattleResolution(state, data, fledBattle);
    expect(fledState.ok).toBe(true);
    if (fledState.ok) {
      const cooled = fledState.value.npcFleets.find((f) => f.id === fleet.id);
      expect(cooled?.cooldownUntilDay).toBeGreaterThan(state.day);
    }

    const lostBattle = { ...battle, phase: { kind: 'defeated' as const } };
    const rescued = applyBattleResolution(state, data, lostBattle);
    expect(rescued.ok).toBe(true);
    if (rescued.ok) {
      expect(rescued.value.status.kind).toBe('docked');
      expect(rescued.value.ship.hull).toBeGreaterThanOrEqual(20);
      expect(rescued.value.stats.rescueCount).toBe(1);
    }
  });

  it('round-trips NPC fleets and battle stats through v2 save JSON', () => {
    const start = createInitialGameState(data, { seed: 2026 });
    const json = serializeSave(start, '2026-12-18T14:00:00Z');
    const parsed = parseSaveJson(json, data);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.value.state.npcFleets.length).toBe(start.npcFleets.length);
    expect(parsed.value.state.npcFleets[0]?.name).toBe(start.npcFleets[0]?.name);
  });

  it('surrenders crippled merchants and auto-liquidates overflow cargo when keeping a smaller prize ship', () => {
    const { state, battle } = makeTestBattle({ kind: 'merchant', hull: 30, maxHull: 100, crew: 10 });
    const merchantInArc = {
      ...battle,
      enemy: { ...battle.enemy, x: battle.player.x, y: battle.player.y + 1, hull: 45, maxHull: 100 },
      player: { ...battle.player, cannons: 6 },
    };
    const shot = executeBattleAction(merchantInArc, { type: 'broadside_starboard' });
    expect(shot.ok).toBe(true);
    if (shot.ok && shot.value.enemy.hull > 0 && shot.value.enemy.hull <= shot.value.enemy.maxHull * 0.35) {
      expect(shot.value.phase.kind).toBe('victory_captured');
    }

    const carrack = data.shipsById.get('carrack' as NpcFleetState['shipId'])!;
    const loadedState = {
      ...state,
      ship: {
        ...state.ship,
        shipId: carrack.id,
        hull: carrack.maxHull,
        crew: 28,
        cargo: { salt: { quantity: 140, avgBuyPrice: 15 } },
      },
    };
    const capturedCaravel = {
      ...battle,
      phase: {
        kind: 'victory_captured' as const,
        loot: { ducats: 200, cargo: {}, prizeShipValue: 700 },
        capturedShipId: 'caravel' as NpcFleetState['shipId'],
      },
    };
    const kept = applyBattleResolution(loadedState, data, capturedCaravel, 'keep_ship');
    expect(kept.ok).toBe(true);
    if (!kept.ok) return;
    const caravelDef = data.shipsById.get('caravel' as NpcFleetState['shipId'])!;
    expect(getUsedCargo(kept.value.ship.cargo, data)).toBeLessThanOrEqual(caravelDef.maxCargo);
    expect(kept.value.ducats).toBeGreaterThan(loadedState.ducats);
  });
});
