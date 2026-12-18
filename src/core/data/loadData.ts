import regionsJson from '../../data/regions.json';
import factionsJson from '../../data/factions.json';
import goodsJson from '../../data/goods.json';
import shipsJson from '../../data/ships.json';
import portsJson from '../../data/ports.json';
import officersJson from '../../data/officers.json';
import waypointsJson from '../../data/waypoints.json';
import geometryJson from '../../data/worldGeometry.json';
import type { StaticGameData } from '../types.ts';
import { validateStaticGameData } from './validateData.ts';

let cachedData: StaticGameData | null = null;

export function loadStaticGameData(): StaticGameData {
  if (cachedData) return cachedData;
  const result = validateStaticGameData({
    regions: regionsJson,
    factions: factionsJson,
    goods: goodsJson,
    ships: shipsJson,
    ports: portsJson,
    officers: officersJson,
    waypoints: waypointsJson,
    geometry: geometryJson,
  });
  if (!result.ok) {
    throw new Error(`Invalid static game data: ${result.error}`);
  }
  cachedData = result.value;
  return cachedData;
}
