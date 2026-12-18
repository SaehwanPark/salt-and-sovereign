import {
  computeOfficerBonuses,
  getAvailableOfficersAtPort,
  getTavernRumorsForPort,
  WORLD_CONSTANTS,
} from '../../core/index.ts';
import type {
  GameState,
  HuntQuestId,
  OfficerBonuses,
  OfficerId,
  OfficerRole,
  PortId,
  StaticGameData,
} from '../../core/index.ts';
import { CompassIcon, OfficerPortrait, ShipIcon } from '../components/Icons.tsx';

interface TavernTabProps {
  readonly state: GameState;
  readonly data: StaticGameData;
  readonly portId: PortId;
  readonly onHireOfficer: (officerId: OfficerId) => void;
  readonly onDismissOfficer: (officerId: OfficerId) => void;
  readonly onAcceptQuest: (questId: HuntQuestId) => void;
  readonly onAbandonQuest: (questId: HuntQuestId) => void;
  readonly onHighlightPort: (portId: PortId) => void;
  readonly onSailToPort: (portId: PortId) => void;
}

const ROLE_LABELS: Readonly<Record<OfficerRole, string>> = {
  navigator: '항해사',
  quartermaster: '재무·보급관',
  gunner: '포술장',
  boatswain: '갑판장',
};

function formatBonusTags(b: OfficerBonuses): readonly string[] {
  const tags: string[] = [];
  if (b.speedPct) tags.push(`항속 +${b.speedPct}%`);
  if (b.windEffPct) tags.push(`풍향 +${b.windEffPct}%`);
  if (b.supplySavePct) tags.push(`보급절감 ${b.supplySavePct}%`);
  if (b.buyDiscountPct) tags.push(`매입할인 ${b.buyDiscountPct}%`);
  if (b.sellBonusPct) tags.push(`매각할증 +${b.sellBonusPct}%`);
  if (b.cannonDamagePct) tags.push(`포격 +${b.cannonDamagePct}%`);
  if (b.boardingPowerPct) tags.push(`백병 +${b.boardingPowerPct}%`);
  if (b.fleeBonusPct) tags.push(`도주 +${b.fleeBonusPct}%`);
  return tags;
}

export function TavernTab({
  state,
  data,
  portId,
  onHireOfficer,
  onDismissOfficer,
  onAcceptQuest,
  onAbandonQuest,
  onHighlightPort,
  onSailToPort,
}: TavernTabProps) {
  const rumors = getTavernRumorsForPort(state, data, portId);
  const activeQuests = state.quests.filter((q) => q.status === 'active');
  const availableQuests = state.quests.filter((q) => q.status === 'available');
  const questBoardFull = activeQuests.length >= WORLD_CONSTANTS.MAX_ACTIVE_QUESTS;
  const availableOfficers = getAvailableOfficersAtPort(state, data, portId);
  const hiredOfficers = state.hiredOfficerIds
    .map((id) => data.officersById.get(id))
    .filter((o): o is NonNullable<typeof o> => o !== undefined);
  const combined = computeOfficerBonuses(state.hiredOfficerIds, data);
  const combinedTags = formatBonusTags(combined);
  const rosterFull = state.hiredOfficerIds.length >= WORLD_CONSTANTS.MAX_HIRED_OFFICERS;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 h-full min-h-0 overflow-auto nautical-scroll pr-1">
      {/* Left: Rumors & World events */}
      <div className="flex flex-col gap-2.5 min-h-0">
        <div className="parchment-card rounded-lg p-3.5 flex flex-col gap-2.5">
          <div className="flex items-center justify-between">
            <h3 className="font-serif-kr font-bold text-sm text-[#281e12]">
              주점 소문 · 항로 동향
            </h3>
            <span className="text-[10px] text-[#6b5638]">
              활성 재해/호재 {state.worldEvents.length}건
            </span>
          </div>

          <div className="flex flex-col gap-2">
            {rumors.map((r) => (
              <div
                key={r.id}
                className={`rounded-lg border p-2.5 text-xs ${
                  r.tone === 'warning'
                    ? 'bg-[#9b2c2c]/10 border-[#9b2c2c]/30'
                    : r.tone === 'gold'
                      ? 'bg-[#c49741]/14 border-[#c49741]/40'
                      : 'bg-[#fffaf0]/60 border-[#8a6d3b]/25'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="font-bold text-[#281e12]">{r.title}</div>
                  <span className="text-[10px] text-[#6b5638] shrink-0">
                    {r.day}일차
                  </span>
                </div>
                <p className="text-[11px] text-[#463621] mt-1 leading-relaxed">
                  {r.text}
                </p>
                {r.targetPortId && r.targetPortId !== portId && (
                  <div className="flex items-center gap-2 mt-2">
                    <button
                      type="button"
                      onClick={() => onSailToPort(r.targetPortId!)}
                      className="brass-btn px-2 py-0.5 rounded text-[10px] font-bold cursor-pointer inline-flex items-center gap-1"
                    >
                      <ShipIcon className="w-3 h-3" />
                      출항
                    </button>
                    <button
                      type="button"
                      onClick={() => onHighlightPort(r.targetPortId!)}
                      className="navy-btn px-2 py-0.5 rounded text-[10px] font-bold cursor-pointer inline-flex items-center gap-1"
                    >
                      <CompassIcon className="w-3 h-3" />
                      표시
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Dynamic Bounty & Rival Hunt Quest Board */}
        <div className="parchment-card rounded-lg p-3.5 flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <h3 className="font-serif-kr font-bold text-sm text-[#281e12]">
              토벌 · 라이벌 의뢰 ({activeQuests.length}/{WORLD_CONSTANTS.MAX_ACTIVE_QUESTS})
            </h3>
            <span className="text-[10px] text-[#6b5638]">
              완료 {state.stats.questsCompleted}건
            </span>
          </div>
          {activeQuests.length > 0 && (
            <div className="flex flex-col gap-1.5">
              {activeQuests.map((q) => {
                const issuer = data.factionsById.get(q.issuerFactionId)?.shortName ?? q.issuerFactionId;
                return (
                  <div
                    key={q.id}
                    className="rounded-lg border border-[#c89f52] bg-[#e9c46a]/18 p-2 text-xs flex items-start justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-[#281e12] flex items-center gap-1.5">
                        <span className="px-1.5 py-0.5 rounded bg-[#142d44] text-[#ffe295] text-[9px]">추적중</span>
                        <span className="truncate">{q.title}</span>
                      </div>
                      <div className="text-[10px] text-[#5d4b33] mt-0.5">
                        {issuer} 의뢰 · 보상 +{q.rewardDucats.toLocaleString()}d · 평판 +{q.rewardRep} · 마감 {q.expiresDay}일
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onAbandonQuest(q.id)}
                      className="px-2 py-0.5 rounded border border-[#8f2424]/40 text-[#8f2424] hover:bg-[#8f2424]/10 text-[10px] font-bold shrink-0 cursor-pointer"
                    >
                      포기
                    </button>
                  </div>
                );
              })}
            </div>
          )}
          {availableQuests.length === 0 ? (
            <p className="text-[11px] text-[#5d4b33]">현재 게시된 신규 토벌 의뢰가 없습니다.</p>
          ) : (
            <div className="flex flex-col gap-1.5">
              {availableQuests.slice(0, 4).map((q) => {
                const issuer = data.factionsById.get(q.issuerFactionId)?.shortName ?? q.issuerFactionId;
                return (
                  <div
                    key={q.id}
                    className="rounded-lg border border-[#8a6d3b]/30 bg-[#fffaf0]/60 p-2 text-xs flex items-start justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-[#281e12] truncate">
                        {q.kind === 'legendary_pirate' ? '★ ' : '♛ '}
                        {q.title}
                      </div>
                      <div className="text-[10px] text-[#5d4b33] mt-0.5">
                        {issuer} 의뢰 · 보상 +{q.rewardDucats.toLocaleString()}d · 평판 +{q.rewardRep}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={questBoardFull}
                      onClick={() => onAcceptQuest(q.id)}
                      className="brass-btn px-2 py-0.5 rounded text-[10px] font-bold shrink-0 cursor-pointer disabled:opacity-45"
                    >
                      수락
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Right: Officers roster & tavern recruitment */}
      <div className="flex flex-col gap-2.5 min-h-0">
        {/* Hired crew roster */}
        <div className="parchment-card rounded-lg p-3.5">
          <div className="flex items-center justify-between mb-2">
            <h3 className="font-serif-kr font-bold text-sm text-[#281e12]">
              승선 중인 항해사 ({hiredOfficers.length}/{WORLD_CONSTANTS.MAX_HIRED_OFFICERS})
            </h3>
          </div>
          {combinedTags.length > 0 && (
            <div className="flex flex-wrap gap-1 mb-2.5">
              {combinedTags.map((t) => (
                <span
                  key={t}
                  className="text-[10px] px-1.5 py-0.5 rounded bg-[#1b3a54]/12 text-[#1b3a54] border border-[#1b3a54]/20 font-bold"
                >
                  {t}
                </span>
              ))}
            </div>
          )}
          {hiredOfficers.length === 0 ? (
            <p className="text-[11px] text-[#5d4b33]">
              아직 고용한 항해사가 없습니다. 아래에서 역사·가상 인물을 영입해 항해·교역·해전 능력을 높이세요.
            </p>
          ) : (
            <div className="flex flex-col gap-2">
              {hiredOfficers.map((o) => (
                <div
                  key={o.id}
                  className="flex items-center justify-between gap-2 rounded-lg bg-[#fffaf0]/65 border border-[#c89f52]/50 p-2"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <OfficerPortrait
                      initials={o.portraitInitials}
                      tone={o.portraitTone}
                      isHistorical={o.isHistorical}
                    />
                    <div className="min-w-0">
                      <div className="font-bold text-xs text-[#281e12] truncate">
                        {o.name}
                        <span className="ml-1.5 text-[10px] font-normal text-[#5d4b33]">
                          {ROLE_LABELS[o.role]}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1 mt-1">
                        {formatBonusTags(o.bonuses).map((t) => (
                          <span
                            key={t}
                            className="text-[10px] px-1 py-0.2 rounded bg-[#246b42]/14 text-[#1d5936] font-semibold"
                          >
                            {t}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDismissOfficer(o.id)}
                    className="navy-btn px-2 py-1 rounded text-[10px] font-bold cursor-pointer shrink-0"
                  >
                    해임
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Local tavern recruitment */}
        <div className="parchment-card rounded-lg p-3.5">
          <div className="flex items-center justify-between mb-2">
            <h3 className="font-serif-kr font-bold text-sm text-[#281e12]">
              이 항구 주점의 구직 인물
            </h3>
            <span className="text-[10px] text-[#6b5638]">
              {WORLD_CONSTANTS.TAVERN_REFRESH_DAYS}일마다 순환
            </span>
          </div>
          {availableOfficers.length === 0 ? (
            <p className="text-[11px] text-[#5d4b33]">
              현재 이 주점에 머무는 미고용 항해사가 없습니다. 다른 항구를 방문하거나 며칠 후 다시 들러보세요.
            </p>
          ) : (
            <div className="flex flex-col gap-2">
              {availableOfficers.map((o) => {
                const canAfford = state.ducats >= o.hireCost;
                const canHire = !rosterFull && canAfford;
                return (
                  <div
                    key={o.id}
                    className="rounded-lg bg-[#fffaf0]/55 border border-[#8a6d3b]/30 p-2.5 flex flex-col gap-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <OfficerPortrait
                          initials={o.portraitInitials}
                          tone={o.portraitTone}
                          isHistorical={o.isHistorical}
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-bold text-xs text-[#281e12]">{o.name}</span>
                            <span className="text-[9px] px-1.5 py-0.5 rounded bg-[#1b3a54]/12 text-[#1b3a54] font-bold">
                              {ROLE_LABELS[o.role]}
                            </span>
                            {o.isHistorical && (
                              <span className="text-[9px] px-1.5 py-0.5 rounded bg-[#b8860b]/20 text-[#7a5200] font-bold">
                                역사 인물
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] text-[#6b5638]">{o.origin}</div>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={!canHire}
                        onClick={() => onHireOfficer(o.id)}
                        className="brass-btn px-2.5 py-1.5 rounded text-[11px] font-bold cursor-pointer shrink-0 tabular-nums"
                        title={
                          rosterFull
                            ? '항해사 정원(3명)이 가득 찼습니다'
                            : !canAfford
                              ? '보유 두카트가 부족합니다'
                              : undefined
                        }
                      >
                        고용 {o.hireCost.toLocaleString()}
                      </button>
                    </div>
                    <p className="text-[11px] text-[#463621] leading-snug">{o.description}</p>
                    <div className="flex flex-wrap gap-1">
                      {formatBonusTags(o.bonuses).map((t) => (
                        <span
                          key={t}
                          className="text-[10px] px-1.5 py-0.5 rounded bg-[#246b42]/14 text-[#1d5936] font-semibold"
                        >
                          {t}
                        </span>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
