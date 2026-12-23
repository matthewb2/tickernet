import { NextRequest, NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type CandlePoint = { time: string; open: number; high: number; low: number; close: number; volume?: number };
type Period = 'day' | 'week' | 'month' | 'year';

function toIsoDate(ts: number) {
  const ms = ts > 10_000_000_000 ? ts : ts * 1000;
  return new Date(ms).toISOString().slice(0, 10);
}

function dedupeAndSort(points: CandlePoint[]) {
  const map = new Map<string, CandlePoint>();
  for (const p of points) map.set(p.time, p);
  return Array.from(map.values()).sort((a, b) => a.time.localeCompare(b.time));
}

function normalizePeriod(v: string | null): Period {
  if (v === 'week' || v === 'month' || v === 'year' || v === 'day') return v;
  return 'day';
}

async function fetchYahoo(symbol: string, market: string, period: Period): Promise<CandlePoint[]> {
  let yahooSymbol = symbol;
  const m = market.toUpperCase();
  if (m === 'KOSPI') yahooSymbol = `${symbol}.KS`;
  else if (m === 'KOSDAQ') yahooSymbol = `${symbol}.KQ`;
  else if (m === 'US') yahooSymbol = symbol.toUpperCase();

  const config =
    period === 'year' ? { interval: '1wk', range: '10y' } :
    period === 'month' ? { interval: '1mo', range: '5y' } :
    period === 'week' ? { interval: '1wk', range: '2y' } :
    { interval: '1d', range: '3mo' };

  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(yahooSymbol)}?interval=${config.interval}&range=${config.range}`;
  const res = await fetch(url, {
    headers: { 'User-Agent': 'Mozilla/5.0', Accept: 'application/json' },
    cache: 'no-store',
  });
  if (!res.ok) return [];
  const json = await res.json();
  const result = json?.chart?.result?.[0];
  const timestamps: number[] = result?.timestamp ?? [];
  const quote = result?.indicators?.quote?.[0] ?? {};
  const opens: Array<number | null> = quote.open ?? [];
  const highs: Array<number | null> = quote.high ?? [];
  const lows: Array<number | null> = quote.low ?? [];
  const closes: Array<number | null> = quote.close ?? [];

  const volumes: Array<number | null> = quote.volume ?? [];

  const out: CandlePoint[] = [];
  for (let i = 0; i < timestamps.length; i++) {
    const close = closes[i];
    if (close == null || !Number.isFinite(close)) continue;
    const open = opens[i];
    const high = highs[i];
    const low = lows[i];
    const volume = volumes[i];
    out.push({
      time: toIsoDate(timestamps[i]),
      open: Number.isFinite(open as number) ? Number(open) : Number(close),
      high: Number.isFinite(high as number) ? Number(high) : Number(close),
      low: Number.isFinite(low as number) ? Number(low) : Number(close),
      close: Number(close),
      volume: Number.isFinite(volume as number) ? Number(volume) : undefined,
    });
  }
  return dedupeAndSort(out);
}

const COINGECKO_IDS: Record<string, string> = {
  btc: 'bitcoin',
  eth: 'ethereum',
  xrp: 'ripple',
  sol: 'solana',
  bnb: 'binancecoin',
  doge: 'dogecoin',
  ada: 'cardano',
  trx: 'tron',
  usdc: 'usd-coin',
  usdt: 'tether',
};

async function fetchCoinGecko(symbol: string, period: Period): Promise<CandlePoint[]> {
  const s = symbol.toLowerCase();
  const id = COINGECKO_IDS[s] ?? s;
  // CoinGecko OHLC supports 1/7/14/30/90/180/365/max (candle granularity auto-selected)
  const days = period === 'year' ? 'max' : period === 'month' ? 'max' : period === 'week' ? '365' : '90';
  const url = `https://api.coingecko.com/api/v3/coins/${encodeURIComponent(id)}/ohlc?vs_currency=usd&days=${days}`;
  const res = await fetch(url, {
    headers: { 'User-Agent': 'Mozilla/5.0', Accept: 'application/json' },
    cache: 'no-store',
  });
  if (!res.ok) return [];
  const json = await res.json();
  const rows: Array<[number, number, number, number, number]> = Array.isArray(json) ? json : [];
  const out: CandlePoint[] = [];
  for (const row of rows) {
    const [ts, open, high, low, close] = row;
    if (![open, high, low, close].every((v) => Number.isFinite(v))) continue;
    out.push({ time: toIsoDate(ts), open, high, low, close });
  }

  // volume (best-effort)
  try {
    const vRes = await fetch(`https://api.coingecko.com/api/v3/coins/${encodeURIComponent(id)}/market_chart?vs_currency=usd&days=${days}`, {
      headers: { 'User-Agent': 'Mozilla/5.0', Accept: 'application/json' },
      cache: 'no-store',
    });
    if (vRes.ok) {
      const vJson = await vRes.json();
      const vols: Array<[number, number]> = Array.isArray(vJson?.total_volumes) ? vJson.total_volumes : [];
      const volMap = new Map<string, number>();
      for (const [ts, v] of vols) {
        if (Number.isFinite(v)) volMap.set(toIsoDate(ts), v);
      }
      for (const c of out) {
        const v = volMap.get(c.time);
        if (typeof v === 'number') c.volume = v;
      }
    }
  } catch {
    // ignore volume errors
  }

  return dedupeAndSort(out);
}

export async function GET(
  _req: NextRequest,
  ctx: { params: Promise<{ symbol: string }> }
) {
  try {
    const { symbol } = await ctx.params;
    const market = (_req.nextUrl.searchParams.get('market') || '').toUpperCase();
    const period = normalizePeriod(_req.nextUrl.searchParams.get('period'));
    const candles = market === 'CRYPTO'
      ? await fetchCoinGecko(symbol, period)
      : await fetchYahoo(symbol, market, period);

    return NextResponse.json({
      success: true,
      data: {
        symbol: symbol.toUpperCase(),
        market,
        period,
        candles,
        points: candles.map((c) => ({ time: c.time, value: c.close })),
      },
    }, { headers: { 'Cache-Control': 'no-store, max-age=0', Pragma: 'no-cache', Expires: '0' } });
  } catch (e: any) {
    return NextResponse.json({ success: false, error: { message: e?.message ?? 'chart error' } }, { status: 500 });
  }
}
