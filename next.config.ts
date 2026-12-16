import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  images: { unoptimized: true },
  /* config options here */
  typescript: {
    ignoreBuildErrors: true,
  },
  reactStrictMode: false,
  // ship the z-ai service config inside the serverless bundle so the
  // media search works on Vercel (SDK reads it from cwd)
  outputFileTracingIncludes: {
    "/api/media/search": ["./.z-ai-config"],
  },
};

export default nextConfig;
