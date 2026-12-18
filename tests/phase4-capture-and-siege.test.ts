import { describe, expect, it } from 'vitest';
import {
  assistPortSiege,
  createInitialGameState,
  evaluateFactionUtility,
  getFactionPorts,
  getPortOwnerId,
  getSiegeOpportunity,
  loadStaticGameData,
  parseSaveJson,
  runBlockade,
  serializeSave,
} from '../src/core/index.ts';
import type { FactionId, GameState, PortId, WorldEvent } from '../src/core/index.ts';

const data = loadStaticGameData();

function withBlockade(
  state: GameState,
  portId: PortId,
  sourceFactionId: FactionId,
): GameState {
  const blockade: WorldEvent = {
    id: state.nextEventId,
    kind: 'blockade',
    portId,
    goodIds: [],
    priceMultiplier: 1.32,
    label: '항구 봉쇄',
    description: `${portId} 봉쇄 테스트`,
    startDay: state.day,
    durationDays: 12,
    sourceFactionId,
  };
  return {
    ...state,
    worldEvents: [...state.worldEvents, blockade],
    nextEventId: state.nextEventId + 1,
  };
}

describe('Phase 4 dynamic port capture, siege assist, and blockade running', () => {
  it('protects free/outlaw ports and a faction last remaining port from capture', () => {
    const ragusa = 'ragusa' as PortId;
    const base = createInitialGameState(data, { startingPortId: ragusa, seed: 100 });
    const blockadedFree = withBlockade(
      { ...base, ducats: 5000 },
      ragusa,
      'venice' as FactionId,
    );

    const oppFree = getSiegeOpportunity(blockadedFree, data, ragusa);
    expect(oppFree).not.toBeNull();
    expect(oppFree?.canAssistSiege).toBe(false);
    const resFree = assistPortSiege(blockadedFree, data, ragusa);
    expect(resFree.ok).toBe(false);
    if (!resFree.ok) expect(resFree.error).toBe('CANNOT_CAPTURE_PORT');

    // Genoa starts with only 1 port ('genoa') -> protected as last port.
    const genoa = 'genoa' as PortId;
    const atGenoa = createInitialGameState(data, { startingPortId: genoa, seed: 100 });
    const blockadedLast = withBlockade(
      { ...atGenoa, ducats: 5000 },
      genoa,
      'spain' as FactionId,
    );
    const oppLast = getSiegeOpportunity(blockadedLast, data, genoa);
    expect(oppLast?.canAssistSiege).toBe(false);
    const resLast = assistPortSiege(blockadedLast, data, genoa);
    expect(resLast.ok).toBe(false);
    if (!resLast.ok) expect(resLast.error).toBe('LAST_PORT_PROTECTED');
  });

  it('flips port sovereignty on player siege assist and persists through v4 save round-trip', () => {
    // Spain starts with multiple ports (seville, valencia, naples, havana) and is at war with France.
    const valencia = 'valencia' as PortId;
    const france = 'france' as FactionId;
    const spain = 'spain' as FactionId;
    const start = createInitialGameState(data, { startingPortId: valencia, seed: 2026 });
    expect(getPortOwnerId(start.diplomacy, data, valencia)).toBe(spain);

    const blockaded = withBlockade({ ...start, ducats: 4000 }, valencia, france);
    const assisted = assistPortSiege(blockaded, data, valencia);
    expect(assisted.ok).toBe(true);
    if (!assisted.ok) return;

    const after = assisted.value.state;
    expect(assisted.value.newOwnerId).toBe(france);
    expect(getPortOwnerId(after.diplomacy, data, valencia)).toBe(france);
    expect(after.stats.portsCaptured).toBe(1);
    expect(after.worldEvents.some((e) => e.kind === 'blockade' && e.portId === valencia)).toBe(false);
    expect(getFactionPorts(data, france, after.diplomacy).some((p) => p.id === valencia)).toBe(true);

    // Save/load preserves dynamic port sovereignty.
    const raw = serializeSave(after, '2026-12-18T00:00:00.000Z');
    const loaded = parseSaveJson(raw, data);
    expect(loaded.ok).toBe(true);
    if (!loaded.ok) return;
    expect(getPortOwnerId(loaded.value.state.diplomacy, data, valencia)).toBe(france);
    expect(loaded.value.state.stats.portsCaptured).toBe(1);
  });

  it('allows running a blockade with speed-scaled odds and no hull soft-lock', () => {
    const valencia = 'valencia' as PortId;
    const base = createInitialGameState(data, { startingPortId: valencia, seed: 7 });
    const blockaded = withBlockade({ ...base, ducats: 1000 }, valencia, 'france' as FactionId);

    const res = runBlockade(blockaded, data, valencia);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.value.state.ship.hull).toBeGreaterThanOrEqual(12);
    if (res.value.succeeded) {
      expect(res.value.state.stats.blockadesBroken).toBe(1);
      expect(res.value.state.worldEvents.some((e) => e.kind === 'blockade' && e.portId === valencia)).toBe(false);
    } else {
      expect(res.value.hullDamage).toBeGreaterThan(0);
    }
  });

  it('scores Macro AI capture utility when a warring enemy port is blockaded', () => {
    const valencia = 'valencia' as PortId;
    const france = 'france' as FactionId;
    const base = createInitialGameState(data, { startingPortId: valencia, seed: 123 });
    const blockaded = withBlockade(base, valencia, france);
    const candidates = evaluateFactionUtility(blockaded, data, france);
    const captureCand = candidates.find((c) => c.kind === 'capture' && c.targetPortId === valencia);
    expect(captureCand).toBeDefined();
    expect(captureCand?.score).toBeGreaterThan(60);
  });
});
