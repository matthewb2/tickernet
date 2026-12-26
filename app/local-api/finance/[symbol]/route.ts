import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const NO_STORE = { 'Cache-Control': 'no-store, max-age=0', Pragma: 'no-cache', Expires: '0' };

type KisRow = Record<string, string>;

let tokenCache: { token: string; expiresAt: number; appKey: string; appSecret: string; baseUrl: string } | null = null;

function parseExpiry(value: unknown): number {
  // KIS 응답 예: "2026-12-27 05:30:00" (KST)
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(value)) {
    const parsed = Date.parse(`${value.replace(' ', 'T')}+09:00`);
    if (Number.isFinite(parsed)) return parsed - 60_000;
  }
  return Date.now() + 20 * 60 * 60 * 1000;
}

function toNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(String(value).replace(/,/g, '').trim());
  return Number.isFinite(n) ? n : null;
}

async function getAccessToken(baseUrl: string, appKey: string, appSecret: string): Promise<string> {
  if (
    tokenCache &&
    tokenCache.appKey === appKey &&
    tokenCache.appSecret === appSecret &&
    tokenCache.baseUrl === baseUrl &&
    tokenCache.expiresAt > Date.now()
  ) {
    return tokenCache.token;
  }

  const res = await fetch(`${baseUrl}/oauth2/tokenP`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify({ grant_type: 'client_credentials', appkey: appKey, appsecret: appSecret }),
    cache: 'no-store',
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.access_token) {
    throw new Error(
      `KIS 접근토큰 발급 실패 (HTTP ${res.status}, ${data?.error_code ?? ''} ${data?.error_description ?? ''})`.trim()
    );
  }

  tokenCache = {
    token: String(data.access_token),
    expiresAt: parseExpiry(data.access_token_token_expired),
    appKey,
    appSecret,
    baseUrl,
  };
  return tokenCache.token;
}

async function fetchKis(
  baseUrl: string,
  accessToken: string,
  appKey: string,
  appSecret: string,
  path: string,
  trId: string,
  query: Record<string, string>
): Promise<Record<string, unknown>> {
  const res = await fetch(`${baseUrl}${path}?${new URLSearchParams(query).toString()}`, {
    method: 'GET',
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      Accept: 'text/plain',
      authorization: `Bearer ${accessToken}`,
      appkey: appKey,
      appsecret: appSecret,
      custtype: 'P',
      tr_id: trId,
      tr_cont: '',
    },
    cache: 'no-store',
  });

  if (!res.ok) {
    throw new Error(`KIS ${trId} HTTP ${res.status}`);
  }
  const json = await res.json().catch(() => null);
  if (!json) {
    throw new Error(`KIS ${trId} 응답 파싱 실패`);
  }
  if (json.rt_cd !== '0') {
    throw new Error(`${json.msg1 || 'KIS 조회 오류'}${json.msg_cd ? ` (${json.msg_cd})` : ''}`);
  }
  return json as Record<string, unknown>;
}

function summarizeDividend(rows: KisRow[], price: number | null) {
  const byYear = new Map<number, number>();
  for (const row of rows) {
    const date = String(row?.record_date ?? '');
    const year = Number(date.slice(0, 4));
    const amount = toNumber(row?.per_sto_divi_amt);
    if (!Number.isFinite(year) || amount === null || amount <= 0) continue;
    byYear.set(year, (byYear.get(year) ?? 0) + amount);
  }

  const years = [...byYear.keys()].sort((a, b) => b - a);
  const dividendYear = years[0] ?? null;
  const dividendPerShare = dividendYear !== null ? byYear.get(dividendYear)! : null;
  const dividendYield =
    dividendPerShare !== null && price !== null && price > 0
      ? Math.round((dividendPerShare / price) * 10000) / 100
      : null;

  return { dividendYear, dividendPerShare, dividendYield };
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ symbol: string }> }
) {
  try {
    const { symbol: rawSymbol } = await params;
    const symbol = decodeURIComponent(rawSymbol ?? '').trim().toUpperCase();
    const market = (new URL(request.url).searchParams.get('market') ?? '').toUpperCase();

    if (!/^\d{6}$/.test(symbol)) {
      return NextResponse.json(
        { ok: false, code: 'INVALID_SYMBOL', message: '국내 종목코드 6자리가 필요합니다.' },
        { headers: NO_STORE }
      );
    }
    if (market === 'US' || market === 'CRYPTO') {
      return NextResponse.json(
        { ok: false, code: 'UNSUPPORTED_MARKET', message: 'KIS 종목분석은 국내주식(KOSPI·KOSDAQ)만 제공합니다.' },
        { headers: NO_STORE }
      );
    }

    const baseUrl = (process.env.KIS_BASE_URL || 'https://openapi.koreainvestment.com:9443').replace(/\/$/, '');
    const appKey = process.env.KIS_APP_KEY || '';
    const appSecret = process.env.KIS_APP_SECRET || '';
    if (!appKey || !appSecret) {
      return NextResponse.json(
        { ok: false, code: 'MISSING_CREDENTIALS', message: 'KIS_APP_KEY / KIS_APP_SECRET 이 설정되지 않았습니다.' },
        { headers: NO_STORE }
      );
    }

    let accessToken: string;
    try {
      accessToken = await getAccessToken(baseUrl, appKey, appSecret);
    } catch (error) {
      return NextResponse.json(
        { ok: false, code: 'KIS_AUTH_ERROR', message: error instanceof Error ? error.message : 'KIS 인증 실패' },
        { headers: NO_STORE }
      );
    }

    let quote: KisRow;
    try {
      const res = await fetchKis(baseUrl, accessToken, appKey, appSecret,
        '/uapi/domestic-stock/v1/quotations/inquire-price', 'FHKST01010100',
        { FID_COND_MRKT_DIV_CODE: 'J', FID_INPUT_ISCD: symbol }
      );
      quote = (res.output && typeof res.output === 'object' ? res.output : {}) as KisRow;
    } catch (error) {
      return NextResponse.json(
        {
          ok: false,
          code: 'KIS_QUOTE_ERROR',
          message: error instanceof Error ? error.message : 'KIS 시세 조회 실패',
          fetchedAt: new Date().toISOString(),
        },
        { headers: NO_STORE }
      );
    }

    const currentYear = new Date().getUTCFullYear();
    let dividend: { dividendYear: number | null; dividendPerShare: number | null; dividendYield: number | null } = {
      dividendYear: null,
      dividendPerShare: null,
      dividendYield: null,
    };
    let warning: string | null = null;

    try {
      const res = await fetchKis(baseUrl, accessToken, appKey, appSecret,
        '/uapi/domestic-stock/v1/ksdinfo/dividend', 'HHKDB669102C0',
        {
          CTS: '',
          GB1: '0',
          F_DT: `${currentYear - 5}0101`,
          T_DT: `${currentYear}1231`,
          SHT_CD: symbol,
          HIGH_GB: '',
        }
      );
      const raw = res.output1;
      const rows: KisRow[] = Array.isArray(raw)
        ? (raw as KisRow[])
        : raw && typeof raw === 'object'
          ? [raw as KisRow]
          : [];
      dividend = summarizeDividend(rows, toNumber(quote.stck_prpr));
    } catch (error) {
      warning = `배당정보 조회 실패: ${error instanceof Error ? error.message : '알 수 없는 오류'}`;
    }

    return NextResponse.json(
      {
        ok: true,
        symbol,
        market: market || 'DOMESTIC',
        source: 'KIS',
        fetchedAt: new Date().toISOString(),
        price: toNumber(quote.stck_prpr),
        marketCapEok: toNumber(quote.hts_avls),
        per: toNumber(quote.per),
        pbr: toNumber(quote.pbr),
        eps: toNumber(quote.eps),
        ...dividend,
        warning,
      },
      { headers: NO_STORE }
    );
  } catch (error) {
    return NextResponse.json(
      {
        ok: false,
        code: 'INTERNAL_ERROR',
        message: error instanceof Error ? error.message : '종목분석 조회 중 오류가 발생했습니다.',
      },
      { status: 500, headers: NO_STORE }
    );
  }
}
