import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";
import { defineConfig } from "vitest/config";

// BASE_PATH: "/" na Vercel; "/stardewvalley/" no GitHub Pages (definido no workflow).
export default defineConfig({
  base: process.env.BASE_PATH ?? "/",
  plugins: [
    react(),
    tailwindcss(),
    // Instalável no celular e funcionando sem internet: tudo vai para o cache na primeira visita.
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["favicon.svg", "apple-touch-icon.png"],
      manifest: {
        name: "Stardew Companion",
        short_name: "Stardew",
        description: "Companheiro para a fazenda de Stardew Valley em co-op: aniversários, presentes, festivais e pacotes.",
        lang: "pt-BR",
        theme_color: "#3f6b3a",
        background_color: "#f6eedc",
        display: "standalone",
        orientation: "portrait",
        icons: [
          { src: "pwa-192.png", sizes: "192x192", type: "image/png" },
          { src: "pwa-512.png", sizes: "512x512", type: "image/png" },
          { src: "pwa-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
      workbox: {
        globPatterns: ["**/*.{js,css,html,svg,png,webmanifest}"],
        navigateFallback: "index.html",
        // imagens do jogo vêm da wiki (não ficam no site); guarda no aparelho para usar offline
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/stardewvalleywiki\.com\/mediawiki\/images\//,
            handler: "CacheFirst",
            options: {
              cacheName: "wiki-images",
              // respostas de outro site sem CORS são "opacas" e ocupam mais cota: limita a quantidade
              expiration: { maxEntries: 400, maxAgeSeconds: 60 * 60 * 24 * 90, purgeOnQuotaError: true },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      },
    }),
  ],
  // os dados do jogo vão no bundle (~210 KB com gzip na Fase 3) e ficam no cache do service worker
  build: {
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes("/src/data/1.6/")) {
            if (
              id.endsWith("collections.json") ||
              id.endsWith("crafting-recipes.json") ||
              id.endsWith("perfection.json") ||
              id.endsWith("recipes.json")
            ) {
              return "game-data-extra";
            }
            return "game-data";
          }
          if (id.includes("node_modules/react") || id.includes("node_modules/dexie")) return "vendor";
        },
      },
    },
  },
  test: {
    include: ["tests/**/*.test.ts"],
  },
});
