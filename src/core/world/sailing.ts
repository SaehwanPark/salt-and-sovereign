import { clamp, distance, isShipBlocked, lerpAngle, normalizeAngle } from '../geometry.ts';
import { randomRange } from '../rng.ts';
import { advanceMarketsOneDay, getUsedCargo, recordPortLedger } from '../economy/market.ts';
import { advanceWorldEventsOneDay } from '../economy/events.ts';
import { canDockAtPort } from '../diplomacy/factions.ts';
import { advanceMacroFactionAi } from '../diplomacy/macroAi.ts';
import { getEffectiveShipStats } from '../fleet/cabins.ts';
import { computeOfficerBonuses, rollTavernOffers } from '../fleet/officers.ts';
import { advanceNpcFleets, respawnNpcFleetsIfNeeded } from './npcFleets.ts';
import { refreshQuests } from './quests.ts';
import { err, ok, WORLD_CONSTANTS } from '../types.ts';
import type {
  GameState,
  PortDef,
  PortId,
  Result,
  StaticGameData,
  WindState,
} from '../types.ts';

export type SpeedScale = 0 | 1 | 2 | 4;

export interface SailingInput {
  readonly dtSeconds: number;
  readonly speedScale: SpeedScale;
  /** Desired heading in radians, or null to coast/stop. */
  readonly desiredHeadingRad: number | null;
  /** Throttle in [0, 1]. */
  readonly throttle: number;
}

export interface SailingStepResult {
  readonly state: GameState;
  readonly dayAdvanced: boolean;
  readonly collidedLand: boolean;
  readonly rescuedToPortId: PortId | null;
  readonly windSpeedFactor: number;
}

/**
 * Computes sail efficiency multiplier from heading vs wind direction.
 * Tailwind (aligned) is fastest, crosswind is solid, direct headwind is slowest (never 0).
 */
export function computeWindEfficiency(
  headingRad: number,
  wind: WindState,
  shipWindEfficiency: number,
): number {
  const diff = Math.abs(normalizeAngle(headingRad - wind.angleRad));
  // cos(0)=1 (tailwind), cos(PI/2)=0 (beam reach), cos(PI)=-1 (headwind)
  const alignment = Math.cos(diff);
  const raw = 0.8 + alignment * 0.34 * wind.strength;
  const scaled = 1 + (raw - 1) * shipWindEfficiency;
  return clamp(scaled, 0.56, 1.55);
}

export function getSupplyConsumptionPerDay(state: GameState, data: StaticGameData): {
  readonly foodPerDay: number;
  readonly waterPerDay: number;
} {
  const shipDef = data.shipsById.get(state.ship.shipId);
  const shipFactor = shipDef?.foodPerDay ?? 1;
  const crew = Math.max(1, state.ship.crew);
  const officerBonus = computeOfficerBonuses(state.hiredOfficerIds, data);
  const saveMul = 1 - officerBonus.supplySavePct / 100;
  return {
    foodPerDay: crew * WORLD_CONSTANTS.RESUPPLY_FOOD_PER_CREW_DAY * (0.6 + shipFactor * 0.4) * saveMul,
    waterPerDay: crew * WORLD_CONSTANTS.RESUPPLY_WATER_PER_CREW_DAY * (0.6 + shipFactor * 0.4) * saveMul,
  };
}

export function getDaysOfSupplies(state: GameState, data: StaticGameData): {
  readonly foodDays: number;
  readonly waterDays: number;
} {
  const { foodPerDay, waterPerDay } = getSupplyConsumptionPerDay(state, data);
  return {
    foodDays: foodPerDay > 0 ? Math.floor(state.ship.food / foodPerDay) : 999,
    waterDays: waterPerDay > 0 ? Math.floor(state.ship.water / waterPerDay) : 999,
  };
}

export function getWindCompassLabel(angleRad: number): string {
  // Compass shows where wind blows TOWARD (arrows in map match this).
  const deg = ((angleRad * 180) / Math.PI + 360) % 360;
  if (deg >= 337.5 || deg < 22.5) return '동풍';
  if (deg < 67.5) return '남동풍';
  if (deg < 112.5) return '남풍';
  if (deg < 157.5) return '남서풍';
  if (deg < 202.5) return '서풍';
  if (deg < 247.5) return '북서풍';
  if (deg < 292.5) return '북풍';
  return '북동풍';
}

export function findNearestPort(
  x: number,
  y: number,
  data: StaticGameData,
): { readonly port: PortDef; readonly dist: number } | null {
  let best: PortDef | null = null;
  let bestDist = Infinity;
  for (const port of data.ports) {
    const d = distance(x, y, port.x, port.y);
    if (d < bestDist) {
      bestDist = d;
      best = port;
    }
  }
  return best ? { port: best, dist: bestDist } : null;
}

function evolveWind(
  wind: WindState,
  rngState: number,
  dayChanged: boolean,
  dtDays: number,
): { readonly wind: WindState; readonly rngState: number } {
  let nextRng = rngState;
  let targetAngleRad = wind.targetAngleRad;
  let targetStrength = wind.targetStrength;

  if (dayChanged) {
    const roll = randomRange(nextRng, 0, 1);
    nextRng = roll.state;
    // Shift target wind roughly every 2-3 days for readable tactical sailing.
    if (roll.value < 0.4) {
      const delta = randomRange(nextRng, -1.1, 1.1);
      nextRng = delta.state;
      targetAngleRad = normalizeAngle(wind.targetAngleRad + delta.value);
      const str = randomRange(nextRng, 0.65, 1.35);
      nextRng = str.state;
      targetStrength = str.value;
    }
  }

  const blend = clamp(dtDays * 0.65, 0, 0.25);
  return {
    rngState: nextRng,
    wind: {
      angleRad: lerpAngle(wind.angleRad, targetAngleRad, blend),
      strength: wind.strength + (targetStrength - wind.strength) * blend,
      targetAngleRad,
      targetStrength,
    },
  };
}

export function advanceSailingStep(
  state: GameState,
  data: StaticGameData,
  input: SailingInput,
): SailingStepResult {
  const shipDef = data.shipsById.get(state.ship.shipId);
  if (state.status.kind === 'docked' || input.speedScale === 0 || input.dtSeconds <= 0 || !shipDef) {
    return {
      state,
      dayAdvanced: false,
      collidedLand: false,
      rescuedToPortId: null,
      windSpeedFactor: shipDef
        ? computeWindEfficiency(state.ship.headingRad, state.wind, shipDef.windEfficiency)
        : 1,
    };
  }

  const dt = Math.min(input.dtSeconds, 0.1) * input.speedScale;
  const throttle = clamp(input.throttle, 0, 1);

  let nextHeading = state.ship.headingRad;
  let turnFactor = 1;
  if (input.desiredHeadingRad !== null && throttle > 0) {
    // Keep agile fast ships (e.g., Brigantine) nimble so they don't overshoot tight capes.
    const turnRate = 3.6 * clamp(shipDef.speed / 118, 0.95, 1.38);
    const headingDelta = Math.abs(normalizeAngle(input.desiredHeadingRad - state.ship.headingRad));
    // Ease forward speed during sharp turns so ships pivot cleanly out of harbors and around capes.
    if (headingDelta > 0.45) {
      turnFactor = clamp(1 - (headingDelta - 0.45) * 0.38, 0.34, 1);
    }
    nextHeading = lerpAngle(state.ship.headingRad, input.desiredHeadingRad, clamp(turnRate * dt, 0, 1));
  }

  const officerBonus = computeOfficerBonuses(state.hiredOfficerIds, data);
  const effectiveWindEff = shipDef.windEfficiency * (1 + officerBonus.windEffPct / 100);
  const windSpeedFactor = computeWindEfficiency(nextHeading, state.wind, effectiveWindEff);
  const effectiveStats = getEffectiveShipStats(shipDef, state.ship.cabins);
  const cargoLoadRatio = clamp(getUsedCargo(state.ship.cargo, data) / Math.max(1, effectiveStats.maxCargo), 0, 1);
  const loadFactor = 1 - cargoLoadRatio * 0.16;
  const crewFactor =
    state.ship.crew >= shipDef.minCrew ? 1 : clamp(state.ship.crew / Math.max(1, shipDef.minCrew), 0.55, 1);
  const hullFactor = state.ship.hull > 20 ? 1 : 0.78;
  const speedBonusMul = 1 + officerBonus.speedPct / 100;

  const moveSpeed = shipDef.speed * speedBonusMul * windSpeedFactor * loadFactor * crewFactor * hullFactor * throttle * turnFactor;
  const dx = Math.cos(nextHeading) * moveSpeed * dt;
  const dy = Math.sin(nextHeading) * moveSpeed * dt;

  let nextX = state.ship.x;
  let nextY = state.ship.y;
  let collidedLand = false;

  if (throttle > 0) {
    const candidateX = state.ship.x + dx;
    const candidateY = state.ship.y + dy;
    const radius = WORLD_CONSTANTS.SHIP_COLLISION_RADIUS;

    if (!isShipBlocked(candidateX, candidateY, radius, data.geometry)) {
      nextX = candidateX;
      nextY = candidateY;
    } else {
      collidedLand = true;
      // Slide along X/Y independently, then try tangential escape vectors so ships never wedge on headlands.
      if (!isShipBlocked(candidateX, state.ship.y, radius, data.geometry)) {
        nextX = candidateX;
      } else if (!isShipBlocked(state.ship.x, candidateY, radius, data.geometry)) {
        nextY = candidateY;
      } else {
        const stepLen = Math.hypot(dx, dy);
        const offsets = [0.75, -0.75, 1.3, -1.3, 1.7, -1.7];
        for (const offset of offsets) {
          const tx = state.ship.x + Math.cos(nextHeading + offset) * stepLen;
          const ty = state.ship.y + Math.sin(nextHeading + offset) * stepLen;
          if (!isShipBlocked(tx, ty, radius, data.geometry)) {
            nextX = tx;
            nextY = ty;
            break;
          }
        }
      }
    }
  }

  const movedDist = distance(state.ship.x, state.ship.y, nextX, nextY);
  const dtDays = dt * WORLD_CONSTANTS.DAYS_PER_SECOND_AT_1X;
  const totalProgress = state.dayProgress + dtDays;
  const wholeDays = Math.floor(totalProgress);
  const nextDayProgress = totalProgress - wholeDays;
  const nextDay = state.day + wholeDays;
  const dayAdvanced = wholeDays > 0;

  const { foodPerDay, waterPerDay } = getSupplyConsumptionPerDay(state, data);
  const nextFood = Math.max(0, state.ship.food - foodPerDay * dtDays);
  const nextWater = Math.max(0, state.ship.water - waterPerDay * dtDays);
  let nextMorale = state.ship.morale;
  let nextHull = state.ship.hull;

  const outOfSupplies = nextFood <= 0.01 || nextWater <= 0.01;
  if (outOfSupplies) {
    nextMorale = Math.max(0, nextMorale - 9 * dtDays);
    nextHull = Math.max(0, nextHull - 4 * dtDays);
  } else if (dayAdvanced) {
    nextMorale = Math.max(25, nextMorale - 0.6 * wholeDays);
  }

  const evolved = evolveWind(state.wind, state.rngState, dayAdvanced, dtDays);
  const fleetStep = advanceNpcFleets(state.npcFleets, data, dt, evolved.rngState);
  let nextNpcFleets = fleetStep.npcFleets;
  let nextNpcFleetId = state.nextNpcFleetId;
  let nextRngState = fleetStep.rngState;
  let nextMarkets = state.markets;
  let nextWorldEvents = state.worldEvents;
  let nextRumors = state.rumors;
  let nextEventId = state.nextEventId;
  let nextRumorId = state.nextRumorId;
  let nextTavernOffers = state.tavernOffersByPort;
  let nextTavernRefreshDay = state.tavernRefreshDay;
  let nextDiplomacy = state.diplomacy;
  let nextPrivateersConverted = state.stats.privateersConverted;
  let nextRecentLog = state.recentLog;
  let nextLogId = state.nextLogId;

  if (dayAdvanced) {
    for (let d = 1; d <= wholeDays; d++) {
      const targetDay = state.day + d;
      const evStep = advanceWorldEventsOneDay(
        {
          worldEvents: nextWorldEvents,
          rumors: nextRumors,
          rngState: nextRngState,
          nextEventId,
          nextRumorId,
          day: targetDay,
        },
        data,
      );
      nextWorldEvents = evStep.worldEvents;
      nextRumors = evStep.rumors;
      nextRngState = evStep.rngState;
      nextEventId = evStep.nextEventId;
      nextRumorId = evStep.nextRumorId;
      if (evStep.spawnedEvent) {
        nextRecentLog = [
          {
            id: nextLogId++,
            day: targetDay,
            text: `[소식] ${evStep.spawnedEvent.description}`,
            tone: evStep.spawnedEvent.priceMultiplier > 1 ? ('warning' as const) : ('gold' as const),
          },
          ...nextRecentLog,
        ].slice(0, 20);
      }
      if (targetDay - nextTavernRefreshDay >= WORLD_CONSTANTS.TAVERN_REFRESH_DAYS) {
        const rolled = rollTavernOffers(data, nextRngState, state.hiredOfficerIds);
        nextTavernOffers = rolled.offers;
        nextRngState = rolled.rngState;
        nextTavernRefreshDay = targetDay;
      }
      const respawned = respawnNpcFleetsIfNeeded(
        nextNpcFleets,
        nextNpcFleetId,
        data,
        nextRngState,
        nextX,
        nextY,
      );
      nextNpcFleets = respawned.npcFleets;
      nextNpcFleetId = respawned.nextNpcFleetId;
      nextRngState = respawned.rngState;
      const aiStep = advanceMacroFactionAi(
        {
          ...state,
          rngState: nextRngState,
          day: targetDay,
          worldEvents: nextWorldEvents,
          rumors: nextRumors,
          diplomacy: nextDiplomacy,
          npcFleets: nextNpcFleets,
          nextEventId,
          nextRumorId,
          nextNpcFleetId,
        },
        data,
        targetDay,
      );
      nextDiplomacy = aiStep.diplomacy;
      nextWorldEvents = aiStep.worldEvents;
      nextRumors = aiStep.rumors;
      nextNpcFleets = aiStep.npcFleets;
      nextEventId = aiStep.nextEventId;
      nextRumorId = aiStep.nextRumorId;
      nextNpcFleetId = aiStep.nextNpcFleetId;
      nextRngState = aiStep.rngState;
      nextPrivateersConverted += aiStep.privateersConvertedDelta;
      if (aiStep.logMessages.length > 0) {
        const added = aiStep.logMessages.map((m) => ({
          id: nextLogId++,
          day: targetDay,
          text: m.text,
          tone: m.tone,
        }));
        nextRecentLog = [...added, ...nextRecentLog].slice(0, 20);
      }
      nextMarkets = advanceMarketsOneDay(nextMarkets, targetDay, nextWorldEvents);
    }
  }

  const questRefreshed = refreshQuests(
    { quests: state.quests, nextQuestId: state.nextQuestId, npcFleets: nextNpcFleets, day: nextDay },
    data,
  );

  const nearest = findNearestPort(nextX, nextY, data);
  const canDockPortId =
    nearest && nearest.dist <= WORLD_CONSTANTS.DOCK_RADIUS ? nearest.port.id : null;

  let nextState: GameState = {
    ...state,
    rngState: nextRngState,
    day: nextDay,
    dayProgress: nextDayProgress,
    wind: evolved.wind,
    markets: nextMarkets,
    worldEvents: nextWorldEvents,
    rumors: nextRumors,
    tavernOffersByPort: nextTavernOffers,
    tavernRefreshDay: nextTavernRefreshDay,
    nextEventId,
    nextRumorId,
    npcFleets: nextNpcFleets,
    nextNpcFleetId,
    quests: questRefreshed.quests,
    nextQuestId: questRefreshed.nextQuestId,
    diplomacy: nextDiplomacy,
    recentLog: nextRecentLog,
    nextLogId,
    ship: {
      ...state.ship,
      x: nextX,
      y: nextY,
      headingRad: nextHeading,
      food: Math.round(nextFood * 100) / 100,
      water: Math.round(nextWater * 100) / 100,
      morale: Math.round(nextMorale * 10) / 10,
      hull: Math.round(nextHull * 10) / 10,
    },
    status: {
      kind: 'sailing',
      nearestPortId: nearest ? nearest.port.id : null,
      canDockPortId,
    },
    stats: {
      ...state.stats,
      distanceSailed: state.stats.distanceSailed + movedDist,
      privateersConverted: nextPrivateersConverted,
    },
  };

  // Soft-lock safeguard: emergency rescue tow when morale or hull hits critical zero.
  // Prefer the nearest non-hostile port (including free/outlaw ports) so players aren't dumped in enemy hands.
  let rescuedToPortId: PortId | null = null;
  if (nextState.ship.morale <= 0 || nextState.ship.hull <= 0) {
    let rescuePort = nearest ? nearest.port : data.ports[0];
    let bestSafeDist = Infinity;
    for (const p of data.ports) {
      if (!canDockAtPort(nextState, data, p.id).allowed) continue;
      const d = distance(nextX, nextY, p.x, p.y);
      if (d < bestSafeDist) {
        bestSafeDist = d;
        rescuePort = p;
      }
    }
    if (rescuePort) {
      rescuedToPortId = rescuePort.id;
      const salvageFee = Math.min(nextState.ducats, Math.max(120, Math.round(nextState.ducats * 0.18)));
      const visited = nextState.stats.portsVisited.includes(rescuePort.id)
        ? nextState.stats.portsVisited
        : [...nextState.stats.portsVisited, rescuePort.id];
      const portMarket = nextState.markets[rescuePort.id];
      nextState = {
        ...nextState,
        ducats: Math.max(0, nextState.ducats - salvageFee),
        ship: {
          ...nextState.ship,
          x: rescuePort.x,
          y: rescuePort.y,
          hull: Math.max(Math.round(shipDef.maxHull * 0.4), nextState.ship.hull),
          morale: 45,
          food: Math.max(8, nextState.ship.food),
          water: Math.max(8, nextState.ship.water),
        },
        status: { kind: 'docked', portId: rescuePort.id },
        ledger: portMarket
          ? recordPortLedger(nextState.ledger, rescuePort.id, nextState.day, portMarket, nextState.worldEvents)
          : nextState.ledger,
        stats: {
          ...nextState.stats,
          portsVisited: visited,
          rescueCount: nextState.stats.rescueCount + 1,
        },
        recentLog: [
          {
            id: nextState.nextLogId,
            day: nextState.day,
            text: `보급 고갈·파손으로 ${rescuePort.name}에 긴급 예인되었습니다 (-${salvageFee.toLocaleString()} 두카트).`,
            tone: 'warning' as const,
          },
          ...nextState.recentLog,
        ].slice(0, 20),
        nextLogId: nextState.nextLogId + 1,
      };
    }
  }

  return {
    state: nextState,
    dayAdvanced,
    collidedLand,
    rescuedToPortId,
    windSpeedFactor,
  };
}

export function dockAtPort(
  state: GameState,
  data: StaticGameData,
  portId: PortId,
): Result<GameState, 'UNKNOWN_PORT' | 'TOO_FAR' | 'PORT_HOSTILE'> {
  const port = data.portsById.get(portId);
  if (!port) return err('UNKNOWN_PORT');
  const d = distance(state.ship.x, state.ship.y, port.x, port.y);
  if (d > WORLD_CONSTANTS.DOCK_RADIUS + 8) return err('TOO_FAR');

  const perm = canDockAtPort(state, data, portId);
  if (!perm.allowed) return err('PORT_HOSTILE');

  const portMarket = state.markets[portId];
  const visited = state.stats.portsVisited.includes(portId)
    ? state.stats.portsVisited
    : [...state.stats.portsVisited, portId];

  const dockText = perm.smuggled
    ? `위장 깃발로 적대 항구 ${port.name}에 밀수 입항했습니다! (발각 주의)`
    : port.isOutlawPort
      ? `무법항 ${port.name}에 입항했습니다. 사면 브로커와 자유 거래가 가능합니다.`
      : `${port.name} 항구에 입항했습니다.`;

  return ok({
    ...state,
    ship: { ...state.ship, x: port.x, y: port.y },
    status: { kind: 'docked', portId },
    ledger: portMarket
      ? recordPortLedger(state.ledger, portId, state.day, portMarket, state.worldEvents)
      : state.ledger,
    stats: { ...state.stats, portsVisited: visited },
    recentLog: [
      {
        id: state.nextLogId,
        day: state.day,
        text: dockText,
        tone: perm.smuggled ? ('warning' as const) : ('info' as const),
      },
      ...state.recentLog,
    ].slice(0, 20),
    nextLogId: state.nextLogId + 1,
  });
}

export function setSail(
  state: GameState,
  data: StaticGameData,
): Result<GameState, 'ALREADY_SAILING' | 'NO_SUPPLIES'> {
  if (state.status.kind !== 'docked') return err('ALREADY_SAILING');
  if (state.ship.food < 0.5 || state.ship.water < 0.5) return err('NO_SUPPLIES');
  const port = data.portsById.get(state.status.portId);
  return ok({
    ...state,
    status: {
      kind: 'sailing',
      nearestPortId: state.status.portId,
      canDockPortId: state.status.portId,
    },
    recentLog: [
      {
        id: state.nextLogId,
        day: state.day,
        text: `${port ? port.name : '항구'}에서 출항했습니다.`,
        tone: 'info' as const,
      },
      ...state.recentLog,
    ].slice(0, 20),
    nextLogId: state.nextLogId + 1,
  });
}
