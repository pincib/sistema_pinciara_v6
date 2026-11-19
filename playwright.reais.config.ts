import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e-reais",
  fullyParallel: false,
  workers: 1,
  timeout: 60_000,
  use: {
    baseURL: "http://127.0.0.1:4174",
    viewport: { width: 1280, height: 800 },
    trace: "on-first-retry",
  },
  webServer: [
    {
      command: "pnpm --filter @pinciara/api exec tsx test/e2e-servidor.ts",
      url: "http://127.0.0.1:3011/api/v1/health",
      reuseExistingServer: false,
      timeout: 60_000,
    },
    {
      command:
        "pnpm --filter @pinciara/web exec vite preview --strictPort --host 127.0.0.1 --port 4174",
      env: { DEV_PORTA_API: "3011" },
      url: "http://127.0.0.1:4174",
      reuseExistingServer: false,
      timeout: 30_000,
    },
  ],
});
