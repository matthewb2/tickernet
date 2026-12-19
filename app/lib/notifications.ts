import { apiUrl } from '@/app/lib/apiBase';

export type NotificationItem = {
  id: number;
  type: string;
  title: string;
  body: string | null;
  targetUrl: string | null;
  read: boolean;
  createdAt: string | null;
};

export type NotificationSummary = {
  unreadCount: number;
  items: NotificationItem[];
};

type ApiResponse<T> = {
  success: boolean;
  data: T | null;
};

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

export async function fetchNotificationSummary(): Promise<NotificationSummary | null> {
  const token = getToken();
  if (!token) return null;
  try {
    const res = await fetch(apiUrl('/api/notifications/summary'), {
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store',
    });
    if (res.status === 401) {
      handleUnauthorized(res.status);
      return null;
    }
    const json = (await res.json()) as ApiResponse<NotificationSummary>;
    if (!res.ok || !json.success || !json.data) return null;
    return json.data;
  } catch {
    return null;
  }
}

export async function markNotificationRead(id: number): Promise<number | null> {
  const token = getToken();
  if (!token) return null;
  try {
    const res = await fetch(apiUrl(`/api/notifications/${id}/read`), {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.status === 401) {
      handleUnauthorized(res.status);
      return null;
    }
    const json = (await res.json()) as ApiResponse<{ unreadCount: number }>;
    if (!res.ok || !json.success || !json.data) return null;
    return json.data.unreadCount;
  } catch {
    return null;
  }
}

export async function markAllNotificationsRead(): Promise<number | null> {
  const token = getToken();
  if (!token) return null;
  try {
    const res = await fetch(apiUrl('/api/notifications/read-all'), {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.status === 401) {
      handleUnauthorized(res.status);
      return null;
    }
    const json = (await res.json()) as ApiResponse<{ unreadCount: number }>;
    if (!res.ok || !json.success || !json.data) return null;
    return json.data.unreadCount;
  } catch {
    return null;
  }
}

export async function createNotification(input: {
  type: string;
  title: string;
  body?: string;
  targetUrl?: string;
}) {
  const token = getToken();
  if (!token) return null;
  try {
    const res = await fetch(apiUrl('/api/notifications'), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(input),
    });
    if (res.status === 401) {
      handleUnauthorized(res.status);
      return null;
    }
    const json = (await res.json()) as ApiResponse<{ id: number; unreadCount: number }>;
    if (!res.ok || !json.success || !json.data) return null;
    window.dispatchEvent(new CustomEvent('tickernet:notifications-updated'));
    return json.data;
  } catch {
    return null;
  }
}
