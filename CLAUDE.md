# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## 현재 상태

- 저장소 루트의 명세와 문서 외에, `coin-simulator/`에 Next.js 앱 골격과 체결 엔진(`src/engine/`) 및 단위 테스트가 있습니다. 대시보드 UI(리플레이, 주문, 지표, 전략 실행)가 구현되어 있습니다. 진행 상황은 IndexedDB(Dexie)에 자동 저장·복원됩니다.
- 쇼핑몰 프로젝트에는 아직 빌드, 린트, 테스트 도구와 소스 코드가 없습니다.
- Cursor, Copilot, Codex, Gemini 설정 파일은 없습니다.

## 저장소가 다루는 두 주제

같은 저장소에 성격이 다른 두 주제의 문서가 섞여 있습니다. 작업 전에 어느 프로젝트를 가리키는지 확인하세요.

1. **개발자 티셔츠 쇼핑몰** (`README.txt`, `F-list.md`, `T-list.md`, `cart.md`, `detail-page.md`, `like.md`)
   - 기능 명세: 티셔츠 올리기, 구매, 장바구니 담기, 디테일 페이지, 좋아요·싫어요
   - 상품 예시: `T-list.md`의 GitHub 티셔츠, 파이썬 티셔츠
   - 이 명세에 대응하는 구현 코드는 저장소에 없습니다.

2. **코인 트레이딩 시뮬레이터** (`docs/project-overview.md`, `TECH_STACK.md`)
   - 과거 시세를 리플레이하며 가상 자산으로 매매하는 학습용 프로젝트입니다.
   - 구현 전 단계이며, MVP 범위와 기술 스택이 정의되어 있습니다.

## 시뮬레이터 설계 기준 (구현 시 따를 것)

기술 스택은 `TECH_STACK.md`, 범위와 규칙은 `docs/project-overview.md`에 정리되어 있습니다.

- **구조**: 백엔드 없는 정적 웹앱입니다. Next.js(App Router), TypeScript, React, Zustand, Lightweight Charts, Tailwind CSS, Vitest, Playwright, IndexedDB(Dexie.js)를 사용합니다. 앱 위치는 `coin-simulator/`이며 `src/app`, `src/` 아래에 코드를 둡니다.
- **체결 엔진 분리**: 체결, 수수료, 손익, 보호 주문 로직은 `engine/`에 UI와 분리된 순수 TypeScript로 둡니다. React에 의존하지 않아야 합니다.
- **체결 규칙** (`docs/project-overview.md`의 "MVP 체결 규칙"과 같아야 함):
  - 시장가는 현재 봉의 종가에 체결합니다.
  - 지정가는 봉의 고가·저가가 가격에 닿을 때 체결합니다.
  - 한 봉에서 손절과 익절이 동시에 닿으면 손절을 우선합니다.
  - 수수료는 0.05%이며, 매수 수수료는 평균 단가에 포함합니다.
  - 현물 롱 포지션만 지원합니다.
- **리플레이 원칙**: 현재 리플레이 시점 이후의 데이터는 차트와 화면에 노출하지 않습니다.
- **색상 관례**: 상승은 빨강, 하락은 파랑입니다.
- **HTML 프로토타입**: 대시보드 프로토타입은 저장소 밖에 게시되어 있으며 참고용입니다. 링크는 `docs/project-overview.md` 6장에 있습니다.

## 작업 규칙

- 작업 브랜치는 `claude/upbeat-rubin-coh3sj`입니다. 다른 브랜치에 푸시하지 마세요.
- 계획 문서는 `docs/` 아래에 두고, 기술 스택 문서만 루트의 `TECH_STACK.md`에 둡니다.
## 시뮬레이터 명령 (`coin-simulator/`에서 실행)

- 의존성 설치: `npm install`
- 개발 서버: `npm run dev`
- 프로덕션 빌드: `npm run build`
- 실행: `npm run start` (빌드 후)
- 린트: `npm run lint`
- 단위 테스트 전체: `npm run test` (Vitest, `coin-simulator/tests/`)
- 단위 테스트 하나만: `npx vitest run tests/engine.test.ts -t "지정가"`
- E2E 테스트: `npm run e2e` (Playwright, `coin-simulator/e2e/`, 데스크톱·모바일 두 뷰포트, 개발 서버를 3100 포트로 자동 실행). 사전 설치된 Chromium을 쓰려면 `PW_CHROMIUM_PATH=/opt/pw-browsers/chromium-1243/chrome-linux64/chrome`를 지정합니다. 배포 워크플로(`pages.yml`)에는 아직 포함하지 않았습니다.

## 체결 엔진 (`coin-simulator/src/engine/`)

- `types.ts`: 계좌, 주문, 체결 타입. `constants.ts`: 수수료율(0.05%)과 허용 오차.
- `account.ts`: `executeFill`이 모든 체결의 단일 입구입니다. 잔고와 평균 단가, 실현 손익은 여기서만 바뀝니다.
- `orders.ts`: 시장가, 지정가 등록(대기 중 주문이 쓰는 현금·수량 제외), 취소, 손절·익절 설정.
- `matching.ts`: `advance(acc, candle, idx)`가 한 봉을 진행합니다. 보호 주문을 먼저 보고, 그다음 지정가를 등록 순서대로 판정합니다.
- `indicators.ts`: `sma`, `ema`, `rsi`. 인덱스 i의 값은 `values[0..i]`만 사용하므로(미래 데이터 차단), 리플레이 시점까지의 종가만 넘기세요. 계산 전 구간은 `null`입니다.
- `metrics.ts`: `summarize`가 총수익률, 최대 낙폭, 승률, 손익비를 계산합니다. 포지션을 열어 전량 청산할 때까지를 한 거래로 셉니다.
- 모든 함수는 계좌를 바꾸지 않고 새 객체를 반환합니다. 엔진에는 React나 브라우저 API를 쓰지 않습니다.
- `strategy.ts`: 전략 타입(`onBar` → `BUY`/`SELL_ALL`/`PROTECT` 액션), `applyActions`, `runStrategyBar`, `runBacktest`, `buyAndHoldPct`. 전략은 `candles[0..idx]`만 받습니다(러너가 잘라서 전달).
- `strategies.ts`: 내장 전략(`sma-cross`, `rsi-reversion`)과 파라미터 정의(`ParamSpec`). 전략 주문은 현재 봉 종가에 시장가로 체결합니다.
- 봉마다 실행 순서는 라이브 리플레이와 백테스트 모두 `advance`(보호 주문 → 지정가) → 전략 `onBar`입니다. 백테스트는 전체 구간(미래 봉 포함)을 계산하므로 리플레이 화면과 분리해 표시합니다.

## 저장 (`coin-simulator/src/persistence/`)

- `snapshot.ts`: 저장 형식(`Snapshot`, 버전 1)과 `validateSnapshot`. 저장본은 읽을 때마다 검증하고, 어긋나면 버리고 새 세션으로 시작합니다. 형식을 바꾸면 `SNAPSHOT_VERSION`을 올리세요.
- `db.ts`: Dexie `coin-simulator` DB의 `kv` 테이블에 키 `session` 하나로 저장합니다. IndexedDB를 못 쓰는 환경에서는 오류를 삼킵니다.
- `sync.ts`: `startPersistence()`가 시작 시 복원하고, 변경을 300ms 디바운스로 저장합니다(숨김·pagehide 때 즉시 저장). 대시보드에서만 호출합니다.
- 저장 대상은 진행 위치, 계좌, 자산 곡선, 속도, 전략 선택·파라미터입니다. 봉 데이터는 시드로 다시 만들므로 저장하지 않고, 재생 여부·안내·백테스트 결과도 저장하지 않습니다.
- 봉 생성 로직(시드·개수)을 바꾸면 기존 저장본이 맞지 않으니 `SNAPSHOT_VERSION`도 함께 올립니다.
