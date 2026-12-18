import { NextResponse } from 'next/server';

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const symbol = String(body?.symbol ?? '').trim().toUpperCase();
    const market = String(body?.market ?? '').trim().toUpperCase();

    // 로컬 fallback: 실제 구독은 하지 않고 상태만 반환 (GET에서 Yahoo fallback 사용)
    return NextResponse.json({
      success: true,
      data: {
        symbol,
        market,
        subscribed: false,
        connected: false,
        latest: null,
      },
    });
  } catch {
    return NextResponse.json({
      success: true,
      data: { symbol: '', market: '', subscribed: false, connected: false, latest: null },
    });
  }
}
