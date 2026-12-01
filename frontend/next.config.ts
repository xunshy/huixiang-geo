import type { NextConfig } from "next";

const pagesExport = process.env.NEXT_PUBLIC_PAGES_EXPORT === "1";

const nextConfig: NextConfig = {
  ...(pagesExport && {
    output: "export",
    basePath: process.env.NEXT_PUBLIC_PAGES_BASE_PATH ?? "/huixiang-geo",
    trailingSlash: true,
  }),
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
