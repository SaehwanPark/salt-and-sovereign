# Changelog

소금과 소버린(Salt and Sovereign)의 변경 이력이다. 버전 규칙(`a.b.c`)은 [docs/engineering/workflow-and-versioning.md](docs/engineering/workflow-and-versioning.md)를 따른다.

## [0.1.0] — 2026-12-18

### Added
- **Phase 1 MVP (지중해 코어 루프)** 완성:
  - **지중해 월드맵 & 항해(`src/game/`)**: `worldGeometry.json` 정본 기반 포르톨라노 스타일 해도 렌더링, 풍향·돛 효율 기반 항해(WASD/방향키 및 바다·항구·미니맵 클릭 이동), 바람 궤적, 항적 거품, 해안 슬라이딩 충돌, 입항 반경 안내 및 자동 저장, 기함 티어별 선박 스프라이트 5종.
  - **고전 항해도 오버레이 UI(`src/ui/`)**: 타이틀 화면(4개 출항 항구 선택·이어하기), 상단 HUD·풍향 나침반·미니맵·하단 항해 로그, 항구 4탭(교역소: 한계 단가·추이 스파크라인·시세 원인 배지 / 조선소: 선체 수리·보상 판매·5종 비교 / 보급·선원: 식량·식수·고용·휴식 / 항해 장부: 발견된 추천 항로·항구 도감·갤리온 목표), 저장/불러오기 모달(자동+수동 3슬롯+JSON 내보내기/가져오기), 조작 가이드·크레딧 모달.
  - **절차적 사운드(`src/audio/`)**: Web Audio API 기반 파도 환경음 및 금화·입항 종·돛·수리·충돌 효과음(음소거 단축키 `M`).
  - **저장 어댑터(`src/storage/`)**: `localStorage` 자동/수동 슬롯과 파일 Export/Import가 동일한 버전 관리 스키마(`schemaVersion: 1`) 및 런타임 검증 경로 공유.

### Verified
- `npm run typecheck`, `npm run lint`, `npm run test` (18/18 통과), `npm run build` 통과.
- Playwright 헤드리스 Chromium 실구동 검증(타이틀→교역 매입→조선소→보급→장부→항해→저장): 콘솔/HTTP 에러 0건, 지역명 캔버스 글리프·양피지 텍스처·토스트 위치·항구 도감 레이아웃 개선 확인.

## [0.0.1] — 2026-12-18

### Added
- Vite + React + TypeScript(`strict`) + Tailwind CSS v4 + Phaser 3 + Vitest + ESLint 프로젝트 스캐폴딩.
- 지중해·이베리아 반도 정적 데이터(`src/data/`): 항구 10곳, 교역품 8종, 선박 5종, 연결된 해상 경유지 그래프, 해안선 폴리곤 정본.
- 엔진 비의존 순수 시뮬레이션 코어(`src/core/`): 정적 데이터 참조 무결성 검증, 재고 기반 동적 시세·한계 단가·평균 회귀, 풍향/보급/좌초 방지 항해 전이, 조선소/보급/선원/휴식 전이, 버전 관리 세이브 스키마.
- 코어 계약 단위 테스트 18건(`tests/`).

## [0.0.0] — Unreleased

### Notes
- 코드베이스 및 런타임 동작 변경 이전의 초기 기획·에이전트 하네스 구성 단계다.
- 프로젝트 제안서, `AGENTS.md`, 엔지니어링 가이드(`docs/engineering/`), 재사용 에이전트 스킬(`.agents/skills/`)을 구성했다.
