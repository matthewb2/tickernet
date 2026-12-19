import { apiUrl } from '@/app/lib/apiBase';

export type TickerComment = {
  id: number;
  parentId: number | null;
  symbol: string;
  market: string;
  authorName: string;
  role: 'USER' | 'AI' | string;
  returnRate: number | null;
  content: string;
  createdAt: string | null;
};

type ApiResponse<T> = { success: boolean; data: T | null };

function getToken() {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem('accessToken');
}

function handleUnauthorized(status: number) {
  if (status === 401 && typeof window !== 'undefined') {
    localStorage.removeItem('accessToken');
    localStorage.removeItem('tickernet_user');
    window.dispatchEvent(new CustomEvent('tickernet:auth-updated'));
  }
}

export async function fetchComments(symbol: string, market: string): Promise<TickerComment[]> {
  try {
    const res = await fetch(apiUrl(`/api/comments?symbol=${encodeURIComponent(symbol)}&market=${encodeURIComponent(market)}`), {
      cache: 'no-store',
    });
    const json = (await res.json()) as ApiResponse<{ items: TickerComment[] }>;
    if (!res.ok || !json.success || !json.data) return [];
    return json.data.items ?? [];
  } catch {
    return [];
  }
}

export async function createComment(input: {
  symbol: string;
  market: string;
  content: string;
  parentId?: number | null;
  returnRate?: number | null;
  role?: 'USER' | 'AI';
  authorName?: string;
}): Promise<TickerComment | null> {
  const token = getToken();
  if (!token) return null;
  try {
    const res = await fetch(apiUrl('/api/comments'), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        symbol: input.symbol,
        market: input.market,
        content: input.content,
        parentId: input.parentId ?? null,
        returnRate: input.returnRate ?? null,
        role: input.role ?? 'USER',
        authorName: input.authorName,
      }),
    });
    if (res.status === 401) {
      handleUnauthorized(res.status);
      return null;
    }
    const json = (await res.json()) as ApiResponse<TickerComment>;
    if (!res.ok || !json.success || !json.data) return null;
    return json.data;
  } catch {
    return null;
  }
}
