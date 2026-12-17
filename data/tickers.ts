export interface ReturnBucket {
  label: string;
  percentage: number; // 홀더 비율 (%)
  minRate: number;
  maxRate: number;
}

export interface CommentItem {
  id: string;
  author: string;
  role?: 'AI 브리핑' | '유저';
  returnRate?: number | null; // 1단계 자가 입력 수익률 (%)
  content: string;
  createdAtKst: string;
}

export interface TickerItem {
  symbol: string;
  name: string;
  market: 'KOSDAQ' | 'KOSPI' | 'CRYPTO' | 'US';
  price: string;
  changeRate: string;
  isPositive: boolean;
  aiHeadline: string;
  aiSummary: string;
  avgHolderReturn: number; // 커뮤니티 평균 수익률 (%)
  returnBuckets: ReturnBucket[];
  updatedAtKst: string;
  comments: CommentItem[];
}

export const TICKER_DATA: TickerItem[] = [
  {
    symbol: '053800',
    name: '안랩',
    market: 'KOSDAQ',
    price: '84,200원',
    changeRate: '+14.87%',
    isPositive: true,
    aiHeadline: '보안 위협 대응 수요 부각 및 관련 테마 수급 유입',
    aiSummary:
      '장중 보안 이슈 관련 뉴스와 함께 사이버 보안 섹터 전반으로 매수세가 유입되며 단기 급등 흐름을 보였습니다.',
    avgHolderReturn: -4.8,
    returnBuckets: [
      { label: '+10% 이상', percentage: 22, minRate: 10, maxRate: 999 },
      { label: '0% ~ +10%', percentage: 28, minRate: 0, maxRate: 10 },
      { label: '-15% ~ 0%', percentage: 26, minRate: -15, maxRate: 0 },
      { label: '-15% 이하', percentage: 24, minRate: -999, maxRate: -15 },
    ],
    updatedAtKst: '2026-12-17 14:26 KST',
    comments: [
      {
        id: 'c-1',
        author: 'TickerNet AI',
        role: 'AI 브리핑',
        returnRate: null,
        content:
          '[1초 요약] 안랩(053800)은 +14.87% 상승 중입니다. 현재 입력된 홀더 평균 수익률은 -4.8%이며, -15% 이하 구간 비율도 24%로 나타납니다.',
        createdAtKst: '2026-12-17 14:26 KST',
      },
      {
        id: 'c-2',
        author: '여의도산책',
        role: '유저',
        returnRate: -28.4,
        content: '오래 물려 있었는데 오늘 거래량 터지면서 숨통이 조금 트이네요.',
        createdAtKst: '2026-12-17 14:29 KST',
      },
      {
        id: 'c-3',
        author: '테마관찰자',
        role: '유저',
        returnRate: 11.5,
        content: '단기 스윙으로 들어왔는데 수급 유지되는지 지켜보는 중입니다.',
        createdAtKst: '2026-12-17 14:33 KST',
      },
    ],
  },
  {
    symbol: 'BTC',
    name: '비트코인',
    market: 'CRYPTO',
    price: '$98,420',
    changeRate: '+4.32%',
    isPositive: true,
    aiHeadline: '현물 ETF 순유입 전환 및 주요 저항선 돌파 시도',
    aiSummary:
      '현물 ETF 자금 유입세가 재개되며 주요 매물대를 소화하는 모습입니다. 변동성 확대 구간이므로 체결 강도를 함께 확인해야 합니다.',
    avgHolderReturn: 18.6,
    returnBuckets: [
      { label: '+10% 이상', percentage: 54, minRate: 10, maxRate: 999 },
      { label: '0% ~ +10%', percentage: 25, minRate: 0, maxRate: 10 },
      { label: '-15% ~ 0%', percentage: 13, minRate: -15, maxRate: 0 },
      { label: '-15% 이하', percentage: 8, minRate: -999, maxRate: -15 },
    ],
    updatedAtKst: '2026-12-17 21:10 KST',
    comments: [
      {
        id: 'c-4',
        author: 'TickerNet AI',
        role: 'AI 브리핑',
        returnRate: null,
        content:
          '[1초 요약] BTC는 +4.32% 상승 중이며, 홀더 평균 수익률은 +18.6% 수준입니다.',
        createdAtKst: '2026-12-17 21:10 KST',
      },
    ],
  },
  {
    symbol: 'NVDA',
    name: '엔비디아',
    market: 'US',
    price: '$142.80',
    changeRate: '-1.64%',
    isPositive: false,
    aiHeadline: '단기 차익실현 매물 출회 및 반도체 지수 숨고르기',
    aiSummary:
      '최근 상승폭 확대에 따른 차익실현 물량이 나오며 약보합권에서 등락을 거듭하고 있습니다.',
    avgHolderReturn: 24.2,
    returnBuckets: [
      { label: '+10% 이상', percentage: 62, minRate: 10, maxRate: 999 },
      { label: '0% ~ +10%', percentage: 21, minRate: 0, maxRate: 10 },
      { label: '-15% ~ 0%', percentage: 11, minRate: -15, maxRate: 0 },
      { label: '-15% 이하', percentage: 6, minRate: -999, maxRate: -15 },
    ],
    updatedAtKst: '2026-12-17 23:45 KST',
    comments: [
      {
        id: 'c-5',
        author: 'TickerNet AI',
        role: 'AI 브리핑',
        returnRate: null,
        content:
          '[1초 요약] NVDA는 -1.64%로 숨고르기 중이며, 홀더 다수가 플러스 구간에 있습니다.',
        createdAtKst: '2026-12-17 23:45 KST',
      },
    ],
  },
];

export function formatReturnRate(rate: number | null | undefined): string {
  if (rate === null || rate === undefined || Number.isNaN(rate)) return '';
  return `${rate > 0 ? '+' : ''}${rate.toFixed(1)}%`;
}
