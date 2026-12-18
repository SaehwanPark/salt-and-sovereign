import {
  getPortPriceQuote,
  getQuoteContextForState,
  getSeasonInfo,
} from '../../core/index.ts';
import type { GameState, GoodId, PortId, StaticGameData } from '../../core/index.ts';
import { GoodGlyph } from '../components/Icons.tsx';

interface PriceChartModalProps {
  readonly state: GameState;
  readonly data: StaticGameData;
  readonly portId: PortId;
  readonly goodId: GoodId;
  readonly onClose: () => void;
}

export function PriceChartModal({
  state,
  data,
  portId,
  goodId,
  onClose,
}: PriceChartModalProps) {
  const port = data.portsById.get(portId);
  const good = data.goodsById.get(goodId);
  const entry = state.markets[portId]?.[goodId];
  if (!port || !good || !entry) return null;

  const ctx = getQuoteContextForState(state, data, portId);
  const quote = getPortPriceQuote(entry, goodId, ctx);
  const season = getSeasonInfo(state.day);
  const history = entry.history;

  const w = 520;
  const h = 190;
  const padL = 44;
  const padR = 16;
  const padT = 18;
  const padB = 26;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;

  const prices = history.flatMap((pt) => [pt.buyPrice, pt.sellPrice]);
  const minP = Math.max(0, Math.min(...prices, quote.basePrice * 0.7) - 4);
  const maxP = Math.max(minP + 10, Math.max(...prices, quote.basePrice * 1.15) + 4);
  const xAt = (idx: number) =>
    history.length <= 1 ? padL + plotW / 2 : padL + (idx / (history.length - 1)) * plotW;
  const yAt = (val: number) => padT + plotH - ((val - minP) / (maxP - minP)) * plotH;

  const buyPath = history.map((pt, i) => `${xAt(i)},${yAt(pt.buyPrice)}`).join(' ');
  const sellPath = history.map((pt, i) => `${xAt(i)},${yAt(pt.sellPrice)}`).join(' ');
  const baseY = yAt(quote.basePrice);

  const fmtMul = (n: number) => `×${n.toFixed(2)}`;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="parchment-panel rounded-xl w-full max-w-xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-3 bg-[#142d44] text-[#f5ebd4] border-b border-[#c89f52] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <GoodGlyph icon={good.icon} className="w-7 h-7" />
            <div>
              <h2 className="font-serif-kr font-bold text-base">
                {port.name} · {good.name} 시세 추이
              </h2>
              <p className="text-[11px] text-[#c7d6e0]">
                {good.englishName} · {season.name} ({season.dayInSeason}일차)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-xs px-2.5 py-1 rounded border border-[#c89f52]/50 hover:bg-white/10 cursor-pointer"
          >
            닫기
          </button>
        </div>

        <div className="p-4 flex flex-col gap-3 text-xs text-[#281e12]">
          {/* Price breakdown formula */}
          <div className="parchment-card rounded-lg p-3">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <span className="font-bold text-[#281e12]">시세 결정 수식</span>
              <span className="font-bold text-[#1b3a54] tabular-nums">
                매입 {quote.buyPrice.toLocaleString()} / 매각 {quote.sellPrice.toLocaleString()} 두카트
              </span>
            </div>
            <div className="grid grid-cols-4 gap-2 text-center tabular-nums">
              <div className="rounded bg-[#dfd0ae]/60 p-2 border border-[#8a6d3b]/25">
                <div className="text-[10px] text-[#5d4b33]">기준가</div>
                <div className="font-bold text-sm">{quote.basePrice}</div>
              </div>
              <div className="rounded bg-[#dfd0ae]/60 p-2 border border-[#8a6d3b]/25">
                <div className="text-[10px] text-[#5d4b33]">재고 계수</div>
                <div
                  className={`font-bold text-sm ${
                    quote.stockMultiplier > 1.05
                      ? 'text-[#9b2c2c]'
                      : quote.stockMultiplier < 0.95
                        ? 'text-[#1f5c38]'
                        : ''
                  }`}
                >
                  {fmtMul(quote.stockMultiplier)}
                </div>
              </div>
              <div className="rounded bg-[#dfd0ae]/60 p-2 border border-[#8a6d3b]/25">
                <div className="text-[10px] text-[#5d4b33]">계절 계수</div>
                <div
                  className={`font-bold text-sm ${
                    quote.seasonMultiplier > 1.05
                      ? 'text-[#9b2c2c]'
                      : quote.seasonMultiplier < 0.95
                        ? 'text-[#1f5c38]'
                        : ''
                  }`}
                >
                  {fmtMul(quote.seasonMultiplier)}
                </div>
              </div>
              <div className="rounded bg-[#dfd0ae]/60 p-2 border border-[#8a6d3b]/25">
                <div className="text-[10px] text-[#5d4b33]">이벤트 계수</div>
                <div
                  className={`font-bold text-sm ${
                    quote.eventMultiplier > 1.05
                      ? 'text-[#9b2c2c]'
                      : quote.eventMultiplier < 0.95
                        ? 'text-[#1f5c38]'
                        : ''
                  }`}
                >
                  {fmtMul(quote.eventMultiplier)}
                </div>
              </div>
            </div>
            <p className="text-[11px] text-[#53422b] mt-2">
              현재 원인: <strong>{quote.causeLabel}</strong>
              {quote.causeDetail ? ` — ${quote.causeDetail}` : ''} (재고 {quote.stock} / 기준 {quote.targetStock})
            </p>
          </div>

          {/* SVG Line chart */}
          <div className="parchment-card rounded-lg p-3">
            <div className="flex items-center justify-between mb-1.5 text-[11px] text-[#5d4b33]">
              <span>최근 {history.length}일 시세 변동</span>
              <div className="flex items-center gap-3">
                <span className="inline-flex items-center gap-1">
                  <span className="w-2.5 h-0.5 bg-[#9b2c2c] inline-block" /> 매입가
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2.5 h-0.5 bg-[#1f5c38] inline-block" /> 매각가
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2.5 h-0.5 border-t border-dashed border-[#8a6d3b] inline-block" /> 기준가
                </span>
              </div>
            </div>
            <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-auto block">
              <rect x={padL} y={padT} width={plotW} height={plotH} fill="#fffaf0" rx="4" stroke="#8a6d3b" strokeOpacity="0.25" />
              {/* Y grid */}
              {[0, 0.5, 1].map((t) => {
                const y = padT + plotH * t;
                const val = Math.round(maxP - (maxP - minP) * t);
                return (
                  <g key={t}>
                    <line x1={padL} y1={y} x2={w - padR} y2={y} stroke="#8a6d3b" strokeOpacity="0.16" />
                    <text x={padL - 6} y={y + 3} textAnchor="end" fontSize="10" fill="#5d4b33">
                      {val}
                    </text>
                  </g>
                );
              })}
              {/* Base price line */}
              <line
                x1={padL}
                y1={baseY}
                x2={w - padR}
                y2={baseY}
                stroke="#8a6d3b"
                strokeWidth="1.2"
                strokeDasharray="4 4"
              />
              {history.length > 1 && (
                <>
                  <polyline fill="none" stroke="#9b2c2c" strokeWidth="2.2" points={buyPath} />
                  <polyline fill="none" stroke="#1f5c38" strokeWidth="1.8" points={sellPath} />
                </>
              )}
              {history.map((pt, i) => (
                <g key={`${pt.day}-${i}`}>
                  <circle cx={xAt(i)} cy={yAt(pt.buyPrice)} r="2.8" fill="#9b2c2c">
                    <title>{pt.day}일차: 매입 {pt.buyPrice} / 매각 {pt.sellPrice} / 재고 {pt.stock}</title>
                  </circle>
                  {(i === 0 || i === history.length - 1 || i === Math.floor(history.length / 2)) && (
                    <text x={xAt(i)} y={h - 8} textAnchor="middle" fontSize="10" fill="#5d4b33">
                      {pt.day}일
                    </text>
                  )}
                </g>
              ))}
            </svg>
          </div>
        </div>
      </div>
    </div>
  );
}
