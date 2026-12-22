import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

function getKstNow() {
  const now = new Date();
  const kst = new Date(now.getTime() + 9 * 60 * 60 * 1000);
  const y = kst.getUTCFullYear();
  const m = String(kst.getUTCMonth() + 1).padStart(2, '0');
  const d = String(kst.getUTCDate()).padStart(2, '0');
  const hh = String(kst.getUTCHours()).padStart(2, '0');
  const mm = String(kst.getUTCMinutes()).padStart(2, '0');
  return `${y}-${m}-${d} ${hh}:${mm} KST`;
}

export async function GET(
  request: Request,
  context: { params: Promise<{ symbol: string }> }
) {
  const { symbol: rawSymbol } = await context.params;
  const url = new URL(request.url);
  const symbol = decodeURIComponent(rawSymbol).trim().toUpperCase();
  const name = (url.searchParams.get('name') || symbol).trim();
  const market = (url.searchParams.get('market') || '').trim();
  const price = (url.searchParams.get('price') || '정보 없음').trim();
  const changeRate = (url.searchParams.get('changeRate') || '정보 없음').trim();

  const apiKey = process.env.GROQ_API_KEY;
  const model = process.env.LLM_MODEL || 'llama-3.1-8b-instant';
  const baseUrl = process.env.GROQ_BASE_URL || 'https://api.groq.com/openai/v1';

  if (!apiKey) {
    return NextResponse.json(
      { success: false, data: null, error: { code: 'GROQ_NOT_CONFIGURED', message: 'GROQ_API_KEY가 설정되지 않았습니다.' } },
      { status: 500 }
    );
  }

  try {
    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model,
        temperature: 0.3,
        response_format: { type: 'json_object' },
        messages: [
          {
            role: 'system',
            content:
              '너는 한국 주식/미국주식/코인 시황을 짧게 설명하는 금융 브리핑 도우미다. 확실하지 않은 내용은 단정하지 말고 "가능성", "관찰됨" 같은 표현을 사용한다. 반드시 JSON 객체로만 답하고 키는 headline, summary 두 개만 사용한다. headline은 1문장, summary는 2~3문장 이내 한국어로 작성한다.',
          },
          {
            role: 'user',
            content: `다음 종목의 실시간 원인 브리핑을 작성해줘.\n종목명: ${name}\n심볼: ${symbol}\n시장: ${market}\n현재가: ${price}\n등락률: ${changeRate}\n요구사항: 현재 등락률/시장 맥락을 바탕으로 투자자가 이해하기 쉬운 원인 브리핑을 작성하되, 추측성 정보는 단정하지 말 것.`,
          },
        ],
      }),
      cache: 'no-store',
    });

    if (!res.ok) {
      const text = await res.text();
      return NextResponse.json(
        { success: false, data: null, error: { code: 'GROQ_ERROR', message: `Groq API 실패 (${res.status})`, detail: text.slice(0, 300) } },
        { status: 502 }
      );
    }

    const json = await res.json();
    const content = json?.choices?.[0]?.message?.content ?? '';
    let headline = `${name} 시황 브리핑`;
    let summary = '현재 시세 기준으로 변동 요인을 확인 중입니다.';

    try {
      const parsed = JSON.parse(content);
      if (typeof parsed?.headline === 'string' && parsed.headline.trim()) headline = parsed.headline.trim();
      if (typeof parsed?.summary === 'string' && parsed.summary.trim()) summary = parsed.summary.trim();
    } catch {
      if (typeof content === 'string' && content.trim()) summary = content.trim();
    }

    return NextResponse.json({
      success: true,
      data: {
        symbol,
        name,
        market,
        headline,
        summary,
        updatedAtKst: getKstNow(),
        source: 'groq',
      },
    });
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Groq fetch failed';
    return NextResponse.json({ success: false, data: null, error: { code: 'BRIEFING_ERROR', message } }, { status: 500 });
  }
}
