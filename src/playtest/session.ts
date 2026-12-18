import {
  WORLD_CONSTANTS,
  adjustCrew,
  advanceSailingStep,
  buyGood,
  buyShip,
  buySupplies,
  computeRouteDistance,
  computeWindEfficiency,
  createInitialGameState,
  distance,
  dockAtPort,
  findBestLedgerRoutes,
  getDaysOfSupplies,
  getMaxBuyQuantity,
  getPortPriceQuote,
  getRepairQuote,
  getShipTradeInValue,
  getSupplyConsumptionPerDay,
  getUsedCargo,
  getWindCompassLabel,
  loadStaticGameData,
  parseSaveJson,
  planSeaRoute,
  repairShip,
  restAtPort,
  sellGood,
  serializeSave,
  setSail,
} from '../core/index.ts';
import type {
  GameState,
  GoodId,
  PortId,
  RoutePoint,
  ShipId,
  StaticGameData,
} from '../core/index.ts';
import type {
  DucatSample,
  MarketQuoteView,
  PlaytestActionOutcome,
  PlaytestObservation,
  PlaytestReport,
  PlaytestTelemetry,
  PlaytestVisibility,
  PortDirectoryEntry,
  ShipyardOfferView,
  TesterNote,
  TesterNoteCategory,
  TesterSentiment,
  VoyageAdvanceSummary,
} from './types.ts';

interface MutableTelemetry {
  actionCount: number;
  failedActions: Record<string, number>;
  buys: number;
  sells: number;
  shipsPurchased: number;
  repairs: number;
  rests: number;
  voyagesStarted: number;
  voyagesCompleted: number;
  totalSailingDays: number;
  rescues: number;
  landCollisions: number;
  headwindSteps: number;
  tailwindSteps: number;
  totalWindSamples: number;
  windFactorSum: number;
  peakDucats: number;
  minDucats: number;
  visitedPortOrder: PortId[];
  galleonAcquiredDay: number | null;
  ducatHistory: DucatSample[];
}

interface ActiveRouteState {
  points: RoutePoint[];
  targetPortId: PortId | null;
}

export interface PlaytestSessionOptions {
  readonly data?: StaticGameData;
  readonly visibility?: PlaytestVisibility;
  readonly startingPortId?: PortId;
  readonly seed?: number;
}

const ERROR_LABELS: Readonly<Record<string, string>> = {
  NOT_DOCKED: '항구에 정박 중일 때만 가능합니다.',
  INSUFFICIENT_STOCK: '항구 재고가 부족합니다.',
  INSUFFICIENT_FUNDS: '보유 두카트가 부족합니다.',
  CARGO_FULL: '화물칸이 가득 찼습니다.',
  INSUFFICIENT_CARGO: '보유 화물이 부족합니다.',
  CARGO_TOO_HEAVY: '적재된 화물이 새 선박의 용량을 초과합니다.',
  SHIP_NOT_AVAILABLE: '이 항구 조선소에서 건조할 수 없는 선박입니다.',
  SAME_SHIP: '이미 운항 중인 선박입니다.',
  CREW_OUT_OF_RANGE: '선박의 허용 선원 인원을 벗어납니다.',
  NO_SUPPLIES: '식량과 식수가 부족해 출항할 수 없습니다.',
  ALREADY_FULL_HULL: '이미 선체가 완벽한 상태입니다.',
  INVALID_QUANTITY: '유효하지 않은 수량입니다.',
};

const WAYPOINT_ARRIVAL_RADIUS = 16;
const STEP_DT_SECONDS = 0.1;
const MAX_HISTORY_SAMPLES = 120;

function createInitialTelemetry(initialState: GameState): MutableTelemetry {
  const startVisited = [...initialState.stats.portsVisited];
  return {
    actionCount: 0,
    failedActions: {},
    buys: 0,
    sells: 0,
    shipsPurchased: 0,
    repairs: 0,
    rests: 0,
    voyagesStarted: 0,
    voyagesCompleted: 0,
    totalSailingDays: 0,
    rescues: 0,
    landCollisions: 0,
    headwindSteps: 0,
    tailwindSteps: 0,
    totalWindSamples: 0,
    windFactorSum: 0,
    peakDucats: initialState.ducats,
    minDucats: initialState.ducats,
    visitedPortOrder: startVisited,
    galleonAcquiredDay: initialState.stats.galleonAcquired ? initialState.day : null,
    ducatHistory: [
      {
        day: initialState.day,
        ducats: initialState.ducats,
        netWorth: initialState.ducats,
        event: 'start',
      },
    ],
  };
}

/**
 * Engine-independent playtest session wrapping `src/core/`.
 * Supports authentic fog-of-war `player` visibility and `inspector` QA visibility.
 */
export class PlaytestSession {
  public readonly data: StaticGameData;
  private visibility: PlaytestVisibility;
  private state: GameState;
  private activeRoute: ActiveRouteState | null = null;
  private telemetry: MutableTelemetry;
  private notes: TesterNote[] = [];
  private nextNoteId = 1;

  constructor(options: PlaytestSessionOptions = {}) {
    this.data = options.data ?? loadStaticGameData();
    this.visibility = options.visibility ?? 'player';
    this.state = createInitialGameState(this.data, {
      ...(options.startingPortId !== undefined ? { startingPortId: options.startingPortId } : {}),
      ...(options.seed !== undefined ? { seed: options.seed } : {}),
    });
    this.telemetry = createInitialTelemetry(this.state);
  }

  public getState(): GameState {
    return this.state;
  }

  /** Mirrors an external runtime state (used by the ?playtest=1 browser bridge). */
  public syncExternalState(nextState: GameState): void {
    this.state = nextState;
    if (nextState.status.kind === 'docked') {
      this.trackVisitedPort(nextState.status.portId);
    }
    this.telemetry.peakDucats = Math.max(this.telemetry.peakDucats, nextState.ducats);
    this.telemetry.minDucats = Math.min(this.telemetry.minDucats, nextState.ducats);
    if (nextState.stats.galleonAcquired && this.telemetry.galleonAcquiredDay === null) {
      this.telemetry.galleonAcquiredDay = nextState.day;
    }
  }

  public getVisibility(): PlaytestVisibility {
    return this.visibility;
  }

  public setVisibility(next: PlaytestVisibility): void {
    this.visibility = next;
  }

  public getTelemetry(): PlaytestTelemetry {
    const avgWindFactor =
      this.telemetry.totalWindSamples > 0
        ? Math.round((this.telemetry.windFactorSum / this.telemetry.totalWindSamples) * 100) / 100
        : 1;
    return {
      actionCount: this.telemetry.actionCount,
      failedActions: { ...this.telemetry.failedActions },
      buys: this.telemetry.buys,
      sells: this.telemetry.sells,
      shipsPurchased: this.telemetry.shipsPurchased,
      repairs: this.telemetry.repairs,
      rests: this.telemetry.rests,
      voyagesStarted: this.telemetry.voyagesStarted,
      voyagesCompleted: this.telemetry.voyagesCompleted,
      totalSailingDays: Math.round(this.telemetry.totalSailingDays * 10) / 10,
      rescues: this.telemetry.rescues,
      landCollisions: this.telemetry.landCollisions,
      headwindSteps: this.telemetry.headwindSteps,
      tailwindSteps: this.telemetry.tailwindSteps,
      totalWindSamples: this.telemetry.totalWindSamples,
      avgWindFactor,
      peakDucats: this.telemetry.peakDucats,
      minDucats: this.telemetry.minDucats,
      visitedPortOrder: [...this.telemetry.visitedPortOrder],
      galleonAcquiredDay: this.telemetry.galleonAcquiredDay,
      ducatHistory: [...this.telemetry.ducatHistory],
    };
  }

  public getNotes(): readonly TesterNote[] {
    return [...this.notes];
  }

  public newGame(options: {
    readonly startingPortId?: PortId;
    readonly seed?: number;
    readonly visibility?: PlaytestVisibility;
  } = {}): PlaytestActionOutcome {
    if (options.visibility) {
      this.visibility = options.visibility;
    }
    this.state = createInitialGameState(this.data, {
      ...(options.startingPortId !== undefined ? { startingPortId: options.startingPortId } : {}),
      ...(options.seed !== undefined ? { seed: options.seed } : {}),
    });
    this.activeRoute = null;
    this.telemetry = createInitialTelemetry(this.state);
    this.notes = [];
    this.nextNoteId = 1;
    const startPortId = this.state.status.kind === 'docked' ? this.state.status.portId : null;
    const startPortName = startPortId ? (this.data.portsById.get(startPortId)?.name ?? startPortId) : '바다';
    return {
      ok: true,
      action: 'new_game',
      summary: `${startPortName}에서 새 항해를 시작했습니다 (mode=${this.visibility}, seed=${this.state.rngState}).`,
      observation: this.observe(),
    };
  }

  public estimateNetWorth(): number {
    let cargoValue = 0;
    const dockedPortId = this.state.status.kind === 'docked' ? this.state.status.portId : null;
    for (const [goodId, lot] of Object.entries(this.state.ship.cargo)) {
      if (lot.quantity <= 0) continue;
      if (dockedPortId) {
        const entry = this.state.markets[dockedPortId]?.[goodId];
        if (entry) {
          cargoValue += getPortPriceQuote(entry, goodId as GoodId).sellPrice * lot.quantity;
          continue;
        }
      }
      cargoValue += Math.round(lot.avgBuyPrice * lot.quantity);
    }
    const shipDef = this.data.shipsById.get(this.state.ship.shipId);
    const shipValue = shipDef ? getShipTradeInValue(shipDef, this.state.ship.hull) : 0;
    return this.state.ducats + cargoValue + shipValue;
  }

  public observe(): PlaytestObservation {
    const s = this.state;
    const shipDef = this.data.shipsById.get(s.ship.shipId);
    const galleonDef = this.data.shipsById.get('galleon' as ShipId);
    const galleonPrice = galleonDef?.price ?? 12000;
    const netWorth = this.estimateNetWorth();
    const { foodDays, waterDays } = getDaysOfSupplies(s, this.data);
    const windEff = shipDef
      ? Math.round(computeWindEfficiency(s.ship.headingRad, s.wind, shipDef.windEfficiency) * 100)
      : 100;
    const cargo = Object.entries(s.ship.cargo)
      .filter(([, lot]) => lot.quantity > 0)
      .map(([goodId, lot]) => ({
        goodId: goodId as GoodId,
        name: this.data.goodsById.get(goodId as GoodId)?.name ?? goodId,
        quantity: lot.quantity,
        avgBuyPrice: lot.avgBuyPrice,
      }));

    const dockedPort =
      s.status.kind === 'docked' ? (this.data.portsById.get(s.status.portId) ?? null) : null;

    let market: MarketQuoteView[] | null = null;
    let shipyard: PlaytestObservation['shipyard'] = null;
    let supplies: PlaytestObservation['supplies'] = null;
    let ledgerRoutes: PlaytestObservation['ledgerRoutes'] = [];

    if (dockedPort) {
      const portMarket = s.markets[dockedPort.id] ?? {};
      market = this.data.goods
        .map((good): MarketQuoteView | null => {
          const entry = portMarket[good.id];
          if (!entry) return null;
          const quote = getPortPriceQuote(entry, good.id);
          const lot = s.ship.cargo[good.id];
          return {
            goodId: good.id,
            name: good.name,
            unitWeight: good.unitWeight,
            buyPrice: quote.buyPrice,
            sellPrice: quote.sellPrice,
            basePrice: quote.basePrice,
            stock: quote.stock,
            targetStock: quote.targetStock,
            cause: quote.cause,
            causeLabel: quote.causeLabel,
            trend: quote.trend,
            deltaPercent: quote.deltaPercent,
            isOrigin: quote.isOrigin,
            maxBuyQty: getMaxBuyQuantity(s, this.data, dockedPort.id, good.id),
            ownedQty: lot?.quantity ?? 0,
            avgBuyPrice: lot ? lot.avgBuyPrice : null,
          };
        })
        .filter((item): item is MarketQuoteView => item !== null);

      const repair = getRepairQuote(s, this.data);
      const usedCargo = getUsedCargo(s.ship.cargo, this.data);
      const tradeInValue = shipDef ? getShipTradeInValue(shipDef, s.ship.hull) : 0;
      const offers: ShipyardOfferView[] = this.data.ships.map((offer) => {
        const isCurrent = offer.id === s.ship.shipId;
        const netCost = isCurrent ? 0 : Math.max(0, offer.price - tradeInValue);
        const availableHere = dockedPort.availableShips.includes(offer.id);
        return {
          shipId: offer.id,
          name: offer.name,
          tier: offer.tier,
          price: offer.price,
          tradeInValue,
          netCost,
          maxCargo: offer.maxCargo,
          maxHull: offer.maxHull,
          speed: offer.speed,
          windEfficiency: offer.windEfficiency,
          minCrew: offer.minCrew,
          maxCrew: offer.maxCrew,
          availableHere,
          isCurrent,
          affordable: !isCurrent && s.ducats >= netCost,
          cargoFits: usedCargo <= offer.maxCargo,
        };
      });
      shipyard = {
        missingHull: repair.missingHull,
        repairCostPerHull: repair.costPerHull,
        fullRepairCost: repair.fullCost,
        offers,
      };

      const consumption = getSupplyConsumptionPerDay(s, this.data);
      supplies = {
        foodPrice: WORLD_CONSTANTS.FOOD_PRICE_PER_UNIT,
        waterPrice: WORLD_CONSTANTS.WATER_PRICE_PER_UNIT,
        crewHireCost: WORLD_CONSTANTS.CREW_HIRE_COST,
        restCost: s.ship.crew * WORLD_CONSTANTS.REST_COST_PER_CREW,
        foodPerDay: Math.round(consumption.foodPerDay * 100) / 100,
        waterPerDay: Math.round(consumption.waterPerDay * 100) / 100,
      };

      ledgerRoutes = findBestLedgerRoutes(s, this.data, dockedPort.id, 8).map((op) => ({
        goodId: op.goodId,
        goodName: this.data.goodsById.get(op.goodId)?.name ?? op.goodId,
        targetPortId: op.targetPortId,
        targetPortName: this.data.portsById.get(op.targetPortId)?.name ?? op.targetPortId,
        buyHere: op.buyHere,
        sellThere: op.sellThere,
        unitProfit: op.unitProfit,
        distancePx: op.distancePx,
        lastSeenDay: op.lastSeenDay,
      }));
    }

    const activeRoute = this.activeRoute
      ? {
          targetPortId: this.activeRoute.targetPortId,
          targetPortName: this.activeRoute.targetPortId
            ? (this.data.portsById.get(this.activeRoute.targetPortId)?.name ?? this.activeRoute.targetPortId)
            : null,
          remainingWaypoints: this.activeRoute.points.length,
          remainingDistance: Math.round(
            computeRouteDistance(s.ship.x, s.ship.y, this.activeRoute.points),
          ),
          nextPoint: this.activeRoute.points[0] ?? null,
        }
      : null;

    const status: PlaytestObservation['status'] =
      s.status.kind === 'docked'
        ? {
            kind: 'docked',
            portId: s.status.portId,
            portName: dockedPort?.name ?? s.status.portId,
            regionId: dockedPort?.regionId ?? 'unknown',
            description: dockedPort?.description ?? '',
          }
        : {
            kind: 'sailing',
            x: Math.round(s.ship.x),
            y: Math.round(s.ship.y),
            nearestPortId: s.status.nearestPortId,
            nearestPortName: s.status.nearestPortId
              ? (this.data.portsById.get(s.status.nearestPortId)?.name ?? s.status.nearestPortId)
              : null,
            canDockPortId: s.status.canDockPortId,
            canDockPortName: s.status.canDockPortId
              ? (this.data.portsById.get(s.status.canDockPortId)?.name ?? s.status.canDockPortId)
              : null,
          };

    const obs: PlaytestObservation = {
      visibility: this.visibility,
      day: s.day,
      ducats: s.ducats,
      netWorthEstimate: netWorth,
      galleonGoal: {
        galleonPrice,
        acquired: s.stats.galleonAcquired,
        progressPct: Math.min(100, Math.round((netWorth / Math.max(1, galleonPrice)) * 100)),
      },
      status,
      ship: {
        shipId: s.ship.shipId,
        name: shipDef?.name ?? s.ship.shipId,
        tier: shipDef?.tier ?? 1,
        hull: s.ship.hull,
        maxHull: shipDef?.maxHull ?? s.ship.hull,
        crew: s.ship.crew,
        minCrew: shipDef?.minCrew ?? 1,
        maxCrew: shipDef?.maxCrew ?? s.ship.crew,
        morale: s.ship.morale,
        food: s.ship.food,
        water: s.ship.water,
        foodDays,
        waterDays,
        usedCargo: getUsedCargo(s.ship.cargo, this.data),
        maxCargo: shipDef?.maxCargo ?? 0,
        cargo,
      },
      wind: {
        label: getWindCompassLabel(s.wind.angleRad),
        angleDeg: Math.round(((s.wind.angleRad * 180) / Math.PI + 360) % 360),
        strength: Math.round(s.wind.strength * 100) / 100,
        currentEfficiencyPct: windEff,
      },
      activeRoute,
      market,
      shipyard,
      supplies,
      ledgerRoutes,
      portsVisitedCount: s.stats.portsVisited.length,
      totalPortsCount: this.data.ports.length,
      stats: {
        distanceSailed: Math.round(s.stats.distanceSailed),
        totalTradeProfit: s.stats.totalTradeProfit,
        rescueCount: s.stats.rescueCount,
        galleonAcquired: s.stats.galleonAcquired,
      },
      recentLog: s.recentLog.slice(0, 6).map((l) => ({
        day: l.day,
        tone: l.tone,
        text: l.text,
      })),
    };

    if (this.visibility === 'inspector') {
      return {
        ...obs,
        diagnostics: {
          rngState: s.rngState,
          dayProgress: Math.round(s.dayProgress * 1000) / 1000,
        },
      };
    }
    return obs;
  }

  public listPorts(): readonly PortDirectoryEntry[] {
    return this.data.ports.map((port) => {
      const ledgerEntry = this.state.ledger[port.id];
      const visited = this.state.stats.portsVisited.includes(port.id);
      const base: PortDirectoryEntry = {
        portId: port.id,
        name: port.name,
        englishName: port.englishName,
        regionId: port.regionId,
        culture: port.culture,
        x: port.x,
        y: port.y,
        distanceFromShip: Math.round(
          distance(this.state.ship.x, this.state.ship.y, port.x, port.y),
        ),
        visited,
        lastVisitedDay: ledgerEntry ? ledgerEntry.lastVisitedDay : null,
        availableShips: port.availableShips,
        ...(ledgerEntry ? { knownPrices: ledgerEntry.goods } : {}),
      };

      if (this.visibility === 'inspector') {
        const portMarket = this.state.markets[port.id] ?? {};
        const actual: Record<
          string,
          {
            readonly buyPrice: number;
            readonly sellPrice: number;
            readonly stock: number;
            readonly targetStock: number;
            readonly cause: 'origin' | 'shortage' | 'surplus' | 'high_demand' | 'normal';
            readonly isOrigin: boolean;
          }
        > = {};
        for (const good of this.data.goods) {
          const entry = portMarket[good.id];
          if (!entry) continue;
          const q = getPortPriceQuote(entry, good.id);
          actual[good.id] = {
            buyPrice: q.buyPrice,
            sellPrice: q.sellPrice,
            stock: q.stock,
            targetStock: q.targetStock,
            cause: q.cause,
            isOrigin: q.isOrigin,
          };
        }
        return { ...base, inspectorActualPrices: actual };
      }

      return base;
    });
  }

  public buy(goodId: GoodId, quantity: number | 'max'): PlaytestActionOutcome {
    if (this.state.status.kind !== 'docked') {
      return this.fail('trade_buy', 'NOT_DOCKED', '항구에 정박 중일 때만 매입할 수 있습니다.');
    }
    const qty =
      quantity === 'max'
        ? getMaxBuyQuantity(this.state, this.data, this.state.status.portId, goodId)
        : Math.floor(quantity);
    if (qty <= 0) {
      return this.fail(
        'trade_buy',
        'INVALID_QUANTITY',
        '매입 가능 수량이 0입니다 (자금/화물칸/재고 부족).',
      );
    }
    const res = buyGood(this.state, this.data, goodId, qty);
    if (!res.ok) {
      return this.fail('trade_buy', res.error, ERROR_LABELS[res.error] ?? `매입 실패: ${res.error}`);
    }
    this.state = res.value.state;
    this.telemetry.actionCount++;
    this.telemetry.buys++;
    this.recordDucatSnapshot(`buy:${goodId}`);
    const goodName = this.data.goodsById.get(goodId)?.name ?? goodId;
    return {
      ok: true,
      action: 'trade_buy',
      summary: `${goodName} ${qty}단위 매입 (-${res.value.totalCost.toLocaleString()} 두카트).`,
      details: { goodId, quantity: qty, totalCost: res.value.totalCost },
      observation: this.observe(),
    };
  }

  public sell(goodId: GoodId, quantity: number | 'all'): PlaytestActionOutcome {
    const owned = this.state.ship.cargo[goodId]?.quantity ?? 0;
    const qty = quantity === 'all' ? owned : Math.floor(quantity);
    if (qty <= 0) {
      return this.fail('trade_sell', 'INSUFFICIENT_CARGO', '보유 화물이 없어 매각할 수 없습니다.');
    }
    const res = sellGood(this.state, this.data, goodId, qty);
    if (!res.ok) {
      return this.fail('trade_sell', res.error, ERROR_LABELS[res.error] ?? `매각 실패: ${res.error}`);
    }
    this.state = res.value.state;
    this.telemetry.actionCount++;
    this.telemetry.sells++;
    this.recordDucatSnapshot(`sell:${goodId}`);
    const goodName = this.data.goodsById.get(goodId)?.name ?? goodId;
    const sign = res.value.profit >= 0 ? '+' : '';
    return {
      ok: true,
      action: 'trade_sell',
      summary: `${goodName} ${qty}단위 매각 (+${res.value.totalPayout.toLocaleString()}, 순익 ${sign}${res.value.profit.toLocaleString()}).`,
      details: {
        goodId,
        quantity: qty,
        totalPayout: res.value.totalPayout,
        profit: res.value.profit,
      },
      observation: this.observe(),
    };
  }

  public shipyardAction(
    kind: 'buy_ship' | 'repair',
    options: { readonly shipId?: ShipId; readonly hullPoints?: number } = {},
  ): PlaytestActionOutcome {
    if (kind === 'repair') {
      const res = repairShip(this.state, this.data, options.hullPoints);
      if (!res.ok) {
        return this.fail('shipyard_repair', res.error, ERROR_LABELS[res.error] ?? `선체 수리 실패: ${res.error}`);
      }
      this.state = res.value.state;
      this.telemetry.actionCount++;
      this.telemetry.repairs++;
      this.recordDucatSnapshot('repair');
      return {
        ok: true,
        action: 'shipyard_repair',
        summary: `선체 +${res.value.repaired} 수리 완료 (-${res.value.cost.toLocaleString()} 두카트).`,
        details: { repaired: res.value.repaired, cost: res.value.cost },
        observation: this.observe(),
      };
    }

    if (!options.shipId) {
      return this.fail('shipyard_buy_ship', 'UNKNOWN_SHIP', 'shipId가 필요합니다.');
    }
    const res = buyShip(this.state, this.data, options.shipId);
    if (!res.ok) {
      return this.fail('shipyard_buy_ship', res.error, ERROR_LABELS[res.error] ?? `선박 구매 실패: ${res.error}`);
    }
    this.state = res.value.state;
    this.telemetry.actionCount++;
    this.telemetry.shipsPurchased++;
    if (res.value.state.stats.galleonAcquired && this.telemetry.galleonAcquiredDay === null) {
      this.telemetry.galleonAcquiredDay = res.value.state.day;
    }
    this.recordDucatSnapshot(`ship:${options.shipId}`);
    const shipName = this.data.shipsById.get(options.shipId)?.name ?? options.shipId;
    return {
      ok: true,
      action: 'shipyard_buy_ship',
      summary: `${shipName} 인수 (보상 ${res.value.tradeInValue.toLocaleString()} / 실지불 ${res.value.netCost.toLocaleString()}).`,
      details: {
        shipId: options.shipId,
        netCost: res.value.netCost,
        tradeInValue: res.value.tradeInValue,
      },
      observation: this.observe(),
    };
  }

  public suppliesAction(
    kind: 'buy_food' | 'buy_water' | 'adjust_crew' | 'rest',
    amount = 0,
  ): PlaytestActionOutcome {
    if (kind === 'buy_food' || kind === 'buy_water') {
      const supplyKind = kind === 'buy_food' ? 'food' : 'water';
      const res = buySupplies(this.state, supplyKind, amount);
      if (!res.ok) {
        return this.fail(`supplies_${kind}`, res.error, ERROR_LABELS[res.error] ?? `보급 실패: ${res.error}`);
      }
      this.state = res.value.state;
      this.telemetry.actionCount++;
      this.recordDucatSnapshot(kind);
      return {
        ok: true,
        action: `supplies_${kind}`,
        summary: `${supplyKind === 'food' ? '식량' : '식수'} +${Math.floor(amount)} 보급 (-${res.value.cost.toLocaleString()} 두카트).`,
        details: { kind: supplyKind, quantity: Math.floor(amount), cost: res.value.cost },
        observation: this.observe(),
      };
    }

    if (kind === 'adjust_crew') {
      const res = adjustCrew(this.state, this.data, amount);
      if (!res.ok) {
        return this.fail('supplies_crew', res.error, ERROR_LABELS[res.error] ?? `선원 조정 실패: ${res.error}`);
      }
      this.state = res.value.state;
      this.telemetry.actionCount++;
      this.recordDucatSnapshot('crew');
      return {
        ok: true,
        action: 'supplies_crew',
        summary: `선원 ${Math.trunc(amount) > 0 ? `+${Math.trunc(amount)} 고용` : `${Math.trunc(amount)} 해고`} (현재 ${this.state.ship.crew}명).`,
        details: { delta: Math.trunc(amount), crew: this.state.ship.crew, cost: res.value.cost },
        observation: this.observe(),
      };
    }

    const res = restAtPort(this.state);
    if (!res.ok) {
      return this.fail('supplies_rest', res.error, `휴식 실패: ${res.error}`);
    }
    this.state = res.value.state;
    this.telemetry.actionCount++;
    this.telemetry.rests++;
    this.recordDucatSnapshot('rest');
    return {
      ok: true,
      action: 'supplies_rest',
      summary: `하루 휴식 완료 (Day ${this.state.day}, 사기 ${this.state.ship.morale}, -${res.value.cost.toLocaleString()}).`,
      details: { cost: res.value.cost, morale: this.state.ship.morale },
      observation: this.observe(),
    };
  }

  public sailToPort(
    portId: PortId,
    options: {
      readonly autoAdvance?: boolean;
      readonly maxDays?: number;
      readonly stopOnLowSupplyDays?: number;
    } = {},
  ): PlaytestActionOutcome {
    const port = this.data.portsById.get(portId);
    if (!port) {
      return this.fail('sail_to_port', 'UNKNOWN_PORT', `알 수 없는 항구 ID: ${portId}`);
    }

    if (this.state.status.kind === 'docked' && this.state.status.portId === portId) {
      return this.fail('sail_to_port', 'ALREADY_DOCKED_HERE', `이미 ${port.name}에 정박 중입니다.`);
    }

    // Validate sea route before departing so failed route plans never mutate docked state.
    const routeRes = planSeaRoute(
      this.state.ship.x,
      this.state.ship.y,
      port.x,
      port.y,
      this.data,
      { targetPortId: portId },
    );
    if (!routeRes.ok) {
      return this.fail('sail_to_port', routeRes.error, `해상 항로를 찾지 못했습니다: ${routeRes.error}`);
    }

    if (this.state.status.kind === 'docked') {
      const sailRes = setSail(this.state, this.data);
      if (!sailRes.ok) {
        return this.fail(
          'sail_to_port',
          sailRes.error,
          ERROR_LABELS[sailRes.error] ?? `출항 실패: ${sailRes.error}`,
        );
      }
      this.state = sailRes.value;
      this.telemetry.voyagesStarted++;
    }

    this.activeRoute = {
      points: [...routeRes.value.points],
      targetPortId: portId,
    };
    this.telemetry.actionCount++;

    const autoAdvance = options.autoAdvance ?? true;
    if (!autoAdvance) {
      return {
        ok: true,
        action: 'sail_to_port',
        summary: `${port.name} 항로를 설정했습니다 (거리 ${Math.round(routeRes.value.totalDistance)}px, 경유지 ${routeRes.value.points.length}개).`,
        details: {
          portId,
          waypoints: routeRes.value.points.length,
          totalDistance: Math.round(routeRes.value.totalDistance),
          stopReason: 'plotted_only',
        },
        observation: this.observe(),
      };
    }

    const advance = this.advanceInternal({
      maxDays: options.maxDays ?? 25,
      stopOnLowSupplyDays: options.stopOnLowSupplyDays ?? 2,
    });
    const summaryText =
      advance.stopReason === 'arrived'
        ? `${port.name} 입항 완료 (${advance.daysElapsed}일, 거리 ${advance.distanceSailed}px, 평균 풍속효율 ${Math.round(advance.avgWindFactor * 100)}%).`
        : advance.stopReason === 'rescued'
          ? `항해 중 긴급 구조되어 ${advance.rescuedToPortId ?? '항구'}로 예인되었습니다 (${advance.daysElapsed}일).`
          : `${port.name} 항해 중단 (${advance.stopReason}, ${advance.daysElapsed}일 경과, 거리 ${advance.distanceSailed}px).`;

    return {
      ok: true,
      action: 'sail_to_port',
      summary: summaryText,
      details: { ...advance },
      observation: this.observe(),
    };
  }

  public sailToPoint(
    x: number,
    y: number,
    options: { readonly autoAdvance?: boolean; readonly maxDays?: number } = {},
  ): PlaytestActionOutcome {
    // Validate destination before departing so LAND_BLOCKED preserves docked state.
    const routeRes = planSeaRoute(this.state.ship.x, this.state.ship.y, x, y, this.data, {
      snapFromLand: true,
    });
    if (!routeRes.ok) {
      return this.fail('sail_to_point', routeRes.error, '육지 또는 도달 불가 지점입니다.');
    }

    if (this.state.status.kind === 'docked') {
      const sailRes = setSail(this.state, this.data);
      if (!sailRes.ok) {
        return this.fail(
          'sail_to_point',
          sailRes.error,
          ERROR_LABELS[sailRes.error] ?? `출항 실패: ${sailRes.error}`,
        );
      }
      this.state = sailRes.value;
      this.telemetry.voyagesStarted++;
    }

    this.activeRoute = {
      points: [...routeRes.value.points],
      targetPortId: null,
    };
    this.telemetry.actionCount++;

    if (!(options.autoAdvance ?? true)) {
      return {
        ok: true,
        action: 'sail_to_point',
        summary: `(${Math.round(x)}, ${Math.round(y)}) 좌표로 침로를 설정했습니다.`,
        details: { snappedFromLand: routeRes.value.snappedFromLand, waypoints: routeRes.value.points.length },
        observation: this.observe(),
      };
    }

    const advance = this.advanceInternal({
      maxDays: options.maxDays ?? 10,
      stopOnLowSupplyDays: 2,
    });
    return {
      ok: true,
      action: 'sail_to_point',
      summary: `좌표 이동 종료 (${advance.stopReason}, ${advance.daysElapsed}일, 거리 ${advance.distanceSailed}px).`,
      details: { ...advance, snappedFromLand: routeRes.value.snappedFromLand },
      observation: this.observe(),
    };
  }

  public advanceTime(options: {
    readonly days?: number;
    readonly desiredHeadingRad?: number;
    readonly throttle?: number;
    readonly stopOnLowSupplyDays?: number;
  }): PlaytestActionOutcome {
    if (this.state.status.kind === 'docked') {
      return this.fail('advance_time', 'DOCKED', '정박 중에는 항해 시간을 진행할 수 없습니다. 휴식하거나 출항하세요.');
    }
    this.telemetry.actionCount++;
    const advance = this.advanceInternal({
      maxDays: options.days ?? 3,
      ...(options.desiredHeadingRad !== undefined
        ? { manualHeadingRad: options.desiredHeadingRad }
        : {}),
      ...(options.throttle !== undefined ? { manualThrottle: options.throttle } : {}),
      stopOnLowSupplyDays: options.stopOnLowSupplyDays ?? 1,
    });
    return {
      ok: true,
      action: 'advance_time',
      summary: `항해 시간 진행 완료 (${advance.stopReason}, ${advance.daysElapsed}일, 거리 ${advance.distanceSailed}px).`,
      details: { ...advance },
      observation: this.observe(),
    };
  }

  public dock(portId?: PortId): PlaytestActionOutcome {
    if (this.state.status.kind === 'docked') {
      return this.fail('dock', 'ALREADY_DOCKED', '이미 항구에 정박 중입니다.');
    }
    const targetId = portId ?? this.state.status.canDockPortId;
    if (!targetId) {
      return this.fail('dock', 'TOO_FAR', '입항 가능한 항구 반경 내에 있지 않습니다.');
    }
    const res = dockAtPort(this.state, this.data, targetId);
    if (!res.ok) {
      return this.fail('dock', res.error, `입항 실패: ${res.error}`);
    }
    this.state = res.value;
    this.activeRoute = null;
    this.telemetry.actionCount++;
    this.telemetry.voyagesCompleted++;
    this.trackVisitedPort(targetId);
    this.recordDucatSnapshot(`dock:${targetId}`);
    const portName = this.data.portsById.get(targetId)?.name ?? targetId;
    return {
      ok: true,
      action: 'dock',
      summary: `${portName} 입항 완료.`,
      details: { portId: targetId },
      observation: this.observe(),
    };
  }

  public exportSave(): string {
    return serializeSave(this.state, new Date().toISOString());
  }

  public importSave(rawJson: string): PlaytestActionOutcome {
    const parsed = parseSaveJson(rawJson, this.data);
    if (!parsed.ok) {
      return this.fail('import_save', 'INVALID_SAVE', parsed.error);
    }
    this.state = parsed.value.state;
    this.activeRoute = null;
    this.telemetry.actionCount++;
    this.recordDucatSnapshot('import_save');
    return {
      ok: true,
      action: 'import_save',
      summary: `Day ${this.state.day} 저장 데이터를 불러왔습니다.`,
      observation: this.observe(),
    };
  }

  public recordNote(
    category: TesterNoteCategory,
    sentiment: TesterSentiment,
    text: string,
  ): TesterNote {
    const portId = this.state.status.kind === 'docked' ? this.state.status.portId : null;
    const note: TesterNote = {
      id: this.nextNoteId++,
      day: this.state.day,
      portId,
      statusKind: this.state.status.kind,
      category,
      sentiment,
      text: text.trim(),
    };
    this.notes.push(note);
    return note;
  }

  public getReport(): PlaytestReport {
    const telemetry = this.getTelemetry();
    const notesByCategory: Record<string, TesterNote[]> = {};
    let positive = 0;
    let neutral = 0;
    let negative = 0;

    for (const note of this.notes) {
      const bucket = notesByCategory[note.category] ?? [];
      bucket.push(note);
      notesByCategory[note.category] = bucket;
      if (note.sentiment === 'positive') positive++;
      else if (note.sentiment === 'negative') negative++;
      else neutral++;
    }

    const elapsedDays = Math.max(1, this.state.day - 1);
    return {
      visibility: this.visibility,
      generatedAtDay: this.state.day,
      metrics: {
        ...telemetry,
        totalTradeProfit: this.state.stats.totalTradeProfit,
        distanceSailed: Math.round(this.state.stats.distanceSailed),
        finalDucats: this.state.ducats,
        finalNetWorth: this.estimateNetWorth(),
        portsVisitedCount: this.state.stats.portsVisited.length,
        totalPortsCount: this.data.ports.length,
        profitPerDay: Math.round(this.state.stats.totalTradeProfit / elapsedDays),
      },
      notesByCategory,
      notes: [...this.notes],
      sentimentSummary: { positive, neutral, negative },
    };
  }

  private advanceInternal(options: {
    readonly maxDays: number;
    readonly stopOnLowSupplyDays: number;
    readonly manualHeadingRad?: number;
    readonly manualThrottle?: number;
  }): VoyageAdvanceSummary {
    const startDayFloat = this.state.day + this.state.dayProgress;
    const startDist = this.state.stats.distanceSailed;
    const startSupply = getDaysOfSupplies(this.state, this.data);
    const wasAboveLowSupply =
      startSupply.foodDays > options.stopOnLowSupplyDays &&
      startSupply.waterDays > options.stopOnLowSupplyDays;

    let windSum = 0;
    let windCount = 0;
    let collisions = 0;
    let stagnantSteps = 0;
    let lastX = this.state.ship.x;
    let lastY = this.state.ship.y;
    let stopReason: VoyageAdvanceSummary['stopReason'] = 'time_limit';
    let rescuedToPortId: PortId | null = null;
    let arrivedPortId: PortId | null = null;

    const maxSteps = Math.max(
      1,
      Math.ceil(options.maxDays / (STEP_DT_SECONDS * 2 * WORLD_CONSTANTS.DAYS_PER_SECOND_AT_1X)) + 10,
    );

    for (let i = 0; i < maxSteps; i++) {
      if (this.state.status.kind === 'docked') {
        stopReason = 'docked';
        break;
      }

      let headingRad: number | null = options.manualHeadingRad ?? null;
      let throttle = options.manualThrottle ?? (headingRad !== null ? 1 : 0);

      if (headingRad === null && this.activeRoute && this.activeRoute.points.length > 0) {
        let nextPt = this.activeRoute.points[0];
        while (
          nextPt &&
          this.activeRoute.points.length > 1 &&
          distance(this.state.ship.x, this.state.ship.y, nextPt.x, nextPt.y) <=
            WAYPOINT_ARRIVAL_RADIUS
        ) {
          this.activeRoute.points.shift();
          nextPt = this.activeRoute.points[0];
        }

        if (nextPt) {
          const distToPt = distance(this.state.ship.x, this.state.ship.y, nextPt.x, nextPt.y);
          if (this.activeRoute.targetPortId) {
            const targetPort = this.data.portsById.get(this.activeRoute.targetPortId);
            if (
              targetPort &&
              distance(this.state.ship.x, this.state.ship.y, targetPort.x, targetPort.y) <=
                WORLD_CONSTANTS.DOCK_RADIUS
            ) {
              const dockRes = dockAtPort(this.state, this.data, this.activeRoute.targetPortId);
              if (dockRes.ok) {
                arrivedPortId = this.activeRoute.targetPortId;
                this.state = dockRes.value;
                this.activeRoute = null;
                this.telemetry.voyagesCompleted++;
                this.trackVisitedPort(arrivedPortId);
                this.recordDucatSnapshot(`dock:${arrivedPortId}`);
                stopReason = 'arrived';
                break;
              }
            }
          } else if (distToPt <= WAYPOINT_ARRIVAL_RADIUS && this.activeRoute.points.length === 1) {
            this.activeRoute = null;
            stopReason = 'arrived';
            break;
          }
          headingRad = Math.atan2(nextPt.y - this.state.ship.y, nextPt.x - this.state.ship.x);
          throttle = 1;
        }
      }

      const step = advanceSailingStep(this.state, this.data, {
        dtSeconds: STEP_DT_SECONDS,
        speedScale: 2,
        desiredHeadingRad: headingRad,
        throttle,
      });
      this.state = step.state;
      windSum += step.windSpeedFactor;
      windCount++;
      this.telemetry.windFactorSum += step.windSpeedFactor;
      this.telemetry.totalWindSamples++;
      if (step.windSpeedFactor < 0.8) this.telemetry.headwindSteps++;
      else if (step.windSpeedFactor > 1.1) this.telemetry.tailwindSteps++;

      if (step.collidedLand) {
        collisions++;
        this.telemetry.landCollisions++;
      }

      if (step.rescuedToPortId) {
        rescuedToPortId = step.rescuedToPortId;
        this.activeRoute = null;
        this.telemetry.rescues++;
        this.trackVisitedPort(step.rescuedToPortId);
        this.recordDucatSnapshot(`rescue:${step.rescuedToPortId}`);
        stopReason = 'rescued';
        break;
      }

      if (throttle > 0) {
        const moved = distance(lastX, lastY, this.state.ship.x, this.state.ship.y);
        if (moved < 0.05) {
          stagnantSteps++;
          if (stagnantSteps >= 40) {
            stopReason = 'stuck';
            break;
          }
        } else {
          stagnantSteps = 0;
        }
        lastX = this.state.ship.x;
        lastY = this.state.ship.y;
      }

      if (wasAboveLowSupply) {
        const sup = getDaysOfSupplies(this.state, this.data);
        if (
          sup.foodDays <= options.stopOnLowSupplyDays ||
          sup.waterDays <= options.stopOnLowSupplyDays
        ) {
          stopReason = 'low_supplies';
          break;
        }
      }

      const elapsed = this.state.day + this.state.dayProgress - startDayFloat;
      if (elapsed >= options.maxDays) {
        stopReason = 'time_limit';
        break;
      }
    }

    const daysElapsed = Math.round((this.state.day + this.state.dayProgress - startDayFloat) * 10) / 10;
    this.telemetry.totalSailingDays += Math.max(0, daysElapsed);

    return {
      daysElapsed: Math.max(0, daysElapsed),
      distanceSailed: Math.round(this.state.stats.distanceSailed - startDist),
      avgWindFactor: windCount > 0 ? Math.round((windSum / windCount) * 100) / 100 : 1,
      landCollisions: collisions,
      rescuedToPortId,
      arrivedPortId,
      stopReason,
    };
  }

  private trackVisitedPort(portId: PortId): void {
    if (!this.telemetry.visitedPortOrder.includes(portId)) {
      this.telemetry.visitedPortOrder.push(portId);
    }
  }

  private recordDucatSnapshot(event: string): void {
    this.telemetry.peakDucats = Math.max(this.telemetry.peakDucats, this.state.ducats);
    this.telemetry.minDucats = Math.min(this.telemetry.minDucats, this.state.ducats);
    if (this.telemetry.ducatHistory.length >= MAX_HISTORY_SAMPLES) {
      this.telemetry.ducatHistory.shift();
    }
    this.telemetry.ducatHistory.push({
      day: this.state.day,
      ducats: this.state.ducats,
      netWorth: this.estimateNetWorth(),
      event,
    });
  }

  private fail(action: string, error: string, summary: string): PlaytestActionOutcome {
    this.telemetry.actionCount++;
    this.telemetry.failedActions[error] = (this.telemetry.failedActions[error] ?? 0) + 1;
    return {
      ok: false,
      action,
      error,
      summary,
      observation: this.observe(),
    };
  }
}
