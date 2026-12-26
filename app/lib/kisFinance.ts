export type StockAnalysisResponse = {
  ok: boolean;
  code?: string;
  message?: string;
  symbol?: string;
  market?: string;
  source?: string;
  fetchedAt?: string;
  price?: number | null;
  marketCapEok?: number | null;
  per?: number | null;
  pbr?: number | null;
  eps?: number | null;
  dividendYear?: number | null;
  dividendPerShare?: number | null;
  dividendYield?: number | null;
  warning?: string | null;
};

export async function fetchStockAnalysis(
  symbol: string,
  market: string
): Promise<StockAnalysisResponse> {
  const query = new URLSearchParams({ market, _ts: String(Date.now()) });
  const res = await fetch(
    `/local-api/finance/${encodeURIComponent(symbol)}?${query.toString()}`,
    { cache: 'no-store', headers: { 'Cache-Control': 'no-store' } }
  );
  const data = (await res.json().catch(() => ({}))) as StockAnalysisResponse;
  if (!res.ok && !data.message) {
    return { ok: false, code: 'HTTP_ERROR', message: `HTTP ${res.status}` };
  }
  return data;
}
