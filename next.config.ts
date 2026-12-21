import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    // Cake photos are uploaded through a server action (limit 4 MB, checked again in the action).
    serverActions: { bodySizeLimit: "4.5mb" },
  },
};

export default nextConfig;
