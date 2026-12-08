import { expect, test } from "@playwright/test";
import { signIn } from "./helpers";

/**
 * Детский режим на том же устройстве: специалист открывает экран ребёнка из занятия, ребёнок проходит станцию,
 * экран специалиста видит «Готово», взрослый выходит долгим нажатием и кодом.
 */
test("экран ребёнка: старт → станция → «Готово!» → выход по коду взрослого", async ({ page, context }) => {
  await signIn(context, "qa-4@nuks.local");

  // Алина: занятие на сегодня → план → начать
  await page.goto("/app/children");
  await page.getByTestId("child-card").filter({ hasText: "Алина" }).first().click();
  await expect(page).toHaveURL(/\/app\/children\/[^/]+$/);
  await expect(page.locator('[data-tour="digital-profile"]')).toBeVisible();
  const childPath = new URL(page.url()).pathname;
  await page.goto(`${childPath}/plan`);
  await page.getByTestId("plan-start-lesson").click();
  await expect(page).toHaveURL(/\/app\/lessons\/[^/]+$/);
  const lessonPath = new URL(page.url()).pathname;

  // Открыть детский экран на этом устройстве
  await page.getByTestId("kid-launch-sheet").click();
  await page.getByTestId("kid-launch-open").click();
  await expect(page).toHaveURL(/\/kid\/[^/?]+/);
  const token = new URL(page.url()).pathname.split("/").pop()!;

  // На детском экране нет данных профиля и нет «ошибочных» слов
  await page.getByTestId("kid-start").click();
  await expect(page.getByTestId("kid-map")).toBeVisible();
  await page.getByTestId("kid-go").click();
  await page.getByTestId("kid-done").click();
  await expect(page.getByTestId("kid-cheer")).toBeVisible();
  const body = page.locator("body");
  await expect(body).not.toContainText(/неправильно|ошибка/i);

  // Сервер записал «Готово» по первой станции (событие уходит асинхронно — ждём)
  type KidStateJson = { state: { stations: { done: boolean }[]; childName: string } };
  const readState = async () => ((await (await page.request.get(`/api/kid/${token}/state`)).json()) as KidStateJson).state;
  await expect.poll(async () => (await readState()).stations[0]?.done, { timeout: 15_000 }).toBe(true);
  const state = await readState();
  // В состоянии детского экрана нет данных профиля
  expect(Object.keys(state)).not.toEqual(expect.arrayContaining(["birthYear", "goals", "constraints", "note"]));

  // Чужой токен ничего не отдаёт
  const bogus = await page.request.get(`/api/kid/${"x".repeat(43)}/state`);
  expect(bogus.status()).toBe(404);

  // Выход: долгое нажатие на замок и код 1234 → обратно к занятию
  await page.getByTestId("kid-map").waitFor({ state: "visible" }).catch(() => {});
  const lock = page.getByTestId("kid-lock");
  await lock.hover();
  await page.mouse.down();
  await page.waitForTimeout(2600);
  await page.mouse.up();
  await expect(page.getByTestId("kid-exit")).toBeVisible();
  for (const d of "1234") await page.getByTestId(`kid-pin-key-${d}`).click();
  await expect(page).toHaveURL(new RegExp(`${lessonPath}$`));
});
