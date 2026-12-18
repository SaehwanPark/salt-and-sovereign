import { err, ok, WORLD_CONSTANTS } from '../types.ts';
import type {
  CabinAllocation,
  CargoLot,
  GameState,
  GoodId,
  Result,
  ShipDef,
  StaticGameData,
} from '../types.ts';

export type CabinError =
  | 'NOT_DOCKED'
  | 'UNKNOWN_SHIP'
  | 'INVALID_SLOTS'
  | 'CARGO_EXCEEDS_CAPACITY'
  | 'CREW_EXCEEDS_CAPACITY'
  | 'INSUFFICIENT_FUNDS'
  | 'NO_CHANGE';

export interface EffectiveShipStats {
  readonly maxCargo: number;
  readonly maxCrew: number;
  readonly cannons: number;
}

/**
 * Splits a ship's cabin slots cleanly into balanced cargo/guns/quarters defaults.
 * Guarantees cargo + guns + quarters === shipDef.cabinSlots.
 */
export function getDefaultCabins(shipDef: ShipDef): CabinAllocation {
  const total = Math.max(3, Math.floor(shipDef.cabinSlots));
  const guns = Math.max(1, Math.floor(total * 0.25));
  const quarters = Math.max(1, Math.floor(total * 0.25));
  const cargo = total - guns - quarters;
  return { cargo, guns, quarters };
}

/**
 * Computes effective ship stats from base ship definition + current cabin allocation.
 * Default allocation maps cleanly to the ship's baseline stats.
 */
export function getEffectiveShipStats(
  shipDef: ShipDef,
  cabins: CabinAllocation,
): EffectiveShipStats {
  const def = getDefaultCabins(shipDef);
  const cargoDelta = cabins.cargo - def.cargo;
  const gunsDelta = cabins.guns - def.guns;
  const quartersDelta = cabins.quarters - def.quarters;

  return {
    maxCargo: Math.max(15, shipDef.maxCargo + cargoDelta * WORLD_CONSTANTS.CABIN_CARGO_PER_SLOT),
    cannons: Math.max(2, shipDef.baseCannons + gunsDelta * WORLD_CONSTANTS.CABIN_GUNS_PER_SLOT),
    maxCrew: Math.max(
      shipDef.minCrew,
      shipDef.maxCrew + quartersDelta * WORLD_CONSTANTS.CABIN_CREW_PER_SLOT,
    ),
  };
}

export function getCabinRefitCost(
  current: CabinAllocation,
  next: CabinAllocation,
): number {
  const movedSlots =
    (Math.abs(next.cargo - current.cargo) +
      Math.abs(next.guns - current.guns) +
      Math.abs(next.quarters - current.quarters)) /
    2;
  return Math.max(0, Math.round(movedSlots * WORLD_CONSTANTS.CABIN_REFIT_COST_PER_SLOT));
}

export function refitCabins(
  state: GameState,
  data: StaticGameData,
  next: CabinAllocation,
): Result<{ readonly state: GameState; readonly cost: number }, CabinError> {
  if (state.status.kind !== 'docked') return err('NOT_DOCKED');
  const shipDef = data.shipsById.get(state.ship.shipId);
  if (!shipDef) return err('UNKNOWN_SHIP');

  const isValidInt = (n: number) => Number.isInteger(n) && n >= 0;
  if (!isValidInt(next.cargo) || !isValidInt(next.guns) || !isValidInt(next.quarters)) {
    return err('INVALID_SLOTS');
  }
  const sum = next.cargo + next.guns + next.quarters;
  if (sum !== shipDef.cabinSlots) return err('INVALID_SLOTS');

  if (
    next.cargo === state.ship.cabins.cargo &&
    next.guns === state.ship.cabins.guns &&
    next.quarters === state.ship.cabins.quarters
  ) {
    return err('NO_CHANGE');
  }

  const stats = getEffectiveShipStats(shipDef, next);
  let usedCargo = 0;
  for (const [goodId, lot] of Object.entries(state.ship.cargo as Readonly<Record<string, CargoLot>>)) {
    const def = data.goodsById.get(goodId as GoodId);
    usedCargo += lot.quantity * (def?.unitWeight ?? 1);
  }
  if (usedCargo > stats.maxCargo) return err('CARGO_EXCEEDS_CAPACITY');
  if (state.ship.crew > stats.maxCrew) return err('CREW_EXCEEDS_CAPACITY');

  const cost = getCabinRefitCost(state.ship.cabins, next);
  if (state.ducats < cost) return err('INSUFFICIENT_FUNDS');

  return ok({
    state: {
      ...state,
      ducats: state.ducats - cost,
      ship: {
        ...state.ship,
        cabins: { cargo: next.cargo, guns: next.guns, quarters: next.quarters },
      },
      recentLog: [
        {
          id: state.nextLogId,
          day: state.day,
          text: `선실 개조 완료 (화물 ${next.cargo} / 포갑판 ${next.guns} / 선원실 ${next.quarters}, -${cost.toLocaleString()} 두카트)`,
          tone: 'info' as const,
        },
        ...state.recentLog,
      ].slice(0, 20),
      nextLogId: state.nextLogId + 1,
    },
    cost,
  });
}
