import { useState } from 'react';
import { getUsedCargo } from '../../core/index.ts';
import type { GameState, StaticGameData } from '../../core/index.ts';
import type { PortTabId } from '../port/PortOverlay.tsx';

interface TutorialChecklistProps {
  readonly state: GameState;
  readonly data: StaticGameData;
  readonly isDocked: boolean;
  readonly onOpenPortTab: (tab: PortTabId) => void;
  readonly onDismiss: () => void;
}

interface StepItem {
  readonly id: string;
  readonly label: string;
  readonly done: boolean;
  readonly tab: PortTabId;
}

export function TutorialChecklist({
  state,
  data,
  isDocked,
  onOpenPortTab,
  onDismiss,
}: TutorialChecklistProps) {
  const [collapsed, setCollapsed] = useState(false);

  const usedCargo = getUsedCargo(state.ship.cargo, data);
  const steps: readonly StepItem[] = [
    {
      id: 'buy',
      label: '특산물 매입',
      done: usedCargo > 0 || state.stats.totalTradeProfit !== 0,
      tab: 'trade',
    },
    {
      id: 'sail',
      label: '타 항구 입항',
      done: state.stats.portsVisited.length >= 2,
      tab: 'ledger',
    },
    {
      id: 'profit',
      label: '교역 차익 실현',
      done: state.stats.totalTradeProfit > 0,
      tab: 'trade',
    },
    {
      id: 'crew_or_quest',
      label: '항해사 영입 · 의뢰 수락',
      done:
        state.hiredOfficerIds.length > 0 ||
        state.quests.some((q) => q.status === 'active') ||
        state.stats.questsCompleted > 0,
      tab: 'tavern',
    },
    {
      id: 'ship',
      label: '상위 선박 승급',
      done: state.ship.shipId !== 'caravel',
      tab: 'shipyard',
    },
  ];

  const doneCount = steps.filter((s) => s.done).length;
  const allDone = doneCount === steps.length;

  return (
    <div className="fixed left-3 top-[66px] z-20 pointer-events-auto w-52 nautical-hud rounded-lg text-[11px] text-[#f3e6c8] shadow-lg overflow-hidden">
      <div className="px-2.5 py-1.5 bg-[#0e2234]/90 border-b border-[#c89f52]/35 flex items-center justify-between gap-1">
        <button
          type="button"
          onClick={() => setCollapsed((v) => !v)}
          className="font-bold text-[#ffe295] cursor-pointer flex items-center gap-1"
        >
          <span>{collapsed ? '▸' : '▾'}</span>
          <span>입문 가이드 ({doneCount}/{steps.length})</span>
        </button>
        <button
          type="button"
          onClick={onDismiss}
          title="가이드 숨기기"
          className="text-[10px] text-[#9ab3c4] hover:text-[#fff4d6] px-1 cursor-pointer"
        >
          닫기
        </button>
      </div>
      {!collapsed && (
        <ul className="px-2.5 py-2 flex flex-col gap-1">
          {steps.map((step) => (
            <li key={step.id} className="flex items-center justify-between gap-1">
              <span className={step.done ? 'text-[#89d6a3] line-through opacity-80' : 'text-[#dce6ed]'}>
                {step.done ? '✓ ' : '○ '}
                {step.label}
              </span>
              {!step.done && isDocked && (
                <button
                  type="button"
                  onClick={() => onOpenPortTab(step.tab)}
                  className="text-[9px] px-1 py-0.5 rounded bg-[#c89f52]/25 hover:bg-[#c89f52]/40 text-[#ffe295] cursor-pointer"
                >
                  이동
                </button>
              )}
            </li>
          ))}
          {allDone && (
            <li className="text-[10px] text-[#ffe295] pt-1 border-t border-[#c89f52]/25 text-center font-bold">
              입문 완료! 5대양을 제패하세요!
            </li>
          )}
        </ul>
      )}
    </div>
  );
}
