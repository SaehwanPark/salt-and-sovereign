# Changelog

소금과 소버린(Salt and Sovereign)의 변경 이력이다. 버전 규칙(`a.b.c`)은 [docs/engineering/workflow-and-versioning.md](docs/engineering/workflow-and-versioning.md)를 따른다.

## [0.2.1] — 2026-12-18

### Added
- **AI 자율 플레이테스트 하네스 & MCP 서버 (`src/playtest/`, `scripts/`)**:
  - `PlaytestSession`: `src/core/` 순수 시뮬레이션을 감싸 `player`(실제 플레이어 fog-of-war) 및 `inspector`(QA 전 항구 시세·내부 진단) 모드를 지원하는 결정론적 세션 컨트롤러, 텔레메트리(순익/일, 풍속 효율, 실패 행동 코드, 긴급 구조, 방문 순서, 두카트 궤적), 카테고리별 테스터 감상 노트(`playtest_record_note`), 리포트 생성기(`playtest_get_report`).
  - **MCP stdio 서버 (`scripts/playtest-mcp.mjs`, `src/playtest/mcpHandlers.ts`)**: 외부 의존성 없이 `esbuild`로 번들되는 JSON-RPC 2.0 MCP 서버(도구 13종: `playtest_new_game`, `playtest_observe`, `playtest_list_ports`, `playtest_trade`, `playtest_shipyard`, `playtest_supplies`, `playtest_sail_to_port`, `playtest_sail_to_point`, `playtest_advance_time`, `playtest_dock`, `playtest_save_roundtrip`, `playtest_record_note`, `playtest_get_report`). 설정 예시 `mcp_config.example.json` 포함.
  - **브라우저 `?playtest=1` 모드 (`src/playtest/browserBridge.ts`, `src/App.tsx`)**: URL 파라미터(`?playtest=1&mode=player|inspector&seed=...&port=...`)로 활성화되는 `window.__SALT_PLAYTEST__` 브리지 및 비간섭 `PLAYTEST` 배지(일반 플레이에는 영향 없음).
  - **플레이테스터 에이전트 스킬 (`.agents/skills/ai-playtester/SKILL.md`)**: 페르소나 기반 자율 플레이 루프, 체감 감상 기록 규약, 객관 지표·주관 감상 분리 리포트 가이드.

## [0.2.0] — 2026-12-18

### Added
- **마우스 포인팅-앤-클릭 전용 항해 UX**:
  - **순수 코어 해상 항로 탐색(`src/core/world/navigation.ts`)**: 직선 시야 우선 검사 후 `waypoints.json` 경유지 그래프 기반 A* 탐색 및 스트링-풀링 스무딩, 해안 인접 오클릭 자동 스냅, 내륙 클릭 차단(`LAND_BLOCKED`), 항구 근접 히트 판정.
  - **Phaser 씬 상호작용 개선(`src/game/WorldMapScene.ts`)**: 멀티 경유지 자동 추적·도착 시 자동 입항, 드래그 카메라 패닝(좌/중/우 드래그 이동 vs 짧은 좌클릭 침로 지정 분리), 항구 호버 툴팁(이름·거리·동작 안내), 바다 호버 프리뷰 링, 점선 항로선·목적지 비콘·클릭 파문·내륙 오클릭 X 표시.
  - **HUD·미니맵·장부 마우스 조작(`src/ui/`, `src/App.tsx`)**: 미니맵 전체(바다·항구) 클릭 자동 항해 및 예정 항로선 표시, 상단 자동 항해 배지(남은 해리·취소 ×), 우측 하단 `내 배로` 복귀 및 `+ / −` 확대/축소 버튼, 항구 오버레이 `지도 보기` 버튼, 항해 장부 `출항 항해` 원클릭 출발.

### Fixed
- **지브롤터 해협 및 도서 주변 협소 통과 구간 수정**: `SHIP_COLLISION_RADIUS`를 `9 → 5`로 조정하고 `sea_ligurian`, `sea_corsica_n`, `sea_sardinia_w` 경유지를 외해로 미세 보정하여 모든 경유지 엣지가 선체 충돌 반경 기준으로 통과 가능하도록 수정(리스본→발렌시아 실항해 계약 테스트로 검증).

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
