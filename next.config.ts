import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants";

const nextConfig = (phase: string): NextConfig => ({
  distDir: phase === PHASE_DEVELOPMENT_SERVER ? ".next-dev" : ".next",
  async headers() {
    return [{
      source: "/brand/tobdee-green:asset(.*)",
      headers: [{ key: "Cache-Control", value: "public, max-age=604800" }],
    }];
  },
  images: {
    unoptimized: true,
  },
});

export default nextConfig;
