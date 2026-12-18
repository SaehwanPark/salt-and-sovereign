import { clamp } from '../geometry.ts';
import { isEventActiveOnDay } from '../economy/events.ts';
import { nextRandom, randomInt } from '../rng.ts';
import { WORLD_CONSTANTS } from '../types.ts';
import type {
  DiplomacyDecisionLog,
  DiplomacyState,
  FactionId,
  FactionRelation,
  FactionState,
  GameState,
  GoodId,
  NpcFleetState,
  PortId,
  ShipId,
  StaticGameData,
  TavernRumor,
  WorldEvent,
} from '../types.ts';
import {
  areFactionsAtWar,
  getFactionPorts,
  getFactionRelation,
  getMajorFactions,
  getPortOwnerId,
  relationKey,
} from './factions.ts';

function josa(word: string, withFinal: string, withoutFinal: string): string {
  const last = word.charCodeAt(word.length - 1);
  if (last >= 0xac00 && last <= 0xd7a3) {
    return `${word}${(last - 0xac00) % 28 !== 0 ? withFinal : withoutFinal}`;
  }
  return `${word}${withoutFinal}`;
}

export type MacroActionKind =
  | 'war'
  | 'peace'
  | 'privateer'
  | 'blockade'
  | 'capture'
  | 'pirate_hunt'
  | 'alliance'
  | 'recover';

export interface MacroUtilityCandidate {
  readonly kind: MacroActionKind;
  readonly factionId: FactionId;
  readonly targetFactionId?: FactionId;
  readonly targetPortId?: PortId;
  readonly score: number;
}

/**
 * Pure Utility AI scoring for a single major faction.
 * Evaluates treasury, naval strength, port count, and diplomatic tension.
 */
export function evaluateFactionUtility(
  state: GameState,
  data: StaticGameData,
  factionId: FactionId,
): readonly MacroUtilityCandidate[] {
  const fState = state.diplomacy.factions[factionId];
  const fDef = data.factionsById.get(factionId);
  if (!fState || !fDef || !fDef.isMajor) return [];

  const majors = getMajorFactions(data);
  const myPorts = getFactionPorts(data, factionId, state.diplomacy);
  const candidates: MacroUtilityCandidate[] = [];

  const enemies = majors.filter(
    (other) => other.id !== factionId && areFactionsAtWar(state.diplomacy, factionId, other.id),
  );
  const activePrivateers = state.npcFleets.filter(
    (f) => f.kind === 'privateer' && f.factionId === factionId,
  ).length;

  // Recover treasury when weak.
  candidates.push({
    kind: 'recover',
    factionId,
    score: fState.treasury < 2800 ? 68 : fState.navalStrength < 48 ? 60 : 28,
  });

  // Pirate hunt: only high priority when pirates exceed normal baseline or navy needs readiness.
  // Penalize repeating pirate_hunt back-to-back so wars, alliances, and diplomacy stay alive.
  const pirateCount = state.npcFleets.filter(
    (f) => f.kind === 'pirate' || f.kind === 'named_pirate',
  ).length;
  const baselinePirates = WORLD_CONSTANTS.NPC_TARGET_PIRATES + WORLD_CONSTANTS.NPC_TARGET_NAMED_PIRATES;
  const justHunted = fState.lastActionSummary.includes('해적 토벌');
  if (pirateCount > 0 && fState.treasury >= 2400 && enemies.length === 0) {
    const excessBonus = Math.max(0, pirateCount - baselinePirates) * 14;
    const baseHunt = 26 + Math.min(pirateCount, baselinePirates) * 3 + excessBonus + (fState.navalStrength >= 72 ? 6 : 0);
    candidates.push({
      kind: 'pirate_hunt',
      factionId,
      score: justHunted ? baseHunt - 24 : baseHunt,
    });
  }

  // Evaluate peace / privateer / blockade against existing war enemies.
  for (const enemy of enemies) {
    const rel = getFactionRelation(state.diplomacy, factionId, enemy.id);
    const enemyState = state.diplomacy.factions[enemy.id];
    const warDuration = Math.max(0, state.day - rel.sinceDay);

    // Peace treaty when war drags on, funds/navy drop, or outnumbered.
    const exhaustion =
      (fState.treasury < 3200 ? 28 : 0) +
      (fState.navalStrength < 56 ? 26 : 0) +
      (warDuration >= 25 ? 24 : warDuration >= 14 ? 14 : 0) +
      (enemies.length >= 2 ? 22 : 0) +
      (enemyState && fState.navalStrength + 12 < enemyState.navalStrength ? 14 : 0);
    candidates.push({
      kind: 'peace',
      factionId,
      targetFactionId: enemy.id,
      score: 26 + exhaustion,
    });

    // Commission privateer if under cap and wealthy enough.
    if (
      activePrivateers < 2 &&
      state.npcFleets.filter((f) => f.kind === 'privateer').length < WORLD_CONSTANTS.NPC_MAX_PRIVATEERS &&
      fState.treasury >= 2200
    ) {
      candidates.push({
        kind: 'privateer',
        factionId,
        targetFactionId: enemy.id,
        score: 52 + (fState.treasury >= 4000 ? 14 : 0) - activePrivateers * 12,
      });
    }

    // Blockade an unblockaded enemy port, or capture a blockaded enemy port (never free/outlaw or last port).
    const allEnemyPorts = getFactionPorts(data, enemy.id, state.diplomacy).filter(
      (p) => !p.isFreePort && !p.isOutlawPort,
    );
    const blockadedEnemyPorts = allEnemyPorts.filter((p) =>
      state.worldEvents.some(
        (ev) =>
          ev.kind === 'blockade' &&
          ev.portId === p.id &&
          ev.sourceFactionId === factionId &&
          isEventActiveOnDay(ev, state.day),
      ),
    );
    if (allEnemyPorts.length >= 2 && blockadedEnemyPorts.length > 0 && fState.navalStrength >= 62 && fState.treasury >= 2600) {
      const captureTarget = blockadedEnemyPorts[state.day % blockadedEnemyPorts.length]!;
      candidates.push({
        kind: 'capture',
        factionId,
        targetFactionId: enemy.id,
        targetPortId: captureTarget.id,
        score: 74 + (fState.navalStrength - 60) * 0.9,
      });
    }

    const enemyPorts = allEnemyPorts.filter(
      (p) =>
        !state.worldEvents.some(
          (ev) => ev.kind === 'blockade' && ev.portId === p.id && isEventActiveOnDay(ev, state.day),
        ),
    );
    const targetPort = enemyPorts[state.day % Math.max(1, enemyPorts.length)];
    if (targetPort && fState.navalStrength >= 58 && fState.treasury >= 2800) {
      candidates.push({
        kind: 'blockade',
        factionId,
        targetFactionId: enemy.id,
        targetPortId: targetPort.id,
        score: 48 + (fState.navalStrength - 55) * 0.8 + myPorts.length * 4,
      });
    }
  }

  // Evaluate declaring war or forming alliance with non-war major powers.
  for (const other of majors) {
    if (other.id === factionId) continue;
    const rel = getFactionRelation(state.diplomacy, factionId, other.id);
    if (rel.status === 'war') continue;

    if (
      rel.status === 'peace' &&
      enemies.length === 0 &&
      fState.treasury >= 3600 &&
      fState.navalStrength >= 60 &&
      rel.score <= -12
    ) {
      candidates.push({
        kind: 'war',
        factionId,
        targetFactionId: other.id,
        score: 42 + Math.abs(rel.score) * 0.9 + (myPorts.length > 1 ? 8 : 0),
      });
    }

    if (rel.status === 'peace' && rel.score >= 18 && fState.treasury >= 2800) {
      candidates.push({
        kind: 'alliance',
        factionId,
        targetFactionId: other.id,
        score: 36 + rel.score * 0.85,
      });
    }
  }

  return candidates.sort((a, b) => b.score - a.score);
}

/**
 * Emergent Phase 3 rule: when two factions sign a peace treaty, unemployed NPC privateers
 * flying for either side (when that faction has no remaining wars) partially convert to pirates.
 */
export function convertPrivateersToPirates(
  fleets: readonly NpcFleetState[],
  peaceA: FactionId,
  peaceB: FactionId,
  diplomacy: DiplomacyState,
  data: StaticGameData,
  rngState: number,
): {
  readonly fleets: readonly NpcFleetState[];
  readonly convertedCount: number;
  readonly convertedNames: readonly string[];
  readonly rngState: number;
} {
  const majors = getMajorFactions(data);
  const stillAtWar = (fid: FactionId) =>
    majors.some((other) => other.id !== fid && areFactionsAtWar(diplomacy, fid, other.id));

  let rng = rngState;
  let convertedCount = 0;
  const convertedNames: string[] = [];

  const nextFleets = fleets.map((fleet) => {
    if (fleet.kind !== 'privateer') return fleet;
    if (fleet.factionId !== peaceA && fleet.factionId !== peaceB) return fleet;
    // If patron is still fighting another war, fewer privateers turn rogue; if fully at peace, most turn pirate.
    const fullyAtPeace = !stillAtWar(fleet.factionId);
    const chance = fullyAtPeace ? 0.75 : 0.35;
    const roll = nextRandom(rng);
    rng = roll.state;
    if (roll.value > chance && !(fullyAtPeace && convertedCount === 0)) {
      return fleet;
    }
    convertedCount++;
    convertedNames.push(fleet.name);
    return {
      ...fleet,
      kind: 'pirate' as const,
      factionId: 'pirates' as FactionId,
      name: `${fleet.name.replace('사략선', '해적선').trim()}`,
    };
  });

  return { fleets: nextFleets, convertedCount, convertedNames, rngState: rng };
}

export function createWarEvent(
  nextEventId: number,
  portId: PortId,
  portName: string,
  factionName: string,
  enemyName: string,
  sourceFactionId: FactionId,
  day: number,
  durationDays: number,
  data: StaticGameData,
): WorldEvent {
  const goodIds = (['grain', 'salt', 'timber'] as const)
    .filter((id) => data.goodsById.has(id as GoodId))
    .map((id) => id as GoodId);
  return {
    id: nextEventId,
    kind: 'war',
    portId,
    goodIds,
    priceMultiplier: 1.32,
    label: '전쟁 징발',
    description: `${factionName}·${enemyName} 전쟁으로 ${portName}의 군수품(곡물·소금·목재) 가격이 급등했습니다.`,
    startDay: day,
    durationDays,
    sourceFactionId,
  };
}

export function createBlockadeEvent(
  nextEventId: number,
  portId: PortId,
  portName: string,
  attackerName: string,
  sourceFactionId: FactionId,
  day: number,
  durationDays: number,
  data: StaticGameData,
): WorldEvent {
  const goodIds = data.goods.map((g) => g.id);
  return {
    id: nextEventId,
    kind: 'blockade',
    portId,
    goodIds,
    priceMultiplier: 1.44,
    label: '항구 봉쇄',
    description: `${attackerName} 해군이 ${portName} 항구를 봉쇄해 모든 교역품 시세가 폭등하고 항로가 극히 위험해졌습니다.`,
    startDay: day,
    durationDays,
    sourceFactionId,
  };
}

export function createInitialWarEvents(
  data: StaticGameData,
  diplomacy: DiplomacyState,
  startDay: number,
): { readonly events: readonly WorldEvent[]; readonly nextEventId: number } {
  const events: WorldEvent[] = [];
  let nextEventId = 1;
  if (areFactionsAtWar(diplomacy, 'spain', 'france')) {
    const marseille = data.portsById.get('marseille' as PortId);
    if (marseille) {
      events.push(
        createWarEvent(
          nextEventId++,
          marseille.id,
          marseille.name,
          '프랑스',
          '에스파냐',
          'spain' as FactionId,
          startDay,
          20,
          data,
        ),
      );
    }
  }
  return { events, nextEventId };
}

export interface MacroAiStepResult {
  readonly diplomacy: DiplomacyState;
  readonly worldEvents: readonly WorldEvent[];
  readonly rumors: readonly TavernRumor[];
  readonly npcFleets: readonly NpcFleetState[];
  readonly nextEventId: number;
  readonly nextRumorId: number;
  readonly nextNpcFleetId: number;
  readonly rngState: number;
  readonly privateersConvertedDelta: number;
  readonly logMessages: readonly { readonly text: string; readonly tone: 'info' | 'gold' | 'warning' }[];
}

function makePrivateerFleet(
  idNum: number,
  patronId: FactionId,
  patronShortName: string,
  data: StaticGameData,
  rngState: number,
): { readonly fleet: NpcFleetState; readonly rngState: number } {
  const nodes = data.waypoints.nodes;
  const openNodes = nodes.filter((n) => !n.portId);
  const pool = openNodes.length > 0 ? openNodes : nodes;
  const pick = randomInt(rngState, 0, Math.max(0, pool.length - 1));
  let rng = pick.state;
  const startNode = pool[pick.value] ?? nodes[0]!;
  const adj = data.waypoints.edges
    .filter((e) => e.from === startNode.id || e.to === startNode.id)
    .map((e) => (e.from === startNode.id ? e.to : e.from));
  const tgtPick = randomInt(rng, 0, Math.max(0, adj.length - 1));
  rng = tgtPick.state;
  const tgtId = adj[tgtPick.value] ?? startNode.id;
  const tgtNode = nodes.find((n) => n.id === tgtId) ?? startNode;
  const shipDef = data.shipsById.get('brigantine' as ShipId) ?? data.ships[1] ?? data.ships[0]!;
  const captains = ['카밀로', '레온', '세바스티안', '마테오', '주앙', '케말'];
  const capPick = randomInt(rng, 0, captains.length - 1);
  rng = capPick.state;

  return {
    rngState: rng,
    fleet: {
      id: `npc_${idNum}` as NpcFleetState['id'],
      kind: 'privateer',
      factionId: patronId,
      name: `${patronShortName} 사략선`,
      captainName: captains[capPick.value] ?? '사략 선장',
      shipId: shipDef.id,
      currentNodeId: startNode.id,
      targetNodeId: tgtNode.id,
      progress: 0,
      x: startNode.x,
      y: startNode.y,
      headingRad: Math.atan2(tgtNode.y - startNode.y, tgtNode.x - startNode.x),
      hull: shipDef.maxHull,
      maxHull: shipDef.maxHull,
      crew: Math.min(shipDef.maxCrew, 18),
      cannons: Math.max(6, shipDef.baseCannons + 2),
      speed: Math.round(shipDef.speed * 0.44),
      ducats: 780,
      cargo: { spices: 3, wine: 4 },
      cooldownUntilDay: 0,
    },
  };
}

/**
 * Runs one background Macro Utility AI evaluation cycle (every 5 game days).
 * Mutates nothing; emits world events, rumors, privateer commissions/conversions, and logs.
 */
export function advanceMacroFactionAi(
  state: GameState,
  data: StaticGameData,
  targetDay: number,
  forceRun = false,
): MacroAiStepResult {
  const unchanged: MacroAiStepResult = {
    diplomacy: state.diplomacy,
    worldEvents: state.worldEvents,
    rumors: state.rumors,
    npcFleets: state.npcFleets,
    nextEventId: state.nextEventId,
    nextRumorId: state.nextRumorId,
    nextNpcFleetId: state.nextNpcFleetId,
    rngState: state.rngState,
    privateersConvertedDelta: 0,
    logMessages: [],
  };

  if (!forceRun && targetDay - state.diplomacy.lastMacroAiDay < WORLD_CONSTANTS.MACRO_AI_INTERVAL_DAYS) {
    return unchanged;
  }

  const majors = getMajorFactions(data);
  if (majors.length === 0) return unchanged;

  let rng = state.rngState;
  const nextFactions: Record<string, FactionState> = { ...state.diplomacy.factions };
  const nextRelations: Record<string, FactionRelation> = { ...state.diplomacy.relations };
  const nextPortOwners: Record<string, FactionId> = { ...state.diplomacy.portOwners };
  let worldEvents = [...state.worldEvents];
  let rumors = [...state.rumors];
  let npcFleets = [...state.npcFleets];
  let nextEventId = state.nextEventId;
  let nextRumorId = state.nextRumorId;
  let nextNpcFleetId = state.nextNpcFleetId;
  let nextDecisionId = state.diplomacy.nextDecisionId;
  const newDecisions: DiplomacyDecisionLog[] = [];
  const logMessages: { readonly text: string; readonly tone: 'info' | 'gold' | 'warning' }[] = [];
  let privateersConvertedDelta = 0;

  // Periodic economic income & war drain per major faction.
  for (const f of majors) {
    const cur = nextFactions[f.id];
    if (!cur) continue;
    const portsOwned = getFactionPorts(data, f.id, state.diplomacy).length;
    const atWarCount = majors.filter(
      (o) => o.id !== f.id && (nextRelations[relationKey(f.id, o.id)]?.status === 'war'),
    ).length;
    const income = portsOwned * 240 - atWarCount * 360;
    const navyDelta = atWarCount > 0 ? -3 : 2;
    nextFactions[f.id] = {
      ...cur,
      treasury: clamp(cur.treasury + income, 800, 12000),
      navalStrength: clamp(cur.navalStrength + navyDelta, 30, 100),
    };
  }

  // Periodic diplomatic tension drift so peace can gradually cool into rivalry or warm into alliance.
  for (let i = 0; i < majors.length; i++) {
    const a = majors[i]!;
    for (let j = i + 1; j < majors.length; j++) {
      const b = majors[j]!;
      const key = relationKey(a.id, b.id);
      const rel = nextRelations[key];
      if (!rel || rel.status === 'war') continue;
      const driftRoll = randomInt(rng, -5, 5);
      rng = driftRoll.state;
      const nextScore = clamp(rel.score + driftRoll.value, -54, 100);
      nextRelations[key] = { ...rel, score: nextScore };
    }
  }

  // Pick 1 faction deterministically to execute its highest-scoring utility action this cycle.
  const pickIdx = randomInt(rng, 0, majors.length - 1);
  rng = pickIdx.state;
  const actingFaction = majors[pickIdx.value]!;
  const simState: GameState = {
    ...state,
    day: targetDay,
    worldEvents,
    npcFleets,
    diplomacy: {
      ...state.diplomacy,
      factions: nextFactions,
      relations: nextRelations,
      portOwners: nextPortOwners,
    },
  };
  const ranked = evaluateFactionUtility(simState, data, actingFaction.id);
  const chosen = ranked[0];

  const pushDecision = (
    kind: DiplomacyDecisionLog['kind'],
    text: string,
    extra?: { targetFactionId?: FactionId; portId?: PortId },
    tone: 'info' | 'gold' | 'warning' = 'info',
  ) => {
    newDecisions.push({
      id: nextDecisionId++,
      day: targetDay,
      factionId: actingFaction.id,
      ...(extra?.targetFactionId ? { targetFactionId: extra.targetFactionId } : {}),
      ...(extra?.portId ? { portId: extra.portId } : {}),
      kind,
      text,
    });
    const cur = nextFactions[actingFaction.id];
    if (cur) {
      nextFactions[actingFaction.id] = { ...cur, lastActionDay: targetDay, lastActionSummary: text };
    }
    rumors = [
      {
        id: nextRumorId++,
        day: targetDay,
        portId: extra?.portId ?? actingFaction.homePortId,
        kind: kind === 'war' || kind === 'blockade' || kind === 'capture' ? ('war' as const) : ('diplomacy' as const),
        title: `${actingFaction.shortName} 외교 동향`,
        text,
        ...(extra?.portId ? { targetPortId: extra.portId } : {}),
        tone,
      },
      ...rumors,
    ].slice(0, WORLD_CONSTANTS.MAX_RUMORS);
    logMessages.push({ text: `[외교] ${text}`, tone });
  };

  if (chosen) {
    const fState = nextFactions[actingFaction.id]!;
    if (chosen.kind === 'war' && chosen.targetFactionId) {
      const targetDef = data.factionsById.get(chosen.targetFactionId);
      if (targetDef) {
        nextRelations[relationKey(actingFaction.id, targetDef.id)] = {
          score: -75,
          status: 'war',
          sinceDay: targetDay,
        };
        const targetPort = data.portsById.get(targetDef.homePortId);
        if (targetPort && worldEvents.length < WORLD_CONSTANTS.MAX_ACTIVE_EVENTS) {
          worldEvents.push(
            createWarEvent(
              nextEventId++,
              targetPort.id,
              targetPort.name,
              actingFaction.shortName,
              targetDef.shortName,
              actingFaction.id,
              targetDay,
              18,
              data,
            ),
          );
        }
        pushDecision(
          'war',
          `${josa(actingFaction.name, '이', '가')} ${targetDef.name}에 선전포고했습니다!`,
          { targetFactionId: targetDef.id, ...(targetPort ? { portId: targetPort.id } : {}) },
          'warning',
        );
      }
    } else if (chosen.kind === 'peace' && chosen.targetFactionId) {
      const targetDef = data.factionsById.get(chosen.targetFactionId);
      if (targetDef) {
        nextRelations[relationKey(actingFaction.id, targetDef.id)] = {
          score: -10,
          status: 'peace',
          sinceDay: targetDay,
        };
        // Clear active war/blockade events between the two factions.
        worldEvents = worldEvents.filter((ev) => {
          if (ev.kind !== 'war' && ev.kind !== 'blockade') return true;
          const evPort = data.portsById.get(ev.portId);
          if (!evPort) return true;
          const evOwner = getPortOwnerId(
            { ...state.diplomacy, portOwners: nextPortOwners },
            data,
            evPort.id,
          );
          const betweenPair =
            (ev.sourceFactionId === actingFaction.id && evOwner === targetDef.id) ||
            (ev.sourceFactionId === targetDef.id && evOwner === actingFaction.id);
          return !betweenPair;
        });

        // Emergent conversion: unemployed NPC privateers become pirates!
        const updatedDiplomacy: DiplomacyState = {
          ...state.diplomacy,
          factions: nextFactions,
          relations: nextRelations,
        };
        const conv = convertPrivateersToPirates(
          npcFleets,
          actingFaction.id,
          targetDef.id,
          updatedDiplomacy,
          data,
          rng,
        );
        npcFleets = [...conv.fleets];
        rng = conv.rngState;
        privateersConvertedDelta += conv.convertedCount;

        pushDecision(
          'peace',
          conv.convertedCount > 0
            ? `${actingFaction.shortName}·${targetDef.shortName} 종전! 실직한 사략함대 ${conv.convertedCount}척이 해적으로 전향했습니다.`
            : `${actingFaction.shortName}·${targetDef.shortName} 간 평화 협정이 체결되었습니다.`,
          { targetFactionId: targetDef.id },
          conv.convertedCount > 0 ? 'warning' : 'gold',
        );
      }
    } else if (chosen.kind === 'capture' && chosen.targetPortId && chosen.targetFactionId) {
      const port = data.portsById.get(chosen.targetPortId);
      const targetDef = data.factionsById.get(chosen.targetFactionId);
      const curOwnerPorts = getFactionPorts(
        data,
        chosen.targetFactionId,
        { ...state.diplomacy, portOwners: nextPortOwners },
      ).filter((p) => !p.isFreePort && !p.isOutlawPort);
      if (port && targetDef && !port.isFreePort && !port.isOutlawPort && curOwnerPorts.length >= 2) {
        nextPortOwners[port.id] = actingFaction.id;
        worldEvents = worldEvents.filter((ev) => !(ev.kind === 'blockade' && ev.portId === port.id));
        nextFactions[actingFaction.id] = {
          ...fState,
          treasury: Math.max(800, fState.treasury - 620),
          navalStrength: clamp(fState.navalStrength - 5, 30, 100),
        };
        pushDecision(
          'capture',
          `${actingFaction.shortName} 함대가 봉쇄 끝에 ${port.name} 항구를 점령했습니다! (${targetDef.shortName} → ${actingFaction.shortName})`,
          { targetFactionId: chosen.targetFactionId, portId: port.id },
          'warning',
        );
      }
    } else if (chosen.kind === 'blockade' && chosen.targetPortId && chosen.targetFactionId) {
      const port = data.portsById.get(chosen.targetPortId);
      if (port && worldEvents.length < WORLD_CONSTANTS.MAX_ACTIVE_EVENTS) {
        worldEvents.push(
          createBlockadeEvent(
            nextEventId++,
            port.id,
            port.name,
            actingFaction.shortName,
            actingFaction.id,
            targetDay,
            12,
            data,
          ),
        );
        nextFactions[actingFaction.id] = {
          ...fState,
          treasury: Math.max(800, fState.treasury - 480),
        };
        pushDecision(
          'blockade',
          `${actingFaction.shortName} 함대가 ${port.name} 항구 봉쇄를 개시했습니다!`,
          { targetFactionId: chosen.targetFactionId, portId: port.id },
          'warning',
        );
      }
    } else if (chosen.kind === 'privateer' && chosen.targetFactionId) {
      const spawned = makePrivateerFleet(
        nextNpcFleetId++,
        actingFaction.id,
        actingFaction.shortName,
        data,
        rng,
      );
      rng = spawned.rngState;
      npcFleets.push(spawned.fleet);
      nextFactions[actingFaction.id] = {
        ...fState,
        treasury: Math.max(800, fState.treasury - 320),
        privateerCount: fState.privateerCount + 1,
      };
      const enemyName = data.factionsById.get(chosen.targetFactionId)?.shortName ?? '적국';
      pushDecision(
        'privateer',
        `${josa(actingFaction.shortName, '이', '가')} ${enemyName} 상선 공격용 사략 면허 함대를 파견했습니다.`,
        { targetFactionId: chosen.targetFactionId },
        'warning',
      );
    } else if (chosen.kind === 'pirate_hunt') {
      nextFactions[actingFaction.id] = {
        ...fState,
        treasury: Math.max(800, fState.treasury - 220),
        navalStrength: clamp(fState.navalStrength + 6, 30, 100),
      };
      // Real world effect: push back/weaken one roaming generic pirate fleet if present.
      const pirateIdx = npcFleets.findIndex((f) => f.kind === 'pirate');
      let huntDetail = '근해 해적 토벌 작전을 강화했습니다.';
      if (pirateIdx >= 0) {
        const target = npcFleets[pirateIdx]!;
        if (npcFleets.filter((f) => f.kind === 'pirate').length > WORLD_CONSTANTS.NPC_TARGET_PIRATES) {
          npcFleets.splice(pirateIdx, 1);
          huntDetail = `근해 소탕전으로 ${josa(target.name, '을', '를')} 격퇴했습니다.`;
        } else {
          npcFleets[pirateIdx] = {
            ...target,
            hull: Math.max(25, Math.round(target.hull * 0.78)),
            cooldownUntilDay: Math.max(target.cooldownUntilDay, targetDay + 3),
          };
          huntDetail = `근해 토벌로 ${josa(target.name, '을', '를')} 추적·압박했습니다.`;
        }
      }
      pushDecision(
        'pirate_hunt',
        `${actingFaction.shortName} 해군이 ${huntDetail}`,
        { portId: actingFaction.homePortId },
        'info',
      );
    } else if (chosen.kind === 'alliance' && chosen.targetFactionId) {
      const targetDef = data.factionsById.get(chosen.targetFactionId);
      if (targetDef) {
        nextRelations[relationKey(actingFaction.id, targetDef.id)] = {
          score: 72,
          status: 'alliance',
          sinceDay: targetDay,
        };
        pushDecision(
          'alliance',
          `${josa(actingFaction.shortName, '과', '와')} ${josa(targetDef.shortName, '이', '가')} 동맹을 맺었습니다.`,
          { targetFactionId: targetDef.id },
          'gold',
        );
      }
    } else {
      nextFactions[actingFaction.id] = {
        ...fState,
        treasury: clamp(fState.treasury + 350, 800, 12000),
        navalStrength: clamp(fState.navalStrength + 4, 30, 100),
      };
    }
  }

  // Keep privateerCount synced to actual live NPC fleets.
  for (const f of majors) {
    const cur = nextFactions[f.id];
    if (!cur) continue;
    nextFactions[f.id] = {
      ...cur,
      privateerCount: npcFleets.filter((n) => n.kind === 'privateer' && n.factionId === f.id).length,
    };
  }

  const nextDiplomacy: DiplomacyState = {
    ...state.diplomacy,
    factions: nextFactions,
    relations: nextRelations,
    portOwners: nextPortOwners,
    lastMacroAiDay: targetDay,
    recentDecisions: [...newDecisions, ...state.diplomacy.recentDecisions].slice(0, 16),
    nextDecisionId,
  };

  return {
    diplomacy: nextDiplomacy,
    worldEvents,
    rumors,
    npcFleets,
    nextEventId,
    nextRumorId,
    nextNpcFleetId,
    rngState: rng,
    privateersConvertedDelta,
    logMessages,
  };
}
