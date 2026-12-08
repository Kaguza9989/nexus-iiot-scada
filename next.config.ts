import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  outputFileTracingIncludes: {
    "/**": ["./prisma/seed-template.db"],
  },
  eslint: {
    ignoreDuringBuilds: true,
  },
};

export default nextConfig;
