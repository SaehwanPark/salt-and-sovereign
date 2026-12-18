---
name: simulation-core-design
description: Design or implement pure, engine-independent simulation modules in src/core/ with domain-driven types, functional state transitions, and contract-focused unit tests.
---

# Simulation Core Design

코딩·타입·테스트 정본은 [coding-standards.md](../../../docs/engineering/coding-standards.md)다. `src/core/`(경제·외교·월드·해전)의 새 규칙을 추가하거나 리팩토링할 때 적용한다.

## 경계와 불변식

- **엔진·UI 격리**: `src/core/`는 Phaser/PixiJS, React/Svelte, DOM, `localStorage`/`IndexedDB`, `Date.now()`, `Math.random()`을 직접 참조하지 않는다.
- **결정론적 입력**: 시간(경과 일수/틱)과 난수(RNG 시드/함수)는 인자로 주입받아 재현 가능하게 만든다.
- **타입 주도 모델링**: `PortId`, `GoodId`, `FactionId`, `ShipId`, `Ducat`, `Day` 등 핵심 개념을 도메인 타입으로 구분한다. 불가능한 상태 조합은 판별 유니온으로 배제한다.
- **작은 순수 함수**: 상태 변경은 기존 상태를 변이하지 않고 새 상태(또는 `Result`/도메인 에러 포함 결과)를 반환한다. 함수·파일이 비대해지면 하위 규칙 단위로 분리한다.

## 작업 절차

1. 변경하려는 규칙의 도메인 타입, 불변식, 실패 조건을 먼저 정의한다.
2. 순수 상태 전이 함수를 작성하고, `src/game/`·`src/ui/`에는 얇은 어댑터/이벤트 연결만 둔다.
3. 계약 단위 테스트만 작성한다:
   - 정상 전이, 경계값, 명시된 실패 조건(예: 잔고 부족, 적재량 초과)을 검증한다.
   - 내부 구현 결합 테스트나 중복 케이스를 피한다.
4. 관련 계약이 바뀌거나 기존 테스트가 중복·비대해지면 테스트도 함께 리팩토링한다.

## 완료 확인

- `src/core/`에서 엔진·브라우저 전역 객체 import가 없는가?
- 코드나 런타임 동작이 실제로 바뀐 경우에만 관련 테스트·린터·타입체크를 실행했는가?
