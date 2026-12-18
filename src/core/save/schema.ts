import { createInitialMarkets } from '../economy/market.ts';
import { err, ok, WORLD_CONSTANTS } from '../types.ts';
import type {
  CargoLot,
  GameState,
  GoodId,
  LedgerEntry,
  LogMessage,
  MarketEntry,
  PortId,
  PriceCause,
  PriceSnapshot,
  Result,
  ShipId,
  StaticGameData,
  VoyageStatus,
} from '../types.ts';

export interface SaveEnvelope {
  readonly schemaVersion: number;
  readonly appVersion: string;
  readonly savedAtDay: number;
  readonly savedAtIso: string;
  readonly state: GameState;
}

export interface SaveSummary {
  readonly slotLabel: string;
  readonly day: number;
  readonly ducats: number;
  readonly shipName: string;
  readonly locationLabel: string;
  readonly savedAtIso: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isFiniteNum(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

const VALID_CAUSES = new Set<string>([
  'origin',
  'shortage',
  'surplus',
  'high_demand',
  'normal',
]);

const VALID_TONES = new Set<string>(['info', 'gold', 'warning']);

export function serializeSave(state: GameState, savedAtIso: string): string {
  const envelope: SaveEnvelope = {
    schemaVersion: WORLD_CONSTANTS.SCHEMA_VERSION,
    appVersion: WORLD_CONSTANTS.APP_VERSION,
    savedAtDay: state.day,
    savedAtIso,
    state,
  };
  return JSON.stringify(envelope, null, 2);
}

export function parseSaveJson(
  rawJson: string,
  data: StaticGameData,
): Result<SaveEnvelope, string> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return err('저장 파일이 올바른 JSON 형식이 아닙니다.');
  }
  return validateSaveEnvelope(parsed, data);
}

export function validateSaveEnvelope(
  raw: unknown,
  data: StaticGameData,
): Result<SaveEnvelope, string> {
  if (!isRecord(raw)) return err('저장 데이터 최상위 구조가 올바르지 않습니다.');
  if (typeof raw.schemaVersion !== 'number' || !Number.isInteger(raw.schemaVersion)) {
    return err('schemaVersion 필드가 누락되었거나 정수가 아닙니다.');
  }
  if (raw.schemaVersion !== WORLD_CONSTANTS.SCHEMA_VERSION) {
    return err(
      `지원하지 않는 세이브 버전입니다 (파일: v${raw.schemaVersion}, 현재: v${WORLD_CONSTANTS.SCHEMA_VERSION}).`,
    );
  }
  if (typeof raw.appVersion !== 'string' || raw.appVersion.trim().length === 0) {
    return err('appVersion 메타 정보가 누락되었습니다.');
  }
  if (!isFiniteNum(raw.savedAtDay) || raw.savedAtDay < 1) {
    return err('savedAtDay 값이 올바르지 않습니다.');
  }
  if (typeof raw.savedAtIso !== 'string') {
    return err('savedAtIso 값이 올바르지 않습니다.');
  }

  const s = raw.state;
  if (!isRecord(s)) return err('state 객체가 누락되었습니다.');
  if (!isFiniteNum(s.rngState)) return err('rngState가 올바르지 않습니다.');
  if (!isFiniteNum(s.day) || s.day < 1) return err('day 값이 올바르지 않습니다.');
  if (!isFiniteNum(s.dayProgress) || s.dayProgress < 0 || s.dayProgress > 1) {
    return err('dayProgress 값이 올바르지 않습니다.');
  }
  if (!isFiniteNum(s.ducats) || s.ducats < 0) return err('ducats 값이 올바르지 않습니다.');

  // Ship validation
  if (!isRecord(s.ship)) return err('ship 정보가 누락되었습니다.');
  if (typeof s.ship.shipId !== 'string' || !data.shipsById.has(s.ship.shipId as ShipId)) {
    return err(`알 수 없는 선박 ID입니다: ${String(s.ship.shipId)}`);
  }
  if (
    !isFiniteNum(s.ship.x) ||
    !isFiniteNum(s.ship.y) ||
    !isFiniteNum(s.ship.headingRad) ||
    !isFiniteNum(s.ship.hull) ||
    !isFiniteNum(s.ship.crew) ||
    !isFiniteNum(s.ship.morale) ||
    !isFiniteNum(s.ship.food) ||
    !isFiniteNum(s.ship.water)
  ) {
    return err('선박 수치 필드가 손상되었습니다.');
  }
  if (!isRecord(s.ship.cargo)) return err('화물 데이터가 올바르지 않습니다.');
  const cargo: Record<string, CargoLot> = {};
  for (const [goodId, lot] of Object.entries(s.ship.cargo)) {
    if (!data.goodsById.has(goodId as GoodId)) {
      return err(`화물에 알 수 없는 품목 ID가 있습니다: ${goodId}`);
    }
    if (!isRecord(lot) || !isFiniteNum(lot.quantity) || lot.quantity < 0 || !isFiniteNum(lot.avgBuyPrice)) {
      return err(`화물 항목(${goodId})이 손상되었습니다.`);
    }
    if (lot.quantity > 0) {
      cargo[goodId] = { quantity: Math.floor(lot.quantity), avgBuyPrice: lot.avgBuyPrice };
    }
  }

  // Wind validation
  if (!isRecord(s.wind)) return err('풍향 데이터가 누락되었습니다.');
  if (
    !isFiniteNum(s.wind.angleRad) ||
    !isFiniteNum(s.wind.strength) ||
    !isFiniteNum(s.wind.targetAngleRad) ||
    !isFiniteNum(s.wind.targetStrength)
  ) {
    return err('풍향 수치 필드가 손상되었습니다.');
  }

  // Markets validation (additive backfill for newly expanded ports/goods so older v1 saves stay loadable).
  if (!isRecord(s.markets)) return err('시장 데이터가 누락되었습니다.');
  const defaultMarkets = createInitialMarkets(data);
  const markets: Record<string, Record<string, MarketEntry>> = {};
  for (const port of data.ports) {
    const rawPortMarket = s.markets[port.id];
    const defaultPortMarket = defaultMarkets[port.id] ?? {};
    if (rawPortMarket === undefined) {
      markets[port.id] = defaultPortMarket;
      continue;
    }
    if (!isRecord(rawPortMarket)) {
      return err(`항구 시장 데이터가 손상되었습니다: ${port.id}`);
    }
    const portMarket: Record<string, MarketEntry> = {};
    for (const good of data.goods) {
      const rawEntry = rawPortMarket[good.id];
      const defaultEntry = defaultPortMarket[good.id];
      if (rawEntry === undefined && defaultEntry) {
        portMarket[good.id] = defaultEntry;
        continue;
      }
      if (!isRecord(rawEntry)) {
        return err(`시장 품목이 누락되었습니다: ${port.id}.${good.id}`);
      }
      if (
        !isFiniteNum(rawEntry.stock) ||
        rawEntry.stock < 0 ||
        !isFiniteNum(rawEntry.targetStock) ||
        rawEntry.targetStock <= 0 ||
        !isFiniteNum(rawEntry.basePrice) ||
        rawEntry.basePrice <= 0 ||
        typeof rawEntry.isOrigin !== 'boolean' ||
        !Array.isArray(rawEntry.history)
      ) {
        return err(`시장 품목 값이 손상되었습니다: ${port.id}.${good.id}`);
      }
      const history: PriceSnapshot[] = [];
      for (const h of rawEntry.history) {
        if (
          !isRecord(h) ||
          !isFiniteNum(h.day) ||
          !isFiniteNum(h.buyPrice) ||
          !isFiniteNum(h.sellPrice) ||
          !isFiniteNum(h.stock)
        ) {
          return err(`시세 기록이 손상되었습니다: ${port.id}.${good.id}`);
        }
        history.push({
          day: h.day,
          buyPrice: h.buyPrice,
          sellPrice: h.sellPrice,
          stock: h.stock,
        });
      }
      portMarket[good.id] = {
        stock: rawEntry.stock,
        targetStock: rawEntry.targetStock,
        basePrice: rawEntry.basePrice,
        isOrigin: rawEntry.isOrigin,
        history,
      };
    }
    markets[port.id] = portMarket;
  }

  // Ledger validation
  if (!isRecord(s.ledger)) return err('항해 장부 데이터가 누락되었습니다.');
  const ledger: Record<string, LedgerEntry> = {};
  for (const [portId, rawEntry] of Object.entries(s.ledger)) {
    if (!data.portsById.has(portId as PortId)) continue;
    if (!isRecord(rawEntry) || !isFiniteNum(rawEntry.lastVisitedDay) || !isRecord(rawEntry.goods)) {
      return err(`항해 장부 항목(${portId})이 손상되었습니다.`);
    }
    const goods: Record<
      string,
      { readonly buyPrice: number; readonly sellPrice: number; readonly stock: number; readonly cause: PriceCause }
    > = {};
    for (const [goodId, g] of Object.entries(rawEntry.goods)) {
      if (!data.goodsById.has(goodId as GoodId)) continue;
      if (
        !isRecord(g) ||
        !isFiniteNum(g.buyPrice) ||
        !isFiniteNum(g.sellPrice) ||
        !isFiniteNum(g.stock) ||
        typeof g.cause !== 'string' ||
        !VALID_CAUSES.has(g.cause)
      ) {
        return err(`장부 품목(${portId}.${goodId})이 손상되었습니다.`);
      }
      goods[goodId] = {
        buyPrice: g.buyPrice,
        sellPrice: g.sellPrice,
        stock: g.stock,
        cause: g.cause as PriceCause,
      };
    }
    ledger[portId] = { lastVisitedDay: rawEntry.lastVisitedDay, goods };
  }

  // Voyage status validation
  if (!isRecord(s.status) || typeof s.status.kind !== 'string') {
    return err('항해 상태 필드가 손상되었습니다.');
  }
  let status: VoyageStatus;
  if (s.status.kind === 'docked') {
    if (typeof s.status.portId !== 'string' || !data.portsById.has(s.status.portId as PortId)) {
      return err('정박 항구 ID가 유효하지 않습니다.');
    }
    status = { kind: 'docked', portId: s.status.portId as PortId };
  } else if (s.status.kind === 'sailing') {
    const nearestPortId =
      typeof s.status.nearestPortId === 'string' &&
      data.portsById.has(s.status.nearestPortId as PortId)
        ? (s.status.nearestPortId as PortId)
        : null;
    const canDockPortId =
      typeof s.status.canDockPortId === 'string' &&
      data.portsById.has(s.status.canDockPortId as PortId)
        ? (s.status.canDockPortId as PortId)
        : null;
    status = { kind: 'sailing', nearestPortId, canDockPortId };
  } else {
    return err('알 수 없는 항해 상태입니다.');
  }

  // Stats validation
  if (!isRecord(s.stats)) return err('통계 필드가 누락되었습니다.');
  const portsVisited: PortId[] = Array.isArray(s.stats.portsVisited)
    ? s.stats.portsVisited.filter(
        (id): id is PortId => typeof id === 'string' && data.portsById.has(id as PortId),
      )
    : [];
  const stats = {
    distanceSailed: isFiniteNum(s.stats.distanceSailed) ? s.stats.distanceSailed : 0,
    totalTradeProfit: isFiniteNum(s.stats.totalTradeProfit) ? s.stats.totalTradeProfit : 0,
    portsVisited,
    rescueCount: isFiniteNum(s.stats.rescueCount) ? s.stats.rescueCount : 0,
    galleonAcquired: typeof s.stats.galleonAcquired === 'boolean' ? s.stats.galleonAcquired : false,
  };

  // Log validation
  const recentLog: LogMessage[] = [];
  if (Array.isArray(s.recentLog)) {
    for (const item of s.recentLog) {
      if (
        isRecord(item) &&
        isFiniteNum(item.id) &&
        isFiniteNum(item.day) &&
        typeof item.text === 'string' &&
        typeof item.tone === 'string' &&
        VALID_TONES.has(item.tone)
      ) {
        recentLog.push({
          id: item.id,
          day: item.day,
          text: item.text,
          tone: item.tone as 'info' | 'gold' | 'warning',
        });
      }
    }
  }

  return ok({
    schemaVersion: raw.schemaVersion,
    appVersion: raw.appVersion,
    savedAtDay: raw.savedAtDay,
    savedAtIso: raw.savedAtIso,
    state: {
      rngState: s.rngState >>> 0,
      day: Math.floor(s.day),
      dayProgress: s.dayProgress,
      ducats: Math.round(s.ducats),
      ship: {
        shipId: s.ship.shipId as ShipId,
        x: s.ship.x,
        y: s.ship.y,
        headingRad: s.ship.headingRad,
        hull: s.ship.hull,
        crew: Math.round(s.ship.crew),
        morale: s.ship.morale,
        food: s.ship.food,
        water: s.ship.water,
        cargo,
      },
      wind: {
        angleRad: s.wind.angleRad,
        strength: s.wind.strength,
        targetAngleRad: s.wind.targetAngleRad,
        targetStrength: s.wind.targetStrength,
      },
      markets,
      ledger,
      status,
      stats,
      recentLog,
      nextLogId: isFiniteNum(s.nextLogId) ? Math.floor(s.nextLogId) : recentLog.length + 1,
    },
  });
}

export function buildSaveSummary(
  envelope: SaveEnvelope,
  data: StaticGameData,
  slotLabel: string,
): SaveSummary {
  const shipDef = data.shipsById.get(envelope.state.ship.shipId);
  const locationLabel =
    envelope.state.status.kind === 'docked'
      ? `${data.portsById.get(envelope.state.status.portId)?.name ?? '항구'} 정박`
      : '항해 중';
  return {
    slotLabel,
    day: envelope.state.day,
    ducats: envelope.state.ducats,
    shipName: shipDef?.name ?? envelope.state.ship.shipId,
    locationLabel,
    savedAtIso: envelope.savedAtIso,
  };
}
