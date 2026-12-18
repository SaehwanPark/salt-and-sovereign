import { clamp } from '../geometry.ts';
import { WORLD_CONSTANTS } from '../types.ts';
import type { GoodId, SeasonId, SeasonInfo } from '../types.ts';

const SEASON_ORDER: readonly SeasonId[] = ['spring', 'summer', 'autumn', 'winter'];

const SEASON_META: Readonly<Record<SeasonId, { readonly name: string; readonly englishName: string }>> = {
  spring: { name: '봄', englishName: 'Spring' },
  summer: { name: '여름', englishName: 'Summer' },
  autumn: { name: '가을', englishName: 'Autumn' },
  winter: { name: '겨울', englishName: 'Winter' },
};

/**
 * Seasonal production/demand multiplier per good.
 * Centered around 1.0 so no good suffers permanent inflation or collapse.
 */
const GOOD_SEASON_MULTIPLIERS: Readonly<Record<SeasonId, Readonly<Record<string, number>>>> = {
  spring: {
    grain: 1.08,
    salt: 1.0,
    timber: 0.92,
    olive_oil: 1.04,
    wine: 1.05,
    glass: 0.98,
    silk: 1.06,
    spices: 1.04,
  },
  summer: {
    grain: 0.94,
    salt: 0.88,
    timber: 0.96,
    olive_oil: 1.06,
    wine: 1.08,
    glass: 1.02,
    silk: 0.96,
    spices: 0.94,
  },
  autumn: {
    grain: 0.88,
    salt: 1.04,
    timber: 1.04,
    olive_oil: 0.88,
    wine: 0.86,
    glass: 1.04,
    silk: 1.0,
    spices: 1.02,
  },
  winter: {
    grain: 1.14,
    salt: 1.1,
    timber: 1.1,
    olive_oil: 1.04,
    wine: 1.02,
    glass: 0.96,
    silk: 1.08,
    spices: 1.16,
  },
};

const SEASON_TRADE_NOTES: Readonly<Record<SeasonId, string>> = {
  spring: '봄 해빙기로 목재 공급이 늘고 곡물 수요가 완만히 오릅니다.',
  summer: '건조한 여름 염전 덕분에 소금이 저렴하며 동방 항해가 활발합니다.',
  autumn: '수확철을 맞아 곡물·올리브유·포도주 가격이 크게 내려갑니다.',
  winter: '겨울 폭풍과 흉작으로 곡물·소금·목재·향신료 시세가 강세입니다.',
};

export function getSeasonInfo(day: number): SeasonInfo {
  const safeDay = Math.max(1, Math.floor(day));
  const zeroIdx = safeDay - 1;
  const len = WORLD_CONSTANTS.SEASON_LENGTH_DAYS;
  const seasonIdx = Math.floor(zeroIdx / len) % 4;
  const year = Math.floor(zeroIdx / (len * 4)) + 1;
  const dayInSeason = (zeroIdx % len) + 1;
  const id = SEASON_ORDER[seasonIdx] ?? 'spring';
  const meta = SEASON_META[id];
  return {
    id,
    name: meta.name,
    englishName: meta.englishName,
    dayInSeason,
    year,
  };
}

export function getSeasonMultiplier(day: number, goodId: GoodId | string): number {
  const season = getSeasonInfo(day);
  const raw = GOOD_SEASON_MULTIPLIERS[season.id][goodId] ?? 1;
  return clamp(
    raw,
    WORLD_CONSTANTS.MIN_SEASON_MULTIPLIER,
    WORLD_CONSTANTS.MAX_SEASON_MULTIPLIER,
  );
}

export function getSeasonTradeNote(seasonId: SeasonId): string {
  return SEASON_TRADE_NOTES[seasonId];
}
