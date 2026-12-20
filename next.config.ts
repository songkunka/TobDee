import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async headers() {
    return [{
      source: "/brand/tobdee-green:asset(.*)",
      headers: [{ key: "Cache-Control", value: "public, max-age=604800" }],
    }];
  },
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
