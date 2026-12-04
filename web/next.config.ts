import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Builds a small server (.next/standalone) for the Docker image, see web/Dockerfile
  output: "standalone",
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
