import {
  getDaysOfSupplies,
  getEffectiveShipStats,
  getSupplyConsumptionPerDay,
  WORLD_CONSTANTS,
} from '../../core/index.ts';
import type { GameState, StaticGameData } from '../../core/index.ts';
import { DropIcon, WheatIcon } from '../components/Icons.tsx';

interface SuppliesTabProps {
  readonly state: GameState;
  readonly data: StaticGameData;
  readonly onBuySupply: (kind: 'food' | 'water', qty: number) => void;
  readonly onAdjustCrew: (delta: number) => void;
  readonly onRest: () => void;
}

export function SuppliesTab({
  state,
  data,
  onBuySupply,
  onAdjustCrew,
  onRest,
}: SuppliesTabProps) {
  const shipDef = data.shipsById.get(state.ship.shipId);
  if (!shipDef) return null;

  const effectiveStats = getEffectiveShipStats(shipDef, state.ship.cabins);
  const days = getDaysOfSupplies(state, data);
  const usage = getSupplyConsumptionPerDay(state, data);
  const food10Days = Math.max(5, Math.ceil(usage.foodPerDay * 10));
  const water10Days = Math.max(5, Math.ceil(usage.waterPerDay * 10));
  const restCost = state.ship.crew * WORLD_CONSTANTS.REST_COST_PER_CREW;

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 h-full min-h-0 overflow-auto nautical-scroll pr-1">
      {/* Food */}
      <div className="parchment-card rounded-lg p-4 flex flex-col justify-between gap-3">
        <div>
          <div className="flex items-center justify-between">
            <h3 className="font-serif-kr font-bold text-sm text-[#281e12] flex items-center gap-1.5">
              <WheatIcon className="w-4 h-4 text-[#8c6419]" />
              선상 식량 보급
            </h3>
            <span className="text-xs font-bold text-[#5d4b33] tabular-nums">
              단가 {WORLD_CONSTANTS.FOOD_PRICE_PER_UNIT} 두카트
            </span>
          </div>
          <div className="mt-2.5 flex items-baseline justify-between tabular-nums">
            <div className="text-2xl font-bold text-[#281e12]">
              {state.ship.food.toFixed(1)} <span className="text-xs font-normal text-[#5d4b33]">단위</span>
            </div>
            <div className={`text-xs font-bold ${days.foodDays <= 5 ? 'text-[#9b2c2c]' : 'text-[#1f5c38]'}`}>
              약 {days.foodDays}일분 남음
            </div>
          </div>
          <p className="text-[11px] text-[#5d4b33] mt-1 tabular-nums">
            하루 소비량: {usage.foodPerDay.toFixed(2)}단위 (선원 {state.ship.crew}명 기준)
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {[5, 10, 25].map((qty) => {
            const cost = qty * WORLD_CONSTANTS.FOOD_PRICE_PER_UNIT;
            return (
              <button
                key={qty}
                type="button"
                disabled={state.ducats < cost}
                onClick={() => onBuySupply('food', qty)}
                className="navy-btn px-3 py-1.5 rounded text-xs font-bold cursor-pointer tabular-nums"
              >
                +{qty} ({cost})
              </button>
            );
          })}
          <button
            type="button"
            disabled={state.ducats < food10Days * WORLD_CONSTANTS.FOOD_PRICE_PER_UNIT}
            onClick={() => onBuySupply('food', food10Days)}
            className="brass-btn px-3 py-1.5 rounded text-xs font-bold cursor-pointer tabular-nums"
          >
            +10일치 ({food10Days * WORLD_CONSTANTS.FOOD_PRICE_PER_UNIT})
          </button>
        </div>
      </div>

      {/* Water */}
      <div className="parchment-card rounded-lg p-4 flex flex-col justify-between gap-3">
        <div>
          <div className="flex items-center justify-between">
            <h3 className="font-serif-kr font-bold text-sm text-[#281e12] flex items-center gap-1.5">
              <DropIcon className="w-4 h-4 text-[#1f6282]" />
              식수 통 보급
            </h3>
            <span className="text-xs font-bold text-[#5d4b33] tabular-nums">
              단가 {WORLD_CONSTANTS.WATER_PRICE_PER_UNIT} 두카트
            </span>
          </div>
          <div className="mt-2.5 flex items-baseline justify-between tabular-nums">
            <div className="text-2xl font-bold text-[#281e12]">
              {state.ship.water.toFixed(1)} <span className="text-xs font-normal text-[#5d4b33]">단위</span>
            </div>
            <div className={`text-xs font-bold ${days.waterDays <= 5 ? 'text-[#9b2c2c]' : 'text-[#1f5c38]'}`}>
              약 {days.waterDays}일분 남음
            </div>
          </div>
          <p className="text-[11px] text-[#5d4b33] mt-1 tabular-nums">
            하루 소비량: {usage.waterPerDay.toFixed(2)}단위 (선원 {state.ship.crew}명 기준)
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {[5, 10, 25].map((qty) => {
            const cost = qty * WORLD_CONSTANTS.WATER_PRICE_PER_UNIT;
            return (
              <button
                key={qty}
                type="button"
                disabled={state.ducats < cost}
                onClick={() => onBuySupply('water', qty)}
                className="navy-btn px-3 py-1.5 rounded text-xs font-bold cursor-pointer tabular-nums"
              >
                +{qty} ({cost})
              </button>
            );
          })}
          <button
            type="button"
            disabled={state.ducats < water10Days * WORLD_CONSTANTS.WATER_PRICE_PER_UNIT}
            onClick={() => onBuySupply('water', water10Days)}
            className="brass-btn px-3 py-1.5 rounded text-xs font-bold cursor-pointer tabular-nums"
          >
            +10일치 ({water10Days * WORLD_CONSTANTS.WATER_PRICE_PER_UNIT})
          </button>
        </div>
      </div>

      {/* Crew */}
      <div className="parchment-card rounded-lg p-4 flex flex-col justify-between gap-3">
        <div>
          <div className="flex items-center justify-between">
            <h3 className="font-serif-kr font-bold text-sm text-[#281e12]">선원 고용 · 해고</h3>
            <span className="text-xs font-bold text-[#5d4b33] tabular-nums">
              고용비 {WORLD_CONSTANTS.CREW_HIRE_COST} 두카트/명
            </span>
          </div>
          <div className="mt-2.5 flex items-baseline justify-between tabular-nums">
            <div className="text-2xl font-bold text-[#281e12]">
              {state.ship.crew} <span className="text-xs font-normal text-[#5d4b33]">/ {effectiveStats.maxCrew}명</span>
            </div>
            <div className="text-xs text-[#5d4b33]">최소 필요 {shipDef.minCrew}명</div>
          </div>
          <p className="text-[11px] text-[#5d4b33] mt-1">
            선원이 많으면 보급 소모가 늘지만 최소 인원을 유지해야 정상 항속을 낼 수 있습니다.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={state.ship.crew <= shipDef.minCrew}
            onClick={() => onAdjustCrew(-1)}
            className="navy-btn px-3 py-1.5 rounded text-xs font-bold cursor-pointer"
          >
            -1명 해고
          </button>
          <button
            type="button"
            disabled={
              state.ship.crew >= effectiveStats.maxCrew ||
              state.ducats < WORLD_CONSTANTS.CREW_HIRE_COST
            }
            onClick={() => onAdjustCrew(1)}
            className="brass-btn px-3 py-1.5 rounded text-xs font-bold cursor-pointer"
          >
            +1명 고용 ({WORLD_CONSTANTS.CREW_HIRE_COST})
          </button>
          <button
            type="button"
            disabled={
              state.ship.crew + 3 > effectiveStats.maxCrew ||
              state.ducats < WORLD_CONSTANTS.CREW_HIRE_COST * 3
            }
            onClick={() => onAdjustCrew(3)}
            className="brass-btn px-3 py-1.5 rounded text-xs font-bold cursor-pointer"
          >
            +3명 고용 ({WORLD_CONSTANTS.CREW_HIRE_COST * 3})
          </button>
        </div>
      </div>

      {/* Port Rest */}
      <div className="parchment-card rounded-lg p-4 flex flex-col justify-between gap-3">
        <div>
          <div className="flex items-center justify-between">
            <h3 className="font-serif-kr font-bold text-sm text-[#281e12]">항구 숙박 · 휴식</h3>
            <span className="text-xs font-bold text-[#5d4b33] tabular-nums">
              {restCost.toLocaleString()} 두카트 / 1일
            </span>
          </div>
          <div className="mt-2.5 flex items-baseline justify-between tabular-nums">
            <div className="text-2xl font-bold text-[#281e12]">
              사기 {Math.round(state.ship.morale)}%
            </div>
            <div className="text-xs font-bold text-[#1f5c38]">
              휴식 시 +{WORLD_CONSTANTS.REST_MORALE_GAIN}% 회복
            </div>
          </div>
          <p className="text-[11px] text-[#5d4b33] mt-1">
            하루가 경과하여 각 항구의 재고와 시세가 평균으로 회귀하며 선원 사기가 크게 회복됩니다.
          </p>
        </div>
        <div>
          <button
            type="button"
            disabled={state.ducats < restCost}
            onClick={onRest}
            className="brass-btn w-full py-2 rounded text-xs font-bold cursor-pointer tabular-nums"
          >
            {state.ship.morale >= 100
              ? `시세 회복 대기 · 하루 경과 (-${restCost.toLocaleString()} 두카트)`
              : `하루 휴식하기 (-${restCost.toLocaleString()} 두카트)`}
          </button>
        </div>
      </div>
    </div>
  );
}
