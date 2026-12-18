import { clamp } from '../geometry.ts';
import { getDefaultCabins, getEffectiveShipStats } from '../fleet/cabins.ts';
import { computeOfficerBonuses } from '../fleet/officers.ts';
import { getShipTradeInValue } from '../fleet/shipyard.ts';
import { getUsedCargo, recordPortLedger } from '../economy/market.ts';
import { applyCombatDiplomacyRipple } from '../diplomacy/factions.ts';
import { findNearestPort } from '../world/sailing.ts';
import { removeNpcFleet, setNpcFleetCooldown } from '../world/npcFleets.ts';
import { refreshQuests, resolveQuestOnFleetDefeated } from '../world/quests.ts';
import { randomInt, randomRange } from '../rng.ts';
import { err, ok, WORLD_CONSTANTS } from '../types.ts';
import type {
  BattleHeading,
  BattleLogEntry,
  BattleLoot,
  BattleShipUnit,
  BattleState,
  CaptureChoice,
  GameState,
  GoodId,
  NpcFleetState,
  Result,
  StaticGameData,
} from '../types.ts';

export type BattleAction =
  | { readonly type: 'move_forward' }
  | { readonly type: 'turn_left' }
  | { readonly type: 'turn_right' }
  | { readonly type: 'broadside_port' }
  | { readonly type: 'broadside_starboard' }
  | { readonly type: 'board' }
  | { readonly type: 'brace' }
  | { readonly type: 'flee' }
  | { readonly type: 'end_turn' };

export type BattleActionError =
  | 'BATTLE_FINISHED'
  | 'NO_AP'
  | 'OUT_OF_BOUNDS'
  | 'TILE_OCCUPIED'
  | 'OUT_OF_RANGE'
  | 'TOO_FAR_TO_BOARD'
  | 'ALREADY_BRACING';

const HEADING_VECS: Readonly<Record<BattleHeading, readonly [number, number]>> = {
  0: [1, 0],  // East
  1: [0, 1],  // South
  2: [-1, 0], // West
  3: [0, -1], // North
};

export function snapAngleToHeading(angleRad: number): BattleHeading {
  const norm = ((angleRad % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
  const sector = Math.round(norm / (Math.PI / 2)) % 4;
  return sector as BattleHeading;
}

export function getPortHeading(heading: BattleHeading): BattleHeading {
  return ((heading + 3) % 4) as BattleHeading;
}

export function getStarboardHeading(heading: BattleHeading): BattleHeading {
  return ((heading + 1) % 4) as BattleHeading;
}

export function getBroadsideTiles(
  unit: BattleShipUnit,
  side: 'port' | 'starboard',
  gridWidth: number = WORLD_CONSTANTS.BATTLE_GRID_W,
  gridHeight: number = WORLD_CONSTANTS.BATTLE_GRID_H,
): readonly { readonly x: number; readonly y: number; readonly range: number }[] {
  const h = side === 'port' ? getPortHeading(unit.heading) : getStarboardHeading(unit.heading);
  const [dx, dy] = HEADING_VECS[h];
  const tiles: { readonly x: number; readonly y: number; readonly range: number }[] = [];
  for (let r = 1; r <= 3; r++) {
    const tx = unit.x + dx * r;
    const ty = unit.y + dy * r;
    if (tx >= 0 && tx < gridWidth && ty >= 0 && ty < gridHeight) {
      tiles.push({ x: tx, y: ty, range: r });
    }
  }
  return tiles;
}

export function manhattanDist(a: { x: number; y: number }, b: { x: number; y: number }): number {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
}

export function canBoard(battle: BattleState): boolean {
  return (
    battle.phase.kind === 'player_turn' &&
    manhattanDist(battle.player, battle.enemy) <= 1 &&
    battle.player.crew > 0
  );
}

export function getFleeChancePct(battle: BattleState): number {
  const edgeDist = Math.min(
    battle.player.x,
    battle.player.y,
    battle.gridWidth - 1 - battle.player.x,
    battle.gridHeight - 1 - battle.player.y,
  );
  if (edgeDist === 0) return 95;
  const windBonus = battle.player.heading === battle.windHeading ? 12 : 0;
  const speedBonus = battle.player.speed >= battle.enemy.speed ? 10 : -5;
  return clamp(
    48 + (3 - edgeDist) * 10 + windBonus + speedBonus + battle.playerBonuses.fleeBonusPct,
    25,
    92,
  );
}

function appendBattleLog(
  battle: BattleState,
  text: string,
  tone: BattleLogEntry['tone'],
): BattleState {
  const entry: BattleLogEntry = {
    id: battle.nextLogId,
    turn: battle.turn,
    text,
    tone,
  };
  return {
    ...battle,
    log: [entry, ...battle.log].slice(0, 18),
    nextLogId: battle.nextLogId + 1,
  };
}

function buildLoot(battle: BattleState, captured: boolean): BattleLoot {
  const cargo: Record<string, number> = {};
  for (const [goodId, qty] of Object.entries(battle.enemyCargo)) {
    const taken = captured ? qty : Math.max(1, Math.floor(qty * 0.45));
    if (taken > 0) cargo[goodId] = taken;
  }
  const ducats = captured
    ? battle.enemyDucats
    : Math.max(60, Math.round(battle.enemyDucats * 0.45));
  const hullRatio = clamp(battle.enemy.hull / Math.max(1, battle.enemy.maxHull), 0.35, 1);
  const prizeShipValue = captured
    ? Math.max(350, Math.round(battle.enemy.maxHull * 9.5 * hullRatio))
    : 0;
  return { ducats, cargo, prizeShipValue };
}

export function createNavalBattle(
  state: GameState,
  data: StaticGameData,
  fleet: NpcFleetState,
): BattleState {
  const playerDef = data.shipsById.get(state.ship.shipId) ?? data.ships[0]!;
  const enemyDef = data.shipsById.get(fleet.shipId) ?? data.ships[0]!;
  const pStats = getEffectiveShipStats(playerDef, state.ship.cabins);
  const bonuses = computeOfficerBonuses(state.hiredOfficerIds, data);

  return {
    rngState: (state.rngState ^ (state.day * 7919)) >>> 0,
    turn: 1,
    gridWidth: WORLD_CONSTANTS.BATTLE_GRID_W,
    gridHeight: WORLD_CONSTANTS.BATTLE_GRID_H,
    windAngleRad: state.wind.angleRad,
    windHeading: snapAngleToHeading(state.wind.angleRad),
    fleetId: fleet.id,
    enemyKind: fleet.kind,
    enemyFactionId: fleet.factionId,
    enemyCaptain: fleet.captainName,
    player: {
      name: playerDef.name,
      shipId: playerDef.id,
      x: 1,
      y: 3,
      heading: 0,
      hull: Math.max(1, Math.round(state.ship.hull)),
      maxHull: playerDef.maxHull,
      crew: Math.max(1, Math.round(state.ship.crew)),
      maxCrew: pStats.maxCrew,
      morale: Math.max(20, Math.round(state.ship.morale)),
      cannons: pStats.cannons,
      speed: playerDef.speed,
      bracing: false,
    },
    enemy: {
      name: fleet.name,
      shipId: enemyDef.id,
      x: 7,
      y: 3,
      heading: 2,
      hull: Math.max(10, Math.round(fleet.hull)),
      maxHull: Math.max(10, Math.round(fleet.maxHull)),
      crew: Math.max(4, Math.round(fleet.crew)),
      maxCrew: Math.max(8, Math.round(enemyDef.maxCrew)),
      morale: 85,
      cannons: fleet.cannons,
      speed: enemyDef.speed,
      bracing: false,
    },
    playerBonuses: {
      cannonDamagePct: bonuses.cannonDamagePct,
      boardingPowerPct: bonuses.boardingPowerPct,
      fleeBonusPct: bonuses.fleeBonusPct,
    },
    enemyCargo: { ...fleet.cargo },
    enemyDucats: fleet.ducats,
    phase: { kind: 'player_turn', ap: WORLD_CONSTANTS.BATTLE_MAX_AP },
    log: [
      {
        id: 1,
        turn: 1,
        text: `${fleet.name}(${fleet.captainName})와(과) 전술 해전에 돌입했습니다! 현측을 맞춰 일제사격하거나 접현하여 나포하세요.`,
        tone: 'info',
      },
    ],
    nextLogId: 2,
  };
}

function getHeadingDamageBonus(attacker: BattleShipUnit, defender: BattleShipUnit, windHeading: BattleHeading): {
  readonly mul: number;
  readonly label: string;
} {
  // Tailwind gives steadier aim and sailing power.
  const windMul = attacker.heading === windHeading ? 1.12 : 1.0;
  // Raking bonus if shooting perpendicular to enemy facing.
  const isRaking = attacker.heading % 2 !== defender.heading % 2;
  return {
    mul: windMul * (isRaking ? 1.1 : 1.0),
    label: isRaking ? '종사 보너스!' : attacker.heading === windHeading ? '순풍 보정' : '',
  };
}

function resolveBroadside(
  battle: BattleState,
  side: 'port' | 'starboard',
  isPlayer: boolean,
): Result<BattleState, BattleActionError> {
  const attacker = isPlayer ? battle.player : battle.enemy;
  const defender = isPlayer ? battle.enemy : battle.player;
  const tiles = getBroadsideTiles(attacker, side, battle.gridWidth, battle.gridHeight);
  const hitTile = tiles.find((t) => t.x === defender.x && t.y === defender.y);
  if (!hitTile) return err('OUT_OF_RANGE');

  const rngRes = randomRange(battle.rngState, 0.85, 1.18);
  const sideLabel = side === 'port' ? '좌현' : '우현';
  const baseDmg = attacker.cannons * 4.4;
  const rangeMul = hitTile.range === 1 ? 1.18 : hitTile.range === 2 ? 1.0 : 0.78;
  const officerMul = isPlayer ? 1 + battle.playerBonuses.cannonDamagePct / 100 : 1;
  const braceMul = defender.bracing ? 0.65 : 1;
  const angleInfo = getHeadingDamageBonus(attacker, defender, battle.windHeading);
  const damage = Math.max(
    4,
    Math.round(baseDmg * rangeMul * officerMul * braceMul * angleInfo.mul * rngRes.value),
  );
  const crewLost = Math.max(0, Math.min(defender.crew, Math.floor(damage / 18)));

  const nextDefender: BattleShipUnit = {
    ...defender,
    hull: Math.max(0, defender.hull - damage),
    crew: Math.max(0, defender.crew - crewLost),
  };

  let next: BattleState = {
    ...battle,
    rngState: rngRes.state,
    ...(isPlayer ? { enemy: nextDefender } : { player: nextDefender }),
  };

  const extraNote = [angleInfo.label, defender.bracing ? '방어 경감' : ''].filter(Boolean).join(', ');
  next = appendBattleLog(
    next,
    `${isPlayer ? '아군' : attacker.name} ${sideLabel} 일제사격! 선체 -${damage}${
      crewLost > 0 ? `, 선원 -${crewLost}` : ''
    }${extraNote ? ` (${extraNote})` : ''}`,
    isPlayer ? 'player' : 'enemy',
  );

  if (nextDefender.hull <= 0) {
    if (isPlayer) {
      const loot = buildLoot(next, false);
      next = { ...next, phase: { kind: 'victory_sunk', loot } };
      next = appendBattleLog(
        next,
        `${defender.name}을(를) 격침했습니다! 잔해에서 ${loot.ducats.toLocaleString()} 두카트와 화물을 인양했습니다.`,
        'gold',
      );
    } else {
      next = { ...next, phase: { kind: 'defeated' } };
      next = appendBattleLog(next, '기함이 크게 파손되어 전투에서 패배했습니다. 인근 항구로 예인됩니다.', 'warning');
    }
  } else if (
    isPlayer &&
    (nextDefender.crew <= 0 ||
      (next.enemyKind === 'merchant' &&
        (nextDefender.hull <= nextDefender.maxHull * 0.35 || nextDefender.crew <= 5)))
  ) {
    const loot = buildLoot(next, true);
    next = { ...next, phase: { kind: 'victory_captured', loot, capturedShipId: nextDefender.shipId } };
    next = appendBattleLog(
      next,
      next.enemyKind === 'merchant' && nextDefender.crew > 0
        ? `${defender.name} 선장이 백기를 들고 항복했습니다! 나포에 성공했습니다!`
        : `${defender.name}의 저항이 무너져 나포했습니다!`,
      'gold',
    );
  }

  return ok(next);
}

function resolveBoarding(battle: BattleState, isPlayer: boolean): BattleState {
  const rngP = randomRange(battle.rngState, 0.85, 1.2);
  const rngE = randomRange(rngP.state, 0.82, 1.18);

  const playerPower =
    battle.player.crew *
    (0.75 + battle.player.morale / 200) *
    (1 + battle.playerBonuses.boardingPowerPct / 100) *
    rngP.value;
  const enemyPower =
    battle.enemy.crew * (0.75 + battle.enemy.morale / 200) * rngE.value;

  const enemyCasualties = Math.max(2, Math.round(playerPower * 0.34));
  const playerCasualties = Math.max(1, Math.round(enemyPower * 0.24));

  const nextEnemyCrew = Math.max(0, battle.enemy.crew - enemyCasualties);
  const nextPlayerCrew = Math.max(1, battle.player.crew - playerCasualties);
  const nextEnemyMorale = Math.max(0, battle.enemy.morale - Math.round(enemyCasualties * 5));

  let next: BattleState = {
    ...battle,
    rngState: rngE.state,
    player: { ...battle.player, crew: nextPlayerCrew },
    enemy: { ...battle.enemy, crew: nextEnemyCrew, morale: nextEnemyMorale },
  };

  next = appendBattleLog(
    next,
    `${isPlayer ? '접현 백병전 돌격!' : `${battle.enemy.name}의 접현 강습!`} 적 선원 -${enemyCasualties} / 아군 선원 -${playerCasualties}`,
    isPlayer ? 'player' : 'enemy',
  );

  if (nextEnemyCrew <= 0 || nextEnemyMorale <= 15) {
    const loot = buildLoot(next, true);
    next = {
      ...next,
      phase: { kind: 'victory_captured', loot, capturedShipId: next.enemy.shipId },
    };
    next = appendBattleLog(
      next,
      `백병전 승리! ${next.enemy.name}을(를) 온전히 나포했습니다!`,
      'gold',
    );
  } else if (nextPlayerCrew <= 1 && playerPower < enemyPower * 0.65) {
    next = { ...next, phase: { kind: 'defeated' } };
    next = appendBattleLog(next, '선원이 대부분 쓰러져 백병전에서 패배했습니다.', 'warning');
  }

  return next;
}

function stepEnemyTurn(battle: BattleState): BattleState {
  if (battle.phase.kind !== 'player_turn') return battle;
  let next: BattleState = {
    ...battle,
    enemy: { ...battle.enemy, bracing: false },
  };

  const canHitPort = getBroadsideTiles(next.enemy, 'port', next.gridWidth, next.gridHeight).some(
    (t) => t.x === next.player.x && t.y === next.player.y,
  );
  const canHitStbd = getBroadsideTiles(next.enemy, 'starboard', next.gridWidth, next.gridHeight).some(
    (t) => t.x === next.player.x && t.y === next.player.y,
  );

  if (canHitPort || canHitStbd) {
    const res = resolveBroadside(next, canHitPort ? 'port' : 'starboard', false);
    if (res.ok) next = res.value;
    if (next.phase.kind !== 'player_turn') return next;
  } else if (
    next.enemyKind !== 'merchant' &&
    manhattanDist(next.enemy, next.player) <= 1 &&
    next.enemy.crew >= next.player.crew * 0.75
  ) {
    next = resolveBoarding(next, false);
    if (next.phase.kind !== 'player_turn') return next;
  }

  // Movement/positioning step (merchants pull away; pirates close to broadside distance).
  const [fx, fy] = HEADING_VECS[next.enemy.heading];
  const nx = next.enemy.x + fx;
  const ny = next.enemy.y + fy;
  const inBounds = nx >= 0 && nx < next.gridWidth && ny >= 0 && ny < next.gridHeight;
  const free = !(nx === next.player.x && ny === next.player.y);

  const curDist = manhattanDist(next.enemy, next.player);
  if (next.enemyKind === 'merchant') {
    if (inBounds && free && manhattanDist({ x: nx, y: ny }, next.player) >= curDist) {
      next = { ...next, enemy: { ...next.enemy, x: nx, y: ny } };
    } else {
      const turnDir = (next.turn % 2 === 0 ? getStarboardHeading(next.enemy.heading) : getPortHeading(next.enemy.heading));
      next = { ...next, enemy: { ...next.enemy, heading: turnDir } };
    }
  } else {
    const wantsMove = inBounds && free && manhattanDist({ x: nx, y: ny }, next.player) < curDist && curDist > 2;
    if (wantsMove) {
      next = { ...next, enemy: { ...next.enemy, x: nx, y: ny } };
    } else {
      // Turn to present broadside to the player; if neither single turn aligns, turn toward player.
      const portH = getPortHeading(next.enemy.heading);
      const stbdH = getStarboardHeading(next.enemy.heading);
      const portAligned = getBroadsideTiles(
        { ...next.enemy, heading: portH },
        'port',
        next.gridWidth,
        next.gridHeight,
      ).some((t) => t.x === next.player.x && t.y === next.player.y) ||
        getBroadsideTiles(
          { ...next.enemy, heading: portH },
          'starboard',
          next.gridWidth,
          next.gridHeight,
        ).some((t) => t.x === next.player.x && t.y === next.player.y);
      const stbdAligned = getBroadsideTiles(
        { ...next.enemy, heading: stbdH },
        'port',
        next.gridWidth,
        next.gridHeight,
      ).some((t) => t.x === next.player.x && t.y === next.player.y) ||
        getBroadsideTiles(
          { ...next.enemy, heading: stbdH },
          'starboard',
          next.gridWidth,
          next.gridHeight,
        ).some((t) => t.x === next.player.x && t.y === next.player.y);
      let bestHeading = portH;
      if (portAligned) {
        bestHeading = portH;
      } else if (stbdAligned) {
        bestHeading = stbdH;
      } else {
        const [px, py] = HEADING_VECS[portH];
        const [sx, sy] = HEADING_VECS[stbdH];
        const dPort = manhattanDist({ x: next.enemy.x + px, y: next.enemy.y + py }, next.player);
        const dStbd = manhattanDist({ x: next.enemy.x + sx, y: next.enemy.y + sy }, next.player);
        bestHeading = dPort <= dStbd ? portH : stbdH;
      }
      next = { ...next, enemy: { ...next.enemy, heading: bestHeading } };
    }
  }

  return {
    ...next,
    turn: next.turn + 1,
    player: { ...next.player, bracing: false },
    phase: { kind: 'player_turn', ap: WORLD_CONSTANTS.BATTLE_MAX_AP },
  };
}

export function executeBattleAction(
  battle: BattleState,
  action: BattleAction,
): Result<BattleState, BattleActionError> {
  if (battle.phase.kind !== 'player_turn') return err('BATTLE_FINISHED');
  const ap = battle.phase.ap;

  if (action.type === 'end_turn') {
    return ok(stepEnemyTurn(battle));
  }

  if (ap <= 0) return err('NO_AP');

  const spendAp = (state: BattleState, cost: number): BattleState => {
    if (state.phase.kind !== 'player_turn') return state;
    const rem = Math.max(0, state.phase.ap - cost);
    if (rem === 0) {
      return stepEnemyTurn({ ...state, phase: { kind: 'player_turn', ap: 0 } });
    }
    return { ...state, phase: { kind: 'player_turn', ap: rem } };
  };

  switch (action.type) {
    case 'move_forward': {
      const [dx, dy] = HEADING_VECS[battle.player.heading];
      const bonusStep = battle.player.heading === battle.windHeading ? 1 : 0;
      let tx = battle.player.x;
      let ty = battle.player.y;
      let moved = 0;
      for (let s = 0; s < 1 + bonusStep; s++) {
        const cx = tx + dx;
        const cy = ty + dy;
        if (cx < 0 || cx >= battle.gridWidth || cy < 0 || cy >= battle.gridHeight) break;
        if (cx === battle.enemy.x && cy === battle.enemy.y) break;
        tx = cx;
        ty = cy;
        moved++;
      }
      if (moved === 0) return err('OUT_OF_BOUNDS');
      let next: BattleState = {
        ...battle,
        player: { ...battle.player, x: tx, y: ty },
      };
      next = appendBattleLog(
        next,
        bonusStep > 0 && moved > 1
          ? `순풍을 받아 ${moved}칸 전진했습니다.`
          : `${moved}칸 전진했습니다.`,
        'info',
      );
      return ok(spendAp(next, 1));
    }
    case 'turn_left': {
      const next = appendBattleLog(
        { ...battle, player: { ...battle.player, heading: getPortHeading(battle.player.heading) } },
        '좌현으로 90° 선회했습니다.',
        'info',
      );
      return ok(spendAp(next, 1));
    }
    case 'turn_right': {
      const next = appendBattleLog(
        { ...battle, player: { ...battle.player, heading: getStarboardHeading(battle.player.heading) } },
        '우현으로 90° 선회했습니다.',
        'info',
      );
      return ok(spendAp(next, 1));
    }
    case 'broadside_port':
    case 'broadside_starboard': {
      const res = resolveBroadside(
        battle,
        action.type === 'broadside_port' ? 'port' : 'starboard',
        true,
      );
      if (!res.ok) return res;
      return ok(spendAp(res.value, 1));
    }
    case 'board': {
      if (!canBoard(battle)) return err('TOO_FAR_TO_BOARD');
      const next = resolveBoarding(battle, true);
      if (next.phase.kind !== 'player_turn') return ok(next);
      return ok(stepEnemyTurn(next));
    }
    case 'brace': {
      if (battle.player.bracing) return err('ALREADY_BRACING');
      const patch = Math.min(battle.player.maxHull - battle.player.hull, 8);
      const next = appendBattleLog(
        {
          ...battle,
          player: {
            ...battle.player,
            hull: battle.player.hull + patch,
            bracing: true,
          },
        },
        patch > 0 ? `충격 대비 태세 및 응급 수리 (+${patch} 내구도, 피격 피해 경감)` : '충격 대비 태세 (피격 피해 35% 경감)',
        'info',
      );
      return ok(spendAp(next, 1));
    }
    case 'flee': {
      const chance = getFleeChancePct(battle);
      const roll = randomInt(battle.rngState, 1, 100);
      if (roll.value <= chance) {
        const fled = appendBattleLog(
          { ...battle, rngState: roll.state, phase: { kind: 'fled' } },
          `적의 추격을 따돌리고 전투 해역을 벗어났습니다! (성공률 ${chance}%)`,
          'gold',
        );
        return ok(fled);
      }
      const failed = appendBattleLog(
        { ...battle, rngState: roll.state },
        `도주에 실패했습니다! 적이 포문을 돌립니다. (성공률 ${chance}%)`,
        'warning',
      );
      return ok(stepEnemyTurn(failed));
    }
  }
}

export function applyBattleResolution(
  state: GameState,
  data: StaticGameData,
  battle: BattleState,
  captureChoice?: CaptureChoice,
): Result<GameState, string> {
  if (battle.phase.kind === 'player_turn') {
    return err('전투가 아직 진행 중입니다.');
  }

  const nextCargo: Record<string, { readonly quantity: number; readonly avgBuyPrice: number }> = {
    ...state.ship.cargo,
  };
  let nextDucats = state.ducats;
  let nextShipId = state.ship.shipId;
  let nextCabins = state.ship.cabins;
  let nextHull = Math.max(1, Math.round(battle.player.hull));
  let nextCrew = Math.max(1, Math.round(battle.player.crew));
  let nextMorale = battle.player.morale;
  let nextFleets = state.npcFleets;
  let nextDiplomacy = state.diplomacy;
  let nextStats = state.stats;
  let nextQuests = state.quests;
  let nextQuestId = state.nextQuestId;
  let nextStatus = state.status;
  let nextX = state.ship.x;
  let nextY = state.ship.y;
  let nextLedger = state.ledger;
  let logText = '';
  let logTone: 'info' | 'gold' | 'warning' = 'info';

  const shipDef = data.shipsById.get(state.ship.shipId) ?? data.ships[0]!;
  let freeCargo = Math.max(
    0,
    getEffectiveShipStats(shipDef, state.ship.cabins).maxCargo - getUsedCargo(nextCargo, data),
  );

  const plunderCargo = (lootCargo: Readonly<Record<string, number>>) => {
    let overflowCash = 0;
    for (const [goodId, qty] of Object.entries(lootCargo)) {
      const good = data.goodsById.get(goodId as GoodId);
      if (!good || qty <= 0) continue;
      const canFit = Math.floor(freeCargo / good.unitWeight);
      const keep = Math.min(qty, canFit);
      const excess = qty - keep;
      if (keep > 0) {
        const prev = nextCargo[goodId];
        nextCargo[goodId] = {
          quantity: (prev?.quantity ?? 0) + keep,
          avgBuyPrice: prev ? prev.avgBuyPrice : 1,
        };
        freeCargo -= keep * good.unitWeight;
      }
      if (excess > 0) {
        overflowCash += Math.round(excess * good.basePrice * 0.7);
      }
    }
    return overflowCash;
  };

  if (battle.phase.kind === 'victory_sunk') {
    const targetFleet = state.npcFleets.find((f) => f.id === battle.fleetId);
    nextDucats += battle.phase.loot.ducats;
    const overflow = plunderCargo(battle.phase.loot.cargo);
    nextDucats += overflow;
    let diploNote = '';
    if (targetFleet) {
      const ripple = applyCombatDiplomacyRipple(state, data, targetFleet);
      nextDiplomacy = ripple.diplomacy;
      diploNote = ` · ${ripple.summary}`;
    }
    const questRes = resolveQuestOnFleetDefeated(
      { ...state, diplomacy: nextDiplomacy },
      data,
      battle.fleetId,
    );
    nextQuests = questRes.quests;
    nextDucats += questRes.rewardDucats;
    if (questRes.completedCount > 0) {
      nextDiplomacy = { ...nextDiplomacy, playerRelations: questRes.playerRelations };
    }
    const qNote = questRes.summary ? ` · ${questRes.summary}` : '';
    nextFleets = removeNpcFleet(nextFleets, battle.fleetId);
    nextStats = {
      ...nextStats,
      battlesWon: nextStats.battlesWon + 1,
      shipsSunk: nextStats.shipsSunk + 1,
      questsCompleted: nextStats.questsCompleted + questRes.completedCount,
    };
    logText = `${battle.enemy.name} 격침 승리! +${(battle.phase.loot.ducats + overflow + questRes.rewardDucats).toLocaleString()} 두카트 전리품 획득${diploNote}${qNote}`;
    logTone = 'gold';
  } else if (battle.phase.kind === 'victory_captured') {
    const targetFleet = state.npcFleets.find((f) => f.id === battle.fleetId);
    nextDucats += battle.phase.loot.ducats;
    const choice: CaptureChoice = captureChoice ?? 'sell_prize';
    let prizeNote = '';
    if (choice === 'keep_ship') {
      const prizeDef = data.shipsById.get(battle.phase.capturedShipId);
      if (prizeDef) {
        const oldTradeIn = getShipTradeInValue(shipDef, nextHull);
        nextDucats += oldTradeIn;
        nextShipId = prizeDef.id;
        nextCabins = getDefaultCabins(prizeDef);
        nextHull = Math.max(Math.round(prizeDef.maxHull * 0.45), Math.round(battle.enemy.hull));
        nextCrew = clamp(nextCrew, prizeDef.minCrew, prizeDef.maxCrew);
        const capMax = getEffectiveShipStats(prizeDef, nextCabins).maxCargo;
        let currentUsed = getUsedCargo(nextCargo, data);
        let liquidatedValue = 0;
        if (currentUsed > capMax) {
          // Liquidate excess cargo from lowest unit value upward so usedCargo <= maxCargo invariant holds.
          const lots = Object.entries(nextCargo)
            .filter(([, lot]) => lot.quantity > 0)
            .sort((a, b) => {
              const ga = data.goodsById.get(a[0] as GoodId)?.basePrice ?? 0;
              const gb = data.goodsById.get(b[0] as GoodId)?.basePrice ?? 0;
              return ga - gb;
            });
          for (const [goodId, lot] of lots) {
            if (currentUsed <= capMax) break;
            const gDef = data.goodsById.get(goodId as GoodId);
            const wt = Math.max(1, gDef?.unitWeight ?? 1);
            const excessUnits = Math.min(lot.quantity, Math.ceil((currentUsed - capMax) / wt));
            if (excessUnits <= 0) continue;
            const remain = lot.quantity - excessUnits;
            if (remain <= 0) delete nextCargo[goodId];
            else nextCargo[goodId] = { quantity: remain, avgBuyPrice: lot.avgBuyPrice };
            currentUsed -= excessUnits * wt;
            liquidatedValue += Math.round(excessUnits * (gDef?.basePrice ?? 20) * 0.75);
          }
          nextDucats += liquidatedValue;
        }
        freeCargo = Math.max(0, capMax - getUsedCargo(nextCargo, data));
        prizeNote = `${prizeDef.name}을(를) 새 기함으로 편입 (기존선 매각 +${oldTradeIn.toLocaleString()}${
          liquidatedValue > 0 ? `, 초과 화물 처분 +${liquidatedValue.toLocaleString()}` : ''
        })`;
      }
    } else {
      nextDucats += battle.phase.loot.prizeShipValue;
      prizeNote = `나포선 경매 매각 +${battle.phase.loot.prizeShipValue.toLocaleString()}`;
    }
    let diploNote = '';
    if (targetFleet) {
      const ripple = applyCombatDiplomacyRipple(state, data, targetFleet);
      nextDiplomacy = ripple.diplomacy;
      diploNote = ` · ${ripple.summary}`;
    }
    const overflow = plunderCargo(battle.phase.loot.cargo);
    nextDucats += overflow;
    const questRes = resolveQuestOnFleetDefeated(
      { ...state, diplomacy: nextDiplomacy },
      data,
      battle.fleetId,
    );
    nextQuests = questRes.quests;
    nextDucats += questRes.rewardDucats;
    if (questRes.completedCount > 0) {
      nextDiplomacy = { ...nextDiplomacy, playerRelations: questRes.playerRelations };
    }
    const qNote = questRes.summary ? ` · ${questRes.summary}` : '';
    nextFleets = removeNpcFleet(nextFleets, battle.fleetId);
    nextStats = {
      ...nextStats,
      battlesWon: nextStats.battlesWon + 1,
      shipsCaptured: nextStats.shipsCaptured + 1,
      questsCompleted: nextStats.questsCompleted + questRes.completedCount,
      galleonAcquired: nextStats.galleonAcquired || nextShipId === WORLD_CONSTANTS.GOAL_SHIP_ID,
    };
    logText = `${battle.enemy.name} 나포 성공! ${prizeNote}${diploNote}${qNote}`;
    logTone = 'gold';
  } else if (battle.phase.kind === 'fled') {
    nextFleets = setNpcFleetCooldown(
      nextFleets,
      battle.fleetId,
      state.day + WORLD_CONSTANTS.NPC_COOLDOWN_DAYS,
    );
    logText = `${battle.enemy.name} 해전에서 철수했습니다. (며칠간 추격 유예)`;
    logTone = 'info';
  } else {
    // Defeated soft-lock safeguard: tow safely to nearest port.
    const nearest = findNearestPort(state.ship.x, state.ship.y, data);
    const rescuePort = nearest ? nearest.port : data.ports[0]!;
    const salvageFee = Math.min(nextDucats, Math.max(120, Math.round(nextDucats * 0.18)));
    nextDucats = Math.max(0, nextDucats - salvageFee);
    nextX = rescuePort.x;
    nextY = rescuePort.y;
    nextHull = Math.max(Math.round(shipDef.maxHull * 0.4), 20);
    nextCrew = Math.max(shipDef.minCrew, nextCrew);
    nextMorale = 45;
    nextStatus = { kind: 'docked', portId: rescuePort.id };
    nextFleets = setNpcFleetCooldown(
      nextFleets,
      battle.fleetId,
      state.day + WORLD_CONSTANTS.NPC_COOLDOWN_DAYS + 2,
    );
    const portMarket = state.markets[rescuePort.id];
    if (portMarket) {
      nextLedger = recordPortLedger(nextLedger, rescuePort.id, state.day, portMarket, state.worldEvents);
    }
    const visited = nextStats.portsVisited.includes(rescuePort.id)
      ? nextStats.portsVisited
      : [...nextStats.portsVisited, rescuePort.id];
    nextStats = { ...nextStats, rescueCount: nextStats.rescueCount + 1, portsVisited: visited };
    logText = `해전 패배로 ${rescuePort.name}에 긴급 예인되었습니다 (-${salvageFee.toLocaleString()} 두카트).`;
    logTone = 'warning';
  }

  const refreshed = refreshQuests(
    { quests: nextQuests, nextQuestId, npcFleets: nextFleets, day: state.day },
    data,
  );
  nextQuests = refreshed.quests;
  nextQuestId = refreshed.nextQuestId;

  return ok({
    ...state,
    rngState: battle.rngState,
    ducats: Math.round(nextDucats),
    ship: {
      ...state.ship,
      shipId: nextShipId,
      x: nextX,
      y: nextY,
      hull: nextHull,
      crew: nextCrew,
      morale: nextMorale,
      cabins: nextCabins,
      cargo: nextCargo,
    },
    npcFleets: nextFleets,
    quests: nextQuests,
    nextQuestId,
    diplomacy: nextDiplomacy,
    ledger: nextLedger,
    status: nextStatus,
    stats: nextStats,
    recentLog: [
      {
        id: state.nextLogId,
        day: state.day,
        text: logText,
        tone: logTone,
      },
      ...state.recentLog,
    ].slice(0, 20),
    nextLogId: state.nextLogId + 1,
  });
}
