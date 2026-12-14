import type { NextConfig } from "next";

const buildId = process.env.VERCEL_GIT_COMMIT_SHA || "dev";

const nextConfig: NextConfig = {
  /* config options here */
  env: {
    NEXT_PUBLIC_BUILD_ID: buildId,
  },
  async headers() {
    const fresh = [
      { key: "Cache-Control", value: "private, no-cache, no-store, must-revalidate" },
    ];
    return [
      { source: "/", headers: fresh },
      { source: "/r/:code", headers: fresh },
      { source: "/api/version", headers: [{ key: "Cache-Control", value: "no-store, max-age=0" }] },
    ];
  },
  cacheComponents: true,
  partialPrefetching: true,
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
