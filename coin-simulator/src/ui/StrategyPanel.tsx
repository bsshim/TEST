'use client';

import { STRATEGIES, findStrategy } from '@/engine';
import { useSimStore } from '@/store/simulator';
import { fmtKrw, fmtSigned, toneClass } from './format';

/** 전략 선택, 파라미터 입력, 전체 구간 백테스트 결과를 보여줍니다. */
export function StrategyPanel() {
  const strategyId = useSimStore((s) => s.strategyId);
  const params = useSimStore((s) => s.strategyParams);
  const backtest = useSimStore((s) => s.backtest);
  const selectStrategy = useSimStore((s) => s.selectStrategy);
  const setStrategyParam = useSimStore((s) => s.setStrategyParam);
  const backtestAll = useSimStore((s) => s.backtestAll);

  const def = strategyId ? findStrategy(strategyId) : undefined;

  return (
    <div className="flex flex-col gap-3">
      <label className="flex items-center justify-between gap-2 whitespace-nowrap text-sm text-muted">
        전략
        <select
          aria-label="전략 선택"
          value={strategyId ?? ''}
          onChange={(e) => selectStrategy(e.target.value || null)}
          className="w-44 rounded-md border border-line bg-bg px-2 py-1.5 text-text"
        >
          <option value="">없음 (수동 매매)</option>
          {STRATEGIES.map((st) => (
            <option key={st.id} value={st.id}>
              {st.name}
            </option>
          ))}
        </select>
      </label>

      {def && (
        <>
          <p className="text-xs leading-relaxed text-muted">{def.description}</p>
          {def.params.map((p) => (
            <label
              key={p.key}
              className="flex items-center justify-between gap-2 whitespace-nowrap text-sm text-muted"
            >
              {p.label}
              <input
                type="number"
                aria-label={p.label}
                min={p.min}
                max={p.max}
                step={p.step}
                value={params[p.key] ?? p.default}
                onChange={(e) => setStrategyParam(p.key, Number(e.target.value))}
                className="w-24 rounded-md border border-line bg-bg px-2 py-1.5 text-right text-text"
              />
            </label>
          ))}
          <div className="rounded-md bg-bg p-2 text-xs text-muted">
            재생(▶/다음 봉)할 때마다 전략이 현재 봉까지의 데이터로 자동 매매합니다.
          </div>
          <button
            type="button"
            onClick={backtestAll}
            className="rounded-md border border-line bg-bg py-1.5 text-sm text-text hover:border-accent"
          >
            전체 구간 백테스트
          </button>
        </>
      )}

      {backtest && (
        <div className="flex flex-col gap-1.5 border-t border-line pt-3 text-sm" data-testid="backtest-result">
          <h4 className="text-sm font-semibold text-muted">{backtest.strategyName} 백테스트</h4>
          <Row label="전략 수익률" value={`${fmtSigned(backtest.metrics.totalReturnPct, 2)}%`} tone={toneClass(backtest.metrics.totalReturnPct)} />
          <Row label="매수 후 보유" value={`${fmtSigned(backtest.buyHoldPct, 2)}%`} tone={toneClass(backtest.buyHoldPct)} />
          <Row label="최종 자산" value={`${fmtKrw(backtest.finalEquity)} KRW`} />
          <Row label="최대 낙폭" value={`${backtest.metrics.maxDrawdownPct.toFixed(2)}%`} />
          <Row label="거래 수" value={`${backtest.metrics.closedTrades}회`} />
          <Row label="승률" value={backtest.metrics.winRate === null ? '-' : `${(backtest.metrics.winRate * 100).toFixed(0)}%`} />
          <Row
            label="손익비"
            value={backtest.metrics.profitFactor === null ? '-' : backtest.metrics.profitFactor.toFixed(2)}
          />
          <p className="mt-1 text-xs leading-relaxed text-warn">
            백테스트는 리플레이 시점과 무관하게 전체 구간(미래 봉 포함)을 한 번에 계산한 결과이며,
            위 차트·계좌에는 영향을 주지 않습니다.
          </p>
        </div>
      )}
    </div>
  );
}

function Row({ label, value, tone = '' }: { label: string; value: string; tone?: string }) {
  return (
    <div className="flex justify-between">
      <span className="text-muted">{label}</span>
      <b className={tone}>{value}</b>
    </div>
  );
}
