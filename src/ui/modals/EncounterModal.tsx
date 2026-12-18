import { describeAttackConsequence, getEffectiveShipStats } from '../../core/index.ts';
import type { GameState, GoodId, NpcFleetState, StaticGameData } from '../../core/index.ts';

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
  const enemyFaction = data.factionsById.get(fleet.factionId);
  const conseq = describeAttackConsequence(state, data, fleet);
  const playerStats = playerShipDef
    ? getEffectiveShipStats(playerShipDef, state.ship.cabins)
    : { maxCargo: 45, cannons: 4, maxCrew: 18 };
  const cargoItems = Object.entries(fleet.cargo)
    .map(([gid, qty]) => `${data.goodsById.get(gid as GoodId)?.name ?? gid} ${qty}`)
    .join(', ');

  const kindLabel =
    fleet.kind === 'merchant'
      ? `${enemyFaction?.shortName ?? ''} 상선`
      : fleet.kind === 'navy'
        ? `${enemyFaction?.shortName ?? ''} 정규 해군`
        : fleet.kind === 'privateer'
          ? `${enemyFaction?.shortName ?? ''} 사략함대`
          : fleet.kind === 'named_pirate'
            ? '★ 네임드 해적 두목'
            : fleet.kind === 'rival'
              ? '♛ 네임드 라이벌 함대'
              : '무소속 해적선';

  const headerClass =
    fleet.kind === 'merchant'
      ? 'bg-[#173e47] border-[#4ca8a4]'
      : fleet.kind === 'navy'
        ? 'bg-[#172b47] border-[#60a5fa]'
        : fleet.kind === 'privateer'
          ? 'bg-[#452815] border-[#f59e0b]'
          : fleet.kind === 'named_pirate'
            ? 'bg-[#421616] border-[#e9c46a]'
            : fleet.kind === 'rival'
              ? 'bg-[#2a1a42] border-[#c084fc]'
              : 'bg-[#361b1b] border-[#d6635b]';

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="parchment-panel rounded-xl w-full max-w-md overflow-hidden shadow-2xl">
        <div className={`px-5 py-3.5 text-[#f5ebd4] border-b-2 ${headerClass}`}>
          <div className="text-[10px] font-bold tracking-wider uppercase opacity-90 flex items-center gap-1.5">
            {enemyFaction && <span>{enemyFaction.crestSymbol}</span>}
            <span>{kindLabel}</span>
          </div>
          <h2 className="font-serif-kr font-bold text-lg mt-0.5">
            {fleet.name} · 선장 {fleet.captainName}
          </h2>
        </div>

        <div className="p-4 flex flex-col gap-3 text-xs text-[#281e12]">
          <p className="text-[#463621] leading-relaxed">
            {fleet.kind === 'merchant'
              ? '화물을 가득 실은 상선이 곁을 지나고 있습니다. 약탈을 감행하거나 평화롭게 지나칠 수 있습니다.'
              : fleet.kind === 'navy'
                ? '정규 해군 순찰 함대와 마주쳤습니다. 불법 공격 시 해당 국가와 즉각 적대되며 현상금이 부과됩니다.'
                : fleet.kind === 'privateer'
                  ? '사략 면허를 보유한 무장 함대입니다. 고용국의 적국 선박을 노립니다.'
                  : fleet.kind === 'named_pirate'
                    ? '악명 높은 해적 두목의 기함이 항로를 가로막았습니다! 토벌 시 모든 메이저 국가 평판이 크게 오릅니다.'
                    : fleet.kind === 'rival'
                      ? '명성 높은 라이벌 제독의 정예 함대입니다. 승리 시 현상금 의뢰 보상과 큰 명성을 얻습니다.'
                      : '해적선이 포문을 열어 접근해 옵니다! 격퇴 시 주변 메이저 국가 평판이 상승합니다.'}
          </p>

          {/* Diplomatic consequence preview */}
          <div
            className={`rounded px-3 py-2 text-[11px] font-semibold border ${
              conseq.tone === 'gold'
                ? 'bg-[#c89f52]/18 border-[#c89f52]/55 text-[#6f4b00]'
                : conseq.tone === 'warning'
                  ? 'bg-[#8f2424]/14 border-[#8f2424]/45 text-[#851f1f]'
                  : 'bg-[#1b3a54]/12 border-[#1b3a54]/35 text-[#1b3a54]'
            }`}
          >
            <div>교전 외교 파장: {conseq.label}</div>
            {conseq.revokesMarque && (
              <div className="text-[10px] mt-0.5 text-[#8f2424]">
                ⚠ 고용국 공격으로 현재 사략 면허가 즉시 박탈됩니다!
              </div>
            )}
          </div>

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
