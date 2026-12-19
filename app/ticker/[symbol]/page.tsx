'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { TICKER_DATA, TICKER_CATALOG, formatReturnRate, type TickerItem } from '@/data/tickers';
import AuthButton from '@/app/components/AuthButton';
import NotificationBell from '@/app/components/NotificationBell';
import { fetchQuoteStatus, formatChangeRate, formatKrwPrice, formatPrice, formatQuoteTime, isPositiveChange, subscribeQuote } from '@/app/lib/quotes';
import { saveRecentView } from '@/app/lib/recentViews';
import { createNotification } from '@/app/lib/notifications';
import { createComment, fetchComments, type TickerComment } from '@/app/lib/comments';
import PriceChart from '@/app/components/PriceChart';
import { apiUrl } from '@/app/lib/apiBase';

type UiComment = {
  id: number | string;
  parentId?: number | string | null;
  author: string;
  role: 'USER' | 'AI';
  returnRate?: number | null;
  content: string;
  createdAtLabel: string;
};

function toUiComment(c: TickerComment): UiComment {
  return {
    id: c.id,
    parentId: c.parentId,
    author: c.authorName,
    role: c.role === 'AI' ? 'AI' : 'USER',
    returnRate: c.returnRate,
    content: c.content,
    createdAtLabel: formatCommentTime(c.createdAt),
  };
}

function formatCommentTime(iso: string | null) {
  if (!iso) return '-';
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return new Intl.DateTimeFormat('ko-KR', {
      timeZone: 'Asia/Seoul',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(d);
  } catch {
    return iso;
  }
}

export default function TickerDetailPage() {
  const params = useParams<{ symbol: string }>();
  const symbolParam = decodeURIComponent(params.symbol ?? '');

  const ticker: TickerItem = (() => {
    const found = TICKER_DATA.find((t) => t.symbol.toLowerCase() === symbolParam.toLowerCase());
    if (found) return found;

    const catalog = TICKER_CATALOG.find((t) => t.symbol.toLowerCase() === symbolParam.toLowerCase());
    if (catalog) {
      return {
        symbol: catalog.symbol,
        name: catalog.name,
        market: catalog.market,
        price: '-',
        changeRate: '0.00%',
        isPositive: true,
        aiHeadline: `${catalog.name} 실시간 시세를 불러오는 중입니다.`,
        aiSummary: 'KIS 실시간 시세 연동 데이터가 수신되면 현재가/등락률이 자동으로 반영됩니다.',
        avgHolderReturn: 0,
        returnBuckets: [
          { label: '+10% 이상', percentage: 25, minRate: 10, maxRate: 999 },
          { label: '0% ~ +10%', percentage: 25, minRate: 0, maxRate: 10 },
          { label: '-15% ~ 0%', percentage: 25, minRate: -15, maxRate: 0 },
          { label: '-15% 이하', percentage: 25, minRate: -999, maxRate: -15 },
        ],
        updatedAtKst: '-',
        comments: [
          {
            id: `c-${catalog.symbol}-1`,
            author: 'TickerNet 🧚 AI',
            role: '🧚 AI 브리핑',
            returnRate: null,
            content: `[1초 요약] ${catalog.name}(${catalog.symbol}) 상세 페이지입니다. 실시간 현재가가 수신되면 자동으로 표시됩니다.`,
            createdAtKst: '-',
          },
        ],
      };
    }

    return {
      symbol: symbolParam || 'UNKNOWN',
      name: symbolParam || '알 수 없는 종목',
      market: 'KOSPI',
      price: '-',
      changeRate: '0.00%',
      isPositive: true,
      aiHeadline: '종목 정보를 찾을 수 없습니다.',
      aiSummary: '검색 추천 목록에서 종목을 선택해 주세요.',
      avgHolderReturn: 0,
      returnBuckets: [
        { label: '+10% 이상', percentage: 25, minRate: 10, maxRate: 999 },
        { label: '0% ~ +10%', percentage: 25, minRate: 0, maxRate: 10 },
        { label: '-15% ~ 0%', percentage: 25, minRate: -15, maxRate: 0 },
        { label: '-15% 이하', percentage: 25, minRate: -999, maxRate: -15 },
      ],
      updatedAtKst: '-',
      comments: [],
    };
  })();

  // 1단계 수익률 자가 입력 상태
  const [returnInput, setReturnInput] = useState('-30');
  const [myReturn, setMyReturn] = useState<number | null>(-30);

  // 토론 댓글 상태
  const [comments, setComments] = useState<UiComment[]>(
    (ticker.comments || []).map((c) => ({
      id: c.id,
      parentId: null,
      author: c.author,
      role: c.role === '🧚 AI 브리핑' ? 'AI' : 'USER',
      returnRate: c.returnRate ?? null,
      content: c.content,
      createdAtLabel: c.createdAtKst,
    }))
  );
  const [question, setQuestion] = useState('');
  const [replyText, setReplyText] = useState('');
  const [replyTargetId, setReplyTargetId] = useState<number | string | null>(null);
  const [isAnswering, setIsAnswering] = useState(false);
  const [isSubmittingReply, setIsSubmittingReply] = useState(false);
  const [activeTab, setActiveTab] = useState<'chart' | 'returns' | 'discussion'>('chart');

  const [livePrice, setLivePrice] = useState<string | null>(null);
  const [livePriceKrw, setLivePriceKrw] = useState<string | null>(null);
  const [liveChangeRate, setLiveChangeRate] = useState<string | null>(null);
  const [liveIsPositive, setLiveIsPositive] = useState<boolean | null>(null);
  const [livePriceTime, setLivePriceTime] = useState<string | null>(null);
  const livePriceRef = useRef<string | null>(null);
  const liveChangeRateRef = useRef<string | null>(null);

  const [aiHeadline, setAiHeadline] = useState(ticker.aiHeadline);
  const [aiSummary, setAiSummary] = useState(ticker.aiSummary);
  const [aiUpdatedAt, setAiUpdatedAt] = useState(ticker.updatedAtKst);
  const [aiLoading, setAiLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    const apply = (q: { price: string | null; changeRate: string | null; changeSign: string | null; priceKrw?: string | null; time?: string | null } | null) => {
      if (cancelled || !q || !q.price) return;
      const p = formatPrice(q.price, ticker.market);
      const krw = formatKrwPrice(q.priceKrw);
      const c = formatChangeRate(q.changeRate);
      const pos = isPositiveChange(q.changeRate, q.changeSign);
      const t = formatQuoteTime(q.time);
      if (p) {
        setLivePrice(p);
        livePriceRef.current = p;
      }
      if (krw) setLivePriceKrw(krw);
      if (c) {
        setLiveChangeRate(c);
        liveChangeRateRef.current = c;
      }
      if (pos !== null) setLiveIsPositive(pos);
      if (t) setLivePriceTime(t);
    };

    async function load() {
      const status = ticker.market === 'CRYPTO' ? null : await subscribeQuote(ticker.symbol, ticker.market);
      const latest = status?.latest ?? (await fetchQuoteStatus(ticker.symbol, ticker.market))?.latest ?? null;
      apply(latest);
    }

    load();
    const timer = setInterval(async () => {
      const status = await fetchQuoteStatus(ticker.symbol, ticker.market);
      apply(status?.latest ?? null);
    }, 5000);

    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [ticker.symbol, ticker.market]);

  const displayPrice = livePrice;
  const displayPriceKrw = livePriceKrw;
  const displayChangeRate = liveChangeRate;
  const displayIsPositive = liveIsPositive ?? ticker.isPositive;

  useEffect(() => {
    const token = localStorage.getItem('accessToken');
    if (token) {
      void saveRecentView({ symbol: ticker.symbol, market: ticker.market, name: ticker.name });
    }
  }, [ticker.symbol, ticker.market, ticker.name]);

  useEffect(() => {
    let cancelled = false;

    async function loadBriefing() {
      try {
        const params = new URLSearchParams({
          name: ticker.name,
          market: ticker.market,
          price: livePriceRef.current ?? ticker.price,
          changeRate: liveChangeRateRef.current ?? ticker.changeRate,
        });
        const q = params.toString();
        const urls = [
          apiUrl(`/api/briefings/${encodeURIComponent(ticker.symbol)}?${q}`),
          `/local-api/briefings/${encodeURIComponent(ticker.symbol)}?${q}`,
        ];

        let data: any = null;
        for (const url of urls) {
          try {
            const res = await fetch(url, { cache: 'no-store' });
            const json = await res.json();
            if (res.ok && json?.success && json.data) {
              data = json.data;
              break;
            }
          } catch {
            // try next
          }
        }

        if (!cancelled && data) {
          setAiHeadline(data.headline || ticker.aiHeadline);
          setAiSummary(data.summary || ticker.aiSummary);
          setAiUpdatedAt(data.updatedAtKst || ticker.updatedAtKst);
        }
      } catch {
        // fallback to static
      } finally {
        if (!cancelled) setAiLoading(false);
      }
    }

    setAiLoading(true);
    const t = setTimeout(() => {
      void loadBriefing();
    }, 1200);

    return () => {
      cancelled = true;
      clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ticker.symbol]);

  const handleSaveMyReturn = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseFloat(returnInput);
    setMyReturn(Number.isNaN(parsed) ? null : parsed);
  };

  useEffect(() => {
    let cancelled = false;
    async function loadComments() {
      const items = await fetchComments(ticker.symbol, ticker.market);
      if (cancelled) return;
      if (items.length > 0) {
        setComments(items.map(toUiComment));
      }
    }
    void loadComments();
    return () => {
      cancelled = true;
    };
  }, [ticker.symbol, ticker.market]);

  const handleAsk = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = question.trim();
    if (!trimmed || isAnswering) return;

    setIsAnswering(true);
    const savedQuestion = await createComment({
      symbol: ticker.symbol,
      market: ticker.market,
      content: trimmed,
      returnRate: myReturn,
      role: 'USER',
    });

    const questionComment: UiComment = savedQuestion
      ? toUiComment(savedQuestion)
      : {
          id: `u-${Date.now()}`,
          parentId: null,
          author: '투자자',
          role: 'USER',
          returnRate: myReturn,
          content: trimmed,
          createdAtLabel: '방금 전 (KST)',
        };

    setComments((prev) => [...prev, questionComment]);
    setQuestion('');

    setTimeout(() => {
      void (async () => {
        const compareNote =
          myReturn !== null
            ? ` 현재 입력하신 수익률(${formatReturnRate(myReturn)}, 1단계·미인증)은 홀더 평균(${formatReturnRate(
                ticker.avgHolderReturn
              )})과 비교해 참고하실 수 있습니다.`
            : '';

        const changeText = displayChangeRate ?? ticker.changeRate ?? '변동률 확인 중';
        const answer = `"${trimmed}"에 대한 1초 브리핑입니다. ${ticker.name}(${ticker.symbol})은 ${changeText} 흐름이며, ${aiHeadline} 요인이 관찰됩니다.${compareNote}`;

        const savedAi = typeof questionComment.id === 'number'
          ? await createComment({
              symbol: ticker.symbol,
              market: ticker.market,
              content: answer,
              parentId: questionComment.id,
              role: 'AI',
              authorName: 'TickerNet 🧚 AI',
            })
          : null;

        const aiMsg: UiComment = savedAi
          ? toUiComment(savedAi)
          : {
              id: `ai-${Date.now()}`,
              parentId: questionComment.id,
              author: 'TickerNet 🧚 AI',
              role: 'AI',
              returnRate: null,
              content: answer,
              createdAtLabel: '방금 전 (KST)',
            };
        setComments((prev) => [...prev, aiMsg]);
        setIsAnswering(false);

        await createNotification({
          type: 'message',
          title: '🧚 AI 답변이 도착했습니다',
          body: `${ticker.name} 질문에 대한 답변: ${answer}`.slice(0, 120),
          targetUrl: `/ticker/${encodeURIComponent(ticker.symbol)}`,
        });
      })();
    }, 800);
  };

  const handleReplySubmit = async (parent: UiComment) => {
    const trimmed = replyText.trim();
    if (!trimmed || isSubmittingReply) return;
    if (typeof parent.id !== 'number') {
      // static/local comment: local-only reply
      const localReply: UiComment = {
        id: `r-${Date.now()}`,
        parentId: parent.id,
        author: '투자자',
        role: 'USER',
        returnRate: myReturn,
        content: trimmed,
        createdAtLabel: '방금 전 (KST)',
      };
      setComments((prev) => [...prev, localReply]);
      setReplyText('');
      setReplyTargetId(null);
      return;
    }

    setIsSubmittingReply(true);
    const saved = await createComment({
      symbol: ticker.symbol,
      market: ticker.market,
      content: trimmed,
      parentId: parent.id,
      returnRate: myReturn,
      role: 'USER',
    });
    const reply: UiComment = saved
      ? toUiComment(saved)
      : {
          id: `r-${Date.now()}`,
          parentId: parent.id,
          author: '투자자',
          role: 'USER',
          returnRate: myReturn,
          content: trimmed,
          createdAtLabel: '방금 전 (KST)',
        };
    setComments((prev) => [...prev, reply]);
    setReplyText('');
    setReplyTargetId(null);
    setIsSubmittingReply(false);
  };

  const matchedBucket =
    myReturn !== null
      ? ticker.returnBuckets.find((b) => myReturn >= b.minRate && myReturn < b.maxRate)
      : null;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-4 py-4">
          <Link href="/" className="text-sm font-semibold text-blue-600 hover:underline">
            ← 전체 브리핑 피드로 돌아가기
          </Link>
          <div className="flex items-center gap-3">
            <span className="text-xs font-medium text-slate-500">TickerNet 상세 분석</span>
            <NotificationBell />
            <AuthButton />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl space-y-6 px-4 py-8">
        {/* 종목 & AI 브리핑 카드 */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6">
          <div className="flex flex-wrap items-baseline justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700">
                  {ticker.market}
                </span>
                <span className="text-sm text-slate-500">{ticker.symbol}</span>
              </div>
              <h1 className="mt-2 text-2xl font-bold text-slate-900">{ticker.name}</h1>
            </div>

            <div className="text-right">
              {displayPrice ? (
                <div className="text-2xl font-bold text-slate-900">{displayPrice}</div>
              ) : (
                <div className="ml-auto h-8 w-36 animate-pulse rounded bg-slate-200" />
              )}

              {ticker.market === 'CRYPTO' && displayPriceKrw && (
                <div className="mt-0.5 text-sm font-medium text-slate-500">{displayPriceKrw}</div>
              )}

              {displayChangeRate ? (
                <div
                  className={`text-sm font-bold ${
                    displayIsPositive ? 'text-rose-600' : 'text-blue-600'
                  }`}
                >
                  {displayChangeRate}
                </div>
              ) : (
                <div className="ml-auto mt-2 h-4 w-20 animate-pulse rounded bg-slate-200" />
              )}

              {livePriceTime ? (
                <div className="mt-1 text-xs text-slate-400">{livePriceTime} 기준</div>
              ) : (
                <div className="ml-auto mt-2 h-3 w-32 animate-pulse rounded bg-slate-100" />
              )}
            </div>
          </div>

          <div className="mt-5 rounded-xl border border-blue-200 bg-blue-50/60 p-5">
            <div className="flex items-center justify-between text-xs text-blue-700">
              <span className="font-bold">🧚 AI 실시간 원인 브리핑</span>
              <span>{aiLoading ? '생성 중...' : `기준: ${aiUpdatedAt}`}</span>
            </div>

            {aiLoading ? (
              <div className="mt-3 animate-pulse space-y-2">
                <div className="h-5 w-3/4 rounded bg-blue-100" />
                <div className="h-4 w-full rounded bg-blue-100/80" />
                <div className="h-4 w-11/12 rounded bg-blue-100/80" />
                <div className="h-4 w-2/3 rounded bg-blue-100/80" />
              </div>
            ) : (
              <>
                <h2 className="mt-2 text-base font-bold text-slate-900">{aiHeadline}</h2>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-700">{aiSummary}</p>
              </>
            )}
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white">
          <div className="border-b border-slate-200 px-4 pt-3">
            <div className="flex gap-1 overflow-x-auto">
              {[
                { key: 'chart', label: '가격 차트' },
                { key: 'returns', label: '수익률 분포' },
                { key: 'discussion', label: '종목 토론' },
              ].map((tab) => {
                const active = activeTab === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setActiveTab(tab.key as 'chart' | 'returns' | 'discussion')}
                    className={`whitespace-nowrap border-b-2 px-4 py-3 text-sm font-semibold transition ${
                      active
                        ? 'border-blue-600 text-blue-700'
                        : 'border-transparent text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="p-6">
            {activeTab === 'chart' && (
              <div>
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-slate-900">가격 차트</h2>
              <p className="mt-1 text-xs text-slate-500">최근 3개월 기준 가격 추이</p>
            </div>
            <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
              {ticker.market}
            </span>
          </div>
          <div className="mt-4">
            <PriceChart symbol={ticker.symbol} market={ticker.market} />
          </div>
              </div>
            )}

            {activeTab === 'returns' && (
              <div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-bold text-slate-900">{ticker.name} 홀더 수익률 분포</h2>
              <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                1단계 · 미인증
              </span>
            </div>
            <span className="text-xs text-slate-500">
              평균 수익률:{' '}
              <strong
                className={ticker.avgHolderReturn >= 0 ? 'text-rose-600' : 'text-blue-600'}
              >
                {formatReturnRate(ticker.avgHolderReturn)}
              </strong>
            </span>
          </div>

          {/* 내 수익률 입력 폼 */}
          <form onSubmit={handleSaveMyReturn} className="mt-4 flex flex-wrap items-center gap-2">
            <label className="text-xs font-semibold text-slate-700">내 수익률:</label>
            <input
              type="number"
              step="0.1"
              value={returnInput}
              onChange={(e) => setReturnInput(e.target.value)}
              className="w-28 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
            />
            <span className="text-sm text-slate-600">%</span>
            <button
              type="submit"
              className="rounded-xl bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
            >
              내 위치 반영
            </button>
          </form>

          {/* 비교 피드백 배너 */}
          {myReturn !== null && (
            <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700">
              내 수익률은 <strong className="text-slate-900">{formatReturnRate(myReturn)}</strong>
              (1단계 · 미인증)이며,{' '}
              {matchedBucket ? (
                <span>
                  <strong className="text-blue-700">{matchedBucket.label}</strong> 구간(전체 홀더 중{' '}
                  <strong>{matchedBucket.percentage}%</strong>)에 해당합니다.
                </span>
              ) : null}{' '}
              {myReturn < 0 && ticker.avgHolderReturn > 0 ? (
                <span className="mt-1 block text-xs text-slate-600">
                  * 홀더 평균 수익률이 플러스({formatReturnRate(ticker.avgHolderReturn)})로 집계되어
                  있어, 보유 종목 및 포트폴리오 비중을 함께 점검해 볼 수 있습니다.
                </span>
              ) : myReturn < 0 && ticker.avgHolderReturn < 0 ? (
                <span className="mt-1 block text-xs text-slate-600">
                  * 홀더 평균 수익률 역시 마이너스({formatReturnRate(ticker.avgHolderReturn)}) 구간으로
                  관측됩니다.
                </span>
              ) : null}
            </div>
          )}

          {/* 구간별 비율 바 */}
          <div className="mt-5 space-y-3">
            {ticker.returnBuckets.map((bucket) => {
              const isMine = matchedBucket?.label === bucket.label;
              return (
                <div key={bucket.label}>
                  <div className="mb-1 flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-700">
                      {bucket.label}{' '}
                      {isMine && (
                        <span className="ml-1.5 rounded bg-blue-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                          내 위치
                        </span>
                      )}
                    </span>
                    <span className="font-semibold text-slate-600">{bucket.percentage}%</span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className={`h-full rounded-full ${
                        isMine ? 'bg-blue-600' : 'bg-slate-400'
                      }`}
                      style={{ width: `${bucket.percentage}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
              </div>
            )}

            {activeTab === 'discussion' && (
              <div>
          <h2 className="text-lg font-bold text-slate-900">AI 질문 & 종목 토론</h2>
          <p className="mt-1 text-xs text-slate-500">
            질문을 남기면 1초 뒤 AI가 답변하며, 설정한 1단계 수익률 태그가 댓글에 함께 표시됩니다.
          </p>

          <form onSubmit={handleAsk} className="mt-4 flex gap-2">
            <input
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder={`오늘 ${ticker.name} 무엇 때문에 오르고 있나요?`}
              className="flex-1 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none"
            />
            <button
              type="submit"
              disabled={isAnswering}
              className="rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:opacity-50"
            >
              {isAnswering ? '🧚 AI 분석 중...' : '질문하기'}
            </button>
          </form>

          <div className="mt-6 space-y-3">
            {comments.filter((c) => !c.parentId).map((comment) => {
              const isAi = comment.role === 'AI';
              const replies = comments.filter((r) => String(r.parentId ?? '') === String(comment.id));
              const isReplyOpen = String(replyTargetId ?? '') === String(comment.id);
              return (
                <div key={comment.id} className="space-y-2">
                  <div
                    className={`rounded-xl border p-4 ${
                      isAi
                        ? 'border-blue-200 bg-blue-50/50'
                        : 'border-slate-200 bg-white'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-slate-900">{comment.author}</span>
                        {isAi && (
                          <span className="rounded bg-blue-600 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                            AI
                          </span>
                        )}
                        {!isAi && comment.returnRate !== null && comment.returnRate !== undefined && (
                          <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                            1단계·미인증 {formatReturnRate(comment.returnRate)}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="text-slate-400">{comment.createdAtLabel}</span>
                        <button
                          type="button"
                          onClick={() => {
                            setReplyTargetId((prev) => (String(prev ?? '') === String(comment.id) ? null : comment.id));
                            setReplyText('');
                          }}
                          className="font-semibold text-blue-600 hover:underline"
                        >
                          답글
                        </button>
                      </div>
                    </div>
                    <p className="mt-2 text-sm leading-relaxed text-slate-700">{comment.content}</p>

                    {isReplyOpen && (
                      <div className="mt-3 flex gap-2">
                        <input
                          type="text"
                          value={replyText}
                          onChange={(e) => setReplyText(e.target.value)}
                          placeholder="답글을 입력하세요"
                          className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none"
                        />
                        <button
                          type="button"
                          disabled={isSubmittingReply}
                          onClick={() => void handleReplySubmit(comment)}
                          className="rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                        >
                          {isSubmittingReply ? '등록 중...' : '답글 등록'}
                        </button>
                      </div>
                    )}
                  </div>

                  {replies.length > 0 && (
                    <div className="ml-4 space-y-2 border-l-2 border-slate-100 pl-3">
                      {replies.map((reply) => {
                        const replyIsAi = reply.role === 'AI';
                        return (
                          <div
                            key={reply.id}
                            className={`rounded-xl border p-3 ${
                              replyIsAi ? 'border-blue-200 bg-blue-50/40' : 'border-slate-200 bg-slate-50/60'
                            }`}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                              <div className="flex items-center gap-2">
                                <span className="font-semibold text-slate-500">↳ 답글</span>
                                <span className="font-bold text-slate-900">{reply.author}</span>
                                {replyIsAi && (
                                  <span className="rounded bg-blue-600 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                                    AI
                                  </span>
                                )}
                              </div>
                              <span className="text-slate-400">{reply.createdAtLabel}</span>
                            </div>
                            <p className="mt-2 text-sm leading-relaxed text-slate-700">{reply.content}</p>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
              </div>
            )}
          </div>
        </section>

      </main>
    </div>
  );
}
