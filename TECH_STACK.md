# 코인 트레이딩 시뮬레이터 기술 스택

## 1. 개요

MVP는 **백엔드 없이 브라우저에서 동작하는 정적 웹앱**으로 구현합니다.
체결 엔진을 UI와 분리된 순수 TypeScript 모듈로 만들어 테스트하기 쉽게 하고,
이후 서버나 Python 전략을 추가할 때도 엔진을 그대로 재사용할 수 있도록 합니다.

## 2. 추천 스택 (MVP)

| 영역 | 선택 | 선택 이유 |
|---|---|---|
| 언어 | TypeScript | 주문, 체결, 손익 등 타입 안정성이 중요한 도메인에 적합합니다. |
| 프레임워크 · 빌드 | Next.js (App Router) | React 기반 풀스택 프레임워크입니다. 개발 서버, 빌드, 정적 내보내기를 기본 제공합니다. 프로젝트 경로는 `coin-simulator/`입니다. |
| UI 프레임워크 | React | 패널이 많고 상태가 복잡한 대시보드에 적합하며, 자료와 생태계가 가장 풍부합니다. |
| 상태 관리 | Zustand | 보일러플레이트가 적고, 시뮬레이션 상태를 한 곳에서 관리하기 좋습니다. |
| 차트 | TradingView Lightweight Charts | 금융 캔들차트 전용 라이브러리입니다. 매매 마커와 가격선 기능을 지원합니다. (Apache 2.0) |
| 자산 곡선 | Lightweight Charts 라인 시리즈 | 차트 라이브러리를 하나로 통일합니다. |
| 스타일 | Tailwind CSS | 대시보드 레이아웃을 빠르게 구성할 수 있습니다. |
| UI 컴포넌트 | shadcn/ui (선택) | 테이블, 폼, 버튼을 복사해 쓰는 방식이라 의존성이 적습니다. |
| 단위 테스트 | Vitest | 체결 엔진 단위 테스트에 사용합니다. (아직 미설치) |
| E2E 테스트 | Playwright | 리플레이, 주문, 차트 표시를 브라우저에서 검증합니다. |
| 린트 · 포맷 | ESLint, Prettier | 기본 코드 품질 도구입니다. |
| 패키지 관리 | pnpm | 설치가 빠르고 디스크 사용량이 적습니다. |
| 데이터 저장 | IndexedDB (Dexie.js) | 주문 내역과 세션을 브라우저에 저장합니다. 백엔드가 필요 없습니다. |
| 가격 데이터 | CSV 파일로 시작, 이후 공개 캔들 API 연동 | 초기에는 CSV로 충분하며, 이후 업비트·바이낸스 공개 API 어댑터로 교체합니다. |
| 배포 | GitHub Pages 또는 Vercel | 정적 사이트이므로 무료로 배포할 수 있습니다. |

## 3. 프로젝트 구조

```
src/
  engine/     순수 TypeScript: 체결, 수수료, 손익, 보호 주문 (UI 의존 없음)
  data/       캔들 로더 (CSV, API 어댑터)
  store/      Zustand 상태, 리플레이 시계
  ui/         React 컴포넌트 (차트, 주문 폼, 테이블)
  storage/    IndexedDB 저장
tests/
  engine.test.ts   체결 규칙 단위 테스트
e2e/               Playwright 시나리오
```

원칙: `engine/`은 React에 의존하지 않습니다. 체결 규칙이 UI 코드에 섞이면 테스트가 어려워지고, 나중에 백엔드나 Python으로 옮기기도 어려워집니다.

## 4. 대안 비교

| 상황 | 대안 | 판단 |
|---|---|---|
| 전략을 Python으로 작성하고 싶을 때 | FastAPI 백엔드 + pandas 백테스트 | 2차 단계에서 도입합니다. MVP에는 과합니다. |
| 서버 기능이 필요해질 때 | Next.js 서버 기능 또는 별도 API 서버 | MVP는 서버 기능 없이 시작합니다. 필요해지면 Route Handler 또는 별도 API 서버를 검토합니다. |
| 프레임워크 없이 진행할 때 | 바닐라 JS 프로토타입 | 빠르게 만들 수 있으나 패널이 늘면 상태 관리가 어려워집니다. |
| 다중 사용자, 로그인이 필요할 때 | Supabase 또는 Postgres + API 서버 | 3차 이후에 검토합니다. |

## 5. 단계별 도입 계획

1. **1단계**: Next.js + TypeScript 골격 구성 (완료), `engine/` 구현, Vitest로 체결 규칙 테스트
2. **2단계**: Lightweight Charts로 캔들 리플레이, 주문 폼, 포지션 패널 연결
3. **3단계**: IndexedDB 저장, 자산 곡선, Playwright E2E 테스트
4. **4단계**: 공개 API 데이터 어댑터 추가, 배포

## 6. 요약

**TypeScript + Next.js + React + Zustand + Lightweight Charts + Tailwind CSS + Vitest + Playwright**를 사용하고, MVP에는 백엔드를 두지 않습니다.
