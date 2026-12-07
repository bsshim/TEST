import { create } from 'zustand';
import { generateCandles } from '@/data/candles';
import {
  advance,
  cancelOrder,
  createAccount,
  equity,
  placeLimitOrder,
  placeMarketOrder,
  setProtection,
  type Account,
  type Candle,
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

  step: () => void;
  togglePlay: () => void;
  cycleSpeed: () => void;
  reset: () => void;
  submitMarket: (side: Side, qty: number) => void;
  submitLimit: (side: Side, price: number, qty: number) => void;
  cancelPending: (orderId: number) => void;
  protect: (stop: number | null, take: number | null) => void;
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
      const { account, rejections } = advance(s.account, candle, idx);
      set({
        idx,
        account,
        equityHistory: [...s.equityHistory, equity(account, candle.c)],
        notice:
          rejections.length > 0
            ? { text: rejections.map((r) => REASON_TEXT[r.reason]).join(' '), tone: 'warn' }
            : s.notice,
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
  };
});

/** 현재 시점까지의 봉만 반환합니다. 화면은 이 함수로만 봉 데이터를 읽어야 미래 정보가 새지 않습니다. */
export function visibleCandles(state: Pick<SimState, 'candles' | 'idx'>): Candle[] {
  return state.candles.slice(0, state.idx + 1);
}
