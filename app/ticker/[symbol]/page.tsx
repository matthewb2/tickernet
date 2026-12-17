'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { TICKER_DATA, CommentItem, formatReturnRate } from '@/data/tickers';

export default function TickerDetailPage() {
  const params = useParams<{ symbol: string }>();
  const symbolParam = decodeURIComponent(params.symbol ?? '');

  const ticker =
    TICKER_DATA.find((t) => t.symbol.toLowerCase() === symbolParam.toLowerCase()) ??
    TICKER_DATA[0];

  // 1단계 수익률 자가 입력 상태
  const [returnInput, setReturnInput] = useState('-30');
  const [myReturn, setMyReturn] = useState<number | null>(-30);

  // 토론 댓글 상태
  const [comments, setComments] = useState<CommentItem[]>(ticker.comments);
  const [question, setQuestion] = useState('');
  const [isAnswering, setIsAnswering] = useState(false);

  const handleSaveMyReturn = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseFloat(returnInput);
    setMyReturn(Number.isNaN(parsed) ? null : parsed);
  };

  const handleAsk = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = question.trim();
    if (!trimmed || isAnswering) return;

    const userMsg: CommentItem = {
      id: `u-${Date.now()}`,
      author: '투자자',
      role: '유저',
      returnRate: myReturn,
      content: trimmed,
      createdAtKst: '방금 전 (KST)',
    };

    setComments((prev) => [...prev, userMsg]);
    setQuestion('');
    setIsAnswering(true);

    setTimeout(() => {
      const compareNote =
        myReturn !== null
          ? ` 현재 입력하신 수익률(${formatReturnRate(myReturn)}, 1단계·미인증)은 홀더 평균(${formatReturnRate(
              ticker.avgHolderReturn
            )})과 비교해 참고하실 수 있습니다.`
          : '';

      const aiMsg: CommentItem = {
        id: `ai-${Date.now()}`,
        author: 'TickerNet AI',
        role: 'AI 브리핑',
        returnRate: null,
        content: `"${trimmed}"에 대한 1초 브리핑입니다. ${ticker.name}(${ticker.symbol})은 ${ticker.changeRate} 흐름이며, ${ticker.aiHeadline} 요인이 관찰됩니다.${compareNote}`,
        createdAtKst: '1초 전 응답 (KST)',
      };
      setComments((prev) => [...prev, aiMsg]);
      setIsAnswering(false);
    }, 1000);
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
          <span className="text-xs font-medium text-slate-500">TickerNet 상세 분석</span>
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
              <div className="text-2xl font-bold text-slate-900">{ticker.price}</div>
              <div
                className={`text-sm font-bold ${
                  ticker.isPositive ? 'text-rose-600' : 'text-blue-600'
                }`}
              >
                {ticker.changeRate}
              </div>
            </div>
          </div>

          <div className="mt-5 rounded-xl border border-blue-200 bg-blue-50/60 p-5">
            <div className="flex items-center justify-between text-xs text-blue-700">
              <span className="font-bold">AI 실시간 원인 브리핑</span>
              <span>기준: {ticker.updatedAtKst}</span>
            </div>
            <h2 className="mt-2 text-base font-bold text-slate-900">{ticker.aiHeadline}</h2>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-700">{ticker.aiSummary}</p>
          </div>
        </section>

        {/* 1단계 수익률 현황 & 분포 카드 */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6">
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
        </section>

        {/* AI 질문 & 종목 토론방 */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6">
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
              {isAnswering ? 'AI 분석 중...' : '질문하기'}
            </button>
          </form>

          <div className="mt-6 space-y-3">
            {comments.map((comment) => {
              const isAi = comment.role === 'AI 브리핑';
              return (
                <div
                  key={comment.id}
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
                    <span className="text-slate-400">{comment.createdAtKst}</span>
                  </div>
                  <p className="mt-2 text-sm leading-relaxed text-slate-700">{comment.content}</p>
                </div>
              );
            })}
          </div>
        </section>
      </main>
    </div>
  );
}
