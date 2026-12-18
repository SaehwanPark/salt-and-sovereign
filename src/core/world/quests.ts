import { clamp } from '../geometry.ts';
import { getMajorFactions } from '../diplomacy/factions.ts';
import { err, ok, WORLD_CONSTANTS } from '../types.ts';
import type {
  FactionId,
  GameState,
  HuntQuest,
  HuntQuestId,
  NpcFleetId,
  NpcFleetState,
  Result,
  StaticGameData,
} from '../types.ts';

export type QuestError =
  | 'UNKNOWN_QUEST'
  | 'QUEST_NOT_AVAILABLE'
  | 'QUEST_NOT_ACTIVE'
  | 'MAX_ACTIVE_QUESTS';

function buildQuestForFleet(
  questNum: number,
  fleet: NpcFleetState,
  data: StaticGameData,
  day: number,
): HuntQuest {
  const majors = getMajorFactions(data);
  const issuer =
    fleet.kind === 'rival'
      ? majors.find((m) => m.id !== fleet.factionId) ?? majors[0]
      : majors[questNum % Math.max(1, majors.length)];
  const issuerFactionId = (issuer?.id ?? 'portugal') as FactionId;
  const issuerName = issuer?.shortName ?? '해양 왕국';

  const isLegendary = fleet.kind === 'named_pirate';
  const rewardDucats = isLegendary ? 1450 : 1850;
  const rewardRep = isLegendary ? 18 : 22;

  return {
    id: `quest_${questNum}` as HuntQuestId,
    kind: isLegendary ? 'legendary_pirate' : 'rival_fleet',
    title: isLegendary
      ? `전설적 해적 토벌: ${fleet.captainName}`
      : `라이벌 함대 제압: ${fleet.captainName}`,
    description: isLegendary
      ? `${issuerName} 해군성이 ${fleet.name}(선장 ${fleet.captainName})에 막대한 현상금을 걸었습니다. 격침 또는 나포 시 포상금이 지급됩니다.`
      : `${issuerName} 상단이 라이벌 제독 ${fleet.captainName}의 ${fleet.name} 제압을 의뢰했습니다. 승리 시 현상금과 명성을 획득합니다.`,
    issuerFactionId,
    targetFleetId: fleet.id,
    targetFleetName: fleet.name,
    targetCaptainName: fleet.captainName,
    rewardDucats,
    rewardRep,
    createdDay: day,
    expiresDay: day + 45,
    status: 'available',
  };
}

/**
 * Keeps the dynamic bounty/rival quest board populated with live world targets
 * and clears expired or vanished targets cleanly.
 */
export function refreshQuests(
  state: Pick<GameState, 'quests' | 'nextQuestId' | 'npcFleets' | 'day'>,
  data: StaticGameData,
): { readonly quests: readonly HuntQuest[]; readonly nextQuestId: number } {
  const liveIds = new Set<string>(state.npcFleets.map((f) => f.id));
  const kept: HuntQuest[] = state.quests.filter((q) => {
    if (q.status === 'completed' || q.status === 'expired') return false;
    if (state.day > q.expiresDay) return false;
    if (!liveIds.has(q.targetFleetId)) return false;
    return true;
  });

  const targetedIds = new Set<string>(kept.map((q) => q.targetFleetId));
  let nextId = state.nextQuestId;
  const candidates = state.npcFleets.filter(
    (f) => (f.kind === 'named_pirate' || f.kind === 'rival') && !targetedIds.has(f.id),
  );

  for (const fleet of candidates) {
    if (kept.length >= WORLD_CONSTANTS.MAX_BOARD_QUESTS) break;
    kept.push(buildQuestForFleet(nextId++, fleet, data, state.day));
    targetedIds.add(fleet.id);
  }

  return { quests: kept, nextQuestId: nextId };
}

export function acceptHuntQuest(
  state: GameState,
  questId: HuntQuestId,
): Result<GameState, QuestError> {
  const target = state.quests.find((q) => q.id === questId);
  if (!target) return err('UNKNOWN_QUEST');
  if (target.status !== 'available') return err('QUEST_NOT_AVAILABLE');

  const activeCount = state.quests.filter((q) => q.status === 'active').length;
  if (activeCount >= WORLD_CONSTANTS.MAX_ACTIVE_QUESTS) {
    return err('MAX_ACTIVE_QUESTS');
  }

  return ok({
    ...state,
    quests: state.quests.map((q) => (q.id === questId ? { ...q, status: 'active' as const } : q)),
    recentLog: [
      {
        id: state.nextLogId,
        day: state.day,
        text: `[의뢰 수락] ${target.title} (보상 ${target.rewardDucats.toLocaleString()}d)`,
        tone: 'gold' as const,
      },
      ...state.recentLog,
    ].slice(0, 20),
    nextLogId: state.nextLogId + 1,
  });
}

export function abandonHuntQuest(
  state: GameState,
  questId: HuntQuestId,
): Result<GameState, QuestError> {
  const target = state.quests.find((q) => q.id === questId);
  if (!target) return err('UNKNOWN_QUEST');
  if (target.status !== 'active') return err('QUEST_NOT_ACTIVE');

  return ok({
    ...state,
    quests: state.quests.map((q) => (q.id === questId ? { ...q, status: 'available' as const } : q)),
    recentLog: [
      {
        id: state.nextLogId,
        day: state.day,
        text: `[의뢰 취소] ${target.title}`,
        tone: 'info' as const,
      },
      ...state.recentLog,
    ].slice(0, 20),
    nextLogId: state.nextLogId + 1,
  });
}

export interface QuestResolutionSummary {
  readonly quests: readonly HuntQuest[];
  readonly rewardDucats: number;
  readonly completedCount: number;
  readonly playerRelations: GameState['diplomacy']['playerRelations'];
  readonly summary: string;
}

/**
 * Resolves any active hunt quests matching the defeated/captured NPC fleet.
 */
export function resolveQuestOnFleetDefeated(
  state: GameState,
  data: StaticGameData,
  defeatedFleetId: NpcFleetId,
): QuestResolutionSummary {
  let rewardDucats = 0;
  let completedCount = 0;
  const nextRels: Record<string, { readonly reputation: number; readonly bounty: number }> = {
    ...state.diplomacy.playerRelations,
  };
  const notes: string[] = [];

  const nextQuests = state.quests.map((q) => {
    if (q.status === 'active' && q.targetFleetId === defeatedFleetId) {
      rewardDucats += q.rewardDucats;
      completedCount += 1;
      const prev = nextRels[q.issuerFactionId] ?? { reputation: 0, bounty: 0 };
      nextRels[q.issuerFactionId] = {
        ...prev,
        reputation: clamp(prev.reputation + q.rewardRep, -100, 100),
      };
      const issuerName = data.factionsById.get(q.issuerFactionId)?.shortName ?? q.issuerFactionId;
      notes.push(`의뢰 완료(+${q.rewardDucats.toLocaleString()}d · ${issuerName} 평판 +${q.rewardRep})`);
      return { ...q, status: 'completed' as const };
    }
    return q;
  });

  return {
    quests: nextQuests,
    rewardDucats,
    completedCount,
    playerRelations: nextRels,
    summary: notes.join(' · '),
  };
}
