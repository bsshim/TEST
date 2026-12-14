import { EPS } from './constants';
import { rsi, sma } from './indicators';
import type { Strategy, StrategyAction } from './strategy';

export interface ParamSpec {
  key: string;
  label: string;
  default: number;
  min: number;
  max: number;
  step: number;
}

export interface StrategyDef {
  id: string;
  name: string;
  description: string;
  params: ParamSpec[];
  create(values: Record<string, number>): Strategy;
}

/** 모든 전략이 공유하는 진입·위험 관리 파라미터. */
const RISK_PARAMS: ParamSpec[] = [
  { key: 'buyPct', label: '매수 비중 (현금 %)', default: 50, min: 5, max: 100, step: 5 },
  { key: 'stopPct', label: '손절 % (0이면 사용 안 함)', default: 5, min: 0, max: 50, step: 0.5 },
  { key: 'takePct', label: '익절 % (0이면 사용 안 함)', default: 10, min: 0, max: 100, step: 0.5 },
];

/** 입력값을 범위 안으로 맞추고, 없는 값은 기본값으로 채웁니다. */
export function resolveParams(def: StrategyDef, values: Record<string, number>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const spec of def.params) {
    const raw = values[spec.key];
    out[spec.key] = Number.isFinite(raw) ? Math.min(Math.max(raw, spec.min), spec.max) : spec.default;
  }
  return out;
}

export function defaultParams(def: StrategyDef): Record<string, number> {
  return Object.fromEntries(def.params.map((p) => [p.key, p.default]));
}

function entryActions(v: Record<string, number>): StrategyAction[] {
  const actions: StrategyAction[] = [{ kind: 'BUY', cashFraction: v.buyPct / 100 }];
  if (v.stopPct > 0 || v.takePct > 0) {
    actions.push({ kind: 'PROTECT', stopPct: v.stopPct, takePct: v.takePct });
  }
  return actions;
}

const smaCross: StrategyDef = {
  id: 'sma-cross',
  name: '이동평균 교차',
  description: '단기 이동평균이 장기 이동평균을 위로 뚫으면 매수하고, 아래로 뚫으면 전량 매도합니다.',
  params: [
    { key: 'fast', label: '단기 기간', default: 10, min: 2, max: 50, step: 1 },
    { key: 'slow', label: '장기 기간', default: 30, min: 3, max: 120, step: 1 },
    ...RISK_PARAMS,
  ],
  create(raw) {
    const v = resolveParams(smaCross, raw);
    const fast = Math.round(v.fast);
    const slow = Math.max(fast + 1, Math.round(v.slow));
    return {
      onBar({ idx, candles, account }) {
        if (idx < 1) return [];
        const closes = candles.map((k) => k.c);
        const f = sma(closes, fast);
        const s = sma(closes, slow);
        const [f0, s0, f1, s1] = [f[idx - 1], s[idx - 1], f[idx], s[idx]];
        if (f0 === null || s0 === null || f1 === null || s1 === null) return [];

        const holding = account.qty > EPS;
        if (!holding && f0 <= s0 && f1 > s1) return entryActions(v);
        if (holding && f0 >= s0 && f1 < s1) return [{ kind: 'SELL_ALL' }];
        return [];
      },
    };
  },
};

const rsiReversion: StrategyDef = {
  id: 'rsi-reversion',
  name: 'RSI 과매도 매수',
  description: 'RSI가 기준 아래로 내려가면(과매도) 매수하고, 기준 위로 올라가면(과매수) 전량 매도합니다.',
  params: [
    { key: 'period', label: 'RSI 기간', default: 14, min: 2, max: 50, step: 1 },
    { key: 'buyBelow', label: '매수 기준 (RSI 미만)', default: 30, min: 5, max: 50, step: 1 },
    { key: 'sellAbove', label: '매도 기준 (RSI 초과)', default: 70, min: 50, max: 95, step: 1 },
    ...RISK_PARAMS,
  ],
  create(raw) {
    const v = resolveParams(rsiReversion, raw);
    const period = Math.round(v.period);
    return {
      onBar({ idx, candles, account }) {
        const values = rsi(
          candles.map((k) => k.c),
          period,
        );
        const now = values[idx];
        if (now === null || now === undefined) return [];

        const holding = account.qty > EPS;
        if (!holding && now < v.buyBelow) return entryActions(v);
        if (holding && now > v.sellAbove) return [{ kind: 'SELL_ALL' }];
        return [];
      },
    };
  },
};

export const STRATEGIES: readonly StrategyDef[] = [smaCross, rsiReversion];

export function findStrategy(id: string): StrategyDef | undefined {
  return STRATEGIES.find((s) => s.id === id);
}

export function createStrategy(id: string, values: Record<string, number>): Strategy {
  const def = findStrategy(id);
  if (!def) throw new Error(`알 수 없는 전략: ${id}`);
  return def.create(values);
}
