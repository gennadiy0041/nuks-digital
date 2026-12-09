// Скриншоты для презентации /pitch с живого демо (вымышленные дети). PNG → потом в WebP.
//   node scripts/pitch-shots.mjs <out-dir> [base-url]
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "@playwright/test";

const OUT = process.argv[2] ?? "pitch-shots";
const BASE = (process.argv[3] ?? "https://nuks-digital.up.railway.app").replace(/\/$/, "");
mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ channel: "msedge", headless: true });

async function demoContext(opts) {
  const context = await browser.newContext({ baseURL: BASE, locale: "ru-RU", timezoneId: "Asia/Almaty", ...opts });
  const page = await context.newPage();
  page.setDefaultTimeout(40_000);
  await page.goto("/demo");
  await page.getByTestId("demo-start").click();
  await page.waitForURL(/\/app(\?|$)/, { timeout: 60_000 });
  await page.locator('[data-tour="today"]').waitFor();
  await page.waitForTimeout(1200);
  // Завершить тур, чтобы карточка не попадала в кадр
  const end = page.getByRole("button", { name: "Завершить тур" });
  if (await end.isVisible().catch(() => false)) await end.click();
  await page.waitForTimeout(500);
  return { context, page };
}
const save = (name) => join(OUT, `${name}.png`);
async function settle(page, ms = 900) {
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(ms);
}

// ───────── Ноутбук ─────────
{
  const { page } = await demoContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 });
  await page.evaluate(() => window.scrollTo(0, 0));
  await settle(page);
  await page.screenshot({ path: save("d-dashboard") });

  await page.goto("/app/children");
  await page.getByTestId("child-card").filter({ hasText: "Амир" }).first().click();
  await page.waitForURL(/\/app\/children\/[^/]+$/);
  const child = new URL(page.url()).pathname;
  await page.locator('[data-tour="digital-profile"]').waitFor();
  await settle(page);
  await page.screenshot({ path: save("d-profile") });

  await page.goto(`${child}/plan`);
  await page.locator('[data-tour="plan-stages"]').waitFor();
  await settle(page);
  await page.screenshot({ path: save("d-plan") });
  const first = page.getByTestId("plan-item").first();
  await first.scrollIntoViewIfNeeded();
  await page.evaluate(() => window.scrollBy(0, -120));
  await settle(page);
  await page.screenshot({ path: save("d-plan-items") });

  await page.goto(`${child}/dynamics`);
  await page.locator('[data-tour="dynamics-chart"]').waitFor();
  await settle(page, 1800);
  await page.screenshot({ path: save("d-dynamics") });

  await page.goto(`${child}/family/preview`);
  await page.getByTestId("family-preview").waitFor();
  await settle(page, 1200);
  await page.getByTestId("family-preview").screenshot({ path: save("d-parent") });

  await page.goto(`${child}/plan`);
  await page.getByTestId("plan-start-lesson").click();
  await page.waitForURL(/\/app\/lessons\/[^/]+$/);
  const start = page.getByRole("button", { name: /Начать занятие/ });
  if (await start.isVisible().catch(() => false)) await start.click();
  await page.locator('[data-tour="lesson-current"]').waitFor();
  await settle(page, 1500);
  await page.screenshot({ path: save("d-lesson") });
}

// ───────── Телефон ─────────
{
  const { page } = await demoContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  await page.goto("/app/children");
  await page.getByTestId("child-card").filter({ hasText: "Амир" }).first().click();
  await page.waitForURL(/\/app\/children\/[^/]+$/);
  const child = new URL(page.url()).pathname;
  await page.goto(`${child}/family/preview`);
  await page.getByTestId("family-preview").waitFor();
  await page.getByTestId("family-preview").scrollIntoViewIfNeeded();
  await settle(page, 1200);
  const box = await page.getByTestId("family-preview").boundingBox();
  if (box) {
    await page.evaluate((y) => window.scrollTo(0, window.scrollY + y - 70), box.y);
    await settle(page, 600);
  }
  await page.screenshot({ path: save("p-parent") });

  await page.goto(`${child}/plan`);
  await page.getByTestId("plan-start-lesson").click();
  await page.waitForURL(/\/app\/lessons\/[^/]+$/);
  const start = page.getByRole("button", { name: /Начать занятие/ });
  if (await start.isVisible().catch(() => false)) await start.click();
  await page.getByTestId("kid-launch-sheet").click();
  await page.getByTestId("kid-launch-open").click();
  await page.waitForURL(/\/kid\/[^/?]+/);
  await page.getByTestId("kid-start").waitFor();
  await settle(page, 1500);
  await page.screenshot({ path: save("p-kid-start") });
  await page.getByTestId("kid-start").click();
  await page.getByTestId("kid-map").waitFor();
  await settle(page, 1200);
  await page.screenshot({ path: save("p-kid-map") });
  await page.getByTestId("kid-go").click();
  await page.getByTestId("kid-done").waitFor();
  await settle(page, 2500);
  await page.screenshot({ path: save("p-kid-station") });

  await page.goto("/kid/play");
  await page.getByTestId("kid-play").waitFor();
  await settle(page, 1200);
  await page.screenshot({ path: save("p-play-menu") });
  await page.getByTestId("kid-play-fireflies").click();
  await page.getByTestId("game-start").click();
  // Поймать кадр, когда светлячок горит
  for (let i = 0; i < 30; i++) {
    await page.waitForTimeout(150);
    const lit = await page.evaluate(() => !!document.querySelector('[data-testid^="firefly-cell-"][data-lit="true"], [data-lit="true"]'));
    if (lit) break;
  }
  await page.screenshot({ path: save("p-fireflies") });
  await page.goto("/kid/play");
  await page.getByTestId("kid-play-gonogo").click();
  await page.getByTestId("game-start").waitFor();
  await settle(page, 1000);
  await page.screenshot({ path: save("p-gonogo") });
}

await browser.close();
console.log("done", OUT);
