'use client';

import { useCallback, useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { fetchStockAnalysis, type StockAnalysisResponse } from '@/app/lib/kisFinance';

type Props = {
  symbol: string;
  market: string;
};

function formatNumber(value?: number | null, suffix = ''): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '-';
  return `${value.toLocaleString('ko-KR', { maximumFractionDigits: 2 })}${suffix}`;
}

function formatMarketCap(eok?: number | null): string {
  if (eok === null || eok === undefined || !Number.isFinite(eok)) return '-';
  if (eok >= 10000) {
    return `${(eok / 10000).toLocaleString('ko-KR', { maximumFractionDigits: 1 })}조원`;
  }
  return `${eok.toLocaleString('ko-KR', { maximumFractionDigits: 0 })}억원`;
}

const METRICS: { label: string; format: (data: StockAnalysisResponse) => string }[] = [
  { label: '시가총액', format: (d) => formatMarketCap(d.marketCapEok) },
  { label: 'PER', format: (d) => formatNumber(d.per, '배') },
  { label: 'PBR', format: (d) => formatNumber(d.pbr, '배') },
  { label: 'EPS', format: (d) => formatNumber(d.eps, '원') },
  { label: '주당배당금', format: (d) => formatNumber(d.dividendPerShare, '원') },
  { label: '배당수익률', format: (d) => formatNumber(d.dividendYield, '%') },
];

export default function StockAnalysisPanel({ symbol, market }: Props) {
  const [data, setData] = useState<StockAnalysisResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchStockAnalysis(symbol, market);
      if (!res.ok) {
        setData(null);
        setError(res.message || 'KIS 종목분석을 조회할 수 없습니다.');
        return;
      }
      setData(res);
    } catch (e) {
      setData(null);
      setError(e instanceof Error ? e.message : '종목분석 조회 중 오류가 발생했습니다.');
    } finally {
      setLoading(false);
    }
  }, [symbol, market]);

  useEffect(() => {
    void load();
  }, [load]);

  const domestic = /^\d{6}$/.test(symbol.trim()) && market !== 'US' && market !== 'CRYPTO';

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-bold text-slate-900">종목분석</h2>
            <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600">
              한국투자증권 KIS
            </span>
          </div>
          <p className="mt-1 text-sm text-slate-500">
            {data?.dividendYear ? `${data.dividendYear}년 배당 기준 · ` : ''}
            한국투자증권 제공
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          disabled={loading}
          aria-label="종목분석 새로고침"
          className="inline-flex h-9 w-9 items-center justify-center rounded border border-slate-200 text-slate-600 transition hover:border-slate-400 hover:text-slate-900 disabled:opacity-50"
        >
          <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
        </button>
      </div>

      {!domestic ? (
        <div className="rounded border border-slate-200 bg-slate-50 px-4 py-6 text-center text-sm text-slate-600">
          KIS 종목분석은 국내주식(KOSPI·KOSDAQ) 종목에만 제공됩니다.
        </div>
      ) : loading ? (
        <div className="divide-y divide-slate-100 rounded border border-slate-200">
          {METRICS.map((m) => (
            <div key={m.label} className="flex h-12 items-center justify-between px-4">
              <div className="h-4 w-20 animate-pulse rounded bg-slate-100" />
              <div className="h-4 w-24 animate-pulse rounded bg-slate-100" />
            </div>
          ))}
        </div>
      ) : error ? (
        <div className="rounded border border-rose-200 bg-rose-50 px-4 py-4 text-sm text-rose-800">
          <p className="font-semibold">종목분석을 불러오지 못했습니다.</p>
          <p className="mt-1 text-rose-700">{error}</p>
          <button
            type="button"
            onClick={() => void load()}
            className="mt-3 inline-flex items-center gap-1.5 rounded border border-rose-300 bg-white px-3 py-1.5 text-xs font-semibold text-rose-800 hover:bg-rose-100"
          >
            <RefreshCw size={13} /> 다시 시도
          </button>
        </div>
      ) : data ? (
        <>
          {data.warning && (
            <p className="rounded border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
              {data.warning}
            </p>
          )}
          <div className="overflow-x-auto rounded border border-slate-200">
            <table className="min-w-full border-collapse text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-2.5">항목</th>
                  <th className="px-4 py-2.5 text-right">값</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-800">
                {METRICS.map((m) => (
                  <tr key={m.label} className="hover:bg-slate-50">
                    <th scope="row" className="px-4 py-3 font-medium text-slate-600">
                      {m.label}
                    </th>
                    <td className="px-4 py-3 text-right text-base font-bold tabular-nums text-slate-900">
                      {m.format(data)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      ) : null}
    </div>
  );
}
