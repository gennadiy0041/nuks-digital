import { expect, type APIRequestContext, type BrowserContext, type Page } from "@playwright/test";

export const PASSWORD = "demo-password-2026";

/** Вход через API Better Auth (без UI): cookie сессии попадает в контекст браузера. */
export async function signIn(target: BrowserContext | Page, email: string) {
  const request: APIRequestContext = "request" in target ? target.request : (target as BrowserContext).request;
  const res = await request.post("/api/auth/sign-in/email", {
    data: { email, password: PASSWORD },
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
