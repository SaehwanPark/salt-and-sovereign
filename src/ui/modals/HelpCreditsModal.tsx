interface HelpCreditsModalProps {
  readonly onClose: () => void;
}

export function HelpCreditsModal({ onClose }: HelpCreditsModalProps) {
  return (
    <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="parchment-panel rounded-xl w-full max-w-lg overflow-hidden">
        <div className="px-5 py-3.5 bg-[#142d44] text-[#f5ebd4] border-b border-[#c89f52] flex items-center justify-between">
          <h2 className="font-serif-kr font-bold text-base">조작 가이드 · 크레딧</h2>
          <button
            type="button"
            onClick={onClose}
            className="text-xs px-2 py-1 rounded border border-[#c89f52]/50 hover:bg-white/10 cursor-pointer"
          >
            닫기
          </button>
        </div>

        <div className="p-4 flex flex-col gap-3 text-xs text-[#281e12] leading-relaxed">
          <div className="parchment-card rounded-lg p-3">
            <h3 className="font-bold text-sm mb-1.5">핵심 조작</h3>
            <ul className="space-y-1 text-[#463621]">
              <li>• <strong>WASD / 방향키</strong> 또는 <strong>바다·항구·미니맵 클릭</strong>: 선박 조타 및 침로 설정</li>
              <li>• <strong>Space / E</strong>: 항구 근처 입항 반경 진입 시 입항</li>
              <li>• <strong>마우스 휠 / +/-</strong>: 지중해 해도 확대 및 축소</li>
              <li>• <strong>1~4</strong>: 항구 내 교역소 · 조선소 · 보급 · 장부 빠른 전환</li>
              <li>• <strong>M</strong>: 파도 환경음·효과음 음소거 전환</li>
            </ul>
          </div>

          <div className="parchment-card rounded-lg p-3">
            <h3 className="font-bold text-sm mb-1.5">MVP 성장 팁</h3>
            <p className="text-[#463621]">
              이베리아(소금·포도주·올리브유) → 이탈리아(목재·유리 공예) → 알렉산드리아(비단·향신료)로 이어지는 장거리 교역이 가장 높은 수익을 냅니다.
              순풍을 타고 항해하며 식량·식수를 넉넉히 확보해 <strong>캐랙</strong>과 기함 <strong>갤리온</strong>을 건조하세요!
            </p>
          </div>

          <div className="parchment-card rounded-lg p-3">
            <h3 className="font-bold text-sm mb-1">애셋 & 크레딧</h3>
            <ul className="space-y-0.5 text-[11px] text-[#5d4b33]">
              <li>• 해도 · 선박 스프라이트 · 아이콘: 인라인 SVG 및 HTML5 Canvas 절차적 생성 (자체 제작, 라이선스 제한 없음)</li>
              <li>• 환경음 · 효과음: Web Audio API 실시간 합성 (파도, 돛, 입항 종, 금화, 수리)</li>
              <li>• 서체: Cinzel, Noto Serif KR, Noto Sans KR (Google Fonts / SIL OFL)</li>
              <li>• 엔진: Phaser 3, React, Tailwind CSS, TypeScript, Vite</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
