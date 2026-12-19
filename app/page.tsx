'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { TICKER_DATA, TICKER_CATALOG, formatReturnRate } from '@/data/tickers';
import AuthButton from '@/app/components/AuthButton';
import NotificationBell from '@/app/components/NotificationBell';
import { fetchQuoteStatus, formatChangeRate, formatKrwPrice, formatPrice, isPositiveChange, subscribeQuote } from '@/app/lib/quotes';

type LiveQuote = {
  price?: string;
  priceKrw?: string;
  changeRate?: string;
  isPositive?: boolean;
};

const MARKETS = ['ALL', 'KOSDAQ', 'KOSPI', 'US', 'CRYPTO'] as const;

export default function HomePage() {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [selectedMarket, setSelectedMarket] = useState<(typeof MARKETS)[number]>('ALL');
  const [showSuggestions, setShowSuggestions] = useState(false);

  // 1단계 인증: 사용자 자가 입력 수익률 (예: -30.0)
  const [returnInput, setReturnInput] = useState('-30');
  const [myReturn, setMyReturn] = useState<number | null>(-30);

  const [liveQuotes, setLiveQuotes] = useState<Record<string, LiveQuote>>({});

  useEffect(() => {
    const supported = TICKER_DATA.filter(
      (t) => t.market === 'KOSPI' || t.market === 'KOSDAQ' || t.market === 'US' || t.market === 'CRYPTO'
    );
    let cancelled = false;

    const apply = (
      symbol: string,
      market: string,
      q: { price: string | null; changeRate: string | null; changeSign: string | null; priceKrw?: string | null } | null
    ) => {
      if (cancelled || !q || !q.price) return;
      const price = formatPrice(q.price, market);
      const priceKrw = formatKrwPrice(q.priceKrw);
      const changeRate = formatChangeRate(q.changeRate);
      const positive = isPositiveChange(q.changeRate, q.changeSign);
      if (!price) return;
      setLiveQuotes((prev) => ({
        ...prev,
        [symbol]: {
          price,
          priceKrw: priceKrw ?? prev[symbol]?.priceKrw,
          changeRate: changeRate ?? prev[symbol]?.changeRate,
          isPositive: positive ?? prev[symbol]?.isPositive,
        },
      }));
    };

    async function load() {
      await Promise.all(
        supported.map(async (t) => {
          const status = t.market === 'CRYPTO' ? null : await subscribeQuote(t.symbol, t.market);
          const latest = status?.latest ?? (await fetchQuoteStatus(t.symbol, t.market))?.latest ?? null;
          apply(t.symbol, t.market, latest);
        })
      );
    }

    load();

    const timer = setInterval(async () => {
      for (const t of supported) {
        const status = await fetchQuoteStatus(t.symbol, t.market);
        apply(t.symbol, t.market, status?.latest ?? null);
      }
    }, 5000);

    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, []);

  const handleSaveReturn = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseFloat(returnInput);
    if (Number.isNaN(parsed)) {
      setMyReturn(null);
      return;
    }
    setMyReturn(parsed);
  };

  const filteredTickers = TICKER_DATA.filter((item) => {
    const matchesMarket = selectedMarket === 'ALL' || item.market === selectedMarket;
    const keyword = query.trim().toLowerCase();
    const matchesQuery =
      !keyword ||
      item.name.toLowerCase().includes(keyword) ||
      item.symbol.toLowerCase().includes(keyword) ||
      item.aiHeadline.toLowerCase().includes(keyword);
    return matchesMarket && matchesQuery;
  });

  const suggestions = (() => {
    const keyword = query.trim().toLowerCase();
    if (!keyword) return [];
    return TICKER_CATALOG.filter(
      (item) =>
        item.name.toLowerCase().includes(keyword) ||
        item.symbol.toLowerCase().includes(keyword)
    ).slice(0, 8);
  })();

  const handleSearch = (e?: React.FormEvent) => {
    e?.preventDefault();
    const keyword = query.trim().toLowerCase();
    if (!keyword) return;
    const exact = TICKER_CATALOG.find(
      (item) => item.name.toLowerCase() === keyword || item.symbol.toLowerCase() === keyword
    );
    const match = exact ?? suggestions[0];
    if (match) {
      setShowSuggestions(false);
      router.push(`/ticker/${encodeURIComponent(match.symbol)}`);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-10 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4">
          <div className="flex items-center gap-3">
            <Link href="/" className="flex items-center gap-2 text-xl font-bold tracking-tight text-slate-900">
              <img src="/favicon.svg" alt="TickerNet" className="h-8 w-8 sm:hidden" />
              <span className="hidden sm:inline">
                TickerNet <span className="text-blue-600">티커넷</span>
              </span>
            </Link>
            <span className="hidden rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-xs font-medium text-blue-700 sm:inline-block">
              🧚 AI 1초 브리핑 · 홀더 수익률 비교
            </span>
          </div>
          <div className="flex items-center gap-3">
            <span className="hidden text-xs text-slate-500 sm:inline">실액 비공개 · 수익률(%) 기준</span>
            <NotificationBell />
            <AuthButton />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-6 px-4 py-8">
        {/* 1단계 수익률 자가 입력 바 */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-bold text-slate-900">내 수익률 설정 (1단계)</h2>
                <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                  미인증 · 자가입력
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-500">
                현재 수익률을 입력하면 다른 홀더들의 평균 수익률과 비교해 볼 수 있습니다.
              </p>
            </div>

            <form onSubmit={handleSaveReturn} className="flex items-center gap-2">
              <input
                type="number"
                step="0.1"
                value={returnInput}
                onChange={(e) => setReturnInput(e.target.value)}
                placeholder="예: -30"
                className="w-28 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
              />
              <span className="text-sm font-semibold text-slate-600">%</span>
              <button
                type="submit"
                className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
              >
                적용
              </button>
              {myReturn !== null && (
                <button
                  type="button"
                  onClick={() => {
                    setMyReturn(null);
                    setReturnInput('');
                  }}
                  className="rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-500 hover:bg-slate-100"
                >
                  초기화
                </button>
              )}
            </form>
          </div>
        </section>

        {/* 검색 및 필터 */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            오늘 이 종목, 왜 움직였을까요?
          </h1>
          <p className="mt-1.5 text-sm text-slate-600">
            🧚 AI 1초 브리핑과 함께 다른 투자자들의 수익률 현황을 비교해 보세요.
          </p>

          <div className="mt-5 flex flex-col gap-3">
            <form onSubmit={handleSearch} className="flex gap-2">
              <div className="relative flex-1">
                <input
                  type="text"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setShowSuggestions(true);
                  }}
                  onFocus={() => setShowSuggestions(true)}
                  onBlur={() => {
                    // 클릭 선택을 위해 약간 지연
                    setTimeout(() => setShowSuggestions(false), 150);
                  }}
                  placeholder="종목명, 티커 검색 (예: 대한항공, 삼성전자, 005930)"
                  className="w-full rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none"
                />

                {showSuggestions && suggestions.length > 0 && (
                  <div className="absolute z-20 mt-1 w-full overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg">
                    {suggestions.map((item) => (
                      <button
                        key={`${item.market}-${item.symbol}`}
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => {
                          setQuery(item.name);
                          setShowSuggestions(false);
                          router.push(`/ticker/${encodeURIComponent(item.symbol)}`);
                        }}
                        className="flex w-full items-center justify-between px-4 py-3 text-left text-sm hover:bg-slate-50"
                      >
                        <div className="flex items-center gap-2">
                          <span className="font-medium text-slate-900">{item.name}</span>
                          <span className="text-slate-400">{item.symbol}</span>
                        </div>
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                          {item.market}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <button
                type="submit"
                className="rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700"
              >
                검색
              </button>
            </form>

            <div className="flex flex-wrap gap-1.5">
              {MARKETS.map((market) => (
                <button
                  key={market}
                  type="button"
                  onClick={() => setSelectedMarket(market)}
                  className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                    selectedMarket === market
                      ? 'bg-slate-900 text-white'
                      : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {market}
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* 종목 피드 */}
        <section className="space-y-4">
          {filteredTickers.map((item) => {
            const diffFromAvg =
              myReturn !== null ? (myReturn - item.avgHolderReturn).toFixed(1) : null;
            const live = liveQuotes[item.symbol];
            const displayPrice = live?.price ?? item.price;
            const displayPriceKrw = live?.priceKrw ?? null;
            const displayChangeRate = live?.changeRate ?? item.changeRate;
            const displayIsPositive = live?.isPositive ?? item.isPositive;

            return (
              <Link
                key={item.symbol}
                href={`/ticker/${item.symbol}`}
                className="block rounded-2xl border border-slate-200 bg-white p-6 transition hover:border-blue-300 hover:shadow-sm"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="rounded-md bg-slate-100 px-2 py-1 text-xs font-semibold text-slate-700">
                      {item.market}
                    </span>
                    <h3 className="text-lg font-bold text-slate-900">{item.name}</h3>
                    <span className="text-sm text-slate-400">{item.symbol}</span>
                  </div>

                  <div className="flex items-end gap-3">
                    <div className="text-right">
                      <div className="text-base font-semibold text-slate-900">{displayPrice}</div>
                      {item.market === 'CRYPTO' && displayPriceKrw && (
                        <div className="text-xs text-slate-500">{displayPriceKrw}</div>
                      )}
                    </div>
                    <span
                      className={`rounded-lg px-2.5 py-1 text-xs font-bold ${
                        displayIsPositive
                          ? 'bg-rose-50 text-rose-600'
                          : 'bg-blue-50 text-blue-600'
                      }`}
                    >
                      {displayChangeRate}
                    </span>
                  </div>
                </div>

                <div className="mt-4 rounded-xl border border-blue-100 bg-blue-50/50 p-4">
                  <div className="mb-1 flex items-center justify-between text-xs">
                    <span className="font-bold text-blue-700">🧚 AI 1초 브리핑</span>
                    <span className="text-slate-400">{item.updatedAtKst}</span>
                  </div>
                  <p className="text-sm font-semibold text-slate-900">{item.aiHeadline}</p>
                  <p className="mt-1 text-sm text-slate-600">{item.aiSummary}</p>
                </div>

                {/* 홀더 수익률 요약 & 내 수익률 비교 */}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 px-4 py-2.5 text-xs">
                  <div className="flex flex-wrap items-center gap-2 text-slate-700">
                    <span className="font-semibold">홀더 평균 수익률:</span>
                    <span
                      className={`font-bold ${
                        item.avgHolderReturn >= 0 ? 'text-rose-600' : 'text-blue-600'
                      }`}
                    >
                      {formatReturnRate(item.avgHolderReturn)}
                    </span>
                    {myReturn !== null && diffFromAvg !== null && (
                      <span className="text-slate-500">
                        · 내 수익률({formatReturnRate(myReturn)}, 미인증) 대비{' '}
                        <strong className="text-slate-800">
                          {Number(diffFromAvg) >= 0 ? `+${diffFromAvg}%p` : `${diffFromAvg}%p`}
                        </strong>
                      </span>
                    )}
                  </div>
                  <span className="font-semibold text-blue-600">상세 분포 및 토론 보기 →</span>
                </div>
              </Link>
            );
          })}
        </section>
      </main>
    </div>
  );
}
