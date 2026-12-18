import type { GameState, GoodId, PortId, ShipId, SpeedScale } from '../core/index.ts';
import type { PortTabId } from '../ui/port/PortOverlay.tsx';
import type {
  PlaytestObservation,
  PlaytestReport,
  PlaytestVisibility,
  TesterNote,
  TesterNoteCategory,
  TesterSentiment,
} from './types.ts';

export interface PlaytestUrlConfig {
  readonly enabled: boolean;
  readonly visibility: PlaytestVisibility;
  readonly seed?: number;
  readonly startingPortId?: PortId;
}

export interface BrowserPlaytestApi {
  readonly version: '1';
  readonly visibility: PlaytestVisibility;
  readonly getState: () => GameState;
  readonly observe: () => PlaytestObservation;
  readonly startNewGame: (portId?: PortId, seed?: number) => void;
  readonly setTab: (tab: PortTabId) => void;
  readonly peekMap: () => void;
  readonly reopenPort: () => void;
  readonly buy: (goodId: GoodId, qty: number) => void;
  readonly sell: (goodId: GoodId, qty: number) => void;
  readonly buyShip: (shipId: ShipId) => void;
  readonly repair: (points?: number) => void;
  readonly buySupply: (kind: 'food' | 'water', qty: number) => void;
  readonly adjustCrew: (delta: number) => void;
  readonly rest: () => void;
  readonly setSail: () => void;
  readonly sailToPort: (portId: PortId) => void;
  readonly sailToPoint: (worldX: number, worldY: number) => void;
  readonly clearRoute: () => void;
  readonly dock: () => void;
  readonly setSpeed: (scale: SpeedScale) => void;
  readonly recordNote: (
    category: TesterNoteCategory,
    sentiment: TesterSentiment,
    text: string,
  ) => TesterNote;
  readonly getNotes: () => readonly TesterNote[];
  readonly getReport: () => PlaytestReport;
}

declare global {
  interface Window {
    __SALT_PLAYTEST__?: BrowserPlaytestApi;
  }
}

export function parsePlaytestUrlConfig(search: string): PlaytestUrlConfig {
  const params = new URLSearchParams(search);
  const rawEnabled = params.get('playtest');
  const enabled = rawEnabled === '1' || rawEnabled === 'true';
  const rawMode = params.get('mode');
  const visibility: PlaytestVisibility = rawMode === 'inspector' ? 'inspector' : 'player';

  const rawSeed = params.get('seed');
  let seed: number | undefined;
  if (rawSeed !== null) {
    const parsed = Number(rawSeed);
    if (Number.isFinite(parsed) && parsed >= 0) {
      seed = Math.floor(parsed) >>> 0;
    }
  }

  const rawPort = params.get('port');
  const startingPortId = rawPort && rawPort.trim().length > 0 ? (rawPort.trim() as PortId) : undefined;

  return {
    enabled,
    visibility,
    ...(seed !== undefined ? { seed } : {}),
    ...(startingPortId ? { startingPortId } : {}),
  };
}

export function mountBrowserPlaytestBridge(api: BrowserPlaytestApi): () => void {
  window.__SALT_PLAYTEST__ = api;
  return () => {
    if (window.__SALT_PLAYTEST__ === api) {
      delete window.__SALT_PLAYTEST__;
    }
  };
}
