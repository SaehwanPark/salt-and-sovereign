# Changelog

소금과 소버린(Salt and Sovereign)의 변경 이력이다. 버전 규칙(`a.b.c`)은 [docs/engineering/workflow-and-versioning.md](docs/engineering/workflow-and-versioning.md)를 따른다.

## [0.6.0] — 2026-12-18

### Added
- **Phase 4: 5대양 확장 및 신규 콘텐츠 (`src/data/`, `src/game/mapTexture.ts`)**:
  - 월드 맵을 지중해(1920×960)에서 **5대양(2960×1560)**: 지중해·이베리아, 대서양(아조레스·마데이라), 카리브해(아바나·포트로열 무법항·산토도밍고), 서아프리카·희망봉(카보베르데·엘미나·케이프타운 자유항), 인도양·아라비아해(잔지바르·호르무즈·고아·캘리컷 자유항) 총 **22개 항구**(경유지 79노드·114엣지)로 확장. 수에즈 지협을 육지로 막아 희망봉 우회 원양 항로를 구현.
  - 신규 특산물 4종(`설탕·사금·커피·홍차`, 총 12종), 신규 선박 2종(`프리깃` 티어4 · `동인도 무역선` 티어6, 총 7종), 신규 실존 역사 항해사 2인(`바르톨로메우 디아스`, `헨리 모건`, 총 10인) 추가.
  - 해도 텍스처에 쌍둥이 나침반 로즈, 적도/북회귀선 점선, 확대/축소 하한(`0.42..2.0`) 적용.
- **세력 간 항구 점령(지배권 변동) · 공성 지원 · 봉쇄 돌파 (`src/core/diplomacy/`)**:
  - `diplomacy.portOwners` 동적 지배권 맵 및 `getPortOwnerId` 도입 — 모든 코어/UI/지도/플레이테스트 어댑터가 실시간 지배권 변동(문장 색상, 관세, 사면 조건, 툴팁)을 반영.
  - 거시 Utility AI에 `capture`(봉쇄 중인 교전국 항구 점령) 액션 추가(자유항·무법항 및 세력 마지막 거점 항구는 보호해 소프트락·세력 멸망 방지).
  - 플레이어 개입 액션 `runBlockade`(속도·풍향·항해사 보정 기반 봉쇄 돌파/해제 및 보상) 및 `assistPortSiege`(공성 지원으로 즉시 지배권 전환) 추가 및 `DiplomacyTab` UI 연동.
- **네임드 라이벌 함대 & 전설적 해적 토벌 의뢰 (`src/core/world/quests.ts`, `npcFleets.ts`)**:
  - `rival` NPC 함대 종 신설(알폰소 알부케르케·엘 알콘·세레나 발렌티·카시므 파샤) 및 카리브해(`검은 수염 티치`)·인도양(`칸호지 앙그리아`) 전설 해적 추가.
  - 동적 현상금/토벌 의뢰 게시판(`refreshQuests`, `acceptHuntQuest`, `abandonHuntQuest`, `resolveQuestOnFleetDefeated`) 신설: 최대 3건 동시 추적, 격침/나포 시 보상·평판 자동 정산, `TavernTab` 의뢰 게시판 및 지도 추적(`◎`) 라벨·보라색 라이벌 스프라이트/미니맵 마커 연동.
- **온보딩 입문 가이드 & 목표 확장 (`src/ui/hud/TutorialChecklist.tsx`, `TitleOverlay.tsx`, `LedgerTab.tsx`)**:
  - 접기·닫기(`localStorage` 영속) 가능한 비간섭 `입문 가이드` 체크리스트 추가(특산물 매입·타 항구 입항·차익 실현·항해사/의뢰·선박 승급, 항구 정박 시 해당 탭 빠른 이동 버튼 제공).
  - 시작 항구 선택지에 `아바나`·`캘리컷` 추가, 장부 도감을 5대양 22항구 및 `동인도 무역선` 최종 목표로 확장.
- **세이브 스키마 v4 (`src/core/save/schema.ts`)**:
  - `SCHEMA_VERSION`을 `4`로 상향하고 v1·v2·v3 세이브의 지중해 좌표를 `+780px` 자동 변환하며 `portOwners`, `quests`, `nextQuestId`, `portsCaptured`, `blockadesBroken`, `questsCompleted`를 무손실 백필.

### Changed
- **항로 탐색 성능 최적화 (`src/core/geometry.ts`, `src/core/world/navigation.ts`)**:
  - 폴리곤 AABB 바운딩 박스 `WeakMap` 캐싱 및 `collectConnectorEdges` 최근접 정렬/조기 종료 적용으로 전역 462개 항구 쌍 검증 시간을 **~166s → ~4.8s(약 35배)**로 단축.
- *(보류)* 제안서 Phase 4 항목 중 모바일/태블릿 반응형 대응은 사용자 요청에 따라 추후 작업으로 보류.

### Verified
- `npm run typecheck`, `npm run lint` (0 errors, 0 warnings), `npm run test` (**65/65**, 462개 전역 항구 쌍 A* 경로 + 17개 대양 횡단 실항해 + 점령/공성/봉쇄 돌파 + 라이벌/토벌 의뢰 계약 포함), `npm run build`, `npm run mcp:build` 통과.
- PR #13(`feat/phase4-world-expansion`), PR #14(`feat/phase4-port-capture-and-siege`), PR #15(`feat/phase4-rivals-and-bounty-quests`) 병합 완료.

## [0.5.1] — 2026-12-18

### Added
- **Phase 2·3 대응 자율 플레이테스트 하네스 확장 (`src/playtest/`)**:
  - `views.ts` 신설 및 `PlaytestSession`·`mcpHandlers.ts` 확장: 계절, 월드 이벤트, 주점 소문/항해사 고용·해임, 선실 개조, 외교(사략 면허·위장 깃발·사면·항로 위험도·거시 AI 로그), NPC 조우 및 턴제 해전 액션/결산까지 MCP 도구 18종으로 전면 개방.
  - `playtest_observe`·`estimateNetWorth`가 계절/이벤트/항해사/관세 반영 실가격(`getQuoteContextForState`)을 보고하도록 수정하고 `restAtPort(state, data)`가 이벤트/거시 AI를 함께 진행하도록 동기화.
  - MCP 도구 설명의 오타(`glassware/spice` → `glass/spices`, `v1` → `v3`) 수정.

### Changed
- **AI 플레이-개선 루프 2라운드 기반 코어·밸런스·UX 퀄리티업**:
  - **거시 전략 AI(`src/core/diplomacy/macroAi.ts`) 리밸런스**: `pirate_hunt`가 195사이클 중 177회(91%) 독점하며 전쟁·동맹이 0건이던 문제를 수정. 반복 토벌 패널티, 외교 점수 드리프트, 동맹·전쟁 효용 균형, 봉쇄 항구 분산, 실제 해적 함대 압박/소탕 효과, 한국어 조사(`josa`) 처리를 적용(전쟁 41 · 평화 36 · 해적 토벌 38 · 사략 28 · 봉쇄 22 · 동맹 20, 사략→해적 전향 33척, Day 200 평균 활성 전쟁 2.0개).
  - **고속선 항해 선회(`src/core/world/sailing.ts`)**: 브리간틴 등 고속선이 역으로 느리게 선회해 지브롤터/세비야 연안을 긁던 문제를 수정해 고속선(+바스코 다 가마) 90항로 충돌을 `26/90 항로·59회 → 3/90 항로·3회 (-95%)`로 감소.
  - **해전·나포 페이싱(`src/core/combat/navalBattle.ts`, `src/ui/modals/BattleModal.tsx`)**: 내구도 35% 이하 또는 선원 5명 이하 상선 항복 나포 추가, 적 함선 선회 AI 개선, `keep_ship` 시 소형 나포선 화물 초과분 자동 현금 정산(화물 불변식 보장), 나포선 제원 표시 및 순풍 효과 문구(`+12% 명중 → +12% 피해`) 수정.
  - **경제·휴식·구조·조우 안전장치**: `findBestLedgerRoutes`가 장부에 기록된 계절·이벤트·봉쇄 승수를 보존해 수익을 추정하도록 보정, `restAtPort` 신규 월드 이벤트 로그 기록, 긴급 구조 시 비적대 항구 우선 예인, 항구 출구 안전 반경(`DOCK_RADIUS + 46`) 및 `NPC_COOLDOWN_DAYS: 4 → 6` 조정.

### Fixed
- **위장 깃발 오탐 버그 수정(`src/core/diplomacy/factions.ts`, `WorldMapScene.ts`, `session.ts`)**: 중립/동국 해군 앞에서도 위장 깃발이 발각돼 현상금이 부과되던 문제(`12/20회 → 0/20회`)를 수정하고 발각 이력을 `recentLog`에 기록.
- **UI/시각 결함 수정**: Tailwind v4 `--font-sans`에 `Noto Sans KR`을 명시해 상단 계절 배지(`봄`) 깨짐(`□`) 해결, `PLAYTEST` 배지·토스트 위치 조정으로 `출항하기` 버튼 및 표 주석 겹침 해소, `TitleOverlay`·`HelpCreditsModal`·`ShipyardTab`의 구버전 `Phase 1 MVP` 문구 정리.

### Verified
- `npm run typecheck`, `npm run lint` (0 errors, 0 warnings), `npm run test` (**58/58**, 나포 화물 초과 정산·상선 항복·위장 깃발 동국 면역·거시 AI 다양성 계약 테스트 포함), `npm run build`, `npm run mcp:build` 통과.
- 헤드리스 Chromium E2E 2라운드(`?playtest=1&mode=inspector&port=lisbon&seed=2026`): 콘솔/런타임 에러 0건, 타이틀·교역소(`DAY 1 [봄]`)·조선소·주점·장부·외교·중간 항해 스크린샷 검수 완료.

## [0.5.0] — 2026-12-18

### Added
- **Phase 3: 세력 데이터 · 외교 코어 · 거시 Utility AI (`src/data/factions.json`, `src/core/diplomacy/`)**:
  - 지중해 메이저 세력 6곳(`포르투갈·에스파냐·프랑스·제노바·베네치아·이집트`) 및 비메이저 2곳(`자유무역 도시·바르바리 무법단`) 데이터와 항구 관할(`factionId`, `isFreePort`, `isOutlawPort`) 매핑 추가. `validateStaticGameData`에서 최소 1곳 이상의 자유항/무법항 존재 불변식을 강제.
  - 순수 외교 규칙(`factions.ts`): 세력 간 관계(`war | peace | alliance`), 플레이어 평판(`-100..+100`)·현상금·등급(`적대/중립/우호/동맹`), 동맹/우호 관세 및 건조 할인(동일 항구 즉시 차익 방지 불변식 유지), **사략 면허(계약/반납/배신 박탈)**, **위장 깃발(적대 항구 밀수 입항 및 해군 순찰선 발각 판정)**, **무법항(`튀니스`)·자유항(`라구사`) 입항 및 사면·뇌물(Soft-lock 방지 3장치)**, 항로·항구 위험도 산출(`computePortRisk`).
  - 2계층 거시 전략 AI(`macroAi.ts`): 매 5일 주기로 국고·해군력·영지 수·외교 점수를 평가해 전쟁 선포·종전·사략함대 발급·항구 봉쇄·해적 토벌·동맹을 결정론적으로 결정. **종전 시 실직한 NPC 사략함대가 해적으로 자동 전향**하는 창발적 규칙 포함.
- **해군/사략/해적 피아식별(IFF) & 전쟁·봉쇄 경제 연동 (`src/core/world/npcFleets.ts`, `combat/navalBattle.ts`, `economy/`)**:
  - 필드 NPC 함대를 `merchant | navy | privateer | pirate | named_pirate` 5종(초기 17척)으로 확장하고 모든 함대에 `factionId` 부여. 사략함대는 고용국과 전쟁 중인 국가의 선박만 합법 표적으로 선택.
  - 조우 시 교전 외교 파장(해적 토벌 시 전 메이저 평판 상승, 합법 사략 시 고용국 평판 상승, 불법 공격 시 즉각 적대·현상금 부과) 미리보기 및 전투 결산 반영.
  - `war`·`blockade` 월드 이벤트가 항구 시세와 항로 위험도에 즉시 반영(초기 에스파냐·프랑스 전쟁 징발 포함).
- **총독부 · 외교 UI & 지도 시각화 (`src/ui/port/DiplomacyTab.tsx`, `src/ui/modals/DiplomacyModal.tsx`, `src/game/WorldMapScene.ts`)**:
  - 항구 `[6] 총독부 · 외교` 탭 신설: 항구 관할/관세/위험도 배너, 위장 깃발 전환 바, 6개 메이저 세력 외교 카드(사략 면허·사면/뇌물), 6×6 세력 관계표, 최근 거시 AI 동향 로그.
  - 항해 중 상단 HUD `외교` 모달 버튼 및 `위장` 배지, 교역소 관세 배지, 조선소 외교 건조 할인 표시, 장부 위험도/무법항/자유항/봉쇄 배지 추가.
  - 해도 내 해군/사략선 절차적 스프라이트, 세력색 항구 링, `[봉쇄]`/`[무법]`/`[적대]` 라벨, 미니맵 접촉 색상, 모노그램 문장(`PT·ES·FR·GN·VN·EG·FA·PX`) 적용.
- **세이브 스키마 v3 (`src/core/save/schema.ts`)**:
  - `SCHEMA_VERSION`을 `3`으로 올리고 기존 `v1` 및 `v2` 세이브를 무손실 변환(`diplomacy`, 함대 `factionId`, `war`/`blockade` 이벤트, `privateersConverted`/`bountyPaid` 통계 백필)하는 마이그레이션 추가.

### Verified
- `npm run typecheck`, `npm run lint` (0 errors, 0 warnings), `npm run test` (**56/56**, 신규 Phase 3 외교·IFF·AI·전향·소프트락 방지·v3 마이그레이션 계약 테스트 8건 + 90/90 항구 쌍 실항해 계약 포함), `npm run build`, `npm run mcp:build` 통과.
- 헤드리스 Chromium E2E(`?playtest=1&mode=inspector&port=tunis&seed=2026`) 및 스크린샷 검수 통과: 콘솔·런타임 에러 0건, 초기 함대 17척, 외교 탭 6×6 관계표 및 모노그램 문장 렌더링, 위장 깃발 HUD 배지, 장부 위험도·관세 표시, 출항 후 4x 항해 및 해상 외교 모달 동작 확인.
- PR #9(`feat/phase3-factions-diplomacy-core`), PR #10(`feat/phase3-diplomacy-ui-and-map`) 병합 완료.

## [0.4.0] — 2026-12-18

### Added
- **Phase 2: 동적 경제 (4계절 · 자연재해/호재 이벤트 · 주점 소문 · 시세 상세 차트)**:
  - `src/core/economy/season.ts` & `events.ts`: 4계절(`봄/여름/가을/겨울`, 30일 주기) 생산/수요 계수와 가뭄·해상 태풍·역병 유행·대풍년·대교역 축제 이벤트를 결정론적으로 생성·만료하고 `P_base × M_stock × M_season × M_event` 수식과 클램프 불변식 적용.
  - `src/ui/modals/PriceChartModal.tsx`: 교역소 스파크라인 클릭 시 매입·매각·기준가 추이 그래프와 재고/계절/이벤트 계수 분해 표시.
  - `src/ui/hud/VoyageHud.tsx`: 상단 계절 배지 및 하단 활성 월드 이벤트 뉴스 티커 추가.
- **항해사 고용 및 선실 개조 (`src/data/officers.json`, `src/core/fleet/officers.ts`, `cabins.ts`)**:
  - 실존 역사 인물(바스코 다 가마, 프랜시스 드레이크, 이븐 바투타, 정화) 및 가상 인물 4인 등 총 8인의 항해사 데이터 추가, 통일된 세피아 SVG 초상화 메달리온 프레임 적용.
  - 최대 3인 승선 패시브 보너스(항속·풍향·보급 절감·교역 할인/할증·포격·백병전·도주) 연동(동일 항구 즉시 차익 방지 불변식 유지).
  - `src/ui/port/TavernTab.tsx`: 주점 탭 신설(1~5 단축키 재배치) — 소문 게시판(바로 출항/표시), 승선 현황, 구직 항해사 고용/해임.
  - `src/ui/port/ShipyardTab.tsx`: 총 슬롯 불변식을 지키는 선실 개조(화물칸 ↔ 포갑판 ↔ 선원실) UI 및 화물/선원 초과 검증 추가.
- **필드 NPC 함대 & 턴제 전술 해전 (`src/core/world/npcFleets.ts`, `src/core/combat/navalBattle.ts`)**:
  - 해상 경유지 그래프 기반 상선·해적·네임드 해적 두목(바르바로사, 드라구트, 무라트 레이스) 추상 이동, 시야 반경 내 실체화, 미니맵 접촉 표시, 자동 리스폰 및 조우 쿨다운.
  - 순수 9×7 사각 그리드 턴제 해전 상태 머신(`player_turn | victory_sunk | victory_captured | fled | defeated`): 순풍 보너스 이동/명중, 좌·우현 일제사격 아크, 접현 백병전, 방어·응급수리, 도주 확률, 적 전술 AI, 격침 전리품 인양 및 나포 선박 **기함 편입 vs 즉시 경매 매각** 선택, 패배 시 인근 항구 안전 예인(Soft-lock 방지).
  - `src/game/mapTexture.ts` / `WorldMapScene.ts`: NPC 스프라이트 3종 절차적 텍스처 및 클릭/근접 조우 연동.
  - `src/ui/modals/EncounterModal.tsx`, `BattleModal.tsx`, `src/audio/soundEngine.ts`(`cannon`, `clash`, `fanfare` SFX) 추가.
- **세이브 스키마 v2 (`src/core/save/schema.ts`)**:
  - `SCHEMA_VERSION`을 `2`로 올리고 기존 `schemaVersion: 1` 세이브를 무손실 변환하는 마이그레이션(`cabins`, `worldEvents`, `rumors`, `hiredOfficerIds`, `tavernOffersByPort`, `npcFleets`, 전투 통계 기본값) 추가.

### Verified
- `npm run typecheck`, `npm run lint` (0 errors, 0 warnings), `npm run test` (**48/48**, 신규 Phase 2 경제/항해사/선실/NPC/해전 계약 테스트 12건 + 90/90 항구 쌍 실항해 계약 포함), `npm run build`, `npm run mcp:build` 통과.
- 헤드리스 Chromium E2E(`?playtest=1`) 및 MCP stdio 스모크 통과: 콘솔·런타임 에러 0건, 계절 배지(`봄`), 시세 상세 차트 모달, 선실 개조 적용, 주점 소문, 항해사 고용, 출항 및 NPC 함대 11척 확인.
- PR #6(`feat/phase2-dynamic-economy-and-officers`), PR #7(`feat/phase2-npc-fleets-and-combat`) 병합 완료.

## [0.3.0] — 2026-12-18

### Added
- **지역 확장 사전 기반(`src/data/regions.json`, `src/core/data/validateData.ts`, `docs/engineering/regional-expansion-guide.md`)**:
  - 해역 정의(`RegionDef`, 해역/지명 라벨, 기본 풍향, 경계) 및 항구 `labelPlacement` 데이터화를 도입해 `mapTexture.ts`와 `WorldMapScene.ts`의 지중해 하드코딩 분기를 제거.
  - `validateStaticGameData`에 `regionId` 참조 무결성 및 모든 해상 경유지 엣지의 `SHIP_COLLISION_RADIUS` 통과 가능성 검증 추가.
  - `src/core/save/schema.ts`에 신규 항구·품목 추가 시 기존 `schemaVersion: 1` 세이브를 자동 백필하는 추가형 하위 호환 로직 도입.
  - `computeUnitPrices`에 선택적 계절·이벤트 승수(`PriceModifiers`) 확장 슬롯 반영 (`P_base × M_stock × M_season × M_event`).
- **4x 쾌속 항해 배속 및 UI/UX 인지성 강화 (`src/ui/`, `src/core/world/sailing.ts`)**:
  - 장거리 순항 시 대기 피로를 줄이는 `4x` 속도 버튼 추가, `Esc` 키로 항구창을 닫고 해도 미리보기 지원.
  - 교역소 행별 장부 최고 수익처 인라인 힌트 및 대량 매입 할증(`+X%`) 경고, 조선소 `풍향 대응`·`보급 계수` 비교 수치 표시, 항구 도감 내 `갤리온 조선소` 배지 및 14일 이상 오래된 장부 기록 경고 추가.
  - `LedgerTab`의 갤리온 목표 진행률을 현금 기준에서 **순자산(현금+화물+기함 보상가)** 기준으로 통일하고, `SuppliesTab`에서 사기 100% 상태에서도 시세 회복·바람 대기용 하루 휴식을 허용(`restAtPort` 코어 계약과 일치).

### Changed
- **AI 자율 플레이테스트 3라운드 기반 항해·경제·페이싱 리밸런스**:
  - **공용 경유지 유도 헬퍼(`advanceRouteGuidance`)**: `WorldMapScene`과 `PlaytestSession`의 중복 항로 추적 로직을 `src/core/world/navigation.ts` 단일 정본으로 통합하고, 선호 여백(`NAV_CLEARANCE_RADIUS = 9px`) 스무딩 및 `LINE_SAMPLE_SPACING = 4`로 정밀도 향상.
  - **경제·대량 슬리피지 개선(`src/core/economy/market.ts`, `src/data/ports.json`)**: `STOCK_ELASTICITY`를 `0.38 → 0.25`로 완화하고 `findBestLedgerRoutes`가 실제 대량 매매 슬리피지를 반영해 `estimatedTotalProfit`, `profitPer100px`, `staleDays`를 계산하도록 개선(역마진 왕복 오안내 제거). 4개 시작 항구(리스본·제노바·베네치아·알렉산드리아) 모두 인접 첫 특산물 교역이 흑자(+13%~+45%)가 되도록 조정.
  - **역풍 최소 효율 및 선회 감속(`src/core/world/sailing.ts`)**: 최소 역풍 효율을 `0.38 → 0.56`으로 완화하고 급선회 감속(`turnFactor`) 및 해안 접선 탈출 슬라이드를 추가.

### Fixed
- **마르세유 → 베네치아/라구사/알렉산드리아 항해 고착(stuck) 결함 수정 (`src/data/waypoints.json`)**: 튀니스 서안 곶(`sea_sardinia_s` → `sea_tunis_n` → `wp_tunis`), 지브롤터 해협, 시칠리아 남단 경유지를 외해로 보정해 90개 전체 항구 쌍 A* 자동 항해 도착률을 `87/90 → 90/90`(충돌 196 → 4건, -98%)으로 개선.
- **장부 출항 시 경로 검증 순서 수정 (`src/App.tsx`)**: `handleSailToPortFromLedger`가 `setSail` 전에 `planSeaRoute`로 항로를 먼저 검증해 경로 불가 시 정박 상태를 유지하도록 수정.
- **플레이테스트 매입 수량 오류 메시지 개선 (`src/playtest/session.ts`)**: `quantity <= 0` 명시 입력과 자금/화물 부족으로 인한 매입 가능 수량 0을 구분해 보고.

### Verified
- `npm run typecheck`, `npm run lint` (0 errors, 0 warnings), `npm run test` (**36/36**, 90/90 항구 쌍 실항해 계약 포함), `npm run mcp:build`, `npm run build` 통과.
- AI 자율 플레이테스트 3라운드(`player`·`inspector`): 리스본→세비야 첫 항해 `-106 → +232(+16%)`, 제노바→마르세유 `-75 → +161(+13%)`, 갤리온 진수 달성(`Day 153`, 순익 `228/일`, 구조 `0회`, 충돌 `4건`, 10/10 항구).
- 헤드리스 Chromium `?playtest=1` 실구동 검증: 콘솔·런타임 에러 0건, 4개 항구 탭·순자산 목표·풍향 대응/보급 계수·4x 배속 자동 항해 확인.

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
