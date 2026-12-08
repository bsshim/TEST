'use client';

import { useMemo } from 'react';
import { rsi, summarize } from '@/engine';
import { START_CASH, useSimStore, visibleCandles } from '@/store/simulator';
import { fmtSigned, toneClass } from './format';
import { RSI_PERIOD } from './indicatorConfig';

const dash = '-';

/** 성과 지표(수익률, 최대 낙폭, 승률 등)와 현재 RSI를 보여줍니다. */
export function MetricsPanel() {
  const candles = useSimStore((s) => s.candles);
  const idx = useSimStore((s) => s.idx);
  const fills = useSimStore((s) => s.account.fills);
  const equityHistory = useSimStore((s) => s.equityHistory);

  const metrics = useMemo(
    () => summarize(fills, equityHistory, START_CASH),
    [fills, equityHistory],
  );
  const currentRsi = useMemo(() => {
    const closes = visibleCandles({ candles, idx }).map((k) => k.c);
    const values = rsi(closes, RSI_PERIOD);
    return values[values.length - 1];
  }, [candles, idx]);

  const rsiTone =
    currentRsi === null ? '' : currentRsi >= 70 ? 'text-up' : currentRsi <= 30 ? 'text-down' : '';
  const rsiHint =
    currentRsi === null ? '' : currentRsi >= 70 ? '과매수' : currentRsi <= 30 ? '과매도' : '중립';

  const items: { label: string; value: string; tone?: string; hint?: string }[] = [
    {
      label: '총수익률',
      value: `${fmtSigned(metrics.totalReturnPct, 2)}%`,
      tone: toneClass(metrics.totalReturnPct),
    },
    {
      label: '최대 낙폭 (MDD)',
      value: `-${metrics.maxDrawdownPct.toFixed(2)}%`,
      tone: metrics.maxDrawdownPct > 0 ? 'text-down' : '',
    },
    {
      label: '청산 거래',
      value: `${metrics.closedTrades}회`,
      hint: `${metrics.wins}승 ${metrics.losses}패`,
    },
    {
      label: '승률',
      value: metrics.winRate === null ? dash : `${(metrics.winRate * 100).toFixed(1)}%`,
    },
    {
      label: '손익비',
      value: metrics.profitFactor === null ? dash : metrics.profitFactor.toFixed(2),
      hint: '총이익 ÷ 총손실',
    },
    {
      label: '평균 보유',
      value: metrics.avgHoldBars === null ? dash : `${metrics.avgHoldBars.toFixed(1)}봉`,
    },
    {
      label: `RSI (${RSI_PERIOD})`,
      value: currentRsi === null ? dash : currentRsi.toFixed(1),
      tone: rsiTone,
      hint: rsiHint,
    },
  ];

  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-7">
      {items.map((it) => (
        <div key={it.label}>
          <div className="text-xs text-muted">{it.label}</div>
          <div className={`text-base font-semibold tabular-nums ${it.tone ?? ''}`}>{it.value}</div>
          <div className="min-h-4 text-xs text-muted">{it.hint ?? ''}</div>
        </div>
      ))}
    </div>
  );
}
