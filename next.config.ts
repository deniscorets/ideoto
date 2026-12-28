import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The Docker image runs from a self-contained folder.
  output: process.env.STANDALONE ? "standalone" : undefined,
  outputFileTracingRoot: __dirname,
  // Photos are prepared in the browser, the server needs no image library.
  images: { unoptimized: true },
  outputFileTracingExcludes: { "next-server": ["./node_modules/sharp/**/*", "./node_modules/@img/**/*"], "/*": ["./node_modules/sharp/**/*", "./node_modules/@img/**/*"] },
  poweredByHeader: false,
  headers: async () => [
    { source: "/:path*", headers: [{ key: "X-Content-Type-Options", value: "nosniff" }, { key: "X-Frame-Options", value: "DENY" }, { key: "Referrer-Policy", value: "same-origin" }] },
  ],
  devIndicators: false,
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
