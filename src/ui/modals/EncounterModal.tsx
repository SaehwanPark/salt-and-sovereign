import type { NpcFleetState, StaticGameData } from '../../core/index.ts';
import { getEffectiveShipStats } from '../../core/index.ts';
import type { GameState } from '../../core/index.ts';

interface EncounterModalProps {
  readonly state: GameState;
  readonly data: StaticGameData;
  readonly fleet: NpcFleetState;
  readonly onEngage: () => void;
  readonly onAvoid: () => void;
}

export function EncounterModal({
  state,
  data,
  fleet,
  onEngage,
  onAvoid,
}: EncounterModalProps) {
  const playerShipDef = data.shipsById.get(state.ship.shipId);
  const enemyShipDef = data.shipsById.get(fleet.shipId);
  const playerStats = playerShipDef
    ? getEffectiveShipStats(playerShipDef, state.ship.cabins)
    : { maxCargo: 45, cannons: 4, maxCrew: 18 };
  const cargoItems = Object.entries(fleet.cargo)
    .map(([gid, qty]) => `${data.goodsById.get(gid as never)?.name ?? gid} ${qty}`)
    .join(', ');

  const kindLabel =
    fleet.kind === 'merchant'
      ? '지중해 상선'
      : fleet.kind === 'named_pirate'
        ? '★ 네임드 해적 두목'
        : '무소속 해적선';

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="parchment-panel rounded-xl w-full max-w-md overflow-hidden shadow-2xl">
        <div
          className={`px-5 py-3.5 text-[#f5ebd4] border-b-2 ${
            fleet.kind === 'merchant'
              ? 'bg-[#173e47] border-[#4ca8a4]'
              : fleet.kind === 'named_pirate'
                ? 'bg-[#421616] border-[#e9c46a]'
                : 'bg-[#361b1b] border-[#d6635b]'
          }`}
        >
          <div className="text-[10px] font-bold tracking-wider uppercase opacity-85">
            {kindLabel}
          </div>
          <h2 className="font-serif-kr font-bold text-lg mt-0.5">
            {fleet.name} · 선장 {fleet.captainName}
          </h2>
        </div>

        <div className="p-4 flex flex-col gap-3 text-xs text-[#281e12]">
          <p className="text-[#463621] leading-relaxed">
            {fleet.kind === 'merchant'
              ? '화물을 가득 실은 상선이 곁을 지나고 있습니다. 약탈을 감행하거나 평화롭게 지나칠 수 있습니다.'
              : fleet.kind === 'named_pirate'
                ? '악명 높은 해적 두목의 기함이 항로를 가로막았습니다! 격침하거나 접현 백병전으로 나포하면 막대한 전리품을 얻습니다.'
                : '해적선이 포문을 열어 접근해 옵니다! 전술 해전으로 격퇴·나포하거나 회피하여 항해를 계속하세요.'}
          </p>

          <div className="grid grid-cols-2 gap-2 tabular-nums">
            <div className="parchment-card rounded-lg p-2.5">
              <div className="text-[10px] text-[#5d4b33] font-bold mb-1">
                아군: {playerShipDef?.name ?? state.ship.shipId}
              </div>
              <div>내구도 <strong>{Math.round(state.ship.hull)}</strong>/{playerShipDef?.maxHull ?? 100}</div>
              <div>포문 <strong>{playerStats.cannons}</strong>문</div>
              <div>선원 <strong>{state.ship.crew}</strong>명</div>
            </div>
            <div className="parchment-card rounded-lg p-2.5">
              <div className="text-[10px] text-[#852323] font-bold mb-1">
                상대: {enemyShipDef?.name ?? fleet.shipId}
              </div>
              <div>내구도 <strong>{Math.round(fleet.hull)}</strong>/{fleet.maxHull}</div>
              <div>포문 <strong>{fleet.cannons}</strong>문</div>
              <div>선원 <strong>{fleet.crew}</strong>명</div>
            </div>
          </div>

          <div className="rounded bg-[#dfd0ae]/55 border border-[#8a6d3b]/25 px-3 py-2 text-[11px] tabular-nums">
            예상 전리품: <strong>{fleet.ducats.toLocaleString()} 두카트</strong>
            {cargoItems ? ` · ${cargoItems}` : ''}
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onAvoid}
              className="navy-btn px-4 py-2 rounded-lg text-xs font-bold cursor-pointer"
            >
              회피 · 지나치기
            </button>
            <button
              type="button"
              onClick={onEngage}
              className="brass-btn px-4 py-2 rounded-lg text-xs font-bold cursor-pointer"
            >
              전투 개시 (턴제 해전)
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
