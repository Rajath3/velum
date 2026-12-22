import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: [
    "isomorphic-dompurify",
    "jsdom",
    "linkedom",
    "@mozilla/readability",
    "firebase-admin",
  ],
};

export default nextConfig;
