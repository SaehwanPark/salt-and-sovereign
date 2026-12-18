import { clamp } from '../geometry.ts';
import { nextRandom, randomInt, randomRange } from '../rng.ts';
import { WORLD_CONSTANTS } from '../types.ts';
import type {
  GameState,
  GoodId,
  PortId,
  StaticGameData,
  TavernRumor,
  WorldEvent,
  WorldEventKind,
} from '../types.ts';
import { getSeasonInfo, getSeasonTradeNote } from './season.ts';

interface EventTemplate {
  readonly kind: WorldEventKind;
  readonly label: string;
  readonly goods: readonly string[];
  readonly minMul: number;
  readonly maxMul: number;
  readonly minDays: number;
  readonly maxDays: number;
  readonly describe: (portName: string, goodNames: string) => string;
}

const EVENT_TEMPLATES: readonly EventTemplate[] = [
  {
    kind: 'drought',
    label: '가뭄',
    goods: ['grain', 'olive_oil', 'wine'],
    minMul: 1.24,
    maxMul: 1.44,
    minDays: 10,
    maxDays: 18,
    describe: (portName, goodNames) => `${portName} 일대에 가뭄이 들어 ${goodNames} 가격이 급등했습니다.`,
  },
  {
    kind: 'storm',
    label: '해상 태풍',
    goods: ['salt', 'timber', 'spices'],
    minMul: 1.22,
    maxMul: 1.4,
    minDays: 7,
    maxDays: 14,
    describe: (portName, goodNames) => `${portName} 근해의 태풍으로 입항이 지연되어 ${goodNames} 공급이 부족합니다.`,
  },
  {
    kind: 'plague',
    label: '역병 유행',
    goods: ['silk', 'spices', 'glass'],
    minMul: 1.26,
    maxMul: 1.48,
    minDays: 9,
    maxDays: 16,
    describe: (portName, goodNames) => `${portName} 항구에 역병 경보가 내려져 ${goodNames} 유통이 크게 위축되었습니다.`,
  },
  {
    kind: 'bumper_harvest',
    label: '대풍년',
    goods: ['grain', 'olive_oil', 'wine'],
    minMul: 0.72,
    maxMul: 0.84,
    minDays: 10,
    maxDays: 18,
    describe: (portName, goodNames) => `${portName} 주변에 대풍년이 들어 ${goodNames} 가격이 크게 하락했습니다.`,
  },
  {
    kind: 'festival',
    label: '대교역 축제',
    goods: ['glass', 'silk', 'wine'],
    minMul: 1.18,
    maxMul: 1.34,
    minDays: 8,
    maxDays: 14,
    describe: (portName, goodNames) => `${portName}에서 귀족 축제가 열려 ${goodNames} 수요가 치솟고 있습니다.`,
  },
];

export function isEventActiveOnDay(event: WorldEvent, day: number): boolean {
  return day >= event.startDay && day < event.startDay + event.durationDays;
}

export function getPortEventInfo(
  events: readonly WorldEvent[],
  portId: PortId | string,
  goodId: GoodId | string,
  day: number,
): { readonly multiplier: number; readonly activeEvent: WorldEvent | null } {
  let mul = 1;
  let dominant: WorldEvent | null = null;
  let maxDeviation = 0;

  for (const ev of events) {
    if (ev.portId !== portId) continue;
    if (!isEventActiveOnDay(ev, day)) continue;
    if (!ev.goodIds.includes(goodId as GoodId)) continue;
    mul *= ev.priceMultiplier;
    const dev = Math.abs(ev.priceMultiplier - 1);
    if (dev >= maxDeviation) {
      maxDeviation = dev;
      dominant = ev;
    }
  }

  return {
    multiplier: clamp(
      mul,
      WORLD_CONSTANTS.MIN_EVENT_MULTIPLIER,
      WORLD_CONSTANTS.MAX_EVENT_MULTIPLIER,
    ),
    activeEvent: dominant,
  };
}

export interface AdvanceEventsResult {
  readonly worldEvents: readonly WorldEvent[];
  readonly rumors: readonly TavernRumor[];
  readonly rngState: number;
  readonly nextEventId: number;
  readonly nextRumorId: number;
  readonly spawnedEvent: WorldEvent | null;
}

/**
 * Advances active world events by one day: expires finished events, occasionally spawns
 * a new regional disaster/boom, and emits matching tavern rumors.
 */
export function advanceWorldEventsOneDay(
  input: {
    readonly worldEvents: readonly WorldEvent[];
    readonly rumors: readonly TavernRumor[];
    readonly rngState: number;
    readonly nextEventId: number;
    readonly nextRumorId: number;
    readonly day: number;
  },
  data: StaticGameData,
): AdvanceEventsResult {
  let rngState = input.rngState;
  let nextEventId = input.nextEventId;
  let nextRumorId = input.nextRumorId;
  const active = input.worldEvents.filter((ev) => isEventActiveOnDay(ev, input.day));
  let rumors = [...input.rumors];
  let spawnedEvent: WorldEvent | null = null;

  const chanceRoll = nextRandom(rngState);
  rngState = chanceRoll.state;

  // Higher spawn chance when world is quiet; keeps market alive without overwhelming chaos.
  const spawnThreshold = active.length === 0 ? 0.42 : active.length < 2 ? 0.22 : 0.1;
  if (
    data.ports.length > 0 &&
    active.length < WORLD_CONSTANTS.MAX_ACTIVE_EVENTS &&
    chanceRoll.value < spawnThreshold
  ) {
    const portRoll = randomInt(rngState, 0, data.ports.length - 1);
    rngState = portRoll.state;
    const port = data.ports[portRoll.value];

    const tmplRoll = randomInt(rngState, 0, EVENT_TEMPLATES.length - 1);
    rngState = tmplRoll.state;
    const tmpl = EVENT_TEMPLATES[tmplRoll.value];

    if (port && tmpl) {
      const mulRoll = randomRange(rngState, tmpl.minMul, tmpl.maxMul);
      rngState = mulRoll.state;
      const durRoll = randomInt(rngState, tmpl.minDays, tmpl.maxDays);
      rngState = durRoll.state;

      const validGoodIds = tmpl.goods
        .filter((id) => data.goodsById.has(id as GoodId))
        .map((id) => id as GoodId);

      if (validGoodIds.length > 0) {
        const goodNames = validGoodIds
          .map((id) => data.goodsById.get(id)?.name ?? id)
          .join('·');

        const ev: WorldEvent = {
          id: nextEventId++,
          kind: tmpl.kind,
          portId: port.id,
          goodIds: validGoodIds,
          priceMultiplier: Math.round(mulRoll.value * 100) / 100,
          label: tmpl.label,
          description: tmpl.describe(port.name, goodNames),
          startDay: input.day,
          durationDays: durRoll.value,
        };
        active.push(ev);
        spawnedEvent = ev;

        const rumor: TavernRumor = {
          id: nextRumorId++,
          day: input.day,
          portId: port.id,
          kind: 'event',
          title: `${port.name} ${tmpl.label}`,
          text: `${tmpl.describe(port.name, goodNames)} (${durRoll.value}일간 지속 예상)`,
          targetPortId: port.id,
          ...(validGoodIds[0] ? { goodId: validGoodIds[0] } : {}),
          tone: ev.priceMultiplier > 1 ? 'warning' : 'gold',
        };
        rumors = [rumor, ...rumors].slice(0, WORLD_CONSTANTS.MAX_RUMORS);
      }
    }
  }

  // Emit season change rumor on day 1 of each new season.
  const season = getSeasonInfo(input.day);
  if (input.day > 1 && season.dayInSeason === 1) {
    const startPort = data.ports[0];
    if (startPort) {
      rumors = [
        {
          id: nextRumorId++,
          day: input.day,
          portId: startPort.id,
          kind: 'season' as const,
          title: `${season.name} 계절 도래`,
          text: getSeasonTradeNote(season.id),
          tone: 'info' as const,
        },
        ...rumors,
      ].slice(0, WORLD_CONSTANTS.MAX_RUMORS);
    }
  }

  return {
    worldEvents: active,
    rumors,
    rngState,
    nextEventId,
    nextRumorId,
    spawnedEvent,
  };
}

/**
 * Generates contextual tavern rumors visible from the currently docked port.
 * Combines live regional events, seasonal trade advice, and a profitable specialty tip.
 */
export function getTavernRumorsForPort(
  state: GameState,
  data: StaticGameData,
  portId: PortId,
): readonly TavernRumor[] {
  const results: TavernRumor[] = [];
  const season = getSeasonInfo(state.day);

  results.push({
    id: -1,
    day: state.day,
    portId,
    kind: 'season',
    title: `현재 계절: ${season.name} (${season.dayInSeason}/${WORLD_CONSTANTS.SEASON_LENGTH_DAYS}일)`,
    text: getSeasonTradeNote(season.id),
    tone: 'info',
  });

  // Surface active world events as actionable rumors.
  for (const ev of state.worldEvents) {
    if (!isEventActiveOnDay(ev, state.day)) continue;
    const targetPort = data.portsById.get(ev.portId);
    const remainingDays = Math.max(1, ev.startDay + ev.durationDays - state.day);
    results.push({
      id: -100 - ev.id,
      day: ev.startDay,
      portId: ev.portId,
      kind: 'event',
      title: `${targetPort?.name ?? ev.portId} · ${ev.label}`,
      text: `${ev.description} (잔여 약 ${remainingDays}일)`,
      targetPortId: ev.portId,
      ...(ev.goodIds[0] ? { goodId: ev.goodIds[0] } : {}),
      tone: ev.priceMultiplier >= 1 ? 'warning' : 'gold',
    });
  }

  // Always offer one helpful origin-to-demand whisper from the static world economy.
  const currentPort = data.portsById.get(portId);
  if (currentPort) {
    const origins = data.goods.filter((g) => currentPort.market[g.id]?.isOrigin);
    const featured = origins[state.day % Math.max(1, origins.length)];
    if (featured) {
      let bestTarget = data.ports[0];
      let bestMul = 0;
      for (const other of data.ports) {
        if (other.id === portId) continue;
        const m = other.market[featured.id]?.priceMultiplier ?? 0;
        if (m > bestMul) {
          bestMul = m;
          bestTarget = other;
        }
      }
      if (bestTarget && bestMul > 1) {
        results.push({
          id: -900,
          day: state.day,
          portId,
          kind: 'opportunity',
          title: `선원들의 소문: ${featured.name} 판로`,
          text: `${currentPort.name}의 특산물 ${featured.name}을(를) ${bestTarget.name}에 싣고 가면 높은 시세를 받을 수 있다는 이야기가 돕니다.`,
          targetPortId: bestTarget.id,
          goodId: featured.id,
          tone: 'gold',
        });
      }
    }
  }

  // Append recent logged rumors not already listed as active events.
  for (const r of state.rumors) {
    if (results.length >= 8) break;
    if (r.kind === 'event') continue;
    results.push(r);
  }

  return results;
}
