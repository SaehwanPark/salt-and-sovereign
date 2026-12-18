import {
  computePortRisk,
  getActiveBlockadeForPort,
  getFactionRelation,
  getFactionsAtWarWith,
  getMajorFactions,
  getPardonCost,
  getPlayerRelation,
  getPortOwnerId,
  getPortTariffAdjustment,
  getSiegeOpportunity,
  getStandingLabel,
  WORLD_CONSTANTS,
} from '../../core/index.ts';
import type { FactionId, GameState, PortId, StaticGameData } from '../../core/index.ts';

interface DiplomacyPanelProps {
  readonly state: GameState;
  readonly data: StaticGameData;
  readonly dockedPortId: PortId | null;
  readonly onSetFalseFlag: (factionId: FactionId | null) => void;
  readonly onSignMarque?: (factionId: FactionId) => void;
  readonly onResignMarque?: () => void;
  readonly onPardon?: (factionId: FactionId) => void;
  readonly onRunBlockade?: (portId: PortId) => void;
  readonly onAssistSiege?: (portId: PortId) => void;
}

const STANDING_BADGE: Readonly<Record<string, string>> = {
  hostile: 'bg-[#8f2424]/15 text-[#8f2424] border-[#8f2424]/40',
  neutral: 'bg-[#5d4b33]/10 text-[#463621] border-[#8a6d3b]/35',
  friendly: 'bg-[#1f5c38]/15 text-[#1f5c38] border-[#1f5c38]/40',
  allied: 'bg-[#996d12]/18 text-[#734e00] border-[#c89f52]/65',
};

const RISK_BADGE: Readonly<Record<string, string>> = {
  safe: 'bg-[#1f5c38]/15 text-[#1f5c38] border-[#1f5c38]/35',
  caution: 'bg-[#996d12]/15 text-[#7a5200] border-[#c89f52]/50',
  danger: 'bg-[#b45309]/18 text-[#9a3412] border-[#c2410c]/45',
  extreme: 'bg-[#8f2424]/20 text-[#8f2424] border-[#8f2424]/50',
};

export function DiplomacyTab({
  state,
  data,
  dockedPortId,
  onSetFalseFlag,
  onSignMarque,
  onResignMarque,
  onPardon,
  onRunBlockade,
  onAssistSiege,
}: DiplomacyPanelProps) {
  const majors = getMajorFactions(data);
  const currentPort = dockedPortId ? data.portsById.get(dockedPortId) ?? null : null;
  const currentFaction = currentPort
    ? data.factionsById.get(getPortOwnerId(state.diplomacy, data, currentPort.id)) ?? null
    : null;
  const siegeOpp = currentPort ? getSiegeOpportunity(state, data, currentPort.id) : null;
  const tariff = currentPort ? getPortTariffAdjustment(state, data, currentPort.id) : null;
  const risk = currentPort ? computePortRisk(state, data, currentPort.id) : null;
  const blockade = currentPort
    ? getActiveBlockadeForPort(state.worldEvents, currentPort.id, state.day)
    : null;
  const activeMarque = state.diplomacy.letterOfMarque;
  const marquePatron = activeMarque
    ? data.factionsById.get(activeMarque.patronFactionId) ?? null
    : null;

  return (
    <div className="h-full overflow-y-auto nautical-scroll pr-1 flex flex-col gap-2 text-xs text-[#281e12]">
      {/* Current port ruling & status summary */}
      {currentPort && currentFaction && tariff && risk && (
        <div className="parchment-card rounded-lg px-3 py-2 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span
              className="w-7 h-7 rounded-full flex items-center justify-center text-[#fff7e6] text-[10px] font-display font-bold border border-[#e9c46a]/60 shrink-0 tracking-wider"
              style={{ backgroundColor: currentFaction.color }}
            >
              {currentFaction.crestSymbol}
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-1.5">
                <strong className="font-serif-kr text-sm">{currentPort.name} 총독부</strong>
                <span className="text-[11px] text-[#5d4b33]">관할: {currentFaction.name}</span>
                {currentPort.isOutlawPort && (
                  <span className="px-1.5 py-0.5 rounded bg-[#4b3e37] text-[#ffd97d] text-[10px] font-bold">
                    무법항 · 전 세력 입항/사면
                  </span>
                )}
                {!currentPort.isOutlawPort && currentPort.isFreePort && (
                  <span className="px-1.5 py-0.5 rounded bg-[#8a6d3b]/20 text-[#5d4214] border border-[#8a6d3b]/40 text-[10px] font-bold">
                    자유무역항 · 사면 중개
                  </span>
                )}
                {blockade && (
                  <span className="px-1.5 py-0.5 rounded bg-[#8f2424] text-[#fff4f2] text-[10px] font-bold">
                    항구 봉쇄 중
                  </span>
                )}
              </div>
              <div className="text-[11px] text-[#4f3e29] mt-0.5">
                관세: <strong>{tariff.label}</strong>
                {risk.factors.length > 0 ? ` · 위험 요인: ${risk.factors.join(', ')}` : ''}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className={`px-2 py-1 rounded border text-[11px] font-bold tabular-nums ${RISK_BADGE[risk.level] ?? RISK_BADGE.safe}`}>
              항로 위험: {risk.label} ({risk.score})
            </span>
            {marquePatron && (
              <span className="px-2 py-1 rounded bg-[#142d44] text-[#ffe396] border border-[#c89f52]/60 text-[11px] font-bold inline-flex items-center gap-1.5">
                <span>사략 면허: {marquePatron.shortName}</span>
                {onResignMarque && (
                  <button
                    type="button"
                    onClick={onResignMarque}
                    className="ml-1 px-1.5 py-0.5 rounded bg-[#6b2121] hover:bg-[#8a2b2b] text-[#ffeaea] text-[10px] cursor-pointer"
                  >
                    반납
                  </button>
                )}
              </span>
            )}
          </div>
        </div>
      )}

      {/* Active blockade / siege player intervention */}
      {currentPort && siegeOpp && (
        <div className="rounded-lg px-3 py-2 bg-gradient-to-r from-[#5a1f1f] via-[#702626] to-[#5a1f1f] text-[#fff4e6] border border-[#e9c46a]/60 flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="font-bold text-xs flex items-center gap-1.5">
              <span>{currentPort.name} 해역 봉쇄 · 공성 전선</span>
            </div>
            <div className="text-[11px] text-[#f5d5c8] mt-0.5">
              포위국: <strong>{data.factionsById.get(siegeOpp.besiegerFactionId)?.shortName ?? siegeOpp.besiegerFactionId}</strong>
              {' · '}수비국: <strong>{data.factionsById.get(siegeOpp.ownerFactionId)?.shortName ?? siegeOpp.ownerFactionId}</strong>
              {siegeOpp.cannotCaptureReason ? ` · ${siegeOpp.cannotCaptureReason}` : ''}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {onRunBlockade && (
              <button
                type="button"
                disabled={state.ducats < WORLD_CONSTANTS.BLOCKADE_RUN_COST}
                onClick={() => onRunBlockade(currentPort.id)}
                className="px-2.5 py-1 rounded bg-[#21593b] hover:bg-[#2a704b] disabled:opacity-45 text-[#fffaf0] text-[11px] font-bold border border-[#8fd3aa]/50 cursor-pointer"
              >
                봉쇄 돌파 ({siegeOpp.blockadeSuccessPct}% · {WORLD_CONSTANTS.BLOCKADE_RUN_COST}d)
              </button>
            )}
            {onAssistSiege && (
              <button
                type="button"
                disabled={!siegeOpp.canAssistSiege || state.ducats < siegeOpp.siegeCost}
                onClick={() => onAssistSiege(currentPort.id)}
                className="px-2.5 py-1 rounded bg-[#c89f52] hover:bg-[#ddb463] disabled:opacity-45 text-[#1b1207] text-[11px] font-bold border border-[#fff0be]/60 cursor-pointer"
              >
                공성 지원 · 점령 ({siegeOpp.siegeCost}d)
              </button>
            )}
          </div>
        </div>
      )}

      {/* False flag switcher */}
      <div className="parchment-card rounded-lg px-3 py-2">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
          <div>
            <strong className="text-[#281e12]">게양 깃발 (위장 깃발)</strong>
            <span className="ml-2 text-[11px] text-[#5d4b33]">
              적대 항구에 밀수 입항할 수 있으나, 해군 순찰선 근접 시 발각 위험이 있습니다.
            </span>
          </div>
          {state.diplomacy.falseFlagFactionId && (
            <span className="px-2 py-0.5 rounded bg-[#b45309]/18 text-[#9a3412] border border-[#c2410c]/45 text-[10px] font-bold">
              위장 중: {data.factionsById.get(state.diplomacy.falseFlagFactionId)?.shortName}
            </span>
          )}
        </div>
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => onSetFalseFlag(null)}
            className={`px-2.5 py-1 rounded text-[11px] font-bold cursor-pointer border transition ${
              state.diplomacy.falseFlagFactionId === null
                ? 'bg-[#142d44] text-[#ffe396] border-[#c89f52]'
                : 'bg-[#ebe0c5] text-[#463621] border-[#8a6d3b]/35 hover:bg-[#e1d2af]'
            }`}
          >
            중립 자유기
          </button>
          {majors.map((f) => {
            const active = state.diplomacy.falseFlagFactionId === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => onSetFalseFlag(f.id)}
                className={`px-2.5 py-1 rounded text-[11px] font-bold cursor-pointer border transition inline-flex items-center gap-1 ${
                  active
                    ? 'text-[#fff7e6] border-[#e9c46a] shadow-xs'
                    : 'bg-[#ebe0c5] text-[#463621] border-[#8a6d3b]/35 hover:bg-[#e1d2af]'
                }`}
                style={active ? { backgroundColor: f.color } : undefined}
              >
                <span className="font-display text-[9px] opacity-80">{f.crestSymbol}</span>
                <span>{f.shortName}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Major factions cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
        {majors.map((f) => {
          const fState = state.diplomacy.factions[f.id];
          const pRel = getPlayerRelation(state.diplomacy, f.id);
          const warEnemies = getFactionsAtWarWith(state.diplomacy, f.id, data);
          const pardonCost = getPardonCost(state, f.id);
          const canBrokerHere =
            currentPort !== null &&
            (currentPort.isFreePort ||
              currentPort.isOutlawPort ||
              getPortOwnerId(state.diplomacy, data, currentPort.id) === f.id);
          const hasThisMarque = activeMarque?.patronFactionId === f.id;
          const marqueFee = pRel.standing === 'allied' ? 0 : WORLD_CONSTANTS.MARQUE_FEE;
          const canSignMarque =
            currentPort !== null &&
            !hasThisMarque &&
            pRel.standing !== 'hostile' &&
            pRel.reputation >= WORLD_CONSTANTS.MARQUE_MIN_REP &&
            state.ducats >= marqueFee;

          return (
            <div key={f.id} className="parchment-card rounded-lg p-2 flex flex-col gap-1.5">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-6 h-6 rounded-full flex items-center justify-center text-[#fff7e6] text-[9px] font-display font-bold shrink-0 tracking-wide"
                    style={{ backgroundColor: f.color }}
                  >
                    {f.crestSymbol}
                  </span>
                  <div className="min-w-0">
                    <div className="font-bold text-[#281e12] truncate">{f.name}</div>
                    <div className="text-[10px] text-[#5d4b33] tabular-nums">
                      국고 {fState?.treasury.toLocaleString() ?? 0} · 해군력 {fState?.navalStrength ?? 0}
                    </div>
                  </div>
                </div>
                <span className={`px-1.5 py-0.5 rounded border text-[10px] font-bold shrink-0 ${STANDING_BADGE[pRel.standing] ?? STANDING_BADGE.neutral}`}>
                  {getStandingLabel(pRel.standing)} ({pRel.reputation})
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 text-[10px] tabular-nums">
                {pRel.bounty > 0 && (
                  <span className="px-1.5 py-0.5 rounded bg-[#8f2424]/15 text-[#8f2424] font-bold">
                    현상금 {pRel.bounty.toLocaleString()}
                  </span>
                )}
                {warEnemies.length > 0 ? (
                  <span className="px-1.5 py-0.5 rounded bg-[#9b2c2c]/15 text-[#8a2121] font-semibold">
                    교전: {warEnemies.map((e) => e.shortName).join(', ')}
                  </span>
                ) : (
                  <span className="px-1.5 py-0.5 rounded bg-[#1f5c38]/10 text-[#1f5c38]">평화</span>
                )}
                {fState && fState.privateerCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded bg-[#b45309]/12 text-[#9a3412]">
                    사략 {fState.privateerCount}척
                  </span>
                )}
              </div>

              {currentPort && (
                <div className="flex flex-wrap gap-1.5 pt-1 border-t border-[#8a6d3b]/20">
                  {hasThisMarque ? (
                    <span className="text-[10px] font-bold text-[#7a5200]">★ 현재 사략 계약국</span>
                  ) : (
                    onSignMarque && (
                      <button
                        type="button"
                        disabled={!canSignMarque}
                        onClick={() => onSignMarque(f.id)}
                        className="navy-btn px-2 py-1 rounded text-[10px] font-bold cursor-pointer"
                        title={`평판 ${WORLD_CONSTANTS.MARQUE_MIN_REP}+ 필요 (비용: ${marqueFee === 0 ? '무료' : `${marqueFee} 두카트`})`}
                      >
                        사략 면허 {marqueFee === 0 ? '(무료)' : `(${marqueFee})`}
                      </button>
                    )
                  )}
                  {pardonCost > 0 && canBrokerHere && onPardon && (
                    <button
                      type="button"
                      disabled={state.ducats < pardonCost}
                      onClick={() => onPardon(f.id)}
                      className="brass-btn px-2 py-1 rounded text-[10px] font-bold cursor-pointer tabular-nums"
                    >
                      사면·뇌물 ({pardonCost.toLocaleString()})
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Bottom split: 6x6 Relations Matrix + Recent Macro AI Decisions */}
      <div className="grid grid-cols-1 lg:grid-cols-[auto_1fr] gap-2.5">
        <div className="parchment-card rounded-lg p-2.5 overflow-x-auto">
          <div className="font-bold text-[11px] mb-1.5 text-[#281e12]">세력 간 외교 관계표</div>
          <table className="border-collapse text-[10px] text-center">
            <thead>
              <tr>
                <th className="p-1" />
                {majors.map((col) => (
                  <th key={col.id} className="p-1 font-bold text-[#463621]" title={col.name}>
                    {col.shortName.slice(0, 2)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {majors.map((row) => (
                <tr key={row.id}>
                  <td className="pr-1.5 py-0.5 text-left font-bold text-[#463621] whitespace-nowrap">
                    {row.shortName}
                  </td>
                  {majors.map((col) => {
                    if (row.id === col.id) {
                      return (
                        <td key={col.id} className="w-7 h-6 border border-[#8a6d3b]/20 bg-[#d8c8a2]/45 text-[#8a6d3b]">
                          —
                        </td>
                      );
                    }
                    const rel = getFactionRelation(state.diplomacy, row.id, col.id);
                    const cls =
                      rel.status === 'war'
                        ? 'bg-[#8f2424] text-[#fff4f2] font-bold'
                        : rel.status === 'alliance'
                          ? 'bg-[#b5892a] text-[#fff8e6] font-bold'
                          : 'bg-[#ebe0c5]/80 text-[#5d4b33]';
                    const glyph = rel.status === 'war' ? '전' : rel.status === 'alliance' ? '동' : '평';
                    return (
                      <td
                        key={col.id}
                        className={`w-6 h-5 border border-[#8a6d3b]/25 ${cls}`}
                        title={`${row.shortName} - ${col.shortName}: ${rel.status} (${rel.score})`}
                      >
                        {glyph}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="parchment-card rounded-lg p-2.5 min-w-0">
          <div className="flex items-center justify-between mb-1.5">
            <span className="font-bold text-[11px] text-[#281e12]">최근 세계 외교 · 세력 AI 동향</span>
            <span className="text-[10px] text-[#5d4b33] tabular-nums">
              최근 평가: Day {state.diplomacy.lastMacroAiDay} (매 {WORLD_CONSTANTS.MACRO_AI_INTERVAL_DAYS}일)
            </span>
          </div>
          <ul className="space-y-1 text-[11px] max-h-[150px] overflow-y-auto nautical-scroll pr-1">
            {state.diplomacy.recentDecisions.length === 0 ? (
              <li className="text-[#5d4b33]">아직 기록된 외교 변동이 없습니다.</li>
            ) : (
              state.diplomacy.recentDecisions.map((dec) => (
                <li
                  key={dec.id}
                  className={
                    dec.kind === 'war' || dec.kind === 'blockade'
                      ? 'text-[#8f2424] font-semibold'
                      : dec.kind === 'alliance' || dec.kind === 'peace'
                        ? 'text-[#1f5c38]'
                        : 'text-[#463621]'
                  }
                >
                  <span className="opacity-65 mr-1 tabular-nums">[D{dec.day}]</span>
                  {dec.text}
                </li>
              ))
            )}
          </ul>
        </div>
      </div>
    </div>
  );
}
