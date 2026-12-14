import { create } from 'zustand';
import { generateCandles } from '@/data/candles';
import type { Snapshot } from '@/persistence/snapshot';
import {
  advance,
  buyAndHoldPct,
  cancelOrder,
  createAccount,
  createStrategy,
  defaultParams,
  equity,
  findStrategy,
  placeLimitOrder,
  placeMarketOrder,
  runBacktest,
  runStrategyBar,
  setProtection,
  type Account,
  type Candle,
  type ExecutedAction,
  type PerformanceMetrics,
  type RejectReason,
  type Result,
  type Side,
} from '@/engine';

export const START_CASH = 10_000_000;
export const SPEEDS = [1, 2, 4, 8] as const;
/** 리플레이 시작 시점. 그 이전 봉은 차트 과거 구간으로 이미 "지나간" 것으로 봅니다. */
export const INITIAL_IDX = 60;

export type Tone = 'ok' | 'warn' | 'error';
export interface Notice {
  text: string;
  tone: Tone;
}

const CANDLES = generateCandles();

const REASON_TEXT: Record<RejectReason, string> = {
  INVALID_QTY: '수량은 0보다 커야 합니다.',
  INVALID_PRICE: '가격은 0보다 커야 합니다.',
  INSUFFICIENT_CASH: '현금이 부족합니다.',
  INSUFFICIENT_QTY: '보유 수량이 부족합니다.',
  NO_POSITION: '보유 포지션이 없습니다.',
  INVALID_STOP: '손절가는 현재가보다 낮아야 합니다.',
  INVALID_TAKE: '익절가는 현재가보다 높아야 합니다.',
  ORDER_NOT_FOUND: '주문을 찾을 수 없습니다.',
};

/** 전체 구간 백테스트 결과. 리플레이와는 별개로, 미래 구간까지 한 번에 계산한 값입니다. */
export interface BacktestView {
  strategyName: string;
  startIdx: number;
  endIdx: number;
  metrics: PerformanceMetrics;
  finalEquity: number;
  /** 같은 구간을 그냥 들고 있었을 때의 가격 수익률(%) */
  buyHoldPct: number;
}

function describeExecuted(executed: ExecutedAction[]): string {
  return executed
    .map((e) => {
      if (e.kind === 'BUY') return `전략 매수 ${e.qty} BTC`;
      if (e.kind === 'SELL_ALL') return `전략 매도 ${e.qty} BTC`;
      return '손절·익절 설정';
    })
    .join(' · ');
}

export interface SimState {
  candles: Candle[];
  /** 현재 리플레이 봉 인덱스. 이 봉까지만 화면에 보여줍니다. */
  idx: number;
  account: Account;
  /** equityHistory[i]는 봉 i 종가 기준 총자산입니다. 길이는 idx + 1입니다. */
  equityHistory: number[];
  playing: boolean;
  speedIndex: number;
  notice: Notice | null;
  /** 선택한 전략 id. null이면 수동 매매만 합니다. */
  strategyId: string | null;
  strategyParams: Record<string, number>;
  backtest: BacktestView | null;

  step: () => void;
  togglePlay: () => void;
  cycleSpeed: () => void;
  reset: () => void;
  submitMarket: (side: Side, qty: number) => void;
  submitLimit: (side: Side, price: number, qty: number) => void;
  cancelPending: (orderId: number) => void;
  protect: (stop: number | null, take: number | null) => void;
  selectStrategy: (id: string | null) => void;
  setStrategyParam: (key: string, value: number) => void;
  backtestAll: () => void;
  /** 저장된 세션을 복원합니다. 검증을 통과한 스냅샷만 넘겨야 합니다. */
  hydrate: (snap: Snapshot) => void;
}

function freshReplay() {
  return {
    candles: CANDLES,
    idx: INITIAL_IDX,
    account: createAccount(START_CASH),
    equityHistory: Array.from({ length: INITIAL_IDX + 1 }, () => START_CASH),
    playing: false,
    speedIndex: 0,
    notice: null,
    strategyId: null as string | null,
    strategyParams: {} as Record<string, number>,
    backtest: null as BacktestView | null,
  };
}

export const useSimStore = create<SimState>()((set, get) => {
  /** 계좌 변경 결과를 반영합니다. 실패하면 상태는 그대로 두고 오류 메시지만 냅니다. */
  const commit = (result: Result<Account>, okText: string) => {
    if (!result.ok) {
      set({ notice: { text: REASON_TEXT[result.reason], tone: 'error' } });
      return;
    }
    const s = get();
    const price = s.candles[s.idx].c;
    const history = [...s.equityHistory];
    history[s.idx] = equity(result.value, price);
    set({ account: result.value, equityHistory: history, notice: { text: okText, tone: 'ok' } });
  };

  return {
    ...freshReplay(),

    step: () => {
      const s = get();
      if (s.idx >= s.candles.length - 1) {
        set({ playing: false });
        return;
      }
      const idx = s.idx + 1;
      const candle = s.candles[idx];
      const advanced = advance(s.account, candle, idx);
      let account = advanced.account;
      let notice: Notice | null =
        advanced.rejections.length > 0
          ? { text: advanced.rejections.map((r) => REASON_TEXT[r.reason]).join(' '), tone: 'warn' }
          : s.notice;

      // 보호·지정가 판정이 끝난 뒤에 전략이 현재 봉까지의 데이터로 판단합니다.
      if (s.strategyId) {
        const strategy = createStrategy(s.strategyId, s.strategyParams);
        const ran = runStrategyBar(account, strategy, s.candles, idx);
        account = ran.account;
        if (ran.executed.length > 0) {
          notice = { text: describeExecuted(ran.executed), tone: 'ok' };
        } else if (ran.rejections.length > 0) {
          notice = { text: `전략 주문 실패: ${REASON_TEXT[ran.rejections[0]]}`, tone: 'warn' };
        }
      }

      set({
        idx,
        account,
        equityHistory: [...s.equityHistory, equity(account, candle.c)],
        notice,
      });
    },

    togglePlay: () => set((s) => ({ playing: !s.playing })),

    cycleSpeed: () => set((s) => ({ speedIndex: (s.speedIndex + 1) % SPEEDS.length })),

    reset: () => set({ ...freshReplay(), notice: { text: '초기화되었습니다.', tone: 'ok' } }),

    submitMarket: (side, qty) => {
      const s = get();
      const result = placeMarketOrder(s.account, s.candles[s.idx], s.idx, side, qty);
      commit(result, `${side === 'BUY' ? '매수' : '매도'} 체결: ${qty} BTC`);
    },

    submitLimit: (side, price, qty) => {
      const s = get();
      const result = placeLimitOrder(s.account, s.idx, side, price, qty);
      if (!result.ok) {
        set({ notice: { text: REASON_TEXT[result.reason], tone: 'error' } });
        return;
      }
      set({ account: result.value, notice: { text: '지정가 주문이 접수되었습니다.', tone: 'ok' } });
    },

    cancelPending: (orderId) => {
      const s = get();
      const result = cancelOrder(s.account, orderId);
      if (!result.ok) {
        set({ notice: { text: REASON_TEXT[result.reason], tone: 'error' } });
        return;
      }
      set({ account: result.value, notice: { text: '주문을 취소했습니다.', tone: 'ok' } });
    },

    protect: (stop, take) => {
      const s = get();
      const result = setProtection(s.account, s.candles[s.idx].c, stop, take);
      if (!result.ok) {
        set({ notice: { text: REASON_TEXT[result.reason], tone: 'error' } });
        return;
      }
      set({ account: result.value, notice: { text: '손절·익절을 설정했습니다.', tone: 'ok' } });
    },

    selectStrategy: (id) => {
      if (id === null) {
        set({ strategyId: null, strategyParams: {}, backtest: null });
        return;
      }
      const def = findStrategy(id);
      if (!def) {
        set({ notice: { text: '알 수 없는 전략입니다.', tone: 'error' } });
        return;
      }
      set({ strategyId: id, strategyParams: defaultParams(def), backtest: null });
    },

    setStrategyParam: (key, value) => {
      const s = get();
      if (!s.strategyId) return;
      set({ strategyParams: { ...s.strategyParams, [key]: value }, backtest: null });
    },

    hydrate: (snap) =>
      set({
        idx: snap.idx,
        account: snap.account,
        equityHistory: snap.equityHistory,
        speedIndex: snap.speedIndex,
        strategyId: snap.strategyId,
        strategyParams: snap.strategyParams,
        playing: false,
        backtest: null,
        notice: { text: '이전 진행 상황을 불러왔습니다.', tone: 'ok' },
      }),

    backtestAll: () => {
      const s = get();
      const def = s.strategyId ? findStrategy(s.strategyId) : undefined;
      if (!s.strategyId || !def) {
        set({ notice: { text: '먼저 전략을 선택하세요.', tone: 'error' } });
        return;
      }
      const endIdx = s.candles.length - 1;
      const strategy = createStrategy(s.strategyId, s.strategyParams);
      const result = runBacktest(s.candles, strategy, { startIdx: INITIAL_IDX, endIdx, initialCash: START_CASH });
      set({
        backtest: {
          strategyName: def.name,
          startIdx: INITIAL_IDX,
          endIdx,
          metrics: result.metrics,
          finalEquity: result.equityHistory[result.equityHistory.length - 1],
          buyHoldPct: buyAndHoldPct(s.candles, INITIAL_IDX, endIdx),
        },
      });
    },
  };
});

/** 현재 시점까지의 봉만 반환합니다. 화면은 이 함수로만 봉 데이터를 읽어야 미래 정보가 새지 않습니다. */
export function visibleCandles(state: Pick<SimState, 'candles' | 'idx'>): Candle[] {
  return state.candles.slice(0, state.idx + 1);
}
