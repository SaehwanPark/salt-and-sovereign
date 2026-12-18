import { randomInt } from '../rng.ts';
import { err, ok, WORLD_CONSTANTS } from '../types.ts';
import type {
  GameState,
  OfficerBonuses,
  OfficerDef,
  OfficerId,
  PortId,
  Result,
  StaticGameData,
} from '../types.ts';

export type OfficerError =
  | 'NOT_DOCKED'
  | 'UNKNOWN_OFFICER'
  | 'ALREADY_HIRED'
  | 'NOT_HIRED'
  | 'NOT_IN_TAVERN'
  | 'ROSTER_FULL'
  | 'INSUFFICIENT_FUNDS';

export interface CombinedOfficerBonuses {
  readonly speedPct: number;
  readonly windEffPct: number;
  readonly supplySavePct: number;
  readonly buyDiscountPct: number;
  readonly sellBonusPct: number;
  readonly cannonDamagePct: number;
  readonly boardingPowerPct: number;
  readonly fleeBonusPct: number;
}

export function computeOfficerBonuses(
  hiredIds: readonly OfficerId[],
  data: StaticGameData,
): CombinedOfficerBonuses {
  let speedPct = 0;
  let windEffPct = 0;
  let supplySavePct = 0;
  let buyDiscountPct = 0;
  let sellBonusPct = 0;
  let cannonDamagePct = 0;
  let boardingPowerPct = 0;
  let fleeBonusPct = 0;

  for (const id of hiredIds) {
    const def = data.officersById.get(id);
    if (!def) continue;
    const b: OfficerBonuses = def.bonuses;
    speedPct += b.speedPct ?? 0;
    windEffPct += b.windEffPct ?? 0;
    supplySavePct += b.supplySavePct ?? 0;
    buyDiscountPct += b.buyDiscountPct ?? 0;
    sellBonusPct += b.sellBonusPct ?? 0;
    cannonDamagePct += b.cannonDamagePct ?? 0;
    boardingPowerPct += b.boardingPowerPct ?? 0;
    fleeBonusPct += b.fleeBonusPct ?? 0;
  }

  return {
    speedPct: Math.min(40, speedPct),
    windEffPct: Math.min(35, windEffPct),
    supplySavePct: Math.min(45, supplySavePct),
    buyDiscountPct: Math.min(18, buyDiscountPct),
    sellBonusPct: Math.min(18, sellBonusPct),
    cannonDamagePct: Math.min(50, cannonDamagePct),
    boardingPowerPct: Math.min(50, boardingPowerPct),
    fleeBonusPct: Math.min(40, fleeBonusPct),
  };
}

/**
 * Deterministically assigns 2-3 officers to each port tavern based on preference and RNG state.
 */
export function rollTavernOffers(
  data: StaticGameData,
  rngState: number,
  hiredIds: readonly OfficerId[] = [],
): { readonly offers: Readonly<Record<string, readonly OfficerId[]>>; readonly rngState: number } {
  let nextRng = rngState;
  const hiredSet = new Set<OfficerId>(hiredIds);
  const offers: Record<string, readonly OfficerId[]> = {};

  for (const port of data.ports) {
    const preferred = data.officers.filter(
      (o) => !hiredSet.has(o.id) && o.preferredPortIds.includes(port.id),
    );
    const others = data.officers.filter(
      (o) => !hiredSet.has(o.id) && !o.preferredPortIds.includes(port.id),
    );

    const picked: OfficerId[] = [];
    for (const o of preferred) {
      if (picked.length >= 2) break;
      picked.push(o.id);
    }
    if (picked.length < 3 && others.length > 0) {
      const idxRoll = randomInt(nextRng, 0, others.length - 1);
      nextRng = idxRoll.state;
      const extra = others[idxRoll.value];
      if (extra) picked.push(extra.id);
    }
    offers[port.id] = picked;
  }

  return { offers, rngState: nextRng };
}

export function getAvailableOfficersAtPort(
  state: GameState,
  data: StaticGameData,
  portId: PortId,
): readonly OfficerDef[] {
  const hiredSet = new Set<OfficerId>(state.hiredOfficerIds);
  const offerIds = state.tavernOffersByPort[portId] ?? [];
  const list: OfficerDef[] = [];
  for (const id of offerIds) {
    if (hiredSet.has(id)) continue;
    const def = data.officersById.get(id);
    if (def) list.push(def);
  }
  return list;
}

export function hireOfficer(
  state: GameState,
  data: StaticGameData,
  officerId: OfficerId,
): Result<{ readonly state: GameState; readonly officer: OfficerDef }, OfficerError> {
  if (state.status.kind !== 'docked') return err('NOT_DOCKED');
  const officer = data.officersById.get(officerId);
  if (!officer) return err('UNKNOWN_OFFICER');
  if (state.hiredOfficerIds.includes(officerId)) return err('ALREADY_HIRED');
  if (state.hiredOfficerIds.length >= WORLD_CONSTANTS.MAX_HIRED_OFFICERS) {
    return err('ROSTER_FULL');
  }
  const portOffers = state.tavernOffersByPort[state.status.portId] ?? [];
  if (!portOffers.includes(officerId)) return err('NOT_IN_TAVERN');
  if (state.ducats < officer.hireCost) return err('INSUFFICIENT_FUNDS');

  return ok({
    state: {
      ...state,
      ducats: state.ducats - officer.hireCost,
      hiredOfficerIds: [...state.hiredOfficerIds, officerId],
      recentLog: [
        {
          id: state.nextLogId,
          day: state.day,
          text: `${officer.name}을(를) 항해사로 고용했습니다 (-${officer.hireCost.toLocaleString()} 두카트).`,
          tone: 'gold' as const,
        },
        ...state.recentLog,
      ].slice(0, 20),
      nextLogId: state.nextLogId + 1,
    },
    officer,
  });
}

export function dismissOfficer(
  state: GameState,
  data: StaticGameData,
  officerId: OfficerId,
): Result<GameState, OfficerError> {
  if (!state.hiredOfficerIds.includes(officerId)) return err('NOT_HIRED');
  const officer = data.officersById.get(officerId);
  return ok({
    ...state,
    hiredOfficerIds: state.hiredOfficerIds.filter((id) => id !== officerId),
    recentLog: [
      {
        id: state.nextLogId,
        day: state.day,
        text: `${officer?.name ?? officerId} 항해사와의 계약을 종료했습니다.`,
        tone: 'info' as const,
      },
      ...state.recentLog,
    ].slice(0, 20),
    nextLogId: state.nextLogId + 1,
  });
}
