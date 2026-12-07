import { describe, expect, it } from 'vitest';
import {
  advance,
  cancelOrder,
  createAccount,
  equity,
  placeLimitOrder,
  placeMarketOrder,
  setProtection,
  unrealizedPnl,
  type Account,
  type Candle,
} from '../src/engine';

const bar = (o: number, h: number, l: number, c: number, t = 0): Candle => ({ t, o, h, l, c });

/** 가격 100에 1개를 시장가 매수한 계좌 (수수료 포함 평균 단가 100.05). */
function holdOne(cash = 1_000_000): Account {
  const r = placeMarketOrder(createAccount(cash), bar(100, 100, 100, 100), 0, 'BUY', 1);
  if (!r.ok) throw new Error('setup failed');
  return r.value;
}

describe('시장가 주문', () => {
  it('현재 봉 종가에 체결하고 수수료를 포함해 평균 단가를 계산한다', () => {
    const r = placeMarketOrder(createAccount(1_000_000), bar(100, 101, 99, 100.5), 0, 'BUY', 1);
    if (!r.ok) throw new Error('expected ok');
    const acc = r.value;

    expect(acc.qty).toBe(1);
    // 종가 100.5 기준 체결. 수수료 0.05% = 0.05025
    expect(acc.cash).toBeCloseTo(1_000_000 - 100.5 - 0.05025, 6);
    expect(acc.avg).toBeCloseTo(100.5 + 0.05025, 6);
    expect(acc.fills[0]).toMatchObject({ kind: 'MARKET', side: 'BUY', price: 100.5 });
  });

  it('매도 시 (체결가 - 평균 단가) × 수량 - 수수료를 실현 손익으로 기록한다', () => {
    const acc = holdOne();
    const r = placeMarketOrder(acc, bar(110, 110, 110, 110), 1, 'SELL', 1);
    if (!r.ok) throw new Error('expected ok');

    const fee = 110 * 0.0005;
    expect(r.value.realized).toBeCloseTo((110 - acc.avg) * 1 - fee, 6);
    expect(r.value.qty).toBe(0);
    expect(r.value.avg).toBe(0);
  });

  it('현금이 부족하면 거부한다', () => {
    const r = placeMarketOrder(createAccount(100), bar(100, 100, 100, 100), 0, 'BUY', 1);
    expect(r).toEqual({ ok: false, reason: 'INSUFFICIENT_CASH' });
  });

  it('보유 수량보다 많이 팔면 거부한다', () => {
    const r = placeMarketOrder(holdOne(), bar(100, 100, 100, 100), 1, 'SELL', 2);
    expect(r).toEqual({ ok: false, reason: 'INSUFFICIENT_QTY' });
  });

  it('수량이 0 이하이면 거부한다', () => {
    const r = placeMarketOrder(createAccount(1000), bar(100, 100, 100, 100), 0, 'BUY', 0);
    expect(r).toEqual({ ok: false, reason: 'INVALID_QTY' });
  });

  it('원래 계좌 객체를 변경하지 않는다', () => {
    const acc = createAccount(1_000_000);
    placeMarketOrder(acc, bar(100, 100, 100, 100), 0, 'BUY', 1);
    expect(acc.cash).toBe(1_000_000);
    expect(acc.qty).toBe(0);
    expect(acc.fills).toHaveLength(0);
  });
});

describe('지정가 주문', () => {
  it('저가가 지정가 이하로 내려가면 체결한다 (시가가 더 낮으면 시가에 체결)', () => {
    const placed = placeLimitOrder(createAccount(1_000_000), 0, 'BUY', 95, 1);
    if (!placed.ok) throw new Error('expected ok');

    const { account, rejections } = advance(placed.value, bar(90, 100, 89, 98), 1);
    expect(rejections).toHaveLength(0);
    expect(account.pending).toHaveLength(0);
    expect(account.fills[0]).toMatchObject({ kind: 'LIMIT', price: 90 });
  });

  it('저가가 지정가에 닿지 않으면 대기 상태를 유지한다', () => {
    const placed = placeLimitOrder(createAccount(1_000_000), 0, 'BUY', 95, 1);
    if (!placed.ok) throw new Error('expected ok');

    const { account } = advance(placed.value, bar(100, 101, 96, 98), 1);
    expect(account.pending).toHaveLength(1);
    expect(account.qty).toBe(0);
  });

  it('고가가 지정가 이상으로 올라가면 매도 체결한다 (시가가 더 높으면 시가에 체결)', () => {
    const holding = holdOne();
    const placed = placeLimitOrder(holding, 0, 'SELL', 110, 1);
    if (!placed.ok) throw new Error('expected ok');

    const { account } = advance(placed.value, bar(112, 115, 111, 113), 1);
    expect(account.qty).toBe(0);
    expect(account.fills.at(-1)).toMatchObject({ kind: 'LIMIT', side: 'SELL', price: 112 });
  });

  it('미체결 잔고 계산 시 대기 중인 매수 주문의 현금을 제외한다', () => {
    const acc = createAccount(10_000);
    const first = placeLimitOrder(acc, 0, 'BUY', 100, 60); // 필요 현금 약 6003
    if (!first.ok) throw new Error('expected ok');

    const second = placeLimitOrder(first.value, 0, 'BUY', 100, 60);
    expect(second).toEqual({ ok: false, reason: 'INSUFFICIENT_CASH' });
  });

  it('대기 중인 주문을 취소할 수 있고, 없는 주문 취소는 거부한다', () => {
    const placed = placeLimitOrder(createAccount(1_000_000), 0, 'BUY', 95, 1);
    if (!placed.ok) throw new Error('expected ok');
    const id = placed.value.pending[0].id;

    const cancelled = cancelOrder(placed.value, id);
    if (!cancelled.ok) throw new Error('expected ok');
    expect(cancelled.value.pending).toHaveLength(0);

    expect(cancelOrder(placed.value, 999)).toEqual({ ok: false, reason: 'ORDER_NOT_FOUND' });
  });
});

describe('손절·익절 보호 주문', () => {
  it('손절가에 닿으면 손절가 또는 시가 중 낮은 값에 전량 매도하고 보호 주문을 해제한다', () => {
    const protectedAcc = setProtection(holdOne(), 100, 95, null);
    if (!protectedAcc.ok) throw new Error('expected ok');

    const { account } = advance(protectedAcc.value, bar(100, 101, 94, 96), 1);
    expect(account.qty).toBe(0);
    expect(account.stop).toBeNull();
    expect(account.fills.at(-1)).toMatchObject({ kind: 'STOP', price: 95 });
  });

  it('갭 하락으로 시가가 손절가 아래면 시가에 체결한다', () => {
    const protectedAcc = setProtection(holdOne(), 100, 95, null);
    if (!protectedAcc.ok) throw new Error('expected ok');

    const { account } = advance(protectedAcc.value, bar(90, 91, 89, 90), 1);
    expect(account.fills.at(-1)).toMatchObject({ kind: 'STOP', price: 90 });
  });

  it('익절가에 닿으면 익절가 또는 시가 중 높은 값에 매도한다', () => {
    const protectedAcc = setProtection(holdOne(), 100, null, 110);
    if (!protectedAcc.ok) throw new Error('expected ok');

    const { account } = advance(protectedAcc.value, bar(105, 112, 104, 108), 1);
    expect(account.qty).toBe(0);
    expect(account.fills.at(-1)).toMatchObject({ kind: 'TAKE', price: 110 });
  });

  it('한 봉에서 손절과 익절이 동시에 닿으면 손절을 우선한다', () => {
    const protectedAcc = setProtection(holdOne(), 100, 95, 110);
    if (!protectedAcc.ok) throw new Error('expected ok');

    const { account } = advance(protectedAcc.value, bar(100, 112, 94, 105), 1);
    expect(account.fills.at(-1)).toMatchObject({ kind: 'STOP', price: 95 });
  });

  it('보호 주문으로 포지션이 사라지면 대기 중인 매도 주문은 거부된다', () => {
    const holding = setProtection(holdOne(), 100, 95, null);
    if (!holding.ok) throw new Error('expected ok');
    const withSell = placeLimitOrder(holding.value, 0, 'SELL', 110, 1);
    if (!withSell.ok) throw new Error('expected ok');
    const sellId = withSell.value.pending[0].id;

    const { account, rejections } = advance(withSell.value, bar(100, 112, 94, 105), 1);
    expect(account.pending).toHaveLength(0);
    expect(rejections).toEqual([{ orderId: sellId, reason: 'INSUFFICIENT_QTY' }]);
  });

  it('손절가는 현재가보다 낮아야 하고, 익절가는 현재가보다 높아야 한다', () => {
    const holding = holdOne();
    expect(setProtection(holding, 100, 101, null)).toEqual({ ok: false, reason: 'INVALID_STOP' });
    expect(setProtection(holding, 100, null, 99)).toEqual({ ok: false, reason: 'INVALID_TAKE' });
    expect(setProtection(createAccount(1000), 100, 95, null)).toEqual({
      ok: false,
      reason: 'NO_POSITION',
    });
  });
});

describe('평가 손익', () => {
  it('총자산과 미실현 손익을 현재가 기준으로 계산한다', () => {
    const acc = holdOne(1_000_000);
    const price = 120;
    expect(equity(acc, price)).toBeCloseTo(acc.cash + 120, 6);
    expect(unrealizedPnl(acc, price)).toBeCloseTo((120 - acc.avg) * 1, 6);
    expect(unrealizedPnl(createAccount(1000), price)).toBe(0);
  });
});
