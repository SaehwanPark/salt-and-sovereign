import { err, ok } from '../types.ts';
import type {
  FactionDef,
  FactionId,
  GoodCategory,
  GoodDef,
  GoodId,
  LandPolygon,
  OfficerBonuses,
  OfficerDef,
  OfficerId,
  OfficerRole,
  Point2D,
  PortDef,
  PortId,
  PortLabelPlacement,
  PortMarketConfig,
  RegionDef,
  RegionId,
  RegionMapLabel,
  Result,
  ShipDef,
  ShipId,
  StaticGameData,
  WaypointEdge,
  WaypointGraph,
  WaypointId,
  WaypointNode,
  WorldGeometry,
} from '../types.ts';
import { distance, isPointOnLand, isShipBlocked } from '../geometry.ts';
import { WORLD_CONSTANTS } from '../types.ts';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isPositiveNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

function isNonNegativeNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

const VALID_CATEGORIES = new Set<string>([
  'staple',
  'material',
  'specialty',
  'artisan',
  'luxury',
]);

function parseGood(raw: unknown, index: number): Result<GoodDef, string> {
  if (!isRecord(raw)) return err(`goods[${index}] must be an object`);
  if (!isNonEmptyString(raw.id)) return err(`goods[${index}].id is invalid`);
  if (!isNonEmptyString(raw.name)) return err(`goods[${index}].name is invalid`);
  if (!isNonEmptyString(raw.englishName)) return err(`goods[${index}].englishName is invalid`);
  if (typeof raw.category !== 'string' || !VALID_CATEGORIES.has(raw.category)) {
    return err(`goods[${index}].category is invalid`);
  }
  if (!isPositiveNumber(raw.basePrice)) return err(`goods[${index}].basePrice must be > 0`);
  if (!isPositiveNumber(raw.unitWeight)) return err(`goods[${index}].unitWeight must be > 0`);
  if (!isNonEmptyString(raw.icon)) return err(`goods[${index}].icon is invalid`);
  if (typeof raw.description !== 'string') return err(`goods[${index}].description is invalid`);

  return ok({
    id: raw.id as GoodId,
    name: raw.name,
    englishName: raw.englishName,
    category: raw.category as GoodCategory,
    basePrice: raw.basePrice,
    unitWeight: raw.unitWeight,
    icon: raw.icon,
    description: raw.description,
  });
}

function parseShip(raw: unknown, index: number): Result<ShipDef, string> {
  if (!isRecord(raw)) return err(`ships[${index}] must be an object`);
  if (!isNonEmptyString(raw.id)) return err(`ships[${index}].id is invalid`);
  if (!isNonEmptyString(raw.name)) return err(`ships[${index}].name is invalid`);
  if (!isNonEmptyString(raw.englishName)) return err(`ships[${index}].englishName is invalid`);
  if (!isPositiveNumber(raw.tier)) return err(`ships[${index}].tier must be > 0`);
  if (!isPositiveNumber(raw.price)) return err(`ships[${index}].price must be > 0`);
  if (!isPositiveNumber(raw.maxCargo)) return err(`ships[${index}].maxCargo must be > 0`);
  if (!isPositiveNumber(raw.maxHull)) return err(`ships[${index}].maxHull must be > 0`);
  if (!isPositiveNumber(raw.speed)) return err(`ships[${index}].speed must be > 0`);
  if (!isPositiveNumber(raw.windEfficiency)) return err(`ships[${index}].windEfficiency must be > 0`);
  if (!isPositiveNumber(raw.minCrew)) return err(`ships[${index}].minCrew must be > 0`);
  if (!isPositiveNumber(raw.maxCrew) || raw.maxCrew < raw.minCrew) {
    return err(`ships[${index}].maxCrew must be >= minCrew`);
  }
  const baseCannons = raw.baseCannons === undefined ? 4 : raw.baseCannons;
  if (!isPositiveNumber(baseCannons)) return err(`ships[${index}].baseCannons must be > 0`);
  const cabinSlots = raw.cabinSlots === undefined ? 6 : raw.cabinSlots;
  if (!isPositiveNumber(cabinSlots)) return err(`ships[${index}].cabinSlots must be > 0`);
  if (!isPositiveNumber(raw.foodPerDay)) return err(`ships[${index}].foodPerDay must be > 0`);
  if (!isPositiveNumber(raw.repairCostPerHull)) {
    return err(`ships[${index}].repairCostPerHull must be > 0`);
  }
  if (typeof raw.description !== 'string') return err(`ships[${index}].description is invalid`);

  return ok({
    id: raw.id as ShipId,
    name: raw.name,
    englishName: raw.englishName,
    tier: raw.tier,
    price: raw.price,
    maxCargo: raw.maxCargo,
    maxHull: raw.maxHull,
    speed: raw.speed,
    windEfficiency: raw.windEfficiency,
    minCrew: raw.minCrew,
    maxCrew: raw.maxCrew,
    baseCannons,
    cabinSlots,
    foodPerDay: raw.foodPerDay,
    repairCostPerHull: raw.repairCostPerHull,
    description: raw.description,
  });
}

const VALID_LABEL_PLACEMENTS = new Set<string>(['top', 'bottom', 'left', 'right']);

function parseRegion(raw: unknown, index: number): Result<RegionDef, string> {
  if (!isRecord(raw)) return err(`regions[${index}] must be an object`);
  if (!isNonEmptyString(raw.id)) return err(`regions[${index}].id is invalid`);
  if (!isNonEmptyString(raw.name)) return err(`regions[${index}].name is invalid`);
  if (!isNonEmptyString(raw.englishName)) return err(`regions[${index}].englishName is invalid`);
  if (typeof raw.description !== 'string') return err(`regions[${index}].description is invalid`);
  if (typeof raw.unlocked !== 'boolean') return err(`regions[${index}].unlocked must be boolean`);
  if (!isRecord(raw.bounds)) return err(`regions[${index}].bounds must be an object`);
  const { xMin, yMin, xMax, yMax } = raw.bounds;
  if (
    typeof xMin !== 'number' ||
    typeof yMin !== 'number' ||
    typeof xMax !== 'number' ||
    typeof yMax !== 'number' ||
    xMax <= xMin ||
    yMax <= yMin
  ) {
    return err(`regions[${index}].bounds are invalid`);
  }
  if (typeof raw.defaultWindAngleRad !== 'number' || !Number.isFinite(raw.defaultWindAngleRad)) {
    return err(`regions[${index}].defaultWindAngleRad is invalid`);
  }
  if (!isPositiveNumber(raw.defaultWindStrength)) {
    return err(`regions[${index}].defaultWindStrength must be > 0`);
  }
  const mapLabels: RegionMapLabel[] = [];
  if (raw.mapLabels !== undefined) {
    if (!Array.isArray(raw.mapLabels)) {
      return err(`regions[${index}].mapLabels must be an array`);
    }
    for (let i = 0; i < raw.mapLabels.length; i++) {
      const lbl = raw.mapLabels[i];
      if (
        !isRecord(lbl) ||
        !isNonEmptyString(lbl.text) ||
        typeof lbl.x !== 'number' ||
        typeof lbl.y !== 'number' ||
        (lbl.kind !== 'land' && lbl.kind !== 'sea')
      ) {
        return err(`regions[${index}].mapLabels[${i}] is invalid`);
      }
      mapLabels.push({
        text: lbl.text,
        x: lbl.x,
        y: lbl.y,
        kind: lbl.kind,
        ...(isPositiveNumber(lbl.size) ? { size: lbl.size } : {}),
      });
    }
  }
  return ok({
    id: raw.id as RegionId,
    name: raw.name,
    englishName: raw.englishName,
    description: raw.description,
    unlocked: raw.unlocked,
    bounds: { xMin, yMin, xMax, yMax },
    defaultWindAngleRad: raw.defaultWindAngleRad,
    defaultWindStrength: raw.defaultWindStrength,
    mapLabels,
  });
}

function parseFaction(raw: unknown, index: number): Result<FactionDef, string> {
  if (!isRecord(raw)) return err(`factions[${index}] must be an object`);
  if (!isNonEmptyString(raw.id)) return err(`factions[${index}].id is invalid`);
  if (!isNonEmptyString(raw.name)) return err(`factions[${index}].name is invalid`);
  if (!isNonEmptyString(raw.shortName)) return err(`factions[${index}].shortName is invalid`);
  if (!isNonEmptyString(raw.englishName)) return err(`factions[${index}].englishName is invalid`);
  if (!isNonEmptyString(raw.color)) return err(`factions[${index}].color is invalid`);
  if (!isNonEmptyString(raw.crestSymbol)) return err(`factions[${index}].crestSymbol is invalid`);
  if (typeof raw.isMajor !== 'boolean') return err(`factions[${index}].isMajor must be boolean`);
  if (!isNonEmptyString(raw.homePortId)) return err(`factions[${index}].homePortId is invalid`);
  if (typeof raw.description !== 'string') return err(`factions[${index}].description is invalid`);
  if (!isNonNegativeNumber(raw.initialTreasury)) {
    return err(`factions[${index}].initialTreasury must be >= 0`);
  }
  if (!isNonNegativeNumber(raw.initialNavalStrength)) {
    return err(`factions[${index}].initialNavalStrength must be >= 0`);
  }
  const initialRelations: Record<string, number> = {};
  if (isRecord(raw.initialRelations)) {
    for (const [key, val] of Object.entries(raw.initialRelations)) {
      if (typeof val === 'number' && Number.isFinite(val)) {
        initialRelations[key] = Math.max(-100, Math.min(100, Math.round(val)));
      }
    }
  }
  return ok({
    id: raw.id as FactionId,
    name: raw.name,
    shortName: raw.shortName,
    englishName: raw.englishName,
    color: raw.color,
    crestSymbol: raw.crestSymbol,
    isMajor: raw.isMajor,
    homePortId: raw.homePortId as PortId,
    description: raw.description,
    initialTreasury: raw.initialTreasury,
    initialNavalStrength: raw.initialNavalStrength,
    initialRelations,
  });
}

function parsePort(
  raw: unknown,
  index: number,
  shipIds: ReadonlySet<string>,
  goodIds: ReadonlySet<string>,
  regionIds: ReadonlySet<string>,
  factionIds: ReadonlySet<string>,
): Result<PortDef, string> {
  if (!isRecord(raw)) return err(`ports[${index}] must be an object`);
  if (!isNonEmptyString(raw.id)) return err(`ports[${index}].id is invalid`);
  if (!isNonEmptyString(raw.name)) return err(`ports[${index}].name is invalid`);
  if (!isNonEmptyString(raw.englishName)) return err(`ports[${index}].englishName is invalid`);
  if (!isNonEmptyString(raw.regionId)) return err(`ports[${index}].regionId is invalid`);
  if (regionIds.size > 0 && !regionIds.has(raw.regionId)) {
    return err(`ports[${index}].regionId references unknown regionId: ${raw.regionId}`);
  }
  const rawFactionId = typeof raw.factionId === 'string' && raw.factionId.trim().length > 0
    ? raw.factionId
    : 'free';
  if (factionIds.size > 0 && !factionIds.has(rawFactionId)) {
    return err(`ports[${index}].factionId references unknown factionId: ${rawFactionId}`);
  }
  const isFreePort = typeof raw.isFreePort === 'boolean' ? raw.isFreePort : false;
  const isOutlawPort = typeof raw.isOutlawPort === 'boolean' ? raw.isOutlawPort : false;
  let labelPlacement: PortLabelPlacement | undefined;
  if (raw.labelPlacement !== undefined) {
    if (typeof raw.labelPlacement !== 'string' || !VALID_LABEL_PLACEMENTS.has(raw.labelPlacement)) {
      return err(`ports[${index}].labelPlacement is invalid`);
    }
    labelPlacement = raw.labelPlacement as PortLabelPlacement;
  }
  if (!isNonEmptyString(raw.culture)) return err(`ports[${index}].culture is invalid`);
  if (!isNonNegativeNumber(raw.x) || !isNonNegativeNumber(raw.y)) {
    return err(`ports[${index}] coordinates must be non-negative`);
  }
  if (typeof raw.description !== 'string') return err(`ports[${index}].description is invalid`);
  if (!Array.isArray(raw.availableShips) || raw.availableShips.length === 0) {
    return err(`ports[${index}].availableShips must be a non-empty array`);
  }
  const availableShips: ShipId[] = [];
  for (const s of raw.availableShips) {
    if (typeof s !== 'string' || !shipIds.has(s)) {
      return err(`ports[${index}].availableShips references unknown shipId: ${String(s)}`);
    }
    availableShips.push(s as ShipId);
  }
  if (!isRecord(raw.market)) return err(`ports[${index}].market must be an object`);
  const market: Record<string, PortMarketConfig> = {};
  for (const goodId of goodIds) {
    const entry = raw.market[goodId];
    if (!isRecord(entry)) {
      return err(`ports[${index}].market missing entry for goodId: ${goodId}`);
    }
    if (!isPositiveNumber(entry.priceMultiplier)) {
      return err(`ports[${index}].market.${goodId}.priceMultiplier must be > 0`);
    }
    if (!isPositiveNumber(entry.targetStock)) {
      return err(`ports[${index}].market.${goodId}.targetStock must be > 0`);
    }
    if (typeof entry.isOrigin !== 'boolean') {
      return err(`ports[${index}].market.${goodId}.isOrigin must be boolean`);
    }
    market[goodId] = {
      priceMultiplier: entry.priceMultiplier,
      targetStock: entry.targetStock,
      isOrigin: entry.isOrigin,
    };
  }
  for (const key of Object.keys(raw.market)) {
    if (!goodIds.has(key)) {
      return err(`ports[${index}].market has unknown goodId: ${key}`);
    }
  }

  return ok({
    id: raw.id as PortId,
    name: raw.name,
    englishName: raw.englishName,
    regionId: raw.regionId as RegionId,
    factionId: rawFactionId as FactionId,
    isFreePort,
    isOutlawPort,
    culture: raw.culture,
    x: raw.x,
    y: raw.y,
    ...(labelPlacement !== undefined ? { labelPlacement } : {}),
    description: raw.description,
    availableShips,
    market,
  });
}

function parseGeometry(raw: unknown): Result<WorldGeometry, string> {
  if (!isRecord(raw)) return err('worldGeometry must be an object');
  if (!isPositiveNumber(raw.worldWidth) || !isPositiveNumber(raw.worldHeight)) {
    return err('worldGeometry dimensions must be positive');
  }
  if (!isRecord(raw.projection)) return err('worldGeometry.projection must be an object');
  const { lonMin, lonMax, latMin, latMax } = raw.projection;
  if (
    typeof lonMin !== 'number' ||
    typeof lonMax !== 'number' ||
    typeof latMin !== 'number' ||
    typeof latMax !== 'number' ||
    lonMax <= lonMin ||
    latMax <= latMin
  ) {
    return err('worldGeometry.projection bounds are invalid');
  }
  if (!Array.isArray(raw.landPolygons) || raw.landPolygons.length === 0) {
    return err('worldGeometry.landPolygons must be a non-empty array');
  }
  const landPolygons: LandPolygon[] = [];
  for (let i = 0; i < raw.landPolygons.length; i++) {
    const poly = raw.landPolygons[i];
    if (!isRecord(poly) || !isNonEmptyString(poly.name) || !Array.isArray(poly.points)) {
      return err(`worldGeometry.landPolygons[${i}] is invalid`);
    }
    const pts: Point2D[] = [];
    for (const pt of poly.points) {
      if (
        !Array.isArray(pt) ||
        pt.length !== 2 ||
        typeof pt[0] !== 'number' ||
        typeof pt[1] !== 'number'
      ) {
        return err(`worldGeometry.landPolygons[${i}] has invalid point`);
      }
      pts.push([pt[0], pt[1]]);
    }
    if (pts.length < 3) {
      return err(`worldGeometry.landPolygons[${i}] needs at least 3 points`);
    }
    landPolygons.push({ name: poly.name, points: pts });
  }
  return ok({
    worldWidth: raw.worldWidth,
    worldHeight: raw.worldHeight,
    projection: { lonMin, lonMax, latMin, latMax },
    landPolygons,
  });
}

function parseWaypoints(
  raw: unknown,
  portIds: ReadonlySet<string>,
  geometry: WorldGeometry,
): Result<WaypointGraph, string> {
  if (!isRecord(raw)) return err('waypoints must be an object');
  if (!Array.isArray(raw.nodes) || !Array.isArray(raw.edges)) {
    return err('waypoints.nodes and edges must be arrays');
  }
  const nodes: WaypointNode[] = [];
  const nodeIds = new Set<string>();
  const linkedPortIds = new Set<string>();

  for (let i = 0; i < raw.nodes.length; i++) {
    const n = raw.nodes[i];
    if (!isRecord(n) || !isNonEmptyString(n.id)) {
      return err(`waypoints.nodes[${i}] is invalid`);
    }
    if (nodeIds.has(n.id)) {
      return err(`Duplicate waypoint node id: ${n.id}`);
    }
    if (!isNonNegativeNumber(n.x) || !isNonNegativeNumber(n.y)) {
      return err(`waypoints.nodes[${i}] has invalid coordinates`);
    }
    if (isPointOnLand(n.x, n.y, geometry)) {
      return err(`Waypoint node ${n.id} sits on land at (${n.x}, ${n.y})`);
    }
    let portId: PortId | undefined;
    if (n.portId !== undefined) {
      if (typeof n.portId !== 'string' || !portIds.has(n.portId)) {
        return err(`Waypoint node ${n.id} references unknown portId: ${String(n.portId)}`);
      }
      portId = n.portId as PortId;
      linkedPortIds.add(n.portId);
    }
    nodeIds.add(n.id);
    const node: WaypointNode =
      portId !== undefined
        ? { id: n.id as WaypointId, x: n.x, y: n.y, portId }
        : { id: n.id as WaypointId, x: n.x, y: n.y };
    nodes.push(node);
  }

  for (const pid of portIds) {
    if (!linkedPortIds.has(pid)) {
      return err(`Port ${pid} is not linked to any waypoint node`);
    }
  }

  const edges: WaypointEdge[] = [];
  const adjacency = new Map<string, string[]>();
  for (const id of nodeIds) adjacency.set(id, []);

  const nodesById = new Map(nodes.map((n) => [n.id, n]));
  for (let i = 0; i < raw.edges.length; i++) {
    const e = raw.edges[i];
    if (!isRecord(e) || typeof e.from !== 'string' || typeof e.to !== 'string') {
      return err(`waypoints.edges[${i}] is invalid`);
    }
    if (!nodeIds.has(e.from) || !nodeIds.has(e.to)) {
      return err(`waypoints.edges[${i}] references unknown node: ${e.from} -> ${e.to}`);
    }
    const a = nodesById.get(e.from as WaypointId);
    const b = nodesById.get(e.to as WaypointId);
    if (a && b) {
      const segLen = distance(a.x, a.y, b.x, b.y);
      const steps = Math.max(1, Math.ceil(segLen / 4));
      for (let s = 1; s < steps; s++) {
        const t = s / steps;
        const sx = a.x + (b.x - a.x) * t;
        const sy = a.y + (b.y - a.y) * t;
        if (isShipBlocked(sx, sy, WORLD_CONSTANTS.SHIP_COLLISION_RADIUS, geometry)) {
          return err(
            `Waypoint edge ${e.from} -> ${e.to} crosses blocked land near (${Math.round(sx)}, ${Math.round(sy)})`,
          );
        }
      }
    }
    edges.push({ from: e.from as WaypointId, to: e.to as WaypointId });
    adjacency.get(e.from)?.push(e.to);
    adjacency.get(e.to)?.push(e.from);
  }

  // BFS connectivity check across the entire maritime graph.
  const firstNode = nodes[0];
  if (firstNode) {
    const visited = new Set<string>([firstNode.id]);
    const queue: string[] = [firstNode.id];
    while (queue.length > 0) {
      const current = queue.shift();
      if (!current) continue;
      for (const neighbor of adjacency.get(current) ?? []) {
        if (!visited.has(neighbor)) {
          visited.add(neighbor);
          queue.push(neighbor);
        }
      }
    }
    if (visited.size !== nodeIds.size) {
      const isolated = [...nodeIds].filter((id) => !visited.has(id));
      return err(`Waypoint graph is disconnected; unreachable nodes: ${isolated.join(', ')}`);
    }
  }

  return ok({ nodes, edges });
}

const VALID_OFFICER_ROLES = new Set<string>(['navigator', 'quartermaster', 'gunner', 'boatswain']);

function parseOfficer(
  raw: unknown,
  index: number,
  portIds: ReadonlySet<string>,
): Result<OfficerDef, string> {
  if (!isRecord(raw)) return err(`officers[${index}] must be an object`);
  if (!isNonEmptyString(raw.id)) return err(`officers[${index}].id is invalid`);
  if (!isNonEmptyString(raw.name)) return err(`officers[${index}].name is invalid`);
  if (!isNonEmptyString(raw.englishName)) return err(`officers[${index}].englishName is invalid`);
  if (typeof raw.role !== 'string' || !VALID_OFFICER_ROLES.has(raw.role)) {
    return err(`officers[${index}].role is invalid`);
  }
  if (!isNonEmptyString(raw.origin)) return err(`officers[${index}].origin is invalid`);
  if (typeof raw.isHistorical !== 'boolean') {
    return err(`officers[${index}].isHistorical must be boolean`);
  }
  if (!isPositiveNumber(raw.hireCost)) return err(`officers[${index}].hireCost must be > 0`);
  if (!Array.isArray(raw.preferredPortIds)) {
    return err(`officers[${index}].preferredPortIds must be an array`);
  }
  const preferredPortIds: PortId[] = [];
  for (const pid of raw.preferredPortIds) {
    if (typeof pid !== 'string' || !portIds.has(pid)) {
      return err(`officers[${index}].preferredPortIds references unknown portId: ${String(pid)}`);
    }
    preferredPortIds.push(pid as PortId);
  }
  if (!isNonEmptyString(raw.portraitInitials)) {
    return err(`officers[${index}].portraitInitials is invalid`);
  }
  if (!isNonEmptyString(raw.portraitTone)) {
    return err(`officers[${index}].portraitTone is invalid`);
  }
  if (typeof raw.description !== 'string') return err(`officers[${index}].description is invalid`);
  if (!isRecord(raw.bonuses)) return err(`officers[${index}].bonuses must be an object`);

  const b = raw.bonuses;
  const numOpt = (key: string): number | undefined => {
    const v = b[key];
    return typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : undefined;
  };
  const bonuses: OfficerBonuses = {
    ...(numOpt('speedPct') !== undefined ? { speedPct: numOpt('speedPct')! } : {}),
    ...(numOpt('windEffPct') !== undefined ? { windEffPct: numOpt('windEffPct')! } : {}),
    ...(numOpt('supplySavePct') !== undefined ? { supplySavePct: numOpt('supplySavePct')! } : {}),
    ...(numOpt('buyDiscountPct') !== undefined ? { buyDiscountPct: numOpt('buyDiscountPct')! } : {}),
    ...(numOpt('sellBonusPct') !== undefined ? { sellBonusPct: numOpt('sellBonusPct')! } : {}),
    ...(numOpt('cannonDamagePct') !== undefined ? { cannonDamagePct: numOpt('cannonDamagePct')! } : {}),
    ...(numOpt('boardingPowerPct') !== undefined ? { boardingPowerPct: numOpt('boardingPowerPct')! } : {}),
    ...(numOpt('fleeBonusPct') !== undefined ? { fleeBonusPct: numOpt('fleeBonusPct')! } : {}),
  };

  return ok({
    id: raw.id as OfficerId,
    name: raw.name,
    englishName: raw.englishName,
    role: raw.role as OfficerRole,
    origin: raw.origin,
    isHistorical: raw.isHistorical,
    hireCost: raw.hireCost,
    preferredPortIds,
    portraitInitials: raw.portraitInitials,
    portraitTone: raw.portraitTone,
    description: raw.description,
    bonuses,
  });
}

export function validateStaticGameData(input: {
  regions?: unknown;
  factions?: unknown;
  goods: unknown;
  ships: unknown;
  ports: unknown;
  officers?: unknown;
  waypoints: unknown;
  geometry: unknown;
}): Result<StaticGameData, string> {
  const factions: FactionDef[] = [];
  const factionsById = new Map<FactionId, FactionDef>();
  const factionIdStrings = new Set<string>();
  if (input.factions !== undefined) {
    if (!Array.isArray(input.factions) || input.factions.length === 0) {
      return err('factions must be a non-empty array when provided');
    }
    for (let i = 0; i < input.factions.length; i++) {
      const parsed = parseFaction(input.factions[i], i);
      if (!parsed.ok) return parsed;
      if (factionsById.has(parsed.value.id)) {
        return err(`Duplicate factionId: ${parsed.value.id}`);
      }
      factions.push(parsed.value);
      factionsById.set(parsed.value.id, parsed.value);
      factionIdStrings.add(parsed.value.id);
    }
    // Validate initialRelations foreign keys.
    for (const f of factions) {
      for (const targetId of Object.keys(f.initialRelations)) {
        if (!factionIdStrings.has(targetId)) {
          return err(`Faction ${f.id}.initialRelations references unknown factionId: ${targetId}`);
        }
      }
    }
  }
  const regions: RegionDef[] = [];
  const regionsById = new Map<RegionId, RegionDef>();
  const regionIdStrings = new Set<string>();
  if (input.regions !== undefined) {
    if (!Array.isArray(input.regions) || input.regions.length === 0) {
      return err('regions must be a non-empty array when provided');
    }
    for (let i = 0; i < input.regions.length; i++) {
      const parsed = parseRegion(input.regions[i], i);
      if (!parsed.ok) return parsed;
      if (regionsById.has(parsed.value.id)) {
        return err(`Duplicate regionId: ${parsed.value.id}`);
      }
      regions.push(parsed.value);
      regionsById.set(parsed.value.id, parsed.value);
      regionIdStrings.add(parsed.value.id);
    }
  }
  if (!Array.isArray(input.goods) || input.goods.length === 0) {
    return err('goods must be a non-empty array');
  }
  const goods: GoodDef[] = [];
  const goodsById = new Map<GoodId, GoodDef>();
  const goodIdStrings = new Set<string>();
  for (let i = 0; i < input.goods.length; i++) {
    const parsed = parseGood(input.goods[i], i);
    if (!parsed.ok) return parsed;
    if (goodsById.has(parsed.value.id)) {
      return err(`Duplicate goodId: ${parsed.value.id}`);
    }
    goods.push(parsed.value);
    goodsById.set(parsed.value.id, parsed.value);
    goodIdStrings.add(parsed.value.id);
  }

  if (!Array.isArray(input.ships) || input.ships.length === 0) {
    return err('ships must be a non-empty array');
  }
  const ships: ShipDef[] = [];
  const shipsById = new Map<ShipId, ShipDef>();
  const shipIdStrings = new Set<string>();
  for (let i = 0; i < input.ships.length; i++) {
    const parsed = parseShip(input.ships[i], i);
    if (!parsed.ok) return parsed;
    if (shipsById.has(parsed.value.id)) {
      return err(`Duplicate shipId: ${parsed.value.id}`);
    }
    ships.push(parsed.value);
    shipsById.set(parsed.value.id, parsed.value);
    shipIdStrings.add(parsed.value.id);
  }

  const geomResult = parseGeometry(input.geometry);
  if (!geomResult.ok) return geomResult;
  const geometry = geomResult.value;

  if (!Array.isArray(input.ports) || input.ports.length === 0) {
    return err('ports must be a non-empty array');
  }
  const ports: PortDef[] = [];
  const portsById = new Map<PortId, PortDef>();
  const portIdStrings = new Set<string>();
  for (let i = 0; i < input.ports.length; i++) {
    const parsed = parsePort(
      input.ports[i],
      i,
      shipIdStrings,
      goodIdStrings,
      regionIdStrings,
      factionIdStrings,
    );
    if (!parsed.ok) return parsed;
    if (portsById.has(parsed.value.id)) {
      return err(`Duplicate portId: ${parsed.value.id}`);
    }
    if (isPointOnLand(parsed.value.x, parsed.value.y, geometry)) {
      return err(`Port ${parsed.value.id} sits on land at (${parsed.value.x}, ${parsed.value.y})`);
    }
    ports.push(parsed.value);
    portsById.set(parsed.value.id, parsed.value);
    portIdStrings.add(parsed.value.id);
  }

  // Validate faction homePortId references and ensure at least 1 soft-lock escape harbor when factions exist.
  if (factions.length > 0) {
    for (const f of factions) {
      if (!portIdStrings.has(f.homePortId)) {
        return err(`Faction ${f.id}.homePortId references unknown portId: ${f.homePortId}`);
      }
    }
    if (!ports.some((p) => p.isFreePort || p.isOutlawPort)) {
      return err('At least one free or outlaw port is required to prevent diplomacy soft-lock.');
    }
  }

  const officers: OfficerDef[] = [];
  const officersById = new Map<OfficerId, OfficerDef>();
  if (input.officers !== undefined) {
    if (!Array.isArray(input.officers)) {
      return err('officers must be an array when provided');
    }
    for (let i = 0; i < input.officers.length; i++) {
      const parsed = parseOfficer(input.officers[i], i, portIdStrings);
      if (!parsed.ok) return parsed;
      if (officersById.has(parsed.value.id)) {
        return err(`Duplicate officerId: ${parsed.value.id}`);
      }
      officers.push(parsed.value);
      officersById.set(parsed.value.id, parsed.value);
    }
  }

  const wpResult = parseWaypoints(input.waypoints, portIdStrings, geometry);
  if (!wpResult.ok) return wpResult;

  return ok({
    regions,
    regionsById,
    factions,
    factionsById,
    goods,
    goodsById,
    ships,
    shipsById,
    ports,
    portsById,
    officers,
    officersById,
    waypoints: wpResult.value,
    geometry,
  });
}
