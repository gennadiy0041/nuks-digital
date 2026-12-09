import { readFileSync } from "node:fs";
import { expect, type APIRequestContext, type Browser, type BrowserContext, type Locator, type Page } from "@playwright/test";

export const PASSWORD = "demo-password-2026";

/** Пароль пользователей, которых создают тесты (родители, специалисты по приглашению). */
export const TEST_USER_PASSWORD = "e2e-Pass-2026-test";

/** Вход через API Better Auth (без UI): cookie сессии попадает в контекст браузера. */
export async function signIn(target: BrowserContext | Page, email: string, password = PASSWORD) {
  const request: APIRequestContext = "request" in target ? target.request : (target as BrowserContext).request;
  const res = await request.post("/api/auth/sign-in/email", {
    data: { email, password },
    headers: { "content-type": "application/json" },
  });
  expect(res.ok(), `sign-in ${email}: ${res.status()} ${await res.text()}`).toBeTruthy();
}

/** Ссылки на профили детей со страницы списка. */
export async function childProfileUrls(page: Page): Promise<string[]> {
  await page.goto("/app/children");
  const hrefs = await page
    .locator('a[href^="/app/children/"]')
    .evaluateAll((els) => els.map((e) => e.getAttribute("href") ?? ""));
  return [...new Set(hrefs.filter((h) => /^\/app\/children\/[^/]+$/.test(h) && !h.endsWith("/new")))];
}

/** id ребёнка по имени в списке детей вошедшего специалиста. */
export async function childIdByName(page: Page, name: string): Promise<string> {
  await page.goto("/app/children");
  const link = page.getByTestId("child-card").locator("h2 a").filter({ hasText: new RegExp(`^\\s*${escapeRegExp(name)}\\s*$`) });
  await expect(link.first()).toBeVisible();
  const href = (await link.first().getAttribute("href")) ?? "";
  const id = href.match(/^\/app\/children\/([^/?#]+)$/)?.[1];
  expect(id, `child ${name}: ${href}`).toBeTruthy();
  return id!;
}

/* ───────────────────────── тестовые пользователи ───────────────────────── */

let counter = 0;

/** Уникальный адрес тестового пользователя: e2e-<вид>-<время>-<n>@example.test (их убирает e2e/db.ts). */
export function uniqueEmail(kind: string): string {
  counter += 1;
  return `e2e-${kind}-${Date.now()}-${counter}${Math.floor(Math.random() * 1000)}@example.test`;
}

/**
 * Адрес клиента для формы регистрации (X-Real-IP — его доверенно ставит прокси, lib/auth/client-ip.ts):
 * у каждого регистрирующегося контекста свой, чтобы повторные прогоны не упирались в лимит регистраций с одного адреса.
 * Диапазоны TEST-NET (RFC 5737).
 */
export function testIp(): string {
  const nets = ["192.0.2", "198.51.100", "203.0.113"];
  return `${nets[Math.floor(Math.random() * nets.length)]}.${1 + Math.floor(Math.random() * 254)}`;
}

export type Locale = "ru" | "kk" | "en";

/** Язык интерфейса: cookie NEXT_LOCALE (next-intl без префикса в адресе). */
export async function setLocale(context: BrowserContext, locale: Locale, baseURL: string) {
  await context.addCookies([{ name: "NEXT_LOCALE", value: locale, url: baseURL }]);
}

/**
 * Нажимать, пока не выполнится ожидание: на dev-сервере кнопка видна раньше, чем React навесил обработчик (гидрация),
 * и первое нажатие может пропасть. Повтор безопасен: ожидание проверяется до следующего нажатия.
 */
export async function clickUntil(target: Locator, done: () => Promise<void>, timeout = 30_000) {
  let first = true;
  await expect(async () => {
    if (!first) {
      try {
        await done();
        return;
      } catch {
        // ещё не выполнено — нажимаем снова
      }
    }
    first = false;
    if (await target.isVisible().catch(() => false)) await target.click({ timeout: 2_000 }).catch(() => {});
    await done();
  }).toPass({ timeout, intervals: [500, 1_000, 2_000] });
}

/** Флажок (нативный или Radix): отметить и дождаться, что он отмечен (с учётом гидрации). */
export async function checkBox(box: Locator) {
  await clickUntil(box, async () => expect(box).toBeChecked({ timeout: 1_500 }));
}

/* ───────────────────────── семья ───────────────────────── */

/** Специалист на вкладке «Семья» создаёт приглашение законного представителя; ссылка показывается один раз. */
export async function createParentInvite(page: Page, childId: string): Promise<string> {
  await page.goto(`/app/children/${childId}/family`);
  const link = page.getByTestId("family-invite-link");
  await clickUntil(page.getByTestId("family-invite-create"), async () => expect(link).toBeVisible({ timeout: 3_000 }));
  const url = await link.inputValue();
  expect(url).toMatch(/\/invite\/parent\/[A-Za-z0-9_-]{43}$/);
  return url;
}

export interface Guardian {
  context: BrowserContext;
  page: Page;
  email: string;
  name: string;
  childId: string;
}

/**
 * Новый законный представитель по ссылке-приглашению: отдельный контекст браузера (свой адрес клиента),
 * регистрация (имя, email, пароль, согласие с политикой) → кабинет родителя /parent/children/<id>.
 */
export async function registerGuardian(browser: Browser, inviteUrl: string, opts: { locale?: Locale; name?: string } = {}): Promise<Guardian> {
  const email = uniqueEmail("parent");
  const name = opts.name ?? "E2E Родитель";
  const context = await browser.newContext({ extraHTTPHeaders: { "x-real-ip": testIp() } });
  if (opts.locale) await setLocale(context, opts.locale, new URL(inviteUrl).origin);
  const page = await context.newPage();
  await page.goto(inviteUrl);
  await expect(page.locator("#invite-name")).toBeVisible();
  await page.locator("#invite-name").fill(name);
  await page.locator("#invite-email").fill(email);
  await page.locator("#invite-password").fill(TEST_USER_PASSWORD);
  await checkBox(page.locator("#invite-agree"));
  await page.locator('form[aria-labelledby="invite-signup-title"] button[type="submit"]').click();
  await page.waitForURL(/\/parent\/children\/[^/?#]+/, { timeout: 60_000 });
  const childId = new URL(page.url()).pathname.split("/").pop()!;
  return { context, page, email, name, childId };
}

/** Специалист приглашает, родитель регистрируется: готовый законный представитель ребёнка (для отчётов, a11y, языков). */
export async function newGuardian(browser: Browser, specialistEmail: string, childName: string, opts: { locale?: Locale } = {}) {
  const staff = await browser.newContext();
  try {
    await signIn(staff, specialistEmail);
    const page = await staff.newPage();
    const childId = await childIdByName(page, childName);
    const link = await createParentInvite(page, childId);
    const guardian = await registerGuardian(browser, link, opts);
    expect(guardian.childId).toBe(childId);
    return guardian;
  } finally {
    await staff.close();
  }
}

/* ───────────────────────── тексты интерфейса ───────────────────────── */

type Messages = Record<string, unknown>;
const messageCache = new Map<string, Messages>();

function loadNamespace(locale: Locale, ns: string): Messages {
  const key = `${locale}/${ns}`;
  let m = messageCache.get(key);
  if (!m) {
    m = JSON.parse(readFileSync(new URL(`../messages/${locale}/${ns}.json`, import.meta.url), "utf8")) as Messages;
    messageCache.set(key, m);
  }
  return m;
}

function lookup(locale: Locale, key: string): string | undefined {
  const [ns, ...path] = key.split(".");
  const value = path.reduce<unknown>((o, k) => (o && typeof o === "object" ? (o as Messages)[k] : undefined), loadNamespace(locale, ns!));
  return typeof value === "string" ? value : undefined;
}

/** Текст из messages/<locale>/<namespace>.json («parent.view.stopped.title»); kk/en без перевода — как в приложении, ru. */
export function msg(key: string, locale: Locale = "ru"): string {
  const value = lookup(locale, key) ?? lookup("ru", key);
  if (value === undefined) throw new Error(`no message ${key}`);
  return value;
}

/** Регулярка по тексту сообщения: {параметры} — любой текст, <теги> убираются. */
export function msgRe(key: string, locale: Locale = "ru"): RegExp {
  const parts = msg(key, locale)
    .replace(/<\/?[a-zA-Z]+>/g, "")
    .split(/\{[^}]+\}/)
    .map(escapeRegExp);
  return new RegExp(parts.join(".+?"));
}

export function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Есть ли в тексте кириллица (для английского интерфейса её быть не должно, кроме данных — имён детей и центров). */
export function hasCyrillic(s: string): boolean {
  return /[Ѐ-ӿ]/.test(s);
}

/** «8 декабря» по Казахстану — как formatDate в интерфейсе (ru). */
export function todayRu(now = new Date()): string {
  return new Intl.DateTimeFormat("ru-RU", { timeZone: "Asia/Almaty", day: "numeric", month: "long" }).format(now);
}
