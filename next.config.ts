import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  agentRules: false,
  // Browsers: never show the app inside another website or send its forms to one, don't guess file types, and don't pass page addresses on.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: "frame-ancestors 'none'; form-action 'self'" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        ],
      },
    ]
  },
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
