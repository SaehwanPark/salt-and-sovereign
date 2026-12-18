import { describe, expect, it } from 'vitest';
import {
  advanceMarketsOneDay,
  advanceWorldEventsOneDay,
  buyGood,
  computeOfficerBonuses,
  computeUnitPrices,
  createInitialGameState,
  dismissOfficer,
  getAvailableCargo,
  getDefaultCabins,
  getEffectiveShipStats,
  getPortPriceQuote,
  getSeasonInfo,
  getSeasonMultiplier,
  getSupplyConsumptionPerDay,
  getTavernRumorsForPort,
  hireOfficer,
  loadStaticGameData,
  parseSaveJson,
  refitCabins,
  sellGood,
  serializeSave,
  WORLD_CONSTANTS,
} from '../src/core/index.ts';
import type { GoodId, OfficerId, PortId, ShipId, TavernRumor, WorldEvent } from '../src/core/index.ts';

const data = loadStaticGameData();

describe('Phase 2 dynamic economy (seasons, events, rumors)', () => {
  it('cycles deterministically through 4 seasons with bounded multipliers', () => {
    expect(getSeasonInfo(1).id).toBe('spring');
    expect(getSeasonInfo(31).id).toBe('summer');
    expect(getSeasonInfo(61).id).toBe('autumn');
    expect(getSeasonInfo(91).id).toBe('winter');
    expect(getSeasonInfo(121)).toMatchObject({ id: 'spring', year: 2, dayInSeason: 1 });

    for (const good of data.goods) {
      for (const day of [1, 35, 65, 95]) {
        const m = getSeasonMultiplier(day, good.id);
        expect(Number.isFinite(m)).toBe(true);
        expect(m).toBeGreaterThanOrEqual(WORLD_CONSTANTS.MIN_SEASON_MULTIPLIER);
        expect(m).toBeLessThanOrEqual(WORLD_CONSTANTS.MAX_SEASON_MULTIPLIER);
      }
    }
  });

  it('clamps extreme combined stock/season/event multipliers and forbids negative or zero prices', () => {
    const low = computeUnitPrices(50, 500, 10, { season: 0.1, event: 0.1 });
    const high = computeUnitPrices(50, 0, 100, { season: 5, event: 5 });

    expect(low.buyPrice).toBeGreaterThanOrEqual(2);
    expect(low.sellPrice).toBeGreaterThanOrEqual(1);
    expect(low.sellPrice).toBeLessThan(low.buyPrice);
    expect(high.buyPrice).toBeLessThanOrEqual(Math.ceil(50 * WORLD_CONSTANTS.FINAL_MAX_MULTIPLIER * WORLD_CONSTANTS.BUY_SPREAD) + 1);
    expect(high.sellPrice).toBeLessThan(high.buyPrice);
  });

  it('advances world events, expires ended events, and emits actionable tavern rumors', () => {
    let acc = {
      worldEvents: [] as readonly WorldEvent[],
      rumors: [] as readonly TavernRumor[],
      rngState: 20261218,
      nextEventId: 1,
      nextRumorId: 1,
    };
    let sawEvent = false;
    for (let day = 1; day <= 40; day++) {
      const step = advanceWorldEventsOneDay({ ...acc, day }, data);
      acc = step;
      if (step.spawnedEvent) sawEvent = true;
      expect(step.worldEvents.length).toBeLessThanOrEqual(WORLD_CONSTANTS.MAX_ACTIVE_EVENTS);
    }
    expect(sawEvent).toBe(true);

    const state = {
      ...createInitialGameState(data, { seed: 77 }),
      worldEvents: acc.worldEvents,
      rumors: acc.rumors,
      day: 40,
    };
    const rumors = getTavernRumorsForPort(state, data, 'lisbon' as PortId);
    expect(rumors.some((r) => r.kind === 'season')).toBe(true);
    expect(rumors.some((r) => r.kind === 'opportunity')).toBe(true);

    const nextMarkets = advanceMarketsOneDay(state.markets, 41, state.worldEvents);
    expect(nextMarkets.lisbon?.salt?.history.at(-1)?.day).toBe(41);
  });
});

describe('Phase 2 officers & cabin refitting', () => {
  it('hires and dismisses officers with passive bonuses while preserving no-arbitrage pricing', () => {
    const start = {
      ...createInitialGameState(data, { startingPortId: 'lisbon' as PortId, seed: 100 }),
      ducats: 5000,
    };
    const offers = start.tavernOffersByPort.lisbon ?? [];
    expect(offers.length).toBeGreaterThan(0);

    const firstId = offers[0]!;
    const hired = hireOfficer(start, data, firstId);
    expect(hired.ok).toBe(true);
    if (!hired.ok) return;
    expect(hired.value.state.hiredOfficerIds).toContain(firstId);

    // Recruiting a stacked quartermaster pair must never make same-port buy->sell profitable.
    const stacked = {
      ...hired.value.state,
      hiredOfficerIds: ['ibn_battuta' as OfficerId, 'alice_contarini' as OfficerId, 'zheng_he' as OfficerId],
    };
    const bonuses = computeOfficerBonuses(stacked.hiredOfficerIds, data);
    expect(bonuses.buyDiscountPct).toBeGreaterThan(0);
    expect(bonuses.supplySavePct).toBeGreaterThan(0);

    const baseUsage = getSupplyConsumptionPerDay(start, data);
    const savedUsage = getSupplyConsumptionPerDay(stacked, data);
    expect(savedUsage.foodPerDay).toBeLessThan(baseUsage.foodPerDay);

    const entry = stacked.markets.lisbon?.salt;
    expect(entry).toBeDefined();
    if (entry) {
      const q = getPortPriceQuote(entry, 'salt' as GoodId, {
        portId: 'lisbon' as PortId,
        day: stacked.day,
        buyDiscountPct: bonuses.buyDiscountPct,
        sellBonusPct: bonuses.sellBonusPct,
      });
      expect(q.sellPrice).toBeLessThan(q.buyPrice);
    }

    const bought = buyGood(stacked, data, 'salt' as GoodId, 5);
    expect(bought.ok).toBe(true);
    if (bought.ok) {
      const sold = sellGood(bought.value.state, data, 'salt' as GoodId, 5);
      expect(sold.ok).toBe(true);
      if (sold.ok) expect(sold.value.profit).toBeLessThanOrEqual(0);
    }

    const dismissed = dismissOfficer(hired.value.state, data, firstId);
    expect(dismissed.ok).toBe(true);
    if (dismissed.ok) expect(dismissed.value.hiredOfficerIds).not.toContain(firstId);
  });

  it('enforces cabin slot invariants and blocks unsafe refits when cargo or crew overflow', () => {
    const start = {
      ...createInitialGameState(data, { startingPortId: 'lisbon' as PortId }),
      ducats: 5000,
    };
    const caravel = data.shipsById.get('caravel' as ShipId)!;
    const def = getDefaultCabins(caravel);
    expect(def.cargo + def.guns + def.quarters).toBe(caravel.cabinSlots);

    // Bad sum rejected
    expect(refitCabins(start, data, { cargo: def.cargo + 1, guns: def.guns, quarters: def.quarters }).ok).toBe(false);

    // Valid refit trading 1 gun slot for 1 cargo slot increases cargo capacity.
    const refitOk = refitCabins(start, data, {
      cargo: def.cargo + 1,
      guns: def.guns - 1,
      quarters: def.quarters,
    });
    expect(refitOk.ok).toBe(true);
    if (!refitOk.ok) return;
    expect(getAvailableCargo(refitOk.value.state, data)).toBe(
      getEffectiveShipStats(caravel, { cargo: def.cargo + 1, guns: def.guns - 1, quarters: def.quarters }).maxCargo,
    );

    // Fill cargo near max, then attempt to shrink cargo cabin -> must fail safely.
    const loaded = buyGood(refitOk.value.state, data, 'salt' as GoodId, 50);
    expect(loaded.ok).toBe(true);
    if (!loaded.ok) return;
    const shrinkRes = refitCabins(loaded.value.state, data, {
      cargo: def.cargo - 1,
      guns: def.guns + 1,
      quarters: def.quarters,
    });
    expect(shrinkRes.ok).toBe(false);
    if (!shrinkRes.ok) expect(shrinkRes.error).toBe('CARGO_EXCEEDS_CAPACITY');
  });

  it('migrates legacy schemaVersion 1 saves cleanly to schemaVersion 2', () => {
    const modern = createInitialGameState(data);
    const v2Raw = JSON.parse(serializeSave(modern, '2026-12-18T12:00:00Z')) as {
      schemaVersion: number;
      state: Record<string, unknown> & { ship: Record<string, unknown> };
    };
    const v1Ship = { ...v2Raw.state.ship };
    delete v1Ship.cabins;
    const v1State: Record<string, unknown> = { ...v2Raw.state, ship: v1Ship };
    delete v1State.worldEvents;
    delete v1State.rumors;
    delete v1State.hiredOfficerIds;
    delete v1State.tavernOffersByPort;
    delete v1State.tavernRefreshDay;
    delete v1State.nextEventId;
    delete v1State.nextRumorId;

    const v1Json = JSON.stringify({ ...v2Raw, schemaVersion: 1, state: v1State });
    const migrated = parseSaveJson(v1Json, data);
    expect(migrated.ok).toBe(true);
    if (!migrated.ok) return;
    expect(migrated.value.schemaVersion).toBe(WORLD_CONSTANTS.SCHEMA_VERSION);
    expect(migrated.value.state.ship.cabins.cargo).toBeGreaterThan(0);
    expect(Object.keys(migrated.value.state.tavernOffersByPort).length).toBe(data.ports.length);
  });
});
