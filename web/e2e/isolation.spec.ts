import { expect, test } from "@playwright/test";
import { childProfileUrls, signIn } from "./helpers";

/**
 * Изоляция организаций: специалист центра A не видит детей центра B — ни профиль, ни план, ни динамику, ни отчёт.
 * Проверка идёт на сервере (lib/dal), поэтому чужие адреса отвечают 404, а не пустой страницей.
 */
test("специалист центра A не видит детей центра B", async ({ browser }) => {
  const centerA = await browser.newContext();
  const centerB = await browser.newContext();
  await signIn(centerA, "qa-1@nuks.local");
  await signIn(centerB, "qa-2@nuks.local");

  const pageB = await centerB.newPage();
  const childrenB = await childProfileUrls(pageB);
  expect(childrenB.length, "у центра B есть дети").toBeGreaterThan(0);

  // Свой ребёнок открывается
  const own = await pageB.goto(childrenB[0]!);
  expect(own?.status()).toBe(200);

  // Чужие — 404 на всех страницах ребёнка
  const pageA = await centerA.newPage();
  for (const url of childrenB) {
    for (const suffix of ["", "/plan", "/dynamics", "/report", "/assessment", "/edit"]) {
      const res = await pageA.goto(url + suffix);
      expect(res?.status(), `${url}${suffix} должен быть недоступен центру A`).toBe(404);
    }
  }

  await centerA.close();
  await centerB.close();
});

test("кабинет без входа недоступен", async ({ page }) => {
  await page.goto("/app");
  await expect(page).toHaveURL(/\/login/);
});
