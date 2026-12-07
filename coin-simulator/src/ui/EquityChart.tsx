'use client';

import { createChart, LineSeries, LineStyle, type ISeriesApi, type UTCTimestamp } from 'lightweight-charts';
import { useEffect, useRef } from 'react';
import { START_CASH, useSimStore } from '@/store/simulator';

const UP = '#f04452';
const DOWN = '#3b82f6';

/** 시작 자산 대비 총자산 변화를 보여줍니다. 리플레이 시점까지만 그립니다. */
export function EquityChart() {
  const containerRef = useRef<HTMLDivElement>(null);
  const seriesRef = useRef<ISeriesApi<'Line'> | null>(null);

  const candles = useSimStore((s) => s.candles);
  const equityHistory = useSimStore((s) => s.equityHistory);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const chart = createChart(el, {
      width: el.clientWidth,
      height: 200,
      layout: { background: { color: '#171a23' }, textColor: '#8a90a2' },
      grid: { vertLines: { color: '#262b38' }, horzLines: { color: '#262b38' } },
      rightPriceScale: { borderColor: '#262b38' },
      timeScale: { borderColor: '#262b38', timeVisible: true },
    });
    const series = chart.addSeries(LineSeries, { color: UP, lineWidth: 2 });
    seriesRef.current = series;
    series.createPriceLine({
      price: START_CASH,
      color: '#8a90a2',
      lineWidth: 1,
      lineStyle: LineStyle.Dashed,
      axisLabelVisible: false,
      title: '',
    });

    const onResize = () => chart.applyOptions({ width: el.clientWidth });
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      chart.remove();
      seriesRef.current = null;
    };
  }, []);

  useEffect(() => {
    const series = seriesRef.current;
    if (!series) return;
    const data = equityHistory.map((value, i) => ({
      time: (candles[i].t / 1000) as UTCTimestamp,
      value,
    }));
    series.setData(data);
    const last = equityHistory[equityHistory.length - 1] ?? START_CASH;
    series.applyOptions({ color: last >= START_CASH ? UP : DOWN });
  }, [candles, equityHistory]);

  return <div ref={containerRef} className="w-full" />;
}
