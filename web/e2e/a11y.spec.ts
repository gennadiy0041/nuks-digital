import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { childProfileUrls, signIn } from "./helpers";

/** axe-core: на ключевых экранах нет критических нарушений доступности (WCAG 2 A/AA). */
async function audit(page: Page, path: string) {
  await page.goto(path);
  await page.waitForLoadState("networkidle").catch(() => {});
  const result = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  const critical = result.violations.filter((v) => v.impact === "critical");
  const serious = result.violations.filter((v) => v.impact === "serious");
  if (serious.length) {
    console.log(`[a11y] ${path}: serious →`, serious.map((v) => `${v.id} (${v.nodes.length})`).join(", "));
  }
  expect(critical.map((v) => `${v.id}: ${v.help}`), `critical a11y violations on ${path}`).toEqual([]);
}

test("публичные страницы", async ({ page }) => {
  for (const path of ["/", "/demo", "/login", "/register", "/privacy"]) await audit(page, path);
});

test("кабинет специалиста", async ({ page, context }) => {
  await signIn(context, "qa-1@nuks.local");
  await audit(page, "/app");
  const [child] = await childProfileUrls(page);
  expect(child).toBeTruthy();
  for (const suffix of ["", "/assessment", "/plan", "/dynamics", "/report"]) await audit(page, child + suffix);
  await audit(page, "/app/settings");
  await audit(page, "/app/journal");
});
