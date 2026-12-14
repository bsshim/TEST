import { findStrategy, resolveParams, type Account } from '@/engine';

/** 저장 형식이 바뀌면 올립니다. 버전이 다른 저장본은 읽지 않고 버립니다. */
export const SNAPSHOT_VERSION = 1;

/** IndexedDB에 저장하는 값. 봉 데이터는 시드로 다시 만들 수 있어 저장하지 않습니다. */
export interface Snapshot {
  version: number;
  idx: number;
  account: Account;
  equityHistory: number[];
  speedIndex: number;
  strategyId: string | null;
  strategyParams: Record<string, number>;
  savedAt: number;
}

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isNumOrNull = (v: unknown): v is number | null => v === null || isNum(v);
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;

function validAccount(a: unknown): a is Account {
  if (!isObj(a)) return false;
  if (![a.cash, a.qty, a.avg, a.realized, a.fees, a.nextOrderId].every(isNum)) return false;
  if (!isNumOrNull(a.stop) || !isNumOrNull(a.take)) return false;
  if (!Array.isArray(a.pending) || !Array.isArray(a.fills)) return false;
  const pendingOk = a.pending.every(
    (p) =>
      isObj(p) &&
      [p.id, p.price, p.qty, p.createdIdx].every(isNum) &&
      (p.side === 'BUY' || p.side === 'SELL'),
  );
  const fillsOk = a.fills.every(
    (f) =>
      isObj(f) &&
      [f.idx, f.time, f.price, f.qty, f.fee].every(isNum) &&
      (f.side === 'BUY' || f.side === 'SELL') &&
      (f.kind === 'MARKET' || f.kind === 'LIMIT' || f.kind === 'STOP' || f.kind === 'TAKE'),
  );
  return pendingOk && fillsOk;
}

/**
 * 저장된 값이 지금 앱에서 안전하게 쓸 수 있는 모양인지 검사합니다.
 * 하나라도 어긋나면 null을 돌려주고, 호출한 쪽은 새 세션으로 시작합니다.
 */
export function validateSnapshot(raw: unknown, candleCount: number, speedCount: number): Snapshot | null {
  if (!isObj(raw) || raw.version !== SNAPSHOT_VERSION) return null;
  const { idx, account, equityHistory, speedIndex, strategyId, strategyParams } = raw;

  if (!isNum(idx) || !Number.isInteger(idx) || idx < 0 || idx >= candleCount) return null;
  if (!validAccount(account)) return null;
  if (!Array.isArray(equityHistory) || equityHistory.length !== idx + 1 || !equityHistory.every(isNum)) {
    return null;
  }
  if (!isNum(speedIndex) || !Number.isInteger(speedIndex) || speedIndex < 0 || speedIndex >= speedCount) {
    return null;
  }

  let params: Record<string, number> = {};
  if (strategyId !== null) {
    if (typeof strategyId !== 'string') return null;
    const def = findStrategy(strategyId);
    if (!def) return null;
    if (!isObj(strategyParams)) return null;
    const numeric = Object.fromEntries(Object.entries(strategyParams).filter(([, v]) => isNum(v))) as Record<string, number>;
    params = resolveParams(def, numeric);
  }

  return {
    version: SNAPSHOT_VERSION,
    idx,
    account,
    equityHistory: equityHistory as number[],
    speedIndex,
    strategyId: strategyId as string | null,
    strategyParams: params,
    savedAt: isNum(raw.savedAt) ? raw.savedAt : 0,
  };
}
