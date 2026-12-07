import { executeFill } from './account';
import { EPS } from './constants';
import type { Account, Candle, RejectReason } from './types';

export interface Rejection {
  orderId: number | null;
  reason: RejectReason;
}

export interface AdvanceResult {
  account: Account;
  rejections: Rejection[];
}

/**
 * 리플레이를 한 봉 진행합니다. 호출 순서는 다음과 같습니다.
 *  1. 보유 중이면 손절·익절을 판정합니다. 한 봉에서 둘 다 닿으면 손절을 우선합니다.
 *  2. 대기 중인 지정가 주문을 등록 순서대로 판정합니다.
 *
 * 체결가 규칙 (갭을 반영합니다):
 *  - 매수 지정가: min(지정가, 시가). 시가가 지정가보다 낮으면 시가에 체결됩니다.
 *  - 매도 지정가: max(지정가, 시가). 시가가 지정가보다 높으면 시가에 체결됩니다.
 *  - 손절: min(손절가, 시가). 갭 하락이면 시가에 체결됩니다.
 *  - 익절: max(익절가, 시가). 갭 상승이면 시가에 체결됩니다.
 *
 * 이 함수는 미래 봉을 보지 않습니다. 입력된 candle 하나만 사용합니다.
 */
export function advance(acc: Account, candle: Candle, idx: number): AdvanceResult {
  let state = acc;
  const rejections: Rejection[] = [];

  if (state.qty > EPS) {
    if (state.stop !== null && candle.l <= state.stop) {
      const r = executeFill(state, {
        side: 'SELL',
        price: Math.min(state.stop, candle.o),
        qty: state.qty,
        kind: 'STOP',
        idx,
        time: candle.t,
      });
      if (r.ok) state = r.value;
      else rejections.push({ orderId: null, reason: r.reason });
    } else if (state.take !== null && candle.h >= state.take) {
      const r = executeFill(state, {
        side: 'SELL',
        price: Math.max(state.take, candle.o),
        qty: state.qty,
        kind: 'TAKE',
        idx,
        time: candle.t,
      });
      if (r.ok) state = r.value;
      else rejections.push({ orderId: null, reason: r.reason });
    }
  }

  const remaining = [];
  for (const order of state.pending) {
    const hit = order.side === 'BUY' ? candle.l <= order.price : candle.h >= order.price;
    if (!hit) {
      remaining.push(order);
      continue;
    }
    const price =
      order.side === 'BUY' ? Math.min(order.price, candle.o) : Math.max(order.price, candle.o);
    const r = executeFill(state, {
      side: order.side,
      price,
      qty: order.qty,
      kind: 'LIMIT',
      idx,
      time: candle.t,
    });
    if (r.ok) state = r.value;
    else rejections.push({ orderId: order.id, reason: r.reason });
  }

  return { account: { ...state, pending: remaining }, rejections };
}
