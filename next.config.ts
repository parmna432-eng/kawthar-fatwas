import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  outputFileTracingIncludes: {
    "/api/fatwas": ["./data/kawthar-fatwas.db"],
    "/api/search": ["./data/kawthar-fatwas.db"],
  },
};

export default nextConfig;
