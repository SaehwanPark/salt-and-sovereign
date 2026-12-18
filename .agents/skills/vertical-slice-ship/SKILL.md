---
name: vertical-slice-ship
description: Execute a vertical slice or GitHub Issue delivery workflow (early WIP PR, What/How/Why scope, incremental pushes, docs/checklist sync, CHANGELOG a.b.c bump, merge to main, branch cleanup, issue close).
---

# Vertical Slice Ship

규칙의 정본은 [workflow-and-versioning.md](../../../docs/engineering/workflow-and-versioning.md)다. 순서가 중요한 Git·PR·이슈 작업을 빠짐없이 수행한다.

## 사전 확인

- 코드베이스·런타임 동작 변화가 없는 작업(문서·스킬만 수정 등)은 테스트/CI 실행과 버전 상승을 생략한다.
- GitHub 이슈 처리라면 먼저 수직 슬라이스 단위로 매핑하고 이슈 번호를 확보한다.

## 실행 순서

1. **브랜치 & 조기 WIP PR**: `main`에서 임시 브랜치를 분기하고 초기 커밋 푸시 직후 WIP(Draft) PR을 연다.
2. **범위 기술**: PR 본문에 **무엇(What)**, **어떻게(How)**, **왜(Why)**와 검증(또는 미실행 사유)을 적는다.
3. **점진적 푸시 & 코멘트**: 의미 있는 진척마다 원격에 푸시한다. 범위 조정, 트레이드오프, 테스트 결과는 PR 스레드 코멘트로 남긴다.
4. **완료 전 동기화**:
   - 변경된 동작·경계와 어긋나는 문서(`AGENTS.md`, `docs/`) 및 체크리스트를 갱신한다.
   - 코드/런타임 변경이 있으면 `CHANGELOG.md` 버전을 `a.b.c` 규칙에 따라 올린다(슬라이스 `c++`, 의미 있는 유저 행동·경험 변화 `b++` / `c=0`, 메이저 `a++` / `b=0, c=0`).
5. **머지 & 정리**: Draft 해제 후 `main`에 머지하고 로컬·원격 임시 브랜치를 삭제한다.
6. **이슈 마감(해당 시)**: 이슈에 처리 내용 요약 답글을 남긴 뒤 닫는다.

## 완료 확인

- PR에 What/How/Why가 남아 있고 임시 브랜치가 정리되었는가?
- 문서·체크리스트·`CHANGELOG.md` 사이에 버전 및 동작 불일치가 없는가?
- 이슈 마감 답글에 실제 반영된 변경과 PR 링크가 포함되었는가?
