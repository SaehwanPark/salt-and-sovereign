# 소금과 소버린 (Salt and Sovereign)

지중해 10개 항구를 항해하며 바람을 읽고, 동적 시세 차익으로 부를 쌓아 기함 **갤리온**을 진수하는 브라우저 기반 2D 탑다운 샌드박스 항해 게임입니다.

현재 **Phase 1 MVP (v0.2.1)**가 구현되어 있습니다. 기획 배경과 향후 로드맵은 [docs/project-proposal-20261218.md](docs/project-proposal-20261218.md)를 참고하세요.

## 주요 기능 (Phase 1 MVP)

- **지중해 항해 & 월드맵 (`src/game/`)**
  - 리스본, 세비야, 발렌시아, 마르세유, 제노바, 베네치아, 라구사, 나폴리, 튀니스, 알렉산드리아 10개 항구
  - 풍향·풍속에 따른 돛 효율 변화, 해안선 충돌 및 슬라이딩, 식량·식수·사기 소모 및 보급 고갈 시 긴급 예인 안전장치
- **동적 교역소 (`src/core/economy/`, `src/ui/port/TradeTab.tsx`)**
  - 소금, 곡물, 목재, 올리브유, 포도주, 유리 공예, 비단, 향신료 8종
  - 재고 기반 가격 변동, 대량 매매 한계 단가, 평균 회귀, 매수/매각 스프레드(동일 항구 즉시 차익 방지), 시세 원인 배지 및 미니 추이 차트
- **조선소 & 보급 (`src/core/fleet/`, `src/ui/port/`)**
  - 카라벨 → 코그 → 브리간틴 → 캐랙 → 갤리온 5종 선박 비교·보상 구매, 선체 수리, 식량·식수 보급, 선원 고용·해고, 항구 휴식
- **항해 장부 & 저장 (`src/core/save/`, `src/storage/`)**
  - 방문 항구 시세 기록 기반 추천 교역 항로 탐색 및 지도 강조 표시
  - `localStorage` 자동 저장 + 수동 슬롯 3개 + JSON 파일 내보내기/가져오기(스키마 `v1` 런타임 검증)
- **절차적 아트 & 사운드**
  - 포르톨라노 스타일 해도·해안선 텍스처, 티어별 선박 스프라이트, 인라인 SVG 아이콘
  - Web Audio API 실시간 합성 바다 환경음 및 효과음

## 조작법

- **WASD / 방향키** 또는 **바다·항구·미니맵 클릭**: 항해 및 침로 설정
- **Space / E**: 항구 인근 입항
- **마우스 휠 / +/-**: 확대·축소
- **1~4**: 항구 내 탭 전환 (교역소 / 조선소 / 보급·선원 / 항해 장부)
- **M**: 음소거 전환
- **?**: 조작 가이드 · 크레딧 모달

## 로컬 실행

```bash
npm install
npm run dev        # 개발 서버
npm run typecheck  # TypeScript strict 검사
npm run lint       # ESLint 검사
npm run test       # Vitest 코어 계약 테스트
npm run build      # 프로덕션 빌드
npm run mcp:build  # AI 자율 플레이테스트 MCP 번들 빌드
npm run mcp:playtest # AI 자율 플레이테스트 MCP stdio 서버 실행 (--mode=player|inspector)
```

## AI 자율 플레이테스트 모드

- **Headless MCP 서버**: `npm run mcp:playtest` (기본 `player` fog-of-war 모드, `--mode=inspector`로 전 항구 실제 시세 QA 조회 가능). 설정 예시는 [mcp_config.example.json](mcp_config.example.json)을 참고하세요.
- **브라우저 플레이테스트 모드**: 개발 서버 URL에 `?playtest=1` (선택: `&mode=inspector&seed=1234&port=lisbon`)을 붙이면 `window.__SALT_PLAYTEST__` 브리지와 상단 `PLAYTEST` 배지가 활성화됩니다.
- **플레이테스터 스킬**: [.agents/skills/ai-playtester/SKILL.md](.agents/skills/ai-playtester/SKILL.md)를 통해 AI 에이전트가 페르소나별로 실제 플레이하고 수치 지표와 감상을 리포트할 수 있습니다.
