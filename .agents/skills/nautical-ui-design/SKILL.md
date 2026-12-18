---
name: nautical-ui-design
description: Design or review data-dense overlay UI under src/ui/ (trade post, shipyard, tavern, governor, diplomacy, HUD, news ticker, save/load) for low cognitive load, proven genre patterns, classical nautical styling, and free-asset unity.
---

# Nautical UI Design

UI/UX 및 애셋 정본은 [ui-and-assets.md](../../../docs/engineering/ui-and-assets.md)다. 오버레이 DOM(`src/ui/`) 컴포넌트나 애셋 파이프라인을 만들거나 다듬을 때 적용한다.

## 설계 원칙

- **캔버스/DOM 역할 분리**: 항해·지도·해전 렌더링은 `src/game/`, 데이터 집약적 화면(교역표, 조선소, 주점, 총독부, 외교판, 시세 차트, 세이브/로드)은 `src/ui/`에 둔다.
- **시뮬레이션 수식 금지**: UI는 `src/core/`가 산출한 값과 원인 메타데이터(예: 상승/하락 화살표, 재고 부족, 전쟁/봉쇄)를 읽기 전용으로 표시하고, 사용자 의도를 액션/이벤트로만 전달한다.
- **인지부하 절감**: 한 화면에는 현재 결정에 필요한 핵심 지표(단가, 차익, 적재 여유, 위험도, 잔여 식량/물)를 우선 배치하고, 상세 수치·배경 설명은 툴팁/접기 패널로 분리한다.
- **검증된 장르 패턴**: *대항해시대2*, *Patrician*, *Anno* 등에서 검증된 레이아웃(항구 시설 빠른 탭, 비교 가능한 교역 테이블, 시세 추이 미니 차트, 하단 뉴스 티커)을 따른다.

## 애셋·테마 체크

- 양피지·짙은 남색·금색·나침반 모티프는 CSS 테마 토큰으로 통일한다.
- 신규 스프라이트·타일은 기존 픽셀 규격(`16x16` 또는 `32x32` 중 프로젝트 고정 규격)과 일치시킨다.
- 인물 초상화에는 공통 필터(세피아, 테두리, 제한 팔레트)를 적용한다.
- 외부 그래픽/오디오를 추가할 때 라이선스(CC0/CC-BY 등)와 출처를 크레딧 목록에 기록한다.

## 완료 확인

- 사용자가 첫눈에 **무엇이 바뀌었고 왜 바뀌었으며 지금 어떤 행동을 할 수 있는지** 파악 가능한가?
- 숫자·표 정렬, 대비, 키보드/마우스 조작 일관성, 반응형 여백이 단정한가?
