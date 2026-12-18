import {
  computePortRisk,
  findBestLedgerRoutes,
  getActiveBlockadeForPort,
  getPortOwnerId,
  getPortPriceQuote,
  getQuoteContextForState,
  getShipTradeInValue,
  WORLD_CONSTANTS,
} from '../../core/index.ts';
import type { GameState, GoodId, PortId, StaticGameData } from '../../core/index.ts';
import { CompassIcon, GoodGlyph, ShipIcon } from '../components/Icons.tsx';

interface LedgerTabProps {
  readonly state: GameState;
  readonly data: StaticGameData;
  readonly portId: PortId;
  readonly onHighlightPort: (portId: PortId) => void;
  readonly onSailToPort: (portId: PortId) => void;
}

export function LedgerTab({ state, data, portId, onHighlightPort, onSailToPort }: LedgerTabProps) {
  const routes = findBestLedgerRoutes(state, data, portId, 8);
  const visitedCount = state.stats.portsVisited.length;
  const totalPorts = data.ports.length;
  const galleon = data.shipsById.get(WORLD_CONSTANTS.GOAL_SHIP_ID);
  const ultimateShip = data.shipsById.get(WORLD_CONSTANTS.ULTIMATE_SHIP_ID);
  const currentShip = data.shipsById.get(state.ship.shipId);
  const shipTradeIn = currentShip ? getShipTradeInValue(currentShip, state.ship.hull) : 0;
  const portMarket = state.markets[portId];
  const quoteCtx = getQuoteContextForState(state, data, portId);
  let cargoValue = 0;
  for (const [gid, lot] of Object.entries(state.ship.cargo)) {
    if (lot.quantity <= 0) continue;
    const entry = portMarket?.[gid];
    cargoValue += entry
      ? getPortPriceQuote(entry, gid as GoodId, quoteCtx).sellPrice * lot.quantity
      : Math.round(lot.avgBuyPrice * lot.quantity);
  }
  const netWorth = state.ducats + cargoValue + shipTradeIn;
  const galleonProgress = galleon
    ? Math.min(100, Math.round((netWorth / galleon.price) * 100))
    : 0;

  return (
    <div className="flex flex-col gap-3 h-full min-h-0 overflow-auto nautical-scroll pr-1">
      {/* MVP Voyage progress */}
      <div className="parchment-card rounded-lg p-3.5 grid grid-cols-1 md:grid-cols-3 gap-3 text-xs tabular-nums">
        <div>
          <div className="text-[#5d4b33] font-semibold">발견한 항구 · 전적</div>
          <div className="text-lg font-bold text-[#281e12] mt-0.5">
            {visitedCount} / {totalPorts}곳
          </div>
          <div className="text-[10px] text-[#6b5638] mt-0.5">
            승리 {state.stats.battlesWon} · 나포 {state.stats.shipsCaptured} · 격침 {state.stats.shipsSunk} · 의뢰 {state.stats.questsCompleted} · 점령 {state.stats.portsCaptured} · 돌파 {state.stats.blockadesBroken}
          </div>
        </div>
        <div>
          <div className="text-[#5d4b33] font-semibold">누적 교역 순익</div>
          <div
            className={`text-lg font-bold mt-0.5 ${
              state.stats.totalTradeProfit >= 0 ? 'text-[#1f5c38]' : 'text-[#9b2c2c]'
            }`}
          >
            {state.stats.totalTradeProfit >= 0 ? '+' : ''}
            {state.stats.totalTradeProfit.toLocaleString()} 두카트
          </div>
        </div>
        <div>
          <div className="flex items-center justify-between">
            <span className="text-[#5d4b33] font-semibold">
              {state.stats.galleonAcquired && ultimateShip
                ? `최종 목표: ${ultimateShip.name}`
                : '목표: 갤리온 순자산'}
            </span>
            <span className="font-bold text-[#281e12]" title={`보유 두카트 + 화물 + 기함 보상가 = ${netWorth.toLocaleString()} 두카트`}>
              {state.stats.galleonAcquired && ultimateShip
                ? `${Math.min(100, Math.round((netWorth / ultimateShip.price) * 100))}% (${netWorth.toLocaleString()})`
                : `${galleonProgress}% (${netWorth.toLocaleString()})`}
            </span>
          </div>
          <div className="h-2 rounded-full bg-[#3a2a16]/15 mt-2 overflow-hidden border border-[#8a6d3b]/30">
            <div
              className="h-full bg-gradient-to-r from-[#c49741] to-[#e9c46a]"
              style={{ width: `${state.stats.galleonAcquired ? 100 : galleonProgress}%` }}
            />
          </div>
        </div>
      </div>

      {/* Best known routes from current port */}
      <div className="parchment-card rounded-lg p-3.5">
        <h3 className="font-serif-kr font-bold text-sm text-[#281e12] mb-2">
          발견된 추천 교역 항로 (현재 항구 출발)
        </h3>
        {routes.length === 0 ? (
          <p className="text-xs text-[#5d4b33] py-3">
            아직 비교할 다른 항구의 시세 기록이 없습니다. 세비야, 발렌시아, 마르세유, 제노바, 알렉산드리아 등 다른 항구에 입항하면 장부가 자동 갱신됩니다!
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="border-b border-[#8a6d3b]/35 text-[#493822]">
                <tr>
                  <th className="py-1.5 pr-2">품목</th>
                  <th className="py-1.5 px-2">목적지 항구</th>
                  <th className="py-1.5 px-2 text-right">매입 → 매각</th>
                  <th className="py-1.5 px-2 text-right">예상 총순익</th>
                  <th className="py-1.5 px-2 text-right">효율/100px</th>
                  <th className="py-1.5 px-2 text-right">기록일</th>
                  <th className="py-1.5 pl-2 text-right">표시</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#8a6d3b]/15 tabular-nums">
                {routes.map((rt) => {
                  const good = data.goodsById.get(rt.goodId);
                  const target = data.portsById.get(rt.targetPortId);
                  if (!good || !target) return null;
                  return (
                    <tr key={`${rt.goodId}-${rt.targetPortId}`}>
                      <td className="py-2 pr-2">
                        <div className="flex items-center gap-1.5 font-semibold">
                          <GoodGlyph icon={good.icon} className="w-5 h-5" />
                          {good.name}
                        </div>
                      </td>
                      <td className="py-2 px-2 font-bold text-[#1b3a54]">{target.name}</td>
                      <td className="py-2 px-2 text-right text-[#5d4b33]">
                        {rt.buyHere} → {rt.sellThere}
                      </td>
                      <td className="py-2 px-2 text-right font-bold text-[#1f5c38]">
                        +{rt.estimatedTotalProfit.toLocaleString()}
                        <div className="text-[10px] font-normal text-[#5d4b33]">
                          {rt.estimatedUnits}단위 · +{rt.unitProfit}/개
                        </div>
                      </td>
                      <td className="py-2 px-2 text-right text-[#1b3a54] font-semibold">
                        +{rt.profitPer100px}
                      </td>
                      <td
                        className={`py-2 px-2 text-right ${
                          rt.staleDays >= WORLD_CONSTANTS.LEDGER_STALE_DAYS
                            ? 'text-[#9b2c2c] font-bold'
                            : 'text-[#6b5638]'
                        }`}
                        title={
                          rt.staleDays >= WORLD_CONSTANTS.LEDGER_STALE_DAYS
                            ? `${rt.staleDays}일 전 기록 — 실제 시세가 변했을 수 있습니다`
                            : undefined
                        }
                      >
                        {rt.lastSeenDay}일차
                        {rt.staleDays >= WORLD_CONSTANTS.LEDGER_STALE_DAYS && ' !'}
                      </td>
                      <td className="py-2 pl-2 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onSailToPort(rt.targetPortId)}
                            className="brass-btn px-2 py-1 rounded text-[11px] font-bold cursor-pointer inline-flex items-center gap-1"
                            title="출항하여 이 항구로 자동 항해합니다"
                          >
                            <ShipIcon className="w-3 h-3" />
                            출항
                          </button>
                          <button
                            type="button"
                            onClick={() => onHighlightPort(rt.targetPortId)}
                            className="navy-btn px-2 py-1 rounded text-[11px] font-bold cursor-pointer inline-flex items-center gap-1"
                            title="지도에 강조 표시"
                          >
                            <CompassIcon className="w-3 h-3" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Visited ports directory */}
      <div className="parchment-card rounded-lg p-3.5">
        <h3 className="font-serif-kr font-bold text-sm text-[#281e12] mb-2">
          세계 항구 도감 (5대양 · {totalPorts}개 항구)
        </h3>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {data.ports.map((port) => {
            const visited = state.stats.portsVisited.includes(port.id);
            const origins = data.goods.filter((g) => port.market[g.id]?.isOrigin);
            const ownerId = getPortOwnerId(state.diplomacy, data, port.id);
            const faction = data.factionsById.get(ownerId);
            const risk = computePortRisk(state, data, port.id);
            const blockade = getActiveBlockadeForPort(state.worldEvents, port.id, state.day);
            const riskColor =
              risk.level === 'extreme'
                ? 'bg-[#8f2424]/18 text-[#8f2424]'
                : risk.level === 'danger'
                  ? 'bg-[#b45309]/18 text-[#9a3412]'
                  : risk.level === 'caution'
                    ? 'bg-[#996d12]/16 text-[#7a5200]'
                    : 'bg-[#1f5c38]/12 text-[#1f5c38]';
            return (
              <div
                key={port.id}
                className={`rounded border px-2.5 py-2 text-xs ${
                  port.id === portId
                    ? 'bg-[#e9c46a]/22 border-[#8a6d3b]'
                    : visited
                      ? 'bg-[#fffaf0]/50 border-[#8a6d3b]/30'
                      : 'bg-[#d8cab0]/35 border-[#8a6d3b]/20 opacity-80'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="font-bold text-[#281e12]">{port.name}</span>
                  <span className={`text-[9px] px-1 py-0.5 rounded font-bold ${riskColor}`}>
                    {risk.label}
                  </span>
                </div>
                <div className="text-[10px] text-[#5d4b33] mt-0.5 flex flex-wrap items-center justify-between gap-1">
                  <span>{faction?.shortName ?? port.culture}</span>
                  <div className="flex items-center gap-1">
                    {blockade && (
                      <span className="text-[9px] px-1 rounded bg-[#8f2424] text-[#fff4f2] font-bold">
                        봉쇄
                      </span>
                    )}
                    {port.isOutlawPort && (
                      <span className="text-[9px] px-1 rounded bg-[#4b3e37] text-[#ffd97d] font-bold">
                        무법항
                      </span>
                    )}
                    {!port.isOutlawPort && port.isFreePort && (
                      <span className="text-[9px] px-1 rounded bg-[#8a6d3b]/20 text-[#5d4214] font-bold">
                        자유항
                      </span>
                    )}
                    {port.availableShips.includes(WORLD_CONSTANTS.ULTIMATE_SHIP_ID) && (
                      <span className="text-[9px] px-1 rounded bg-[#6b21a8]/18 text-[#581c87] font-bold">
                        동인도선
                      </span>
                    )}
                    {port.availableShips.includes(WORLD_CONSTANTS.GOAL_SHIP_ID) && (
                      <span className="text-[9px] px-1 rounded bg-[#b8860b]/18 text-[#7a5200] font-bold">
                        갤리온
                      </span>
                    )}
                  </div>
                </div>
                {visited && origins.length > 0 && (
                  <div className="flex flex-wrap gap-1 mt-1.5">
                    {origins.map((g) => (
                      <span
                        key={g.id}
                        className="text-[10px] px-1.5 py-0.5 rounded bg-[#246b42]/15 text-[#1d5936] font-semibold"
                      >
                        특산: {g.name}
                      </span>
                    ))}
                  </div>
                )}
                <div className="flex items-center gap-2 mt-1.5">
                  {port.id !== portId && (
                    <button
                      type="button"
                      onClick={() => onSailToPort(port.id)}
                      className="text-[10px] font-bold text-[#8a5d14] hover:underline cursor-pointer"
                    >
                      출항 항해 →
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onHighlightPort(port.id)}
                    className="text-[10px] font-bold text-[#1b3a54] hover:underline cursor-pointer"
                  >
                    표시
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
