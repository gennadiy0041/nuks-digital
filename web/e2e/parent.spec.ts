import { expect, test, type Page } from "@playwright/test";
import { deleteTestUsers } from "./db";
import {
  checkBox,
  childIdByName,
  clickUntil,
  createParentInvite,
  msg,
  registerGuardian,
  signIn,
  todayRu,
  type Guardian,
} from "./helpers";

/**
 * Кабинет родителя (фаза 3): приглашение на вкладке «Семья» → регистрация законного представителя по ссылке →
 * отчёт и задания домой → «Мы сделали» видно специалисту → изоляция (чужие дети, кабинет специалиста, чужой центр) →
 * использованная ссылка ничего не раскрывает → отзыв согласия и согласие снова.
 * Данные — сид (qa-1@nuks.local: Амир с заданиями домой; центр разрешает NX-FIN-01, NX-FIN-02, NX-CRS-01, NX-REL-01).
 * Родитель — новый пользователь e2e-parent-…@example.test, удаляется в конце.
 */

const css = (s: string) => s.replace(/["\\]/g, "\\$&");

/** Кнопка «Мы сделали» задания по названию (в обоих состояниях: «Мы сделали: X» и «Сегодня сделали: X»). */
const doneButton = (page: Page, taskName: string) => page.locator(`[data-testid="homework-done"][aria-label$=": ${css(taskName)}"]`);

/** Карточка задания на вкладке «Семья» специалиста (по кнопке «Убрать: X»). */
const familyTask = (page: Page, taskName: string) =>
  page.locator("#family-homework li").filter({
    has: page.locator(`[data-testid="homework-remove"][aria-label="${css(`${msg("parent.family.homework.remove")}: ${taskName}`)}"]`),
  });

test("родитель по приглашению: отчёт, «Мы сделали», изоляция, отзыв и возврат согласия", async ({ browser }) => {
  test.slow();
  const staff = await browser.newContext();
  const otherCenter = await browser.newContext();
  const created: { guardian?: Guardian } = {};

  try {
    await signIn(staff, "qa-1@nuks.local");
    const sp = await staff.newPage();
    const amir = await childIdByName(sp, "Амир");
    const alina = await childIdByName(sp, "Алина");

    // ── Специалист: задание домой (из разрешённых центром) — новое, чтобы отметка «сегодня» была только наша ──
    let taskName: string | null = null;
    await test.step("специалист задаёт задание домой", async () => {
      await sp.goto(`/app/children/${amir}/family`);
      await expect(sp.locator("#family-homework")).toBeVisible();
      const free = sp.locator(`input[name="home-exercise-${amir}"]:not(:disabled)`);
      if ((await free.count()) === 0) {
        // Все разрешённые уже заданы (повторный прогон на том же сиде) — отметим одно из активных заданий ниже.
        await expect(sp.getByTestId("homework-remove").first()).toBeVisible();
        return;
      }
      const option = free.first();
      taskName = (await option.locator("xpath=ancestor::label[1]").locator("span.font-medium").first().innerText()).trim();
      expect(taskName).toBeTruthy();
      await checkBox(option);
      await sp.getByTestId("homework-assign").click();
      await expect(familyTask(sp, taskName)).toBeVisible();
      await expect(familyTask(sp, taskName)).toContainText(msg("parent.family.homework.marksNone"));
    });

    // ── Приглашение и регистрация законного представителя ──
    const link = await test.step("специалист создаёт ссылку-приглашение", () => createParentInvite(sp, amir));
    const guardian = await test.step("родитель регистрируется по ссылке", async () => {
      const g = (created.guardian = await registerGuardian(browser, link, { name: "E2E Мама Амира" }));
      expect(g.childId).toBe(amir);
      await expect(g.page.getByText(msg("parent.view.welcome.title"))).toBeVisible();
      await expect(g.page.getByRole("heading", { level: 1 })).toHaveText("Амир");
      return g;
    });
    const parent = guardian.page;

    await test.step("родитель видит отчёт и задания домой", async () => {
      await expect(parent.locator("#report")).toBeVisible();
      await expect(parent.locator("#home")).toBeVisible();
      await expect(parent.getByTestId("homework-done").first()).toBeVisible();
      // Отчёт родителю — без процентов и уровней
      await expect(parent.locator("#report")).not.toContainText("%");
    });

    await test.step("«Мы сделали» сохраняется", async () => {
      if (!taskName) {
        // Задание, которое сегодня ещё не отмечали
        const label = await parent
          .locator(`[data-testid="homework-done"][aria-label^="${css(msg("parent.view.home.done"))}: "]`)
          .first()
          .getAttribute("aria-label");
        taskName = label!.slice(msg("parent.view.home.done").length + 2);
      }
      const button = doneButton(parent, taskName);
      await expect(button).toHaveAttribute("aria-label", `${msg("parent.view.home.done")}: ${taskName}`);
      await clickUntil(button, async () =>
        expect(button).toHaveAttribute("aria-label", `${msg("parent.view.home.doneToday")}: ${taskName}`, { timeout: 5_000 }),
      );
      await parent.reload();
      await expect(doneButton(parent, taskName)).toHaveAttribute("aria-label", `${msg("parent.view.home.doneToday")}: ${taskName}`);
    });

    await test.step("специалист видит отметку на вкладке «Семья»", async () => {
      await sp.goto(`/app/children/${amir}/family`);
      const card = familyTask(sp, taskName!);
      await expect(card).toContainText(msg("parent.family.homework.marks"));
      await expect(card).toContainText(todayRu());
      // Новый законный представитель — в списке доступа
      await expect(sp.locator("#family-access")).toContainText(guardian.email);
    });

    await test.step("родителю недоступны другие дети и кабинет специалиста", async () => {
      // Другой ребёнок того же центра
      expect((await parent.goto(`/parent/children/${alina}`))?.status()).toBe(404);
      // Ребёнок другого центра
      await signIn(otherCenter, "qa-2@nuks.local");
      const op = await otherCenter.newPage();
      const foreign = await childIdByName(op, "Амир");
      expect(foreign).not.toBe(amir);
      expect((await parent.goto(`/parent/children/${foreign}`))?.status()).toBe(404);
      // Кабинет специалиста → кабинет родителя
      await parent.goto("/app");
      await expect(parent).toHaveURL(new RegExp(`/parent/children/${amir}$`));
      await parent.goto(`/app/children/${amir}`);
      await expect(parent).toHaveURL(/\/parent(\/|$)/);
      // PDF для специалиста законному представителю не отдаётся
      expect((await parent.request.get(`/api/reports/${amir}?audience=specialist`)).status()).toBe(404);
    });

    await test.step("использованная ссылка — дружелюбное сообщение без данных ребёнка", async () => {
      const anon = await browser.newContext();
      try {
        const page = await anon.newPage();
        await page.goto(link);
        await expect(page.getByRole("heading", { level: 1 })).toHaveText(msg("parent.invite.states.used.title"));
        await expect(page.locator("body")).not.toContainText("Амир");
        await expect(page.locator("#invite-name")).toHaveCount(0);
      } finally {
        await anon.close();
      }
    });

    await test.step("родитель отзывает согласие: отчёт доступен, обработка остановлена", async () => {
      await parent.goto(`/parent/children/${amir}`);
      const revoke = parent.getByRole("button", { name: msg("parent.view.consent.revoke"), exact: true });
      const dialog = parent.getByRole("alertdialog");
      await clickUntil(revoke, async () => expect(dialog).toBeVisible({ timeout: 2_000 }));
      await dialog.getByRole("button", { name: msg("parent.view.consent.revokeConfirm") }).click();
      await expect(parent.getByText(msg("parent.view.stopped.title"), { exact: true })).toBeVisible();
      await expect(parent.getByText(msg("parent.view.consent.revokedBadge"), { exact: true })).toBeVisible();
      await expect(parent.locator("#report")).toBeVisible();
      await expect(parent.getByText(msg("parent.view.home.stoppedNote")).first()).toBeVisible();
      // Новый PDF при остановленной обработке не формируется
      expect((await parent.request.get(`/api/reports/${amir}?audience=parent&period=30`)).status()).toBe(409);
      // Специалист видит остановку: новые приглашения и задания недоступны
      await sp.goto(`/app/children/${amir}/family`);
      await expect(sp.getByText(msg("parent.family.access.blockedStopped"))).toBeVisible();
      await expect(sp.getByTestId("family-invite-create")).toHaveCount(0);
    });

    await test.step("родитель даёт согласие снова", async () => {
      const grant = parent.getByRole("button", { name: msg("parent.view.consent.grant"), exact: true });
      const dialog = parent.getByRole("dialog");
      await clickUntil(grant, async () => expect(dialog).toBeVisible({ timeout: 2_000 }));
      await checkBox(dialog.locator(`#consent-processing-${amir}`));
      await dialog.getByRole("button", { name: msg("parent.view.consent.submit"), exact: true }).click();
      await expect(dialog).toBeHidden();
      await expect(parent.getByText(msg("parent.view.stopped.title"), { exact: true })).toHaveCount(0);
      await expect(parent.getByText(msg("parent.view.consent.activeBadge"), { exact: true })).toBeVisible();
      await sp.goto(`/app/children/${amir}/family`);
      await expect(sp.getByTestId("family-invite-create")).toBeVisible();
    });
  } finally {
    await created.guardian?.context.close();
    await staff.close();
    await otherCenter.close();
    if (created.guardian) await deleteTestUsers([created.guardian.email]);
  }
});

test("специалист другого центра не видит вкладку «Семья» и предпросмотр кабинета родителя", async ({ browser }) => {
  const own = await browser.newContext();
  const foreign = await browser.newContext();
  try {
    await signIn(own, "qa-1@nuks.local");
    await signIn(foreign, "qa-2@nuks.local");
    const ownPage = await own.newPage();
    const amir = await childIdByName(ownPage, "Амир");
    expect((await ownPage.goto(`/app/children/${amir}/family`))?.status()).toBe(200);

    const page = await foreign.newPage();
    for (const suffix of ["/family", "/family/preview"]) {
      const res = await page.goto(`/app/children/${amir}${suffix}`);
      expect(res?.status(), `${suffix} чужого центра`).toBe(404);
    }
    // И PDF-отчёт чужого ребёнка
    expect((await foreign.request.get(`/api/reports/${amir}?audience=parent`)).status()).toBe(404);
  } finally {
    await own.close();
    await foreign.close();
  }
});

test("недействительная ссылка-приглашение: спокойное сообщение, без формы и данных", async ({ page }) => {
  await page.goto(`/invite/parent/${"x".repeat(43)}`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(msg("parent.invite.states.invalid.title"));
  await expect(page.locator("#invite-name")).toHaveCount(0);
  await expect(page.getByRole("link", { name: msg("parent.invite.login") })).toBeVisible();
});
