import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { deleteTestUsers } from "./db";
import { childIdByName, childProfileUrls, newGuardian, signIn, type Guardian } from "./helpers";

/**
 * axe-core (WCAG 2 A/AA): на ключевых экранах нет критических нарушений доступности.
 * Экраны фазы 3 (семья, команда, кабинет родителя, приглашение, офлайн) — строже: без серьёзных и критических.
 */
async function audit(page: Page, path: string, { strict = false }: { strict?: boolean } = {}) {
  await page.goto(path);
  await page.waitForLoadState("networkidle").catch(() => {});
  const result = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  const critical = result.violations.filter((v) => v.impact === "critical");
  const serious = result.violations.filter((v) => v.impact === "serious");
  if (serious.length) {
    console.log(`[a11y] ${path}: serious →`, serious.map((v) => `${v.id} (${v.nodes.length}: ${v.nodes.map((n) => n.target.join(" ")).slice(0, 3).join(" | ")})`).join(", "));
  }
  const failing = strict ? [...critical, ...serious] : critical;
  expect(failing.map((v) => `${v.impact} ${v.id}: ${v.help}`), `${strict ? "serious/critical" : "critical"} a11y violations on ${path}`).toEqual([]);
}

test("публичные страницы", async ({ page }) => {
  for (const path of ["/", "/demo", "/login", "/register", "/privacy"]) await audit(page, path);
  // Приглашение по недействительной ссылке и «Нет связи» (офлайн-страница service worker)
  await audit(page, `/invite/parent/${"x".repeat(43)}`, { strict: true });
  await audit(page, "/offline", { strict: true });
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

test("семья ребёнка и команда центра", async ({ page, context }) => {
  await signIn(context, "qa-1@nuks.local");
  const amir = await childIdByName(page, "Амир");
  await audit(page, `/app/children/${amir}/family`, { strict: true });
  await audit(page, "/app/team", { strict: true });
});

test("кабинет родителя", async ({ browser }) => {
  test.slow();
  const created: { guardian?: Guardian } = {};
  try {
    const guardian = (created.guardian = await newGuardian(browser, "qa-3@nuks.local", "Алина"));
    await audit(guardian.page, `/parent/children/${guardian.childId}`, { strict: true });
  } finally {
    await created.guardian?.context.close();
    if (created.guardian) await deleteTestUsers([created.guardian.email]);
  }
});
