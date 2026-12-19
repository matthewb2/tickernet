const rawApiBase = (process.env.NEXT_PUBLIC_API_BASE_URL ?? '').trim();
const normalizedApiBase = rawApiBase
  ? (/^https?:\/\//i.test(rawApiBase)
      ? rawApiBase
      : `${/localhost|127\.0\.0\.1/.test(rawApiBase) ? 'http' : 'https'}://${rawApiBase}`
    ).replace(/\/$/, '')
  : '';

export const API_BASE_URL = normalizedApiBase;

export function apiUrl(path: string) {
  if (/^https?:\/\//i.test(path)) return path;
  const normalized = path.startsWith('/') ? path : `/${path}`;
  return `${API_BASE_URL}${normalized}`;
}
