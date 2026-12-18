import { useRef, useState } from 'react';
import { parseSaveJson } from '../../core/index.ts';
import type { GameState, StaticGameData } from '../../core/index.ts';
import {
  deleteSlot,
  listSlotStatuses,
  loadFromSlot,
  saveToSlot,
  SLOT_LABELS,
  triggerJsonExport,
} from '../../storage/saveStorage.ts';
import type { SaveSlotId } from '../../storage/saveStorage.ts';

interface SaveLoadModalProps {
  readonly state: GameState;
  readonly data: StaticGameData;
  readonly onLoadState: (nextState: GameState, message: string) => void;
  readonly onClose: () => void;
}

export function SaveLoadModal({ state, data, onLoadState, onClose }: SaveLoadModalProps) {
  const [feedback, setFeedback] = useState<{ text: string; tone: 'ok' | 'err' } | null>(null);
  const [tick, setTick] = useState(0);
  const fileRef = useRef<HTMLInputElement>(null);

  const slots = listSlotStatuses(data);
  void tick;

  const handleSave = (slotId: SaveSlotId) => {
    const res = saveToSlot(slotId, state);
    if (res.ok) {
      setFeedback({ text: `${SLOT_LABELS[slotId]}에 저장했습니다.`, tone: 'ok' });
      setTick((n) => n + 1);
    } else {
      setFeedback({ text: res.error, tone: 'err' });
    }
  };

  const handleLoad = (slotId: SaveSlotId) => {
    const res = loadFromSlot(slotId, data);
    if (res.ok) {
      onLoadState(res.value.state, `${SLOT_LABELS[slotId]} 불러오기 완료 (${res.value.state.day}일차)`);
      onClose();
    } else {
      setFeedback({ text: res.error, tone: 'err' });
    }
  };

  const handleDelete = (slotId: SaveSlotId) => {
    deleteSlot(slotId);
    setFeedback({ text: `${SLOT_LABELS[slotId]}을(를) 삭제했습니다.`, tone: 'ok' });
    setTick((n) => n + 1);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseSaveJson(text, data);
      if (parsed.ok) {
        onLoadState(parsed.value.state, `세이브 파일 불러오기 완료 (${parsed.value.state.day}일차)`);
        onClose();
      } else {
        setFeedback({ text: parsed.error, tone: 'err' });
      }
    } catch {
      setFeedback({ text: '파일을 읽는 중 오류가 발생했습니다.', tone: 'err' });
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="parchment-panel rounded-xl w-full max-w-lg overflow-hidden">
        <div className="px-5 py-3.5 bg-[#142d44] text-[#f5ebd4] border-b border-[#c89f52] flex items-center justify-between">
          <h2 className="font-serif-kr font-bold text-base">항해 일지 저장 · 불러오기</h2>
          <button
            type="button"
            onClick={onClose}
            className="text-xs px-2 py-1 rounded border border-[#c89f52]/50 hover:bg-white/10 cursor-pointer"
          >
            닫기
          </button>
        </div>

        <div className="p-4 flex flex-col gap-3">
          {feedback && (
            <div
              className={`rounded px-3 py-2 text-xs font-semibold border ${
                feedback.tone === 'ok'
                  ? 'bg-[#246b42]/12 border-[#246b42]/30 text-[#1c5434]'
                  : 'bg-[#9b2c2c]/12 border-[#9b2c2c]/30 text-[#7d2222]'
              }`}
            >
              {feedback.text}
            </div>
          )}

          <div className="flex flex-col gap-2">
            {slots.map((slot) => (
              <div
                key={slot.slotId}
                className="parchment-card rounded-lg px-3.5 py-2.5 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[#281e12]">
                    {SLOT_LABELS[slot.slotId]}
                  </div>
                  {slot.summary ? (
                    <div className="text-[11px] text-[#5d4b33] tabular-nums truncate">
                      {slot.summary.day}일차 · {slot.summary.ducats.toLocaleString()} 두카트 ·{' '}
                      {slot.summary.shipName} · {slot.summary.locationLabel}
                    </div>
                  ) : slot.error ? (
                    <div className="text-[11px] text-[#9b2c2c] truncate">손상됨: {slot.error}</div>
                  ) : (
                    <div className="text-[11px] text-[#7c6a50]">비어 있음</div>
                  )}
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {slot.slotId !== 'auto' && (
                    <button
                      type="button"
                      onClick={() => handleSave(slot.slotId)}
                      className="navy-btn px-2.5 py-1 rounded text-[11px] font-bold cursor-pointer"
                    >
                      저장
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={!slot.summary}
                    onClick={() => handleLoad(slot.slotId)}
                    className="brass-btn px-2.5 py-1 rounded text-[11px] font-bold cursor-pointer"
                  >
                    불러오기
                  </button>
                  {(slot.summary || slot.error) && (
                    <button
                      type="button"
                      onClick={() => handleDelete(slot.slotId)}
                      className="px-2 py-1 rounded text-[11px] font-semibold text-[#7d2222] hover:bg-[#9b2c2c]/10 cursor-pointer"
                    >
                      삭제
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          <div className="pt-2 border-t border-[#8a6d3b]/30 flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] text-[#5d4b33]">JSON 파일 내보내기 / 가져오기 (스키마 v1)</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  triggerJsonExport(state);
                  setFeedback({ text: 'JSON 세이브 파일을 내보냈습니다.', tone: 'ok' });
                }}
                className="navy-btn px-3 py-1.5 rounded text-xs font-bold cursor-pointer"
              >
                파일 내보내기
              </button>
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="brass-btn px-3 py-1.5 rounded text-xs font-bold cursor-pointer"
              >
                파일 가져오기
              </button>
              <input
                ref={fileRef}
                type="file"
                accept="application/json,.json"
                onChange={(e) => void handleImportFile(e)}
                className="hidden"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
