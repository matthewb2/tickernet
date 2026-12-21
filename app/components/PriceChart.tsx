'use client';

import { useEffect, useRef, useState } from 'react';

type CandlePoint = { time: string; open: number; high: number; low: number; close: number };
type ChartType = 'candle' | 'area';
type Period = 'day' | 'week' | 'month' | 'year';

const PERIOD_OPTIONS: { value: Period; label: string }[] = [
  { value: 'day', label: '일' },
  { value: 'week', label: '주' },
  { value: 'month', label: '월' },
  { value: 'year', label: '년' },
];

export default function PriceChart({
  symbol,
  market,
}: {
  symbol: string;
  market: string;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [loading, setLoading] = useState(true);
  const [empty, setEmpty] = useState(false);
  const [candles, setCandles] = useState<CandlePoint[]>([]);
  const [chartType, setChartType] = useState<ChartType>('candle');
  const [period, setPeriod] = useState<Period>('day');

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

  useEffect(() => {
    if (!containerRef.current || candles.length === 0) return;

    let chart: any = null;
    let resizeObserver: ResizeObserver | null = null;
    let disposed = false;

    async function render() {
      const lw = await import('lightweight-charts');
      if (disposed || !containerRef.current) return;
      const { createChart, ColorType, CandlestickSeries, AreaSeries } = lw as any;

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
        height: 300,
        width: containerRef.current.clientWidth,
      });

      if (chartType === 'candle') {
        const series = chart.addSeries(CandlestickSeries, {
          upColor: '#ef4444',
          downColor: '#3b82f6',
          borderUpColor: '#ef4444',
          borderDownColor: '#3b82f6',
          wickUpColor: '#ef4444',
          wickDownColor: '#3b82f6',
        });
        series.setData(candles.map((c) => ({ time: c.time, open: c.open, high: c.high, low: c.low, close: c.close })));
      } else {
        const series = chart.addSeries(AreaSeries, {
          lineColor: '#2563eb',
          topColor: 'rgba(37, 99, 235, 0.28)',
          bottomColor: 'rgba(37, 99, 235, 0.02)',
          lineWidth: 2,
        });
        series.setData(candles.map((c) => ({ time: c.time, value: c.close })));
      }

      chart.timeScale().fitContent();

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
    };
  }, [candles, chartType]);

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

      <div className="relative">
        {loading && (
          <div className="absolute inset-0 z-10 flex items-center justify-center rounded-xl bg-slate-50/80">
            <div className="text-sm text-slate-500">차트 불러오는 중...</div>
          </div>
        )}
        {empty && !loading && (
          <div className="flex h-[300px] items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50 text-sm text-slate-500">
            차트 데이터를 불러오지 못했습니다.
          </div>
        )}
        <div ref={containerRef} className={empty ? 'hidden' : 'w-full'} />
      </div>
    </div>
  );
}
