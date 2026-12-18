import type {
  BattleHeading,
  CabinAllocation,
  FactionId,
  FactionRelationStatus,
  GoodId,
  NpcFleetId,
  NpcFleetKind,
  OfficerBonuses,
  OfficerId,
  OfficerRole,
  PlayerStanding,
  PortId,
  PriceCause,
  RoutePoint,
  RouteRiskLevel,
  SeasonId,
  ShipId,
  WorldEventKind,
} from '../core/index.ts';

export type PlaytestVisibility = 'player' | 'inspector';

export type TesterNoteCategory =
  | 'fun'
  | 'ux'
  | 'balance'
  | 'pacing'
  | 'economy'
  | 'navigation'
  | 'bug'
  | 'suggestion';

export type TesterSentiment = 'positive' | 'neutral' | 'negative';

export interface TesterNote {
  readonly id: number;
  readonly day: number;
  readonly portId: PortId | null;
  readonly statusKind: 'docked' | 'sailing';
  readonly category: TesterNoteCategory;
  readonly sentiment: TesterSentiment;
  readonly text: string;
}

export interface DucatSample {
  readonly day: number;
  readonly ducats: number;
  readonly netWorth: number;
  readonly event: string;
}

export interface PlaytestTelemetry {
  readonly actionCount: number;
  readonly failedActions: Readonly<Record<string, number>>;
  readonly buys: number;
  readonly sells: number;
  readonly shipsPurchased: number;
  readonly repairs: number;
  readonly rests: number;
  readonly voyagesStarted: number;
  readonly voyagesCompleted: number;
  readonly totalSailingDays: number;
  readonly rescues: number;
  readonly landCollisions: number;
  readonly headwindSteps: number;
  readonly tailwindSteps: number;
  readonly totalWindSamples: number;
  readonly avgWindFactor: number;
  readonly peakDucats: number;
  readonly minDucats: number;
  readonly visitedPortOrder: readonly PortId[];
  readonly galleonAcquiredDay: number | null;
  readonly battlesStarted: number;
  readonly battlesWon: number;
  readonly shipsCaptured: number;
  readonly shipsSunk: number;
  readonly battlesFled: number;
  readonly battlesLost: number;
  readonly officersHired: number;
  readonly cabinRefits: number;
  readonly marquesSigned: number;
  readonly pardonsPaid: number;
  readonly bountyPaid: number;
  readonly privateersConverted: number;
  readonly falseFlagDetections: number;
  readonly hostileDockBlocks: number;
  readonly encountersTriggered: number;
  readonly ducatHistory: readonly DucatSample[];
}

export interface MarketQuoteView {
  readonly goodId: GoodId;
  readonly name: string;
  readonly unitWeight: number;
  readonly buyPrice: number;
  readonly sellPrice: number;
  readonly basePrice: number;
  readonly stock: number;
  readonly targetStock: number;
  readonly stockMultiplier: number;
  readonly seasonMultiplier: number;
  readonly eventMultiplier: number;
  readonly cause: PriceCause;
  readonly causeLabel: string;
  readonly causeDetail?: string;
  readonly trend: 'up' | 'down' | 'flat';
  readonly deltaPercent: number;
  readonly isOrigin: boolean;
  readonly maxBuyQty: number;
  readonly ownedQty: number;
  readonly avgBuyPrice: number | null;
}

export interface ShipyardOfferView {
  readonly shipId: ShipId;
  readonly name: string;
  readonly tier: number;
  readonly price: number;
  readonly tradeInValue: number;
  readonly netCost: number;
  readonly discountedPrice: number;
  readonly maxCargo: number;
  readonly maxHull: number;
  readonly baseCannons: number;
  readonly cabinSlots: number;
  readonly speed: number;
  readonly windEfficiency: number;
  readonly minCrew: number;
  readonly maxCrew: number;
  readonly availableHere: boolean;
  readonly isCurrent: boolean;
  readonly affordable: boolean;
  readonly cargoFits: boolean;
}

export interface RouteOpportunityView {
  readonly goodId: GoodId;
  readonly goodName: string;
  readonly targetPortId: PortId;
  readonly targetPortName: string;
  readonly buyHere: number;
  readonly sellThere: number;
  readonly unitProfit: number;
  readonly estimatedUnits: number;
  readonly estimatedTotalProfit: number;
  readonly profitPer100px: number;
  readonly distancePx: number;
  readonly lastSeenDay: number;
  readonly staleDays: number;
}

export interface WorldEventView {
  readonly id: number;
  readonly kind: WorldEventKind;
  readonly portId: PortId;
  readonly portName: string;
  readonly label: string;
  readonly description: string;
  readonly priceMultiplier: number;
  readonly remainingDays: number;
}

export interface OfficerSummaryView {
  readonly officerId: OfficerId;
  readonly name: string;
  readonly role: OfficerRole;
  readonly isHistorical: boolean;
  readonly hireCost: number;
  readonly bonuses: OfficerBonuses;
}

export interface RumorSummaryView {
  readonly id: number;
  readonly day: number;
  readonly title: string;
  readonly text: string;
  readonly targetPortId: PortId | null;
  readonly goodId: GoodId | null;
  readonly tone: 'info' | 'gold' | 'warning';
}

export interface NearbyNpcView {
  readonly fleetId: NpcFleetId;
  readonly kind: NpcFleetKind;
  readonly factionId: FactionId;
  readonly factionName: string;
  readonly name: string;
  readonly captainName: string;
  readonly shipId: ShipId;
  readonly distance: number;
  readonly hostileToPlayer: boolean;
  readonly hull: number;
  readonly maxHull: number;
  readonly cannons: number;
  readonly crew: number;
  readonly ducats: number;
  readonly attackLegality: 'pirate_hunt' | 'legal_marque' | 'war_enemy' | 'illegal';
  readonly attackLabel: string;
}

export interface DiplomacyFactionView {
  readonly factionId: FactionId;
  readonly name: string;
  readonly shortName: string;
  readonly treasury: number;
  readonly navalStrength: number;
  readonly privateerCount: number;
  readonly reputation: number;
  readonly standing: PlayerStanding;
  readonly bounty: number;
  readonly pardonCost: number;
  readonly canBrokerPardonHere: boolean;
  readonly warEnemies: readonly FactionId[];
}

export interface BattleView {
  readonly turn: number;
  readonly windHeading: BattleHeading;
  readonly phase: 'player_turn' | 'victory_sunk' | 'victory_captured' | 'fled' | 'defeated';
  readonly ap: number;
  readonly player: {
    readonly x: number;
    readonly y: number;
    readonly heading: BattleHeading;
    readonly hull: number;
    readonly maxHull: number;
    readonly crew: number;
    readonly maxCrew: number;
    readonly cannons: number;
    readonly bracing: boolean;
  };
  readonly enemy: {
    readonly name: string;
    readonly kind: NpcFleetKind;
    readonly factionId: FactionId;
    readonly x: number;
    readonly y: number;
    readonly heading: BattleHeading;
    readonly hull: number;
    readonly maxHull: number;
    readonly crew: number;
    readonly maxCrew: number;
    readonly morale: number;
    readonly cannons: number;
  };
  readonly enemyInPortArc: boolean;
  readonly enemyInStarboardArc: boolean;
  readonly canBoard: boolean;
  readonly fleeChancePct: number;
  readonly capturedShipId: ShipId | null;
  readonly lootDucats: number;
  readonly prizeShipValue: number;
  readonly recentLog: readonly string[];
}

export interface PlaytestObservation {
  readonly visibility: PlaytestVisibility;
  readonly day: number;
  readonly season: {
    readonly id: SeasonId;
    readonly name: string;
    readonly dayInSeason: number;
    readonly year: number;
  };
  readonly ducats: number;
  readonly netWorthEstimate: number;
  readonly galleonGoal: {
    readonly galleonPrice: number;
    readonly acquired: boolean;
    readonly progressPct: number;
  };
  readonly status:
    | {
        readonly kind: 'docked';
        readonly portId: PortId;
        readonly portName: string;
        readonly regionId: string;
        readonly description: string;
      }
    | {
        readonly kind: 'sailing';
        readonly x: number;
        readonly y: number;
        readonly nearestPortId: PortId | null;
        readonly nearestPortName: string | null;
        readonly canDockPortId: PortId | null;
        readonly canDockPortName: string | null;
      };
  readonly ship: {
    readonly shipId: ShipId;
    readonly name: string;
    readonly tier: number;
    readonly hull: number;
    readonly maxHull: number;
    readonly crew: number;
    readonly minCrew: number;
    readonly maxCrew: number;
    readonly morale: number;
    readonly food: number;
    readonly water: number;
    readonly foodDays: number;
    readonly waterDays: number;
    readonly usedCargo: number;
    readonly maxCargo: number;
    readonly cannons: number;
    readonly cabinSlots: number;
    readonly cabins: CabinAllocation;
    readonly cargo: readonly {
      readonly goodId: GoodId;
      readonly name: string;
      readonly quantity: number;
      readonly avgBuyPrice: number;
    }[];
  };
  readonly wind: {
    readonly label: string;
    readonly angleDeg: number;
    readonly strength: number;
    readonly currentEfficiencyPct: number;
  };
  readonly activeRoute: {
    readonly targetPortId: PortId | null;
    readonly targetPortName: string | null;
    readonly remainingWaypoints: number;
    readonly remainingDistance: number;
    readonly nextPoint: RoutePoint | null;
  } | null;
  readonly market: readonly MarketQuoteView[] | null;
  readonly shipyard: {
    readonly missingHull: number;
    readonly repairCostPerHull: number;
    readonly fullRepairCost: number;
    readonly offers: readonly ShipyardOfferView[];
  } | null;
  readonly supplies: {
    readonly foodPrice: number;
    readonly waterPrice: number;
    readonly crewHireCost: number;
    readonly restCost: number;
    readonly foodPerDay: number;
    readonly waterPerDay: number;
  } | null;
  readonly ledgerRoutes: readonly RouteOpportunityView[];
  readonly worldEvents: readonly WorldEventView[];
  readonly tavern: {
    readonly rumors: readonly RumorSummaryView[];
    readonly availableOfficers: readonly OfficerSummaryView[];
    readonly hiredOfficers: readonly OfficerSummaryView[];
    readonly combinedBonuses: OfficerBonuses;
  };
  readonly diplomacy: {
    readonly falseFlagFactionId: FactionId | null;
    readonly letterOfMarque: { readonly patronFactionId: FactionId; readonly issuedDay: number } | null;
    readonly currentPortFactionId: FactionId | null;
    readonly currentPortTariff: {
      readonly buyDiscountPct: number;
      readonly sellBonusPct: number;
      readonly shipyardDiscountPct: number;
      readonly label: string;
    } | null;
    readonly currentPortRisk: {
      readonly score: number;
      readonly level: RouteRiskLevel;
      readonly label: string;
      readonly factors: readonly string[];
    } | null;
    readonly factions: readonly DiplomacyFactionView[];
    readonly activeWars: readonly { readonly a: FactionId; readonly b: FactionId; readonly status: FactionRelationStatus }[];
    readonly lastMacroAiDay: number;
    readonly recentDecisions: readonly { readonly day: number; readonly kind: string; readonly text: string }[];
  };
  readonly nearbyNpcFleets: readonly NearbyNpcView[];
  readonly activeEncounter: NearbyNpcView | null;
  readonly activeBattle: BattleView | null;
  readonly portsVisitedCount: number;
  readonly totalPortsCount: number;
  readonly stats: {
    readonly distanceSailed: number;
    readonly totalTradeProfit: number;
    readonly rescueCount: number;
    readonly galleonAcquired: boolean;
  };
  readonly recentLog: readonly { readonly day: number; readonly tone: string; readonly text: string }[];
  readonly diagnostics?: {
    readonly rngState: number;
    readonly dayProgress: number;
  };
}

export interface PortDirectoryEntry {
  readonly portId: PortId;
  readonly name: string;
  readonly englishName: string;
  readonly regionId: string;
  readonly factionId: FactionId;
  readonly isFreePort: boolean;
  readonly isOutlawPort: boolean;
  readonly canDockNow: boolean;
  readonly riskScore: number;
  readonly riskLevel: RouteRiskLevel;
  readonly culture: string;
  readonly x: number;
  readonly y: number;
  readonly distanceFromShip: number;
  readonly visited: boolean;
  readonly lastVisitedDay: number | null;
  readonly availableShips: readonly ShipId[];
  readonly knownPrices?: Readonly<
    Record<
      string,
      {
        readonly buyPrice: number;
        readonly sellPrice: number;
        readonly stock: number;
        readonly cause: PriceCause;
      }
    >
  >;
  readonly inspectorActualPrices?: Readonly<
    Record<
      string,
      {
        readonly buyPrice: number;
        readonly sellPrice: number;
        readonly stock: number;
        readonly targetStock: number;
        readonly cause: PriceCause;
        readonly isOrigin: boolean;
      }
    >
  >;
}

export interface VoyageAdvanceSummary {
  readonly daysElapsed: number;
  readonly distanceSailed: number;
  readonly avgWindFactor: number;
  readonly landCollisions: number;
  readonly rescuedToPortId: PortId | null;
  readonly arrivedPortId: PortId | null;
  readonly encounterFleetId: NpcFleetId | null;
  readonly falseFlagDetected: boolean;
  readonly hostileDockBlocked: boolean;
  readonly stopReason:
    | 'arrived'
    | 'rescued'
    | 'encounter'
    | 'hostile_port'
    | 'low_supplies'
    | 'time_limit'
    | 'no_route'
    | 'stuck'
    | 'docked'
    | 'plotted_only';
}

export interface PlaytestActionOutcome {
  readonly ok: boolean;
  readonly action: string;
  readonly summary: string;
  readonly error?: string;
  readonly details?: Readonly<Record<string, unknown>>;
  readonly observation: PlaytestObservation;
}

export interface PlaytestReport {
  readonly visibility: PlaytestVisibility;
  readonly generatedAtDay: number;
  readonly metrics: PlaytestTelemetry & {
    readonly totalTradeProfit: number;
    readonly distanceSailed: number;
    readonly finalDucats: number;
    readonly finalNetWorth: number;
    readonly portsVisitedCount: number;
    readonly totalPortsCount: number;
    readonly profitPerDay: number;
  };
  readonly notesByCategory: Readonly<Record<string, readonly TesterNote[]>>;
  readonly notes: readonly TesterNote[];
  readonly sentimentSummary: {
    readonly positive: number;
    readonly neutral: number;
    readonly negative: number;
  };
}
