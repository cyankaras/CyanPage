import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  allowedDevOrigins: ["192.168.1.30"],
  output: "export",
  assetPrefix:'./',
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
