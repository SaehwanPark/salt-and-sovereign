# Changelog

소금과 소버린(Salt and Sovereign)의 변경 이력이다. 버전 규칙(`a.b.c`)은 [docs/engineering/workflow-and-versioning.md](docs/engineering/workflow-and-versioning.md)를 따른다.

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
