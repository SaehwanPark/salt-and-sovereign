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

export function isPointOnLand(x: number, y: number, geometry: WorldGeometry): boolean {
  if (x < 0 || y < 0 || x > geometry.worldWidth || y > geometry.worldHeight) {
    return true;
  }
  for (const poly of geometry.landPolygons) {
    if (isPointInPolygon(x, y, poly.points)) {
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
  const diag = radius * 0.7071;
  const offsets: readonly Point2D[] = [
    [radius, 0],
    [-radius, 0],
    [0, radius],
    [0, -radius],
    [diag, diag],
    [-diag, diag],
    [diag, -diag],
    [-diag, -diag],
  ];
  for (const [dx, dy] of offsets) {
    if (isPointOnLand(x + dx, y + dy, geometry)) {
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
