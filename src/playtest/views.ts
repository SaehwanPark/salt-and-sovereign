import {
  canBoard,
  computeOfficerBonuses,
  computePortRisk,
  describeAttackConsequence,
  distance,
  getAvailableOfficersAtPort,
  getBroadsideTiles,
  getFactionsAtWarWith,
  getFleeChancePct,
  getMajorFactions,
  getPardonCost,
  getPlayerRelation,
  getPortOwnerId,
  getPortTariffAdjustment,
  getTavernRumorsForPort,
  getVisibleNpcFleets,
  isEventActiveOnDay,
  isFleetHostileToPlayer,
} from '../core/index.ts';
import type {
  BattleState,
  FactionId,
  GameState,
  NpcFleetState,
  PortDef,
  StaticGameData,
} from '../core/index.ts';
import type {
  BattleView,
  DiplomacyFactionView,
  NearbyNpcView,
  OfficerSummaryView,
  RumorSummaryView,
  WorldEventView,
} from './types.ts';

export function buildWorldEventViews(
  state: GameState,
  data: StaticGameData,
): readonly WorldEventView[] {
  return state.worldEvents
    .filter((ev) => isEventActiveOnDay(ev, state.day))
    .map((ev) => ({
      id: ev.id,
      kind: ev.kind,
      portId: ev.portId,
      portName: data.portsById.get(ev.portId)?.name ?? ev.portId,
      label: ev.label,
      description: ev.description,
      priceMultiplier: ev.priceMultiplier,
      remainingDays: Math.max(1, ev.startDay + ev.durationDays - state.day),
    }));
}

export function buildTavernView(
  state: GameState,
  data: StaticGameData,
  dockedPort: PortDef | null,
): {
  readonly rumors: readonly RumorSummaryView[];
  readonly availableOfficers: readonly OfficerSummaryView[];
  readonly hiredOfficers: readonly OfficerSummaryView[];
  readonly combinedBonuses: ReturnType<typeof computeOfficerBonuses>;
} {
  const hiredOfficers: OfficerSummaryView[] = state.hiredOfficerIds
    .map((id) => data.officersById.get(id))
    .filter((o): o is NonNullable<typeof o> => o !== undefined)
    .map((o) => ({
      officerId: o.id,
      name: o.name,
      role: o.role,
      isHistorical: o.isHistorical,
      hireCost: o.hireCost,
      bonuses: o.bonuses,
    }));

  const availableOfficers: OfficerSummaryView[] = dockedPort
    ? getAvailableOfficersAtPort(state, data, dockedPort.id).map((o) => ({
        officerId: o.id,
        name: o.name,
        role: o.role,
        isHistorical: o.isHistorical,
        hireCost: o.hireCost,
        bonuses: o.bonuses,
      }))
    : [];

  const rumors: RumorSummaryView[] = dockedPort
    ? getTavernRumorsForPort(state, data, dockedPort.id).map((r) => ({
        id: r.id,
        day: r.day,
        title: r.title,
        text: r.text,
        targetPortId: r.targetPortId ?? null,
        goodId: r.goodId ?? null,
        tone: r.tone,
      }))
    : state.rumors.slice(0, 6).map((r) => ({
        id: r.id,
        day: r.day,
        title: r.title,
        text: r.text,
        targetPortId: r.targetPortId ?? null,
        goodId: r.goodId ?? null,
        tone: r.tone,
      }));

  return {
    rumors,
    availableOfficers,
    hiredOfficers,
    combinedBonuses: computeOfficerBonuses(state.hiredOfficerIds, data),
  };
}

export function buildDiplomacyView(
  state: GameState,
  data: StaticGameData,
  dockedPort: PortDef | null,
) {
  const majors = getMajorFactions(data);
  const factions: DiplomacyFactionView[] = majors.map((f) => {
    const fState = state.diplomacy.factions[f.id];
    const rel = getPlayerRelation(state.diplomacy, f.id);
    const canBrokerPardonHere =
      dockedPort !== null &&
      (dockedPort.isFreePort ||
        dockedPort.isOutlawPort ||
        getPortOwnerId(state.diplomacy, data, dockedPort.id) === f.id);
    return {
      factionId: f.id,
      name: f.name,
      shortName: f.shortName,
      treasury: fState?.treasury ?? 0,
      navalStrength: fState?.navalStrength ?? 0,
      privateerCount: fState?.privateerCount ?? 0,
      reputation: rel.reputation,
      standing: rel.standing,
      bounty: rel.bounty,
      pardonCost: getPardonCost(state, f.id),
      canBrokerPardonHere,
      warEnemies: getFactionsAtWarWith(state.diplomacy, f.id, data).map((e) => e.id),
    };
  });

  const activeWars: { readonly a: FactionId; readonly b: FactionId; readonly status: 'war' }[] = [];
  for (const [key, rel] of Object.entries(state.diplomacy.relations)) {
    if (rel.status !== 'war') continue;
    const [a, b] = key.split('::');
    if (a && b) activeWars.push({ a: a as FactionId, b: b as FactionId, status: 'war' });
  }

  const portRisk = dockedPort ? computePortRisk(state, data, dockedPort.id) : null;
  const portTariff = dockedPort ? getPortTariffAdjustment(state, data, dockedPort.id) : null;

  return {
    falseFlagFactionId: state.diplomacy.falseFlagFactionId,
    letterOfMarque: state.diplomacy.letterOfMarque,
    currentPortFactionId: dockedPort
      ? getPortOwnerId(state.diplomacy, data, dockedPort.id)
      : null,
    currentPortTariff: portTariff,
    currentPortRisk: portRisk,
    factions,
    activeWars,
    lastMacroAiDay: state.diplomacy.lastMacroAiDay,
    recentDecisions: state.diplomacy.recentDecisions.slice(0, 6).map((d) => ({
      day: d.day,
      kind: d.kind,
      text: d.text,
    })),
  };
}

export function buildNpcView(
  state: GameState,
  data: StaticGameData,
  fleet: NpcFleetState,
): NearbyNpcView {
  const conseq = describeAttackConsequence(state, data, fleet);
  return {
    fleetId: fleet.id,
    kind: fleet.kind,
    factionId: fleet.factionId,
    factionName: data.factionsById.get(fleet.factionId)?.shortName ?? fleet.factionId,
    name: fleet.name,
    captainName: fleet.captainName,
    shipId: fleet.shipId,
    distance: Math.round(distance(state.ship.x, state.ship.y, fleet.x, fleet.y)),
    hostileToPlayer: isFleetHostileToPlayer(fleet, state.diplomacy),
    hull: Math.round(fleet.hull),
    maxHull: Math.round(fleet.maxHull),
    cannons: fleet.cannons,
    crew: fleet.crew,
    ducats: fleet.ducats,
    attackLegality: conseq.legality,
    attackLabel: conseq.label,
  };
}

export function buildVisibleNpcViews(
  state: GameState,
  data: StaticGameData,
): readonly NearbyNpcView[] {
  return getVisibleNpcFleets(state.npcFleets, state.ship.x, state.ship.y)
    .map((f) => buildNpcView(state, data, f))
    .sort((a, b) => a.distance - b.distance);
}

export function buildBattleView(battle: BattleState): BattleView {
  const portTiles = getBroadsideTiles(battle.player, 'port', battle.gridWidth, battle.gridHeight);
  const stbdTiles = getBroadsideTiles(battle.player, 'starboard', battle.gridWidth, battle.gridHeight);
  const lootDucats =
    battle.phase.kind === 'victory_sunk' || battle.phase.kind === 'victory_captured'
      ? battle.phase.loot.ducats
      : 0;
  const prizeShipValue =
    battle.phase.kind === 'victory_captured' ? battle.phase.loot.prizeShipValue : 0;
  const capturedShipId =
    battle.phase.kind === 'victory_captured' ? battle.phase.capturedShipId : null;

  return {
    turn: battle.turn,
    windHeading: battle.windHeading,
    phase: battle.phase.kind,
    ap: battle.phase.kind === 'player_turn' ? battle.phase.ap : 0,
    player: {
      x: battle.player.x,
      y: battle.player.y,
      heading: battle.player.heading,
      hull: battle.player.hull,
      maxHull: battle.player.maxHull,
      crew: battle.player.crew,
      maxCrew: battle.player.maxCrew,
      cannons: battle.player.cannons,
      bracing: battle.player.bracing,
    },
    enemy: {
      name: battle.enemy.name,
      kind: battle.enemyKind,
      factionId: battle.enemyFactionId,
      x: battle.enemy.x,
      y: battle.enemy.y,
      heading: battle.enemy.heading,
      hull: battle.enemy.hull,
      maxHull: battle.enemy.maxHull,
      crew: battle.enemy.crew,
      maxCrew: battle.enemy.maxCrew,
      morale: battle.enemy.morale,
      cannons: battle.enemy.cannons,
    },
    enemyInPortArc: portTiles.some((t) => t.x === battle.enemy.x && t.y === battle.enemy.y),
    enemyInStarboardArc: stbdTiles.some((t) => t.x === battle.enemy.x && t.y === battle.enemy.y),
    canBoard: canBoard(battle),
    fleeChancePct: getFleeChancePct(battle),
    capturedShipId,
    lootDucats,
    prizeShipValue,
    recentLog: battle.log.slice(0, 6).map((l) => `[T${l.turn}] ${l.text}`),
  };
}
