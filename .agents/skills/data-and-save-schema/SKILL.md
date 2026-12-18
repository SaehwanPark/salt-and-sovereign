---
name: data-and-save-schema
description: Add, modify, or validate static JSON game data under src/data/ (ports, goods, ships, characters, factions, waypoints) and versioned save/load JSON schemas with export/import compatibility.
---

# Data and Save Schema

데이터 중심 설계와 저장소 호환성을 유지한다. 순수 검증 로직은 `simulation-core-design` 원칙에 따라 작성한다.

## 정적 데이터 (`src/data/`)

- **단일 정본**: 항구, 특산물, 선박, 인물, 세력, 해상 경유지 그래프(Waypoint Graph)는 코드에 하드코딩하지 않고 `src/data/` JSON에 둔다.
- **참조 무결성**: 모든 외래 ID(`portId`, `goodId`, `factionId`, `shipId`, `waypointId`)가 실제 엔트리를 가리키는지 검증한다.
- **해상 그래프 건전성**: 모든 항구가 경유지 그래프에 연결되어 있고, 고립 노드·깨진 간선·음수 거리가 없어야 한다.
- **확장성**: Phase 1 지중해 데이터와 추후 해역(서아프리카, 카리브해, 인도양) 추가가 기존 ID를 깨뜨리지 않도록 해역(Region) 단위로 확장 가능하게 설계한다.

## 세이브/로드 스키마

- **버전 필드 필수**: 직렬화 JSON 최상위에 `schemaVersion`(정수)과 저장 메타(게임 내 날짜, 앱 `a.b.c` 버전)를 둔다.
- **경계 검증**: `localStorage`/`IndexedDB` 로드와 파일 Import는 `unknown`으로 받은 뒤 런타임 스키마 검증을 통과해야만 게임 상태에 반영한다.
- **마이그레이션**: 스키마 변경 시 구버전 세이브를 변환하는 순수 마이그레이션 함수(또는 명확한 비호환 에러 메시지)를 함께 추가한다.
- **Export/Import 일관성**: 브라우저 저장과 파일 Export/Import가 동일한 직렬화·검증 경로를 공유한다.

## 완료 확인

- 누락/중복 ID, 고립된 항로 노드, 손상된 Import JSON에 대한 계약 검증이 있는가?
- 플레이어 세이브가 조용히 초기화되거나 부분 파싱되지 않고 명시적으로 실패/복구되는가?
