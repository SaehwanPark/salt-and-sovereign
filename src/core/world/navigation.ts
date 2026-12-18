import { distance, isPointOnLand, isShipBlocked } from '../geometry.ts';
import { err, ok, WORLD_CONSTANTS } from '../types.ts';
import type {
  PortDef,
  PortId,
  Result,
  StaticGameData,
  WaypointNode,
  WorldGeometry,
} from '../types.ts';

export interface RoutePoint {
  readonly x: number;
  readonly y: number;
}

export interface SeaRoute {
  readonly points: readonly RoutePoint[];
  readonly targetPortId: PortId | null;
  readonly totalDistance: number;
  readonly snappedFromLand: boolean;
}

export type RoutePlanError = 'LAND_BLOCKED' | 'NO_ROUTE';

const DEFAULT_CLEARANCE = WORLD_CONSTANTS.SHIP_COLLISION_RADIUS;
const PREFERRED_NAV_CLEARANCE = WORLD_CONSTANTS.NAV_CLEARANCE_RADIUS;
const LINE_SAMPLE_SPACING = 4;
const LAND_SNAP_RADIUS = 24;
const INTERMEDIATE_WP_RADIUS = 16;

/**
 * Checks whether the straight segment from (x1, y1) to (x2, y2) stays in navigable water.
 * Skips t = 0 so a ship grazing a coastline margin can still steer outward.
 */
export function hasClearSeaLine(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  geometry: WorldGeometry,
  clearance: number = DEFAULT_CLEARANCE,
): boolean {
  const dist = distance(x1, y1, x2, y2);
  if (dist <= 0.001) return true;
  const steps = Math.max(1, Math.ceil(dist / LINE_SAMPLE_SPACING));
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const x = x1 + (x2 - x1) * t;
    const y = y1 + (y2 - y1) * t;
    const blocked =
      clearance > 0 ? isShipBlocked(x, y, clearance, geometry) : isPointOnLand(x, y, geometry);
    if (blocked) return false;
  }
  return true;
}

export function findPortNearPoint(
  x: number,
  y: number,
  data: StaticGameData,
  hitRadius: number = 30,
): PortDef | null {
  let best: PortDef | null = null;
  let bestDist = hitRadius;
  for (const port of data.ports) {
    const d = distance(x, y, port.x, port.y);
    if (d <= bestDist) {
      bestDist = d;
      best = port;
    }
  }
  return best;
}

export function findNearestNavigablePoint(
  x: number,
  y: number,
  geometry: WorldGeometry,
  maxSearchRadius: number = LAND_SNAP_RADIUS,
  clearance: number = DEFAULT_CLEARANCE,
): RoutePoint | null {
  const clampedX = Math.max(6, Math.min(geometry.worldWidth - 6, x));
  const clampedY = Math.max(6, Math.min(geometry.worldHeight - 6, y));
  if (!isShipBlocked(clampedX, clampedY, clearance, geometry)) {
    return { x: clampedX, y: clampedY };
  }

  const ringStep = 6;
  const angleSteps = 12;
  for (let r = ringStep; r <= maxSearchRadius; r += ringStep) {
    for (let i = 0; i < angleSteps; i++) {
      const a = (Math.PI * 2 * i) / angleSteps;
      const cx = clampedX + Math.cos(a) * r;
      const cy = clampedY + Math.sin(a) * r;
      if (!isShipBlocked(cx, cy, clearance, geometry)) {
        return { x: cx, y: cy };
      }
    }
  }
  return null;
}

export function computeRouteDistance(
  startX: number,
  startY: number,
  points: readonly RoutePoint[],
): number {
  let total = 0;
  let cx = startX;
  let cy = startY;
  for (const pt of points) {
    total += distance(cx, cy, pt.x, pt.y);
    cx = pt.x;
    cy = pt.y;
  }
  return total;
}

function buildAdjacency(data: StaticGameData): {
  readonly nodes: readonly WaypointNode[];
  readonly adj: ReadonlyMap<number, readonly { readonly to: number; readonly cost: number }[]>;
} {
  const nodes = data.waypoints.nodes;
  const idToIndex = new Map<string, number>();
  nodes.forEach((n, idx) => idToIndex.set(n.id, idx));

  const adj = new Map<number, { readonly to: number; readonly cost: number }[]>();
  for (let i = 0; i < nodes.length; i++) adj.set(i, []);

  for (const edge of data.waypoints.edges) {
    const aIdx = idToIndex.get(edge.from);
    const bIdx = idToIndex.get(edge.to);
    if (aIdx === undefined || bIdx === undefined) continue;
    const a = nodes[aIdx];
    const b = nodes[bIdx];
    if (!a || !b) continue;
    const cost = distance(a.x, a.y, b.x, b.y);
    adj.get(aIdx)?.push({ to: bIdx, cost });
    adj.get(bIdx)?.push({ to: aIdx, cost });
  }
  return { nodes, adj };
}

function collectConnectorEdges(
  origin: RoutePoint,
  nodes: readonly WaypointNode[],
  geometry: WorldGeometry,
  clearance: number,
  preferredPortId: PortId | null,
): { readonly index: number; readonly cost: number }[] {
  const candidates: { readonly index: number; readonly d: number; readonly node: WaypointNode }[] = [];
  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i];
    if (!node) continue;
    const d = distance(origin.x, origin.y, node.x, node.y);
    if (preferredPortId && node.portId === preferredPortId) {
      return [{ index: i, cost: d }];
    }
    if (d <= 2) {
      return [{ index: i, cost: d }];
    }
    candidates.push({ index: i, d, node });
  }

  candidates.sort((a, b) => a.d - b.d);
  const nearest = candidates[0];
  const strict: { readonly index: number; readonly cost: number }[] = [];
  const centerOnly: { readonly index: number; readonly cost: number }[] = [];
  const checkLimit = Math.min(candidates.length, 16);

  for (let i = 0; i < checkLimit; i++) {
    const cand = candidates[i];
    if (!cand) continue;
    if (hasClearSeaLine(origin.x, origin.y, cand.node.x, cand.node.y, geometry, clearance)) {
      strict.push({ index: cand.index, cost: cand.d });
      if (strict.length >= 6) break;
    } else if (strict.length === 0 && hasClearSeaLine(origin.x, origin.y, cand.node.x, cand.node.y, geometry, 0)) {
      centerOnly.push({ index: cand.index, cost: cand.d });
    }
  }

  if (strict.length > 0) return strict;
  if (centerOnly.length > 0) return centerOnly;
  if (nearest) return [{ index: nearest.index, cost: nearest.d }];
  return [];
}

function smoothRoute(
  start: RoutePoint,
  rawPoints: readonly RoutePoint[],
  geometry: WorldGeometry,
  clearance: number,
): readonly RoutePoint[] {
  if (rawPoints.length <= 1) return rawPoints;
  const smoothed: RoutePoint[] = [];
  let anchor = start;
  let idx = 0;

  while (idx < rawPoints.length) {
    let best = idx;
    // Greedy lookahead shortcutting to skip unnecessary intermediate waypoints.
    for (let j = rawPoints.length - 1; j > idx; j--) {
      const candidate = rawPoints[j];
      if (
        candidate &&
        hasClearSeaLine(anchor.x, anchor.y, candidate.x, candidate.y, geometry, clearance)
      ) {
        best = j;
        break;
      }
    }
    const nextPt = rawPoints[best];
    if (!nextPt) break;
    smoothed.push(nextPt);
    anchor = nextPt;
    idx = best + 1;
  }
  return smoothed;
}

/**
 * Computes a collision-aware sea route from (startX, startY) to a destination point or port.
 * Uses direct line-of-sight first, otherwise runs A* across the validated Mediterranean waypoint graph
 * and smooths the result with string-pulling shortcutting.
 */
export function planSeaRoute(
  startX: number,
  startY: number,
  goalX: number,
  goalY: number,
  data: StaticGameData,
  options?: {
    readonly targetPortId?: PortId | null;
    readonly clearance?: number;
    readonly snapFromLand?: boolean;
  },
): Result<SeaRoute, RoutePlanError> {
  const clearance = options?.clearance ?? DEFAULT_CLEARANCE;
  const targetPortId = options?.targetPortId ?? null;
  const snapFromLand = options?.snapFromLand ?? true;
  const geometry = data.geometry;

  let resolvedGoal: RoutePoint = { x: goalX, y: goalY };
  let snappedFromLand = false;

  if (targetPortId) {
    const port = data.portsById.get(targetPortId);
    if (port) {
      resolvedGoal = { x: port.x, y: port.y };
    }
  } else if (isShipBlocked(goalX, goalY, clearance, geometry)) {
    if (!snapFromLand) return err('LAND_BLOCKED');
    const snapped = findNearestNavigablePoint(goalX, goalY, geometry, LAND_SNAP_RADIUS, clearance);
    if (!snapped) return err('LAND_BLOCKED');
    resolvedGoal = snapped;
    snappedFromLand = true;
  }

  const start: RoutePoint = { x: startX, y: startY };
  if (distance(startX, startY, resolvedGoal.x, resolvedGoal.y) <= 8) {
    return ok({
      points: [resolvedGoal],
      targetPortId,
      totalDistance: distance(startX, startY, resolvedGoal.x, resolvedGoal.y),
      snappedFromLand,
    });
  }

  if (hasClearSeaLine(startX, startY, resolvedGoal.x, resolvedGoal.y, geometry, clearance)) {
    return ok({
      points: [resolvedGoal],
      targetPortId,
      totalDistance: distance(startX, startY, resolvedGoal.x, resolvedGoal.y),
      snappedFromLand,
    });
  }

  const { nodes, adj } = buildAdjacency(data);
  const startId = nodes.length;
  const goalId = nodes.length + 1;

  const startEdges = collectConnectorEdges(start, nodes, geometry, clearance, null);
  const goalEdges = collectConnectorEdges(resolvedGoal, nodes, geometry, clearance, targetPortId);
  if (startEdges.length === 0 || goalEdges.length === 0) {
    return err('NO_ROUTE');
  }

  const goalByNode = new Map<number, number>();
  for (const e of goalEdges) {
    goalByNode.set(e.index, e.cost);
  }

  const coordsOf = (id: number): RoutePoint => {
    if (id === startId) return start;
    if (id === goalId) return resolvedGoal;
    const node = nodes[id];
    return node ? { x: node.x, y: node.y } : start;
  };

  // Classic A* with Euclidean heuristic.
  const open = new Set<number>([startId]);
  const closed = new Set<number>();
  const cameFrom = new Map<number, number>();
  const gScore = new Map<number, number>([[startId, 0]]);
  const fScore = new Map<number, number>([
    [startId, distance(start.x, start.y, resolvedGoal.x, resolvedGoal.y)],
  ]);

  while (open.size > 0) {
    let current = -1;
    let bestF = Infinity;
    for (const candidate of open) {
      const f = fScore.get(candidate) ?? Infinity;
      if (f < bestF) {
        bestF = f;
        current = candidate;
      }
    }

    if (current === goalId) {
      const raw: RoutePoint[] = [];
      let cursor: number | undefined = current;
      while (cursor !== undefined && cursor !== startId) {
        raw.push(coordsOf(cursor));
        cursor = cameFrom.get(cursor);
      }
      raw.reverse();
    const smoothed = smoothRoute(start, raw, geometry, Math.max(clearance, PREFERRED_NAV_CLEARANCE));
    // Re-check smoothed edges with collision clearance; fall back to unsmoothed raw path if a shortcut grazes tight straits.
    const verified =
      smoothed.length > 0 &&
      hasClearSeaLine(start.x, start.y, smoothed[0]!.x, smoothed[0]!.y, geometry, clearance)
        ? smoothed
        : smoothRoute(start, raw, geometry, clearance);
    return ok({
      points: verified,
      targetPortId,
      totalDistance: computeRouteDistance(startX, startY, verified),
      snappedFromLand,
    });
    }

    open.delete(current);
    closed.add(current);
    const curG = gScore.get(current) ?? Infinity;

    const neighbors: { readonly to: number; readonly cost: number }[] =
      current === startId
        ? startEdges.map((e) => ({ to: e.index, cost: e.cost }))
        : [...(adj.get(current) ?? [])];

    if (current !== startId && goalByNode.has(current)) {
      neighbors.push({ to: goalId, cost: goalByNode.get(current) ?? 0 });
    }

    for (const edge of neighbors) {
      if (closed.has(edge.to)) continue;
      const tentativeG = curG + edge.cost;
      if (tentativeG >= (gScore.get(edge.to) ?? Infinity)) continue;
      cameFrom.set(edge.to, current);
      gScore.set(edge.to, tentativeG);
      const pt = coordsOf(edge.to);
      fScore.set(edge.to, tentativeG + distance(pt.x, pt.y, resolvedGoal.x, resolvedGoal.y));
      open.add(edge.to);
    }
  }

  return err('NO_ROUTE');
}

export interface RouteStepGuidance {
  readonly nextPoints: RoutePoint[];
  readonly desiredHeadingRad: number | null;
  readonly throttle: number;
  readonly arrivedPortId: PortId | null;
  readonly reachedOpenPoint: boolean;
}

/**
 * Pure route-following step shared by both WorldMapScene and headless PlaytestSession.
 * Advances intermediate waypoints using safe corner-cutting clearance so finite turn rates
 * never wedge the vessel against headlands.
 */
export function advanceRouteGuidance(
  shipX: number,
  shipY: number,
  points: readonly RoutePoint[],
  targetPortId: PortId | null,
  data: StaticGameData,
  options?: {
    readonly intermediateRadius?: number;
    readonly cornerCutDistance?: number;
    readonly cornerClearance?: number;
    readonly dockApproachSlowdown?: boolean;
  },
): RouteStepGuidance {
  const nextPoints = [...points];
  const intermediateRadius = options?.intermediateRadius ?? INTERMEDIATE_WP_RADIUS;
  const cornerCutDist = options?.cornerCutDistance ?? 28;
  const cornerClearance = options?.cornerClearance ?? PREFERRED_NAV_CLEARANCE;
  const dockSlowdown = options?.dockApproachSlowdown ?? false;

  while (nextPoints.length > 1) {
    const wp = nextPoints[0];
    const nextWp = nextPoints[1];
    if (!wp) break;
    const dWp = distance(shipX, shipY, wp.x, wp.y);
    const canCutCorner =
      nextWp !== undefined &&
      dWp < cornerCutDist &&
      hasClearSeaLine(shipX, shipY, nextWp.x, nextWp.y, data.geometry, cornerClearance);
    if (dWp <= intermediateRadius || canCutCorner) {
      nextPoints.shift();
    } else {
      break;
    }
  }

  const currentTarget = nextPoints[0];
  if (!currentTarget) {
    return {
      nextPoints: [],
      desiredHeadingRad: null,
      throttle: 0,
      arrivedPortId: null,
      reachedOpenPoint: targetPortId === null,
    };
  }

  if (targetPortId) {
    const port = data.portsById.get(targetPortId);
    if (
      port &&
      distance(shipX, shipY, port.x, port.y) <= WORLD_CONSTANTS.DOCK_RADIUS - 6
    ) {
      return {
        nextPoints: [],
        desiredHeadingRad: null,
        throttle: 0,
        arrivedPortId: targetPortId,
        reachedOpenPoint: false,
      };
    }
  }

  const dTarget = distance(shipX, shipY, currentTarget.x, currentTarget.y);
  const isFinal = nextPoints.length === 1;
  if (isFinal && !targetPortId && dTarget <= Math.min(12, intermediateRadius)) {
    return {
      nextPoints: [],
      desiredHeadingRad: null,
      throttle: 0,
      arrivedPortId: null,
      reachedOpenPoint: true,
    };
  }

  return {
    nextPoints,
    desiredHeadingRad: Math.atan2(currentTarget.y - shipY, currentTarget.x - shipX),
    throttle: dockSlowdown && isFinal && dTarget < 32 ? 0.6 : 1,
    arrivedPortId: null,
    reachedOpenPoint: false,
  };
}
