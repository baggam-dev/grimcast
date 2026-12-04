# Grimcast 작업 인계서 및 히스토리 (`HANDOFF_STAGE_C.md`)

> **작성일:** 2026-12-04  
> **대상 저장소:** `baggam-dev/grimcast` (`main` 브랜치)  
> **현재 도달 단계:** **단계 A (`A-01~A-08`) · 단계 B (`B-01~B-10`) · 단계 C (`C-01~C-12`) 완료 + GitHub Pages 배포 워크플로우 추가 완료**

---

## 1. 지금까지의 커밋 히스토리 (`main`)

| 순서 | 커밋 해시 | 단계 | 요약 |
| :---: | :--- | :---: | :--- |
| 1 | `330ec94` | 단계 A | `docs/` 이관, `AGENTS.md`, `TypeScript + Three.js + Vite + Vitest` 초기화, 360p 픽셀 3D 던전, `BattleProjection` 왕복 투영, 고해상도 한글 HUD, UI 관통 차단, Playwright iPhone 가로 QA |
| 2 | `c928bb4` | 단계 B | `30Hz BattleClock`, Pure Domain(`DeckState`, `CastResolver`, `DamageResolver`, `BattleState`), 근접 해골 AI(`[!]` 예고·공격 분산), 기본 카드 3종, `BalanceConfig` ⚙️ 실험 토글, 포커스 이탈 자동 일시정지, WebAudio 효과음 |
| 3 | `389ceae` | 단계 C | 원거리 마법사(`[◎]` 투사체) & `반사 장막`, `FieldEffectSystem`(`기름→점화`), `회오리` 위치 제어·제어 저항·보스 이동 면역, 비인접 `화염구×2→인페르노` 합성 배너, `RunState` 5단계 분기 경로·카드 보상(보유 복제 포함)·고정가 상점·정비소·첫 보스 `심연의 리치 군주`·발견형 조합 사전(`📖`) |
| 4 | `5116e42` | CI/배포 | `.github/workflows/deploy.yml` 추가 (`main` 푸시 시 `npm test` → `npm run build` → GitHub Pages 자동 배포) |
| 5 | *(본 커밋)* | 인계 | `docs/HANDOFF_STAGE_C.md` 작업 히스토리 및 다음 단계 인계서 기록 |

---

## 2. 확정 아키텍처 및 검증 현황

- **단방향 계층 경계 (`AGENTS.md` 준수):**
  - `src/domain/`: 순수 TypeScript (`three` / `window` / `document` 참조 **0건** — `architectureBoundary.test.ts`로 자동 검증)
  - `src/application/`: `BattleController` (`RunState` + `BattleState` + `BattleClock` 조율)
  - `src/presentation/`: `DungeonScene` (360p 픽셀 버퍼 + `NearestFilter`), `BattleProjection`, `PixelTextures`, `BattleHud` (고해상도 한글 DOM + Safe Area), `InputAdapter` (UI 관통 차단)
  - `src/infrastructure/`: `SoundEffects` (WebAudio), `TelemetryLogger`
- **자동 테스트 현황 (전원 PASS):**
  - `npm test` (`Vitest`): **5개 스위트 / 29개 테스트 통과**
    - `battleProjection.test.ts` (7), `selectionStateMachine.test.ts` (4), `architectureBoundary.test.ts` (1), `battleCore.test.ts` (12), `stageC.test.ts` (5)
  - `npm run build`: `tsc --noEmit` + `vite build` 에러 0건 (`base: './'` 설정 완료)
  - `npm run qa:iphone`: Playwright iPhone 가로(`844×390 @2x`) 내부 버퍼 `779×360`, 콘솔 에러 0건, UI 관통 0건, 비인접 합성 → 기름 점화 → 보상 → 분기 경로 → 상점 → 보스전 검증 완료

---

## 3. 새 대화에서 즉시 할 일 (우선순위 순)

1. **GitHub 원격 저장소 푸시 (`baggam-dev/grimcast`):**
   - 백업 zip(`grimcast-stage-c-repo-backup.zip`, Drive ID: `1Z4AYJUAXfrjXRawU5KMjhY561AnhGby-`)을 해제해 기존 `.git` 커밋 이력 그대로 `baggam-dev/grimcast`의 `main` 브랜치에 푸시.
2. **GitHub Pages 배포 확인:**
   - 저장소 Pages 소스가 `GitHub Actions`로 설정되어 있는지 확인(필요 시 `gh api`로 활성화)하고 `.github/workflows/deploy.yml` 실행 완료 및 `https://baggam-dev.github.io/grimcast/` 접속 확인.
3. **사용자 아이폰 실기기 플레이테스트 피드백 반영 (Gate B / Gate C):**
   - `⚙️ BalanceConfig` 토글(시작 실드 `30/15/오버실드`, 덱 비율, 마나 회복, 기본 마탄)과 단계 C 전투 감각(2탭 vs 드래그 `DEC-007`, 덱 합성 빈도 `DEC-008`, 아트 파이프라인 `DEC-006`) 피드백 수렴 후 `docs/개발계획_v01/04_DECISIONS_착수전_결정목록.md` 갱신.
4. **단계 D 착수 (플레이테스트 Go 판정 후):**
   - 장비 4슬롯 & `StatCalculator`, 저주 장비 3종+, 아티팩트, 고급 카드(`집중`/`메테오`) 및 방패병, `SaveService`(버전/원자적 로컬 저장·복구).
