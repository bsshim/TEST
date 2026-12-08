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
export { computeTrades, maxDrawdownPct, summarize } from './metrics';
export type { ClosedTrade, PerformanceMetrics } from './metrics';
export type { AdvanceResult, Rejection } from './matching';
