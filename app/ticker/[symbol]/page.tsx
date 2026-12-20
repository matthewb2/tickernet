'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { TICKER_DATA, TICKER_CATALOG, formatReturnRate, type TickerItem } from '@/data/tickers';
import AuthButton from '@/app/components/AuthButton';
import NotificationBell from '@/app/components/NotificationBell';
import {
  fetchQuoteStatus,
  formatChangeRate,
  formatKrwPrice,
  formatPrice,
  formatQuoteTime,
  isPositiveChange,
  subscribeQuote,
} from '@/app/lib/quotes';
import { saveRecentView } from '@/app/lib/recentViews';
import { createNotification } from '@/app/lib/notifications';
import { createComment, fetchComments, type TickerComment } from '@/app/lib/comments';
import PriceChart from '@/app/components/PriceChart';
import { apiUrl } from '@/app/lib/apiBase';

type BriefingData = { headline?: string; summary?: string; updatedAtKst?: string };
const BRIEFING_FALLBACK_TTL_MS = 5 * 60 * 1000;
const briefingFallbackCache = new Map<string, { data: BriefingData; at: number }>();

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

  const [returnInput, setReturnInput] = useState('-30');
  const [myReturn, setMyReturn] = useState<number | null>(-30);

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

    const apply = (
      q: {
        price: string | null;
        changeRate: string | null;
        changeSign: string | null;
        priceKrw?: string | null;
        time?: string | null;
      } | null
    ) => {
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
        const key = `${ticker.market.toUpperCase()}:${ticker.symbol.toUpperCase()}`;
        const backendUrl = apiUrl(`/api/briefings/${encodeURIComponent(ticker.symbol)}?${q}`);
        const localUrl = `/local-api/briefings/${encodeURIComponent(ticker.symbol)}?${q}`;

        let data: BriefingData | null = null;

        // 1차: 백엔드(서버 캐시)
        let backendStatus = 0;
        try {
          const res = await fetch(backendUrl, { cache: 'no-store' });
          backendStatus = res.status;
          const json = await res.json().catch(() => null);
          if (res.ok && json?.success && json.data) {
            data = json.data;
          }
        } catch {
          // backend unavailable
        }

        // 2차: 백엔드가 404이거나 실패한 경우에만 프런트 폴백(단기 캐시)
        if (!data) {
          const cached = briefingFallbackCache.get(key);
          if (cached && Date.now() - cached.at < BRIEFING_FALLBACK_TTL_MS) {
            data = cached.data;
          } else {
            const shouldFallback = backendStatus === 404 || backendStatus === 0 || backendStatus >= 500;
            if (shouldFallback) {
              try {
                const res = await fetch(localUrl, { cache: 'no-store' });
                const json = await res.json().catch(() => null);
                const localData = (json?.data ?? null) as BriefingData | null;
                if (res.ok && localData?.headline) {
                  data = localData;
                  briefingFallbackCache.set(key, { data: localData, at: Date.now() });
                }
              } catch {
                // ignore
              }
            }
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
    void loadBriefing();

    return () => {
      cancelled = true;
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

        const savedAi =
          typeof questionComment.id === 'number'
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
    <div className="min-h-screen bg-white text-slate-900">
      <header className="sticky top-0 z-10 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-3">
          <Link href="/" className="text-sm font-semibold text-blue-600 hover:underline">
            ← 전체 브리핑 피드
          </Link>
          <div className="flex items-center gap-3">
            <span className="hidden text-sm text-slate-500 sm:inline">TickerNet 상세 분석</span>
            <NotificationBell />
            <AuthButton />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl divide-y divide-slate-200 px-6 py-5">
        {/* 종목 헤더 & AI 브리핑 (플랫 문서형) */}
        <section className="pb-6">
          <div className="flex flex-wrap items-start justify-between gap-6">
            <div>
              <div className="flex items-center gap-2 text-sm">
                <span className="font-semibold text-slate-700">{ticker.market}</span>
                <span className="text-slate-300">·</span>
                <span className="font-mono text-slate-500">{ticker.symbol}</span>
              </div>
              <h1 className="mt-1 text-3xl font-bold tracking-tight text-slate-900">{ticker.name}</h1>
            </div>

            <div className="text-right">
              {displayPrice ? (
                <div className="text-3xl font-bold tabular-nums text-slate-900">{displayPrice}</div>
              ) : (
                <div className="ml-auto h-9 w-36 animate-pulse bg-slate-200" />
              )}

              {ticker.market === 'CRYPTO' && displayPriceKrw && (
                <div className="mt-0.5 text-sm font-medium tabular-nums text-slate-500">
                  {displayPriceKrw}
                </div>
              )}

              <div className="mt-1 flex items-center justify-end gap-2 text-sm">
                {displayChangeRate ? (
                  <span
                    className={`font-bold tabular-nums ${
                      displayIsPositive ? 'text-rose-600' : 'text-blue-600'
                    }`}
                  >
                    {displayChangeRate}
                  </span>
                ) : (
                  <span className="h-4 w-16 animate-pulse bg-slate-200" />
                )}
                {livePriceTime && (
                  <span className="text-slate-400">{livePriceTime} 기준</span>
                )}
              </div>
            </div>
          </div>

          <div className="mt-5 border-l-2 border-blue-600 pl-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-blue-700">
              <span className="font-bold">🧚 AI 실시간 원인 브리핑</span>
              <span className="text-slate-500">
                {aiLoading ? '생성 중...' : `기준: ${aiUpdatedAt}`}
              </span>
            </div>

            {aiLoading ? (
              <div className="mt-2.5 animate-pulse space-y-2">
                <div className="h-5 w-3/4 bg-slate-100" />
                <div className="h-4 w-full bg-slate-100" />
                <div className="h-4 w-2/3 bg-slate-100" />
              </div>
            ) : (
              <>
                <h2 className="mt-1.5 text-base font-bold text-slate-900">{aiHeadline}</h2>
                <p className="mt-1 text-[15px] leading-relaxed text-slate-700">{aiSummary}</p>
              </>
            )}
          </div>
        </section>

        {/* 탭 네비게이션 + 본문 (카드 래퍼 제거) */}
        <section className="pt-1">
          <nav className="flex gap-6 overflow-x-auto border-b border-slate-200">
            {[
              { key: 'chart', label: '가격 차트' },
              { key: 'returns', label: '수익률 분포' },
              { key: 'discussion', label: `종목 토론 (${comments.filter((c) => !c.parentId).length})` },
            ].map((tab) => {
              const active = activeTab === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setActiveTab(tab.key as 'chart' | 'returns' | 'discussion')}
                  className={`whitespace-nowrap border-b-2 py-3 text-[15px] font-semibold transition ${
                    active
                      ? 'border-blue-600 text-blue-700'
                      : 'border-transparent text-slate-500 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </nav>

          <div className="py-6">
            {activeTab === 'chart' && (
              <div>
                <div className="mb-4 flex items-center justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-bold text-slate-900">가격 차트</h2>
                    <p className="text-sm text-slate-500">최근 3개월 기준 가격 추이</p>
                  </div>
                  <span className="text-sm font-medium text-slate-500">{ticker.market}</span>
                </div>
                <PriceChart symbol={ticker.symbol} market={ticker.market} />
              </div>
            )}

            {activeTab === 'returns' && (
              <div className="space-y-5">
                <div className="flex flex-wrap items-baseline justify-between gap-3">
                  <div className="flex flex-wrap items-baseline gap-2">
                    <h2 className="text-lg font-bold text-slate-900">{ticker.name} 홀더 수익률 분포</h2>
                    <span className="text-sm text-slate-500">1단계 · 미인증</span>
                  </div>
                  <span className="text-sm text-slate-600">
                    평균 수익률:{' '}
                    <strong
                      className={ticker.avgHolderReturn >= 0 ? 'text-rose-600' : 'text-blue-600'}
                    >
                      {formatReturnRate(ticker.avgHolderReturn)}
                    </strong>
                  </span>
                </div>

                <form onSubmit={handleSaveMyReturn} className="flex flex-wrap items-center gap-2.5">
                  <label className="text-sm font-semibold text-slate-700">내 수익률</label>
                  <input
                    type="number"
                    step="0.1"
                    value={returnInput}
                    onChange={(e) => setReturnInput(e.target.value)}
                    className="w-28 border-b-2 border-slate-300 bg-transparent px-2 py-1.5 text-[15px] font-medium tabular-nums text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                  <span className="text-sm text-slate-600">%</span>
                  <button
                    type="submit"
                    className="ml-1 bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
                  >
                    내 위치 반영
                  </button>
                </form>

                {myReturn !== null && (
                  <div className="border-l-2 border-slate-900 bg-slate-50 px-4 py-3 text-[15px] text-slate-700">
                    내 수익률은 <strong className="text-slate-900">{formatReturnRate(myReturn)}</strong>
                    (1단계 · 미인증)이며,{' '}
                    {matchedBucket ? (
                      <span>
                        <strong className="text-blue-700">{matchedBucket.label}</strong> 구간(전체 홀더 중{' '}
                        <strong>{matchedBucket.percentage}%</strong>)에 해당합니다.
                      </span>
                    ) : null}
                    {myReturn < 0 && ticker.avgHolderReturn > 0 && (
                      <span className="mt-1 block text-sm text-slate-600">
                        * 홀더 평균 수익률이 플러스({formatReturnRate(ticker.avgHolderReturn)})로 집계되어
                        있어, 보유 종목 및 포트폴리오 비중을 함께 점검해 볼 수 있습니다.
                      </span>
                    )}
                    {myReturn < 0 && ticker.avgHolderReturn < 0 && (
                      <span className="mt-1 block text-sm text-slate-600">
                        * 홀더 평균 수익률 역시 마이너스({formatReturnRate(ticker.avgHolderReturn)}) 구간으로
                        관측됩니다.
                      </span>
                    )}
                  </div>
                )}

                <div className="space-y-4 pt-1">
                  {ticker.returnBuckets.map((bucket) => {
                    const isMine = matchedBucket?.label === bucket.label;
                    return (
                      <div key={bucket.label}>
                        <div className="mb-1.5 flex items-center justify-between text-sm">
                          <span className="font-semibold text-slate-800">
                            {bucket.label}
                            {isMine && (
                              <span className="ml-2 font-bold text-blue-600">· 내 위치</span>
                            )}
                          </span>
                          <span className="font-semibold tabular-nums text-slate-600">
                            {bucket.percentage}%
                          </span>
                        </div>
                        <div className="h-2.5 w-full bg-slate-100">
                          <div
                            className={`h-full ${isMine ? 'bg-blue-600' : 'bg-slate-400'}`}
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
              <div className="space-y-5">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">AI 질문 & 종목 토론</h2>
                  <p className="mt-0.5 text-sm text-slate-500">
                    질문을 남기면 1초 뒤 AI가 답변하며, 설정한 1단계 수익률 태그가 함께 표시됩니다.
                  </p>
                </div>

                <form onSubmit={handleAsk} className="flex gap-2">
                  <input
                    type="text"
                    value={question}
                    onChange={(e) => setQuestion(e.target.value)}
                    placeholder={`오늘 ${ticker.name} 무엇 때문에 오르고 있나요?`}
                    className="flex-1 border-b-2 border-slate-300 bg-transparent px-2 py-2.5 text-[15px] text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={isAnswering}
                    className="bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:opacity-50"
                  >
                    {isAnswering ? '🧚 AI 분석 중...' : '질문하기'}
                  </button>
                </form>

                <div className="divide-y divide-slate-200 border-t border-slate-200">
                  {comments
                    .filter((c) => !c.parentId)
                    .map((comment) => {
                      const isAi = comment.role === 'AI';
                      const replies = comments.filter(
                        (r) => String(r.parentId ?? '') === String(comment.id)
                      );
                      const isReplyOpen = String(replyTargetId ?? '') === String(comment.id);
                      return (
                        <article
                          key={comment.id}
                          className={`py-4 ${isAi ? 'bg-blue-50/40 px-3' : ''}`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-bold text-slate-900">{comment.author}</span>
                              {isAi && (
                                <span className="font-semibold text-blue-600">AI</span>
                              )}
                              {!isAi &&
                                comment.returnRate !== null &&
                                comment.returnRate !== undefined && (
                                  <span className="text-slate-500">
                                    1단계·미인증 {formatReturnRate(comment.returnRate)}
                                  </span>
                                )}
                            </div>
                            <div className="flex items-center gap-3">
                              <span className="text-xs text-slate-400">{comment.createdAtLabel}</span>
                              <button
                                type="button"
                                onClick={() => {
                                  setReplyTargetId((prev) =>
                                    String(prev ?? '') === String(comment.id) ? null : comment.id
                                  );
                                  setReplyText('');
                                }}
                                className="text-sm font-semibold text-blue-600 hover:underline"
                              >
                                답글
                              </button>
                            </div>
                          </div>

                          <p className="mt-2 text-[15px] leading-relaxed text-slate-800">
                            {comment.content}
                          </p>

                          {isReplyOpen && (
                            <div className="mt-3 flex gap-2">
                              <input
                                type="text"
                                value={replyText}
                                onChange={(e) => setReplyText(e.target.value)}
                                placeholder="답글을 입력하세요"
                                className="flex-1 border-b border-slate-300 bg-transparent px-2 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
                              />
                              <button
                                type="button"
                                disabled={isSubmittingReply}
                                onClick={() => void handleReplySubmit(comment)}
                                className="bg-slate-900 px-3.5 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                              >
                                {isSubmittingReply ? '등록 중...' : '답글 등록'}
                              </button>
                            </div>
                          )}

                          {replies.length > 0 && (
                            <div className="mt-3 ml-3 divide-y divide-slate-100 border-l-2 border-slate-200 pl-4">
                              {replies.map((reply) => {
                                const replyIsAi = reply.role === 'AI';
                                return (
                                  <div
                                    key={reply.id}
                                    className={`py-2.5 ${replyIsAi ? 'bg-blue-50/40 px-2' : ''}`}
                                  >
                                    <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                                      <div className="flex items-center gap-2">
                                        <span className="text-slate-400">↳</span>
                                        <span className="font-bold text-slate-900">{reply.author}</span>
                                        {replyIsAi && (
                                          <span className="font-semibold text-blue-600">AI</span>
                                        )}
                                      </div>
                                      <span className="text-xs text-slate-400">
                                        {reply.createdAtLabel}
                                      </span>
                                    </div>
                                    <p className="mt-1 text-[15px] leading-relaxed text-slate-700">
                                      {reply.content}
                                    </p>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </article>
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