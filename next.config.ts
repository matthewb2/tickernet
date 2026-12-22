import type { NextConfig } from "next";

const rawApiBase = (process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8070").trim();
const withProtocol = /^https?:\/\//i.test(rawApiBase)
  ? rawApiBase
  : `${/localhost|127\.0\.0\.1/.test(rawApiBase) ? 'http' : 'https'}://${rawApiBase}`;
const normalized = (() => {
  try {
    const u = new URL(withProtocol);
    if (!u.port && (u.hostname === "localhost" || u.hostname === "127.0.0.1")) {
      u.port = "8070";
    }
    return u.origin;
  } catch {
    return withProtocol.replace(/\/$/, "");
  }
})();
const API_BASE = normalized;

const nextConfig: NextConfig = {
  async rewrites() {
    return [
      {
        source: "/api/:path*",
        destination: `${API_BASE}/api/:path*`,
      },
      {
        source: "/users/:path*",
        destination: `${API_BASE}/users/:path*`,
      },
    ];
  },
};

export default nextConfig;
