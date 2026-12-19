import { apiUrl } from '@/app/lib/apiBase';

export type RecentViewItem = {
  symbol: string;
  market: string | null;
  name: string | null;
  viewedAt: string | null;
};

type ApiResponse<T> = {
  success: boolean;
  data: T | null;
  error?: { code?: string; message?: string } | null;
};

function getToken() {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem('accessToken');
}

export async function saveRecentView(item: { symbol: string; market?: string; name?: string }) {
  const token = getToken();
  if (!token) return;
  try {
    const res = await fetch(apiUrl('/api/recent-views'), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(item),
    });
    if (res.status === 401 && typeof window !== 'undefined') {
      localStorage.removeItem('accessToken');
      localStorage.removeItem('tickernet_user');
      window.dispatchEvent(new CustomEvent('tickernet:auth-updated'));
    }
  } catch {
    // ignore
  }
}

export async function fetchRecentViews(limit = 10): Promise<RecentViewItem[]> {
  const token = getToken();
  if (!token) return [];
  try {
    const res = await fetch(apiUrl(`/api/recent-views?limit=${limit}`), {
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store',
    });
    if (res.status === 401) {
      if (typeof window !== 'undefined') {
        localStorage.removeItem('accessToken');
        localStorage.removeItem('tickernet_user');
        window.dispatchEvent(new CustomEvent('tickernet:auth-updated'));
      }
      return [];
    }
    const json = (await res.json()) as ApiResponse<{ items: RecentViewItem[] }>;
    if (!res.ok || !json.success || !json.data) return [];
    return json.data.items ?? [];
  } catch {
    return [];
  }
}
