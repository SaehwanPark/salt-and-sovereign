export type PortId = string & { readonly __brand: 'PortId' };
export type GoodId = string & { readonly __brand: 'GoodId' };
export type ShipId = string & { readonly __brand: 'ShipId' };
export type WaypointId = string & { readonly __brand: 'WaypointId' };
export type RegionId = string & { readonly __brand: 'RegionId' };
export type OfficerId = string & { readonly __brand: 'OfficerId' };
export type NpcFleetId = string & { readonly __brand: 'NpcFleetId' };

export type NpcFleetKind = 'merchant' | 'pirate' | 'named_pirate';

export interface NpcFleetState {
  readonly id: NpcFleetId;
  readonly kind: NpcFleetKind;
  readonly name: string;
  readonly captainName: string;
  readonly shipId: ShipId;
  readonly currentNodeId: WaypointId;
  readonly targetNodeId: WaypointId;
  /** Progress along edge [0, 1]. */
  readonly progress: number;
  readonly x: number;
  readonly y: number;
  readonly headingRad: number;
  readonly hull: number;
  readonly maxHull: number;
  readonly crew: number;
  readonly cannons: number;
  readonly speed: number;
  readonly ducats: number;
  readonly cargo: Readonly<Record<string, number>>;
  /** Game day until which this fleet cannot re-trigger an automatic encounter. */
  readonly cooldownUntilDay: number;
}

/** 0 = East, 1 = South, 2 = West, 3 = North */
export type BattleHeading = 0 | 1 | 2 | 3;

export interface BattleShipUnit {
  readonly name: string;
  readonly shipId: ShipId;
  readonly x: number;
  readonly y: number;
  readonly heading: BattleHeading;
  readonly hull: number;
  readonly maxHull: number;
  readonly crew: number;
  readonly maxCrew: number;
  readonly morale: number;
  readonly cannons: number;
  readonly speed: number;
  readonly bracing: boolean;
}

export interface BattleLogEntry {
  readonly id: number;
  readonly turn: number;
  readonly text: string;
  readonly tone: 'info' | 'player' | 'enemy' | 'gold' | 'warning';
}

export interface BattleLoot {
  readonly ducats: number;
  readonly cargo: Readonly<Record<string, number>>;
  readonly prizeShipValue: number;
}

export type BattlePhase =
  | { readonly kind: 'player_turn'; readonly ap: number }
  | { readonly kind: 'victory_sunk'; readonly loot: BattleLoot }
  | { readonly kind: 'victory_captured'; readonly loot: BattleLoot; readonly capturedShipId: ShipId }
  | { readonly kind: 'fled' }
  | { readonly kind: 'defeated' };

export type CaptureChoice = 'keep_ship' | 'sell_prize';

export interface BattleState {
  readonly rngState: number;
  readonly turn: number;
  readonly gridWidth: number;
  readonly gridHeight: number;
  readonly windAngleRad: number;
  readonly windHeading: BattleHeading;
  readonly fleetId: NpcFleetId;
  readonly enemyKind: NpcFleetKind;
  readonly enemyCaptain: string;
  readonly player: BattleShipUnit;
  readonly enemy: BattleShipUnit;
  readonly playerBonuses: {
    readonly cannonDamagePct: number;
    readonly boardingPowerPct: number;
    readonly fleeBonusPct: number;
  };
  readonly enemyCargo: Readonly<Record<string, number>>;
  readonly enemyDucats: number;
  readonly phase: BattlePhase;
  readonly log: readonly BattleLogEntry[];
  readonly nextLogId: number;
}

export type SeasonId = 'spring' | 'summer' | 'autumn' | 'winter';

export interface SeasonInfo {
  readonly id: SeasonId;
  readonly name: string;
  readonly englishName: string;
  readonly dayInSeason: number;
  readonly year: number;
}

export type WorldEventKind =
  | 'drought'
  | 'storm'
  | 'plague'
  | 'bumper_harvest'
  | 'festival';

export interface WorldEvent {
  readonly id: number;
  readonly kind: WorldEventKind;
  readonly portId: PortId;
  readonly goodIds: readonly GoodId[];
  readonly priceMultiplier: number;
  readonly label: string;
  readonly description: string;
  readonly startDay: number;
  readonly durationDays: number;
}

export type RumorKind = 'event' | 'shortage' | 'opportunity' | 'season';

export interface TavernRumor {
  readonly id: number;
  readonly day: number;
  readonly portId: PortId;
  readonly kind: RumorKind;
  readonly title: string;
  readonly text: string;
  readonly targetPortId?: PortId;
  readonly goodId?: GoodId;
  readonly tone: 'info' | 'gold' | 'warning';
}

export type OfficerRole = 'navigator' | 'quartermaster' | 'gunner' | 'boatswain';

export interface OfficerBonuses {
  readonly speedPct?: number;
  readonly windEffPct?: number;
  readonly supplySavePct?: number;
  readonly buyDiscountPct?: number;
  readonly sellBonusPct?: number;
  readonly cannonDamagePct?: number;
  readonly boardingPowerPct?: number;
  readonly fleeBonusPct?: number;
}

export interface OfficerDef {
  readonly id: OfficerId;
  readonly name: string;
  readonly englishName: string;
  readonly role: OfficerRole;
  readonly origin: string;
  readonly isHistorical: boolean;
  readonly hireCost: number;
  readonly preferredPortIds: readonly PortId[];
  readonly portraitInitials: string;
  readonly portraitTone: string;
  readonly description: string;
  readonly bonuses: OfficerBonuses;
}

export interface CabinAllocation {
  readonly cargo: number;
  readonly guns: number;
  readonly quarters: number;
}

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
  readonly baseCannons: number;
  readonly cabinSlots: number;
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
  readonly officers: readonly OfficerDef[];
  readonly officersById: ReadonlyMap<OfficerId, OfficerDef>;
  readonly waypoints: WaypointGraph;
  readonly geometry: WorldGeometry;
}

export interface PriceModifiers {
  readonly season?: number;
  readonly event?: number;
}

export type PriceCause =
  | 'origin'
  | 'shortage'
  | 'surplus'
  | 'high_demand'
  | 'season_high'
  | 'season_low'
  | 'event_surge'
  | 'event_drop'
  | 'normal';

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
  readonly seasonMultiplier: number;
  readonly eventMultiplier: number;
  readonly trend: 'up' | 'down' | 'flat';
  readonly deltaPercent: number;
  readonly cause: PriceCause;
  readonly causeLabel: string;
  readonly causeDetail?: string;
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
  readonly cabins: CabinAllocation;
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
  readonly worldEvents: readonly WorldEvent[];
  readonly rumors: readonly TavernRumor[];
  readonly hiredOfficerIds: readonly OfficerId[];
  readonly tavernOffersByPort: Readonly<Record<string, readonly OfficerId[]>>;
  readonly tavernRefreshDay: number;
  readonly nextEventId: number;
  readonly nextRumorId: number;
  readonly npcFleets: readonly NpcFleetState[];
  readonly nextNpcFleetId: number;
  readonly status: VoyageStatus;
  readonly stats: {
    readonly distanceSailed: number;
    readonly totalTradeProfit: number;
    readonly portsVisited: readonly PortId[];
    readonly rescueCount: number;
    readonly galleonAcquired: boolean;
    readonly battlesWon: number;
    readonly shipsCaptured: number;
    readonly shipsSunk: number;
  };
  readonly recentLog: readonly LogMessage[];
  readonly nextLogId: number;
}

export const WORLD_CONSTANTS = {
  APP_VERSION: '0.4.0',
  SCHEMA_VERSION: 2,
  GOAL_SHIP_ID: 'galleon' as ShipId,
  DAYS_PER_SECOND_AT_1X: 0.35,
  DOCK_RADIUS: 42,
  SHIP_COLLISION_RADIUS: 5,
  NAV_CLEARANCE_RADIUS: 9,
  SEASON_LENGTH_DAYS: 30,
  MIN_STOCK_MULTIPLIER: 0.68,
  MAX_STOCK_MULTIPLIER: 1.65,
  MIN_SEASON_MULTIPLIER: 0.85,
  MAX_SEASON_MULTIPLIER: 1.22,
  MIN_EVENT_MULTIPLIER: 0.65,
  MAX_EVENT_MULTIPLIER: 1.55,
  FINAL_MIN_MULTIPLIER: 0.55,
  FINAL_MAX_MULTIPLIER: 2.15,
  MAX_ACTIVE_EVENTS: 4,
  MAX_RUMORS: 10,
  MAX_HIRED_OFFICERS: 3,
  TAVERN_REFRESH_DAYS: 15,
  NPC_VISION_RADIUS: 380,
  NPC_ENCOUNTER_RADIUS: 34,
  NPC_TARGET_MERCHANTS: 5,
  NPC_TARGET_PIRATES: 4,
  NPC_TARGET_NAMED_PIRATES: 2,
  NPC_COOLDOWN_DAYS: 4,
  BATTLE_GRID_W: 9,
  BATTLE_GRID_H: 7,
  BATTLE_MAX_AP: 2,
  CABIN_CARGO_PER_SLOT: 10,
  CABIN_GUNS_PER_SLOT: 2,
  CABIN_CREW_PER_SLOT: 4,
  CABIN_REFIT_COST_PER_SLOT: 120,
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
