import { expect, test } from "@playwright/test";
import { childProfileUrls, signIn } from "./helpers";

/**
 * Полный сценарий специалиста: оценка → план → занятие (с экраном ребёнка и мини-игрой) → итоги → динамика → отчёт.
 * Данные — сид (qa-3@nuks.local: Амир с историей занятий и занятием на сегодня; Даниял — только оценка).
 */
test.describe.configure({ mode: "serial" });

test("оценка → план → занятие → итоги → динамика → отчёт", async ({ page, context }) => {
  await signIn(context, "qa-3@nuks.local");

  // Список детей и профиль Амира
  const urls = await childProfileUrls(page);
  expect(urls.length).toBe(3);
  await page.goto("/app/children");
  await page.getByTestId("child-card").filter({ hasText: "Амир" }).first().click();
  await expect(page.locator('[data-tour="digital-profile"]')).toBeVisible();
  const childUrl = new URL(page.url()).pathname;

  // Повторная оценка: заполнить все 18 пунктов
  await page.goto(`${childUrl}/assessment`);
  const save = page.getByTestId("assessment-save");
  await expect(save).toBeDisabled();
  const ids = ["MOT1", "MOT2", "MOT3", "CRS1", "CRS2", "CRS3", "FIN1", "FIN2", "FIN3", "ATT1", "ATT2", "ATT3", "MEM1", "MEM2", "MEM3", "REG1", "REG2", "REG3"];
  for (const id of ids) await page.getByTestId(`assess-${id}-2`).click();
  await expect(save).toBeEnabled();
  await save.click();
  await expect(page).toHaveURL(new RegExp(`${childUrl}$`));

  // AI-план: стадии, исключённое, замена упражнения
  await page.goto(`${childUrl}/plan`);
  await expect(page.locator('[data-tour="plan-stages"]')).toBeVisible();
  await expect(page.locator('[data-tour="plan-excluded"]')).toBeVisible();
  const items = page.getByTestId("plan-item");
  expect(await items.count()).toBeGreaterThan(2);
  await page.getByTestId("plan-start-lesson").click();
  await expect(page).toHaveURL(/\/app\/lessons\/[^/]+$/);
  const lessonUrl = new URL(page.url()).pathname;

  // Проведение: оценить каждое упражнение (до 8 станций)
  const start = page.getByRole("button", { name: /Начать занятие/ });
  if (await start.isVisible().catch(() => false)) await start.click();
  await expect(page.locator('[data-tour="lesson-current"]')).toBeVisible();
  for (let i = 0; i < 8; i++) {
    const q = page.getByTestId("lesson-q-2");
    if (!(await q.isVisible().catch(() => false))) break;
    await q.click();
    await page.getByTestId("lesson-eng-4").click();
    const next = page.getByTestId("lesson-next");
    if (!(await next.isVisible().catch(() => false)) || !(await next.isEnabled().catch(() => false))) break;
    await next.click();
  }
  await page.getByTestId("lesson-complete").click();
  await page.getByTestId("lesson-complete-confirm").click();

  // Итоги
  await expect(page).toHaveURL(new RegExp(`${lessonUrl}/summary$`));
  await expect(page.getByTestId("summary-root")).toBeVisible();

  // Динамика и отчёт родителю
  await page.goto(`${childUrl}/dynamics`);
  await expect(page.locator('[data-tour="dynamics-chart"]')).toBeVisible();
  await page.goto(`${childUrl}/report`);
  const report = page.locator('[data-tour="parent-report"]');
  await expect(report).toBeVisible();
  // Родителю — без процентов
  await expect(report).not.toContainText("%");
});
