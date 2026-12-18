import type { FactionId, GameState, StaticGameData } from '../../core/index.ts';
import { DiplomacyTab } from '../port/DiplomacyTab.tsx';
import { CrownIcon } from '../components/Icons.tsx';

interface DiplomacyModalProps {
  readonly state: GameState;
  readonly data: StaticGameData;
  readonly onSetFalseFlag: (factionId: FactionId | null) => void;
  readonly onClose: () => void;
}

export function DiplomacyModal({
  state,
  data,
  onSetFalseFlag,
  onClose,
}: DiplomacyModalProps) {
  return (
    <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5">
      <div className="parchment-panel rounded-xl w-full max-w-4xl h-[82vh] max-h-[640px] flex flex-col overflow-hidden shadow-2xl">
        <div className="px-5 py-3 bg-[#142d44] text-[#f5ebd4] border-b-2 border-[#c89f52] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CrownIcon className="w-5 h-5 text-[#e9c46a]" />
            <div>
              <h2 className="font-serif-kr font-bold text-base">외교 현황판 · 위장 깃발</h2>
              <p className="text-[10px] text-[#c7d6e0]">
                사략 면허 계약 및 사면·뇌물 협상은 입항 상태의 총독부(특히 튀니스 무법항 · 라구사 자유항)에서 진행합니다.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="navy-btn px-3 py-1.5 rounded text-xs font-bold cursor-pointer"
          >
            닫기
          </button>
        </div>
        <div className="flex-1 min-h-0 p-4 overflow-hidden">
          <DiplomacyTab
            state={state}
            data={data}
            dockedPortId={state.status.kind === 'docked' ? state.status.portId : null}
            onSetFalseFlag={onSetFalseFlag}
          />
        </div>
      </div>
    </div>
  );
}
