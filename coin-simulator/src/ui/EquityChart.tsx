'use client';

import { createChart, LineSeries, LineStyle, type ISeriesApi, type UTCTimestamp } from 'lightweight-charts';
import { useEffect, useRef } from 'react';
import { START_CASH, useSimStore } from '@/store/simulator';
import { krwAxisFormat } from './format';

const UP = '#f04452';
const DOWN = '#3b82f6';

/** 시작 자산 대비 총자산 변화를 보여줍니다. 리플레이 시점까지만 그립니다. */
export function EquityChart() {
  const containerRef = useRef<HTMLDivElement>(null);
  const seriesRef = useRef<ISeriesApi<'Line'> | null>(null);
  const bandRef = useRef<ISeriesApi<'Line'> | null>(null);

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
    const series = chart.addSeries(LineSeries, { color: UP, lineWidth: 2, priceFormat: krwAxisFormat });
    seriesRef.current = series;
    // 보이지 않는 기준 선: 변화가 없을 때도 축 범위가 ±1%를 유지하도록 합니다.
    const band = chart.addSeries(LineSeries, {
      color: 'rgba(0,0,0,0)',
      lineVisible: false,
      priceLineVisible: false,
      lastValueVisible: false,
      crosshairMarkerVisible: false,
      priceFormat: krwAxisFormat,
    });
    bandRef.current = band;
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
      bandRef.current = null;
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
    bandRef.current?.setData([
      { time: data[0].time, value: START_CASH * 0.99 },
      { time: data[data.length - 1].time, value: START_CASH * 1.01 },
    ]);
    const last = equityHistory[equityHistory.length - 1] ?? START_CASH;
    series.applyOptions({ color: last >= START_CASH ? UP : DOWN });
  }, [candles, equityHistory]);

  return <div ref={containerRef} className="w-full" />;
}
