import { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

type KakaoDoc = {
  title?: string;
  contents?: string;
  url?: string;
  datetime?: string;
};

function stripHtml(s: string) {
  return s.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
}

function getKakaoKey() {
  return (process.env.KAKAO_API || process.env.KAKAO_REST_API_KEY || '').trim();
}

async function searchKakaoNews(query: string): Promise<KakaoDoc[]> {
  const key = getKakaoKey();
  if (!key) return [];

  const url = `https://dapi.kakao.com/v2/search/web?query=${encodeURIComponent(query)}&sort=recency&size=5&page=1`;
  const res = await fetch(url, {
    headers: {
      Authorization: `KakaoAK ${key}`,
    },
    cache: 'no-store',
  });

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    console.error('[KAKAO SEARCH] failed', res.status, text.slice(0, 200));
    return [];
  }

  const json = await res.json().catch(() => null);
  const docs: KakaoDoc[] = Array.isArray(json?.documents) ? json.documents : [];
  return docs.slice(0, 5);
}

function buildFallbackAnswer(params: {
  question: string;
  name: string;
  symbol: string;
  changeRate: string;
  headline: string;
  myReturn: number | null;
  avgHolderReturn: number | null;
  news: KakaoDoc[];
}) {
  const { question, name, symbol, changeRate, headline, myReturn, avgHolderReturn, news } = params;
  const compareNote =
    myReturn !== null && avgHolderReturn !== null
      ? ` 현재 입력하신 수익률(${myReturn.toFixed(2)}%, 1단계·미인증)은 홀더 평균(${avgHolderReturn.toFixed(2)}%)과 비교해 참고하실 수 있습니다.`
      : '';

  const newsNote = news.length > 0
    ? ` 관련 뉴스로는 "${stripHtml(news[0].title || '')}" 등이 확인됩니다.`
    : '';

  return `"${question}"에 대한 답변입니다. ${name}(${symbol})은 ${changeRate} 흐름이며, ${headline || '관련 이슈'}가 관찰됩니다.${newsNote}${compareNote}`;
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ symbol: string }> }
) {
  try {
    const { symbol: rawSymbol } = await context.params;
    const symbol = decodeURIComponent(rawSymbol).trim().toUpperCase();
    const body = await req.json().catch(() => ({}));

    const question = String(body?.question ?? '').trim();
    const name = String(body?.name ?? symbol).trim() || symbol;
    const market = String(body?.market ?? '').trim();
    const price = String(body?.price ?? '정보 없음').trim();
    const changeRate = String(body?.changeRate ?? '정보 없음').trim();
    const headline = String(body?.headline ?? '').trim();
    const myReturn = typeof body?.myReturn === 'number' && Number.isFinite(body.myReturn) ? body.myReturn : null;
    const avgHolderReturn = typeof body?.avgHolderReturn === 'number' && Number.isFinite(body.avgHolderReturn) ? body.avgHolderReturn : null;

    if (!question) {
      return NextResponse.json({ success: false, error: { message: 'question is required' } }, { status: 400 });
    }

    // 1) Kakao web search (news-like recent web docs)
    const query = `${name} ${symbol} 주가 뉴스`;
    const news = await searchKakaoNews(query);

    const newsContext = news.length > 0
      ? news.map((d, i) => {
          const title = stripHtml(d.title || '');
          const contents = stripHtml(d.contents || '');
          const dt = (d.datetime || '').slice(0, 10);
          return `[${i + 1}] ${dt} ${title}\n${contents}`;
        }).join('\n\n')
      : '관련 뉴스 검색 결과 없음';

    // 2) LLM answer (Groq)
    const apiKey = (process.env.GROQ_API_KEY || '').trim();
    const model = process.env.LLM_MODEL || 'llama-3.1-8b-instant';
    const baseUrl = process.env.GROQ_BASE_URL || 'https://api.groq.com/openai/v1';

    let answer = '';
    if (apiKey) {
      const system = [
        '너는 TickerNet의 종목 토론 AI 답변 도우미다.',
        '반드시 한국어로 답한다.',
        '사용자의 질문에 직접 답하되, 아래 제공된 종목 정보와 뉴스 검색 결과를 근거로 설명한다.',
        '뉴스 검색 결과에 없는 사실은 단정하지 말고 "확인 필요/가능성"으로 표현한다.',
        '투자 권유(매수/매도 추천)는 하지 않는다.',
        '답변은 3~6문장으로 간결하게 작성하고, 필요하면 마지막에 한 문장으로 리스크/확인 포인트를 덧붙인다.',
        '과장된 표현을 피하고 실무적인 톤을 유지한다.',
      ].join(' ');

      const userPrompt = [
        `질문: ${question}`,
        '',
        `[종목 정보]`,
        `- 종목명: ${name}`,
        `- 심볼: ${symbol}`,
        `- 시장: ${market || '정보 없음'}`,
        `- 현재가: ${price}`,
        `- 변동률: ${changeRate}`,
        `- AI 브리핑 헤드라인: ${headline || '정보 없음'}`,
        myReturn !== null ? `- 사용자 수익률(1단계·미인증): ${myReturn.toFixed(2)}%` : '- 사용자 수익률: 미입력',
        avgHolderReturn !== null ? `- 홀더 평균 수익률: ${avgHolderReturn.toFixed(2)}%` : '- 홀더 평균 수익률: 정보 없음',
        '',
        `[카카오 웹 검색 뉴스/문서 결과]`,
        newsContext,
      ].join('\n');

      const llmRes = await fetch(`${baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model,
          temperature: 0.3,
          messages: [
            { role: 'system', content: system },
            { role: 'user', content: userPrompt },
          ],
        }),
        cache: 'no-store',
      });

      if (llmRes.ok) {
        const llmJson = await llmRes.json().catch(() => null);
        const content = llmJson?.choices?.[0]?.message?.content;
        if (typeof content === 'string' && content.trim()) {
          answer = content.trim();
        }
      } else {
        const errText = await llmRes.text().catch(() => '');
        console.error('[ANSWER LLM] failed', llmRes.status, errText.slice(0, 200));
      }
    }

    if (!answer) {
      answer = buildFallbackAnswer({ question, name, symbol, changeRate, headline, myReturn, avgHolderReturn, news });
    }

    return NextResponse.json({
      success: true,
      data: {
        answer,
        news: news.map((d) => ({
          title: stripHtml(d.title || ''),
          url: d.url || '',
          datetime: d.datetime || '',
        })),
      },
    });
  } catch (e: any) {
    console.error('[ANSWER API] error', e);
    return NextResponse.json({ success: false, error: { message: e?.message ?? 'answer error' } }, { status: 500 });
  }
}
