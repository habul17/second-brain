import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  agentRules: false,
  // The landing page (public/landing) is served at "/" for logged-out visitors (see proxy.ts); its relative links resolve from "/".
  async rewrites() {
    return [
      { source: "/assets/:path*", destination: "/landing/assets/:path*" },
      { source: "/favicon.svg", destination: "/landing/favicon.svg" },
      { source: "/share.jpg", destination: "/landing/share.jpg" },
    ]
  },
  experimental: {
    // A reused build cache sometimes shipped old CSS on Vercel. Build fresh every time.
    turbopackFileSystemCacheForBuild: false,
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
