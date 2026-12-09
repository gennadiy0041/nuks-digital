import { expect, test, type APIResponse, type Locator } from "@playwright/test";
import { deleteTestUsers } from "./db";
import { childIdByName, newGuardian, signIn, type Guardian } from "./helpers";

/**
 * PDF-отчёт /api/reports/<childId>?audience=parent|specialist&period=14|30|90|all[&lang=ru|kk|en]:
 * специалист — обе версии своего ребёнка; законный представитель — только версия для родителя своего ребёнка;
 * без входа — 401; чужой ребёнок — 404; неверные параметры — 400; HEAD — 405 (документ не формируется и не пишется в журнал).
 * Центр — qa-4@nuks.local (Амир), чужой — qa-1@nuks.local.
 */

async function expectPdf(res: APIResponse, label: string) {
  expect(res.status(), `${label}: ${res.status()} ${res.ok() ? "" : await res.text()}`).toBe(200);
  expect(res.headers()["content-type"]).toBe("application/pdf");
  expect(res.headers()["cache-control"]).toContain("no-store");
  const disposition = res.headers()["content-disposition"] ?? "";
  expect(disposition).toMatch(/^attachment; filename="[^"]+\.pdf"; filename\*=UTF-8''\S+\.pdf$/);
  // UTF-8-имя файла — с именем ребёнка
  expect(decodeURIComponent(disposition.split("filename*=UTF-8''")[1]!)).toContain("Амир");
  const body = await res.body();
  expect(body.subarray(0, 5).toString("latin1")).toBe("%PDF-");
  // Content-Length ставит обработчик; next dev отдаёт ответ частями (chunked) и этот заголовок убирает.
  const length = res.headers()["content-length"];
  if (length !== undefined) expect(Number(length)).toBe(body.length);
}

/** Ссылка на PDF: путь, версия и период; язык (если есть) — язык интерфейса. */
async function expectPdfHref(link: Locator, childId: string, audience: string, period: string) {
  const href = (await link.getAttribute("href")) ?? "";
  const url = new URL(href, "http://localhost");
  expect(url.pathname).toBe(`/api/reports/${childId}`);
  expect(url.searchParams.get("audience")).toBe(audience);
  expect(url.searchParams.get("period")).toBe(period);
  expect(url.searchParams.get("lang") ?? "ru").toBe("ru");
}

test("специалист: обе версии PDF, ошибки доступа и параметров, кнопки на странице отчёта", async ({ browser, request }) => {
  test.slow();
  const staff = await browser.newContext();
  const other = await browser.newContext();
  try {
    await signIn(staff, "qa-4@nuks.local");
    await signIn(other, "qa-1@nuks.local");
    const page = await staff.newPage();
    const amir = await childIdByName(page, "Амир");
    const foreign = await childIdByName(await other.newPage(), "Амир");
    const api = staff.request;

    await expectPdf(await api.get(`/api/reports/${amir}?audience=parent&period=30`), "parent/30");
    await expectPdf(await api.get(`/api/reports/${amir}?audience=specialist&period=90`), "specialist/90");
    await expectPdf(await api.get(`/api/reports/${amir}?audience=parent&period=all&lang=kk`), "parent/all/kk");

    // Без входа — 401; чужой ребёнок и несуществующий — 404
    expect((await request.get(`/api/reports/${amir}?audience=parent&period=30`)).status()).toBe(401);
    expect((await api.get(`/api/reports/${foreign}?audience=parent&period=30`)).status()).toBe(404);
    expect((await api.get(`/api/reports/${foreign}?audience=specialist&period=30`)).status()).toBe(404);
    expect((await api.get(`/api/reports/nonexistent-child-0000?audience=parent`)).status()).toBe(404);

    // Неверные параметры — 400 (и не PDF)
    for (const q of ["audience=teacher", "period=7", "period=30&period=90", "lang=de", "audience=parent&audience=specialist"]) {
      const res = await api.get(`/api/reports/${amir}?${q}`);
      expect(res.status(), q).toBe(400);
      expect(res.headers()["content-type"]).toContain("text/plain");
    }

    // HEAD не формирует документ
    const head = await api.head(`/api/reports/${amir}?audience=parent&period=30`);
    expect(head.status()).toBe(405);
    expect(head.headers()["allow"]).toBe("GET");

    // Кнопки на странице отчёта — та же версия и период, что на экране
    await page.goto(`/app/children/${amir}/report`);
    await expectPdfHref(page.getByTestId("report-pdf"), amir, "parent", "30");
    await expectPdfHref(page.getByTestId("report-pdf-specialist"), amir, "specialist", "30");
    await page.goto(`/app/children/${amir}/report?days=90`);
    await expectPdfHref(page.getByTestId("report-pdf"), amir, "parent", "90");
    await expectPdfHref(page.getByTestId("report-pdf-specialist"), amir, "specialist", "90");

    // Нажатие скачивает файл
    const [download] = await Promise.all([page.waitForEvent("download"), page.getByTestId("report-pdf").click()]);
    expect(download.suggestedFilename()).toMatch(/Амир.*\.pdf$/);
  } finally {
    await staff.close();
    await other.close();
  }
});

test("законный представитель: только версия для родителя и только своего ребёнка", async ({ browser }) => {
  test.slow();
  const created: { guardian?: Guardian } = {};
  const staff = await browser.newContext();
  try {
    const guardian = (created.guardian = await newGuardian(browser, "qa-4@nuks.local", "Амир"));
    const api = guardian.context.request;
    const amir = guardian.childId;

    await expectPdf(await api.get(`/api/reports/${amir}?audience=parent&period=30`), "guardian parent/30");
    // Версия для специалиста законному представителю не отдаётся — 404 (не раскрываем, что документ есть)
    const specialist = await api.get(`/api/reports/${amir}?audience=specialist&period=30`);
    expect(specialist.status()).toBe(404);
    expect(specialist.headers()["content-type"]).toContain("text/plain");

    // Другой ребёнок того же центра — 404
    await signIn(staff, "qa-4@nuks.local");
    const alina = await childIdByName(await staff.newPage(), "Алина");
    expect((await api.get(`/api/reports/${alina}?audience=parent&period=30`)).status()).toBe(404);

    // Ссылка на PDF в кабинете родителя — версия для родителя за выбранный период
    await guardian.page.goto(`/parent/children/${amir}?period=90`);
    await expectPdfHref(guardian.page.locator('#report a[href^="/api/reports/"]'), amir, "parent", "90");
  } finally {
    await created.guardian?.context.close();
    await staff.close();
    if (created.guardian) await deleteTestUsers([created.guardian.email]);
  }
});
