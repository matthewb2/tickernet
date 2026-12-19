import { apiUrl } from '@/app/lib/apiBase';

export type QuoteMessage = {
  symbol: string;
  market: string;
  trId: string;
  price: string | null;
  changeRate: string | null;
  changeSign: string | null;
  volume: string | null;
  time: string | null;
  priceKrw?: string | null;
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

async function fetchCoinGeckoDirect(symbol: string): Promise<QuoteStatus | null> {
  try {
    const s = symbol.trim().toLowerCase();
    const [usdRes, krwRes] = await Promise.all([
      fetch(
        `https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&symbols=${encodeURIComponent(s)}&order=market_cap_desc&per_page=10&page=1&sparkline=false&price_change_percentage=24h`,
        { cache: 'no-store' }
      ),
      fetch(
        `https://api.coingecko.com/api/v3/coins/markets?vs_currency=krw&symbols=${encodeURIComponent(s)}&order=market_cap_desc&per_page=10&page=1&sparkline=false`,
        { cache: 'no-store' }
      ),
    ]);

    if (!usdRes.ok) return null;
    const usdArr = await usdRes.json();
    if (!Array.isArray(usdArr) || usdArr.length === 0) return null;

    const coin =
      usdArr.find((x: any) => String(x?.symbol || '').toLowerCase() === s) ?? usdArr[0];

    const priceNum = Number(coin?.current_price);
    if (!Number.isFinite(priceNum)) return null;

    let priceKrw: string | null = null;
    if (krwRes.ok) {
      const krwArr = await krwRes.json();
      if (Array.isArray(krwArr) && krwArr.length > 0) {
        const krwCoin = krwArr.find((x: any) => String(x?.symbol || '').toLowerCase() === s) ?? krwArr[0];
        const krwNum = Number(krwCoin?.current_price);
        if (Number.isFinite(krwNum)) {
          priceKrw = String(Math.round(krwNum));
        }
      }
    }

    const rateNum = Number(coin?.price_change_percentage_24h);
    const changeRate = Number.isFinite(rateNum) ? rateNum.toFixed(2) : null;
    const changeSign = Number.isFinite(rateNum)
      ? rateNum > 0
        ? '2'
        : rateNum < 0
          ? '5'
          : '3'
      : null;

    return {
      symbol: symbol.toUpperCase(),
      market: 'CRYPTO',
      subscribed: false,
      connected: false,
      latest: {
        symbol: symbol.toUpperCase(),
        market: 'CRYPTO',
        trId: 'COINGECKO',
        price: priceNum.toFixed(2),
        changeRate,
        changeSign,
        volume: coin?.total_volume != null ? String(coin.total_volume) : null,
        time: coin?.last_updated ? String(coin.last_updated) : null,
        priceKrw,
      },
    };
  } catch {
    return null;
  }
}

export async function subscribeQuote(symbol: string, market: string): Promise<QuoteStatus | null> {
  const body = JSON.stringify({ symbol, market });
  const headers = { 'Content-Type': 'application/json' };

  const backend = await fetchJson<QuoteStatus>(apiUrl('/api/quotes/subscribe'), { method: 'POST', headers, body });
  if (backend?.data) return backend.data;

  const local = await fetchJson<QuoteStatus>('/local-api/quotes/subscribe', { method: 'POST', headers, body });
  return local?.data ?? null;
}

export async function fetchQuoteStatus(symbol: string, market: string): Promise<QuoteStatus | null> {
  const qs = `?market=${encodeURIComponent(market)}`;
  const path = apiUrl(`/api/quotes/${encodeURIComponent(symbol)}${qs}`);
  const backend = await fetchJson<QuoteStatus>(path);
  if (backend?.data?.latest) return backend.data;

  // CRYPTO: 백엔드가 404/실패하거나 데이터가 없으면 프론트에서 CoinGecko 직접 호출
  if (market.toUpperCase() === 'CRYPTO') {
    const direct = await fetchCoinGeckoDirect(symbol);
    if (direct?.latest) return direct;
  }

  const local = await fetchJson<QuoteStatus>(`/local-api/quotes/${encodeURIComponent(symbol)}${qs}`);
  if (local?.data?.latest) return local.data;

  // 백엔드가 응답은 했지만 latest가 없는 경우(구독만 된 상태) 백엔드 결과를 반환
  return local?.data ?? backend?.data ?? null;
}

export function formatPrice(price: string | null | undefined, market: string): string | null {
  if (!price) return null;
  const n = Number(price);
  if (Number.isNaN(n)) return price;

  if (market === 'US' || market === 'CRYPTO') {
    return `$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }
  // 국내(KOSPI/KOSDAQ)
  return `${Math.round(n).toLocaleString('ko-KR')}원`;
}

export function formatKrwPrice(price: string | null | undefined): string | null {
  if (!price) return null;
  const n = Number(price);
  if (Number.isNaN(n)) return null;
  return `₩${Math.round(n).toLocaleString('ko-KR')}`;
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

export function formatQuoteTime(time: string | null | undefined): string | null {
  if (!time) return null;
  const raw = String(time).trim();
  if (!raw) return null;

  // ISO string (e.g. CoinGecko)
  if (raw.includes('T') || raw.includes('-')) {
    const d = new Date(raw);
    if (!Number.isNaN(d.getTime())) return formatKstDateTime(d);
  }

  // Unix seconds/millis (e.g. Yahoo)
  if (/^\d{10,13}$/.test(raw)) {
    const n = Number(raw);
    const ms = raw.length === 13 ? n : n * 1000;
    const d = new Date(ms);
    if (!Number.isNaN(d.getTime())) return formatKstDateTime(d);
  }

  // KIS HHMMSS
  if (/^\d{6}$/.test(raw)) {
    const hh = raw.slice(0, 2);
    const mm = raw.slice(2, 4);
    const ss = raw.slice(4, 6);
    const now = new Date();
    const y = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
    return `${y.replace(/-/g, '.')} ${hh}:${mm}:${ss}`;
  }

  return raw;
}

function formatKstDateTime(d: Date): string {
  const parts = new Intl.DateTimeFormat('ko-KR', {
    timeZone: 'Asia/Seoul',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(d);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  return `${get('year')}.${get('month')}.${get('day')} ${get('hour')}:${get('minute')}:${get('second')}`;
}
