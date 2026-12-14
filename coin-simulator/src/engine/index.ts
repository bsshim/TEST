export { FEE_RATE, EPS } from './constants';
export type {
  Account,
  Candle,
  Fill,
  FillKind,
  PendingOrder,
  RejectReason,
  Result,
  Side,
} from './types';
export { createAccount, equity, executeFill, unrealizedPnl } from './account';
export type { FillRequest } from './account';
export { placeMarketOrder, placeLimitOrder, cancelOrder, setProtection } from './orders';
export { advance } from './matching';
export { sma, ema, rsi } from './indicators';
export type { Series } from './indicators';
export {
  applyActions,
  buyAndHoldPct,
  runBacktest,
  runStrategyBar,
} from './strategy';
export type {
  ApplyResult,
  BacktestOptions,
  BacktestResult,
  ExecutedAction,
  Strategy,
  StrategyAction,
  StrategyContext,
} from './strategy';
export {
  STRATEGIES,
  createStrategy,
  defaultParams,
  findStrategy,
  resolveParams,
} from './strategies';
export type { ParamSpec, StrategyDef } from './strategies';
export { computeTrades, maxDrawdownPct, summarize } from './metrics';
export type { ClosedTrade, PerformanceMetrics } from './metrics';
export type { AdvanceResult, Rejection } from './matching';
