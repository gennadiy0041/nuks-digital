import { expect, test } from "@playwright/test";
import { E2E_ADMIN_EMAIL } from "./env";
import { checkBox, clickUntil, msg, signIn } from "./helpers";

/**
 * Тариф без онлайн-оплаты: руководитель qa-3 отправляет заявку на /app/team/tariff → администратор платформы
 * (ADMIN_EMAILS веб-сервера e2e = qa-4@nuks.local, см. playwright.config.ts) видит её на /admin и подключает →
 * у центра тариф «Центр» действует. Остальным /admin отвечает 404. Сид каждый прогон пересоздаёт центр qa-3 (тариф «Пилот»).
 */

const OWNER = "qa-3@nuks.local";

test("заявка на тариф: руководитель отправляет, администратор платформы подключает", async ({ browser }) => {
  test.slow();
  const owner = await browser.newContext();
  const admin = await browser.newContext();
  try {
    await signIn(owner, OWNER);
    await signIn(admin, E2E_ADMIN_EMAIL);
    const op = await owner.newPage();
    const ap = await admin.newPage();

    await test.step("руководитель отправляет заявку (если открытой ещё нет)", async () => {
      await op.goto("/app/team/tariff");
      await expect(op.getByTestId("team-tariff-plan")).toBeVisible();
      const open = op.getByTestId("team-plan-open");
      if (!(await open.isVisible())) {
        await checkBox(op.getByTestId("team-plan-center"));
        await op.getByTestId("team-plan-contact").fill("+7 700 000 00 00 (e2e)");
        await op.locator("#plan-comment").fill("e2e: заявка из автотеста");
        await clickUntil(op.getByTestId("team-plan-submit"), async () => expect(open).toBeVisible({ timeout: 5_000 }));
      }
      await expect(open).toContainText(msg("team.tariff.plans.center"));
    });

    await test.step("администратор видит заявку на /admin и подключает тариф", async () => {
      expect((await ap.goto("/admin"))?.status()).toBe(200);
      const request = ap.getByTestId("admin-plan-request").filter({ hasText: OWNER });
      await expect(request).toHaveCount(1);
      await expect(request).toContainText(msg("team.tariff.plans.center"));
      const dialog = ap.getByRole("alertdialog");
      await clickUntil(request.getByTestId("admin-plan-activate"), async () => expect(dialog).toBeVisible({ timeout: 2_000 }));
      await dialog.getByTestId("admin-plan-confirm").click();
      await expect(request).toHaveCount(0);
    });

    await test.step("руководитель видит подключённый тариф", async () => {
      await op.goto("/app/team/tariff");
      await expect(op.getByTestId("team-tariff-plan")).toHaveText(msg("team.tariff.plans.center"));
      await expect(op.getByText(msg("team.tariff.status.active"), { exact: true })).toBeVisible();
      await expect(op.getByTestId("team-plan-open")).toHaveCount(0);
      await expect(op.getByTestId("team-plan-history").locator("li").first()).toContainText(msg("team.tariff.requestStatus.activated"));
    });

    await test.step("не администратор получает 404 на /admin, без входа — страница входа", async () => {
      expect((await op.goto("/admin"))?.status()).toBe(404);
      const anon = await browser.newContext();
      try {
        const page = await anon.newPage();
        await page.goto("/admin");
        await expect(page).toHaveURL(/\/login/);
      } finally {
        await anon.close();
      }
    });
  } finally {
    await owner.close();
    await admin.close();
  }
});
