import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV === "development";
const API_BASE =
  process.env.API_BASE_URL ||
  (isDev ? "http://localhost:8080" : process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8080");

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
