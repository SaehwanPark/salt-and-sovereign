import { clamp } from '../geometry.ts';
import { getUsedCargo, advanceMarketsOneDay } from '../economy/market.ts';
import { advanceWorldEventsOneDay } from '../economy/events.ts';
import { refreshQuests } from '../world/quests.ts';
import { getPortTariffAdjustment } from '../diplomacy/factions.ts';
import { advanceMacroFactionAi } from '../diplomacy/macroAi.ts';
import { getDefaultCabins, getEffectiveShipStats } from './cabins.ts';
import { rollTavernOffers } from './officers.ts';
import { err, ok, WORLD_CONSTANTS } from '../types.ts';
import type { GameState, Result, ShipDef, ShipId, StaticGameData } from '../types.ts';

export type FleetError =
  | 'NOT_DOCKED'
  | 'UNKNOWN_SHIP'
  | 'SHIP_NOT_AVAILABLE'
  | 'SAME_SHIP'
  | 'INSUFFICIENT_FUNDS'
  | 'CARGO_TOO_HEAVY'
  | 'INVALID_QUANTITY'
  | 'ALREADY_FULL_HULL'
  | 'CREW_OUT_OF_RANGE';

export function getShipTradeInValue(
  currentShip: ShipDef,
  currentHull: number,
): number {
  const hullRatio = clamp(currentHull / Math.max(1, currentShip.maxHull), 0.3, 1);
  return Math.round(currentShip.price * WORLD_CONSTANTS.TRADE_IN_RATIO * (0.55 + 0.45 * hullRatio));
}

export function buyShip(
  state: GameState,
  data: StaticGameData,
  targetShipId: ShipId,
): Result<{ readonly state: GameState; readonly netCost: number; readonly tradeInValue: number }, FleetError> {
  if (state.status.kind !== 'docked') return err('NOT_DOCKED');
  const port = data.portsById.get(state.status.portId);
  const currentShip = data.shipsById.get(state.ship.shipId);
  const targetShip = data.shipsById.get(targetShipId);
  if (!port || !currentShip || !targetShip) return err('UNKNOWN_SHIP');
  if (targetShipId === state.ship.shipId) return err('SAME_SHIP');
  if (!port.availableShips.includes(targetShipId)) return err('SHIP_NOT_AVAILABLE');

  const defaultCabins = getDefaultCabins(targetShip);
  const nextStats = getEffectiveShipStats(targetShip, defaultCabins);
  const usedCargo = getUsedCargo(state.ship.cargo, data);
  if (usedCargo > nextStats.maxCargo) return err('CARGO_TOO_HEAVY');

  const tariff = getPortTariffAdjustment(state, data, port.id);
  const discountedPrice = Math.round(targetShip.price * (1 - tariff.shipyardDiscountPct / 100));
  const tradeInValue = getShipTradeInValue(currentShip, state.ship.hull);
  const netCost = Math.max(0, discountedPrice - tradeInValue);
  if (state.ducats < netCost) return err('INSUFFICIENT_FUNDS');

  const nextCrew = clamp(
    Math.max(state.ship.crew, targetShip.minCrew),
    targetShip.minCrew,
    nextStats.maxCrew,
  );
  const isGalleon = targetShipId === WORLD_CONSTANTS.GOAL_SHIP_ID;

  const nextState: GameState = {
    ...state,
    ducats: state.ducats - netCost,
    ship: {
      ...state.ship,
      shipId: targetShipId,
      hull: targetShip.maxHull,
      crew: nextCrew,
      cabins: defaultCabins,
      morale: Math.min(100, state.ship.morale + 10),
    },
    stats: {
      ...state.stats,
      galleonAcquired: state.stats.galleonAcquired || isGalleon,
    },
    recentLog: [
      {
        id: state.nextLogId,
        day: state.day,
        text: isGalleon
          ? `기함 ${targetShip.name}을(를) 진수했습니다! 지중해의 거상이 되셨습니다.`
          : `${targetShip.name}(으)로 기함을 교체했습니다 (보상 판매 ${tradeInValue.toLocaleString()} / 실지불 ${netCost.toLocaleString()}).`,
        tone: 'gold' as const,
      },
      ...state.recentLog,
    ].slice(0, 20),
    nextLogId: state.nextLogId + 1,
  };
  return ok({ state: nextState, netCost, tradeInValue });
}

export function getRepairQuote(
  state: GameState,
  data: StaticGameData,
): { readonly missingHull: number; readonly costPerHull: number; readonly fullCost: number } {
  const shipDef = data.shipsById.get(state.ship.shipId);
  if (!shipDef) return { missingHull: 0, costPerHull: 0, fullCost: 0 };
  const missingHull = Math.max(0, Math.ceil(shipDef.maxHull - state.ship.hull));
  return {
    missingHull,
    costPerHull: shipDef.repairCostPerHull,
    fullCost: missingHull * shipDef.repairCostPerHull,
  };
}

export function repairShip(
  state: GameState,
  data: StaticGameData,
  hullPoints?: number,
): Result<{ readonly state: GameState; readonly repaired: number; readonly cost: number }, FleetError> {
  if (state.status.kind !== 'docked') return err('NOT_DOCKED');
  const shipDef = data.shipsById.get(state.ship.shipId);
  if (!shipDef) return err('UNKNOWN_SHIP');
  const missing = Math.max(0, shipDef.maxHull - state.ship.hull);
  if (missing <= 0.1) return err('ALREADY_FULL_HULL');

  const desired = hullPoints === undefined ? Math.ceil(missing) : Math.floor(hullPoints);
  if (!Number.isFinite(desired) || desired <= 0) return err('INVALID_QUANTITY');
  const repaired = Math.min(Math.ceil(missing), desired);
  const cost = repaired * shipDef.repairCostPerHull;
  if (state.ducats < cost) return err('INSUFFICIENT_FUNDS');

  const nextHull = Math.min(shipDef.maxHull, state.ship.hull + repaired);
  const nextState: GameState = {
    ...state,
    ducats: state.ducats - cost,
    ship: { ...state.ship, hull: nextHull },
    recentLog: [
      {
        id: state.nextLogId,
        day: state.day,
        text: `선체를 ${repaired} 수리했습니다 (-${cost.toLocaleString()} 두카트).`,
        tone: 'info' as const,
      },
      ...state.recentLog,
    ].slice(0, 20),
    nextLogId: state.nextLogId + 1,
  };
  return ok({ state: nextState, repaired, cost });
}

export function buySupplies(
  state: GameState,
  kind: 'food' | 'water',
  quantity: number,
): Result<{ readonly state: GameState; readonly cost: number }, FleetError> {
  if (state.status.kind !== 'docked') return err('NOT_DOCKED');
  const qty = Math.floor(quantity);
  if (!Number.isFinite(qty) || qty <= 0) return err('INVALID_QUANTITY');
  const unitPrice =
    kind === 'food' ? WORLD_CONSTANTS.FOOD_PRICE_PER_UNIT : WORLD_CONSTANTS.WATER_PRICE_PER_UNIT;
  const cost = qty * unitPrice;
  if (state.ducats < cost) return err('INSUFFICIENT_FUNDS');

  const label = kind === 'food' ? '식량' : '식수';
  const nextShip =
    kind === 'food'
      ? { ...state.ship, food: Math.round((state.ship.food + qty) * 10) / 10 }
      : { ...state.ship, water: Math.round((state.ship.water + qty) * 10) / 10 };

  return ok({
    state: {
      ...state,
      ducats: state.ducats - cost,
      ship: nextShip,
      recentLog: [
        {
          id: state.nextLogId,
          day: state.day,
          text: `${label} ${qty}단위 보급 (-${cost.toLocaleString()} 두카트)`,
          tone: 'info' as const,
        },
        ...state.recentLog,
      ].slice(0, 20),
      nextLogId: state.nextLogId + 1,
    },
    cost,
  });
}

export function adjustCrew(
  state: GameState,
  data: StaticGameData,
  delta: number,
): Result<{ readonly state: GameState; readonly cost: number }, FleetError> {
  if (state.status.kind !== 'docked') return err('NOT_DOCKED');
  const shipDef = data.shipsById.get(state.ship.shipId);
  if (!shipDef) return err('UNKNOWN_SHIP');
  const effective = getEffectiveShipStats(shipDef, state.ship.cabins);
  const change = Math.trunc(delta);
  if (change === 0) return err('INVALID_QUANTITY');
  const nextCrew = state.ship.crew + change;
  if (nextCrew < shipDef.minCrew || nextCrew > effective.maxCrew) {
    return err('CREW_OUT_OF_RANGE');
  }
  const cost = change > 0 ? change * WORLD_CONSTANTS.CREW_HIRE_COST : 0;
  if (state.ducats < cost) return err('INSUFFICIENT_FUNDS');

  return ok({
    state: {
      ...state,
      ducats: state.ducats - cost,
      ship: { ...state.ship, crew: nextCrew },
      recentLog: [
        {
          id: state.nextLogId,
          day: state.day,
          text:
            change > 0
              ? `선원 ${change}명 고용 (-${cost.toLocaleString()} 두카트)`
              : `선원 ${Math.abs(change)}명 해고`,
          tone: 'info' as const,
        },
        ...state.recentLog,
      ].slice(0, 20),
      nextLogId: state.nextLogId + 1,
    },
    cost,
  });
}

export function restAtPort(
  state: GameState,
  data?: StaticGameData,
): Result<{ readonly state: GameState; readonly cost: number }, FleetError> {
  if (state.status.kind !== 'docked') return err('NOT_DOCKED');
  const cost = state.ship.crew * WORLD_CONSTANTS.REST_COST_PER_CREW;
  if (state.ducats < cost) return err('INSUFFICIENT_FUNDS');
  const nextDay = state.day + 1;

  let worldEvents = state.worldEvents;
  let rumors = state.rumors;
  let rngState = state.rngState;
  let nextEventId = state.nextEventId;
  let nextRumorId = state.nextRumorId;
  let tavernOffersByPort = state.tavernOffersByPort;
  let tavernRefreshDay = state.tavernRefreshDay;
  let diplomacy = state.diplomacy;
  let npcFleets = state.npcFleets;
  let nextNpcFleetId = state.nextNpcFleetId;
  let quests = state.quests;
  let nextQuestId = state.nextQuestId;
  let privateersConverted = state.stats.privateersConverted;
  let extraLogs: { readonly id: number; readonly day: number; readonly text: string; readonly tone: 'info' | 'gold' | 'warning' }[] = [];
  let nextLogId = state.nextLogId;

  if (data) {
    const evStep = advanceWorldEventsOneDay(
      { worldEvents, rumors, rngState, nextEventId, nextRumorId, day: nextDay },
      data,
    );
    worldEvents = evStep.worldEvents;
    rumors = evStep.rumors;
    rngState = evStep.rngState;
    nextEventId = evStep.nextEventId;
    nextRumorId = evStep.nextRumorId;
    if (evStep.spawnedEvent) {
      extraLogs.push({
        id: nextLogId++,
        day: nextDay,
        text: `[소식] ${evStep.spawnedEvent.description}`,
        tone: evStep.spawnedEvent.priceMultiplier > 1 ? 'warning' : 'gold',
      });
    }
    if (nextDay - tavernRefreshDay >= WORLD_CONSTANTS.TAVERN_REFRESH_DAYS) {
      const rolled = rollTavernOffers(data, rngState, state.hiredOfficerIds);
      tavernOffersByPort = rolled.offers;
      rngState = rolled.rngState;
      tavernRefreshDay = nextDay;
    }
    const aiStep = advanceMacroFactionAi(
      {
        ...state,
        rngState,
        day: nextDay,
        worldEvents,
        rumors,
        diplomacy,
        npcFleets,
        nextEventId,
        nextRumorId,
        nextNpcFleetId,
      },
      data,
      nextDay,
    );
    diplomacy = aiStep.diplomacy;
    worldEvents = aiStep.worldEvents;
    rumors = aiStep.rumors;
    npcFleets = aiStep.npcFleets;
    nextEventId = aiStep.nextEventId;
    nextRumorId = aiStep.nextRumorId;
    nextNpcFleetId = aiStep.nextNpcFleetId;
    rngState = aiStep.rngState;
    privateersConverted += aiStep.privateersConvertedDelta;
    extraLogs = [
      ...aiStep.logMessages.map((m) => ({
        id: nextLogId++,
        day: nextDay,
        text: m.text,
        tone: m.tone,
      })),
      ...extraLogs,
    ];
    const qRefreshed = refreshQuests(
      { quests, nextQuestId, npcFleets, day: nextDay },
      data,
    );
    quests = qRefreshed.quests;
    nextQuestId = qRefreshed.nextQuestId;
  }

  return ok({
    state: {
      ...state,
      rngState,
      day: nextDay,
      ducats: state.ducats - cost,
      ship: {
        ...state.ship,
        morale: Math.min(100, state.ship.morale + WORLD_CONSTANTS.REST_MORALE_GAIN),
      },
      worldEvents,
      rumors,
      tavernOffersByPort,
      tavernRefreshDay,
      nextEventId,
      nextRumorId,
      diplomacy,
      npcFleets,
      nextNpcFleetId,
      quests,
      nextQuestId,
      stats: {
        ...state.stats,
        privateersConverted,
      },
      markets: advanceMarketsOneDay(state.markets, nextDay, worldEvents),
      recentLog: [
        {
          id: nextLogId++,
          day: nextDay,
          text: `항구에서 하루 휴식하여 선원 사기가 회복되었습니다 (-${cost.toLocaleString()} 두카트).`,
          tone: 'info' as const,
        },
        ...extraLogs,
        ...state.recentLog,
      ].slice(0, 20),
      nextLogId,
    },
    cost,
  });
}
