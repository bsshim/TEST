import { EPS } from './constants';
import type { Fill } from './types';

/** 포지션을 열어서 전량 청산할 때까지를 한 거래로 봅니다. */
export interface ClosedTrade {
  entryIdx: number;
  exitIdx: number;
  /** 수수료를 모두 반영한 손익 (원). 분할 매도했다면 합산한 값입니다. */
  pnl: number;
}

export interface PerformanceMetrics {
  /** 시작 자산 대비 현재 총자산 수익률 (%) */
  totalReturnPct: number;
  /** 최대 낙폭 (%, 0 이상). 고점 대비 가장 크게 내려간 비율입니다. */
  maxDrawdownPct: number;
  /** 청산이 끝난 거래 수. 아직 보유 중인 포지션은 세지 않습니다. */
  closedTrades: number;
  wins: number;
  losses: number;
  /** 승률 (0~1). 청산된 거래가 없으면 null입니다. */
  winRate: number | null;
  /** 총이익 / 총손실. 손실 거래가 없으면 null입니다. */
  profitFactor: number | null;
  /** 청산된 거래의 평균 보유 기간 (봉 수). 없으면 null입니다. */
  avgHoldBars: number | null;
}

/**
 * 체결 내역을 순서대로 재생해 청산된 거래 목록을 만듭니다.
 * 평균 단가 계산은 executeFill과 같습니다 (매수 수수료를 단가에 포함).
 */
export function computeTrades(fills: readonly Fill[]): ClosedTrade[] {
  const trades: ClosedTrade[] = [];
  let qty = 0;
  let avg = 0;
  let pnl = 0;
  let entryIdx = 0;

  for (const f of fills) {
    if (f.side === 'BUY') {
      if (qty <= EPS) {
        entryIdx = f.idx;
        pnl = 0;
        avg = 0;
        qty = 0;
      }
      const cost = f.price * f.qty + f.fee;
      avg = (avg * qty + cost) / (qty + f.qty);
      qty += f.qty;
    } else {
      pnl += (f.price - avg) * f.qty - f.fee;
      qty -= f.qty;
      if (qty <= EPS) {
        trades.push({ entryIdx, exitIdx: f.idx, pnl });
        qty = 0;
        avg = 0;
        pnl = 0;
      }
    }
  }
  return trades;
}

/** 자산 곡선의 최대 낙폭 (%). */
export function maxDrawdownPct(equityHistory: readonly number[]): number {
  let peak = -Infinity;
  let worst = 0;
  for (const value of equityHistory) {
    if (value > peak) peak = value;
    if (peak > 0) worst = Math.max(worst, (peak - value) / peak);
  }
  return worst * 100;
}

export function summarize(
  fills: readonly Fill[],
  equityHistory: readonly number[],
  initialCash: number,
): PerformanceMetrics {
  const trades = computeTrades(fills);
  const wins = trades.filter((t) => t.pnl > 0);
  const losses = trades.filter((t) => t.pnl < 0);
  const grossProfit = wins.reduce((sum, t) => sum + t.pnl, 0);
  const grossLoss = -losses.reduce((sum, t) => sum + t.pnl, 0);
  const last = equityHistory.length > 0 ? equityHistory[equityHistory.length - 1] : initialCash;

  return {
    totalReturnPct: ((last - initialCash) / initialCash) * 100,
    maxDrawdownPct: maxDrawdownPct(equityHistory),
    closedTrades: trades.length,
    wins: wins.length,
    losses: losses.length,
    winRate: trades.length > 0 ? wins.length / trades.length : null,
    profitFactor: grossLoss > 0 ? grossProfit / grossLoss : null,
    avgHoldBars:
      trades.length > 0
        ? trades.reduce((sum, t) => sum + (t.exitIdx - t.entryIdx), 0) / trades.length
        : null,
  };
}
