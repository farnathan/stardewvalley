import { defineConfig, devices } from "@playwright/test";

/**
 * Testes no navegador dos critérios de aceite (docs/PROJETO.md), na tela de 375 px.
 * Rodam no build de produção (vite preview), com service worker, como no celular.
 */
export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["github"]] : "list",
  use: {
    baseURL: "http://localhost:4173",
    viewport: { width: 375, height: 800 },
    locale: "pt-BR",
    trace: "off",
  },
  projects: [{ name: "celular", use: { browserName: "chromium", viewport: { width: 375, height: 800 }, isMobile: false, hasTouch: true, userAgent: devices["Pixel 7"].userAgent } }],
  webServer: {
    command: "npm run build && npx vite preview --port 4173 --strictPort",
    url: "http://localhost:4173",
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
});
