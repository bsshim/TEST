import { describe, expect, it } from 'vitest';
import { ema, rsi, sma } from '../src/engine';

describe('sma', () => {
  it('period개가 모이는 인덱스부터 평균을 낸다', () => {
    expect(sma([1, 2, 3, 4, 5], 3)).toEqual([null, null, 2, 3, 4]);
  });

  it('데이터가 period보다 적으면 모두 null이다', () => {
    expect(sma([1, 2], 3)).toEqual([null, null]);
  });

  it('period가 1 미만이거나 정수가 아니면 오류를 던진다', () => {
    expect(() => sma([1, 2, 3], 0)).toThrow(RangeError);
    expect(() => sma([1, 2, 3], 1.5)).toThrow(RangeError);
  });
});

describe('ema', () => {
  it('첫 값은 단순 평균이고 이후는 지수 가중으로 갱신한다', () => {
    // period 3 → k = 0.5. 시드 = (1+2+3)/3 = 2
    expect(ema([1, 2, 3, 4, 5], 3)).toEqual([null, null, 2, 3, 4]);
  });

  it('값이 급변하면 단순 평균보다 최근 값에 더 민감하다', () => {
    const values = [10, 10, 10, 10, 20];
    const e = ema(values, 4)[4] as number;
    const s = sma(values, 4)[4] as number;
    expect(e).toBeGreaterThan(s);
  });
});

describe('rsi', () => {
  it('Wilder 방식으로 계산한다 (period 2 손계산 값)', () => {
    // 변화: +1, -1, +1
    // 인덱스 2: 평균 상승 0.5, 평균 하락 0.5 → RSI 50
    // 인덱스 3: 평균 상승 (0.5*1+1)/2 = 0.75, 평균 하락 (0.5*1+0)/2 = 0.25 → RS 3 → RSI 75
    const out = rsi([1, 2, 1, 2], 2);
    expect(out[0]).toBeNull();
    expect(out[1]).toBeNull();
    expect(out[2]).toBeCloseTo(50, 10);
    expect(out[3]).toBeCloseTo(75, 10);
  });

  it('계속 오르기만 하면 100이다', () => {
    const rising = Array.from({ length: 16 }, (_, i) => i + 1);
    expect(rsi(rising, 14)[14]).toBe(100);
  });

  it('값 변화가 전혀 없으면 50이다', () => {
    expect(rsi([5, 5, 5, 5], 2)[2]).toBe(50);
  });

  it('항상 0~100 범위 안에 있다', () => {
    const noisy = Array.from({ length: 100 }, (_, i) => 100 + Math.sin(i) * 10 + (i % 7));
    for (const v of rsi(noisy, 14)) {
      if (v !== null) {
        expect(v).toBeGreaterThanOrEqual(0);
        expect(v).toBeLessThanOrEqual(100);
      }
    }
  });
});

describe('미래 데이터 차단', () => {
  const full = Array.from({ length: 60 }, (_, i) => 100 + Math.sin(i / 3) * 10 + i * 0.5);
  const cut = 40;

  it.each([
    ['sma', (v: number[]) => sma(v, 5)],
    ['ema', (v: number[]) => ema(v, 5)],
    ['rsi', (v: number[]) => rsi(v, 14)],
  ])('%s는 뒤에 값이 더 붙어도 앞쪽 결과가 바뀌지 않는다', (_name, fn) => {
    const prefix = fn(full.slice(0, cut));
    const whole = fn(full).slice(0, cut);
    expect(prefix).toEqual(whole);
  });
});
