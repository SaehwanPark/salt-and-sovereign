import type { GoodId, PortId, PriceCause, RoutePoint, ShipId } from '../core/index.ts';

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
  readonly cause: PriceCause;
  readonly causeLabel: string;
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
  readonly maxCargo: number;
  readonly maxHull: number;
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

export interface PlaytestObservation {
  readonly visibility: PlaytestVisibility;
  readonly day: number;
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
  readonly stopReason:
    | 'arrived'
    | 'rescued'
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
