import { describe, expect, it } from 'vitest';
import {
  adjustCrew,
  advanceSailingStep,
  buyGood,
  buyShip,
  buySupplies,
  computeWindEfficiency,
  createInitialGameState,
  loadStaticGameData,
  repairShip,
  restAtPort,
  setSail,
} from '../src/core/index.ts';
import type { GoodId, ShipId } from '../src/core/index.ts';

const data = loadStaticGameData();
const SALT = 'salt' as GoodId;
const COG = 'cog' as ShipId;
const GALLEON = 'galleon' as ShipId;

describe('sailing and wind mechanics', () => {
  it('sails faster with a tailwind than directly into a headwind', () => {
    const wind = { angleRad: 0, strength: 1.2, targetAngleRad: 0, targetStrength: 1.2 };
    const tailwind = computeWindEfficiency(0, wind, 1.0);
    const crosswind = computeWindEfficiency(Math.PI / 2, wind, 1.0);
    const headwind = computeWindEfficiency(Math.PI, wind, 1.0);

    expect(tailwind).toBeGreaterThan(crosswind);
    expect(crosswind).toBeGreaterThan(headwind);
    expect(headwind).toBeGreaterThan(0);
  });

  it('consumes supplies and triggers emergency rescue instead of soft-locking', () => {
    const start = createInitialGameState(data);
    const lowSupply = {
      ...start,
      ship: { ...start.ship, food: 0.6, water: 0.6, morale: 4, hull: 12 },
    };
    const sailing = setSail(lowSupply, data);
    expect(sailing.ok).toBe(true);
    if (!sailing.ok) return;

    let cur = sailing.value;
    let rescued = false;
    for (let i = 0; i < 60; i++) {
      const step = advanceSailingStep(cur, data, {
        dtSeconds: 0.1,
        speedScale: 2,
        desiredHeadingRad: Math.PI * 0.5,
        throttle: 1,
      });
      cur = step.state;
      if (step.rescuedToPortId) {
        rescued = true;
        break;
      }
    }
    expect(rescued).toBe(true);
    expect(cur.status.kind).toBe('docked');
    expect(cur.ship.food).toBeGreaterThan(0);
    expect(cur.ship.water).toBeGreaterThan(0);
    expect(cur.ship.morale).toBeGreaterThan(0);
  });

  it('prevents sailing into mainland land polygons', () => {
    const start = createInitialGameState(data);
    const sailing = setSail(start, data);
    expect(sailing.ok).toBe(true);
    if (!sailing.ok) return;

    // Lisbon is on the west coast of Iberia — heading due East hits land.
    let cur = sailing.value;
    let hitLand = false;
    for (let i = 0; i < 50; i++) {
      const step = advanceSailingStep(cur, data, {
        dtSeconds: 0.1,
        speedScale: 2,
        desiredHeadingRad: 0,
        throttle: 1,
      });
      cur = step.state;
      if (step.collidedLand) {
        hitLand = true;
        break;
      }
    }
    expect(hitLand).toBe(true);
  });
});

describe('shipyard and fleet management', () => {
  it('upgrades ship with trade-in discount and blocks unavailable ships', () => {
    const valenciaPort = data.ports.find((p) => p.id === 'valencia')!;
    const rich = {
      ...createInitialGameState(data, { startingPortId: valenciaPort.id }),
      ducats: 6000,
    };
    const unavailable = buyShip(rich, data, GALLEON);
    expect(unavailable.ok).toBe(false);
    if (!unavailable.ok) expect(unavailable.error).toBe('SHIP_NOT_AVAILABLE');

    const bought = buyShip(rich, data, COG);
    expect(bought.ok).toBe(true);
    if (!bought.ok) return;
    expect(bought.value.state.ship.shipId).toBe(COG);
    expect(bought.value.tradeInValue).toBeGreaterThan(0);
    expect(bought.value.state.ducats).toBe(rich.ducats - bought.value.netCost);
  });

  it('supports repair, supply purchase, crew hiring, and port rest', () => {
    let state = {
      ...createInitialGameState(data),
      ducats: 3000,
    };
    state = { ...state, ship: { ...state.ship, hull: 60, morale: 50 } };

    const repaired = repairShip(state, data);
    expect(repaired.ok).toBe(true);
    if (!repaired.ok) return;
    expect(repaired.value.state.ship.hull).toBe(100);

    const food = buySupplies(repaired.value.state, 'food', 10);
    expect(food.ok).toBe(true);
    if (!food.ok) return;
    expect(food.value.state.ship.food).toBe(state.ship.food + 10);

    const hired = adjustCrew(food.value.state, data, 2);
    expect(hired.ok).toBe(true);
    if (!hired.ok) return;
    expect(hired.value.state.ship.crew).toBe(state.ship.crew + 2);

    const rested = restAtPort(hired.value.state);
    expect(rested.ok).toBe(true);
    if (!rested.ok) return;
    expect(rested.value.state.day).toBe(state.day + 1);
    expect(rested.value.state.ship.morale).toBeGreaterThan(state.ship.morale);
  });

  it('blocks buying a smaller ship when current cargo exceeds capacity', () => {
    const start = { ...createInitialGameState(data), ducats: 20_000 };
    const cogRes = buyShip(start, data, COG);
    expect(cogRes.ok).toBe(true);
    if (!cogRes.ok) return;
    const loaded = buyGood(cogRes.value.state, data, SALT, 60);
    expect(loaded.ok).toBe(true);
    if (!loaded.ok) return;
    const downgrade = buyShip(loaded.value.state, data, 'caravel' as ShipId);
    expect(downgrade.ok).toBe(false);
    if (!downgrade.ok) expect(downgrade.error).toBe('CARGO_TOO_HEAVY');
  });
});
