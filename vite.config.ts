import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  base: "./",
  build: { rollupOptions: { input: { main: "index.html", goldenbell: "goldenbell.html" } } },
  plugins: [
    react(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["icons/icon.svg"],
      manifest: {
        name: "성경 공부 도우미",
        short_name: "성경도우미",
        description: "개역한글 본문과 근거 있는 배경·원어·관련 구절",
        lang: "ko",
        theme_color: "#3b2f2a",
        background_color: "#faf7f2",
        display: "standalone",
        icons: [
          { src: "icons/icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "icons/icon-512.png", sizes: "512x512", type: "image/png" },
          { src: "icons/icon.svg", sizes: "any", type: "image/svg+xml" },
        ],
      },
      workbox: {
        globPatterns: ["**/*.{js,css,html,svg,png,webmanifest}", "data/books.json"],
        runtimeCaching: [
          {
            // 장별 데이터는 읽은 장만 기기에 저장해 다음에는 오프라인으로 열린다
            urlPattern: ({ url }) => url.pathname.includes("/data/"),
            handler: "CacheFirst",
            options: { cacheName: "bible-chapters", expiration: { maxEntries: 1500 } },
          },
        ],
      },
    }),
  ],
});
