import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const NO_STORE = { 'Cache-Control': 'no-store, max-age=0', Pragma: 'no-cache', Expires: '0' };

function toYahooSymbol(symbol: string, market: string) {
  const s = symbol.trim().toUpperCase();
  const m = market.trim().toUpperCase();
  if (!s) return null;
  switch (m) {
    case 'KOSPI':
      return `${s}.KS`;
    case 'KOSDAQ':
      return `${s}.KQ`;
    case 'US':
    case 'NASDAQ':
    case 'NYSE':
    case 'AMEX':
      return s;
    default:
      return s;
  }
}

async function fetchFromCoinGecko(symbol: string) {
  const s = symbol.trim().toLowerCase();
  const [usdRes, krwRes] = await Promise.all([
    fetch(
      `https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&symbols=${encodeURIComponent(s)}&order=market_cap_desc&per_page=10&page=1&sparkline=false&price_change_percentage=24h`,
      { headers: { 'User-Agent': 'Mozilla/5.0', Accept: 'application/json' }, cache: 'no-store' }
    ),
    fetch(
      `https://api.coingecko.com/api/v3/coins/markets?vs_currency=krw&symbols=${encodeURIComponent(s)}&order=market_cap_desc&per_page=10&page=1&sparkline=false`,
      { headers: { 'User-Agent': 'Mozilla/5.0', Accept: 'application/json' }, cache: 'no-store' }
    ),
  ]);

  if (!usdRes.ok) {
    throw new Error(`CoinGecko status ${usdRes.status}`);
  }
  const usdArr = await usdRes.json();
  if (!Array.isArray(usdArr) || usdArr.length === 0) return null;

  const coin = usdArr.find((x: any) => String(x?.symbol || '').toLowerCase() === s) ?? usdArr[0];
  const priceNum = Number(coin?.current_price);
  if (!Number.isFinite(priceNum)) return null;

  let priceKrw: string | null = null;
  if (krwRes.ok) {
    const krwArr = await krwRes.json();
    if (Array.isArray(krwArr) && krwArr.length > 0) {
      const krwCoin = krwArr.find((x: any) => String(x?.symbol || '').toLowerCase() === s) ?? krwArr[0];
      const krwNum = Number(krwCoin?.current_price);
      if (Number.isFinite(krwNum)) priceKrw = String(Math.round(krwNum));
    }
  }

  const rateNum = Number(coin?.price_change_percentage_24h);
  const changeRate = Number.isFinite(rateNum) ? rateNum.toFixed(2) : null;
  const changeSign = Number.isFinite(rateNum) ? (rateNum > 0 ? '2' : rateNum < 0 ? '5' : '3') : null;

  return {
    symbol: symbol.toUpperCase(),
    market: 'CRYPTO',
    trId: 'COINGECKO',
    price: priceNum.toFixed(2),
    changeRate,
    changeSign,
    volume: coin?.total_volume != null ? String(coin.total_volume) : null,
    time: coin?.last_updated ? String(coin.last_updated) : null,
    raw: null,
    priceKrw,
  };
}

async function fetchFromYahoo(symbol: string, market: string) {
  const yahooSymbol = toYahooSymbol(symbol, market);
  if (!yahooSymbol) return null;

  const res = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(yahooSymbol)}?interval=1d&range=1d`, {
    headers: { 'User-Agent': 'Mozilla/5.0' },
    cache: 'no-store',
  });

  if (!res.ok) {
    throw new Error(`Yahoo Finance status ${res.status}`);
  }

  const json = await res.json();
  const meta = json?.chart?.result?.[0]?.meta;
  const priceNum = Number(meta?.regularMarketPrice);
  if (!Number.isFinite(priceNum)) return null;

  const prevClose = Number(meta?.chartPreviousClose ?? meta?.previousClose);
  let changeRate: string | null = null;
  let changeSign: string | null = null;
  if (Number.isFinite(prevClose) && prevClose !== 0) {
    const rate = ((priceNum - prevClose) / prevClose) * 100;
    changeRate = rate.toFixed(2);
    changeSign = rate > 0 ? '2' : rate < 0 ? '5' : '3';
  }

  const isUsd = market === 'US';
  const price = isUsd ? priceNum.toFixed(2) : String(Math.round(priceNum));

  return {
    symbol,
    market,
    trId: 'YAHOO',
    price,
    changeRate,
    changeSign,
    volume: null,
    time: meta?.regularMarketTime ? String(meta.regularMarketTime) : null,
    raw: null,
  };
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ symbol: string }> }
) {
  const { symbol: rawSymbol } = await context.params;
  const url = new URL(_request.url);
  const market = (url.searchParams.get('market') || '').trim().toUpperCase();
  const symbol = decodeURIComponent(rawSymbol).trim().toUpperCase();

  try {
    const latest = market === 'CRYPTO'
      ? await fetchFromCoinGecko(symbol)
      : await fetchFromYahoo(symbol, market);

    if (!latest) {
      return NextResponse.json({ success: false, data: null, error: { code: 'NO_PRICE', message: 'No price data' } }, { status: 404, headers: NO_STORE });
    }

    return NextResponse.json({
      success: true,
      data: {
        symbol,
        market,
        subscribed: false,
        connected: false,
        latest,
      },
    }, { headers: NO_STORE });
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Quote fetch failed';
    return NextResponse.json({ success: false, data: null, error: { code: 'QUOTE_FETCH_ERROR', message } }, { status: 500, headers: NO_STORE });
  }
}
