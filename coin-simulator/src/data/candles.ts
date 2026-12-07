import type { Candle } from '@/engine';

/** 시드 고정 난수 생성기 (mulberry32). 같은 시드면 항상 같은 수열을 냅니다. */
function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface CandleOptions {
  count?: number;
  seed?: number;
  startPrice?: number;
  startTime?: number;
  /** 한 봉의 최대 등락 폭 (비율). */
  volatility?: number;
}

/**
 * 가상 1시간봉 데이터를 생성합니다. 실제 시세가 아닙니다.
 * 모든 가격은 1,000원 단위로 맞춥니다.
 */
export function generateCandles(options: CandleOptions = {}): Candle[] {
  const {
    count = 300,
    seed = 20240310,
    startPrice = 58_000_000,
    startTime = Date.UTC(2024, 2, 10, 0),
    volatility = 0.022,
  } = options;
  const rnd = mulberry32(seed);
  const round = (v: number) => Math.round(v / 1000) * 1000;

  const candles: Candle[] = [];
  let price = startPrice;
  for (let i = 0; i < count; i++) {
    const o = price;
    const drift = Math.sin(i / 22) * 0.0035;
    const c = Math.max(1_000_000, round(o * (1 + (rnd() - 0.5) * volatility + drift)));
    const h = round(Math.max(o, c) * (1 + rnd() * 0.006));
    const l = round(Math.min(o, c) * (1 - rnd() * 0.006));
    candles.push({ t: startTime + i * 3_600_000, o, h, l, c });
    price = c;
  }
  return candles;
}
