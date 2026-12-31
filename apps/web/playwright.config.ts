import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "tests",
  workers: 1,
  retries: 0,
  timeout: 160000,
  expect: { timeout: 30000 },
  use: {
    baseURL: process.env.WEB_ORIGIN || "http://127.0.0.1:3127",
    channel: process.env.CI ? undefined : "chrome",
    viewport: { width: 1440, height: 900 },
    actionTimeout: 30000,
  },
});
