import { mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { expect, test, type BrowserContext, type Locator, type Page } from "@playwright/test";
import { deleteTestUsers } from "./db";
import { hasCyrillic, msg, newGuardian, setLocale, signIn, type Guardian, type Locale } from "./helpers";

/**
 * Языки интерфейса (cookie NEXT_LOCALE = kk | en): лендинг, кабинет специалиста, кабинет родителя и экран подключения
 * планшета отдаются с верным <html lang>, а главный заголовок — на выбранном языке (из messages/<locale>), не русский.
 * Данные (имена детей, центров, специалиста) остаются как введены — их из проверки на кириллицу убираем.
 * Скриншоты для просмотра глазами: E2E_SHOTS=1 → .agent-tmp/e2e/shots/<проект>-<страница>-<язык>.png
 */

const LOCALES: Locale[] = ["ru", "kk", "en"];

async function shot(page: Page, name: string, locale: Locale) {
  if (!process.env.E2E_SHOTS) return;
  const dir = fileURLToPath(new URL("../.agent-tmp/e2e/shots/", import.meta.url));
  mkdirSync(dir, { recursive: true });
  await page.screenshot({ path: `${dir}${test.info().project.name}-${name}-${locale}.png`, fullPage: true });
}

/** Открыть страницу на языке: язык <html>, текст заголовка. */
async function open(context: BrowserContext, page: Page, baseURL: string, locale: Locale, path: string, heading: Locator) {
  await setLocale(context, locale, baseURL);
  await page.goto(path);
  await expect(page.locator("html")).toHaveAttribute("lang", locale);
  await expect(heading).toBeVisible();
  return (await heading.innerText()).trim();
}

/** Не русский: отличается от русского варианта; в английском нет кириллицы (кроме данных). */
function expectTranslated(text: string, ru: string, locale: Locale, data: string[] = []) {
  if (locale === "ru") return;
  expect(text, `${locale}: заголовок совпадает с русским`).not.toBe(ru);
  if (locale === "en") {
    const stripped = data.reduce((s, d) => s.split(d).join(""), text);
    expect(hasCyrillic(stripped), `en: кириллица в «${text}»`).toBe(false);
  }
}

test("лендинг и экран подключения планшета", async ({ page, context, baseURL }) => {
  const pages = [
    { name: "landing", path: "/", key: "marketing.hero.title" },
    { name: "kid-pair", path: "/kid", key: "kid.pair.title" },
  ];
  for (const p of pages) {
    let ru = "";
    for (const locale of LOCALES) {
      const text = await open(context, page, baseURL!, locale, p.path, page.getByRole("heading", { level: 1 }).first());
      if (locale === "ru") ru = text;
      expect(text).toBe(msg(p.key, locale));
      expectTranslated(text, ru, locale);
      await shot(page, p.name, locale);
    }
  }
});

const GREETINGS = ["morning", "day", "evening", "night"] as const;

/** Имя специалиста из приветствия «Добрый день, {name}» (его отдаёт только страница: /api/auth/get-session закрыт). */
function nameInGreeting(text: string, locale: Locale): string | null {
  for (const key of GREETINGS) {
    const [before = "", after = ""] = msg(`cabinet.greeting.${key}`, locale).split("{name}");
    if (text.length > before.length + after.length && text.startsWith(before) && text.endsWith(after)) {
      return text.slice(before.length, text.length - after.length);
    }
  }
  return null;
}

test("кабинет специалиста: главная", async ({ page, context, baseURL }) => {
  await signIn(context, "qa-1@nuks.local");
  let ru = "";
  let name = "";
  for (const locale of LOCALES) {
    const text = await open(context, page, baseURL!, locale, "/app", page.getByRole("heading", { level: 1 }).first());
    const greeted = nameInGreeting(text, locale);
    expect(greeted, `${locale}: приветствие «${text}»`).toBeTruthy();
    if (locale === "ru") {
      ru = text;
      name = greeted!;
    }
    // Имя — данные, как введено, на любом языке
    expect(greeted).toBe(name);
    expectTranslated(text, ru, locale, [name]);
    await shot(page, "app", locale);
  }
});

test("кабинет родителя", async ({ browser, baseURL }) => {
  test.slow();
  const created: { guardian?: Guardian } = {};
  try {
    const guardian = (created.guardian = await newGuardian(browser, "qa-2@nuks.local", "Даниял"));
    const { context, page, childId } = guardian;
    const path = `/parent/children/${childId}`;
    const ru: Record<string, string> = {};
    for (const locale of LOCALES) {
      const report = await open(context, page, baseURL!, locale, path, page.locator("#report-title"));
      const home = (await page.locator("#home-title").innerText()).trim();
      const nav = (await page.getByRole("navigation", { name: msg("parent.view.nav.label", locale) }).count()) > 0;
      if (locale === "ru") Object.assign(ru, { report, home });
      expect(report).toBe(msg("parent.view.report.title", locale));
      expect(home).toBe(msg("parent.view.home.title", locale));
      expect(nav, `${locale}: навигация по разделам`).toBe(true);
      expectTranslated(report, ru.report!, locale);
      expectTranslated(home, ru.home!, locale);
      // Имя ребёнка — как введено
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Даниял");
      await shot(page, "parent", locale);
    }
  } finally {
    await created.guardian?.context.close();
    if (created.guardian) await deleteTestUsers([created.guardian.email]);
  }
});
