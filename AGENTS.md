# AGENTS.md — Grimcast 작업 원칙 및 아키텍처 가이드

> **프로젝트:** **Grimcast** — 도트 그래픽 고정 1인칭 마법 덱빌딩 로그라이트  
> **단일 원본(SSOT):** `docs/GAME_DESIGN_AND_ARCHITECTURE.md`, `docs/개발계획_v01/*.md`  
> **확정 스택:** `TypeScript + Three.js + Vite + Vitest` (+ Playwright 모바일 뷰포트 자동 QA)

---

## 1. 불변 정체성 및 제외 범위 (역행 금지)

- **반드시 유지할 핵심 정체성:**
  - 도트 그래픽 + **고정 시점 1인칭(전투 중 이동·카메라 회전 없음)**
  - 실시간 마나 회복 + **수동 손패 5장** + **2탭 기본 조작(`카드 선택 → 타겟 지정 → 시전`)**
  - **단독 기본 주문 중심 전투** + 선택적 숙련 요소(비인접 동일 카드 합성, 기름→점화·회오리 연계)
  - HP / 실드 / 시전 마나 3자원 완전 독립
- **절대 되돌리지 않을 제외 범위:**
  - 자유 이동 FPS, 카메라 회전, 자동 순환 덱, 전투 밖 전용 덱 편집, 초기 멀티플레이·서버·계정, 절차적 던전 생성(초기), 영구 능력치 성장(초기), AI 시안 이미지 직접 잘라 쓰기.

---

## 2. 계층 경계 및 단방향 의존성 규칙

```text
src/
  domain/          # [Pure TS] Three.js / DOM / window / document import 절대 금지!
  application/     # [조율 계층] BattleController, SelectionController, RunController
  presentation/    # [화면/입력] scene3d (Three.js 360p), hud (고해상도 한글 DOM), input
  infrastructure/  # [외부 어댑터] SaveService, WebAudio, Telemetry
tests/
  domain/          # Vitest 단위 테스트 (순수 도메인 + 수학)
  qa/              # Playwright iPhone 가로 뷰포트(844×390) 자동 검증 및 스크린샷
```

- **엄격한 규칙:**
  1. `src/domain/`은 렌더링 엔진(`three`)과 브라우저 API(`window`, `document`, `HTMLElement`)를 단 한 줄도 참조하지 않는다.
  2. 게임 규칙은 3D 물리가 아닌 결정론적 2차원 논리 좌표 `(x ∈ [-1, 1], d ∈ [0, 1])`로만 판정한다.
  3. 논리 좌표 `(x, d)` ↔ 3D 월드 좌표 변환은 단일 모듈(`BattleProjectionMath` / `BattleProjection`)만 사용한다.
  4. 전투 시뮬레이션(단계 B~)은 `30Hz` 고정 틱(`BattleClock`)과 결정론적 시드 RNG(`SeededRng`)로 구동한다.

---

## 3. 렌더링 & UI/UX 표준

- **이중 해상도 파이프라인:**
  - **전장 캔버스 (`Three.js`):** 기준 내부 높이 `360px`, `pixelRatio = 1`, CSS `image-rendering: pixelated`. 모든 도트 텍스처는 `NearestFilter`, `generateMipmaps = false`, 색상/발광 텍스처는 `THREE.SRGBColorSpace`, 탄젠트 노멀맵은 `THREE.NoColorSpace` 강제.
  - **실시간 조명 픽셀 아트 (`PixelTextures` + `DungeonScene`):** 신규 던전 구조물·프롭·적 스프라이트는 알베도 단독으로 두지 않고 절차적 픽셀 `normalMap`(`createStone*NormalTexture`, `createSpriteNormalFromAlbedo` 등)과 자체 발광 `emissiveMap`(`createEmissiveFromAlbedo`)을 함께 연결한다. 적 스프라이트의 발광 레이어는 피격 플래시(`spriteMat.emissive`)를 가리지 않도록 `spriteMesh`의 자식 레이어로 분리한다.
  - **HUD 오버레이 (`HTML/CSS`):** 네이티브 Retina 해상도로 선명한 한글 렌더링. iOS 가로화면 `100dvh` + `env(safe-area-inset-*)` + `touch-action: none` 적용.
- **입력 격리:**
  - PC 마우스와 모바일 단일 터치를 동일한 `PointerEvent`로 처리한다.
  - HUD 클릭/터치는 `stopPropagation()` 및 타겟 필터링으로 **전장 캔버스 관통을 100% 차단**한다.
  - 우클릭 / `Esc` / 화면 취소 버튼은 모두 동일한 선택 취소 동작에 연결한다.

---

## 4. 작업 호흡 및 검증 원칙 (Micro-Milestone)

- **한 묶음 완결:** 구현 → `npm test` (`Vitest`) → `npm run build` (`tsc + vite build`) → Playwright iPhone 가로(`844×390`) 실행 QA 및 스크린샷 확인 → 로컬 Git 커밋.
- **커밋 전 필수 확인:**
  - `src/domain/` 내 `three` 또는 DOM 참조 0건
  - `npm test` 100% 통과
  - `npm run build` 타입/번들 에러 0건
  - 브라우저 콘솔 에러 0건 및 UI 클릭 전장 관통 0건
