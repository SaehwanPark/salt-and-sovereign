import { useState } from 'react';
import { WORLD_CONSTANTS } from '../../core/index.ts';
import type { PortId, StaticGameData } from '../../core/index.ts';
import { AnchorIcon, CompassIcon } from '../components/Icons.tsx';

interface TitleOverlayProps {
  readonly data: StaticGameData;
  readonly hasSave: boolean;
  readonly onNewGame: (startPortId: PortId) => void;
  readonly onContinue: () => void;
}

const START_CHOICES: readonly PortId[] = [
  'lisbon' as PortId,
  'genoa' as PortId,
  'venice' as PortId,
  'alexandria' as PortId,
  'havana' as PortId,
  'calicut' as PortId,
];

export function TitleOverlay({ data, hasSave, onNewGame, onContinue }: TitleOverlayProps) {
  const [selectedPort, setSelectedPort] = useState<PortId>('lisbon' as PortId);

  return (
    <div className="fixed inset-0 z-50 bg-gradient-to-b from-[#07131f]/65 via-[#07131f]/40 to-[#07131f]/75 flex items-center justify-center p-4">
      <div className="nautical-hud rounded-2xl max-w-lg w-full p-7 text-center border-2 border-[#c89f52]/80">
        <div className="inline-flex items-center justify-center w-14 h-14 rounded-full bg-[#c89f52]/18 border border-[#e9c46a]/65 text-[#e9c46a] mb-3">
          <CompassIcon className="w-8 h-8" />
        </div>

        <p className="font-display text-xs tracking-[0.26em] text-[#e9c46a]/90 uppercase">
          Salt and Sovereign
        </p>
        <h1 className="font-serif-kr font-bold text-3xl sm:text-4xl text-[#f7ecd3] mt-1 tracking-tight">
          소금과 소버린
        </h1>
        <p className="text-xs sm:text-sm text-[#cbdbe5] mt-2.5 leading-relaxed">
          지중해·대서양·카리브해·서아프리카·인도양 22개 항구를 항해하며
          <br className="hidden sm:block" /> 교역·해전·외교·공성으로 기함 <strong className="text-[#ffe295]">갤리온</strong>과 <strong className="text-[#ffe295]">동인도 무역선</strong>을 진수하세요.
        </p>

        {/* Starting port selection */}
        <div className="mt-6 text-left">
          <div className="text-[11px] font-bold text-[#e9c46a]/90 mb-2 flex items-center gap-1.5">
            <AnchorIcon className="w-3.5 h-3.5" />
            출항 항구 선택
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {START_CHOICES.map((pid) => {
              const port = data.portsById.get(pid);
              if (!port) return null;
              const active = selectedPort === pid;
              return (
                <button
                  key={pid}
                  type="button"
                  onClick={() => setSelectedPort(pid)}
                  className={`px-2 py-2 rounded-lg text-xs font-bold cursor-pointer border transition ${
                    active
                      ? 'bg-[#e9c46a] text-[#1b1207] border-[#fff0be]'
                      : 'bg-[#12283d]/85 text-[#dce6ed] border-[#c89f52]/35 hover:border-[#e9c46a]/70'
                  }`}
                >
                  <div>{port.name}</div>
                  <div className={`text-[9px] font-normal ${active ? 'text-[#422f11]' : 'text-[#9ab3c4]'}`}>
                    {port.culture}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-6 flex flex-col sm:flex-row gap-2.5">
          {hasSave && (
            <button
              type="button"
              onClick={onContinue}
              className="navy-btn flex-1 py-3 rounded-lg text-sm font-bold cursor-pointer"
            >
              최근 항해 이어하기
            </button>
          )}
          <button
            type="button"
            onClick={() => onNewGame(selectedPort)}
            className="brass-btn flex-1 py-3 rounded-lg text-sm font-bold cursor-pointer"
          >
            새 항해 시작
          </button>
        </div>

        <p className="text-[10px] text-[#8fa9ba] mt-5">
          v{WORLD_CONSTANTS.APP_VERSION} · 5대양 샌드박스 (22항구 · 12교역품 · 7선박 · 10항해사 · 점령/공성 · 토벌 의뢰)
        </p>
      </div>
    </div>
  );
}
