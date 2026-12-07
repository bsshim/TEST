import { EPS, FEE_RATE } from './constants';
import type { Account, Fill, FillKind, RejectReason, Result, Side } from './types';

const fail = <T>(reason: RejectReason): Result<T> => ({ ok: false, reason });
const ok = <T>(value: T): Result<T> => ({ ok: true, value });

export function createAccount(initialCash: number): Account {
  return {
    cash: initialCash,
    qty: 0,
    avg: 0,
    realized: 0,
    fees: 0,
    pending: [],
    stop: null,
    take: null,
    fills: [],
    nextOrderId: 1,
  };
}

export interface FillRequest {
  side: Side;
  price: number;
  qty: number;
  kind: FillKind;
  idx: number;
  time: number;
}

/**
 * 체결 하나를 계좌에 반영합니다.
 * - 매수: 수수료를 포함한 비용을 평균 단가에 넣습니다.
 * - 매도: (체결가 - 평균 단가) × 수량 - 수수료를 실현 손익으로 기록합니다.
 * - 전량 매도하면 보유 상태와 보호 주문을 초기화합니다.
 */
export function executeFill(acc: Account, req: FillRequest): Result<Account> {
  if (!(req.qty > EPS)) return fail('INVALID_QTY');
  if (!(req.price > 0)) return fail('INVALID_PRICE');

  const notional = req.price * req.qty;
  const fee = notional * FEE_RATE;
  const fill: Fill = {
    idx: req.idx,
    time: req.time,
    side: req.side,
    kind: req.kind,
    price: req.price,
    qty: req.qty,
    fee,
  };

  if (req.side === 'BUY') {
    const cost = notional + fee;
    if (cost > acc.cash + EPS) return fail('INSUFFICIENT_CASH');
    const qty = acc.qty + req.qty;
    return ok({
      ...acc,
      cash: acc.cash - cost,
      qty,
      avg: (acc.avg * acc.qty + cost) / qty,
      fees: acc.fees + fee,
      fills: [...acc.fills, fill],
    });
  }

  if (req.qty > acc.qty + EPS) return fail('INSUFFICIENT_QTY');
  const qty = acc.qty - req.qty;
  const closed = qty <= EPS;
  return ok({
    ...acc,
    cash: acc.cash + notional - fee,
    qty: closed ? 0 : qty,
    avg: closed ? 0 : acc.avg,
    realized: acc.realized + (req.price - acc.avg) * req.qty - fee,
    fees: acc.fees + fee,
    stop: closed ? null : acc.stop,
    take: closed ? null : acc.take,
    fills: [...acc.fills, fill],
  });
}

/** 현재 가격 기준 총자산 (현금 + 보유 평가금액). */
export function equity(acc: Account, price: number): number {
  return acc.cash + acc.qty * price;
}

/** 현재 가격 기준 미실현 손익. 보유가 없으면 0입니다. */
export function unrealizedPnl(acc: Account, price: number): number {
  return acc.qty > EPS ? acc.qty * (price - acc.avg) : 0;
}
