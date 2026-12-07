'use client';

import { useEffect } from 'react';
import { SPEEDS, useSimStore } from '@/store/simulator';
import { AccountPanel } from './AccountPanel';
import { EquityChart } from './EquityChart';
import { OrderPanel } from './OrderPanel';
import { PriceChart } from './PriceChart';
import { fmtKrw, fmtTime, toneClass, fmtSigned } from './format';

const BASE_TICK_MS = 800;

export function Dashboard() {
  const playing = useSimStore((s) => s.playing);
  const speedIndex = useSimStore((s) => s.speedIndex);
  const idx = useSimStore((s) => s.idx);
  const total = useSimStore((s) => s.candles.length);
  const candles = useSimStore((s) => s.candles);
  const togglePlay = useSimStore((s) => s.togglePlay);
  const step = useSimStore((s) => s.step);
  const cycleSpeed = useSimStore((s) => s.cycleSpeed);
  const reset = useSimStore((s) => s.reset);

  // 재생 타이머는 화면 컴포넌트가 맡고, 스토어는 상태만 바꿉니다.
  useEffect(() => {
    if (!playing) return;
    const id = setInterval(() => useSimStore.getState().step(), BASE_TICK_MS / SPEEDS[speedIndex]);
    return () => clearInterval(id);
  }, [playing, speedIndex]);

  const price = candles[idx].c;
  const prev = candles[Math.max(0, idx - 1)].c;
  const change = ((price - prev) / prev) * 100;

  const button = 'rounded-md border border-line bg-panel px-3 py-1.5 text-sm hover:bg-line disabled:opacity-40';

  return (
    <div className="min-h-screen bg-bg text-text">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-panel px-4 py-3">
        <div className="flex items-baseline gap-4">
          <span className="font-extrabold tracking-wide">COIN SIM</span>
          <span className="font-semibold">BTC/KRW</span>
          <span className="rounded border border-line px-1.5 text-xs text-muted">1H</span>
          <span className="text-xl font-bold tabular-nums">{fmtKrw(price)}</span>
          <span className={`text-sm tabular-nums ${toneClass(change)}`}>{fmtSigned(change, 2)}%</span>
        </div>
        <div className="flex items-center gap-3 text-sm text-muted tabular-nums">
          <span>{fmtTime(candles[idx].t)}</span>
          <span>
            {idx + 1} / {total} 봉
          </span>
        </div>
        <div className="flex gap-2">
          <button className={`${button} bg-line`} onClick={togglePlay}>
            {playing ? '❚❚ 일시정지' : '▶ 재생'}
          </button>
          <button className={button} onClick={() => step()} disabled={playing}>
            ⏭ 한 봉
          </button>
          <button className={button} onClick={cycleSpeed}>
            {SPEEDS[speedIndex]}x
          </button>
          <button className={button} onClick={reset}>
            초기화
          </button>
        </div>
      </header>

      <main className="mx-auto grid max-w-[1400px] grid-cols-1 gap-3 p-3 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="flex min-w-0 flex-col gap-3">
          <section className="card">
            <h2 className="card-title">가격 차트 (BTC/KRW 1H)</h2>
            <PriceChart />
            <p className="mt-2 text-xs text-muted">상승 빨강 · 하락 파랑 · B 매수 · S 매도 · SL 손절 · TP 익절</p>
          </section>
          <section className="card">
            <h2 className="card-title">자산 곡선 (시작 자산 10,000,000 KRW)</h2>
            <EquityChart />
          </section>
          <section className="card">
            <AccountPanel />
          </section>
        </div>

        <aside className="flex flex-col gap-3">
          <section className="card">
            <h2 className="card-title">주문</h2>
            <OrderPanel />
          </section>
        </aside>
      </main>

      <footer className="px-4 pb-6 text-center text-xs text-muted">
        교육용 시뮬레이터입니다. 생성된 가상 데이터로 동작하며 실제 거래가 아닙니다. 시장가는 현재 봉 종가, 지정가는 봉의 고가·저가가 닿으면 체결되며, 한 봉에서 손절과 익절이 동시에 닿으면 손절을 우선합니다.
      </footer>
    </div>
  );
}
