import { describe, expect, it } from 'vitest';
import {
  advanceRouteGuidance,
  advanceSailingStep,
  createInitialGameState,
  findPortNearPoint,
  hasClearSeaLine,
  isPointOnLand,
  loadStaticGameData,
  planSeaRoute,
  setSail,
  WORLD_CONSTANTS,
} from '../src/core/index.ts';
import type { PortId } from '../src/core/index.ts';

const data = loadStaticGameData();
const LISBON = 'lisbon' as PortId;
const ALEXANDRIA = 'alexandria' as PortId;
const VENICE = 'venice' as PortId;
const GENOA = 'genoa' as PortId;

describe('maritime point-and-click navigation', () => {
  it('plans a direct straight route over open water', () => {
    const res = planSeaRoute(600, 320, 680, 360, data);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.value.points).toHaveLength(1);
    expect(res.value.snappedFromLand).toBe(false);
    expect(res.value.targetPortId).toBeNull();
  });

  it('keeps every waypoint graph edge navigable with hull collision clearance', () => {
    const nodesById = new Map(data.waypoints.nodes.map((n) => [n.id, n]));
    const narrow: string[] = [];
    for (const edge of data.waypoints.edges) {
      const a = nodesById.get(edge.from);
      const b = nodesById.get(edge.to);
      if (!a || !b) continue;
      if (
        !hasClearSeaLine(
          a.x,
          a.y,
          b.x,
          b.y,
          data.geometry,
          WORLD_CONSTANTS.SHIP_COLLISION_RADIUS,
        )
      ) {
        narrow.push(`${edge.from}->${edge.to}`);
      }
    }
    expect(narrow).toEqual([]);
  });

  it('routes around land polygons between distant Mediterranean ports', () => {
    const lisbon = data.portsById.get(LISBON);
    const venice = data.portsById.get(VENICE);
    const alexandria = data.portsById.get(ALEXANDRIA);
    expect(lisbon && venice && alexandria).toBeTruthy();
    if (!lisbon || !venice || !alexandria) return;

    const toAlex = planSeaRoute(lisbon.x, lisbon.y, alexandria.x, alexandria.y, data, {
      targetPortId: ALEXANDRIA,
    });
    expect(toAlex.ok).toBe(true);
    if (!toAlex.ok) return;
    expect(toAlex.value.points.length).toBeGreaterThan(2);
    expect(toAlex.value.targetPortId).toBe(ALEXANDRIA);

    let prevX = lisbon.x;
    let prevY = lisbon.y;
    for (const pt of toAlex.value.points) {
      expect(
        hasClearSeaLine(
          prevX,
          prevY,
          pt.x,
          pt.y,
          data.geometry,
          WORLD_CONSTANTS.SHIP_COLLISION_RADIUS,
        ),
      ).toBe(true);
      prevX = pt.x;
      prevY = pt.y;
    }

    const toVenice = planSeaRoute(lisbon.x, lisbon.y, venice.x, venice.y, data, {
      targetPortId: VENICE,
    });
    expect(toVenice.ok).toBe(true);
    if (!toVenice.ok) return;
    expect(toVenice.value.points.length).toBeGreaterThan(2);
  });

  it('rejects deep inland clicks and snaps minor coastal misclicks to nearby water', () => {
    // Deep inside Iberia
    expect(isPointOnLand(280, 380, data.geometry)).toBe(true);
    const inland = planSeaRoute(600, 320, 280, 380, data);
    expect(inland.ok).toBe(false);
    if (!inland.ok) {
      expect(inland.error).toBe('LAND_BLOCKED');
    }

    // Coastal misclick slightly past Valencia into land
    const coastal = planSeaRoute(500, 380, 428, 408, data, { snapFromLand: true });
    expect(coastal.ok).toBe(true);
    if (coastal.ok) {
      const end = coastal.value.points[coastal.value.points.length - 1];
      expect(end).toBeDefined();
      if (end) expect(isPointOnLand(end.x, end.y, data.geometry)).toBe(false);
    }
  });

  it('detects ports within a forgiving click radius', () => {
    const genoa = data.portsById.get(GENOA);
    expect(genoa).toBeDefined();
    if (!genoa) return;
    expect(findPortNearPoint(genoa.x + 12, genoa.y - 10, data, 30)?.id).toBe(GENOA);
    expect(findPortNearPoint(genoa.x + 120, genoa.y + 120, data, 30)).toBeNull();
  });

  it('guides a sailing ship around Iberia and through Gibraltar from Lisbon to Valencia', () => {
    const start = createInitialGameState(data, { startingPortId: LISBON });
    const sailing = setSail(
      { ...start, ship: { ...start.ship, food: 60, water: 60 } },
      data,
    );
    expect(sailing.ok).toBe(true);
    if (!sailing.ok) return;

    const valenciaId = 'valencia' as PortId;
    const valencia = data.portsById.get(valenciaId);
    expect(valencia).toBeDefined();
    if (!valencia) return;

    const routeRes = planSeaRoute(
      sailing.value.ship.x,
      sailing.value.ship.y,
      valencia.x,
      valencia.y,
      data,
      { targetPortId: valenciaId },
    );
    expect(routeRes.ok).toBe(true);
    if (!routeRes.ok) return;

    let cur = sailing.value;
    let wpIdx = 0;
    const pts = routeRes.value.points;
    let arrived = false;

    for (let stepIdx = 0; stepIdx < 800; stepIdx++) {
      const wp = pts[wpIdx];
      if (!wp) break;
      const dist = Math.hypot(wp.x - cur.ship.x, wp.y - cur.ship.y);
      if (wpIdx < pts.length - 1 && dist < 14) {
        wpIdx++;
        continue;
      }
      if (wpIdx === pts.length - 1 && dist <= 34) {
        arrived = true;
        break;
      }
      const step = advanceSailingStep(cur, data, {
        dtSeconds: 0.08,
        speedScale: 2,
        desiredHeadingRad: Math.atan2(wp.y - cur.ship.y, wp.x - cur.ship.x),
        throttle: 1,
      });
      cur = step.state;
      if (step.rescuedToPortId) break;
    }

    expect(arrived).toBe(true);
  });

  it('completes all pairwise Mediterranean port-to-port voyages without getting stuck', () => {
    for (const from of data.ports) {
      for (const to of data.ports) {
        if (from.id === to.id) continue;
        const start = createInitialGameState(data, { startingPortId: from.id });
        const sailing = setSail(
          { ...start, ship: { ...start.ship, food: 120, water: 120 } },
          data,
        );
        expect(sailing.ok).toBe(true);
        if (!sailing.ok) continue;

        const routeRes = planSeaRoute(from.x, from.y, to.x, to.y, data, { targetPortId: to.id });
        expect(routeRes.ok).toBe(true);
        if (!routeRes.ok) continue;

        let cur = sailing.value;
        let pts = [...routeRes.value.points];
        let arrived = false;
        for (let stepIdx = 0; stepIdx < 1600; stepIdx++) {
          const g = advanceRouteGuidance(cur.ship.x, cur.ship.y, pts, to.id, data);
          if (g.arrivedPortId === to.id) {
            arrived = true;
            break;
          }
          pts = g.nextPoints;
          const step = advanceSailingStep(cur, data, {
            dtSeconds: 0.1,
            speedScale: 2,
            desiredHeadingRad: g.desiredHeadingRad,
            throttle: g.throttle,
          });
          cur = step.state;
        }
        expect(arrived, `${from.id} -> ${to.id}`).toBe(true);
      }
    }
  }, 15000);
});
