import type { NextConfig } from "next";

const isGithubPages =
  process.env.GITHUB_PAGES === "true" || process.env.NODE_ENV === "production";
const basePath = isGithubPages ? "/kawthar-fatwas" : "";

if (basePath && !process.env.NEXT_PUBLIC_BASE_PATH) {
  process.env.NEXT_PUBLIC_BASE_PATH = basePath;
}

const nextConfig: NextConfig = {
  reactStrictMode: true,
  ...(isGithubPages
    ? {
        output: "export" as const,
        images: { unoptimized: true },
        trailingSlash: true,
        basePath,
        assetPrefix: basePath,
      }
    : {
        outputFileTracingIncludes: {
          "/api/fatwas": ["./data/kawthar-fatwas.db"],
          "/api/search": ["./data/kawthar-fatwas.db"],
          "/api/ask": ["./data/kawthar-fatwas.db"],
        },
      }),
};

export default nextConfig;
