import { describe, expect, it } from 'vitest';
import type { GoodId, PortId } from '../src/core/index.ts';
import {
  PLAYTEST_MCP_TOOLS,
  PlaytestSession,
  handleMcpMessage,
  parsePlaytestUrlConfig,
} from '../src/playtest/index.ts';

describe('PlaytestSession', () => {
  it('enforces fog-of-war in player mode and exposes actual prices in inspector mode', () => {
    const player = new PlaytestSession({ visibility: 'player', seed: 12345 });
    const playerObs = player.observe();
    expect(playerObs.visibility).toBe('player');
    expect(playerObs.diagnostics).toBeUndefined();

    const playerPorts = player.listPorts();
    const venicePlayer = playerPorts.find((p) => p.portId === ('venice' as PortId));
    expect(venicePlayer).toBeDefined();
    expect(venicePlayer?.visited).toBe(false);
    expect(venicePlayer?.knownPrices).toBeUndefined();
    expect(venicePlayer?.inspectorActualPrices).toBeUndefined();

    const lisbonPlayer = playerPorts.find((p) => p.portId === ('lisbon' as PortId));
    expect(lisbonPlayer?.visited).toBe(true);
    expect(lisbonPlayer?.knownPrices).toBeDefined();

    const inspector = new PlaytestSession({ visibility: 'inspector', seed: 12345 });
    const inspectorSame = new PlaytestSession({ visibility: 'inspector', seed: 12345 });
    const inspectorOther = new PlaytestSession({ visibility: 'inspector', seed: 54321 });
    expect(inspector.observe().diagnostics?.rngState).toBe(
      inspectorSame.observe().diagnostics?.rngState,
    );
    expect(inspector.observe().diagnostics?.rngState).not.toBe(
      inspectorOther.observe().diagnostics?.rngState,
    );
    const veniceInspector = inspector.listPorts().find((p) => p.portId === ('venice' as PortId));
    expect(veniceInspector?.inspectorActualPrices?.salt).toBeDefined();
  });

  it('completes a buy -> sail -> auto-dock -> sell trade voyage with telemetry', () => {
    const session = new PlaytestSession({
      visibility: 'player',
      startingPortId: 'lisbon' as PortId,
      seed: 42,
    });

    const buy = session.buy('salt' as GoodId, 10);
    expect(buy.ok).toBe(true);
    expect(buy.observation.ship.usedCargo).toBe(10);

    const sail = session.sailToPort('valencia' as PortId, {
      maxDays: 30,
      stopOnLowSupplyDays: 0,
      autoAvoidEncounters: true,
    });
    expect(sail.ok).toBe(true);
    expect(sail.details?.arrivedPortId).toBe('valencia');
    expect(sail.observation.status.kind).toBe('docked');
    expect(sail.observation.portsVisitedCount).toBe(2);

    const sell = session.sell('salt' as GoodId, 'all');
    expect(sell.ok).toBe(true);
    expect(sell.observation.ship.usedCargo).toBe(0);

    const report = session.getReport();
    expect(report.metrics.buys).toBe(1);
    expect(report.metrics.sells).toBe(1);
    expect(report.metrics.voyagesCompleted).toBe(1);
    expect(report.metrics.visitedPortOrder).toEqual(['lisbon', 'valencia']);
  });

  it('records failed action telemetry and supports save round-trip', () => {
    const session = new PlaytestSession({ startingPortId: 'lisbon' as PortId, seed: 99 });

    const dockWhileDocked = session.dock();
    expect(dockWhileDocked.ok).toBe(false);
    expect(dockWhileDocked.error).toBe('ALREADY_DOCKED');

    const sellNothing = session.sell('silk' as GoodId, 1);
    expect(sellNothing.ok).toBe(false);
    expect(sellNothing.error).toBe('INSUFFICIENT_CARGO');

    const exported = session.exportSave();
    const restored = session.importSave(exported);
    expect(restored.ok).toBe(true);

    const report = session.getReport();
    expect(report.metrics.failedActions['ALREADY_DOCKED']).toBe(1);
    expect(report.metrics.failedActions['INSUFFICIENT_CARGO']).toBe(1);
  });

  it('aggregates tester notes and sentiment counts in the report', () => {
    const session = new PlaytestSession({ startingPortId: 'lisbon' as PortId, seed: 7 });
    session.recordNote('ux', 'positive', 'Clear origin labels at Lisbon market.');
    session.recordNote('balance', 'negative', 'Salt profit margin feels tight on short legs.');
    session.recordNote('pacing', 'neutral', 'Starting ducats allow modest first load.');

    const report = session.getReport();
    expect(report.notes).toHaveLength(3);
    expect(report.sentimentSummary).toEqual({ positive: 1, neutral: 1, negative: 1 });
    expect(report.notesByCategory['ux']).toHaveLength(1);
  });

  it('preserves docked state on LAND_BLOCKED and marks current ship as non-purchasable', () => {
    const session = new PlaytestSession({ startingPortId: 'lisbon' as PortId, seed: 11 });
    const currentOffer = session.observe().shipyard?.offers.find((o) => o.isCurrent);
    expect(currentOffer?.netCost).toBe(0);
    expect(currentOffer?.affordable).toBe(false);

    const inland = session.sailToPoint(1030, 350);
    expect(inland.ok).toBe(false);
    expect(inland.error).toBe('LAND_BLOCKED');
    expect(inland.observation.status.kind).toBe('docked');
  });
});

describe('parsePlaytestUrlConfig', () => {
  it('parses playtest query parameters safely', () => {
    expect(parsePlaytestUrlConfig('')).toEqual({ enabled: false, visibility: 'player' });
    expect(parsePlaytestUrlConfig('?playtest=1&mode=inspector&seed=2026&port=venice')).toEqual({
      enabled: true,
      visibility: 'inspector',
      seed: 2026,
      startingPortId: 'venice',
    });
    expect(parsePlaytestUrlConfig('?playtest=true&seed=-5')).toEqual({
      enabled: true,
      visibility: 'player',
    });
  });
});

describe('MCP JSON-RPC handler', () => {
  it('handles initialize, notifications, ping, tools/list, and tools/call contracts', () => {
    const session = new PlaytestSession({ visibility: 'player', seed: 101 });

    const init = handleMcpMessage(session, {
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: {},
    });
    expect(init?.error).toBeUndefined();
    expect((init?.result as { protocolVersion: string }).protocolVersion).toBe('2024-11-05');

    const notif = handleMcpMessage(session, {
      jsonrpc: '2.0',
      method: 'notifications/initialized',
    });
    expect(notif).toBeNull();

    const ping = handleMcpMessage(session, { jsonrpc: '2.0', id: 2, method: 'ping' });
    expect(ping?.result).toEqual({});

    const list = handleMcpMessage(session, { jsonrpc: '2.0', id: 3, method: 'tools/list' });
    const tools = (list?.result as { tools: readonly { name: string }[] }).tools;
    expect(tools.length).toBe(PLAYTEST_MCP_TOOLS.length);

    const observe = handleMcpMessage(session, {
      jsonrpc: '2.0',
      id: 4,
      method: 'tools/call',
      params: { name: 'playtest_observe', arguments: {} },
    });
    const obsPayload = observe?.result as {
      content: readonly { type: string; text: string }[];
      isError?: boolean;
    };
    expect(obsPayload.isError).toBeUndefined();
    expect(JSON.parse(obsPayload.content[0]?.text ?? '{}').day).toBe(1);

    const unknownTool = handleMcpMessage(session, {
      jsonrpc: '2.0',
      id: 5,
      method: 'tools/call',
      params: { name: 'nonexistent_tool', arguments: {} },
    });
    const errPayload = unknownTool?.result as { isError?: boolean };
    expect(errPayload.isError).toBe(true);

    const unknownMethod = handleMcpMessage(session, {
      jsonrpc: '2.0',
      id: 6,
      method: 'foo/bar',
    });
    expect(unknownMethod?.error?.code).toBe(-32601);
  });
});
