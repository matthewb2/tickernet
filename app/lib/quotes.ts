export type QuoteMessage = {
  symbol: string;
  market: string;
  trId: string;
  price: string | null;
  changeRate: string | null;
  changeSign: string | null;
  volume: string | null;
  time: string | null;
};

export type QuoteStatus = {
  symbol: string;
  market: string;
  subscribed: boolean;
  connected: boolean;
  latest: QuoteMessage | null;
};

type ApiResponse<T> = {
  success: boolean;
  data: T | null;
  error?: { code: string; message: string } | null;
};

async function fetchJson<T>(url: string, init?: RequestInit): Promise<ApiResponse<T> | null> {
  try {
    const res = await fetch(url, init);
    const json = (await res.json()) as ApiResponse<T>;
    if (!res.ok || !json.success) return null;
    return json;
  } catch {
    return null;
  }
}

export async function subscribeQuote(symbol: string, market: string): Promise<QuoteStatus | null> {
  const body = JSON.stringify({ symbol, market });
  const headers = { 'Content-Type': 'application/json' };

  const backend = await fetchJson<QuoteStatus>('/api/quotes/subscribe', { method: 'POST', headers, body });
  if (backend?.data) return backend.data;

  const local = await fetchJson<QuoteStatus>('/local-api/quotes/subscribe', { method: 'POST', headers, body });
  return local?.data ?? null;
}

export async function fetchQuoteStatus(symbol: string, market: string): Promise<QuoteStatus | null> {
  const qs = `?market=${encodeURIComponent(market)}`;
  const path = `/api/quotes/${encodeURIComponent(symbol)}${qs}`;
  const backend = await fetchJson<QuoteStatus>(path);
  if (backend?.data?.latest) return backend.data;

  const local = await fetchJson<QuoteStatus>(`/local-api/quotes/${encodeURIComponent(symbol)}${qs}`);
  if (local?.data) return local.data;

  // 백엔드가 응답은 했지만 latest가 없는 경우(구독만 된 상태) 백엔드 결과를 반환
  return backend?.data ?? null;
}

export function formatPrice(price: string | null | undefined, market: string): string | null {
  if (!price) return null;
  const n = Number(price);
  if (Number.isNaN(n)) return price;

  if (market === 'US') {
    return `$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }
  if (market === 'CRYPTO') {
    return `$${n.toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
  }
  // 국내(KOSPI/KOSDAQ)
  return `${Math.round(n).toLocaleString('ko-KR')}원`;
}

export function formatChangeRate(rate: string | null | undefined): string | null {
  if (!rate) return null;
  const n = Number(rate);
  if (Number.isNaN(n)) return rate;
  const sign = n > 0 ? '+' : '';
  return `${sign}${n.toFixed(2)}%`;
}

export function isPositiveChange(rate: string | null | undefined, sign: string | null | undefined): boolean | null {
  if (rate) {
    const n = Number(rate);
    if (!Number.isNaN(n)) return n >= 0;
  }
  // KIS sign: 1(상한)2(상승)3(보합)4(하한)5(하락)
  if (sign) {
    if (sign === '1' || sign === '2') return true;
    if (sign === '4' || sign === '5') return false;
  }
  return null;
}
