import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests",
  globalSetup: "./global-setup.ts",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 60_000,
  expect: {
    timeout: 15_000,
  },
  reporter: [["list"]],
  use: {
    channel: "chrome",
    baseURL: "http://localhost:3050",
    locale: "zh-CN",
    viewport: { width: 1440, height: 900 },
    trace: "retain-on-failure",
  },
  webServer: [
    {
      command: "node scripts/start-backend.mjs",
      url: "http://localhost:8050/api/health",
      reuseExistingServer: false,
      timeout: 120_000,
    },
    {
      command: "node scripts/start-frontend.mjs",
      url: "http://localhost:3050/",
      reuseExistingServer: false,
      timeout: 180_000,
    },
  ],
});
