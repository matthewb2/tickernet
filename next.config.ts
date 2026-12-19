import type { NextConfig } from "next";

const API_BASE = (process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8080").replace(/\/$/, "");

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
