import { computeOfficerBonuses } from '../fleet/officers.ts';
import { clamp, distance } from '../geometry.ts';
import { isEventActiveOnDay } from '../economy/events.ts';
import { nextRandom } from '../rng.ts';
import { err, ok, WORLD_CONSTANTS } from '../types.ts';
import type {
  DiplomacyState,
  FactionDef,
  FactionId,
  FactionRelation,
  FactionState,
  GameState,
  NpcFleetState,
  PlayerFactionRelation,
  PlayerStanding,
  PortDef,
  PortId,
  Result,
  RouteRiskLevel,
  StaticGameData,
  WorldEvent,
} from '../types.ts';

export type DiplomacyError =
  | 'NOT_DOCKED'
  | 'UNKNOWN_FACTION'
  | 'NOT_MAJOR_FACTION'
  | 'HOSTILE_FACTION'
  | 'INSUFFICIENT_REPUTATION'
  | 'INSUFFICIENT_FUNDS'
  | 'NO_MARQUE'
  | 'ALREADY_AT_PEACE'
  | 'PARDON_NOT_AVAILABLE'
  | 'SAME_FLAG'
  | 'NO_ACTIVE_BLOCKADE'
  | 'NOT_NEAR_PORT'
  | 'CANNOT_CAPTURE_PORT'
  | 'LAST_PORT_PROTECTED';

export function relationKey(a: FactionId | string, b: FactionId | string): string {
  return a < b ? `${a}::${b}` : `${b}::${a}`;
}

export function getMajorFactions(data: StaticGameData): readonly FactionDef[] {
  return data.factions.filter((f) => f.isMajor);
}

export function getPortOwnerId(
  diplomacy: DiplomacyState,
  data: StaticGameData,
  portId: PortId | string,
): FactionId {
  const override = diplomacy.portOwners[portId];
  if (override && data.factionsById.has(override)) return override;
  const port = data.portsById.get(portId as PortId);
  return port?.factionId ?? ('free' as FactionId);
}

export function getFactionPorts(
  data: StaticGameData,
  factionId: FactionId | string,
  diplomacy?: DiplomacyState,
): readonly PortDef[] {
  return data.ports.filter((p) => {
    const owner = diplomacy ? getPortOwnerId(diplomacy, data, p.id) : p.factionId;
    return owner === factionId;
  });
}

export function getPlayerStanding(reputation: number): PlayerStanding {
  if (reputation <= WORLD_CONSTANTS.HOSTILE_REP_THRESHOLD) return 'hostile';
  if (reputation >= WORLD_CONSTANTS.ALLIED_REP_THRESHOLD) return 'allied';
  if (reputation >= WORLD_CONSTANTS.FRIENDLY_REP_THRESHOLD) return 'friendly';
  return 'neutral';
}

export function getStandingLabel(standing: PlayerStanding): string {
  switch (standing) {
    case 'hostile':
      return '적대';
    case 'neutral':
      return '중립';
    case 'friendly':
      return '우호';
    case 'allied':
      return '동맹';
  }
}

export function getRelationStatusLabel(status: FactionRelation['status']): string {
  switch (status) {
    case 'war':
      return '전쟁';
    case 'peace':
      return '평화';
    case 'alliance':
      return '동맹';
  }
}

export function createInitialDiplomacyState(data: StaticGameData): DiplomacyState {
  const majors = getMajorFactions(data);
  const factions: Record<string, FactionState> = {};
  const playerRelations: Record<string, PlayerFactionRelation> = {};
  const relations: Record<string, FactionRelation> = {};

  for (const f of majors) {
    factions[f.id] = {
      id: f.id,
      treasury: f.initialTreasury,
      navalStrength: f.initialNavalStrength,
      privateerCount: 0,
      lastActionDay: 1,
      lastActionSummary: '항로 순찰 및 교역 보호',
    };
    playerRelations[f.id] = { reputation: 0, bounty: 0 };
  }

  for (let i = 0; i < majors.length; i++) {
    const a = majors[i]!;
    for (let j = i + 1; j < majors.length; j++) {
      const b = majors[j]!;
      const rawScore = a.initialRelations[b.id] ?? b.initialRelations[a.id] ?? 0;
      const score = clamp(Math.round(rawScore), -100, 100);
      const status: FactionRelation['status'] =
        score <= -55 ? 'war' : score >= 60 ? 'alliance' : 'peace';
      relations[relationKey(a.id, b.id)] = { score, status, sinceDay: 1 };
    }
  }

  const portOwners: Record<string, FactionId> = {};
  for (const p of data.ports) {
    portOwners[p.id] = p.factionId;
  }

  return {
    factions,
    relations,
    playerRelations,
    portOwners,
    letterOfMarque: null,
    falseFlagFactionId: null,
    lastMacroAiDay: 1,
    recentDecisions: [
      {
        id: 1,
        day: 1,
        factionId: 'spain' as FactionId,
        targetFactionId: 'france' as FactionId,
        kind: 'war',
        text: '에스파냐 왕국과 프랑스 왕국이 서지중해 패권을 두고 교전 중입니다.',
      },
    ],
    nextDecisionId: 2,
  };
}

export function getFactionRelation(
  diplomacy: DiplomacyState,
  a: FactionId | string,
  b: FactionId | string,
): FactionRelation {
  if (a === b) return { score: 100, status: 'alliance', sinceDay: 1 };
  const entry = diplomacy.relations[relationKey(a, b)];
  return entry ?? { score: 0, status: 'peace', sinceDay: 1 };
}

export function areFactionsAtWar(
  diplomacy: DiplomacyState,
  a: FactionId | string,
  b: FactionId | string,
): boolean {
  if (a === b) return false;
  return getFactionRelation(diplomacy, a, b).status === 'war';
}

export function areFactionsAllied(
  diplomacy: DiplomacyState,
  a: FactionId | string,
  b: FactionId | string,
): boolean {
  if (a === b) return true;
  return getFactionRelation(diplomacy, a, b).status === 'alliance';
}

export function getFactionsAtWarWith(
  diplomacy: DiplomacyState,
  factionId: FactionId | string,
  data: StaticGameData,
): readonly FactionDef[] {
  return getMajorFactions(data).filter(
    (other) => other.id !== factionId && areFactionsAtWar(diplomacy, factionId, other.id),
  );
}

export function getPlayerRelation(
  diplomacy: DiplomacyState,
  factionId: FactionId | string,
): PlayerFactionRelation & { readonly standing: PlayerStanding } {
  const rel = diplomacy.playerRelations[factionId] ?? { reputation: 0, bounty: 0 };
  return {
    reputation: rel.reputation,
    bounty: rel.bounty,
    standing: getPlayerStanding(rel.reputation),
  };
}

export function getActiveBlockadeForPort(
  worldEvents: readonly WorldEvent[],
  portId: PortId | string,
  day: number,
): WorldEvent | null {
  for (const ev of worldEvents) {
    if (ev.kind === 'blockade' && ev.portId === portId && isEventActiveOnDay(ev, day)) {
      return ev;
    }
  }
  return null;
}

export function isPortInWarZone(
  state: GameState,
  data: StaticGameData,
  portId: PortId | string,
): boolean {
  const port = data.portsById.get(portId as PortId);
  if (!port) return false;
  const ownerId = getPortOwnerId(state.diplomacy, data, port.id);
  const faction = data.factionsById.get(ownerId);
  if (!faction?.isMajor) return false;
  return getFactionsAtWarWith(state.diplomacy, faction.id, data).length > 0;
}

export interface TariffAdjustment {
  readonly buyDiscountPct: number;
  readonly sellBonusPct: number;
  readonly shipyardDiscountPct: number;
  readonly label: string;
}

export function getPortTariffAdjustment(
  state: GameState,
  data: StaticGameData,
  portId: PortId | string,
): TariffAdjustment {
  const port = data.portsById.get(portId as PortId);
  if (!port) return { buyDiscountPct: 0, sellBonusPct: 0, shipyardDiscountPct: 0, label: '표준 관세' };
  if (port.isOutlawPort) {
    return { buyDiscountPct: 0, sellBonusPct: 0, shipyardDiscountPct: 0, label: '무법 자유거래' };
  }
  if (port.isFreePort) {
    return { buyDiscountPct: 2, sellBonusPct: 2, shipyardDiscountPct: 0, label: '자유항 우대' };
  }
  const ownerId = getPortOwnerId(state.diplomacy, data, port.id);
  const rel = getPlayerRelation(state.diplomacy, ownerId);
  const hasMarqueWithPort = state.diplomacy.letterOfMarque?.patronFactionId === ownerId;

  if (rel.standing === 'allied') {
    return {
      buyDiscountPct: 6,
      sellBonusPct: 5,
      shipyardDiscountPct: 12,
      label: '동맹 관세 면제 (-12% 건조)',
    };
  }
  if (rel.standing === 'friendly' || hasMarqueWithPort) {
    return {
      buyDiscountPct: 3,
      sellBonusPct: 3,
      shipyardDiscountPct: 6,
      label: hasMarqueWithPort ? '사략 우대 관세' : '우호 관세 할인',
    };
  }
  if (rel.standing === 'hostile') {
    return {
      buyDiscountPct: 0,
      sellBonusPct: 0,
      shipyardDiscountPct: 0,
      label: '밀수 거래 (고위험)',
    };
  }
  return { buyDiscountPct: 0, sellBonusPct: 0, shipyardDiscountPct: 0, label: '표준 관세' };
}

export interface DockPermission {
  readonly allowed: boolean;
  readonly smuggled: boolean;
  readonly reason?: 'PORT_HOSTILE';
}

/**
 * Checks whether the player can dock at the given port.
 * Soft-lock invariant: free/outlaw ports ALWAYS return allowed = true regardless of hostility.
 */
export function canDockAtPort(
  state: GameState,
  data: StaticGameData,
  portId: PortId,
): DockPermission {
  const port = data.portsById.get(portId);
  if (!port) return { allowed: true, smuggled: false };
  if (port.isFreePort || port.isOutlawPort) {
    return { allowed: true, smuggled: false };
  }
  const ownerId = getPortOwnerId(state.diplomacy, data, port.id);
  const faction = data.factionsById.get(ownerId);
  if (!faction?.isMajor) {
    return { allowed: true, smuggled: false };
  }

  const rel = getPlayerRelation(state.diplomacy, ownerId);
  if (rel.standing !== 'hostile') {
    return { allowed: true, smuggled: false };
  }

  // Hostile port: smuggling allowed if flying a non-hostile false flag (port's own or neutral/allied nation).
  const flag = state.diplomacy.falseFlagFactionId;
  if (flag && !areFactionsAtWar(state.diplomacy, flag, ownerId)) {
    return { allowed: true, smuggled: true };
  }

  return { allowed: false, smuggled: false, reason: 'PORT_HOSTILE' };
}

/**
 * Privateer legality rule: a privateer may legally attack ONLY ships whose faction
 * is currently at war with the privateer's patron faction.
 */
export function canPrivateerLegallyTarget(
  diplomacy: DiplomacyState,
  privateerFactionId: FactionId | string,
  targetFactionId: FactionId | string,
): boolean {
  if (privateerFactionId === targetFactionId) return false;
  if (targetFactionId === 'pirates') return true;
  return areFactionsAtWar(diplomacy, privateerFactionId, targetFactionId);
}

/**
 * Returns true if the given NPC fleet considers the player hostile and should intercept.
 */
export function isFleetHostileToPlayer(
  fleet: NpcFleetState,
  diplomacy: DiplomacyState,
): boolean {
  if (fleet.kind === 'pirate' || fleet.kind === 'named_pirate') return true;
  if (fleet.kind === 'merchant' || fleet.kind === 'rival') return false;

  const rel = getPlayerRelation(diplomacy, fleet.factionId);
  if (fleet.kind === 'navy') {
    if (rel.standing === 'hostile') {
      // A convincing false flag shields the player from immediate hostility until detected.
      const flag = diplomacy.falseFlagFactionId;
      if (flag && !areFactionsAtWar(diplomacy, flag, fleet.factionId)) {
        return false;
      }
      return true;
    }
    // Flying the flag of a nation at war with this navy provokes attack!
    if (
      diplomacy.falseFlagFactionId &&
      areFactionsAtWar(diplomacy, diplomacy.falseFlagFactionId, fleet.factionId)
    ) {
      return true;
    }
    return false;
  }

  // Privateer: attacks player if hostile to patron, or player flies a war-enemy flag.
  if (fleet.kind === 'privateer') {
    const flag = diplomacy.falseFlagFactionId;
    if (flag && areFactionsAtWar(diplomacy, fleet.factionId, flag)) {
      return true;
    }
    if (diplomacy.letterOfMarque && areFactionsAtWar(diplomacy, fleet.factionId, diplomacy.letterOfMarque.patronFactionId)) {
      return true;
    }
    return rel.standing === 'hostile';
  }

  return false;
}

export interface AttackConsequence {
  readonly legality: 'pirate_hunt' | 'legal_marque' | 'war_enemy' | 'illegal';
  readonly label: string;
  readonly tone: 'gold' | 'info' | 'warning';
  readonly repChanges: readonly { readonly factionId: FactionId; readonly delta: number }[];
  readonly bountyDelta: { readonly factionId: FactionId; readonly amount: number } | null;
  readonly revokesMarque: boolean;
}

export function describeAttackConsequence(
  state: GameState,
  data: StaticGameData,
  fleet: NpcFleetState,
): AttackConsequence {
  const majors = getMajorFactions(data);

  if (fleet.kind === 'pirate' || fleet.kind === 'named_pirate') {
    const gain = fleet.kind === 'named_pirate' ? 14 : 6;
    return {
      legality: 'pirate_hunt',
      label: '해적 토벌 (전 국가 평판 상승)',
      tone: 'gold',
      repChanges: majors.map((f) => ({ factionId: f.id, delta: gain })),
      bountyDelta: null,
      revokesMarque: false,
    };
  }

  if (fleet.kind === 'rival') {
    return {
      legality: 'war_enemy',
      label: '네임드 라이벌 결투 (의뢰·명성 보상)',
      tone: 'gold',
      repChanges: [{ factionId: fleet.factionId, delta: -12 }],
      bountyDelta: null,
      revokesMarque: false,
    };
  }

  const victimFactionId = fleet.factionId;
  const marque = state.diplomacy.letterOfMarque;
  const revokesMarque = marque?.patronFactionId === victimFactionId;
  const isLegalMarqueTarget =
    marque !== null &&
    marque.patronFactionId !== victimFactionId &&
    areFactionsAtWar(state.diplomacy, marque.patronFactionId, victimFactionId);

  const repPenalty = fleet.kind === 'navy' ? -45 : fleet.kind === 'privateer' ? -22 : -32;
  const bountyAmt = fleet.kind === 'navy' ? 650 : fleet.kind === 'privateer' ? 280 : 420;

  if (isLegalMarqueTarget && marque) {
    return {
      legality: 'legal_marque',
      label: '합법적 사략 목표 (고용국 평판 상승)',
      tone: 'gold',
      repChanges: [
        { factionId: marque.patronFactionId, delta: fleet.kind === 'navy' ? 16 : 10 },
        { factionId: victimFactionId, delta: Math.round(repPenalty * 0.65) },
      ],
      bountyDelta: { factionId: victimFactionId, amount: Math.round(bountyAmt * 0.5) },
      revokesMarque: false,
    };
  }

  const rel = getPlayerRelation(state.diplomacy, victimFactionId);
  if (rel.standing === 'hostile') {
    return {
      legality: 'war_enemy',
      label: '적대 세력 교전',
      tone: 'info',
      repChanges: [{ factionId: victimFactionId, delta: -10 }],
      bountyDelta: { factionId: victimFactionId, amount: Math.round(bountyAmt * 0.4) },
      revokesMarque,
    };
  }

  return {
    legality: 'illegal',
    label: fleet.kind === 'navy' ? '해군 불법 공격 (즉각 적대 · 현상금)' : '불법 약탈 (적대 · 현상금 부과)',
    tone: 'warning',
    repChanges: [{ factionId: victimFactionId, delta: repPenalty }],
    bountyDelta: { factionId: victimFactionId, amount: bountyAmt },
    revokesMarque,
  };
}

export function applyCombatDiplomacyRipple(
  state: GameState,
  data: StaticGameData,
  fleet: NpcFleetState,
): { readonly diplomacy: DiplomacyState; readonly summary: string } {
  const conseq = describeAttackConsequence(state, data, fleet);
  const nextPlayerRels: Record<string, PlayerFactionRelation> = { ...state.diplomacy.playerRelations };

  for (const ch of conseq.repChanges) {
    const prev = nextPlayerRels[ch.factionId] ?? { reputation: 0, bounty: 0 };
    nextPlayerRels[ch.factionId] = {
      ...prev,
      reputation: clamp(prev.reputation + ch.delta, -100, 100),
    };
  }

  if (conseq.bountyDelta) {
    const prev = nextPlayerRels[conseq.bountyDelta.factionId] ?? { reputation: 0, bounty: 0 };
    nextPlayerRels[conseq.bountyDelta.factionId] = {
      ...prev,
      bounty: Math.max(0, prev.bounty + conseq.bountyDelta.amount),
    };
  }

  const nextMarque = conseq.revokesMarque ? null : state.diplomacy.letterOfMarque;
  let summary = '';
  if (conseq.legality === 'pirate_hunt') {
    const delta = conseq.repChanges[0]?.delta ?? 6;
    summary = `해적 토벌 공적으로 주요 국가 평판이 +${delta} 상승했습니다.`;
  } else if (conseq.legality === 'legal_marque' && state.diplomacy.letterOfMarque) {
    const patronName = data.factionsById.get(state.diplomacy.letterOfMarque.patronFactionId)?.shortName ?? '고용국';
    const victimName = data.factionsById.get(fleet.factionId)?.shortName ?? '적국';
    summary = `합법 사략 성공! ${patronName} 평판 상승, ${victimName} 적대 심화.`;
  } else {
    const victimName = data.factionsById.get(fleet.factionId)?.shortName ?? '세력';
    const penalty = conseq.repChanges[0]?.delta ?? -30;
    const bounty = conseq.bountyDelta?.amount ?? 0;
    summary = `${victimName} 평판 ${penalty}${bounty > 0 ? `, 현상금 +${bounty}` : ''}${
      conseq.revokesMarque ? ' (사략 면허 박탈!)' : ''
    }`;
  }

  return {
    diplomacy: {
      ...state.diplomacy,
      playerRelations: nextPlayerRels,
      letterOfMarque: nextMarque,
    },
    summary,
  };
}

export function setFalseFlag(
  state: GameState,
  data: StaticGameData,
  factionId: FactionId | null,
): Result<GameState, DiplomacyError> {
  if (factionId === state.diplomacy.falseFlagFactionId) return err('SAME_FLAG');
  if (factionId !== null) {
    const faction = data.factionsById.get(factionId);
    if (!faction) return err('UNKNOWN_FACTION');
    if (!faction.isMajor) return err('NOT_MAJOR_FACTION');
  }
  const flagName = factionId ? `${data.factionsById.get(factionId)?.shortName ?? factionId} 위장 깃발` : '중립 자유 깃발';
  return ok({
    ...state,
    diplomacy: {
      ...state.diplomacy,
      falseFlagFactionId: factionId,
    },
    recentLog: [
      {
        id: state.nextLogId,
        day: state.day,
        text: `${flagName}을(를) 게양했습니다.`,
        tone: factionId ? ('warning' as const) : ('info' as const),
      },
      ...state.recentLog,
    ].slice(0, 20),
    nextLogId: state.nextLogId + 1,
  });
}

export function signLetterOfMarque(
  state: GameState,
  data: StaticGameData,
  patronFactionId: FactionId,
): Result<GameState, DiplomacyError> {
  if (state.status.kind !== 'docked') return err('NOT_DOCKED');
  const faction = data.factionsById.get(patronFactionId);
  if (!faction) return err('UNKNOWN_FACTION');
  if (!faction.isMajor) return err('NOT_MAJOR_FACTION');

  const rel = getPlayerRelation(state.diplomacy, patronFactionId);
  if (rel.standing === 'hostile') return err('HOSTILE_FACTION');
  if (rel.reputation < WORLD_CONSTANTS.MARQUE_MIN_REP) return err('INSUFFICIENT_REPUTATION');
  const fee = rel.standing === 'allied' ? 0 : WORLD_CONSTANTS.MARQUE_FEE;
  if (state.ducats < fee) return err('INSUFFICIENT_FUNDS');

  return ok({
    ...state,
    ducats: state.ducats - fee,
    diplomacy: {
      ...state.diplomacy,
      letterOfMarque: {
        patronFactionId,
        issuedDay: state.day,
      },
    },
    recentLog: [
      {
        id: state.nextLogId,
        day: state.day,
        text: `${faction.name} 사략 면허를 발급받았습니다${fee > 0 ? ` (-${fee.toLocaleString()} 두카트)` : ' (동맹 면제)'}.`,
        tone: 'gold' as const,
      },
      ...state.recentLog,
    ].slice(0, 20),
    nextLogId: state.nextLogId + 1,
  });
}

export function resignLetterOfMarque(
  state: GameState,
  data: StaticGameData,
): Result<GameState, DiplomacyError> {
  if (!state.diplomacy.letterOfMarque) return err('NO_MARQUE');
  const name = data.factionsById.get(state.diplomacy.letterOfMarque.patronFactionId)?.name ?? '국가';
  return ok({
    ...state,
    diplomacy: {
      ...state.diplomacy,
      letterOfMarque: null,
    },
    recentLog: [
      {
        id: state.nextLogId,
        day: state.day,
        text: `${name} 사략 면허를 반납했습니다.`,
        tone: 'info' as const,
      },
      ...state.recentLog,
    ].slice(0, 20),
    nextLogId: state.nextLogId + 1,
  });
}

export function getPardonCost(state: GameState, factionId: FactionId | string): number {
  const rel = getPlayerRelation(state.diplomacy, factionId);
  if (rel.reputation >= 0 && rel.bounty <= 0) return 0;
  const repPenalty = Math.max(0, -rel.reputation) * 8;
  return Math.max(
    WORLD_CONSTANTS.PARDON_BASE_FEE,
    Math.round(WORLD_CONSTANTS.PARDON_BASE_FEE + repPenalty + rel.bounty * 0.7),
  );
}

/**
 * Pays a pardon/bribe to reset a faction's reputation to 0 and clear its bounty.
 * Available at any free/outlaw port for ANY faction, or at a non-hostile port for local faction.
 */
export function pardonWithFaction(
  state: GameState,
  data: StaticGameData,
  targetFactionId: FactionId,
): Result<{ readonly state: GameState; readonly cost: number }, DiplomacyError> {
  if (state.status.kind !== 'docked') return err('NOT_DOCKED');
  const currentPort = data.portsById.get(state.status.portId);
  const targetFaction = data.factionsById.get(targetFactionId);
  if (!currentPort || !targetFaction) return err('UNKNOWN_FACTION');
  if (!targetFaction.isMajor) return err('NOT_MAJOR_FACTION');

  const canBrokerHere =
    currentPort.isFreePort ||
    currentPort.isOutlawPort ||
    getPortOwnerId(state.diplomacy, data, currentPort.id) === targetFactionId;
  if (!canBrokerHere) return err('PARDON_NOT_AVAILABLE');

  const cost = getPardonCost(state, targetFactionId);
  if (cost <= 0) return err('ALREADY_AT_PEACE');
  if (state.ducats < cost) return err('INSUFFICIENT_FUNDS');

  return ok({
    cost,
    state: {
      ...state,
      ducats: state.ducats - cost,
      diplomacy: {
        ...state.diplomacy,
        playerRelations: {
          ...state.diplomacy.playerRelations,
          [targetFactionId]: { reputation: 0, bounty: 0 },
        },
      },
      stats: {
        ...state.stats,
        bountyPaid: state.stats.bountyPaid + cost,
      },
      recentLog: [
        {
          id: state.nextLogId,
          day: state.day,
          text: `${targetFaction.name}과(와)의 사면·뇌물 협상으로 관계가 중립으로 초기화되었습니다 (-${cost.toLocaleString()} 두카트).`,
          tone: 'gold' as const,
        },
        ...state.recentLog,
      ].slice(0, 20),
      nextLogId: state.nextLogId + 1,
    },
  });
}

/**
 * Deterministic detection check when sailing near a navy fleet while flying a false flag.
 * Only inspects when the navy is hostile to the player OR at war with the hoisted false flag;
 * friendly/neutral navies never punish their own or non-enemy colors.
 */
export function checkFalseFlagDetection(
  state: GameState,
  navyFleet: NpcFleetState,
): { readonly detected: boolean; readonly rngState: number; readonly diplomacy: DiplomacyState } {
  const flag = state.diplomacy.falseFlagFactionId;
  if (!flag || navyFleet.kind !== 'navy') {
    return { detected: false, rngState: state.rngState, diplomacy: state.diplomacy };
  }
  const rel = getPlayerRelation(state.diplomacy, navyFleet.factionId);
  const flagIsEnemy = areFactionsAtWar(state.diplomacy, flag, navyFleet.factionId);
  if (rel.standing !== 'hostile' && !flagIsEnemy) {
    return { detected: false, rngState: state.rngState, diplomacy: state.diplomacy };
  }
  const dist = distance(state.ship.x, state.ship.y, navyFleet.x, navyFleet.y);
  if (dist > WORLD_CONSTANTS.FALSE_FLAG_DETECT_RADIUS) {
    return { detected: false, rngState: state.rngState, diplomacy: state.diplomacy };
  }
  const proximityBoost = clamp(1 - dist / WORLD_CONSTANTS.FALSE_FLAG_DETECT_RADIUS, 0, 1) * 0.45;
  const chance = clamp(WORLD_CONSTANTS.FALSE_FLAG_BASE_DETECT_CHANCE + proximityBoost, 0.1, 0.78);
  const roll = nextRandom(state.rngState);
  if (roll.value >= chance) {
    return { detected: false, rngState: roll.state, diplomacy: state.diplomacy };
  }
  const prev = state.diplomacy.playerRelations[navyFleet.factionId] ?? { reputation: 0, bounty: 0 };
  return {
    detected: true,
    rngState: roll.state,
    diplomacy: {
      ...state.diplomacy,
      falseFlagFactionId: null,
      playerRelations: {
        ...state.diplomacy.playerRelations,
        [navyFleet.factionId]: {
          reputation: clamp(prev.reputation - 10, -100, 100),
          bounty: prev.bounty + 150,
        },
      },
      recentDecisions: state.diplomacy.recentDecisions,
    },
  };
}

export interface PortRiskReport {
  readonly score: number;
  readonly level: RouteRiskLevel;
  readonly label: string;
  readonly factors: readonly string[];
}

/**
 * Computes player-facing route/port danger score combining war, blockade, hostility, and nearby fleets.
 */
export function computePortRisk(
  state: GameState,
  data: StaticGameData,
  portId: PortId | string,
): PortRiskReport {
  const port = data.portsById.get(portId as PortId);
  if (!port) {
    return { score: 0, level: 'safe', label: '안전', factors: [] };
  }
  let score = 8;
  const factors: string[] = [];

  if (port.isOutlawPort) {
    score += 18;
    factors.push('무법항 근해');
  }
  const blockade = getActiveBlockadeForPort(state.worldEvents, port.id, state.day);
  if (blockade) {
    score += 38;
    factors.push('항구 봉쇄 중');
  }
  if (isPortInWarZone(state, data, port.id)) {
    score += 24;
    factors.push('교전국 항구');
  }
  const ownerId = getPortOwnerId(state.diplomacy, data, port.id);
  const rel = getPlayerRelation(state.diplomacy, ownerId);
  if (!port.isFreePort && !port.isOutlawPort && rel.standing === 'hostile') {
    score += 32;
    factors.push('적대 세력 관할');
  }

  // Count nearby hostile fleets within 260px of port.
  let nearbyHostile = 0;
  for (const f of state.npcFleets) {
    if (distance(f.x, f.y, port.x, port.y) <= 260 && isFleetHostileToPlayer(f, state.diplomacy)) {
      nearbyHostile++;
    }
  }
  if (nearbyHostile > 0) {
    score += Math.min(30, nearbyHostile * 10);
    factors.push(`위협 함대 ${nearbyHostile}척`);
  }

  const finalScore = clamp(Math.round(score), 0, 100);
  const level: RouteRiskLevel =
    finalScore >= 75 ? 'extreme' : finalScore >= 48 ? 'danger' : finalScore >= 25 ? 'caution' : 'safe';
  const label =
    level === 'extreme' ? '극위험' : level === 'danger' ? '위험' : level === 'caution' ? '주의' : '안전';
  return { score: finalScore, level, label, factors };
}

export interface SiegeOpportunity {
  readonly portId: PortId;
  readonly ownerFactionId: FactionId;
  readonly besiegerFactionId: FactionId;
  readonly canRunBlockade: boolean;
  readonly blockadeSuccessPct: number;
  readonly canAssistSiege: boolean;
  readonly siegeCost: number;
  readonly cannotCaptureReason?: string;
}

export function getSiegeOpportunity(
  state: GameState,
  data: StaticGameData,
  portId: PortId,
): SiegeOpportunity | null {
  const port = data.portsById.get(portId);
  if (!port) return null;
  const blockade = getActiveBlockadeForPort(state.worldEvents, portId, state.day);
  if (!blockade || !blockade.sourceFactionId) return null;

  const ownerFactionId = getPortOwnerId(state.diplomacy, data, portId);
  const besiegerFactionId = blockade.sourceFactionId;
  const shipDef = data.shipsById.get(state.ship.shipId);
  const bonuses = computeOfficerBonuses(state.hiredOfficerIds, data);
  const speedBonus = shipDef ? Math.round((shipDef.speed - 104) * 0.45) : 0;
  const windBonus = shipDef ? Math.round((shipDef.windEfficiency - 1.0) * 60) : 0;
  const blockadeSuccessPct = clamp(
    52 + speedBonus + windBonus + Math.round(bonuses.speedPct * 0.8 + bonuses.windEffPct * 0.5),
    35,
    92,
  );

  const ownerPortsCount = getFactionPorts(data, ownerFactionId, state.diplomacy).length;
  const marqueDiscount =
    state.diplomacy.letterOfMarque?.patronFactionId === besiegerFactionId ? 150 : 0;
  const siegeCost = Math.max(200, WORLD_CONSTANTS.SIEGE_ASSIST_COST - marqueDiscount);

  let canAssistSiege = true;
  let cannotCaptureReason: string | undefined;
  if (port.isFreePort || port.isOutlawPort) {
    canAssistSiege = false;
    cannotCaptureReason = '자유항·무법항은 점령할 수 없습니다.';
  } else if (ownerPortsCount <= 1) {
    canAssistSiege = false;
    cannotCaptureReason = '세력의 마지막 항구는 보호됩니다.';
  } else if (!areFactionsAtWar(state.diplomacy, ownerFactionId, besiegerFactionId)) {
    canAssistSiege = false;
    cannotCaptureReason = '교전 중인 세력이 아닙니다.';
  }

  return {
    portId,
    ownerFactionId,
    besiegerFactionId,
    canRunBlockade: true,
    blockadeSuccessPct,
    canAssistSiege,
    siegeCost,
    ...(cannotCaptureReason ? { cannotCaptureReason } : {}),
  };
}

/**
 * Player intervention: attempt to slip past a naval blockade to aid the port's defenders.
 * Success lifts the blockade early, awards blockade-runner pay and reputation.
 * Failure inflicts moderate hull damage (never below 12) without soft-locking.
 */
export function runBlockade(
  state: GameState,
  data: StaticGameData,
  portId: PortId,
): Result<{ readonly state: GameState; readonly succeeded: boolean; readonly ducatsDelta: number; readonly hullDamage: number }, DiplomacyError> {
  const port = data.portsById.get(portId);
  if (!port) return err('UNKNOWN_FACTION');
  const nearPort =
    (state.status.kind === 'docked' && state.status.portId === portId) ||
    distance(state.ship.x, state.ship.y, port.x, port.y) <= WORLD_CONSTANTS.DOCK_RADIUS * 2.5;
  if (!nearPort) return err('NOT_NEAR_PORT');

  const opp = getSiegeOpportunity(state, data, portId);
  if (!opp) return err('NO_ACTIVE_BLOCKADE');
  if (state.ducats < WORLD_CONSTANTS.BLOCKADE_RUN_COST) return err('INSUFFICIENT_FUNDS');

  const roll = nextRandom(state.rngState);
  const succeeded = roll.value * 100 < opp.blockadeSuccessPct;
  const ownerDef = data.factionsById.get(opp.ownerFactionId);
  const ownerName = ownerDef?.shortName ?? '수비대';
  const prevOwnerRel = state.diplomacy.playerRelations[opp.ownerFactionId] ?? { reputation: 0, bounty: 0 };

  if (succeeded) {
    const reward = 340 + WORLD_CONSTANTS.BLOCKADE_RUN_COST;
    const nextEvents = state.worldEvents.filter(
      (ev) => !(ev.kind === 'blockade' && ev.portId === portId),
    );
    return ok({
      succeeded: true,
      ducatsDelta: reward - WORLD_CONSTANTS.BLOCKADE_RUN_COST,
      hullDamage: 0,
      state: {
        ...state,
        rngState: roll.state,
        ducats: state.ducats - WORLD_CONSTANTS.BLOCKADE_RUN_COST + reward,
        worldEvents: nextEvents,
        diplomacy: {
          ...state.diplomacy,
          playerRelations: {
            ...state.diplomacy.playerRelations,
            [opp.ownerFactionId]: {
              ...prevOwnerRel,
              reputation: clamp(prevOwnerRel.reputation + WORLD_CONSTANTS.BLOCKADE_BREAK_REP_BONUS, -100, 100),
            },
          },
        },
        stats: {
          ...state.stats,
          blockadesBroken: state.stats.blockadesBroken + 1,
        },
        recentLog: [
          {
            id: state.nextLogId,
            day: state.day,
            text: `${port.name} 봉쇄 돌파 성공! ${ownerName} 보답 +${reward}두카트 · 평판 +${WORLD_CONSTANTS.BLOCKADE_BREAK_REP_BONUS}`,
            tone: 'gold' as const,
          },
          ...state.recentLog,
        ].slice(0, 20),
        nextLogId: state.nextLogId + 1,
      },
    });
  }

  const hullDamage = Math.min(Math.max(0, state.ship.hull - 12), 16);
  return ok({
    succeeded: false,
    ducatsDelta: -WORLD_CONSTANTS.BLOCKADE_RUN_COST,
    hullDamage,
    state: {
      ...state,
      rngState: roll.state,
      ducats: state.ducats - WORLD_CONSTANTS.BLOCKADE_RUN_COST,
      ship: {
        ...state.ship,
        hull: Math.max(12, state.ship.hull - hullDamage),
        morale: Math.max(25, state.ship.morale - 4),
      },
      recentLog: [
        {
          id: state.nextLogId,
          day: state.day,
          text: `${port.name} 봉쇄선 돌파 실패 — 포격 피해(-${hullDamage} 내구도). 함선 수리 후 재시도하세요.`,
          tone: 'warning' as const,
        },
        ...state.recentLog,
      ].slice(0, 20),
      nextLogId: state.nextLogId + 1,
    },
  });
}

/**
 * Player intervention: fund and join a besieging faction's assault on a blockaded port,
 * flipping sovereignty immediately when eligible (never free/outlaw ports or a faction's last port).
 */
export function assistPortSiege(
  state: GameState,
  data: StaticGameData,
  portId: PortId,
): Result<{ readonly state: GameState; readonly newOwnerId: FactionId; readonly cost: number }, DiplomacyError> {
  const port = data.portsById.get(portId);
  if (!port) return err('UNKNOWN_FACTION');
  const nearPort =
    (state.status.kind === 'docked' && state.status.portId === portId) ||
    distance(state.ship.x, state.ship.y, port.x, port.y) <= WORLD_CONSTANTS.DOCK_RADIUS * 2.5;
  if (!nearPort) return err('NOT_NEAR_PORT');

  const opp = getSiegeOpportunity(state, data, portId);
  if (!opp) return err('NO_ACTIVE_BLOCKADE');
  if (!opp.canAssistSiege) {
    return err(opp.cannotCaptureReason?.includes('마지막') ? 'LAST_PORT_PROTECTED' : 'CANNOT_CAPTURE_PORT');
  }
  if (state.ducats < opp.siegeCost) return err('INSUFFICIENT_FUNDS');

  const newOwnerDef = data.factionsById.get(opp.besiegerFactionId);
  const oldOwnerDef = data.factionsById.get(opp.ownerFactionId);
  const prevNewRel = state.diplomacy.playerRelations[opp.besiegerFactionId] ?? { reputation: 0, bounty: 0 };
  const prevOldRel = state.diplomacy.playerRelations[opp.ownerFactionId] ?? { reputation: 0, bounty: 0 };

  const decisionText = `${newOwnerDef?.shortName ?? opp.besiegerFactionId} 함대가 플레이어 공성 지원으로 ${port.name} 항구를 점령했습니다! (${oldOwnerDef?.shortName ?? opp.ownerFactionId} → ${newOwnerDef?.shortName ?? opp.besiegerFactionId})`;

  return ok({
    newOwnerId: opp.besiegerFactionId,
    cost: opp.siegeCost,
    state: {
      ...state,
      ducats: state.ducats - opp.siegeCost,
      worldEvents: state.worldEvents.filter(
        (ev) => !(ev.kind === 'blockade' && ev.portId === portId),
      ),
      diplomacy: {
        ...state.diplomacy,
        portOwners: {
          ...state.diplomacy.portOwners,
          [portId]: opp.besiegerFactionId,
        },
        playerRelations: {
          ...state.diplomacy.playerRelations,
          [opp.besiegerFactionId]: {
            ...prevNewRel,
            reputation: clamp(prevNewRel.reputation + WORLD_CONSTANTS.SIEGE_ASSIST_REP_BONUS, -100, 100),
          },
          [opp.ownerFactionId]: {
            ...prevOldRel,
            reputation: clamp(prevOldRel.reputation - 10, -100, 100),
          },
        },
        recentDecisions: [
          {
            id: state.diplomacy.nextDecisionId,
            day: state.day,
            factionId: opp.besiegerFactionId,
            targetFactionId: opp.ownerFactionId,
            portId,
            kind: 'capture' as const,
            text: decisionText,
          },
          ...state.diplomacy.recentDecisions,
        ].slice(0, 18),
        nextDecisionId: state.diplomacy.nextDecisionId + 1,
      },
      stats: {
        ...state.stats,
        portsCaptured: state.stats.portsCaptured + 1,
      },
      recentLog: [
        {
          id: state.nextLogId,
          day: state.day,
          text: decisionText,
          tone: 'gold' as const,
        },
        ...state.recentLog,
      ].slice(0, 20),
      nextLogId: state.nextLogId + 1,
    },
  });
}
