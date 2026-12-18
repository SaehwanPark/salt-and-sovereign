import { describe, expect, it } from 'vitest';
import {
  buyGood,
  createInitialGameState,
  loadStaticGameData,
  parseSaveJson,
  serializeSave,
  WORLD_CONSTANTS,
} from '../src/core/index.ts';
import type { GoodId } from '../src/core/index.ts';

const data = loadStaticGameData();

describe('versioned save/load schema', () => {
  it('round-trips valid game state faithfully', () => {
    const start = createInitialGameState(data);
    const traded = buyGood(start, data, 'salt' as GoodId, 8);
    expect(traded.ok).toBe(true);
    if (!traded.ok) return;

    const json = serializeSave(traded.value.state, '2026-12-18T12:00:00Z');
    const parsed = parseSaveJson(json, data);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    expect(parsed.value.schemaVersion).toBe(WORLD_CONSTANTS.SCHEMA_VERSION);
    expect(parsed.value.state.ducats).toBe(traded.value.state.ducats);
    expect(parsed.value.state.ship.cargo.salt?.quantity).toBe(8);
  });

  it('rejects malformed JSON, unsupported versions, and unknown entity IDs', () => {
    expect(parseSaveJson('{not-json', data).ok).toBe(false);

    const start = createInitialGameState(data);
    const valid = JSON.parse(serializeSave(start, '2026-12-18T12:00:00Z')) as Record<string, unknown>;

    const wrongVersion = { ...valid, schemaVersion: 999 };
    expect(parseSaveJson(JSON.stringify(wrongVersion), data).ok).toBe(false);

    const stateObj = valid.state as Record<string, unknown>;
    const shipObj = stateObj.ship as Record<string, unknown>;
    const badShip = {
      ...valid,
      state: { ...stateObj, ship: { ...shipObj, shipId: 'spaceship' } },
    };
    expect(parseSaveJson(JSON.stringify(badShip), data).ok).toBe(false);
  });

  it('backfills missing port or good market entries for future regional expansions', () => {
    const start = createInitialGameState(data);
    const serialized = JSON.parse(serializeSave(start, '2026-12-18T12:00:00Z')) as {
      state: { markets: Record<string, Record<string, unknown>> };
    };
    delete serialized.state.markets.alexandria;
    if (serialized.state.markets.lisbon) {
      delete serialized.state.markets.lisbon.spices;
    }

    const loaded = parseSaveJson(JSON.stringify(serialized), data);
    expect(loaded.ok).toBe(true);
    if (!loaded.ok) return;
    expect(loaded.value.state.markets.alexandria?.spices?.stock).toBeGreaterThan(0);
    expect(loaded.value.state.markets.lisbon?.spices?.stock).toBeGreaterThan(0);
  });
});
