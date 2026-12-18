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
              <li>• <strong>바다·항구·미니맵 클릭</strong>: 해안선과 섬을 우회하는 해상 항로를 자동 계산해 항해합니다. 항구를 찍으면 도착 즉시 입항합니다.</li>
              <li>• <strong>마우스 드래그</strong>: 5대양(지중해·대서양·카리브해·서아프리카·인도양) 해도를 자유롭게 이동해 먼 항구를 선택할 수 있습니다. (<strong>내 배로</strong> 버튼으로 복귀)</li>
              <li>• <strong>마우스 휠 / 우측 하단 + − 버튼</strong>: 지도 확대 및 축소</li>
              <li>• <strong>상단 항로 배지 취소 ×</strong>: 자동 항해 취소 · <strong>정지/1x/2x/4x</strong>: 항해 속도 조절</li>
              <li>• <strong>항구 내 조작</strong>: 교역소·조선소(선실 개조)·보급·주점(소문/항해사 고용/<strong>토벌·라이벌 의뢰</strong>)·장부·총독부(외교/사략/위장 깃발/사면/<strong>봉쇄 돌파·공성 지원</strong>) 기능을 마우스만으로 조작할 수 있습니다.</li>
              <li>• <strong>시세 추이 상세</strong>: 교역소의 스파크라인 그래프를 클릭하면 계절·이벤트 승수 분해와 상세 차트가 열립니다.</li>
              <li>• <strong>NPC 함대 · 해전 · 외교</strong>: 상선/해군/사략선/해적/네임드 라이벌을 클릭하거나 근접하면 조우 창에서 외교 파장을 미리 확인할 수 있습니다. 모든 세력과 적대여도 <strong>튀니스·포트로열(무법항) 및 라구사·케이프타운·캘리컷(자유항)</strong> 입항, <strong>사면/뇌물</strong>, <strong>위장 깃발</strong>로 언제든 복구 가능합니다.</li>
              <li>• <strong>선택적 단축키</strong>: WASD/방향키(수동 조타), Space/E(입항), Esc(항구창 닫고 지도 보기), 1~6(항구 탭), M(음소거)</li>
            </ul>
          </div>

          <div className="parchment-card rounded-lg p-3">
            <h3 className="font-bold text-sm mb-1.5">항해 · 성장 팁</h3>
            <p className="text-[#463621]">
              카리브해(설탕), 서아프리카 엘미나(사금), 인도양 고아·캘리컷(향신료·홍차·비단)을 잇는 대양 무역이 가장 큰 수익을 안겨줍니다.
              희망봉의 <strong>케이프타운</strong>과 대서양 <strong>아조레스·마데이라</strong>를 중간 보급항으로 활용하며, 전설적 해적·라이벌 토벌 의뢰와 공성 지원을 거쳐 궁극의 <strong>동인도 무역선</strong>에 도전하세요!
            </p>
          </div>

          <div className="parchment-card rounded-lg p-3">
            <h3 className="font-bold text-sm mb-1">애셋 & 크레딧</h3>
            <ul className="space-y-0.5 text-[11px] text-[#5d4b33]">
              <li>• 해도 · 선박 스프라이트 · 아이콘: 인라인 SVG 및 HTML5 Canvas 절차적 생성 (자체 제작, 라이선스 제한 없음)</li>
              <li>• 환경음 · 효과음: Web Audio API 실시간 합성 (파도, 돛, 입항 종, 금화, 수리, 포격, 백병전, 팡파르)</li>
              <li>• 서체: Cinzel, Noto Serif KR, Noto Sans KR (Google Fonts / SIL OFL)</li>
              <li>• 엔진: Phaser 3, React, Tailwind CSS, TypeScript, Vite</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
