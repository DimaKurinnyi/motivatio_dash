import type { NextConfig } from "next";

const nextConfig: NextConfig = {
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
  async redirects() {
    // The dashboard sends users without an active plan on to /onboarding.
    return [{ source: "/", destination: "/dashboard", permanent: false }];
  },
};

export default nextConfig;
