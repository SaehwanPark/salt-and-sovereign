---
name: tactical-naval-combat
description: Design or implement turn-based grid or RTwP naval combat, wind/angle modifiers, broadside vs boarding/capture transitions, loot resolution, and ship cabin customization (cargo, gun deck, crew quarters).
---

# Tactical Naval Combat

`src/core/combat/`의 해전·나포·약탈·선실 개조 규칙을 구현하거나 조정할 때 적용한다. 순수 함수·타입·테스트 기준은 `simulation-core-design`을 따른다.

## 설계 원칙

- **전술성 우선, 물리 버그 최소화**: 자유 물리 충돌 대신 **턴제 그리드(헥스/사각)** 또는 **일시정지 가능한 반실시간(RTwP)** 규칙을 유지한다.
- **풍향과 포격 각도**: 이동력·선회·명중/데미지에 풍향과 상대 각도를 명시적인 순수 수식으로 반영한다.
- **격침 vs 나포(Capture)**:
  - 포격전으로 내구도 `0` → 격침(일부 잔해/전리품).
  - 접현(Boarding) 후 백병전 승리 → **나포**(화물·금화 약탈 + 선박 자함대 편입 또는 매각 선택).
- **선실 개조 불변식**: 화물칸 ↔ 포갑판 ↔ 선원실 재배분 시 총 슬롯 용량 불변식을 지키고, 개조 후 현재 화물·선원이 새 한도를 초과하면 명시적 실패/조정 단계를 둔다.

## 주의할 경계 케이스

- 자함대 슬롯이 가득 찬 상태에서 적 선박을 나포할 때(즉시 매각/포기/함선 교체 선택지).
- 나포 시 선원 최소 운용 인원 미달 및 적재 화물 초과 처리.
- 도주 성공 시 전투 종료 상태와 월드맵 위치·피해량 일관성.
- 해전 결과의 외교 파장(해군/사략/해적 판별)은 `diplomacy-faction-ai` 규칙에 위임한다.

## 완료 확인

- 전투 상태 머신(진행 중 / 승리 / 나포 / 격침 / 도주 / 패배)이 판별 유니온으로 빠져나가는 경로 없이 정의되었는가?
- 전투 로직이 `src/game/scenes/BattleScene` 없이 순수 입력/출력으로 검증 가능한가?
