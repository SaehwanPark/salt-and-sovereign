# AGENTS.md — 소금과 소버린 (Salt and Sovereign)

브라우저 기반 2D 탑다운 샌드박스 항해 게임 (기획: [docs/project-proposal-20261218.md](docs/project-proposal-20261218.md), 구 가제: *Age of Free Sails*).
현재 저장소는 **Phase 1 MVP(지중해 코어 루프, v0.3.0)**, **Phase 2(동적 경제·해전·인물·NPC 함대, v0.4.0)**, **Phase 3(살아있는 세계·세력 AI·외교, v0.5.0)**, **Phase 4(5대양 확장·항구 점령/공성/봉쇄 돌파·라이벌/토벌 의뢰·튜토리얼, v0.6.0; 모바일/태블릿 반응형은 보류)** 구현이 완료된 상태다.

## What (구조와 경계)

소스 경계는 다음과 같다:

- `src/core/` — 엔진·DOM 비의존 순수 시뮬레이션 로직 (`data/`, `economy/`, `diplomacy/`, `fleet/`, `world/`, `combat/`, `save/`)
- `src/game/` — Phaser 3 렌더링·씬·해도/선박/NPC 절차적 텍스처 래퍼 (시뮬레이션 수식 금지)
- `src/ui/` — React + Tailwind v4 오버레이 UI (`port/`, `hud/`, `modals/`, `components/`)
- `src/audio/` — Web Audio API 절차적 환경음·효과음 합성
- `src/storage/` — `localStorage` 및 JSON Export/Import 어댑터
- `src/playtest/` — 자율 플레이테스트 세션·MCP JSON-RPC 2.0 핸들러·`?playtest=1` 브라우저 브리지
- `src/data/` — 정적 JSON 데이터 (해역 `regions.json` 5종, 세력 `factions.json` 8종, 항구 22, 교역품 12, 선박 7, 항해사 10, 해상 경유지 그래프, 해안선 폴리곤)
- `scripts/` — MCP stdio 서버 실행·번들 스크립트 (`build-mcp.mjs`, `playtest-mcp.mjs`)
- `tests/` — Vitest 기반 코어 계약 단위 테스트
- `CHANGELOG.md` — 변경 이력 및 `a.b.c` 버전 북키핑

## 실행 및 검증 명령

```bash
npm run dev        # 로컬 개발 서버
npm run typecheck  # TypeScript strict 검사
npm run lint       # ESLint 검사
npm run test       # Vitest 코어 계약 테스트
npm run build      # 프로덕션 빌드
npm run mcp:build  # 자율 플레이테스트 MCP 번들 빌드
npm run mcp:playtest # 자율 플레이테스트 MCP stdio 서버 실행 (--mode=player|inspector)
```

## Why (핵심 제약)

- **도메인·타입 주도 + 함수형 코어**: `src/core/`는 부수효과를 분리해 결정론적으로 테스트·재사용 가능하게 유지한다.
- **스코프 가드레일**: 사용자의 명시적 지시가 없는 한 Phase 4 시스템(대규모 해역 확장, 항구 점령/공성, 동적 퀘스트 등)을 선제 구현하지 않는다.
- **검증 비용 절제**: 코드베이스나 런타임 동작에 변화가 없으면 테스트와 CI를 실행하지 않는다.
- **간결성**: 단일 함수와 단일 파일이 비대해지지 않게 유지하고, 규칙은 한곳(정본 문서)에만 둔다.

## How (작업별 참조 문서)

| 작업 맥락 | 참조 문서 |
| :--- | :--- |
| 코드 스타일, 타입/언어 규칙, 패키지 관리자, 테스트 계약 | [docs/engineering/coding-standards.md](docs/engineering/coding-standards.md) |
| 수직 슬라이스, WIP PR, 이슈 처리, `CHANGELOG.md` 버전 규칙 | [docs/engineering/workflow-and-versioning.md](docs/engineering/workflow-and-versioning.md) |
| 엔드유저 UI/UX, 양피지·항해도 테마, 무료 애셋 통일성 | [docs/engineering/ui-and-assets.md](docs/engineering/ui-and-assets.md) |
| 지역 확장(신규 해역·항구·품목 추가) 데이터/세이브 체크리스트 | [docs/engineering/regional-expansion-guide.md](docs/engineering/regional-expansion-guide.md) |

## 재사용 에이전트 스킬 (`.agents/skills/`)

해당 작업을 수행할 때만 관련 스킬을 불러온다.

- `vertical-slice-ship` — 수직 슬라이스/깃헙 이슈의 WIP PR → 푸시 → 문서 동기화 → `CHANGELOG.md` → 머지 워크플로
- `simulation-core-design` — `src/core/` 순수 도메인 모델·타입·함수형 전이·계약 단위 테스트 설계
- `data-and-save-schema` — `src/data/` 정적 데이터 참조 무결성 및 저장/내보내기 JSON 스키마 관리
- `dynamic-economy-model` — 동적 시세 수식, 평균 회귀, 차익 어뷰징 방지, 시세 원인 시각화
- `diplomacy-faction-ai` — 해군/사략/해적 3파전, 2계층 세력 AI, 진행 불가(Soft-lock) 방지 안전장치
- `tactical-naval-combat` — 턴제/RTwP 해전, 풍향 보정, 나포·약탈, 선실 개조 규칙
- `nautical-ui-design` — 데이터 집약적 오버레이 UI의 인지부하 감소, 장르 레퍼런스 적용, 애셋 통일성
- `ai-playtester` — MCP/브라우저 플레이테스트 모드를 활용한 AI 자율 플레이 및 체감 감상·리포트 수집
