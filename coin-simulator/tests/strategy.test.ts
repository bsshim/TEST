import { describe, expect, it } from 'vitest';
import { generateCandles } from '../src/data/candles';
import {
  FEE_RATE,
  applyActions,
  buyAndHoldPct,
  createAccount,
  createStrategy,
  defaultParams,
  findStrategy,
  resolveParams,
  rsi,
  runBacktest,
  STRATEGIES,
  type Candle,
  type Strategy,
  type StrategyContext,
} from '../src/engine';

/** 종가 배열로 시가·고가·저가·종가가 같은 봉을 만듭니다. */
const flat = (closes: number[]): Candle[] =>
  closes.map((c, i) => ({ t: i * 3_600_000, o: c, h: c, l: c, c }));

describe('applyActions', () => {
  const candle: Candle = { t: 0, o: 100, h: 100, l: 100, c: 100 };

  it('BUY는 수수료를 포함해도 현금 비중을 넘지 않게 수량을 내림한다', () => {
    const acc = createAccount(1_000_000);
    const r = applyActions(acc, candle, 0, [{ kind: 'BUY', cashFraction: 0.5 }]);
    const spent = acc.cash - r.account.cash;
    expect(r.executed[0].kind).toBe('BUY');
    expect(spent).toBeLessThanOrEqual(500_000 + 1e-6);
    expect(spent).toBeGreaterThan(499_000);
    // 수량은 소수점 4자리
    expect(Math.round(r.account.qty * 1e4)).toBeCloseTo(r.account.qty * 1e4, 6);
  });

  it('현금이 너무 적어 수량이 0.0001 미만이면 거부 사유를 남기고 넘어간다', () => {
    // 5원으로 10만 원짜리 코인을 사면 0.00005개 → 최소 단위(0.0001) 미만
    const acc = createAccount(5);
    const pricey: Candle = { t: 0, o: 100_000, h: 100_000, l: 100_000, c: 100_000 };
    const r = applyActions(acc, pricey, 0, [{ kind: 'BUY', cashFraction: 1 }]);
    expect(r.account.qty).toBe(0);
    expect(r.rejections).toEqual(['INSUFFICIENT_CASH']);
  });

  it('SELL_ALL은 전량 매도하고, 보유가 없으면 아무것도 하지 않는다', () => {
    const bought = applyActions(createAccount(1_000_000), candle, 0, [
      { kind: 'BUY', cashFraction: 1 },
    ]).account;
    const sold = applyActions(bought, candle, 1, [{ kind: 'SELL_ALL' }]);
    expect(sold.account.qty).toBe(0);
    expect(sold.executed[0].kind).toBe('SELL_ALL');

    const none = applyActions(createAccount(1000), candle, 0, [{ kind: 'SELL_ALL' }]);
    expect(none.executed).toHaveLength(0);
    expect(none.rejections).toHaveLength(0);
  });

  it('PROTECT는 현재가 기준 비율로 손절·익절가를 설정한다', () => {
    const bought = applyActions(createAccount(1_000_000), candle, 0, [
      { kind: 'BUY', cashFraction: 1 },
    ]).account;
    const r = applyActions(bought, candle, 0, [{ kind: 'PROTECT', stopPct: 5, takePct: 10 }]);
    expect(r.account.stop).toBe(95);
    expect(r.account.take).toBe(110);
  });

  it('PROTECT의 두 값이 모두 0이면 설정하지 않는다', () => {
    const r = applyActions(createAccount(1000), candle, 0, [{ kind: 'PROTECT', stopPct: 0, takePct: 0 }]);
    expect(r.executed).toHaveLength(0);
    expect(r.rejections).toHaveLength(0);
  });

  it('보유 없이 PROTECT하면 NO_POSITION으로 거부한다', () => {
    const r = applyActions(createAccount(1000), candle, 0, [{ kind: 'PROTECT', stopPct: 5, takePct: 0 }]);
    expect(r.rejections).toEqual(['NO_POSITION']);
  });
});

describe('이동평균 교차 전략', () => {
  // 횡보 후 상승(골든크로스) 뒤 하락(데드크로스)
  const closes = [10, 10, 10, 10, 10, 10, 11, 12, 13, 14, 15, 16, 15, 14, 13, 12, 11, 10];
  const candles = flat(closes);
  const strategy = createStrategy('sma-cross', {
    fast: 2,
    slow: 4,
    buyPct: 100,
    stopPct: 0,
    takePct: 0,
  });

  it('골든크로스 봉에서 매수하고 데드크로스 봉에서 전량 매도한다', () => {
    const r = runBacktest(candles, strategy, { startIdx: 4, initialCash: 1_000_000 });
    const fills = r.account.fills;
    expect(fills.map((f) => [f.side, f.idx])).toEqual([
      ['BUY', 6],
      ['SELL', 13],
    ]);
    expect(r.account.qty).toBe(0);
    expect(r.metrics.closedTrades).toBe(1);
    expect(r.metrics.winRate).toBe(1);
  });

  it('보유 중이 아니면 데드크로스에서 아무것도 하지 않는다', () => {
    // 하락 구간에서 시작: 처음부터 단기 < 장기
    const falling = flat([20, 19, 18, 17, 16, 15, 14, 13, 12, 11]);
    const r = runBacktest(falling, strategy, { startIdx: 4, initialCash: 1_000_000 });
    expect(r.account.fills).toHaveLength(0);
  });

  it('단기 기간이 장기 기간 이상이면 장기를 단기 + 1로 보정한다', () => {
    const odd = createStrategy('sma-cross', { fast: 5, slow: 3, buyPct: 100, stopPct: 0, takePct: 0 });
    const ctx: StrategyContext = {
      idx: 9,
      candles: candles.slice(0, 10),
      account: createAccount(1000),
    };
    expect(() => odd.onBar(ctx)).not.toThrow();
  });
});

describe('RSI 전략', () => {
  const candles = generateCandles();
  const params = { period: 14, buyBelow: 40, sellAbove: 60, buyPct: 50, stopPct: 0, takePct: 0 };
  const strategy = createStrategy('rsi-reversion', params);

  it('매수는 RSI 기준 미만에서, 매도는 기준 초과에서만 일어난다', () => {
    const r = runBacktest(candles, strategy, { startIdx: 60, initialCash: 10_000_000 });
    const values = rsi(
      candles.map((c) => c.c),
      14,
    );
    expect(r.account.fills.length).toBeGreaterThan(0);
    for (const f of r.account.fills) {
      const v = values[f.idx] as number;
      if (f.side === 'BUY') expect(v).toBeLessThan(40);
      else expect(v).toBeGreaterThan(60);
    }
  });
});

describe('백테스트 실행기', () => {
  it('전략에는 현재 봉까지만 전달된다 (미래 봉 차단)', () => {
    const candles = generateCandles({ count: 80 });
    const seen: [number, number][] = [];
    const spy: Strategy = {
      onBar(ctx) {
        seen.push([ctx.idx, ctx.candles.length]);
        return [];
      },
    };
    runBacktest(candles, spy, { startIdx: 20, initialCash: 1_000_000 });
    expect(seen.length).toBe(59);
    for (const [idx, length] of seen) expect(length).toBe(idx + 1);
  });

  it('뒤쪽 봉을 잘라내도 앞쪽 체결은 같다 (미래 데이터 비의존)', () => {
    const candles = generateCandles();
    const strategy = createStrategy('sma-cross', { fast: 5, slow: 15, buyPct: 50, stopPct: 5, takePct: 10 });
    const full = runBacktest(candles, strategy, { startIdx: 60, initialCash: 10_000_000 });
    const cutIdx = 180;
    const partial = runBacktest(candles, strategy, { startIdx: 60, endIdx: cutIdx, initialCash: 10_000_000 });

    const fullPrefix = full.account.fills.filter((f) => f.idx <= cutIdx);
    expect(partial.account.fills).toEqual(fullPrefix);
    expect(partial.equityHistory).toEqual(full.equityHistory.slice(0, cutIdx + 1));
  });

  it('같은 입력이면 결과가 항상 같다 (재현성)', () => {
    const candles = generateCandles();
    const strategy = createStrategy('rsi-reversion', {});
    const a = runBacktest(candles, strategy, { startIdx: 60, initialCash: 10_000_000 });
    const b = runBacktest(candles, strategy, { startIdx: 60, initialCash: 10_000_000 });
    expect(a).toEqual(b);
  });

  it('자산 곡선 길이는 구간 끝 인덱스 + 1이고, 시작 전 구간은 초기 자산이다', () => {
    const candles = generateCandles({ count: 100 });
    const strategy = createStrategy('sma-cross', {});
    const r = runBacktest(candles, strategy, { startIdx: 50, initialCash: 1_000_000 });
    expect(r.equityHistory).toHaveLength(100);
    expect(r.equityHistory.slice(0, 51).every((v) => v === 1_000_000)).toBe(true);
  });

  it('자산은 현금 + 보유 평가금액으로 계산되어 수수료만큼만 줄어든다', () => {
    const candles = flat([100, 100, 100, 100]);
    const buyOnce: Strategy = {
      onBar: ({ account }) => (account.qty === 0 ? [{ kind: 'BUY', cashFraction: 1 }] : []),
    };
    const r = runBacktest(candles, buyOnce, { startIdx: 0, initialCash: 1_000_000 });
    const loss = 1_000_000 - r.equityHistory[3];
    // 가격이 그대로이므로 손실은 매수 수수료 정도
    expect(loss).toBeGreaterThan(0);
    expect(loss).toBeLessThanOrEqual(1_000_000 * FEE_RATE + 1);
  });
});

describe('buyAndHoldPct', () => {
  it('구간의 가격 수익률(%)을 계산한다', () => {
    const candles = flat([100, 110, 121]);
    expect(buyAndHoldPct(candles, 0)).toBeCloseTo(21, 10);
    expect(buyAndHoldPct(candles, 0, 1)).toBeCloseTo(10, 10);
  });
});

describe('전략 목록과 파라미터', () => {
  it('모든 전략에 기본 파라미터가 있고 알 수 없는 id는 오류를 던진다', () => {
    for (const def of STRATEGIES) {
      const params = defaultParams(def);
      expect(Object.keys(params).length).toBe(def.params.length);
      expect(() => createStrategy(def.id, params)).not.toThrow();
    }
    expect(() => createStrategy('nope', {})).toThrow();
    expect(findStrategy('nope')).toBeUndefined();
  });

  it('범위를 벗어난 값은 범위 안으로 맞추고, 없는 값은 기본값을 쓴다', () => {
    const def = findStrategy('sma-cross')!;
    const resolved = resolveParams(def, { fast: 9999, slow: -5, buyPct: Number.NaN });
    expect(resolved.fast).toBe(50);
    expect(resolved.slow).toBe(3);
    expect(resolved.buyPct).toBe(50);
  });
});
