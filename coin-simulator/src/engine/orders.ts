import { executeFill } from './account';
import { EPS, FEE_RATE } from './constants';
import type { Account, Candle, Result, Side } from './types';

/** 현재 봉의 종가로 즉시 체결하는 시장가 주문입니다. */
export function placeMarketOrder(
  acc: Account,
  candle: Candle,
  idx: number,
  side: Side,
  qty: number,
): Result<Account> {
  return executeFill(acc, { side, price: candle.c, qty, kind: 'MARKET', idx, time: candle.t });
}

/**
 * 지정가 주문을 대기열에 넣습니다. 체결은 advance()에서 판정합니다.
 * 대기 중인 주문이 쓰는 현금과 수량을 제외하고 잔고를 검사합니다.
 */
export function placeLimitOrder(
  acc: Account,
  idx: number,
  side: Side,
  price: number,
  qty: number,
): Result<Account> {
  if (!(qty > EPS)) return { ok: false, reason: 'INVALID_QTY' };
  if (!(price > 0)) return { ok: false, reason: 'INVALID_PRICE' };

  if (side === 'BUY') {
    const reservedCash = acc.pending
      .filter((o) => o.side === 'BUY')
      .reduce((sum, o) => sum + o.price * o.qty * (1 + FEE_RATE), 0);
    if (price * qty * (1 + FEE_RATE) > acc.cash - reservedCash + EPS) {
      return { ok: false, reason: 'INSUFFICIENT_CASH' };
    }
  } else {
    const reservedQty = acc.pending
      .filter((o) => o.side === 'SELL')
      .reduce((sum, o) => sum + o.qty, 0);
    if (qty > acc.qty - reservedQty + EPS) return { ok: false, reason: 'INSUFFICIENT_QTY' };
  }

  return {
    ok: true,
    value: {
      ...acc,
      pending: [...acc.pending, { id: acc.nextOrderId, side, price, qty, createdIdx: idx }],
      nextOrderId: acc.nextOrderId + 1,
    },
  };
}

/** 대기 중인 지정가 주문을 취소합니다. */
export function cancelOrder(acc: Account, orderId: number): Result<Account> {
  if (!acc.pending.some((o) => o.id === orderId)) return { ok: false, reason: 'ORDER_NOT_FOUND' };
  return { ok: true, value: { ...acc, pending: acc.pending.filter((o) => o.id !== orderId) } };
}

/**
 * 보유 포지션의 손절가와 익절가를 설정합니다.
 * null을 넘기면 해당 보호 주문을 해제합니다.
 * 손절가는 현재가보다 낮고, 익절가는 현재가보다 높아야 합니다.
 */
export function setProtection(
  acc: Account,
  currentPrice: number,
  stop: number | null,
  take: number | null,
): Result<Account> {
  if (!(acc.qty > EPS)) return { ok: false, reason: 'NO_POSITION' };
  if (stop !== null && !(stop > 0 && stop < currentPrice)) return { ok: false, reason: 'INVALID_STOP' };
  if (take !== null && !(take > currentPrice)) return { ok: false, reason: 'INVALID_TAKE' };
  return { ok: true, value: { ...acc, stop, take } };
}
