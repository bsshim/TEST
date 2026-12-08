import { describe, expect, it } from 'vitest';
import { computeTrades, maxDrawdownPct, summarize, type Fill, FEE_RATE } from '../src/engine';

const fill = (idx: number, side: 'BUY' | 'SELL', price: number, qty: number): Fill => ({
  idx,
  time: idx * 3_600_000,
  side,
  kind: 'MARKET',
  price,
  qty,
  fee: price * qty * FEE_RATE,
});

describe('computeTrades', () => {
  it('전량 청산한 시점에 한 거래로 묶고 수수료를 반영한 손익을 계산한다', () => {
    const trades = computeTrades([fill(1, 'BUY', 100, 1), fill(5, 'SELL', 110, 1)]);
    expect(trades).toHaveLength(1);
    // 평균 단가 100.05, 매도 수수료 0.055
    expect(trades[0].pnl).toBeCloseTo(110 - 100.05 - 0.055, 6);
    expect(trades[0]).toMatchObject({ entryIdx: 1, exitIdx: 5 });
  });

  it('분할 매도는 마지막 청산까지 한 거래로 합산한다', () => {
    const trades = computeTrades([
      fill(1, 'BUY', 100, 2),
      fill(3, 'SELL', 110, 1),
      fill(6, 'SELL', 120, 1),
    ]);
    expect(trades).toHaveLength(1);
    const avg = (200 + 0.1) / 2;
    expect(trades[0].pnl).toBeCloseTo((110 - avg) - 110 * FEE_RATE + (120 - avg) - 120 * FEE_RATE, 6);
    expect(trades[0].exitIdx).toBe(6);
  });

  it('아직 보유 중인 포지션은 거래로 세지 않는다', () => {
    expect(computeTrades([fill(1, 'BUY', 100, 1)])).toHaveLength(0);
    expect(computeTrades([fill(1, 'BUY', 100, 2), fill(2, 'SELL', 110, 1)])).toHaveLength(0);
  });

  it('청산 후 다시 진입하면 새 거래로 센다', () => {
    const trades = computeTrades([
      fill(1, 'BUY', 100, 1),
      fill(2, 'SELL', 110, 1),
      fill(3, 'BUY', 120, 1),
      fill(4, 'SELL', 100, 1),
    ]);
    expect(trades).toHaveLength(2);
    expect(trades[0].pnl).toBeGreaterThan(0);
    expect(trades[1].pnl).toBeLessThan(0);
  });
});

describe('maxDrawdownPct', () => {
  it('고점 대비 가장 크게 내려간 비율을 구한다', () => {
    // 고점 120 → 저점 80: 33.33%
    expect(maxDrawdownPct([100, 120, 90, 110, 80, 130])).toBeCloseTo(33.3333, 3);
  });

  it('계속 오르기만 하면 0이다', () => {
    expect(maxDrawdownPct([100, 101, 102])).toBe(0);
  });

  it('빈 배열이면 0이다', () => {
    expect(maxDrawdownPct([])).toBe(0);
  });
});

describe('summarize', () => {
  it('수익률, 승률, 손익비, 평균 보유 기간을 요약한다', () => {
    const fills = [
      fill(1, 'BUY', 100, 1),
      fill(5, 'SELL', 110, 1), // 이익
      fill(6, 'BUY', 100, 1),
      fill(8, 'SELL', 90, 1), // 손실
    ];
    const equity = [1000, 1010, 1000, 995];
    const m = summarize(fills, equity, 1000);

    expect(m.closedTrades).toBe(2);
    expect(m.wins).toBe(1);
    expect(m.losses).toBe(1);
    expect(m.winRate).toBe(0.5);
    expect(m.totalReturnPct).toBeCloseTo(-0.5, 6);
    expect(m.avgHoldBars).toBe((4 + 2) / 2);
    expect(m.profitFactor).toBeCloseTo(9.895 / 10.095, 3);
  });

  it('거래가 없으면 비율 지표는 null이다', () => {
    const m = summarize([], [1000, 1000], 1000);
    expect(m.winRate).toBeNull();
    expect(m.profitFactor).toBeNull();
    expect(m.avgHoldBars).toBeNull();
    expect(m.totalReturnPct).toBe(0);
  });

  it('손실 거래가 없으면 손익비는 null이다', () => {
    const m = summarize([fill(1, 'BUY', 100, 1), fill(2, 'SELL', 110, 1)], [1000, 1010], 1000);
    expect(m.profitFactor).toBeNull();
    expect(m.winRate).toBe(1);
  });
});
