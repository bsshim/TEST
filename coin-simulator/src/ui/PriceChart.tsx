'use client';

import {
  CandlestickSeries,
  createChart,
  createSeriesMarkers,
  LineSeries,
  LineStyle,
  type IChartApi,
  type IPriceLine,
  type ISeriesApi,
  type ISeriesMarkersPluginApi,
  type Time,
  type SeriesMarker,
  type UTCTimestamp,
} from 'lightweight-charts';
import { useEffect, useRef, useState } from 'react';
import { ema, sma } from '@/engine';
import { useSimStore, visibleCandles } from '@/store/simulator';
import { krwAxisFormat } from './format';
import { EMA_PERIOD, SMA_PERIOD } from './indicatorConfig';

const UP = '#f04452';
const DOWN = '#3b82f6';
const PURPLE = '#a78bfa';
const WARN = '#f5a524';
const OK = '#22c55e';
const SMA_COLOR = '#f5a524';
const EMA_COLOR = '#22d3ee';

/** 리플레이 현재 시점까지의 캔들, 체결 마커, 평단가·보호가·지정가 선을 그립니다. */
export function PriceChart() {
  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const seriesRef = useRef<ISeriesApi<'Candlestick'> | null>(null);
  const markersRef = useRef<ISeriesMarkersPluginApi<Time> | null>(null);
  const linesRef = useRef<IPriceLine[]>([]);
  const smaRef = useRef<ISeriesApi<'Line'> | null>(null);
  const emaRef = useRef<ISeriesApi<'Line'> | null>(null);
  const [showSma, setShowSma] = useState(true);
  const [showEma, setShowEma] = useState(true);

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
    const overlay = (color: string) =>
      chart.addSeries(LineSeries, {
        color,
        lineWidth: 1,
        priceLineVisible: false,
        lastValueVisible: false,
        crosshairMarkerVisible: false,
        priceFormat: krwAxisFormat,
      });
    smaRef.current = overlay(SMA_COLOR);
    emaRef.current = overlay(EMA_COLOR);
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
      smaRef.current = null;
      emaRef.current = null;
    };
  }, []);

  useEffect(() => {
    smaRef.current?.applyOptions({ visible: showSma });
    emaRef.current?.applyOptions({ visible: showEma });
  }, [showSma, showEma]);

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

    // 지표는 현재 시점까지의 종가만으로 계산하므로 미래 정보가 섞이지 않습니다.
    const closes = visible.map((k) => k.c);
    const toLine = (values: (number | null)[]) =>
      values.flatMap((v, i) =>
        v === null ? [] : [{ time: (visible[i].t / 1000) as UTCTimestamp, value: v }],
      );
    smaRef.current?.setData(toLine(sma(closes, SMA_PERIOD)));
    emaRef.current?.setData(toLine(ema(closes, EMA_PERIOD)));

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

  return (
    <div>
      <div className="mb-2 flex flex-wrap gap-4 text-xs text-muted">
        <label className="flex cursor-pointer items-center gap-1.5">
          <input type="checkbox" checked={showSma} onChange={(e) => setShowSma(e.target.checked)} />
          <span style={{ color: SMA_COLOR }}>SMA {SMA_PERIOD}</span>
        </label>
        <label className="flex cursor-pointer items-center gap-1.5">
          <input type="checkbox" checked={showEma} onChange={(e) => setShowEma(e.target.checked)} />
          <span style={{ color: EMA_COLOR }}>EMA {EMA_PERIOD}</span>
        </label>
      </div>
      <div ref={containerRef} className="w-full" />
    </div>
  );
}
