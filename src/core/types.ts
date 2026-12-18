export type PortId = string & { readonly __brand: 'PortId' };
export type GoodId = string & { readonly __brand: 'GoodId' };
export type ShipId = string & { readonly __brand: 'ShipId' };
export type WaypointId = string & { readonly __brand: 'WaypointId' };
export type RegionId = string & { readonly __brand: 'RegionId' };

export type Result<T, E> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: E };

export function ok<T>(value: T): Result<T, never> {
  return { ok: true, value };
}

export function err<E>(error: E): Result<never, E> {
  return { ok: false, error };
}

export type GoodCategory = 'staple' | 'material' | 'specialty' | 'artisan' | 'luxury';

export interface GoodDef {
  readonly id: GoodId;
  readonly name: string;
  readonly englishName: string;
  readonly category: GoodCategory;
  readonly basePrice: number;
  readonly unitWeight: number;
  readonly icon: string;
  readonly description: string;
}

export interface ShipDef {
  readonly id: ShipId;
  readonly name: string;
  readonly englishName: string;
  readonly tier: number;
  readonly price: number;
  readonly maxCargo: number;
  readonly maxHull: number;
  readonly speed: number;
  readonly windEfficiency: number;
  readonly minCrew: number;
  readonly maxCrew: number;
  readonly foodPerDay: number;
  readonly repairCostPerHull: number;
  readonly description: string;
}

export interface PortMarketConfig {
  readonly priceMultiplier: number;
  readonly targetStock: number;
  readonly isOrigin: boolean;
}

export type PortLabelPlacement = 'top' | 'bottom' | 'left' | 'right';

export interface RegionMapLabel {
  readonly text: string;
  readonly x: number;
  readonly y: number;
  readonly kind: 'land' | 'sea';
  readonly size?: number;
}

export interface RegionDef {
  readonly id: RegionId;
  readonly name: string;
  readonly englishName: string;
  readonly description: string;
  readonly unlocked: boolean;
  readonly bounds: {
    readonly xMin: number;
    readonly yMin: number;
    readonly xMax: number;
    readonly yMax: number;
  };
  readonly defaultWindAngleRad: number;
  readonly defaultWindStrength: number;
  readonly mapLabels: readonly RegionMapLabel[];
}

export interface PortDef {
  readonly id: PortId;
  readonly name: string;
  readonly englishName: string;
  readonly regionId: RegionId;
  readonly culture: string;
  readonly x: number;
  readonly y: number;
  readonly labelPlacement?: PortLabelPlacement;
  readonly description: string;
  readonly availableShips: readonly ShipId[];
  readonly market: Readonly<Record<string, PortMarketConfig>>;
}

export interface WaypointNode {
  readonly id: WaypointId;
  readonly x: number;
  readonly y: number;
  readonly portId?: PortId;
}

export interface WaypointEdge {
  readonly from: WaypointId;
  readonly to: WaypointId;
}

export interface WaypointGraph {
  readonly nodes: readonly WaypointNode[];
  readonly edges: readonly WaypointEdge[];
}

export type Point2D = readonly [number, number];

export interface LandPolygon {
  readonly name: string;
  readonly points: readonly Point2D[];
}

export interface WorldGeometry {
  readonly worldWidth: number;
  readonly worldHeight: number;
  readonly projection: {
    readonly lonMin: number;
    readonly lonMax: number;
    readonly latMin: number;
    readonly latMax: number;
  };
  readonly landPolygons: readonly LandPolygon[];
}

export interface StaticGameData {
  readonly regions: readonly RegionDef[];
  readonly regionsById: ReadonlyMap<RegionId, RegionDef>;
  readonly goods: readonly GoodDef[];
  readonly goodsById: ReadonlyMap<GoodId, GoodDef>;
  readonly ships: readonly ShipDef[];
  readonly shipsById: ReadonlyMap<ShipId, ShipDef>;
  readonly ports: readonly PortDef[];
  readonly portsById: ReadonlyMap<PortId, PortDef>;
  readonly waypoints: WaypointGraph;
  readonly geometry: WorldGeometry;
}

export interface PriceModifiers {
  readonly season?: number;
  readonly event?: number;
}

export type PriceCause = 'origin' | 'shortage' | 'surplus' | 'high_demand' | 'normal';

export interface PriceSnapshot {
  readonly day: number;
  readonly buyPrice: number;
  readonly sellPrice: number;
  readonly stock: number;
}

export interface MarketEntry {
  readonly stock: number;
  readonly targetStock: number;
  readonly basePrice: number;
  readonly isOrigin: boolean;
  readonly history: readonly PriceSnapshot[];
}

export interface PriceQuote {
  readonly goodId: GoodId;
  readonly buyPrice: number;
  readonly sellPrice: number;
  readonly basePrice: number;
  readonly stock: number;
  readonly targetStock: number;
  readonly stockMultiplier: number;
  readonly trend: 'up' | 'down' | 'flat';
  readonly deltaPercent: number;
  readonly cause: PriceCause;
  readonly causeLabel: string;
  readonly isOrigin: boolean;
}

export interface CargoLot {
  readonly quantity: number;
  readonly avgBuyPrice: number;
}

export interface WindState {
  /** Direction wind is blowing TOWARD, in radians (0 = East, PI/2 = South). */
  readonly angleRad: number;
  /** Wind strength multiplier roughly in [0.55, 1.45]. */
  readonly strength: number;
  /** Target wind angle for smooth transitions. */
  readonly targetAngleRad: number;
  readonly targetStrength: number;
}

export interface PlayerShipState {
  readonly shipId: ShipId;
  readonly x: number;
  readonly y: number;
  /** Heading in radians (0 = East, PI/2 = South). */
  readonly headingRad: number;
  readonly hull: number;
  readonly crew: number;
  readonly morale: number;
  readonly food: number;
  readonly water: number;
  readonly cargo: Readonly<Record<string, CargoLot>>;
}

export interface LedgerEntry {
  readonly lastVisitedDay: number;
  readonly goods: Readonly<Record<string, { readonly buyPrice: number; readonly sellPrice: number; readonly stock: number; readonly cause: PriceCause }>>;
}

export type VoyageStatus =
  | { readonly kind: 'docked'; readonly portId: PortId }
  | { readonly kind: 'sailing'; readonly nearestPortId: PortId | null; readonly canDockPortId: PortId | null };

export interface LogMessage {
  readonly id: number;
  readonly day: number;
  readonly text: string;
  readonly tone: 'info' | 'gold' | 'warning';
}

export interface GameState {
  readonly rngState: number;
  readonly day: number;
  readonly dayProgress: number;
  readonly ducats: number;
  readonly ship: PlayerShipState;
  readonly wind: WindState;
  readonly markets: Readonly<Record<string, Readonly<Record<string, MarketEntry>>>>;
  readonly ledger: Readonly<Record<string, LedgerEntry>>;
  readonly status: VoyageStatus;
  readonly stats: {
    readonly distanceSailed: number;
    readonly totalTradeProfit: number;
    readonly portsVisited: readonly PortId[];
    readonly rescueCount: number;
    readonly galleonAcquired: boolean;
  };
  readonly recentLog: readonly LogMessage[];
  readonly nextLogId: number;
}

export const WORLD_CONSTANTS = {
  APP_VERSION: '0.3.0',
  SCHEMA_VERSION: 1,
  GOAL_SHIP_ID: 'galleon' as ShipId,
  DAYS_PER_SECOND_AT_1X: 0.35,
  DOCK_RADIUS: 42,
  SHIP_COLLISION_RADIUS: 5,
  NAV_CLEARANCE_RADIUS: 9,
  MIN_STOCK_MULTIPLIER: 0.68,
  MAX_STOCK_MULTIPLIER: 1.65,
  STOCK_ELASTICITY: 0.25,
  BUY_SPREAD: 1.02,
  SELL_SPREAD: 0.97,
  MEAN_REVERSION_RATE: 0.14,
  MAX_STOCK_RATIO: 2.2,
  MAX_HISTORY_POINTS: 16,
  LEDGER_STALE_DAYS: 14,
  TRADE_IN_RATIO: 0.72,
  CREW_HIRE_COST: 18,
  FOOD_PRICE_PER_UNIT: 8,
  WATER_PRICE_PER_UNIT: 4,
  RESUPPLY_FOOD_PER_CREW_DAY: 0.08,
  RESUPPLY_WATER_PER_CREW_DAY: 0.1,
  REST_MORALE_GAIN: 24,
  REST_COST_PER_CREW: 3,
} as const;
