const rawApiBase = (process.env.NEXT_PUBLIC_API_BASE_URL ?? '').trim();

function normalizeBase(raw: string) {
  if (!raw) return '';
  const withProtocol = /^https?:\/\//i.test(raw)
    ? raw
    : `${/localhost|127\.0\.0\.1/i.test(raw) ? 'http' : 'https'}://${raw}`;
  try {
    const u = new URL(withProtocol);
    // localhost without an explicit port should point to the backend default (8070).
    if (!u.port && (u.hostname === 'localhost' || u.hostname === '127.0.0.1')) {
      u.port = '8070';
    }
    return u.origin;
  } catch {
    return withProtocol.replace(/\/$/, '');
  }
}

export const API_BASE_URL = normalizeBase(rawApiBase);

export function apiUrl(path: string) {
  if (/^https?:\/\//i.test(path)) return path;
  const normalized = path.startsWith('/') ? path : `/${path}`;
  return `${API_BASE_URL}${normalized}`;
}
