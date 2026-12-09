import { expect, test, type Page } from "@playwright/test";
import { deleteTestUsers } from "./db";
import { checkBox, childIdByName, clickUntil, msg, signIn, TEST_USER_PASSWORD, testIp, uniqueEmail } from "./helpers";

/**
 * Команда центра (фаза 3): руководитель qa-2 приглашает специалиста → тот регистрируется по ссылке и попадает в кабинет
 * без детей → руководитель передаёт ему Алину → новый специалист видит только Алину, раздел команды и /admin ему
 * недоступны → Алина возвращается руководителю, специалист убран из команды. Специалист — e2e-staff-…@example.test,
 * удаляется в конце.
 */

const css = (s: string) => s.replace(/["\\]/g, "\\$&");

/** Передать ребёнка: страница передачи с выбранным ребёнком (?child=), выбор специалиста по имени, «Передать». */
async function transfer(page: Page, childId: string, toName: string | ((name: string) => boolean)) {
  await page.goto(`/app/team/transfer?child=${childId}`);
  await expect(page.getByTestId("team-transfer-child")).toContainText("Алина");
  const radios = page.locator('[data-testid="team-transfer-member"]:not(:disabled)');
  await expect(radios.first()).toBeVisible();
  const names = await radios.evaluateAll((els) => els.map((e) => e.getAttribute("data-member-name") ?? ""));
  const pick = typeof toName === "string" ? toName : names.find(toName);
  expect(pick, `кому передать: ${names.join(", ")}`).toBeTruthy();
  await checkBox(page.locator(`[data-testid="team-transfer-member"][data-member-name="${css(pick!)}"]`));
  await page.getByTestId("team-transfer-submit").click();
  await expect(page.getByTestId("team-transfer-done")).toBeVisible();
  await expect(page.getByTestId("team-transfer-done")).toContainText(pick!);
}

test("руководитель приглашает специалиста, передаёт ему ребёнка и убирает из команды", async ({ browser }) => {
  test.slow();
  const email = uniqueEmail("staff");
  const name = "E2E Специалист";
  const owner = await browser.newContext();
  const staff = await browser.newContext({ extraHTTPHeaders: { "x-real-ip": testIp() } });

  try {
    await signIn(owner, "qa-2@nuks.local");
    const op = await owner.newPage();
    const alina = await childIdByName(op, "Алина");
    const amir = await childIdByName(op, "Амир");

    const link = await test.step("руководитель создаёт ссылку-приглашение", async () => {
      await op.goto("/app/team");
      const linkField = op.getByTestId("team-invite-link");
      await clickUntil(op.getByTestId("team-invite-create"), async () => expect(linkField).toBeVisible({ timeout: 3_000 }));
      const url = await linkField.inputValue();
      expect(url).toMatch(/\/invite\/staff\/[A-Za-z0-9_-]+$/);
      await expect(op.getByTestId("team-pending-invites")).toBeVisible();
      return url;
    });

    const sp = await staff.newPage();
    await test.step("специалист регистрируется по ссылке → кабинет без детей", async () => {
      await sp.goto(link);
      await expect(sp.getByTestId("staff-invite-summary")).toBeVisible();
      const form = sp.getByTestId("staff-invite-signup");
      await form.locator("#si-name").fill(name);
      await form.locator("#si-email").fill(email);
      await form.locator("#si-password").fill(TEST_USER_PASSWORD);
      await checkBox(form.locator('input[name="agree"]'));
      await sp.getByTestId("staff-invite-signup-submit").click();
      await sp.waitForURL(/\/app\/?$/, { timeout: 60_000 });
      await sp.goto("/app/children");
      await expect(sp.getByRole("heading", { level: 1 })).toBeVisible();
      await expect(sp.getByTestId("child-card")).toHaveCount(0);
      // Ссылка одноразовая: повторно — «уже в команде», а не новая регистрация
      await sp.goto(link);
      await expect(sp.getByTestId("staff-invite-open-cabinet")).toBeVisible();
    });

    await test.step("руководитель видит специалиста в команде и передаёт ему Алину", async () => {
      await op.goto("/app/team");
      await expect(op.locator(`[data-testid="team-member"][data-member-email="${css(email)}"]`)).toBeVisible();
      await transfer(op, alina, name);
    });

    await test.step("новый специалист видит только Алину; команда и /admin недоступны", async () => {
      await sp.goto("/app/children");
      await expect(sp.getByTestId("child-card")).toHaveCount(1);
      await expect(sp.getByTestId("child-card")).toContainText("Алина");
      expect((await sp.goto(`/app/children/${alina}`))?.status()).toBe(200);
      expect((await sp.goto(`/app/children/${amir}`))?.status()).toBe(404);
      expect((await sp.goto("/app/team"))?.status()).toBe(404);
      expect((await sp.goto("/app/team/transfer"))?.status()).toBe(404);
      expect((await sp.goto("/admin"))?.status()).toBe(404);
    });

    await test.step("Алина возвращается руководителю, специалист убран из команды", async () => {
      await transfer(op, alina, (n) => n !== name);
      await op.goto("/app/team");
      const row = op.locator(`[data-testid="team-member"][data-member-email="${css(email)}"]`);
      const dialog = op.getByRole("alertdialog");
      await clickUntil(row.getByTestId("team-member-remove"), async () => expect(dialog).toBeVisible({ timeout: 2_000 }));
      await dialog.getByTestId("team-member-remove-confirm").click();
      await expect(row).toHaveCount(0);
      // Убранный из команды — без доступа к кабинету: /app ведёт в кабинет родителя с объяснением
      await sp.goto("/app");
      await expect(sp).toHaveURL(/\/parent\/?$/);
      await expect(sp.getByRole("heading", { level: 1 })).toHaveText(msg("parent.noAccess.title"));
    });
  } finally {
    await owner.close();
    await staff.close();
    await deleteTestUsers([email]);
  }
});
