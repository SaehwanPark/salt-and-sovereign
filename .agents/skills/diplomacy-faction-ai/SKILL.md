---
name: diplomacy-faction-ai
description: Implement or modify Navy/Privateer/Pirate faction rules, player diplomacy, 2-tier autonomous faction AI (Macro Utility AI + Micro Waypoint Graph), war-end privateer-to-pirate conversion, and soft-lock safeguards.
---

# Diplomacy and Faction AI

`src/core/diplomacy/`와 `src/core/world/`의 세력·외교·AI 규칙을 다룰 때 적용한다. 순수 함수·타입·테스트 기준은 `simulation-core-design`을 따른다.

## 필수 제약

- **스코프 가드레일**: 사용자의 명시적 지시가 없는 한 Phase 1 MVP 완성 전에 거시 Utility AI(Phase 3)를 선제 구현하지 않는다.
- **세력 규칙 및 안전장치**: 해군/사략/해적 상호작용과 소프트락 방지 불변식은 [references/diplomacy-matrix.md](references/diplomacy-matrix.md)를 따른다.
- **2계층 연산 분리**:
  - **거시 전략 레이어(Macro)**: 게임 내 3~7일 주기로 `국고`, `해군력`, `지배 항구 수`, `외교 수치`를 평가해 Utility AI 점수로 외교·원정·사략 발급을 결정한다.
  - **미시 전술 레이어(Micro)**: 화면 밖 NPC 함대는 타일 길찾기 대신 **해상 경유지 그래프(Waypoint Graph)** 선분 위를 추상화 이동하고, 플레이어 시야 반경 내 진입 시에만 2D 스프라이트와 전술 AI를 실체화한다.

## 작업 절차

1. 교전/약탈/입항이 관계·현상금·사략 면허·항구 봉쇄에 미치는 영향을 순수 상태 전이로 정의한다.
2. 종전 처리 시 실직한 NPC 사략함대 일부가 해적으로 전향하는 창발적 전이 규칙을 유지한다.
3. 플레이어가 모든 메이저 국가와 적대가 되어도 진행 가능한 경로(무법항, 사면/뇌물, 위장 깃발)가 끊기지 않는지 검증한다.
4. 전쟁·봉쇄 상태 변경이 `economy` 이벤트 승수와 항로 위험도에 반영될 수 있는 도메인 이벤트를 방출한다.

## 완료 확인

- 모든 국가와 최악의 적대 상태에서도 입항·보급·관계 회복 수단이 존재하는가?
- 화면 밖 NPC 함대가 매 프레임 타일 길찾기나 렌더링 객체를 생성하지 않는가?
