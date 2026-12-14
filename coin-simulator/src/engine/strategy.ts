import { createAccount, equity } from './account';
import { EPS, FEE_RATE } from './constants';
import { advance } from './matching';
import { summarize, type PerformanceMetrics } from './metrics';
import { placeMarketOrder, setProtection } from './orders';
import type { Account, Candle, RejectReason } from './types';

/** 전략이 낼 수 있는 행동. 수량 계산과 체결은 실행기가 맡습니다. */
export type StrategyAction =
  | { kind: 'BUY'; cashFraction: number }
  | { kind: 'SELL_ALL' }
  /** 현재가 기준 손절·익절 비율(%). 0이면 해당 보호 주문을 걸지 않습니다. */
  | { kind: 'PROTECT'; stopPct: number; takePct: number };

export interface StrategyContext {
  idx: number;
  /** candles[0..idx]만 들어옵니다. 실행기가 잘라서 넘기므로 미래 봉은 볼 수 없습니다. */
  candles: readonly Candle[];
  account: Account;
}

export interface Strategy {
  onBar(ctx: StrategyContext): StrategyAction[];
}

export interface ExecutedAction {
  kind: StrategyAction['kind'];
  qty?: number;
}

export interface ApplyResult {
  account: Account;
  executed: ExecutedAction[];
  rejections: RejectReason[];
}

/** 수량은 소수점 4자리까지 씁니다. */
const QTY_SCALE = 1e4;
const MIN_QTY = 1 / QTY_SCALE;

/**
 * 전략의 행동을 현재 봉 종가 기준 시장가로 실행합니다 (엔진의 시장가 규칙과 같습니다).
 * 매수는 수수료를 포함해도 현금 비중을 넘지 않도록 수량을 내림합니다.
 */
export function applyActions(
  acc: Account,
  candle: Candle,
  idx: number,
  actions: readonly StrategyAction[],
): ApplyResult {
  let state = acc;
  const executed: ExecutedAction[] = [];
  const rejections: RejectReason[] = [];

  for (const action of actions) {
    if (action.kind === 'BUY') {
      const fraction = Math.min(Math.max(action.cashFraction, 0), 1);
      const qty = Math.floor(((state.cash * fraction) / (candle.c * (1 + FEE_RATE))) * QTY_SCALE) / QTY_SCALE;
      if (qty < MIN_QTY) {
        rejections.push('INSUFFICIENT_CASH');
        continue;
      }
      const r = placeMarketOrder(state, candle, idx, 'BUY', qty);
      if (r.ok) {
        state = r.value;
        executed.push({ kind: 'BUY', qty });
      } else {
        rejections.push(r.reason);
      }
    } else if (action.kind === 'SELL_ALL') {
      const qty = state.qty;
      if (qty <= EPS) continue;
      const r = placeMarketOrder(state, candle, idx, 'SELL', qty);
      if (r.ok) {
        state = r.value;
        executed.push({ kind: 'SELL_ALL', qty });
      } else {
        rejections.push(r.reason);
      }
    } else {
      const stop = action.stopPct > 0 ? Math.round(candle.c * (1 - action.stopPct / 100)) : null;
      const take = action.takePct > 0 ? Math.round(candle.c * (1 + action.takePct / 100)) : null;
      if (stop === null && take === null) continue;
      const r = setProtection(state, candle.c, stop, take);
      if (r.ok) {
        state = r.value;
        executed.push({ kind: 'PROTECT' });
      } else {
        rejections.push(r.reason);
      }
    }
  }
  return { account: state, executed, rejections };
}

/**
 * 한 봉에 대해 전략을 실행합니다. 봉 데이터는 여기서 idx까지만 잘라 전략에 넘깁니다.
 * 호출 순서는 항상 advance(보호·지정가 판정) → 이 함수입니다.
 */
export function runStrategyBar(
  acc: Account,
  strategy: Strategy,
  candles: readonly Candle[],
  idx: number,
): ApplyResult {
  const visible = candles.slice(0, idx + 1);
  const actions = strategy.onBar({ idx, candles: visible, account: acc });
  return applyActions(acc, visible[idx], idx, actions);
}

export interface BacktestOptions {
  /** 이 봉까지는 이미 지나간 구간입니다. 전략은 startIdx + 1 봉부터 동작합니다. */
  startIdx: number;
  /** 기본값은 마지막 봉입니다. */
  endIdx?: number;
  initialCash: number;
}

export interface BacktestResult {
  account: Account;
  /** equityHistory[i]는 봉 i 종가 기준 총자산입니다. startIdx 이전은 initialCash입니다. */
  equityHistory: number[];
  metrics: PerformanceMetrics;
}

/**
 * 전략을 구간 전체에 대해 한 번에 실행합니다.
 * 실시간 리플레이와 같은 순서(advance → 전략)를 쓰므로, 같은 구간이면 결과가 같습니다.
 */
export function runBacktest(
  candles: readonly Candle[],
  strategy: Strategy,
  options: BacktestOptions,
): BacktestResult {
  const { startIdx, initialCash } = options;
  const endIdx = Math.min(options.endIdx ?? candles.length - 1, candles.length - 1);

  let account = createAccount(initialCash);
  const equityHistory: number[] = Array.from({ length: startIdx + 1 }, () => initialCash);

  for (let idx = startIdx + 1; idx <= endIdx; idx++) {
    account = advance(account, candles[idx], idx).account;
    account = runStrategyBar(account, strategy, candles, idx).account;
    equityHistory.push(equity(account, candles[idx].c));
  }

  return {
    account,
    equityHistory,
    metrics: summarize(account.fills, equityHistory, initialCash),
  };
}

/** 같은 구간을 그냥 들고 있었을 때의 가격 수익률(%). 수수료는 반영하지 않습니다. */
export function buyAndHoldPct(candles: readonly Candle[], startIdx: number, endIdx?: number): number {
  const end = Math.min(endIdx ?? candles.length - 1, candles.length - 1);
  return ((candles[end].c - candles[startIdx].c) / candles[startIdx].c) * 100;
}
