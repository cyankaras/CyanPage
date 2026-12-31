import type { NextConfig } from "next";

// GitHub Pages 项目站点位于 /CyanPage/ 子路径，构建时通过环境变量开启。
const isGitHubPages = process.env.GITHUB_PAGES === "true";
const basePath = isGitHubPages ? "/CyanPage" : "";

const nextConfig: NextConfig = {
  allowedDevOrigins: ["192.168.1.30"],
  output: "export",
  basePath,
  assetPrefix: isGitHubPages ? undefined : "./",
  env: {
    // 供客户端组件拼接 public 资源路径（next/image 之外的手写 src）
    NEXT_PUBLIC_BASE_PATH: basePath,
  },
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
