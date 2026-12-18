import { createInitialMarkets, recordPortLedger } from './economy/market.ts';
import { advanceWorldEventsOneDay } from './economy/events.ts';
import { createInitialDiplomacyState } from './diplomacy/factions.ts';
import { createInitialWarEvents } from './diplomacy/macroAi.ts';
import { getDefaultCabins } from './fleet/cabins.ts';
import { rollTavernOffers } from './fleet/officers.ts';
import { createInitialNpcFleets } from './world/npcFleets.ts';
import { refreshQuests } from './world/quests.ts';
import type { GameState, PortId, ShipId, StaticGameData } from './types.ts';

export interface NewGameOptions {
  readonly startingPortId?: PortId;
  readonly seed?: number;
}

export function createInitialGameState(
  data: StaticGameData,
  options: NewGameOptions = {},
): GameState {
  const startPort =
    (options.startingPortId ? data.portsById.get(options.startingPortId) : undefined) ??
    data.portsById.get('lisbon' as PortId) ??
    data.ports[0];

  if (!startPort) {
    throw new Error('Cannot create game state without at least one port.');
  }

  const starterShipId = 'caravel' as ShipId;
  const starterShip = data.shipsById.get(starterShipId) ?? data.ships[0];
  if (!starterShip) {
    throw new Error('Cannot create game state without at least one ship.');
  }

  const seed = (options.seed ?? 14920803) >>> 0;
  const diplomacy = createInitialDiplomacyState(data);
  const warSeed = createInitialWarEvents(data, diplomacy, 1);
  const tavernRoll = rollTavernOffers(data, seed, []);
  const eventSeed = advanceWorldEventsOneDay(
    {
      worldEvents: warSeed.events,
      rumors: [],
      rngState: tavernRoll.rngState,
      nextEventId: warSeed.nextEventId,
      nextRumorId: 1,
      day: 1,
    },
    data,
  );
  const fleetSeed = createInitialNpcFleets(data, eventSeed.rngState, startPort.x, startPort.y);
  const questSeed = refreshQuests(
    { quests: [], nextQuestId: 1, npcFleets: fleetSeed.npcFleets, day: 1 },
    data,
  );

  const markets = createInitialMarkets(data);
  const startMarket = markets[startPort.id];
  const initialLedger = startMarket
    ? recordPortLedger({}, startPort.id, 1, startMarket, eventSeed.worldEvents)
    : {};

  const startRegion = data.regionsById.get(startPort.regionId);
  const startLogText = eventSeed.spawnedEvent
    ? `${startPort.name}에서 항해를 시작합니다. [소식] ${eventSeed.spawnedEvent.description}`
    : `${startPort.name} 항구에서 첫 항해를 준비합니다. 교역소·주점·총독부를 확인하세요.`;

  return {
    rngState: fleetSeed.rngState,
    day: 1,
    dayProgress: 0,
    ducats: 1500,
    ship: {
      shipId: starterShip.id,
      x: startPort.x,
      y: startPort.y,
      headingRad: Math.PI * 0.2,
      hull: starterShip.maxHull,
      crew: 12,
      morale: 92,
      food: 24,
      water: 28,
      cabins: getDefaultCabins(starterShip),
      cargo: {},
    },
    wind: {
      angleRad: startRegion?.defaultWindAngleRad ?? -0.45,
      strength: startRegion?.defaultWindStrength ?? 0.95,
      targetAngleRad: startRegion?.defaultWindAngleRad ?? -0.45,
      targetStrength: startRegion?.defaultWindStrength ?? 0.95,
    },
    markets,
    ledger: initialLedger,
    worldEvents: eventSeed.worldEvents,
    rumors: eventSeed.rumors,
    hiredOfficerIds: [],
    tavernOffersByPort: tavernRoll.offers,
    tavernRefreshDay: 1,
    nextEventId: eventSeed.nextEventId,
    nextRumorId: eventSeed.nextRumorId,
    npcFleets: fleetSeed.npcFleets,
    nextNpcFleetId: fleetSeed.nextNpcFleetId,
    quests: questSeed.quests,
    nextQuestId: questSeed.nextQuestId,
    diplomacy,
    status: {
      kind: 'docked',
      portId: startPort.id,
    },
    stats: {
      distanceSailed: 0,
      totalTradeProfit: 0,
      portsVisited: [startPort.id],
      rescueCount: 0,
      galleonAcquired: false,
      battlesWon: 0,
      shipsCaptured: 0,
      shipsSunk: 0,
      privateersConverted: 0,
      bountyPaid: 0,
      portsCaptured: 0,
      blockadesBroken: 0,
      questsCompleted: 0,
    },
    recentLog: [
      {
        id: 1,
        day: 1,
        text: startLogText,
        tone: 'gold',
      },
    ],
    nextLogId: 2,
  };
}
