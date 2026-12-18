import { distance } from '../geometry.ts';
import { randomInt } from '../rng.ts';
import { WORLD_CONSTANTS } from '../types.ts';
import type {
  NpcFleetId,
  NpcFleetKind,
  NpcFleetState,
  ShipId,
  StaticGameData,
  WaypointId,
  WaypointNode,
} from '../types.ts';

interface NamedPirateBlueprint {
  readonly name: string;
  readonly captainName: string;
  readonly shipId: ShipId;
  readonly ducats: number;
  readonly cannons: number;
  readonly crew: number;
  readonly cargo: Readonly<Record<string, number>>;
}

const NAMED_PIRATES: readonly NamedPirateBlueprint[] = [
  {
    name: '붉은 수염 함대',
    captainName: '바르바로사',
    shipId: 'brigantine' as ShipId,
    ducats: 1350,
    cannons: 12,
    crew: 24,
    cargo: { spices: 6, silk: 6 },
  },
  {
    name: '검은 파도단',
    captainName: '드라구트',
    shipId: 'carrack' as ShipId,
    ducats: 1680,
    cannons: 15,
    crew: 28,
    cargo: { silk: 8, glass: 6 },
  },
  {
    name: '초승달 약탈단',
    captainName: '무라트 레이스',
    shipId: 'brigantine' as ShipId,
    ducats: 1220,
    cannons: 11,
    crew: 22,
    cargo: { spices: 5, wine: 8 },
  },
];

const MERCHANT_NAMES = [
  '베네치아 상단선',
  '제노바 교역선',
  '리스본 원양상선',
  '아드리아 곡물선',
  '알렉산드리아 향료선',
  '마르세유 포도주선',
];

const MERCHANT_CAPTAINS = ['마르코', '피에트로', '안토니오', '하산', '디에고', '루카'];
const PIRATE_NAMES = ['바다 까마귀', '해골 돛배', '검은 매', '안개 습격선', '지중해 무법선'];
const PIRATE_CAPTAINS = ['칼리드', '바르톨로메', '가스파르', '오마르', '비토'];

function buildAdjacency(data: StaticGameData): Map<WaypointId, WaypointId[]> {
  const adj = new Map<WaypointId, WaypointId[]>();
  for (const n of data.waypoints.nodes) adj.set(n.id, []);
  for (const e of data.waypoints.edges) {
    adj.get(e.from)?.push(e.to);
    adj.get(e.to)?.push(e.from);
  }
  return adj;
}

function getNodeMap(data: StaticGameData): Map<WaypointId, WaypointNode> {
  return new Map(data.waypoints.nodes.map((n) => [n.id, n]));
}

function spawnSingleFleet(
  kind: NpcFleetKind,
  idNum: number,
  data: StaticGameData,
  adj: Map<WaypointId, WaypointId[]>,
  rngState: number,
  avoidX?: number,
  avoidY?: number,
): { readonly fleet: NpcFleetState; readonly rngState: number } {
  let rng = rngState;
  const nodes = data.waypoints.nodes;
  // Prefer open-sea nodes so fleets don't spawn directly on top of a starting harbor.
  const openNodes = nodes.filter((n) => {
    if (n.portId) return false;
    if (avoidX !== undefined && avoidY !== undefined) {
      return distance(n.x, n.y, avoidX, avoidY) >= 180;
    }
    return true;
  });
  const pool = openNodes.length > 0 ? openNodes : nodes;
  const nodeRoll = randomInt(rng, 0, Math.max(0, pool.length - 1));
  rng = nodeRoll.state;
  const startNode = pool[nodeRoll.value] ?? nodes[0]!;
  const neighbors = adj.get(startNode.id) ?? [];
  const targetRoll = randomInt(rng, 0, Math.max(0, neighbors.length - 1));
  rng = targetRoll.state;
  const targetId = neighbors[targetRoll.value] ?? startNode.id;
  const targetNode = nodes.find((n) => n.id === targetId) ?? startNode;
  const headingRad = Math.atan2(targetNode.y - startNode.y, targetNode.x - startNode.x);

  const id = `npc_${idNum}` as NpcFleetId;

  if (kind === 'named_pirate') {
    const bpRoll = randomInt(rng, 0, NAMED_PIRATES.length - 1);
    rng = bpRoll.state;
    const bp = NAMED_PIRATES[bpRoll.value] ?? NAMED_PIRATES[0]!;
    const shipDef = data.shipsById.get(bp.shipId) ?? data.ships[0]!;
    return {
      rngState: rng,
      fleet: {
        id,
        kind,
        name: bp.name,
        captainName: bp.captainName,
        shipId: shipDef.id,
        currentNodeId: startNode.id,
        targetNodeId: targetNode.id,
        progress: 0,
        x: startNode.x,
        y: startNode.y,
        headingRad,
        hull: shipDef.maxHull,
        maxHull: shipDef.maxHull,
        crew: Math.min(shipDef.maxCrew, bp.crew),
        cannons: bp.cannons,
        speed: Math.round(shipDef.speed * 0.44),
        ducats: bp.ducats,
        cargo: { ...bp.cargo },
        cooldownUntilDay: 0,
      },
    };
  }

  if (kind === 'pirate') {
    const nameRoll = randomInt(rng, 0, PIRATE_NAMES.length - 1);
    rng = nameRoll.state;
    const capRoll = randomInt(rng, 0, PIRATE_CAPTAINS.length - 1);
    rng = capRoll.state;
    const isMedium = idNum % 2 === 0;
    const shipId = (isMedium ? 'cog' : 'caravel') as ShipId;
    const shipDef = data.shipsById.get(shipId) ?? data.ships[0]!;
    const ducatsRoll = randomInt(rng, 320, 640);
    rng = ducatsRoll.state;
    return {
      rngState: rng,
      fleet: {
        id,
        kind,
        name: PIRATE_NAMES[nameRoll.value] ?? '해적선',
        captainName: PIRATE_CAPTAINS[capRoll.value] ?? '무법자',
        shipId: shipDef.id,
        currentNodeId: startNode.id,
        targetNodeId: targetNode.id,
        progress: 0,
        x: startNode.x,
        y: startNode.y,
        headingRad,
        hull: Math.round(shipDef.maxHull * 0.85),
        maxHull: Math.round(shipDef.maxHull * 0.85),
        crew: isMedium ? 14 : 10,
        cannons: isMedium ? 6 : 4,
        speed: Math.round(shipDef.speed * 0.42),
        ducats: ducatsRoll.value,
        cargo: isMedium ? { olive_oil: 6, wine: 4 } : { salt: 8, grain: 6 },
        cooldownUntilDay: 0,
      },
    };
  }

  // Merchant vessel
  const nameRoll = randomInt(rng, 0, MERCHANT_NAMES.length - 1);
  rng = nameRoll.state;
  const capRoll = randomInt(rng, 0, MERCHANT_CAPTAINS.length - 1);
  rng = capRoll.state;
  const useCog = idNum % 3 !== 0;
  const shipId = (useCog ? 'cog' : 'caravel') as ShipId;
  const shipDef = data.shipsById.get(shipId) ?? data.ships[0]!;
  const goodRoll = randomInt(rng, 0, Math.max(0, data.goods.length - 1));
  rng = goodRoll.state;
  const primaryGood = data.goods[goodRoll.value]?.id ?? 'olive_oil';
  const ducatsRoll = randomInt(rng, 420, 920);
  rng = ducatsRoll.state;
  return {
    rngState: rng,
    fleet: {
      id,
      kind: 'merchant',
      name: MERCHANT_NAMES[nameRoll.value] ?? '지중해 상선',
      captainName: MERCHANT_CAPTAINS[capRoll.value] ?? '상인 선장',
      shipId: shipDef.id,
      currentNodeId: startNode.id,
      targetNodeId: targetNode.id,
      progress: 0,
      x: startNode.x,
      y: startNode.y,
      headingRad,
      hull: Math.round(shipDef.maxHull * 0.82),
      maxHull: Math.round(shipDef.maxHull * 0.82),
      crew: useCog ? 12 : 9,
      cannons: useCog ? 4 : 3,
      speed: Math.round(shipDef.speed * 0.38),
      ducats: ducatsRoll.value,
      cargo: { [primaryGood]: useCog ? 12 : 8 },
      cooldownUntilDay: 0,
    },
  };
}

export function createInitialNpcFleets(
  data: StaticGameData,
  rngState: number,
  avoidX?: number,
  avoidY?: number,
): { readonly npcFleets: readonly NpcFleetState[]; readonly nextNpcFleetId: number; readonly rngState: number } {
  const adj = buildAdjacency(data);
  let rng = rngState;
  let nextId = 1;
  const fleets: NpcFleetState[] = [];

  const counts: readonly { readonly kind: NpcFleetKind; readonly count: number }[] = [
    { kind: 'merchant', count: WORLD_CONSTANTS.NPC_TARGET_MERCHANTS },
    { kind: 'pirate', count: WORLD_CONSTANTS.NPC_TARGET_PIRATES },
    { kind: 'named_pirate', count: WORLD_CONSTANTS.NPC_TARGET_NAMED_PIRATES },
  ];

  for (const entry of counts) {
    for (let i = 0; i < entry.count; i++) {
      const res = spawnSingleFleet(entry.kind, nextId++, data, adj, rng, avoidX, avoidY);
      rng = res.rngState;
      fleets.push(res.fleet);
    }
  }

  return { npcFleets: fleets, nextNpcFleetId: nextId, rngState: rng };
}

/**
 * Advances all NPC fleets along the maritime waypoint graph (abstract micro-layer navigation).
 * Guarantees fleets never cross land polygons.
 */
export function advanceNpcFleets(
  fleets: readonly NpcFleetState[],
  data: StaticGameData,
  dtSeconds: number,
  rngState: number,
): { readonly npcFleets: readonly NpcFleetState[]; readonly rngState: number } {
  if (dtSeconds <= 0 || fleets.length === 0) {
    return { npcFleets: fleets, rngState };
  }

  const adj = buildAdjacency(data);
  const nodeMap = getNodeMap(data);
  let rng = rngState;

  const updated = fleets.map((fleet) => {
    const fromNode = nodeMap.get(fleet.currentNodeId);
    const toNode = nodeMap.get(fleet.targetNodeId);
    if (!fromNode || !toNode) return fleet;

    const segLen = Math.max(1, distance(fromNode.x, fromNode.y, toNode.x, toNode.y));
    let nextProgress = fleet.progress + (fleet.speed * dtSeconds) / segLen;
    let curId = fleet.currentNodeId;
    let tgtId = fleet.targetNodeId;
    let prevId = curId;

    if (nextProgress >= 1) {
      prevId = curId;
      curId = tgtId;
      nextProgress = 0;
      const neighbors = adj.get(curId) ?? [];
      const nonBack = neighbors.filter((nid) => nid !== prevId);
      const candidates = nonBack.length > 0 ? nonBack : neighbors;
      if (candidates.length > 0) {
        const pick = randomInt(rng, 0, candidates.length - 1);
        rng = pick.state;
        tgtId = candidates[pick.value] ?? curId;
      }
    }

    const a = nodeMap.get(curId) ?? fromNode;
    const b = nodeMap.get(tgtId) ?? toNode;
    const x = a.x + (b.x - a.x) * nextProgress;
    const y = a.y + (b.y - a.y) * nextProgress;
    const headingRad = Math.atan2(b.y - a.y, b.x - a.x);

    return {
      ...fleet,
      currentNodeId: curId,
      targetNodeId: tgtId,
      progress: nextProgress,
      x,
      y,
      headingRad,
    };
  });

  return { npcFleets: updated, rngState: rng };
}

export function respawnNpcFleetsIfNeeded(
  fleets: readonly NpcFleetState[],
  nextNpcFleetId: number,
  data: StaticGameData,
  rngState: number,
  playerX: number,
  playerY: number,
): { readonly npcFleets: readonly NpcFleetState[]; readonly nextNpcFleetId: number; readonly rngState: number } {
  const merchants = fleets.filter((f) => f.kind === 'merchant').length;
  const pirates = fleets.filter((f) => f.kind === 'pirate').length;
  const named = fleets.filter((f) => f.kind === 'named_pirate').length;

  let rng = rngState;
  let nextId = nextNpcFleetId;
  const next = [...fleets];
  const adj = buildAdjacency(data);

  const tryAdd = (kind: NpcFleetKind, deficit: number) => {
    for (let i = 0; i < deficit; i++) {
      const res = spawnSingleFleet(kind, nextId++, data, adj, rng, playerX, playerY);
      rng = res.rngState;
      next.push(res.fleet);
    }
  };

  if (merchants < WORLD_CONSTANTS.NPC_TARGET_MERCHANTS) {
    tryAdd('merchant', WORLD_CONSTANTS.NPC_TARGET_MERCHANTS - merchants);
  }
  if (pirates < WORLD_CONSTANTS.NPC_TARGET_PIRATES) {
    tryAdd('pirate', WORLD_CONSTANTS.NPC_TARGET_PIRATES - pirates);
  }
  if (named < WORLD_CONSTANTS.NPC_TARGET_NAMED_PIRATES) {
    tryAdd('named_pirate', WORLD_CONSTANTS.NPC_TARGET_NAMED_PIRATES - named);
  }

  return { npcFleets: next, nextNpcFleetId: nextId, rngState: rng };
}

export function getVisibleNpcFleets(
  fleets: readonly NpcFleetState[],
  playerX: number,
  playerY: number,
  visionRadius: number = WORLD_CONSTANTS.NPC_VISION_RADIUS,
): readonly NpcFleetState[] {
  return fleets.filter((f) => distance(playerX, playerY, f.x, f.y) <= visionRadius);
}

/**
 * Detects an active hostile pirate encounter within trigger radius.
 * Merchants do not ambush the player automatically (player clicks them to attack).
 */
export function findHostileEncounter(
  fleets: readonly NpcFleetState[],
  playerX: number,
  playerY: number,
  currentDay: number,
  radius: number = WORLD_CONSTANTS.NPC_ENCOUNTER_RADIUS,
): NpcFleetState | null {
  for (const f of fleets) {
    if (f.kind === 'merchant') continue;
    if (currentDay < f.cooldownUntilDay) continue;
    if (distance(playerX, playerY, f.x, f.y) <= radius) {
      return f;
    }
  }
  return null;
}

export function setNpcFleetCooldown(
  fleets: readonly NpcFleetState[],
  fleetId: NpcFleetId,
  untilDay: number,
): readonly NpcFleetState[] {
  return fleets.map((f) => (f.id === fleetId ? { ...f, cooldownUntilDay: untilDay } : f));
}

export function removeNpcFleet(
  fleets: readonly NpcFleetState[],
  fleetId: NpcFleetId,
): readonly NpcFleetState[] {
  return fleets.filter((f) => f.id !== fleetId);
}
