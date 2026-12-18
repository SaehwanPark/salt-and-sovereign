# 소금과 소버린 (Salt and Sovereign)

지중해·대서양·카리브해·서아프리카·인도양 **5대양 22개 항구**를 항해하며 바람을 읽고, 동적 시세 차익·전술 해전·세력 외교·공성·토벌 의뢰를 거쳐 기함 **갤리온**과 궁극의 **동인도 무역선**을 진수하는 브라우저 기반 2D 탑다운 샌드박스 항해 게임입니다.

현재 **Phase 1~4 구현 완료 (`v0.6.0`, 모바일/태블릿 반응형 대응은 보류)** 상태입니다.

- **사용자 매뉴얼 (GitHub Pages)**: [https://saehwanpark.github.io/salt-and-sovereign/](https://saehwanpark.github.io/salt-and-sovereign/)
- **릴리즈**: [v0.6.0](https://github.com/SaehwanPark/salt-and-sovereign/releases/tag/v0.6.0)
- **기획 문서 · 변경 이력**: [docs/project-proposal-20261218.md](docs/project-proposal-20261218.md) · [CHANGELOG.md](CHANGELOG.md)

## 스크린샷 (`v0.6.0`)

![소금과 소버린 5대양 항해 화면](docs/screenshots/voyage-map.png)

| 타이틀 화면 | 동적 교역소 |
| :---: | :---: |
| ![타이틀 화면](docs/screenshots/title.png) | ![교역소 화면](docs/screenshots/port-trade.png) |

| 조선소 · 선실 개조 | 주점 · 항해사 · 토벌 의뢰 |
| :---: | :---: |
| ![조선소 화면](docs/screenshots/port-shipyard.png) | ![주점 화면](docs/screenshots/port-tavern.png) |

| 총독부 · 세력 외교 | 항해 장부 · 22항구 도감 |
| :---: | :---: |
| ![총독부 외교 화면](docs/screenshots/port-diplomacy.png) | ![항해 장부 화면](docs/screenshots/port-ledger.png) |

## 주요 기능 (`v0.6.0`)

- **5대양 항해 & 월드맵 (`src/game/`, `src/core/world/`)**
  - **지중해·이베리아(10)**: 리스본, 세비야, 발렌시아, 마르세유, 제노바, 베네치아, 라구사(자유항), 나폴리, 튀니스(무법항), 알렉산드리아
  - **대서양(2)**: 아조레스, 마데이라
  - **카리브해(3)**: 아바나, 포트로열(무법항), 산토도밍고
  - **서아프리카·희망봉(3)**: 카보베르데, 엘미나, 케이프타운(자유항)
  - **인도양·아라비아해(4)**: 잔지바르, 호르무즈, 고아, 캘리컷(자유항)
  - 수에즈 지협을 육지로 닫아 희망봉 우회 원양 항로를 구현했으며, 경유지 그래프(79노드·114엣지) 기반 A* 자동 항해, 풍향·풍속 돛 효율, 해안 충돌 슬라이딩, 식량·식수·사기 소모 및 긴급 예인 안전장치를 제공합니다.
- **동적 교역소 & 계절·이벤트 경제 (`src/core/economy/`, `src/ui/port/TradeTab.tsx`)**
  - 소금, 곡물, 목재, 올리브유, 포도주, 유리 공예, 비단, 향신료 + **설탕, 사금, 커피, 홍차** 등 **12종** 교역품
  - `P_base × M_stock × M_season × M_event` 수식 기반 4계절(30일 주기)·자연재해·호재·전쟁·봉쇄 시세 변동, 평균 회귀, 대량 매매 슬리피지, 시세 원인 배지·스파크라인 및 상세 차트 모달
- **조선소 · 선실 개조 · 보급 (`src/core/fleet/`, `src/ui/port/`)**
  - 카라벨 → 코그 → 브리간틴 → 캐랙 → **프리깃** → 갤리온 → **동인도 무역선** **7종** 선박
  - 화물칸 ↔ 포갑판 ↔ 선원실 선실 개조, 선체 수리, 식량·식수 보급, 선원 고용·해고, 항구 휴식
- **주점 · 항해사 · 동적 토벌 의뢰 (`src/core/fleet/officers.ts`, `src/core/world/quests.ts`, `src/ui/port/TavernTab.tsx`)**
  - 바스코 다 가마, 프랜시스 드레이크, 이븐 바투타, 정화, **바르톨로메우 디아스**, **헨리 모건** 등 실존·가상 항해사 **10인** (최대 3인 승선 패시브)
  - 주점 소문 게시판 및 전설적 해적(`바르바로사`·`드라구트`·`무라트 레이스`·`검은 수염 티치`·`칸호지 앙그리아`)·네임드 라이벌 함대(`알폰소 알부케르케`·`엘 알콘`·`세레나 발렌티`·`카시므 파샤`) 동적 토벌 의뢰(최대 3건 동시 추적, 격침·나포 시 보상·평판 자동 정산)
- **턴제 전술 해전 & 나포 (`src/core/combat/navalBattle.ts`, `src/ui/modals/BattleModal.tsx`)**
  - 9×7 사각 그리드 턴제 해전, 순풍 보정, 좌·우현 일제사격, 접현 백병전, 방어/도주, 격침 전리품 인양 및 나포 선박 **기함 편입 / 즉시 경매 매각**
- **세력 AI · 외교 · 항구 점령/공성/봉쇄 돌파 (`src/core/diplomacy/`, `src/ui/port/DiplomacyTab.tsx`)**
  - 메이저 6세력(포르투갈·에스파냐·프랑스·제노바·베네치아·이집트) + 자유무역 도시 + 바르바리 무법단
  - 해군·사략함대·해적 피아식별, 거시 Utility AI(전쟁·종전·동맹·사략 면허·봉쇄·**항구 점령**·해적 토벌, 종전 시 실직 사략선 해적 전향)
  - 동적 항구 지배권(`portOwners`), 플레이어 **봉쇄 돌파** 및 **공성 지원** 개입, 소프트락 방지 3장치(무법항/자유항·사면/뇌물·위장 깃발)
- **항해 장부 · 입문 가이드 · 저장 (`src/core/save/`, `src/storage/`, `src/ui/hud/TutorialChecklist.tsx`)**
  - 5대양 22항구 도감, 추천 교역 항로 탐색, 접기/닫기 가능한 `입문 가이드` 체크리스트
  - `localStorage` 자동 저장 + 수동 슬롯 3개 + JSON 내보내기/가져오기 (스키마 **`v4`**, v1~v3 무손실 마이그레이션 지원)
- **절차적 아트 & 사운드**
  - 포르톨라노 스타일 해도(쌍둥이 나침반 로즈, 적도/북회귀선), 선박/NPC 스프라이트, 인라인 SVG 아이콘·세피아 초상화
  - Web Audio API 실시간 합성 바다 환경음 및 효과음(파도, 돛, 입항 종, 금화, 수리, 포격, 백병전, 팡파르)

## 조작법

- **바다·항구·미니맵 클릭** 또는 **WASD / 방향키**: 자동 항로 탐색 및 수동 조타
- **마우스 드래그**: 지도 이동 (**내 배로** 버튼으로 복귀) · **마우스 휠 / +/-**: 확대·축소
- **Space / E**: 항구 인근 입항 · **Esc**: 항구창 닫고 지도 보기
- **1~6**: 항구 내 탭 전환 (교역소 / 조선소 / 보급·선원 / 주점·인물 / 항해 장부 / 총독부·외교)
- **M**: 음소거 전환 · **?**: 조작 가이드 · 크레딧 모달

## 로컬 실행

```bash
npm install
npm run dev          # 개발 서버
npm run typecheck    # TypeScript strict 검사
npm run lint         # ESLint 검사
npm run test         # Vitest 코어 계약 테스트
npm run build        # 프로덕션 빌드
npm run mcp:build    # AI 자율 플레이테스트 MCP 번들 빌드
npm run mcp:playtest # AI 자율 플레이테스트 MCP stdio 서버 실행 (--mode=player|inspector)
```

## AI 자율 플레이테스트 모드

- **Headless MCP 서버**: `npm run mcp:playtest` (기본 `player` fog-of-war 모드, `--mode=inspector`로 전 항구 실제 시세 QA 조회 가능). 설정 예시는 [mcp_config.example.json](mcp_config.example.json)을 참고하세요.
- **브라우저 플레이테스트 모드**: 개발 서버 URL에 `?playtest=1` (선택: `&mode=inspector&seed=1234&port=lisbon`)을 붙이면 `window.__SALT_PLAYTEST__` 브리지와 상단 `PLAYTEST` 배지가 활성화됩니다.
- **플레이테스터 스킬**: [.agents/skills/ai-playtester/SKILL.md](.agents/skills/ai-playtester/SKILL.md)를 통해 AI 에이전트가 페르소나별로 실제 플레이하고 수치 지표와 감상을 리포트할 수 있습니다.
