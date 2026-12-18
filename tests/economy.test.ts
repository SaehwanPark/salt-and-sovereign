import { describe, expect, it } from 'vitest';
import {
  advanceMarketsOneDay,
  buyGood,
  computeStockMultiplier,
  computeUnitPrices,
  createInitialGameState,
  dockAtPort,
  findBestLedgerRoutes,
  getMaxStock,
  loadStaticGameData,
  quoteBulkBuy,
  quoteBulkSell,
  sellGood,
  WORLD_CONSTANTS,
} from '../src/core/index.ts';
import type { GoodId, PortId } from '../src/core/index.ts';

const data = loadStaticGameData();
const SALT = 'salt' as GoodId;
const SPICES = 'spices' as GoodId;
const ALEXANDRIA = 'alexandria' as PortId;

describe('dynamic economy invariants', () => {
  it('clamps stock multipliers and keeps buy price strictly above sell price', () => {
    for (const stock of [0, 1, 50, 200, 10_000]) {
      const m = computeStockMultiplier(stock, 100);
      expect(Number.isFinite(m)).toBe(true);
      expect(m).toBeGreaterThanOrEqual(WORLD_CONSTANTS.MIN_STOCK_MULTIPLIER);
      expect(m).toBeLessThanOrEqual(WORLD_CONSTANTS.MAX_STOCK_MULTIPLIER);

      const prices = computeUnitPrices(40, stock, 100);
      expect(prices.buyPrice).toBeGreaterThan(prices.sellPrice);
      expect(prices.sellPrice).toBeGreaterThanOrEqual(1);
    }
  });

  it('prevents instant buy-sell arbitrage at the same port', () => {
    const start = createInitialGameState(data);
    const bought = buyGood(start, data, SALT, 15);
    expect(bought.ok).toBe(true);
    if (!bought.ok) return;

    const sold = sellGood(bought.value.state, data, SALT, 15);
    expect(sold.ok).toBe(true);
    if (!sold.ok) return;

    expect(sold.value.profit).toBeLessThanOrEqual(0);
    expect(sold.value.state.ducats).toBeLessThan(start.ducats);
  });

  it('prices bulk trades identically to split single-unit trades', () => {
    const start = createInitialGameState(data);
    const portId = start.status.kind === 'docked' ? start.status.portId : ('lisbon' as PortId);
    const entry = start.markets[portId]?.[SALT];
    expect(entry).toBeDefined();
    if (!entry) return;

    const bulkBuy = quoteBulkBuy(entry, 10);
    let splitBuy = 0;
    let simState = start;
    for (let i = 0; i < 10; i++) {
      const res = buyGood(simState, data, SALT, 1);
      expect(res.ok).toBe(true);
      if (!res.ok) return;
      splitBuy += res.value.totalCost;
      simState = res.value.state;
    }
    expect(splitBuy).toBe(bulkBuy);

    const depletedEntry = simState.markets[portId]?.[SALT];
    expect(depletedEntry).toBeDefined();
    if (!depletedEntry) return;
    const bulkSell = quoteBulkSell(depletedEntry, 10);
    let splitSell = 0;
    for (let i = 0; i < 10; i++) {
      const res = sellGood(simState, data, SALT, 1);
      expect(res.ok).toBe(true);
      if (!res.ok) return;
      splitSell += res.value.totalPayout;
      simState = res.value.state;
    }
    expect(splitSell).toBe(bulkSell);
  });

  it('reverts stock monotonically toward targetStock without overshooting', () => {
    const start = createInitialGameState(data);
    const portId = 'lisbon' as PortId;
    const baseEntry = start.markets[portId]?.[SALT];
    expect(baseEntry).toBeDefined();
    if (!baseEntry) return;

    const maxStock = getMaxStock(baseEntry.targetStock);
    let markets = {
      ...start.markets,
      [portId]: {
        ...start.markets[portId],
        [SALT]: { ...baseEntry, stock: 5 },
      },
    };
    let prevStock = 5;
    for (let day = 2; day <= 35; day++) {
      markets = advanceMarketsOneDay(markets, day);
      const cur = markets[portId]?.[SALT]?.stock ?? -1;
      expect(cur).toBeGreaterThanOrEqual(prevStock);
      expect(cur).toBeLessThanOrEqual(baseEntry.targetStock);
      expect(cur).toBeLessThanOrEqual(maxStock);
      prevStock = cur;
    }
    expect(prevStock).toBe(baseEntry.targetStock);
  });

  it('rejects trades exceeding cargo capacity or ducats', () => {
    const start = createInitialGameState(data);
    const tooMuchCargo = buyGood(start, data, SALT, 60);
    expect(tooMuchCargo.ok).toBe(false);
    if (!tooMuchCargo.ok) expect(tooMuchCargo.error).toBe('CARGO_FULL');

    const tooExpensive = buyGood(start, data, SPICES, 20);
    expect(tooExpensive.ok).toBe(false);
    if (!tooExpensive.ok) expect(tooExpensive.error).toBe('INSUFFICIENT_FUNDS');
  });

  it('discovers profitable routes from visited port ledger entries', () => {
    let state = createInitialGameState(data, { startingPortId: 'lisbon' as PortId });
    const alex = data.portsById.get(ALEXANDRIA);
    expect(alex).toBeDefined();
    if (!alex) return;
    state = { ...state, ship: { ...state.ship, x: alex.x, y: alex.y } };
    const docked = dockAtPort(state, data, ALEXANDRIA);
    expect(docked.ok).toBe(true);
    if (!docked.ok) return;

    const routes = findBestLedgerRoutes(docked.value, data, 'lisbon' as PortId);
    expect(routes.length).toBeGreaterThan(0);
    expect(routes[0]?.unitProfit).toBeGreaterThan(0);
    expect(routes[0]?.estimatedTotalProfit).toBeGreaterThan(0);
  });

  it('supports optional season and event multipliers in computeUnitPrices', () => {
    const base = computeUnitPrices(100, 50, 50);
    const boosted = computeUnitPrices(100, 50, 50, { season: 1.2, event: 1.5 });
    expect(boosted.buyPrice).toBeGreaterThan(base.buyPrice);
    expect(boosted.sellPrice).toBeGreaterThan(base.sellPrice);
  });

  it('ensures every selectable starting port profits on an origin specialty to its nearest port', () => {
    const starts = ['lisbon', 'genoa', 'venice', 'alexandria'] as PortId[];
    for (const startId of starts) {
      const startPort = data.portsById.get(startId);
      expect(startPort).toBeDefined();
      if (!startPort) continue;
      const nearest = data.ports
        .filter((p) => p.id !== startId)
        .sort(
          (a, b) =>
            Math.hypot(a.x - startPort.x, a.y - startPort.y) -
            Math.hypot(b.x - startPort.x, b.y - startPort.y),
        )[0];
      expect(nearest).toBeDefined();
      if (!nearest) continue;

      const state = createInitialGameState(data, { startingPortId: startId });
      const origins = data.goods.filter((g) => startPort.market[g.id]?.isOrigin);
      let anyProfitable = false;
      for (const good of origins) {
        const bought = buyGood(state, data, good.id, 10);
        if (!bought.ok) continue;
        const atNearest = {
          ...bought.value.state,
          ship: { ...bought.value.state.ship, x: nearest.x, y: nearest.y },
        };
        const docked = dockAtPort(atNearest, data, nearest.id);
        if (!docked.ok) continue;
        const sold = sellGood(docked.value, data, good.id, 10);
        if (sold.ok && sold.value.profit > 0) {
          anyProfitable = true;
          break;
        }
      }
      expect(anyProfitable).toBe(true);
    }
  });
});
