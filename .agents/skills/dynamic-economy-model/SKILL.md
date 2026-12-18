---
name: dynamic-economy-model
description: Implement, tune, or verify the dynamic trade economy formula (base, stock, season, event multipliers), mean reversion, infinite-arbitrage safeguards, and player-facing price-cause signals (rumors, trends, ticker).
---

# Dynamic Economy Model

`src/core/economy/`의 가격 산정·재고·자연재해/이벤트·평균 회귀 로직을 변경할 때 적용한다. 순수 함수·타입·테스트 기준은 `simulation-core-design`을 따른다.

## 핵심 수식

$$P_{\text{final}} = P_{\text{base}} \times M_{\text{stock}} \times M_{\text{season}} \times M_{\text{event}}$$

- 계산 경계와 붕괴 방지 불변식은 [references/economy-invariants.md](references/economy-invariants.md)를 확인한다.
- **설명 가능성**: 시세가 크게 변하면 플레이어가 원인을 파악할 수 있도록 구조화된 원인 정보(재고 부족, 계절, 가뭄/태풍/역병, 전쟁/봉쇄)를 함께 산출해 주점 소문·등락 화살표·미니 차트·뉴스 티커에 전달한다.

## 작업 절차

1. Phase 1 범위(재고 기반 단순 변동)인지 Phase 2 범위(계절·재해·평균 회귀)인지 먼저 확인한다.
2. 각 승수(`M_stock`, `M_season`, `M_event`)와 평균 회귀 스텝을 독립된 순수 함수로 유지한다.
3. 대량 매매 시 **단가 평균화 또는 한계 가격 적용**으로 분할/일괄 거래 악용을 막는다.
4. 계약 테스트로 가격 클램프, 평균 회귀 수렴 방향, 대량 매각 시세 하락, 무한 차익 부재를 검증한다.

## 완료 확인

- `0` 이하 가격, `NaN`/`Infinity`, 재고 음수·상한 초과가 발생하지 않는가?
- 시세 변동 결과를 UI가 재계산 없이 표시할 수 있는 원인 메타데이터가 있는가?
