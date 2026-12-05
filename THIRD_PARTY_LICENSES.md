# Grimcast — 오픈소스 및 에셋 라이선스 고지 (E-M2)

> **프로젝트:** Grimcast — 도트 그래픽 고정 1인칭 마법 덱빌딩 로그라이트  
> **최종 감사 기준:** 배포 빌드(`dist/`)에 포함되는 모든 런타임 라이브러리, 그래픽·오디오 에셋 및 폰트

---

## 1. 런타임 의존성 (배포 번들 포함)

| 패키지 | 버전 범위 | 라이선스 | 용도 | 원저작자 / 저장소 |
| :--- | :--- | :--- | :--- | :--- |
| `three` | `^0.175.0` | **MIT License** | 360p 도트 3D 던전 렌더링 (`WebGLRenderer`, `PerspectiveCamera`) | Three.js Authors — https://github.com/mrdoob/three.js |

---

## 2. 개발·빌드·테스트 도구 (배포 번들 미포함)

| 패키지 | 버전 범위 | 라이선스 | 용도 |
| :--- | :--- | :--- | :--- |
| `vite` | `^6.3.2` | **MIT License** | 개발 서버 및 프로덕션 번들러 |
| `typescript` | `^5.8.2` | **Apache-2.0** | 정적 타입 검사 |
| `vitest` | `^3.1.2` | **MIT License** | 순수 도메인 단위 테스트 러너 |
| `playwright` | `^1.52.0` | **Apache-2.0** | iPhone 가로 뷰포트(`844×390`) 자동 QA 및 스크린샷 검증 |
| `@types/three` | `^0.175.0` | **MIT License** | Three.js TypeScript 타입 정의 |
| `@types/node` | `^26.6.11` | **MIT License** | Node.js 스크립트 타입 정의 |

---

## 3. 그래픽 · 오디오 · 폰트 에셋 감사 결과

- **3D 텍스처 및 적 도트 스프라이트 (`src/presentation/scene3d/PixelTextures.ts`):**
  - 100% 자체 코드(HTML5 Canvas 2D 픽셀 절차 생성)로 제작되었습니다. 외부 저작권 이미지·AI 시안 직접 잘라 쓰기 에셋 **0건**.
- **타이틀 로고 · 1인칭 지팡이 · HUD/카드 도트 아이콘 (`src/presentation/hud/TitlePixelArt.ts`):**
  - 100% 자체 제작 인라인 SVG 픽셀 아트입니다.
- **PWA 앱 아이콘 (`public/favicon.svg`, `public/icon-192.png`, `public/icon-512.png`, `public/apple-touch-icon.png`):**
  - 100% 자체 제작 16×16 도트 픽셀 아이콘입니다.
- **효과음(SFX) 및 배경음(BGM) (`src/infrastructure/SoundEffects.ts`):**
  - 100% Web Audio API 실시간 신디사이저(오실레이터·노이즈 버퍼)로 생성됩니다. 외부 음원 파일 **0건**.
- **폰트 (`src/presentation/hud/styles.css`):**
  - 별도 외부 폰트 파일을 번들링하지 않고 운영체제 기본 한글 고딕 스택(`Pretendard`, `Apple SD Gothic Neo`, `Malgun Gothic`, `Noto Sans KR`, `system-ui`, `sans-serif`)을 사용합니다.

---

## 4. MIT License 전문 (Three.js 외 MIT 의존성 공통)

```text
Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.
```
