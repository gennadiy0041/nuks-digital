import { defineConfig, devices } from "@playwright/test";

/**
 * E2E. Локально — установленный Microsoft Edge (браузеры не скачиваем), отдельная база nuks_e2e и свой dist-каталог.
 * В CI — Chromium из Playwright и `next start` после сборки.
 *   pnpm --filter web test:e2e
 */
const PORT = Number(process.env.E2E_PORT || 3200);
const CI = !!process.env.CI;
const E2E_DB = process.env.E2E_DATABASE_URL || "postgresql://postgres:postgres@localhost:54329/nuks_e2e";
const channel = CI ? undefined : "msedge";

export default defineConfig({
  testDir: "./e2e",
  timeout: 90_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  retries: CI ? 1 : 0,
  reporter: CI ? [["github"], ["html", { open: "never" }]] : [["list"]],
  globalSetup: "./e2e/global-setup.ts",
  use: {
    baseURL: `http://localhost:${PORT}`,
    locale: "ru-RU",
    timezoneId: "Asia/Almaty",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "laptop", use: { ...devices["Desktop Chrome"], channel, viewport: { width: 1366, height: 900 } } },
    {
      name: "tablet",
      use: { ...devices["Desktop Chrome"], channel, viewport: { width: 820, height: 1180 }, hasTouch: true },
      testMatch: /kid|a11y/,
    },
    {
      name: "phone",
      use: { ...devices["Desktop Chrome"], channel, viewport: { width: 390, height: 844 }, hasTouch: true },
      testMatch: /a11y|landing/,
    },
  ],
  webServer: {
    command: CI ? `pnpm exec next start -p ${PORT}` : `pnpm exec next dev -p ${PORT}`,
    url: `http://localhost:${PORT}/api/health`,
    reuseExistingServer: !CI,
    timeout: 240_000,
    env: {
      DATABASE_URL: CI ? (process.env.DATABASE_URL ?? E2E_DB) : E2E_DB,
      BETTER_AUTH_URL: `http://localhost:${PORT}`,
      BETTER_AUTH_SECRET: process.env.BETTER_AUTH_SECRET ?? "e2e-only-secret-0123456789-abcdefghij",
      NEXT_DIST_DIR: CI ? ".next" : ".next-e2e",
      DEMO_ENABLED: "true",
    },
  },
});
