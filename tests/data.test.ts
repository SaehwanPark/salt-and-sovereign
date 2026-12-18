import { describe, expect, it } from 'vitest';
import {
  isPointOnLand,
  loadStaticGameData,
  validateStaticGameData,
} from '../src/core/index.ts';
import regionsJson from '../src/data/regions.json';
import goodsJson from '../src/data/goods.json';
import shipsJson from '../src/data/ships.json';
import portsJson from '../src/data/ports.json';
import waypointsJson from '../src/data/waypoints.json';
import geometryJson from '../src/data/worldGeometry.json';

describe('static Mediterranean game data', () => {
  it('loads and passes full integrity validation', () => {
    const data = loadStaticGameData();
    expect(data.regions.length).toBeGreaterThanOrEqual(5);
    expect(data.ports.length).toBeGreaterThanOrEqual(22);
    expect(data.goods.length).toBeGreaterThanOrEqual(12);
    expect(data.ships.length).toBe(7);
    expect(data.officers.length).toBeGreaterThanOrEqual(10);
    expect(data.waypoints.nodes.length).toBeGreaterThan(data.ports.length);
  });

  it('places every port and waypoint edge segment in navigable water', () => {
    const data = loadStaticGameData();
    const nodesById = new Map(data.waypoints.nodes.map((n) => [n.id, n]));

    for (const port of data.ports) {
      expect(isPointOnLand(port.x, port.y, data.geometry)).toBe(false);
    }

    for (const edge of data.waypoints.edges) {
      const a = nodesById.get(edge.from);
      const b = nodesById.get(edge.to);
      expect(a).toBeDefined();
      expect(b).toBeDefined();
      if (!a || !b) continue;
      for (let t = 0.05; t < 0.96; t += 0.05) {
        const x = a.x + (b.x - a.x) * t;
        const y = a.y + (b.y - a.y) * t;
        expect(isPointOnLand(x, y, data.geometry)).toBe(false);
      }
    }
  });

  it('rejects duplicate IDs and disconnected waypoint graphs', () => {
    const dupGoods = [...goodsJson, goodsJson[0]];
    const dupResult = validateStaticGameData({
      regions: regionsJson,
      goods: dupGoods,
      ships: shipsJson,
      ports: portsJson,
      waypoints: waypointsJson,
      geometry: geometryJson,
    });
    expect(dupResult.ok).toBe(false);

    const brokenWaypoints = {
      nodes: [...waypointsJson.nodes, { id: 'wp_isolated', x: 1000, y: 700 }],
      edges: waypointsJson.edges,
    };
    const discResult = validateStaticGameData({
      regions: regionsJson,
      goods: goodsJson,
      ships: shipsJson,
      ports: portsJson,
      waypoints: brokenWaypoints,
      geometry: geometryJson,
    });
    expect(discResult.ok).toBe(false);
  });

  it('rejects unknown ship foreign keys in port shipyard list', () => {
    const badPorts = portsJson.map((p, idx) =>
      idx === 0 ? { ...p, availableShips: ['ghost_ship'] } : p,
    );
    const res = validateStaticGameData({
      regions: regionsJson,
      goods: goodsJson,
      ships: shipsJson,
      ports: badPorts,
      waypoints: waypointsJson,
      geometry: geometryJson,
    });
    expect(res.ok).toBe(false);
  });

  it('rejects unknown regionId references when regions are defined', () => {
    const badPorts = portsJson.map((p, idx) =>
      idx === 0 ? { ...p, regionId: 'atlantis' } : p,
    );
    const res = validateStaticGameData({
      regions: regionsJson,
      goods: goodsJson,
      ships: shipsJson,
      ports: badPorts,
      waypoints: waypointsJson,
      geometry: geometryJson,
    });
    expect(res.ok).toBe(false);
  });
});
