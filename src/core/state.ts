import { createInitialMarkets, recordPortLedger } from './economy/market.ts';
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

  const markets = createInitialMarkets(data);
  const startMarket = markets[startPort.id];
  const initialLedger = startMarket
    ? recordPortLedger({}, startPort.id, 1, startMarket)
    : {};

  const startRegion = data.regionsById.get(startPort.regionId);

  return {
    rngState: (options.seed ?? 14920803) >>> 0,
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
    },
    recentLog: [
      {
        id: 1,
        day: 1,
        text: `${startPort.name} 항구에서 첫 항해를 준비합니다. 교역소에서 특산물을 실어 시세 차익을 노리세요.`,
        tone: 'gold',
      },
    ],
    nextLogId: 2,
  };
}
