import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Every page is static and all data is fetched in the browser, so the app ships as
  // plain files in out/ and Cloudflare serves them as static assets. No server runtime.
  output: "export",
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
