import { defineConfig, devices } from "@playwright/test";
import { E2E_ADMIN_EMAIL, e2eDatabaseUrl } from "./e2e/env";

/**
 * E2E. Локально — установленный Microsoft Edge (браузеры не скачиваем), отдельная база nuks_e2e и свой dist-каталог.
 * В CI — Chromium из Playwright и `next start` после сборки.
 *   pnpm --filter web test:e2e                      — все проекты (laptop, tablet, phone)
 *   pnpm --filter web exec playwright test parent.spec.ts --project=laptop
 * Service worker регистрируется только в production-сборке, поэтому офлайн-сценарии здесь не проверяются (e2e/README.md).
 */
const PORT = Number(process.env.E2E_PORT || 3200);
const CI = !!process.env.CI;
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
      // Родители открывают кабинет с телефона: сценарий родителя и языковая проверка — и на 390 px.
      name: "phone",
      use: { ...devices["Desktop Chrome"], channel, viewport: { width: 390, height: 844 }, hasTouch: true },
      testMatch: /a11y|landing|parent|i18n/,
    },
  ],
  webServer: {
    command: CI ? `pnpm exec next start -p ${PORT}` : `pnpm exec next dev -p ${PORT}`,
    url: `http://localhost:${PORT}/api/health`,
    reuseExistingServer: !CI,
    timeout: 240_000,
    env: {
      DATABASE_URL: e2eDatabaseUrl(),
      BETTER_AUTH_URL: `http://localhost:${PORT}`,
      BETTER_AUTH_SECRET: process.env.BETTER_AUTH_SECRET ?? "e2e-only-secret-0123456789-abcdefghij",
      NEXT_DIST_DIR: CI ? ".next" : ".next-e2e",
      NEXT_TELEMETRY_DISABLED: "1",
      DEMO_ENABLED: "true",
      ADMIN_EMAILS: E2E_ADMIN_EMAIL,
    },
  },
});
