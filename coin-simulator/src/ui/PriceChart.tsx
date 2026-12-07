'use client';

import {
  CandlestickSeries,
  createChart,
  createSeriesMarkers,
  LineStyle,
  type IChartApi,
  type IPriceLine,
  type ISeriesApi,
  type ISeriesMarkersPluginApi,
  type Time,
  type SeriesMarker,
  type UTCTimestamp,
} from 'lightweight-charts';
import { useEffect, useRef } from 'react';
import { useSimStore, visibleCandles } from '@/store/simulator';
import { krwAxisFormat } from './format';

const UP = '#f04452';
const DOWN = '#3b82f6';
const PURPLE = '#a78bfa';
const WARN = '#f5a524';
const OK = '#22c55e';

/** 리플레이 현재 시점까지의 캔들, 체결 마커, 평단가·보호가·지정가 선을 그립니다. */
export function PriceChart() {
  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const seriesRef = useRef<ISeriesApi<'Candlestick'> | null>(null);
  const markersRef = useRef<ISeriesMarkersPluginApi<Time> | null>(null);
  const linesRef = useRef<IPriceLine[]>([]);

  const candles = useSimStore((s) => s.candles);
  const idx = useSimStore((s) => s.idx);
  const account = useSimStore((s) => s.account);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const chart = createChart(el, {
      width: el.clientWidth,
      height: 340,
      layout: { background: { color: '#171a23' }, textColor: '#8a90a2' },
      grid: { vertLines: { color: '#262b38' }, horzLines: { color: '#262b38' } },
      rightPriceScale: { borderColor: '#262b38' },
      timeScale: { borderColor: '#262b38', timeVisible: true },
    });
    const series = chart.addSeries(CandlestickSeries, {
      upColor: UP,
      downColor: DOWN,
      borderUpColor: UP,
      borderDownColor: DOWN,
      wickUpColor: UP,
      wickDownColor: DOWN,
      priceFormat: krwAxisFormat,
    });
    chartRef.current = chart;
    seriesRef.current = series;
    markersRef.current = createSeriesMarkers(series, []);

    const onResize = () => chart.applyOptions({ width: el.clientWidth });
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      chart.remove();
      chartRef.current = null;
      seriesRef.current = null;
      markersRef.current = null;
    };
  }, []);

  useEffect(() => {
    const series = seriesRef.current;
    const markers = markersRef.current;
    if (!series || !markers) return;

    const visible = visibleCandles({ candles, idx });
    series.setData(
      visible.map((k) => ({
        time: (k.t / 1000) as UTCTimestamp,
        open: k.o,
        high: k.h,
        low: k.l,
        close: k.c,
      })),
    );

    const seriesMarkers: SeriesMarker<Time>[] = account.fills.map((f) => {
      const isBuy = f.side === 'BUY';
      const text = f.kind === 'STOP' ? 'SL' : f.kind === 'TAKE' ? 'TP' : isBuy ? 'B' : 'S';
      return {
        time: (candles[f.idx].t / 1000) as UTCTimestamp,
        position: isBuy ? 'belowBar' : 'aboveBar',
        shape: isBuy ? 'arrowUp' : 'arrowDown',
        color: isBuy ? UP : DOWN,
        text,
      };
    });
    markers.setMarkers(seriesMarkers);

    linesRef.current.forEach((line) => series.removePriceLine(line));
    const lines: IPriceLine[] = [];
    const addLine = (price: number, color: string, title: string, style: LineStyle) =>
      lines.push(
        series.createPriceLine({
          price,
          color,
          lineWidth: 1,
          lineStyle: style,
          axisLabelVisible: true,
          title,
        }),
      );
    if (account.qty > 0) {
      addLine(account.avg, WARN, '평단', LineStyle.Dashed);
      if (account.stop !== null) addLine(account.stop, DOWN, '손절', LineStyle.Dotted);
      if (account.take !== null) addLine(account.take, OK, '익절', LineStyle.Dotted);
    }
    account.pending.forEach((o) =>
      addLine(o.price, PURPLE, o.side === 'BUY' ? '지정매수' : '지정매도', LineStyle.LargeDashed),
    );
    linesRef.current = lines;

    chartRef.current?.timeScale().scrollToRealTime();
  }, [candles, idx, account]);

  return <div ref={containerRef} className="w-full" />;
}
