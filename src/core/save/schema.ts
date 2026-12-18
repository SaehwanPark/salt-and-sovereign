import { createInitialMarkets } from '../economy/market.ts';
import { createInitialDiplomacyState } from '../diplomacy/factions.ts';
import { getDefaultCabins } from '../fleet/cabins.ts';
import { rollTavernOffers } from '../fleet/officers.ts';
import { createInitialNpcFleets } from '../world/npcFleets.ts';
import { refreshQuests } from '../world/quests.ts';
import { err, ok, WORLD_CONSTANTS } from '../types.ts';
import type {
  CabinAllocation,
  CargoLot,
  DiplomacyDecisionLog,
  DiplomacyState,
  FactionId,
  FactionRelation,
  FactionRelationStatus,
  FactionState,
  GameState,
  GoodId,
  HuntQuest,
  HuntQuestId,
  HuntQuestKind,
  HuntQuestStatus,
  LedgerEntry,
  LetterOfMarque,
  LogMessage,
  MarketEntry,
  NpcFleetId,
  NpcFleetKind,
  NpcFleetState,
  OfficerId,
  PlayerFactionRelation,
  PortId,
  PriceCause,
  PriceSnapshot,
  Result,
  ShipId,
  StaticGameData,
  TavernRumor,
  VoyageStatus,
  WaypointId,
  WorldEvent,
  WorldEventKind,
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
  'season_high',
  'season_low',
  'event_surge',
  'event_drop',
  'normal',
]);

const VALID_EVENT_KINDS = new Set<string>([
  'drought',
  'storm',
  'plague',
  'bumper_harvest',
  'festival',
  'war',
  'blockade',
]);

const VALID_RUMOR_KINDS = new Set<string>([
  'event',
  'shortage',
  'opportunity',
  'season',
  'diplomacy',
  'war',
]);

const VALID_RELATION_STATUS = new Set<string>(['war', 'peace', 'alliance']);
const VALID_DECISION_KINDS = new Set<string>([
  'war',
  'peace',
  'privateer',
  'blockade',
  'capture',
  'pirate_hunt',
  'alliance',
  'conversion',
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
  if (
    raw.schemaVersion !== 1 &&
    raw.schemaVersion !== 2 &&
    raw.schemaVersion !== 3 &&
    raw.schemaVersion !== WORLD_CONSTANTS.SCHEMA_VERSION
  ) {
    return err(
      `지원하지 않는 세이브 버전입니다 (파일: v${raw.schemaVersion}, 현재: v${WORLD_CONSTANTS.SCHEMA_VERSION}).`,
    );
  }
  const isLegacyV1 = raw.schemaVersion === 1;
  const isLegacyPreV3 = raw.schemaVersion < 3;
  // v4 shifted the Mediterranean region right by +780px to fit Atlantic/Caribbean/West Africa/Indian Ocean.
  const preV4OffsetX = raw.schemaVersion < 4 ? 780 : 0;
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
  const shipDef = data.shipsById.get(s.ship.shipId as ShipId)!;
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
  let cabins: CabinAllocation = getDefaultCabins(shipDef);
  if (!isLegacyV1 && s.ship.cabins !== undefined) {
    if (
      !isRecord(s.ship.cabins) ||
      !isFiniteNum(s.ship.cabins.cargo) ||
      !isFiniteNum(s.ship.cabins.guns) ||
      !isFiniteNum(s.ship.cabins.quarters) ||
      s.ship.cabins.cargo + s.ship.cabins.guns + s.ship.cabins.quarters !== shipDef.cabinSlots
    ) {
      return err('선실 배분(cabins) 데이터가 손상되었습니다.');
    }
    cabins = {
      cargo: Math.floor(s.ship.cabins.cargo),
      guns: Math.floor(s.ship.cabins.guns),
      quarters: Math.floor(s.ship.cabins.quarters),
    };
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
    battlesWon: isFiniteNum(s.stats.battlesWon) ? Math.floor(s.stats.battlesWon) : 0,
    shipsCaptured: isFiniteNum(s.stats.shipsCaptured) ? Math.floor(s.stats.shipsCaptured) : 0,
    shipsSunk: isFiniteNum(s.stats.shipsSunk) ? Math.floor(s.stats.shipsSunk) : 0,
    privateersConverted: isFiniteNum(s.stats.privateersConverted)
      ? Math.floor(s.stats.privateersConverted)
      : 0,
    bountyPaid: isFiniteNum(s.stats.bountyPaid) ? Math.round(s.stats.bountyPaid) : 0,
    portsCaptured: isFiniteNum(s.stats.portsCaptured) ? Math.floor(s.stats.portsCaptured) : 0,
    blockadesBroken: isFiniteNum(s.stats.blockadesBroken) ? Math.floor(s.stats.blockadesBroken) : 0,
    questsCompleted: isFiniteNum(s.stats.questsCompleted) ? Math.floor(s.stats.questsCompleted) : 0,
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

  // Phase 2 fields validation & v1->v2 migration.
  const worldEvents: WorldEvent[] = [];
  if (!isLegacyV1 && Array.isArray(s.worldEvents)) {
    for (const ev of s.worldEvents) {
      if (
        isRecord(ev) &&
        isFiniteNum(ev.id) &&
        typeof ev.kind === 'string' &&
        VALID_EVENT_KINDS.has(ev.kind) &&
        typeof ev.portId === 'string' &&
        data.portsById.has(ev.portId as PortId) &&
        Array.isArray(ev.goodIds) &&
        isFiniteNum(ev.priceMultiplier) &&
        typeof ev.label === 'string' &&
        typeof ev.description === 'string' &&
        isFiniteNum(ev.startDay) &&
        isFiniteNum(ev.durationDays)
      ) {
        const goodIds = ev.goodIds.filter(
          (id): id is GoodId => typeof id === 'string' && data.goodsById.has(id as GoodId),
        );
        if (goodIds.length > 0) {
          const sourceFactionId =
            typeof ev.sourceFactionId === 'string' && data.factionsById.has(ev.sourceFactionId as FactionId)
              ? (ev.sourceFactionId as FactionId)
              : undefined;
          worldEvents.push({
            id: Math.floor(ev.id),
            kind: ev.kind as WorldEventKind,
            portId: ev.portId as PortId,
            goodIds,
            priceMultiplier: ev.priceMultiplier,
            label: ev.label,
            description: ev.description,
            startDay: Math.floor(ev.startDay),
            durationDays: Math.max(1, Math.floor(ev.durationDays)),
            ...(sourceFactionId !== undefined ? { sourceFactionId } : {}),
          });
        }
      }
    }
  }

  const rumors: TavernRumor[] = [];
  if (!isLegacyV1 && Array.isArray(s.rumors)) {
    for (const r of s.rumors) {
      if (
        isRecord(r) &&
        isFiniteNum(r.id) &&
        isFiniteNum(r.day) &&
        typeof r.portId === 'string' &&
        data.portsById.has(r.portId as PortId) &&
        typeof r.kind === 'string' &&
        VALID_RUMOR_KINDS.has(r.kind) &&
        typeof r.title === 'string' &&
        typeof r.text === 'string' &&
        typeof r.tone === 'string' &&
        VALID_TONES.has(r.tone)
      ) {
        const targetPortId =
          typeof r.targetPortId === 'string' && data.portsById.has(r.targetPortId as PortId)
            ? (r.targetPortId as PortId)
            : undefined;
        const goodId =
          typeof r.goodId === 'string' && data.goodsById.has(r.goodId as GoodId)
            ? (r.goodId as GoodId)
            : undefined;
        rumors.push({
          id: Math.floor(r.id),
          day: Math.floor(r.day),
          portId: r.portId as PortId,
          kind: r.kind as TavernRumor['kind'],
          title: r.title,
          text: r.text,
          ...(targetPortId !== undefined ? { targetPortId } : {}),
          ...(goodId !== undefined ? { goodId } : {}),
          tone: r.tone as TavernRumor['tone'],
        });
      }
    }
  }

  const hiredOfficerIds: OfficerId[] = [];
  if (!isLegacyV1 && Array.isArray(s.hiredOfficerIds)) {
    for (const oid of s.hiredOfficerIds) {
      if (
        typeof oid === 'string' &&
        data.officersById.has(oid as OfficerId) &&
        !hiredOfficerIds.includes(oid as OfficerId)
      ) {
        hiredOfficerIds.push(oid as OfficerId);
      }
    }
  }

  let tavernOffersByPort: Record<string, readonly OfficerId[]> = {};
  if (!isLegacyV1 && isRecord(s.tavernOffersByPort)) {
    for (const [pid, list] of Object.entries(s.tavernOffersByPort)) {
      if (!data.portsById.has(pid as PortId) || !Array.isArray(list)) continue;
      tavernOffersByPort[pid] = list.filter(
        (id): id is OfficerId => typeof id === 'string' && data.officersById.has(id as OfficerId),
      );
    }
  } else {
    tavernOffersByPort = {
      ...rollTavernOffers(data, s.rngState >>> 0, hiredOfficerIds).offers,
    };
  }

  const tavernRefreshDay =
    !isLegacyV1 && isFiniteNum(s.tavernRefreshDay) ? Math.floor(s.tavernRefreshDay) : Math.floor(s.day);
  const nextEventId = !isLegacyV1 && isFiniteNum(s.nextEventId) ? Math.floor(s.nextEventId) : 1;
  const nextRumorId = !isLegacyV1 && isFiniteNum(s.nextRumorId) ? Math.floor(s.nextRumorId) : 1;

  const validWpIds = new Set<string>(data.waypoints.nodes.map((n) => n.id));
  const validFleetKinds = new Set<string>(['merchant', 'navy', 'privateer', 'pirate', 'named_pirate', 'rival']);
  let npcFleets: NpcFleetState[] = [];
  let nextNpcFleetId = 1;
  if (!isLegacyV1 && Array.isArray(s.npcFleets)) {
    for (const f of s.npcFleets) {
      if (
        isRecord(f) &&
        typeof f.id === 'string' &&
        typeof f.kind === 'string' &&
        validFleetKinds.has(f.kind) &&
        typeof f.name === 'string' &&
        typeof f.captainName === 'string' &&
        typeof f.shipId === 'string' &&
        data.shipsById.has(f.shipId as ShipId) &&
        typeof f.currentNodeId === 'string' &&
        validWpIds.has(f.currentNodeId) &&
        typeof f.targetNodeId === 'string' &&
        validWpIds.has(f.targetNodeId) &&
        isFiniteNum(f.progress) &&
        isFiniteNum(f.x) &&
        isFiniteNum(f.y) &&
        isFiniteNum(f.headingRad) &&
        isFiniteNum(f.hull) &&
        isFiniteNum(f.maxHull) &&
        isFiniteNum(f.crew) &&
        isFiniteNum(f.cannons) &&
        isFiniteNum(f.speed) &&
        isFiniteNum(f.ducats) &&
        isRecord(f.cargo)
      ) {
        const fleetCargo: Record<string, number> = {};
        for (const [gid, qty] of Object.entries(f.cargo)) {
          if (data.goodsById.has(gid as GoodId) && isFiniteNum(qty) && qty > 0) {
            fleetCargo[gid] = Math.floor(qty);
          }
        }
        const defaultFaction: FactionId =
          f.kind === 'pirate' || f.kind === 'named_pirate'
            ? ('pirates' as FactionId)
            : ('spain' as FactionId);
        const factionId =
          typeof f.factionId === 'string' && data.factionsById.has(f.factionId as FactionId)
            ? (f.factionId as FactionId)
            : defaultFaction;
        npcFleets.push({
          id: f.id as NpcFleetId,
          kind: f.kind as NpcFleetKind,
          factionId,
          name: f.name,
          captainName: f.captainName,
          shipId: f.shipId as ShipId,
          currentNodeId: f.currentNodeId as WaypointId,
          targetNodeId: f.targetNodeId as WaypointId,
          progress: f.progress,
          x: f.x + preV4OffsetX,
          y: f.y,
          headingRad: f.headingRad,
          hull: f.hull,
          maxHull: f.maxHull,
          crew: Math.floor(f.crew),
          cannons: Math.floor(f.cannons),
          speed: f.speed,
          ducats: Math.round(f.ducats),
          cargo: fleetCargo,
          cooldownUntilDay: isFiniteNum(f.cooldownUntilDay) ? Math.floor(f.cooldownUntilDay) : 0,
        });
      }
    }
    nextNpcFleetId = isFiniteNum(s.nextNpcFleetId)
      ? Math.floor(s.nextNpcFleetId)
      : npcFleets.length + 1;
  } else {
    const spawned = createInitialNpcFleets(data, s.rngState >>> 0, s.ship.x + preV4OffsetX, s.ship.y);
    npcFleets = [...spawned.npcFleets];
    nextNpcFleetId = spawned.nextNpcFleetId;
  }

  // Phase 3 diplomacy validation & v1/v2 -> v3 migration.
  const defaultDiplomacy = createInitialDiplomacyState(data);
  let diplomacy: DiplomacyState = defaultDiplomacy;
  if (!isLegacyPreV3 && isRecord(s.diplomacy)) {
    const rawDip = s.diplomacy;
    const factions: Record<string, FactionState> = { ...defaultDiplomacy.factions };
    if (isRecord(rawDip.factions)) {
      for (const [fid, rawF] of Object.entries(rawDip.factions)) {
        if (!data.factionsById.has(fid as FactionId) || !isRecord(rawF)) continue;
        if (
          isFiniteNum(rawF.treasury) &&
          isFiniteNum(rawF.navalStrength) &&
          isFiniteNum(rawF.privateerCount) &&
          isFiniteNum(rawF.lastActionDay) &&
          typeof rawF.lastActionSummary === 'string'
        ) {
          factions[fid] = {
            id: fid as FactionId,
            treasury: Math.round(rawF.treasury),
            navalStrength: Math.round(rawF.navalStrength),
            privateerCount: Math.max(0, Math.floor(rawF.privateerCount)),
            lastActionDay: Math.floor(rawF.lastActionDay),
            lastActionSummary: rawF.lastActionSummary,
          };
        }
      }
    }

    const relations: Record<string, FactionRelation> = { ...defaultDiplomacy.relations };
    if (isRecord(rawDip.relations)) {
      for (const [key, rel] of Object.entries(rawDip.relations)) {
        if (
          isRecord(rel) &&
          isFiniteNum(rel.score) &&
          typeof rel.status === 'string' &&
          VALID_RELATION_STATUS.has(rel.status) &&
          isFiniteNum(rel.sinceDay)
        ) {
          relations[key] = {
            score: Math.max(-100, Math.min(100, Math.round(rel.score))),
            status: rel.status as FactionRelationStatus,
            sinceDay: Math.floor(rel.sinceDay),
          };
        }
      }
    }

    const playerRelations: Record<string, PlayerFactionRelation> = { ...defaultDiplomacy.playerRelations };
    if (isRecord(rawDip.playerRelations)) {
      for (const [fid, rel] of Object.entries(rawDip.playerRelations)) {
        if (
          data.factionsById.has(fid as FactionId) &&
          isRecord(rel) &&
          isFiniteNum(rel.reputation) &&
          isFiniteNum(rel.bounty)
        ) {
          playerRelations[fid] = {
            reputation: Math.max(-100, Math.min(100, Math.round(rel.reputation))),
            bounty: Math.max(0, Math.round(rel.bounty)),
          };
        }
      }
    }

    let letterOfMarque: LetterOfMarque | null = null;
    if (
      isRecord(rawDip.letterOfMarque) &&
      typeof rawDip.letterOfMarque.patronFactionId === 'string' &&
      data.factionsById.has(rawDip.letterOfMarque.patronFactionId as FactionId) &&
      isFiniteNum(rawDip.letterOfMarque.issuedDay)
    ) {
      letterOfMarque = {
        patronFactionId: rawDip.letterOfMarque.patronFactionId as FactionId,
        issuedDay: Math.floor(rawDip.letterOfMarque.issuedDay),
      };
    }

    const falseFlagFactionId =
      typeof rawDip.falseFlagFactionId === 'string' &&
      data.factionsById.has(rawDip.falseFlagFactionId as FactionId)
        ? (rawDip.falseFlagFactionId as FactionId)
        : null;

    const recentDecisions: DiplomacyDecisionLog[] = [];
    if (Array.isArray(rawDip.recentDecisions)) {
      for (const dec of rawDip.recentDecisions) {
        if (
          isRecord(dec) &&
          isFiniteNum(dec.id) &&
          isFiniteNum(dec.day) &&
          typeof dec.factionId === 'string' &&
          data.factionsById.has(dec.factionId as FactionId) &&
          typeof dec.kind === 'string' &&
          VALID_DECISION_KINDS.has(dec.kind) &&
          typeof dec.text === 'string'
        ) {
          const targetFactionId =
            typeof dec.targetFactionId === 'string' && data.factionsById.has(dec.targetFactionId as FactionId)
              ? (dec.targetFactionId as FactionId)
              : undefined;
          const portId =
            typeof dec.portId === 'string' && data.portsById.has(dec.portId as PortId)
              ? (dec.portId as PortId)
              : undefined;
          recentDecisions.push({
            id: Math.floor(dec.id),
            day: Math.floor(dec.day),
            factionId: dec.factionId as FactionId,
            ...(targetFactionId !== undefined ? { targetFactionId } : {}),
            ...(portId !== undefined ? { portId } : {}),
            kind: dec.kind as DiplomacyDecisionLog['kind'],
            text: dec.text,
          });
        }
      }
    }

    const portOwners: Record<string, FactionId> = { ...defaultDiplomacy.portOwners };
    if (isRecord(rawDip.portOwners)) {
      for (const [pid, fid] of Object.entries(rawDip.portOwners)) {
        if (
          data.portsById.has(pid as PortId) &&
          typeof fid === 'string' &&
          data.factionsById.has(fid as FactionId)
        ) {
          portOwners[pid] = fid as FactionId;
        }
      }
    }

    diplomacy = {
      factions,
      relations,
      playerRelations,
      portOwners,
      letterOfMarque,
      falseFlagFactionId,
      lastMacroAiDay: isFiniteNum(rawDip.lastMacroAiDay) ? Math.floor(rawDip.lastMacroAiDay) : Math.floor(s.day),
      recentDecisions,
      nextDecisionId: isFiniteNum(rawDip.nextDecisionId)
        ? Math.floor(rawDip.nextDecisionId)
        : recentDecisions.length + 1,
    };
  }

  // Phase 4 dynamic hunt quests validation & additive backfill for older saves.
  const validQuestKinds = new Set<string>(['legendary_pirate', 'rival_fleet']);
  const validQuestStatuses = new Set<string>(['available', 'active', 'completed', 'expired']);
  const loadedQuests: HuntQuest[] = [];
  if (Array.isArray(s.quests)) {
    for (const q of s.quests) {
      if (
        isRecord(q) &&
        typeof q.id === 'string' &&
        typeof q.kind === 'string' &&
        validQuestKinds.has(q.kind) &&
        typeof q.title === 'string' &&
        typeof q.description === 'string' &&
        typeof q.issuerFactionId === 'string' &&
        data.factionsById.has(q.issuerFactionId as FactionId) &&
        typeof q.targetFleetId === 'string' &&
        typeof q.targetFleetName === 'string' &&
        typeof q.targetCaptainName === 'string' &&
        isFiniteNum(q.rewardDucats) &&
        isFiniteNum(q.rewardRep) &&
        isFiniteNum(q.createdDay) &&
        isFiniteNum(q.expiresDay) &&
        typeof q.status === 'string' &&
        validQuestStatuses.has(q.status)
      ) {
        loadedQuests.push({
          id: q.id as HuntQuestId,
          kind: q.kind as HuntQuestKind,
          title: q.title,
          description: q.description,
          issuerFactionId: q.issuerFactionId as FactionId,
          targetFleetId: q.targetFleetId as NpcFleetId,
          targetFleetName: q.targetFleetName,
          targetCaptainName: q.targetCaptainName,
          rewardDucats: Math.round(q.rewardDucats),
          rewardRep: Math.round(q.rewardRep),
          createdDay: Math.floor(q.createdDay),
          expiresDay: Math.floor(q.expiresDay),
          status: q.status as HuntQuestStatus,
        });
      }
    }
  }
  const qSeed = refreshQuests(
    {
      quests: loadedQuests,
      nextQuestId: isFiniteNum(s.nextQuestId) ? Math.floor(s.nextQuestId) : loadedQuests.length + 1,
      npcFleets,
      day: Math.floor(s.day),
    },
    data,
  );

  return ok({
    schemaVersion: WORLD_CONSTANTS.SCHEMA_VERSION,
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
        x: s.ship.x + preV4OffsetX,
        y: s.ship.y,
        headingRad: s.ship.headingRad,
        hull: s.ship.hull,
        crew: Math.round(s.ship.crew),
        morale: s.ship.morale,
        food: s.ship.food,
        water: s.ship.water,
        cabins,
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
      worldEvents,
      rumors,
      hiredOfficerIds,
      tavernOffersByPort,
      tavernRefreshDay,
      nextEventId,
      nextRumorId,
      npcFleets,
      nextNpcFleetId,
      quests: qSeed.quests,
      nextQuestId: qSeed.nextQuestId,
      diplomacy,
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
