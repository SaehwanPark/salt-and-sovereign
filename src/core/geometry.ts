import type { Point2D, WorldGeometry } from './types.ts';

export function isPointInPolygon(x: number, y: number, points: readonly Point2D[]): boolean {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const pi = points[i];
    const pj = points[j];
    if (!pi || !pj) continue;
    const [xi, yi] = pi;
    const [xj, yj] = pj;
    const intersects =
      yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi;
    if (intersects) {
      inside = !inside;
    }
  }
  return inside;
}

interface PolyBBox {
  readonly minX: number;
  readonly minY: number;
  readonly maxX: number;
  readonly maxY: number;
}

const bboxCache = new WeakMap<WorldGeometry, readonly PolyBBox[]>();

function getPolygonBBoxes(geometry: WorldGeometry): readonly PolyBBox[] {
  const cached = bboxCache.get(geometry);
  if (cached) return cached;
  const computed: PolyBBox[] = geometry.landPolygons.map((poly) => {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const [px, py] of poly.points) {
      if (px < minX) minX = px;
      if (px > maxX) maxX = px;
      if (py < minY) minY = py;
      if (py > maxY) maxY = py;
    }
    return { minX, minY, maxX, maxY };
  });
  bboxCache.set(geometry, computed);
  return computed;
}

const PERIMETER_UNIT_OFFSETS: readonly Point2D[] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [0.7071, 0.7071],
  [-0.7071, 0.7071],
  [0.7071, -0.7071],
  [-0.7071, -0.7071],
];

export function isPointOnLand(x: number, y: number, geometry: WorldGeometry): boolean {
  if (x < 0 || y < 0 || x > geometry.worldWidth || y > geometry.worldHeight) {
    return true;
  }
  const boxes = getPolygonBBoxes(geometry);
  const polys = geometry.landPolygons;
  for (let i = 0; i < polys.length; i++) {
    const b = boxes[i];
    if (b && (x < b.minX || x > b.maxX || y < b.minY || y > b.maxY)) continue;
    const poly = polys[i];
    if (poly && isPointInPolygon(x, y, poly.points)) {
      return true;
    }
  }
  return false;
}

export function isShipBlocked(
  x: number,
  y: number,
  radius: number,
  geometry: WorldGeometry,
): boolean {
  if (
    x - radius < 6 ||
    y - radius < 6 ||
    x + radius > geometry.worldWidth - 6 ||
    y + radius > geometry.worldHeight - 6
  ) {
    return true;
  }
  if (isPointOnLand(x, y, geometry)) {
    return true;
  }
  // 8-point perimeter ring check to keep hulls clear of sharp coastlines.
  for (const [ux, uy] of PERIMETER_UNIT_OFFSETS) {
    if (isPointOnLand(x + ux * radius, y + uy * radius, geometry)) {
      return true;
    }
  }
  return false;
}

export function distance(x1: number, y1: number, x2: number, y2: number): number {
  return Math.hypot(x2 - x1, y2 - y1);
}

export function normalizeAngle(rad: number): number {
  let a = rad;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function lerpAngle(from: number, to: number, t: number): number {
  return normalizeAngle(from + normalizeAngle(to - from) * t);
}

export function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, value));
}
