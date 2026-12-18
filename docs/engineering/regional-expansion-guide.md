# 지역 확장 준비 가이드 (Regional Expansion Guide)

*소금과 소버린(Salt and Sovereign)*의 지중해 MVP(v0.3.0)를 기반으로 서아프리카·카리브해·인도양 등 신규 해역을 코드 수정 최소화 및 기존 세이브 하위 호환 상태로 추가하기 위한 정본 체크리스트다.

## 1. 정적 데이터 추가 순서 (`src/data/`)

1. **해역 정의 (`src/data/regions.json`)**:
   - 신규 `id`, `name`, `englishName`, `description`, `unlocked`, `bounds`, `defaultWindAngleRad`, `defaultWindStrength`, `mapLabels`를 추가한다.
   - `mapTexture.ts`는 `data.regions[].mapLabels`를 직접 렌더링하므로 캔버스 코드를 수정하지 않아도 된다.
2. **해안선 및 월드 크기 (`src/data/worldGeometry.json`)**:
   - 신규 대륙/도서 폴리곤을 추가하고 `worldWidth` / `worldHeight`를 확장한다.
   - 모든 항구·경유지가 육지 폴리곤 바깥에 있는지 `validateStaticGameData`가 자동 검증한다.
3. **항구 (`src/data/ports.json`)**:
   - 각 항구에 유효한 `regionId`, `availableShips`, 모든 교역품(`goods.json`)에 대한 `market` 항목, 필요 시 `labelPlacement`(`"top" | "bottom" | "left" | "right"`)를 지정한다.
   - `WorldMapScene.ts`는 `port.labelPlacement`와 `port.y` 기반 툴팁 위치 계산을 사용하므로 항구 ID 분기 코드를 추가할 필요가 없다.
4. **신규 교역품 / 선박 (`src/data/goods.json`, `src/data/ships.json`)**:
   - 새 품목 추가 시 기존 모든 항구 `market`에도 해당 품목의 `priceMultiplier` / `targetStock` / `isOrigin` 항목을 채운다.
5. **해상 경유지 그래프 (`src/data/waypoints.json`)**:
   - 신규 항구마다 `portId`를 가진 노드를 만들고, 기존 그래프와 연결한다.
   - `validateStaticGameData`가 **① 전체 연결성(BFS)**, **② 노드 육지 여부**, **③ 모든 엣지의 `SHIP_COLLISION_RADIUS` 해상 통과 가능 여부**를 자동 검증한다.
   - 권장 여백: 좁은 해협 외 모든 엣지는 `NAV_CLEARANCE_RADIUS`(9px) 이상 여유를 확보한다.

## 2. 세이브 하위 호환성 (`src/core/save/schema.ts`)

- `validateSaveEnvelope`는 **추가형(additive) 자동 백필**을 지원한다.
- 신규 항구·신규 교역품이 정적 데이터에 추가되어도 기존 `schemaVersion: 1` 세이브 파일은 손상되지 않고 누락된 시장 항목만 기본값(`createInitialMarkets`)으로 자동 초기화된다.
- 기존 필드 구조 자체를 변경하는 파괴적 변경이 필요한 경우에만 `SCHEMA_VERSION`을 올리고 마이그레이션 함수를 추가한다.

## 3. 경제·밸런스 점검 원칙

- `computeUnitPrices(basePrice, stock, targetStock, modifiers?)`는 `P_base × M_stock × M_season × M_event` 계약을 유지한다.
- 신규 해역 추가 시 반드시 AI 자율 플레이테스트(`npm run mcp:playtest`)로 다음을 확인한다:
  1. 모든 항구 쌍(`N × (N-1)`) A* 자동 항해 도착률 **100%** (고착 0건)
  2. 신규 시작/거점 항구에서 인접 항구 첫 특산물 교역이 **흑자(+10% 이상)**인지 확인
  3. `findBestLedgerRoutes`가 대량 매매 슬리피지 반영 후에도 오안내(역마진 왕복)를 내지 않는지 확인
  4. 기존 v1 세이브 JSON 임포트 왕복 테스트 통과
