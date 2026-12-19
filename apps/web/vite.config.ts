import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  // The root .env is shared by every app.
  envDir: "../..",
  // @frontrunner/shared is CommonJS (it also serves Node apps); pre-bundle it for dev.
  optimizeDeps: { include: ["@frontrunner/shared"] },
  server: {
    port: 5173,
    proxy: {
      "/api": {
        target: process.env.API_PROXY_TARGET ?? "http://localhost:3000",
        changeOrigin: true,
      },
    },
  },
  test: {
    environment: "jsdom",
  },
});
