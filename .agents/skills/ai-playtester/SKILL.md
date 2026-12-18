---
name: ai-playtester
description: Autonomously playtest Salt and Sovereign using the playtest MCP server (headless core simulation) or ?playtest=1 browser mode, log structured player/QA impressions, and report grounded telemetry plus actionable feedback.
---

# AI Playtester

*소금과 소버린(Salt and Sovereign)*을 실제 플레이어 또는 QA 관점으로 자율 플레이테스트하고, 수치(텔레메트리)와 체감 감상을 분리해 재현 가능한 피드백을 남기는 절차다.

## 실행 모드 선택

| 모드 | 진입 경로 | 목적 |
| :--- | :--- | :--- |
| **Headless MCP (기본)** | `node scripts/playtest-mcp.mjs --mode=player` (또는 `npm run mcp:playtest`) | 빠르고 결정론적인 다중 항해 루프, 경제·밸런스·항로·세이브 검증 |
| **Inspector MCP** | `node scripts/playtest-mcp.mjs --mode=inspector` | 모든 항구 실제 시세와 내부 진단(`rngState`, `dayProgress`)을 비교하는 QA/차익 검증 |
| **Browser Playtest Mode** | 개발 서버 URL에 `?playtest=1` (선택: `&mode=inspector&seed=1234&port=lisbon`) | `window.__SALT_PLAYTEST__`와 화면 렌더링을 함께 확인하는 UI/UX·시각 검증 |

> MCP 설정 예시는 저장소 루트의 `mcp_config.example.json`을 참고한다.

## 페르소나 선택 (세션당 1개 집중)

- **초보 상인 (First-Time Merchant)**: `mode=player`. 장부에 없는 항구 시세를 모르는 상태에서 리스본/세비야 근처부터 직관적으로 특산품을 사고팔아 본다. 정보 부족·용어·첫 수익까지 걸리는 시간을 평가한다.
- **수익 극대화 상인 (Profit Maximizer)**: `mode=player` (필요 시 별도 세션에서 `inspector` 비교). 추천 항로, 대량 매매 한계 단가, 선박 업그레이드(카라벨→코그→브리간틴→캐랙→갤리온) 곡선의 재미와 지루함(그라인딩)을 평가한다.
- **탐험가 (Explorer)**: 10개 항구 전부를 순회하며 풍향, A* 항로 품질, 보급 소모, 항구 간 거리감과 지역 특색을 평가한다.
- **예외 탐지기 (Edge-Case Breaker)**: 빈 자금·만선·보급 고갈·내륙 좌표 클릭·중복 입항·세이브 왕복 등을 의도적으로 시도해 소프트락 방지와 에러 메시지 명확성을 확인한다.

## 표준 플레이 루프

1. **초기화**: `playtest_new_game`으로 시작 항구·`seed`·`visibility`(`player` 기본)를 지정한다.
2. **관찰**: `playtest_observe`와 `playtest_list_ports`로 현재 자금·선박·보급 일수·바람·교역소·알려진 항로·목표 진행률을 확인한다.
   - `player` 모드에서는 미방문 항구 시세가 가려진(fog-of-war) 상태를 유지해 실제 플레이어 감각을 지킨다.
3. **가설 → 행동**: 짧은 판단 근거를 세운 뒤 `playtest_trade`, `playtest_shipyard`, `playtest_supplies`, `playtest_sail_to_port`, `playtest_sail_to_point`, `playtest_advance_time`, `playtest_dock`을 호출한다.
4. **즉시 감상 기록**: 결정적인 순간마다 `playtest_record_note(category, sentiment, text)`로 그 시점의 체감을 바로 남긴다.
   - `category`: `fun` | `ux` | `balance` | `pacing` | `economy` | `navigation` | `bug` | `suggestion`
   - `sentiment`: `positive` | `neutral` | `negative`
   - **원칙**: "재미있었다/지루했다" 같은 추상 문구 대신 반드시 **일차·항구·수치·원인**을 함께 적는다.
5. **안정성 체크**: 최소 1회는 `playtest_save_roundtrip`으로 저장 스키마 왕복을 확인한다.
6. **보고서 회수**: 종료 시 `playtest_get_report`를 호출해 텔레메트리와 노트를 모은다.

## 최종 리포트 형식

1. **세션 요약**: 모드, 시드, 페르소나, 경과 일수, 방문 항구, 최종 두카트/순자산, 갤리온 진행률.
2. **객관 지표(Telemetry)**: 순익/일, 매매 횟수, 완료 항해 수, 평균 풍속 효율, 좌초/충돌, 긴급 구조, 실패 행동 코드.
3. **테스터로서의 솔직한 감상**:
   - 좋았던 점 (`positive`)
   - 마찰·아쉬운 점 (`negative`)
   - 밸런스/페이싱 체감 (근거 수치 포함)
4. **재현 가능한 개선 제안** (우선순위 순, 최대 5개).

## 금지 사항

- `player` 체감 테스트 중 `inspector` 모드로 미방문 시세를 훔쳐보고 의사결정하지 않는다.
- 실제 도구 실행 결과 없이 상상으로 플레이 감상을 꾸며내지 않는다.
- 버그나 밸런스 문제를 주장할 때 일차·항구·행동 시퀀스 없이 단정하지 않는다.
