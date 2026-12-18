import { clamp, distance } from '../geometry.ts';
import { err, ok, WORLD_CONSTANTS } from '../types.ts';
import type {
  CargoLot,
  GameState,
  GoodId,
  LedgerEntry,
  MarketEntry,
  PortId,
  PriceCause,
  PriceModifiers,
  PriceQuote,
  Result,
  StaticGameData,
} from '../types.ts';

export type TradeError =
  | 'NOT_DOCKED'
  | 'UNKNOWN_GOOD'
  | 'INVALID_QUANTITY'
  | 'INSUFFICIENT_STOCK'
  | 'INSUFFICIENT_FUNDS'
  | 'CARGO_FULL'
  | 'INSUFFICIENT_CARGO';

export function getMaxStock(targetStock: number): number {
  return Math.max(10, Math.round(targetStock * WORLD_CONSTANTS.MAX_STOCK_RATIO));
}

/**
 * Computes stock multiplier from current vs target stock.
 * Lower stock raises price; surplus lowers price; strictly clamped.
 */
export function computeStockMultiplier(stock: number, targetStock: number): number {
  const safeTarget = Math.max(1, targetStock);
  const ratio = clamp(stock, 0, getMaxStock(safeTarget)) / safeTarget;
  // Smooth inverse curve damped for playable bulk trading while keeping mean reversion meaningful.
  const raw = Math.pow(Math.max(0.2, ratio), -WORLD_CONSTANTS.STOCK_ELASTICITY);
  return clamp(
    raw,
    WORLD_CONSTANTS.MIN_STOCK_MULTIPLIER,
    WORLD_CONSTANTS.MAX_STOCK_MULTIPLIER,
  );
}

/**
 * Dynamic price formula: P_final = P_base * M_stock * M_season * M_event.
 * Season and event multipliers default to 1.0 in Phase 1 MVP.
 */
export function computeUnitPrices(
  basePrice: number,
  stock: number,
  targetStock: number,
  modifiers?: PriceModifiers,
): { readonly buyPrice: number; readonly sellPrice: number; readonly stockMultiplier: number } {
  const safeBase = Math.max(1, basePrice);
  const stockMultiplier = computeStockMultiplier(stock, targetStock);
  const seasonMul = modifiers?.season ?? 1;
  const eventMul = modifiers?.event ?? 1;
  const mid = safeBase * stockMultiplier * seasonMul * eventMul;
  const buyPrice = Math.max(2, Math.round(mid * WORLD_CONSTANTS.BUY_SPREAD));
  const rawSell = Math.round(mid * WORLD_CONSTANTS.SELL_SPREAD);
  const sellPrice = Math.max(1, Math.min(buyPrice - 1, rawSell));
  return { buyPrice, sellPrice, stockMultiplier };
}

export function classifyPriceCause(
  entry: MarketEntry,
  stockMultiplier: number,
): { readonly cause: PriceCause; readonly causeLabel: string } {
  if (stockMultiplier >= 1.2) {
    return { cause: 'shortage', causeLabel: '재고 부족' };
  }
  if (entry.isOrigin && stockMultiplier <= 1.08) {
    return { cause: 'origin', causeLabel: '특산 원산지' };
  }
  if (stockMultiplier <= 0.85) {
    return { cause: 'surplus', causeLabel: '재고 풍부' };
  }
  if (!entry.isOrigin && stockMultiplier >= 1.08) {
    return { cause: 'high_demand', causeLabel: '수요 높음' };
  }
  return { cause: 'normal', causeLabel: '보통' };
}

export function getPortPriceQuote(
  entry: MarketEntry,
  goodId: GoodId,
): PriceQuote {
  const { buyPrice, sellPrice, stockMultiplier } = computeUnitPrices(
    entry.basePrice,
    entry.stock,
    entry.targetStock,
  );
  const prev = entry.history[entry.history.length - 2] ?? entry.history[entry.history.length - 1];
  const prevPrice = prev ? prev.buyPrice : buyPrice;
  const deltaPercent =
    prevPrice > 0 ? Math.round(((buyPrice - prevPrice) / prevPrice) * 100) : 0;
  const trend: 'up' | 'down' | 'flat' =
    deltaPercent >= 2 ? 'up' : deltaPercent <= -2 ? 'down' : 'flat';
  const { cause, causeLabel } = classifyPriceCause(entry, stockMultiplier);

  return {
    goodId,
    buyPrice,
    sellPrice,
    basePrice: entry.basePrice,
    stock: entry.stock,
    targetStock: entry.targetStock,
    stockMultiplier,
    trend,
    deltaPercent,
    cause,
    causeLabel,
    isOrigin: entry.isOrigin,
  };
}

export function getUsedCargo(
  cargo: Readonly<Record<string, CargoLot>>,
  data: StaticGameData,
): number {
  let total = 0;
  for (const [goodId, lot] of Object.entries(cargo)) {
    const def = data.goodsById.get(goodId as GoodId);
    total += lot.quantity * (def?.unitWeight ?? 1);
  }
  return total;
}

export function getAvailableCargo(state: GameState, data: StaticGameData): number {
  const shipDef = data.shipsById.get(state.ship.shipId);
  const maxCargo = shipDef?.maxCargo ?? 0;
  return Math.max(0, maxCargo - getUsedCargo(state.ship.cargo, data));
}

/** Calculates exact total cost of buying `qty` units using marginal step pricing. */
export function quoteBulkBuy(entry: MarketEntry, qty: number): number {
  let total = 0;
  const count = Math.max(0, Math.floor(qty));
  for (let i = 0; i < count; i++) {
    const { buyPrice } = computeUnitPrices(entry.basePrice, entry.stock - i, entry.targetStock);
    total += buyPrice;
  }
  return total;
}

/** Calculates exact total payout of selling `qty` units using marginal step pricing. */
export function quoteBulkSell(entry: MarketEntry, qty: number): number {
  let total = 0;
  const maxStock = getMaxStock(entry.targetStock);
  const count = Math.max(0, Math.floor(qty));
  for (let i = 0; i < count; i++) {
    const nextStock = Math.min(maxStock, entry.stock + i);
    const { sellPrice } = computeUnitPrices(entry.basePrice, nextStock, entry.targetStock);
    total += sellPrice;
  }
  return total;
}

export function getMaxBuyQuantity(
  state: GameState,
  data: StaticGameData,
  portId: PortId,
  goodId: GoodId,
): number {
  const entry = state.markets[portId]?.[goodId];
  const goodDef = data.goodsById.get(goodId);
  if (!entry || !goodDef) return 0;
  const spaceUnits = Math.floor(getAvailableCargo(state, data) / goodDef.unitWeight);
  const limit = Math.min(entry.stock, spaceUnits);
  let total = 0;
  let count = 0;
  for (let i = 0; i < limit; i++) {
    const { buyPrice } = computeUnitPrices(entry.basePrice, entry.stock - i, entry.targetStock);
    if (total + buyPrice > state.ducats) break;
    total += buyPrice;
    count++;
  }
  return count;
}

export function createInitialMarkets(
  data: StaticGameData,
): Readonly<Record<string, Readonly<Record<string, MarketEntry>>>> {
  const markets: Record<string, Record<string, MarketEntry>> = {};
  for (const port of data.ports) {
    const portMarket: Record<string, MarketEntry> = {};
    for (const good of data.goods) {
      const cfg = port.market[good.id];
      if (!cfg) continue;
      const basePrice = Math.max(2, Math.round(good.basePrice * cfg.priceMultiplier));
      const stock = Math.max(1, Math.round(cfg.targetStock));
      const { buyPrice, sellPrice } = computeUnitPrices(basePrice, stock, cfg.targetStock);
      portMarket[good.id] = {
        stock,
        targetStock: cfg.targetStock,
        basePrice,
        isOrigin: cfg.isOrigin,
        history: [{ day: 1, buyPrice, sellPrice, stock }],
      };
    }
    markets[port.id] = portMarket;
  }
  return markets;
}

function appendHistory(entry: MarketEntry, day: number, nextStock: number): MarketEntry {
  const { buyPrice, sellPrice } = computeUnitPrices(entry.basePrice, nextStock, entry.targetStock);
  const last = entry.history[entry.history.length - 1];
  const snapshot = { day, buyPrice, sellPrice, stock: nextStock };
  const history =
    last && last.day === day
      ? [...entry.history.slice(0, -1), snapshot]
      : [...entry.history, snapshot].slice(-WORLD_CONSTANTS.MAX_HISTORY_POINTS);
  return { ...entry, stock: nextStock, history };
}

export function recordPortLedger(
  ledger: Readonly<Record<string, LedgerEntry>>,
  portId: PortId,
  day: number,
  portMarket: Readonly<Record<string, MarketEntry>>,
): Readonly<Record<string, LedgerEntry>> {
  const goods: Record<
    string,
    { readonly buyPrice: number; readonly sellPrice: number; readonly stock: number; readonly cause: PriceCause }
  > = {};
  for (const [goodId, entry] of Object.entries(portMarket)) {
    const quote = getPortPriceQuote(entry, goodId as GoodId);
    goods[goodId] = {
      buyPrice: quote.buyPrice,
      sellPrice: quote.sellPrice,
      stock: quote.stock,
      cause: quote.cause,
    };
  }
  return {
    ...ledger,
    [portId]: { lastVisitedDay: day, goods },
  };
}

/**
 * Advances all markets by one day with monotonic mean reversion toward targetStock.
 * Never overshoots targetStock or escapes [0, maxStock].
 */
export function advanceMarketsOneDay(
  markets: Readonly<Record<string, Readonly<Record<string, MarketEntry>>>>,
  day: number,
): Readonly<Record<string, Readonly<Record<string, MarketEntry>>>> {
  const nextMarkets: Record<string, Record<string, MarketEntry>> = {};
  for (const [portId, portMarket] of Object.entries(markets)) {
    const nextPortMarket: Record<string, MarketEntry> = {};
    for (const [goodId, entry] of Object.entries(portMarket)) {
      const diff = entry.targetStock - entry.stock;
      let nextStock = entry.stock;
      if (Math.abs(diff) >= 0.5) {
        const rawStep = diff * WORLD_CONSTANTS.MEAN_REVERSION_RATE;
        const step =
          rawStep > 0
            ? Math.min(diff, Math.max(1, Math.round(rawStep)))
            : Math.max(diff, Math.min(-1, Math.round(rawStep)));
        nextStock = clamp(Math.round(entry.stock + step), 0, getMaxStock(entry.targetStock));
      }
      nextPortMarket[goodId] = appendHistory(entry, day, nextStock);
    }
    nextMarkets[portId] = nextPortMarket;
  }
  return nextMarkets;
}

export function buyGood(
  state: GameState,
  data: StaticGameData,
  goodId: GoodId,
  quantity: number,
): Result<{ readonly state: GameState; readonly totalCost: number }, TradeError> {
  if (state.status.kind !== 'docked') return err('NOT_DOCKED');
  const qty = Math.floor(quantity);
  if (!Number.isFinite(qty) || qty <= 0) return err('INVALID_QUANTITY');
  const portId = state.status.portId;
  const goodDef = data.goodsById.get(goodId);
  const portMarket = state.markets[portId];
  const entry = portMarket?.[goodId];
  if (!goodDef || !portMarket || !entry) return err('UNKNOWN_GOOD');
  if (entry.stock < qty) return err('INSUFFICIENT_STOCK');
  const requiredSpace = qty * goodDef.unitWeight;
  if (getAvailableCargo(state, data) < requiredSpace) return err('CARGO_FULL');

  const totalCost = quoteBulkBuy(entry, qty);
  if (state.ducats < totalCost) return err('INSUFFICIENT_FUNDS');

  const nextStock = clamp(entry.stock - qty, 0, getMaxStock(entry.targetStock));
  const nextEntry = appendHistory(entry, state.day, nextStock);
  const nextPortMarket = { ...portMarket, [goodId]: nextEntry };
  const prevLot = state.ship.cargo[goodId];
  const prevQty = prevLot?.quantity ?? 0;
  const prevValue = prevLot ? prevLot.quantity * prevLot.avgBuyPrice : 0;
  const nextQty = prevQty + qty;
  const nextAvg = Math.round(((prevValue + totalCost) / nextQty) * 100) / 100;

  const nextState: GameState = {
    ...state,
    ducats: state.ducats - totalCost,
    ship: {
      ...state.ship,
      cargo: {
        ...state.ship.cargo,
        [goodId]: { quantity: nextQty, avgBuyPrice: nextAvg },
      },
    },
    markets: { ...state.markets, [portId]: nextPortMarket },
    ledger: recordPortLedger(state.ledger, portId, state.day, nextPortMarket),
    recentLog: [
      {
        id: state.nextLogId,
        day: state.day,
        text: `${goodDef.name} ${qty}단위 매입 (-${totalCost.toLocaleString()} 두카트)`,
        tone: 'info' as const,
      },
      ...state.recentLog,
    ].slice(0, 20),
    nextLogId: state.nextLogId + 1,
  };
  return ok({ state: nextState, totalCost });
}

export function sellGood(
  state: GameState,
  data: StaticGameData,
  goodId: GoodId,
  quantity: number,
): Result<{ readonly state: GameState; readonly totalPayout: number; readonly profit: number }, TradeError> {
  if (state.status.kind !== 'docked') return err('NOT_DOCKED');
  const qty = Math.floor(quantity);
  if (!Number.isFinite(qty) || qty <= 0) return err('INVALID_QUANTITY');
  const portId = state.status.portId;
  const goodDef = data.goodsById.get(goodId);
  const portMarket = state.markets[portId];
  const entry = portMarket?.[goodId];
  if (!goodDef || !portMarket || !entry) return err('UNKNOWN_GOOD');

  const lot = state.ship.cargo[goodId];
  if (!lot || lot.quantity < qty) return err('INSUFFICIENT_CARGO');

  const totalPayout = quoteBulkSell(entry, qty);
  const costBasis = Math.round(lot.avgBuyPrice * qty);
  const profit = totalPayout - costBasis;
  const maxStock = getMaxStock(entry.targetStock);
  const nextStock = clamp(entry.stock + qty, 0, maxStock);
  const nextEntry = appendHistory(entry, state.day, nextStock);
  const nextPortMarket = { ...portMarket, [goodId]: nextEntry };

  const nextCargo: Record<string, CargoLot> = { ...state.ship.cargo };
  const remaining = lot.quantity - qty;
  if (remaining <= 0) {
    delete nextCargo[goodId];
  } else {
    nextCargo[goodId] = { quantity: remaining, avgBuyPrice: lot.avgBuyPrice };
  }

  const profitLabel =
    profit >= 0 ? `+${profit.toLocaleString()}` : profit.toLocaleString();

  const nextState: GameState = {
    ...state,
    ducats: state.ducats + totalPayout,
    ship: {
      ...state.ship,
      cargo: nextCargo,
    },
    markets: { ...state.markets, [portId]: nextPortMarket },
    ledger: recordPortLedger(state.ledger, portId, state.day, nextPortMarket),
    stats: {
      ...state.stats,
      totalTradeProfit: state.stats.totalTradeProfit + profit,
    },
    recentLog: [
      {
        id: state.nextLogId,
        day: state.day,
        text: `${goodDef.name} ${qty}단위 매각 (+${totalPayout.toLocaleString()} 두카트, 순익 ${profitLabel})`,
        tone: profit >= 0 ? ('gold' as const) : ('warning' as const),
      },
      ...state.recentLog,
    ].slice(0, 20),
    nextLogId: state.nextLogId + 1,
  };
  return ok({ state: nextState, totalPayout, profit });
}

export interface RouteOpportunity {
  readonly goodId: GoodId;
  readonly targetPortId: PortId;
  readonly buyHere: number;
  readonly sellThere: number;
  readonly unitProfit: number;
  readonly estimatedUnits: number;
  readonly estimatedTotalProfit: number;
  readonly profitPer100px: number;
  readonly distancePx: number;
  readonly lastSeenDay: number;
  readonly staleDays: number;
}

/**
 * Estimates marginal sell payout using recorded ledger snapshot and target port's typical stock,
 * so bulk slippage is accurately reflected in recommended trade routes.
 */
function estimateLedgerBulkPayout(
  targetEntry: LedgerEntry['goods'][string],
  goodBasePrice: number,
  targetMultiplier: number,
  targetStock: number,
  qty: number,
): number {
  const estBasePrice = Math.max(2, Math.round(goodBasePrice * targetMultiplier));
  const fakeEntry: MarketEntry = {
    stock: targetEntry.stock,
    targetStock,
    basePrice: estBasePrice,
    isOrigin: targetEntry.cause === 'origin',
    history: [],
  };
  return quoteBulkSell(fakeEntry, qty);
}

/**
 * Suggests best known trade routes from current port based on recorded ledger prices.
 * Accounts for bulk-trade slippage using the ship's actual cargo/cash capacity so players
 * are never misled into negative-margin ping-pong trades.
 */
export function findBestLedgerRoutes(
  state: GameState,
  data: StaticGameData,
  fromPortId: PortId,
  limit = 8,
): readonly RouteOpportunity[] {
  const fromPort = data.portsById.get(fromPortId);
  const fromMarket = state.markets[fromPortId];
  if (!fromPort || !fromMarket) return [];

  const shipDef = data.shipsById.get(state.ship.shipId);
  const cargoBudget = Math.max(1, shipDef?.maxCargo ?? 45);
  const opportunities: RouteOpportunity[] = [];

  for (const good of data.goods) {
    const entry = fromMarket[good.id];
    if (!entry || entry.stock <= 0) continue;
    const { buyPrice } = computeUnitPrices(entry.basePrice, entry.stock, entry.targetStock);
    const maxBySpace = Math.floor(cargoBudget / Math.max(1, good.unitWeight));
    const maxAffordable = getMaxBuyQuantity(state, data, fromPortId, good.id);
    const lotQty = Math.min(entry.stock, maxAffordable > 0 ? maxAffordable : Math.min(10, maxBySpace));
    if (lotQty <= 0) continue;

    const bulkBuyCost = quoteBulkBuy(entry, lotQty);

    for (const [otherId, ledgerEntry] of Object.entries(state.ledger)) {
      if (otherId === fromPortId) continue;
      const targetPort = data.portsById.get(otherId as PortId);
      const quote = ledgerEntry.goods[good.id];
      const targetCfg = targetPort?.market[good.id];
      if (!targetPort || !quote || !targetCfg) continue;

      const unitProfit = quote.sellPrice - buyPrice;
      if (unitProfit <= 2) continue;

      const bulkSellPayout = estimateLedgerBulkPayout(
        quote,
        good.basePrice,
        targetCfg.priceMultiplier,
        targetCfg.targetStock,
        lotQty,
      );
      const estimatedTotalProfit = bulkSellPayout - bulkBuyCost;
      if (estimatedTotalProfit <= 0) continue;

      const distancePx = Math.max(1, Math.round(distance(fromPort.x, fromPort.y, targetPort.x, targetPort.y)));
      opportunities.push({
        goodId: good.id,
        targetPortId: otherId as PortId,
        buyHere: buyPrice,
        sellThere: quote.sellPrice,
        unitProfit: Math.round(estimatedTotalProfit / lotQty),
        estimatedUnits: lotQty,
        estimatedTotalProfit,
        profitPer100px: Math.round((estimatedTotalProfit / distancePx) * 100),
        distancePx,
        lastSeenDay: ledgerEntry.lastVisitedDay,
        staleDays: Math.max(0, state.day - ledgerEntry.lastVisitedDay),
      });
    }
  }

  return opportunities
    .sort((a, b) => b.estimatedTotalProfit - a.estimatedTotalProfit)
    .slice(0, limit);
}
