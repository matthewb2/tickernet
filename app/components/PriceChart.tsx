'use client';

import { useEffect, useMemo, useRef, useState } from 'react';

type CandlePoint = { time: string; open: number; high: number; low: number; close: number; volume?: number };
type ChartType = 'candle' | 'area';
type Period = 'day' | 'week' | 'month' | 'year';

const PERIOD_OPTIONS: { value: Period; label: string }[] = [
  { value: 'day', label: '일' },
  { value: 'week', label: '주' },
  { value: 'month', label: '월' },
  { value: 'year', label: '년' },
];

const DEFAULT_VISIBLE_BARS = 60;
const MIN_VISIBLE_BARS = 10;

function calcSMA(candles: CandlePoint[], period: number) {
  const out: { time: string; value: number }[] = [];
  let sum = 0;
  for (let i = 0; i < candles.length; i++) {
    sum += candles[i].close;
    if (i >= period) sum -= candles[i - period].close;
    if (i >= period - 1) {
      out.push({ time: candles[i].time, value: sum / period });
    }
  }
  return out;
}

export default function PriceChart({
  symbol,
  market,
  livePrice,
}: {
  symbol: string;
  market: string;
  livePrice?: number | null;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<any>(null);
  const visibleBarsRef = useRef<number>(DEFAULT_VISIBLE_BARS);
  const [loading, setLoading] = useState(true);
  const [empty, setEmpty] = useState(false);
  const [candles, setCandles] = useState<CandlePoint[]>([]);
  const [chartType, setChartType] = useState<ChartType>('candle');
  const [period, setPeriod] = useState<Period>('day');
  const [visibleBars, setVisibleBars] = useState<number>(DEFAULT_VISIBLE_BARS);

  // 현재가와 차트 마지막 캔들 종가를 맞춤 (오른쪽 최신 틱 불일치 방지)
  const displayCandles = useMemo(() => {
    if (candles.length === 0) return candles;
    if (livePrice == null || !Number.isFinite(livePrice)) return candles;
    const last = candles[candles.length - 1];
    if (last.close === livePrice) return candles;
    const next = candles.slice();
    next[next.length - 1] = {
      ...last,
      close: livePrice,
      high: Math.max(last.high, livePrice),
      low: Math.min(last.low, livePrice),
    };
    return next;
  }, [candles, livePrice]);

  useEffect(() => {
    visibleBarsRef.current = visibleBars;
    applyVisibleRange();
  }, [visibleBars, displayCandles]);

  useEffect(() => {
    let disposed = false;
    async function load() {
      setLoading(true);
      setEmpty(false);
      try {
        const res = await fetch(
          `/local-api/charts/${encodeURIComponent(symbol)}?market=${encodeURIComponent(market)}&period=${period}`,
          { cache: 'no-store' }
        );
        const json = await res.json();
        const next: CandlePoint[] = json?.data?.candles ?? [];
        if (disposed) return;
        setCandles(next);
        setEmpty(next.length === 0);
        setVisibleBars(DEFAULT_VISIBLE_BARS);
      } catch {
        if (!disposed) {
          setCandles([]);
          setEmpty(true);
        }
      } finally {
        if (!disposed) setLoading(false);
      }
    }
    void load();
    return () => {
      disposed = true;
    };
  }, [symbol, market, period]);

  function applyVisibleRange() {
    const chart = chartRef.current;
    const total = displayCandles.length;
    if (!chart || total === 0) return;
    const count = Math.max(MIN_VISIBLE_BARS, Math.min(visibleBarsRef.current, total));
    const last = total - 1;
    // 오른쪽 최근 틱을 고정한 채 왼쪽 범위만 조절
    chart.timeScale().setVisibleLogicalRange({
      from: Math.max(-0.5, last - count + 1),
      to: last + 1,
    });
  }

  useEffect(() => {
    if (!containerRef.current || displayCandles.length === 0) return;

    let chart: any = null;
    let resizeObserver: ResizeObserver | null = null;
    let disposed = false;

    async function render() {
      const lw = await import('lightweight-charts');
      if (disposed || !containerRef.current) return;
      const { createChart, ColorType, CandlestickSeries, AreaSeries, HistogramSeries, LineSeries } = lw as any;

      containerRef.current.innerHTML = '';
      chart = createChart(containerRef.current, {
        layout: {
          background: { type: ColorType.Solid, color: '#ffffff' },
          textColor: '#64748b',
        },
        grid: {
          vertLines: { color: '#f1f5f9' },
          horzLines: { color: '#f1f5f9' },
        },
        rightPriceScale: { borderColor: '#e2e8f0' },
        timeScale: { borderColor: '#e2e8f0', timeVisible: false },
        crosshair: { vertLine: { color: '#94a3b8' }, horzLine: { color: '#94a3b8' } },
        height: 360,
        width: containerRef.current.clientWidth,
      });
      chartRef.current = chart;

      const hasVolume = displayCandles.some((c) => typeof c.volume === 'number' && Number.isFinite(c.volume));

      if (chartType === 'candle') {
        const series = chart.addSeries(CandlestickSeries, {
          upColor: '#ef4444',
          downColor: '#3b82f6',
          borderUpColor: '#ef4444',
          borderDownColor: '#3b82f6',
          wickUpColor: '#ef4444',
          wickDownColor: '#3b82f6',
        });
        series.setData(displayCandles.map((c) => ({ time: c.time, open: c.open, high: c.high, low: c.low, close: c.close })));

        // 거래량 (하단)
        if (hasVolume) {
          const volumeSeries = chart.addSeries(HistogramSeries, {
            priceFormat: { type: 'volume' },
            priceScaleId: 'volume',
          });
          volumeSeries.priceScale().applyOptions({
            scaleMargins: { top: 0.82, bottom: 0 },
          });
          series.priceScale().applyOptions({
            scaleMargins: { top: 0.05, bottom: 0.25 },
          });
          volumeSeries.setData(
            displayCandles.map((c) => ({
              time: c.time,
              value: typeof c.volume === 'number' ? c.volume : 0,
              color: c.close >= c.open ? 'rgba(239,68,68,0.45)' : 'rgba(59,130,246,0.45)',
            }))
          );
        } else {
          series.priceScale().applyOptions({
            scaleMargins: { top: 0.05, bottom: 0.05 },
          });
        }

        // 이동평균선 (5/20/60)
        const maConfigs = [
          { period: 5, color: '#f59e0b' },
          { period: 20, color: '#10b981' },
          { period: 60, color: '#8b5cf6' },
        ];
        for (const ma of maConfigs) {
          const data = calcSMA(displayCandles, ma.period);
          if (data.length === 0) continue;
          const line = chart.addSeries(LineSeries, {
            color: ma.color,
            lineWidth: 1,
            priceLineVisible: false,
            lastValueVisible: false,
            crosshairMarkerVisible: false,
          });
          line.setData(data);
        }
      } else {
        const series = chart.addSeries(AreaSeries, {
          lineColor: '#2563eb',
          topColor: 'rgba(37, 99, 235, 0.28)',
          bottomColor: 'rgba(37, 99, 235, 0.02)',
          lineWidth: 2,
        });
        series.setData(displayCandles.map((c) => ({ time: c.time, value: c.close })));
        series.priceScale().applyOptions({
          scaleMargins: { top: 0.05, bottom: 0.05 },
        });
      }

      applyVisibleRange();

      resizeObserver = new ResizeObserver(() => {
        if (!chart || !containerRef.current) return;
        chart.applyOptions({ width: containerRef.current.clientWidth });
      });
      resizeObserver.observe(containerRef.current);
    }

    void render();

    return () => {
      disposed = true;
      if (resizeObserver) resizeObserver.disconnect();
      if (chart) {
        try { chart.remove(); } catch { /* ignore */ }
      }
      chartRef.current = null;
    };
  }, [displayCandles, chartType]);

  function zoomIn() {
    setVisibleBars((prev) => Math.max(MIN_VISIBLE_BARS, Math.round(prev / 1.5)));
  }

  function zoomOut() {
    setVisibleBars((prev) => Math.min(Math.max(displayCandles.length, DEFAULT_VISIBLE_BARS), Math.round(prev * 1.5)));
  }

  return (
    <div>
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          {PERIOD_OPTIONS.map((opt) => {
            const active = period === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => setPeriod(opt.value)}
                className={`min-w-8 rounded-md px-2.5 py-1.5 text-xs font-semibold transition ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-500 hover:bg-slate-100 hover:text-slate-800'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-white p-0.5">
            <button
              type="button"
              onClick={zoomOut}
              title="차트 축소 (데이터 수 증가)"
              aria-label="차트 축소"
              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-base font-semibold text-slate-600 hover:bg-slate-100"
            >
              −
            </button>
            <button
              type="button"
              onClick={zoomIn}
              title="차트 확대 (데이터 수 감소)"
              aria-label="차트 확대"
              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-base font-semibold text-slate-600 hover:bg-slate-100"
            >
              +
            </button>
          </div>

          <button
            type="button"
            onClick={() => setChartType('candle')}
            title="캔들 차트"
            aria-label="캔들 차트"
            className={`inline-flex h-9 w-9 items-center justify-center rounded-lg border transition ${
              chartType === 'candle'
                ? 'border-blue-600 bg-blue-50 text-blue-700'
                : 'border-slate-200 bg-white text-slate-500 hover:bg-slate-50'
            }`}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path d="M7 4v3M7 17v3M17 4v3M17 17v3" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"/>
              <rect x="5" y="7" width="4" height="10" rx="1" stroke="currentColor" strokeWidth="1.6"/>
              <rect x="15" y="7" width="4" height="10" rx="1" stroke="currentColor" strokeWidth="1.6"/>
            </svg>
          </button>
          <button
            type="button"
            onClick={() => setChartType('area')}
            title="라인 차트"
            aria-label="라인 차트"
            className={`inline-flex h-9 w-9 items-center justify-center rounded-lg border transition ${
              chartType === 'area'
                ? 'border-blue-600 bg-blue-50 text-blue-700'
                : 'border-slate-200 bg-white text-slate-500 hover:bg-slate-50'
            }`}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path d="M4 16l5-6 4 4 7-8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>
              <path d="M14 6h6v6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
          </button>
        </div>
      </div>

      {chartType === 'candle' && (
        <div className="mb-2 flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
          <span className="inline-flex items-center gap-1"><span className="inline-block h-2 w-2 rounded-full bg-amber-500" />MA5</span>
          <span className="inline-flex items-center gap-1"><span className="inline-block h-2 w-2 rounded-full bg-emerald-500" />MA20</span>
          <span className="inline-flex items-center gap-1"><span className="inline-block h-2 w-2 rounded-full bg-violet-500" />MA60</span>
          <span className="inline-flex items-center gap-1"><span className="inline-block h-2 w-2 rounded-full bg-slate-300" />거래량</span>
        </div>
      )}

      <div className="relative">
        {loading && (
          <div className="absolute inset-0 z-10 flex items-center justify-center rounded-xl bg-slate-50/80">
            <div className="text-sm text-slate-500">차트 불러오는 중...</div>
          </div>
        )}
        {empty && !loading && (
          <div className="flex h-[360px] items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50 text-sm text-slate-500">
            차트 데이터를 불러오지 못했습니다.
          </div>
        )}
        <div ref={containerRef} className={empty ? 'hidden' : 'w-full'} />
      </div>
    </div>
  );
}
