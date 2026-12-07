import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // 정적 배포(GitHub Pages 등)용: `npm run build`가 out/ 폴더를 만듭니다.
  output: 'export',
  // 저장소 하위 경로에 배포할 때 설정합니다. 예: PAGES_BASE_PATH=/TEST
  basePath: process.env.PAGES_BASE_PATH || '',
  // cacheComponents와 partialPrefetching은 정적 내보내기와 함께 쓸 수 없어 끕니다. 현재 코드는 사용하지 않습니다.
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
