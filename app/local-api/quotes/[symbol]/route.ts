import { NextResponse } from 'next/server';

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
    case 'CRYPTO':
      return s.includes('-') ? s : `${s}-USD`;
    default:
      return s;
  }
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
    const yahooSymbol = toYahooSymbol(symbol, market);
    if (!yahooSymbol) {
      return NextResponse.json({ success: false, data: null, error: { code: 'INVALID_SYMBOL', message: 'symbol is required' } }, { status: 400 });
    }

    const res = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(yahooSymbol)}?interval=1d&range=1d`, {
      headers: { 'User-Agent': 'Mozilla/5.0' },
      cache: 'no-store',
    });

    if (!res.ok) {
      return NextResponse.json({ success: false, data: null, error: { code: 'YAHOO_ERROR', message: `Yahoo Finance status ${res.status}` } }, { status: 502 });
    }

    const json = await res.json();
    const meta = json?.chart?.result?.[0]?.meta;
    const priceNum = Number(meta?.regularMarketPrice);
    if (!Number.isFinite(priceNum)) {
      return NextResponse.json({ success: false, data: null, error: { code: 'NO_PRICE', message: 'No price data' } }, { status: 404 });
    }

    const prevClose = Number(meta?.chartPreviousClose ?? meta?.previousClose);
    let changeRate: string | null = null;
    let changeSign: string | null = null;
    if (Number.isFinite(prevClose) && prevClose !== 0) {
      const rate = ((priceNum - prevClose) / prevClose) * 100;
      changeRate = rate.toFixed(2);
      changeSign = rate > 0 ? '2' : rate < 0 ? '5' : '3';
    }

    const isUsd = market === 'US' || market === 'CRYPTO';
    const price = isUsd ? priceNum.toFixed(2) : String(Math.round(priceNum));

    return NextResponse.json({
      success: true,
      data: {
        symbol,
        market,
        subscribed: false,
        connected: false,
        latest: {
          symbol,
          market,
          trId: 'YAHOO',
          price,
          changeRate,
          changeSign,
          volume: null,
          time: meta?.regularMarketTime ? String(meta.regularMarketTime) : null,
          raw: null,
        },
      },
    });
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Yahoo fetch failed';
    return NextResponse.json({ success: false, data: null, error: { code: 'YAHOO_FETCH_ERROR', message } }, { status: 500 });
  }
}
