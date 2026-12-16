import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

// BASE_PATH: "/" na Vercel; "/stardewvalley/" no GitHub Pages (definido no workflow).
export default defineConfig({
  base: process.env.BASE_PATH ?? "/",
  plugins: [react(), tailwindcss()],
  test: {
    include: ["tests/**/*.test.ts"],
  },
});
