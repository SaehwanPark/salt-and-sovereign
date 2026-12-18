import { useMemo, useState } from 'react';
import {
  findBestLedgerRoutes,
  getAvailableCargo,
  getEffectiveShipStats,
  getMaxBuyQuantity,
  getPortPriceQuote,
  getPortTariffAdjustment,
  getQuoteContextForState,
  getSeasonInfo,
  getUsedCargo,
  isEventActiveOnDay,
  quoteBulkBuy,
  quoteBulkSell,
} from '../../core/index.ts';
import type { GameState, GoodId, PortId, StaticGameData } from '../../core/index.ts';
import { GoodGlyph } from '../components/Icons.tsx';
import { Sparkline } from '../components/Sparkline.tsx';
import { PriceChartModal } from '../modals/PriceChartModal.tsx';

interface TradeTabProps {
  readonly state: GameState;
  readonly data: StaticGameData;
  readonly portId: PortId;
  readonly onBuy: (goodId: GoodId, qty: number) => void;
  readonly onSell: (goodId: GoodId, qty: number) => void;
}

type SortKey = 'name' | 'buy' | 'stock' | 'owned';

export function TradeTab({ state, data, portId, onBuy, onSell }: TradeTabProps) {
  const [batchSize, setBatchSize] = useState<1 | 5 | 10 | 'max'>(5);
  const [sortKey, setSortKey] = useState<SortKey>('name');
  const [chartGoodId, setChartGoodId] = useState<GoodId | null>(null);

  const portMarket = state.markets[portId];
  const shipDef = data.shipsById.get(state.ship.shipId);
  const usedCargo = getUsedCargo(state.ship.cargo, data);
  const availableCargo = getAvailableCargo(state, data);
  const maxCargo = shipDef ? getEffectiveShipStats(shipDef, state.ship.cabins).maxCargo : 0;
  const quoteCtx = useMemo(
    () => getQuoteContextForState(state, data, portId),
    [data, portId, state],
  );
  const season = getSeasonInfo(state.day);
  const tariff = getPortTariffAdjustment(state, data, portId);
  const localEvents = state.worldEvents.filter(
    (ev) => ev.portId === portId && isEventActiveOnDay(ev, state.day),
  );

  const bestRouteByGood = useMemo(() => {
    const map = new Map<string, { portName: string; sellThere: number; unitProfit: number }>();
    for (const op of findBestLedgerRoutes(state, data, portId, 24)) {
      if (map.has(op.goodId)) continue;
      const target = data.portsById.get(op.targetPortId);
      if (!target) continue;
      map.set(op.goodId, {
        portName: target.name,
        sellThere: op.sellThere,
        unitProfit: op.unitProfit,
      });
    }
    return map;
  }, [data, portId, state]);

  const rows = useMemo(() => {
    if (!portMarket) return [];
    const list = data.goods
      .map((good) => {
        const entry = portMarket[good.id];
        if (!entry) return null;
        const quote = getPortPriceQuote(entry, good.id, quoteCtx);
        const ownedLot = state.ship.cargo[good.id];
        const ownedQty = ownedLot?.quantity ?? 0;
        const maxBuy = getMaxBuyQuantity(state, data, portId, good.id);
        const buyQty = batchSize === 'max' ? maxBuy : Math.min(batchSize, maxBuy);
        const sellQty = batchSize === 'max' ? ownedQty : Math.min(batchSize, ownedQty);
        const buyCost = buyQty > 0 ? quoteBulkBuy(entry, buyQty, good.id, quoteCtx) : 0;
        const avgUnitBuy = buyQty > 0 ? buyCost / buyQty : quote.buyPrice;
        const slippagePct =
          buyQty > 1 ? Math.round(((avgUnitBuy - quote.buyPrice) / quote.buyPrice) * 100) : 0;
        const sellPayout = sellQty > 0 ? quoteBulkSell(entry, sellQty, good.id, quoteCtx) : 0;
        const estProfit =
          ownedLot && sellQty > 0
            ? sellPayout - Math.round(ownedLot.avgBuyPrice * sellQty)
            : 0;
        return {
          good,
          entry,
          quote,
          ownedLot,
          ownedQty,
          buyQty,
          sellQty,
          buyCost,
          avgUnitBuy,
          slippagePct,
          sellPayout,
          estProfit,
          ledgerTip: bestRouteByGood.get(good.id) ?? null,
        };
      })
      .filter((r): r is NonNullable<typeof r> => r !== null);

    return list.sort((a, b) => {
      switch (sortKey) {
        case 'buy':
          return a.quote.buyPrice - b.quote.buyPrice;
        case 'stock':
          return b.quote.stock - a.quote.stock;
        case 'owned':
          return b.ownedQty - a.ownedQty;
        default:
          return a.good.basePrice - b.good.basePrice;
      }
    });
  }, [batchSize, bestRouteByGood, data, portId, portMarket, quoteCtx, sortKey, state]);

  const causeBadgeClass: Readonly<Record<string, string>> = {
    origin: 'bg-[#246b42]/15 text-[#1f5c38] border-[#246b42]/30',
    surplus: 'bg-[#2d6a85]/15 text-[#1d5169] border-[#2d6a85]/30',
    shortage: 'bg-[#9b2c2c]/15 text-[#852323] border-[#9b2c2c]/30',
    high_demand: 'bg-[#b3741e]/15 text-[#87530f] border-[#b3741e]/30',
    season_high: 'bg-[#8f3f24]/15 text-[#7a3118] border-[#8f3f24]/30',
    season_low: 'bg-[#1e6a5d]/15 text-[#145247] border-[#1e6a5d]/30',
    event_surge: 'bg-[#a61c1c]/20 text-[#7d1111] border-[#a61c1c]/40 font-bold',
    event_drop: 'bg-[#1d6f42]/20 text-[#124d2c] border-[#1d6f42]/40 font-bold',
    normal: 'bg-[#6b5638]/10 text-[#5d4b33] border-[#6b5638]/25',
  };

  return (
    <div className="flex flex-col gap-3 h-full min-h-0">
      {/* Top toolbar: cargo capacity meter + batch quantity selector */}
      <div className="parchment-card rounded-lg px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-[220px]">
          <span className="text-xs font-semibold text-[#5d4b33]">화물칸</span>
          <div className="w-36 h-2.5 rounded-full bg-[#3a2a16]/15 overflow-hidden border border-[#8a6d3b]/30">
            <div
              className="h-full bg-gradient-to-r from-[#b58735] to-[#d9b25f] transition-all"
              style={{ width: `${Math.min(100, (usedCargo / Math.max(1, maxCargo)) * 100)}%` }}
            />
          </div>
          <span className="text-xs font-bold tabular-nums text-[#281e12]">
            {usedCargo} / {maxCargo} <span className="font-normal text-[#5d4b33]">(여유 {availableCargo})</span>
          </span>
          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[#dfd0ae]/80 border border-[#8a6d3b]/30 text-[#463621]">
            {tariff.label}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-[#5d4b33] mr-1">거래 단위</span>
          {([1, 5, 10, 'max'] as const).map((sz) => (
            <button
              key={String(sz)}
              type="button"
              onClick={() => setBatchSize(sz)}
              className={`px-2.5 py-1 rounded text-xs font-bold cursor-pointer transition ${
                batchSize === sz
                  ? 'bg-[#1b3a54] text-[#f3e6c8] border border-[#c89f52]'
                  : 'bg-[#fffaf0]/60 text-[#3c2d1b] border border-[#8a6d3b]/35 hover:bg-[#fffaf0]'
              }`}
            >
              {sz === 'max' ? '최대' : `${sz}단위`}
            </button>
          ))}
        </div>
      </div>

      {/* Active port event & season strip */}
      {localEvents.length > 0 && (
        <div className="rounded-lg px-3 py-1.5 bg-[#9b2c2c]/10 border border-[#9b2c2c]/30 text-[11px] text-[#5c1616] flex flex-wrap items-center gap-2">
          <span className="font-bold">[{season.name}] 항구 사건:</span>
          {localEvents.map((ev) => (
            <span key={ev.id}>{ev.description}</span>
          ))}
        </div>
      )}

      {/* Market table */}
      <div className="parchment-card rounded-lg overflow-auto nautical-scroll flex-1 min-h-0">
        <table className="w-full text-left border-collapse text-xs">
          <thead className="sticky top-0 bg-[#dfd0ae] border-b border-[#8a6d3b]/45 text-[#493822] z-10">
            <tr>
              <th className="py-2.5 px-3 font-bold">
                <button type="button" onClick={() => setSortKey('name')} className="cursor-pointer hover:underline">
                  품목 {sortKey === 'name' ? '▾' : ''}
                </button>
              </th>
              <th className="py-2.5 px-2 font-bold">시세 원인</th>
              <th className="py-2.5 px-2 font-bold text-right">
                <button type="button" onClick={() => setSortKey('stock')} className="cursor-pointer hover:underline">
                  재고 {sortKey === 'stock' ? '▾' : ''}
                </button>
              </th>
              <th className="py-2.5 px-2 font-bold text-center">추이</th>
              <th className="py-2.5 px-2 font-bold text-right">
                <button type="button" onClick={() => setSortKey('buy')} className="cursor-pointer hover:underline">
                  매입가 {sortKey === 'buy' ? '▾' : ''}
                </button>
              </th>
              <th className="py-2.5 px-2 font-bold text-right">매각가</th>
              <th className="py-2.5 px-2 font-bold text-right">
                <button type="button" onClick={() => setSortKey('owned')} className="cursor-pointer hover:underline">
                  보유 {sortKey === 'owned' ? '▾' : ''}
                </button>
              </th>
              <th className="py-2.5 px-3 font-bold text-right">매매</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#8a6d3b]/20">
            {rows.map((r) => {
              const trendArrow =
                r.quote.trend === 'up' ? (
                  <span className="text-[#9b2c2c] font-bold ml-1">▲</span>
                ) : r.quote.trend === 'down' ? (
                  <span className="text-[#246b42] font-bold ml-1">▼</span>
                ) : (
                  <span className="text-[#7c6a50] ml-1">•</span>
                );
              return (
                <tr key={r.good.id} className="hover:bg-[#fffaf0]/65 transition-colors">
                  <td className="py-2 px-3">
                    <div className="flex items-center gap-2">
                      <GoodGlyph icon={r.good.icon} className="w-6 h-6" />
                      <div>
                        <div className="font-bold text-[#281e12] flex items-center gap-1">
                          {r.good.name}
                          {r.quote.isOrigin && (
                            <span className="text-[10px] px-1 rounded bg-[#246b42]/20 text-[#1d5936] font-semibold">
                              특산
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] text-[#6d593f]">
                          기준 {r.quote.basePrice} 두카트
                          {r.ledgerTip && (
                            <span className="ml-1.5 text-[#1f5c38] font-semibold">
                              · → {r.ledgerTip.portName} (+{r.ledgerTip.unitProfit})
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="py-2 px-2">
                    <span
                      title={r.quote.causeDetail}
                      className={`inline-block px-1.5 py-0.5 rounded border text-[10px] font-semibold whitespace-nowrap ${
                        causeBadgeClass[r.quote.cause] ?? causeBadgeClass.normal
                      }`}
                    >
                      {r.quote.causeLabel}
                    </span>
                  </td>
                  <td className="py-2 px-2 text-right tabular-nums font-medium text-[#3b2e1d]">
                    {r.quote.stock}
                  </td>
                  <td className="py-2 px-2 text-center">
                    <button
                      type="button"
                      onClick={() => setChartGoodId(r.good.id)}
                      className="inline-flex justify-center rounded px-1 py-0.5 hover:bg-[#c89f52]/20 cursor-pointer transition"
                      title="클릭하여 상세 시세 추이 및 수식 분해 보기"
                    >
                      <Sparkline history={r.entry.history} width={62} height={22} />
                    </button>
                  </td>
                  <td className="py-2 px-2 text-right tabular-nums font-bold text-[#281e12]">
                    {r.quote.buyPrice.toLocaleString()}
                    {trendArrow}
                  </td>
                  <td className="py-2 px-2 text-right tabular-nums font-semibold text-[#1f5c38]">
                    {r.quote.sellPrice.toLocaleString()}
                  </td>
                  <td className="py-2 px-2 text-right tabular-nums">
                    {r.ownedQty > 0 && r.ownedLot ? (
                      <div>
                        <div className="font-bold text-[#1b3a54]">{r.ownedQty}</div>
                        <div className="text-[10px] text-[#5d4b33]">
                          평균 {Math.round(r.ownedLot.avgBuyPrice)}
                        </div>
                      </div>
                    ) : (
                      <span className="text-[#8a775b]">—</span>
                    )}
                  </td>
                  <td className="py-2 px-3 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={r.buyQty <= 0}
                        onClick={() => onBuy(r.good.id, r.buyQty)}
                        title={
                          r.buyQty > 0
                            ? `${r.buyQty}단위 매입 (총 ${r.buyCost.toLocaleString()} / 평균 ${Math.round(r.avgUnitBuy)}${
                                r.slippagePct >= 3 ? ` · 대량할증 +${r.slippagePct}%` : ''
                              })`
                            : '재고·화물칸·두카트가 부족합니다'
                        }
                        className="navy-btn px-2 py-1 rounded text-[11px] font-bold cursor-pointer tabular-nums min-w-[74px]"
                      >
                        매입 {r.buyQty > 0 ? `${r.buyQty}` : ''}
                        {r.slippagePct >= 5 && (
                          <span className="ml-0.5 text-[9px] text-[#ffd6a5]">+{r.slippagePct}%</span>
                        )}
                      </button>
                      <button
                        type="button"
                        disabled={r.sellQty <= 0}
                        onClick={() => onSell(r.good.id, r.sellQty)}
                        title={
                          r.sellQty > 0
                            ? `${r.sellQty}단위 매각 (+${r.sellPayout.toLocaleString()} / 예상 손익 ${
                                r.estProfit >= 0 ? '+' : ''
                              }${r.estProfit.toLocaleString()})`
                            : '보유 화물이 없습니다'
                        }
                        className="brass-btn px-2 py-1 rounded text-[11px] font-bold cursor-pointer tabular-nums min-w-[74px]"
                      >
                        매각 {r.sellQty > 0 ? `${r.sellQty}` : ''}
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <p className="text-[11px] text-[#5d4b33] px-1">
        ※ 계절({season.name})·재해·재고와 재무관 보너스가 반영됩니다. <strong>추이 그래프</strong>를 클릭하면 시세 결정 수식과 상세 차트를 볼 수 있습니다.
      </p>

      {chartGoodId && (
        <PriceChartModal
          state={state}
          data={data}
          portId={portId}
          goodId={chartGoodId}
          onClose={() => setChartGoodId(null)}
        />
      )}
    </div>
  );
}
