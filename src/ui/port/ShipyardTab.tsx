import {
  getRepairQuote,
  getShipTradeInValue,
  getUsedCargo,
} from '../../core/index.ts';
import type { GameState, PortId, ShipId, StaticGameData } from '../../core/index.ts';
import { HammerIcon, ShipIcon } from '../components/Icons.tsx';

interface ShipyardTabProps {
  readonly state: GameState;
  readonly data: StaticGameData;
  readonly portId: PortId;
  readonly onRepair: (points?: number) => void;
  readonly onBuyShip: (shipId: ShipId) => void;
}

function DeltaTag({ delta }: { readonly delta: number }) {
  if (delta === 0) return null;
  const positive = delta > 0;
  return (
    <span
      className={`text-[10px] font-bold ml-1 ${
        positive ? 'text-[#1f5c38]' : 'text-[#9b2c2c]'
      }`}
    >
      ({positive ? '+' : ''}
      {delta})
    </span>
  );
}

export function ShipyardTab({ state, data, portId, onRepair, onBuyShip }: ShipyardTabProps) {
  const port = data.portsById.get(portId);
  const currentShip = data.shipsById.get(state.ship.shipId);
  if (!port || !currentShip) return null;

  const repairQuote = getRepairQuote(state, data);
  const tradeInValue = getShipTradeInValue(currentShip, state.ship.hull);
  const usedCargo = getUsedCargo(state.ship.cargo, data);
  const hullPct = Math.round((state.ship.hull / currentShip.maxHull) * 100);
  const canAffordFullRepair = state.ducats >= repairQuote.fullCost && repairQuote.missingHull > 0;
  const affordablePartial = Math.min(
    repairQuote.missingHull,
    Math.floor(state.ducats / Math.max(1, repairQuote.costPerHull)),
  );

  return (
    <div className="flex flex-col gap-3 h-full min-h-0 overflow-auto nautical-scroll pr-1">
      {/* Current flagship & hull repair */}
      <div className="parchment-card rounded-lg p-3.5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-lg bg-[#152e45] border border-[#c89f52]/60 flex items-center justify-center text-[#e9c46a]">
            <ShipIcon className="w-7 h-7" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="font-serif-kr font-bold text-base text-[#281e12]">
                현재 기함: {currentShip.name}
              </h3>
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#1b3a54] text-[#e9c46a] font-bold">
                Tier {currentShip.tier}
              </span>
            </div>
            <div className="text-xs text-[#5d4b33] flex flex-wrap gap-x-4 gap-y-0.5 mt-1 tabular-nums">
              <span>내구도 {Math.round(state.ship.hull)}/{currentShip.maxHull} ({hullPct}%)</span>
              <span>적재 {usedCargo}/{currentShip.maxCargo}</span>
              <span>항속 {currentShip.speed}</span>
              <span>보상 판매가 <strong className="text-[#281e12]">{tradeInValue.toLocaleString()}</strong></span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {repairQuote.missingHull === 0 ? (
            <span className="text-xs font-bold text-[#1f5c38] px-3 py-1.5 rounded bg-[#246b42]/12 border border-[#246b42]/25">
              선체 상태 최상
            </span>
          ) : (
            <>
              {!canAffordFullRepair && affordablePartial > 0 && (
                <button
                  type="button"
                  onClick={() => onRepair(affordablePartial)}
                  className="navy-btn px-3 py-2 rounded text-xs font-bold cursor-pointer inline-flex items-center gap-1.5"
                >
                  <HammerIcon className="w-3.5 h-3.5" />
                  부분 수리 (+{affordablePartial})
                </button>
              )}
              <button
                type="button"
                disabled={!canAffordFullRepair}
                onClick={() => onRepair()}
                className="brass-btn px-3.5 py-2 rounded text-xs font-bold cursor-pointer inline-flex items-center gap-1.5 tabular-nums"
              >
                <HammerIcon className="w-3.5 h-3.5" />
                전체 수리 ({repairQuote.fullCost.toLocaleString()} 두카트)
              </button>
            </>
          )}
        </div>
      </div>

      {/* Shipyard catalog */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
        {data.ships.map((ship) => {
          const isCurrent = ship.id === currentShip.id;
          const isAvailable = port.availableShips.includes(ship.id);
          const netCost = Math.max(0, ship.price - tradeInValue);
          const cargoBlocks = usedCargo > ship.maxCargo;
          const canBuy = isAvailable && !isCurrent && !cargoBlocks && state.ducats >= netCost;

          return (
            <div
              key={ship.id}
              className={`parchment-card rounded-lg p-3 flex flex-col justify-between gap-2.5 ${
                isCurrent ? 'ring-2 ring-[#c89f52]' : !isAvailable ? 'opacity-60' : ''
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-serif-kr font-bold text-sm text-[#281e12] flex items-center gap-1.5">
                      {ship.name}
                      {ship.id === 'galleon' && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#b8860b]/20 text-[#7a5200] font-bold">
                          MVP 목표
                        </span>
                      )}
                    </div>
                    <div className="text-[10px] text-[#6b5638]">
                      {ship.englishName} · Tier {ship.tier}
                    </div>
                  </div>
                  <div className="text-right tabular-nums">
                    <div className="text-xs font-bold text-[#281e12]">
                      {ship.price.toLocaleString()}
                    </div>
                    <div className="text-[10px] text-[#6b5638]">정가</div>
                  </div>
                </div>

                <p className="text-[11px] text-[#53422b] mt-1.5 leading-relaxed">
                  {ship.description}
                </p>

                <div className="grid grid-cols-2 gap-x-2 gap-y-1 mt-2 pt-2 border-t border-[#8a6d3b]/20 text-[11px] tabular-nums">
                  <div>
                    <span className="text-[#6b5638]">적재량 </span>
                    <strong>{ship.maxCargo}</strong>
                    {!isCurrent && <DeltaTag delta={ship.maxCargo - currentShip.maxCargo} />}
                  </div>
                  <div>
                    <span className="text-[#6b5638]">내구도 </span>
                    <strong>{ship.maxHull}</strong>
                    {!isCurrent && <DeltaTag delta={ship.maxHull - currentShip.maxHull} />}
                  </div>
                  <div>
                    <span className="text-[#6b5638]">항속 </span>
                    <strong>{ship.speed}</strong>
                    {!isCurrent && <DeltaTag delta={ship.speed - currentShip.speed} />}
                  </div>
                  <div>
                    <span className="text-[#6b5638]">풍향 대응 </span>
                    <strong>{Math.round(ship.windEfficiency * 100)}%</strong>
                    {!isCurrent && (
                      <DeltaTag
                        delta={Math.round((ship.windEfficiency - currentShip.windEfficiency) * 100)}
                      />
                    )}
                  </div>
                  <div>
                    <span className="text-[#6b5638]">선원 </span>
                    <strong>{ship.minCrew}~{ship.maxCrew}명</strong>
                  </div>
                  <div>
                    <span className="text-[#6b5638]">보급 계수 </span>
                    <strong>{ship.foodPerDay.toFixed(1)}x</strong>
                  </div>
                </div>
              </div>

              <div className="pt-1">
                {isCurrent ? (
                  <div className="w-full py-1.5 text-center rounded bg-[#1b3a54]/10 text-[#1b3a54] text-xs font-bold border border-[#1b3a54]/25">
                    현재 보유 중
                  </div>
                ) : !isAvailable ? (
                  <div className="w-full py-1.5 text-center rounded bg-[#5d4b33]/10 text-[#5d4b33] text-xs font-semibold">
                    이 조선소에서 건조 불가
                  </div>
                ) : cargoBlocks ? (
                  <div className="w-full py-1.5 text-center rounded bg-[#9b2c2c]/12 text-[#852323] text-[11px] font-bold">
                    화물 초과 (현재 {usedCargo} / {ship.maxCargo})
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={!canBuy}
                    onClick={() => onBuyShip(ship.id)}
                    className={`w-full py-1.5 rounded text-xs font-bold cursor-pointer tabular-nums ${
                      canBuy ? 'brass-btn' : 'navy-btn'
                    }`}
                  >
                    보상 구매 · 실지불 {netCost.toLocaleString()} 두카트
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
