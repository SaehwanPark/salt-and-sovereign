import { describe, expect, it } from 'vitest';
import {
  advanceMacroFactionAi,
  applyCombatDiplomacyRipple,
  areFactionsAtWar,
  buyGood,
  canDockAtPort,
  canPrivateerLegallyTarget,
  checkFalseFlagDetection,
  computePortRisk,
  convertPrivateersToPirates,
  createBlockadeEvent,
  createInitialGameState,
  describeAttackConsequence,
  dockAtPort,
  evaluateFactionUtility,
  findHostileEncounter,
  findLegalPrivateerTarget,
  getMajorFactions,
  getPardonCost,
  getPortPriceQuote,
  getQuoteContextForState,
  isFleetHostileToPlayer,
  loadStaticGameData,
  pardonWithFaction,
  parseSaveJson,
  relationKey,
  resignLetterOfMarque,
  serializeSave,
  setFalseFlag,
  signLetterOfMarque,
  validateStaticGameData,
  WORLD_CONSTANTS,
} from '../src/core/index.ts';
import type { FactionId, GameState, GoodId, NpcFleetState, PortId } from '../src/core/index.ts';

const data = loadStaticGameData();

function setAllMajorRep(state: GameState, rep: number, bounty = 0): GameState {
  const playerRelations: Record<string, { reputation: number; bounty: number }> = {};
  for (const f of getMajorFactions(data)) {
    playerRelations[f.id] = { reputation: rep, bounty };
  }
  return {
    ...state,
    diplomacy: {
      ...state.diplomacy,
      playerRelations,
    },
  };
}

describe('Phase 3 faction data & soft-lock invariants', () => {
  it('loads valid factions, links all ports, and enforces at least one free/outlaw escape port', () => {
    const majors = getMajorFactions(data);
    expect(majors.length).toBeGreaterThanOrEqual(4);
    expect(data.ports.some((p) => p.isOutlawPort)).toBe(true);
    expect(data.ports.some((p) => p.isFreePort)).toBe(true);

    // Rejects port dataset with zero free/outlaw ports when factions are defined.
    const noEscapePorts = data.ports.map((p) => ({
      ...p,
      isFreePort: false,
      isOutlawPort: false,
    }));
    const bad = validateStaticGameData({
      regions: data.regions,
      factions: data.factions,
      goods: data.goods,
      ships: data.ships,
      ports: noEscapePorts,
      officers: data.officers,
      waypoints: data.waypoints,
      geometry: data.geometry,
    });
    expect(bad.ok).toBe(false);
  });

  it('keeps outlaw and free ports dockable and pardonable even at minimum (-100) hostility with every major power', () => {
    const base = createInitialGameState(data, { startingPortId: 'tunis' as PortId, seed: 77 });
    const hated = { ...setAllMajorRep(base, -100, 1200), ducats: 8000 };

    // Regular major port (lisbon) rejects direct docking without false flag.
    const lisbon = data.portsById.get('lisbon' as PortId)!;
    const atLisbon = { ...hated, status: { kind: 'sailing' as const, nearestPortId: lisbon.id, canDockPortId: lisbon.id }, ship: { ...hated.ship, x: lisbon.x, y: lisbon.y } };
    expect(canDockAtPort(atLisbon, data, lisbon.id).allowed).toBe(false);
    expect(dockAtPort(atLisbon, data, lisbon.id).ok).toBe(false);

    // Escape safeguard 1: Outlaw (tunis) and Free (ragusa) ports ALWAYS allow docking.
    expect(canDockAtPort(hated, data, 'tunis' as PortId).allowed).toBe(true);
    expect(canDockAtPort(hated, data, 'ragusa' as PortId).allowed).toBe(true);

    // Escape safeguard 2: Pardon broker at outlaw port resets Portugal hostility to neutral (0).
    const cost = getPardonCost(hated, 'portugal');
    expect(cost).toBeGreaterThan(0);
    const pardoned = pardonWithFaction(hated, data, 'portugal' as FactionId);
    expect(pardoned.ok).toBe(true);
    if (!pardoned.ok) return;
    expect(pardoned.value.state.diplomacy.playerRelations.portugal?.reputation).toBe(0);
    expect(pardoned.value.state.diplomacy.playerRelations.portugal?.bounty).toBe(0);
    expect(pardoned.value.state.stats.bountyPaid).toBe(cost);
    expect(canDockAtPort(pardoned.value.state, data, 'lisbon' as PortId).allowed).toBe(true);

    // Escape safeguard 3: False flag allows smuggling into hostile Spain port (seville).
    const flagged = setFalseFlag(hated, data, 'spain' as FactionId);
    expect(flagged.ok).toBe(true);
    if (!flagged.ok) return;
    const sevillePerm = canDockAtPort(flagged.value, data, 'seville' as PortId);
    expect(sevillePerm.allowed).toBe(true);
    expect(sevillePerm.smuggled).toBe(true);
  });
});

describe('Phase 3 Navy / Privateer / Pirate IFF & Letter of Marque rules', () => {
  it('ensures privateers only legally target warring nations and never peaceful ones', () => {
    const start = createInitialGameState(data, { seed: 101 });
    // Spain and France start at war; Portugal and Venice are at peace.
    expect(areFactionsAtWar(start.diplomacy, 'spain', 'france')).toBe(true);
    expect(canPrivateerLegallyTarget(start.diplomacy, 'spain', 'france')).toBe(true);
    expect(canPrivateerLegallyTarget(start.diplomacy, 'spain', 'portugal')).toBe(false);
    expect(canPrivateerLegallyTarget(start.diplomacy, 'spain', 'venice')).toBe(false);
    expect(canPrivateerLegallyTarget(start.diplomacy, 'spain', 'pirates')).toBe(true);

    const spainPriv: NpcFleetState = {
      ...start.npcFleets[0]!,
      kind: 'privateer',
      factionId: 'spain' as FactionId,
    };
    const portugalMerch: NpcFleetState = {
      ...start.npcFleets[0]!,
      id: 'npc_test_pt' as NpcFleetState['id'],
      kind: 'merchant',
      factionId: 'portugal' as FactionId,
    };
    const franceMerch: NpcFleetState = {
      ...start.npcFleets[0]!,
      id: 'npc_test_fr' as NpcFleetState['id'],
      kind: 'merchant',
      factionId: 'france' as FactionId,
    };

    expect(findLegalPrivateerTarget(spainPriv, [portugalMerch], start.diplomacy)).toBeNull();
    expect(findLegalPrivateerTarget(spainPriv, [portugalMerch, franceMerch], start.diplomacy)?.id).toBe(
      franceMerch.id,
    );
  });

  it('applies distinct diplomatic ripples for pirate hunting, legal marque raids, illegal attacks, and patron betrayal', () => {
    const base = createInitialGameState(data, { seed: 55 });
    const withRep: GameState = {
      ...base,
      ducats: 3000,
      diplomacy: {
        ...base.diplomacy,
        playerRelations: {
          ...base.diplomacy.playerRelations,
          spain: { reputation: 25, bounty: 0 },
        },
      },
    };

    // Pirate hunt raises all major factions' rep with zero bounty.
    const pirate = withRep.npcFleets.find((f) => f.kind === 'pirate')!;
    const pirateConseq = describeAttackConsequence(withRep, data, pirate);
    expect(pirateConseq.legality).toBe('pirate_hunt');
    expect(pirateConseq.bountyDelta).toBeNull();
    const afterPirate = applyCombatDiplomacyRipple(withRep, data, pirate);
    expect(afterPirate.diplomacy.playerRelations.spain?.reputation).toBeGreaterThan(25);
    expect(afterPirate.diplomacy.playerRelations.france?.reputation).toBeGreaterThan(0);

    // Sign Letter of Marque with Spain.
    const signedRes = signLetterOfMarque(withRep, data, 'spain' as FactionId);
    expect(signedRes.ok).toBe(true);
    if (!signedRes.ok) return;
    const licensed = signedRes.value;

    // Attacking French vessel (at war with Spain) is legal and boosts Spain rep.
    const franceNavy: NpcFleetState = {
      ...pirate,
      id: 'npc_fr_navy' as NpcFleetState['id'],
      kind: 'navy',
      factionId: 'france' as FactionId,
      name: '프랑스 해군',
    };
    const marqueRipple = applyCombatDiplomacyRipple(licensed, data, franceNavy);
    expect(describeAttackConsequence(licensed, data, franceNavy).legality).toBe('legal_marque');
    expect(marqueRipple.diplomacy.playerRelations.spain!.reputation).toBeGreaterThan(
      licensed.diplomacy.playerRelations.spain!.reputation,
    );
    expect(marqueRipple.diplomacy.letterOfMarque?.patronFactionId).toBe('spain');

    // Attacking patron's own navy revokes Letter of Marque and adds bounty.
    const spainNavy: NpcFleetState = {
      ...franceNavy,
      factionId: 'spain' as FactionId,
      name: '에스파냐 해군',
    };
    const betrayRipple = applyCombatDiplomacyRipple(licensed, data, spainNavy);
    expect(betrayRipple.diplomacy.letterOfMarque).toBeNull();
    expect(betrayRipple.diplomacy.playerRelations.spain!.bounty).toBeGreaterThan(0);

    // Resigning works cleanly too.
    expect(resignLetterOfMarque(licensed, data).ok).toBe(true);
  });

  it('uses faction IFF for hostile encounter detection and false-flag shielding', () => {
    const base = createInitialGameState(data, { seed: 12 });
    const spainNavy: NpcFleetState = {
      ...base.npcFleets.find((f) => f.kind === 'pirate')!,
      id: 'npc_es_navy' as NpcFleetState['id'],
      kind: 'navy',
      factionId: 'spain' as FactionId,
      x: 100,
      y: 100,
      cooldownUntilDay: 0,
    };

    // Neutral player is NOT ambushed by Spain navy.
    expect(isFleetHostileToPlayer(spainNavy, base.diplomacy)).toBe(false);
    expect(findHostileEncounter([spainNavy], 100, 100, 1, 40, base.diplomacy)).toBeNull();

    // Hostile player IS ambushed by Spain navy.
    const hated = setAllMajorRep(base, -80);
    expect(isFleetHostileToPlayer(spainNavy, hated.diplomacy)).toBe(true);
    expect(findHostileEncounter([spainNavy], 100, 100, 1, 40, hated.diplomacy)?.id).toBe(spainNavy.id);

    // Hoisting Spain false flag temporarily shields from automatic hostile ambush.
    const disguised = setFalseFlag(hated, data, 'spain' as FactionId);
    expect(disguised.ok).toBe(true);
    if (!disguised.ok) return;
    expect(isFleetHostileToPlayer(spainNavy, disguised.value.diplomacy)).toBe(false);
  });
});

describe('Phase 3 Macro Utility AI, privateer conversion, economy & v3 save migration', () => {
  it('converts unemployed privateers to pirates when warring nations sign peace', () => {
    const base = createInitialGameState(data, { seed: 303 });
    const peaceDiplomacy = {
      ...base.diplomacy,
      relations: {
        ...base.diplomacy.relations,
        [relationKey('spain', 'france')]: { score: 0, status: 'peace' as const, sinceDay: 10 },
      },
    };
    const privA: NpcFleetState = {
      ...base.npcFleets[0]!,
      id: 'npc_priv_es' as NpcFleetState['id'],
      kind: 'privateer',
      factionId: 'spain' as FactionId,
      name: '에스파냐 사략선',
    };
    const privOther: NpcFleetState = {
      ...base.npcFleets[0]!,
      id: 'npc_priv_pt' as NpcFleetState['id'],
      kind: 'privateer',
      factionId: 'portugal' as FactionId,
      name: '포르투갈 사략선',
    };

    const res = convertPrivateersToPirates(
      [privA, privOther],
      'spain' as FactionId,
      'france' as FactionId,
      peaceDiplomacy,
      data,
      42,
    );
    expect(res.convertedCount).toBe(1);
    expect(res.fleets.find((f) => f.id === privA.id)?.kind).toBe('pirate');
    expect(res.fleets.find((f) => f.id === privA.id)?.factionId).toBe('pirates');
    expect(res.fleets.find((f) => f.id === privOther.id)?.kind).toBe('privateer');
  });

  it('runs deterministic Macro Utility AI cycles, impacts prices & port risk, and preserves no-same-port arbitrage', () => {
    const start = createInitialGameState(data, { seed: 888 });
    const ranked = evaluateFactionUtility(start, data, 'spain' as FactionId);
    expect(ranked.length).toBeGreaterThan(0);
    expect(ranked[0]!.score).toBeGreaterThanOrEqual(ranked[ranked.length - 1]!.score);

    const step = advanceMacroFactionAi(start, data, 10);
    expect(step.diplomacy.lastMacroAiDay).toBe(10);
    expect(step.diplomacy.recentDecisions.length).toBeGreaterThanOrEqual(start.diplomacy.recentDecisions.length);

    // Blockade spikes port risk and prices strictly within safe bounds.
    const blockade = createBlockadeEvent(
      99,
      'genoa' as PortId,
      '제노바',
      '프랑스',
      'france' as FactionId,
      1,
      12,
      data,
    );
    const blockadedState: GameState = {
      ...start,
      worldEvents: [...start.worldEvents, blockade],
      diplomacy: {
        ...start.diplomacy,
        playerRelations: {
          ...start.diplomacy.playerRelations,
          genoa: { reputation: 90, bounty: 0 }, // Allied discounts stacked!
        },
      },
    };
    expect(computePortRisk(blockadedState, data, 'genoa' as PortId).score).toBeGreaterThan(
      computePortRisk(start, data, 'genoa' as PortId).score,
    );

    const ctx = getQuoteContextForState(blockadedState, data, 'genoa' as PortId);
    for (const good of data.goods) {
      const entry = blockadedState.markets.genoa![good.id]!;
      const quote = getPortPriceQuote(entry, good.id, ctx);
      expect(quote.sellPrice).toBeLessThan(quote.buyPrice);
    }
  });

  it('round-trips v3 diplomacy state and cleanly migrates legacy v2 saves without data loss', () => {
    const base = createInitialGameState(data, { seed: 404 });
    const flagged = setFalseFlag(base, data, 'venice' as FactionId);
    expect(flagged.ok).toBe(true);
    if (!flagged.ok) return;
    const traded = buyGood(flagged.value, data, 'salt' as GoodId, 4);
    expect(traded.ok).toBe(true);
    if (!traded.ok) return;

    const jsonV3 = serializeSave(traded.value.state, '2026-12-18T16:00:00Z');
    const loadedV3 = parseSaveJson(jsonV3, data);
    expect(loadedV3.ok).toBe(true);
    if (!loadedV3.ok) return;
    expect(loadedV3.value.schemaVersion).toBe(WORLD_CONSTANTS.SCHEMA_VERSION);
    expect(loadedV3.value.state.diplomacy.falseFlagFactionId).toBe('venice');

    // Simulate legacy v2 save (no diplomacy field, no factionId on fleets).
    const rawObj = JSON.parse(jsonV3) as {
      schemaVersion: number;
      state: Record<string, unknown> & { npcFleets: Record<string, unknown>[] };
    };
    rawObj.schemaVersion = 2;
    delete rawObj.state.diplomacy;
    rawObj.state.npcFleets = rawObj.state.npcFleets.map((f) => {
      const copy = { ...f };
      delete copy.factionId;
      return copy;
    });

    const migrated = parseSaveJson(JSON.stringify(rawObj), data);
    expect(migrated.ok).toBe(true);
    if (!migrated.ok) return;
    expect(migrated.value.schemaVersion).toBe(WORLD_CONSTANTS.SCHEMA_VERSION);
    expect(Object.keys(migrated.value.state.diplomacy.factions).length).toBeGreaterThanOrEqual(4);
    expect(migrated.value.state.npcFleets[0]?.factionId).toBeTruthy();
  });

  it('skips false-flag detection near neutral same-flag navy and varies macro AI beyond pirate hunts', () => {
    const base = createInitialGameState(data, { seed: 42 });
    const flagged = setFalseFlag(base, data, 'portugal' as FactionId);
    expect(flagged.ok).toBe(true);
    if (!flagged.ok) return;

    const ptNavy: NpcFleetState = {
      ...flagged.value.npcFleets.find((f) => f.kind === 'navy')!,
      factionId: 'portugal' as FactionId,
      x: flagged.value.ship.x + 15,
      y: flagged.value.ship.y,
    };
    const det = checkFalseFlagDetection(flagged.value, ptNavy);
    expect(det.detected).toBe(false);

    // Run 120 macro AI days and verify diplomacy executes diverse actions (not only pirate_hunt).
    let s = base;
    const kinds = new Set<string>();
    for (let day = 6; day <= 120; day += 5) {
      const r = advanceMacroFactionAi(s, data, day);
      const top = r.diplomacy.recentDecisions[0];
      if (top && top.day === day) kinds.add(top.kind);
      s = {
        ...s,
        day,
        rngState: r.rngState,
        diplomacy: r.diplomacy,
        worldEvents: r.worldEvents,
        rumors: r.rumors,
        npcFleets: r.npcFleets,
        nextEventId: r.nextEventId,
        nextRumorId: r.nextRumorId,
        nextNpcFleetId: r.nextNpcFleetId,
      };
    }
    expect(kinds.size).toBeGreaterThanOrEqual(3);
  });
});
