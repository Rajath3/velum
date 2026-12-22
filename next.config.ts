import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  serverExternalPackages: [
    "isomorphic-dompurify",
    "jsdom",
    "linkedom",
    "@mozilla/readability",
  ],
};

export default nextConfig;
