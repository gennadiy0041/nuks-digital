// Один проход главного сценария по живому сайту (Playwright + установленный Edge) со скриншотами.
//   node scripts/live-demo.mjs <out-dir> [desktop|phone] [base-url]
// Сценарий: лендинг → демо в один клик → дети → профиль → оценка → AI-план с объяснениями → занятие →
// экран ребёнка (станция, «Готово!», выход по коду) → оценки специалиста → итоги → динамика → отчёт →
// экран родителя → мини-игры /kid/play. На каждом экране: ошибки консоли, ответы 5xx, горизонтальная прокрутка.
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "@playwright/test";

const OUT = process.argv[2] ?? "live-shots";
const MODE = process.argv[3] ?? "desktop";
const BASE = (process.argv[4] ?? "https://nuks-digital.up.railway.app").replace(/\/$/, "");
mkdirSync(OUT, { recursive: true });

const phone = MODE === "phone";
const browser = await chromium.launch({ channel: "msedge", headless: true });
const context = await browser.newContext({
  baseURL: BASE,
  viewport: phone ? { width: 390, height: 844 } : { width: 1440, height: 900 },
  deviceScaleFactor: phone ? 2 : 1,
  hasTouch: phone,
  isMobile: phone,
  locale: "ru-RU",
  timezoneId: "Asia/Almaty",
});
const page = await context.newPage();
page.setDefaultTimeout(30_000);

const results = [];
const problems = [];
page.on("console", (m) => {
  if (m.type() === "error") problems.push(`console: ${m.text().slice(0, 200)} @ ${page.url()}`);
});
page.on("pageerror", (e) => problems.push(`pageerror: ${String(e).slice(0, 200)} @ ${page.url()}`));
page.on("response", (r) => {
  if (r.status() >= 500) problems.push(`HTTP ${r.status()} ${r.url()}`);
});

let n = 0;
async function shot(name, opts = {}) {
  n += 1;
  const file = join(OUT, `${String(n).padStart(2, "0")}-${MODE}-${name}.png`);
  await page.waitForTimeout(opts.settle ?? 700);
  await page.screenshot({ path: file, fullPage: !!opts.full });
  return file;
}
async function overflow() {
  return page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
}
async function step(name, fn) {
  const t0 = Date.now();
  try {
    await fn();
    const ox = await overflow().catch(() => 0);
    results.push(`PASS ${name} (${((Date.now() - t0) / 1000).toFixed(1)}s)${ox > 1 ? ` — горизонтальная прокрутка ${ox}px` : ""}`);
    return true;
  } catch (e) {
    results.push(`FAIL ${name}: ${String(e.message ?? e).split("\n")[0].slice(0, 300)}`);
    await page.screenshot({ path: join(OUT, `FAIL-${MODE}-${name.replace(/[^\w-]+/g, "_")}.png`) }).catch(() => {});
    return false;
  }
}

let childPath = "";
let lessonPath = "";

await step("лендинг открывается", async () => {
  const res = await page.goto("/");
  if (!res || res.status() !== 200) throw new Error(`status ${res?.status()}`);
  await page.locator("#hero-title").waitFor();
  await shot("landing");
});

await step("демо в один клик", async () => {
  const hero = page.getByTestId("hero-demo-start");
  if (await hero.isVisible().catch(() => false)) await hero.click();
  else {
    await page.goto("/demo");
    await page.getByTestId("demo-start").click();
  }
  await page.waitForURL(/\/app(\?|$)/, { timeout: 60_000 });
  await page.locator('[data-tour="today"]').waitFor();
  await shot("dashboard-tour", { settle: 1500 });
  // Свернуть тур, чтобы карточка не закрывала экраны
  const min = page.getByRole("button", { name: "Свернуть тур" });
  if (await min.isVisible().catch(() => false)) await min.click();
  await shot("dashboard");
});

await step("три экрана на главной демо", async () => {
  const box = page.getByTestId("demo-screens");
  if (!(await box.isVisible().catch(() => false))) throw new Error("нет блока «Три экрана» (старая версия?)");
});

await step("дети → профиль Амира", async () => {
  await page.goto("/app/children");
  await page.getByTestId("child-card").filter({ hasText: "Амир" }).first().click();
  await page.waitForURL(/\/app\/children\/[^/]+$/);
  await page.locator('[data-tour="digital-profile"]').waitFor();
  childPath = new URL(page.url()).pathname;
  await shot("profile");
});

await step("оценка 18 пунктов", async () => {
  await page.goto(`${childPath}/assessment`);
  const ids = ["MOT1", "MOT2", "MOT3", "CRS1", "CRS2", "CRS3", "FIN1", "FIN2", "FIN3", "ATT1", "ATT2", "ATT3", "MEM1", "MEM2", "MEM3", "REG1", "REG2", "REG3"];
  const vals = [2, 1, 2, 2, 3, 2, 1, 2, 2, 2, 1, 2, 3, 2, 2, 1, 2, 2];
  for (let i = 0; i < ids.length; i++) {
    await page.getByTestId(`assess-${ids[i]}-${vals[i]}`).click();
    if (i === 5) await shot("assessment");
  }
  await page.getByTestId("assessment-save").click();
  await page.waitForURL(new RegExp(`${childPath}$`));
});

await step("AI-план с объяснениями", async () => {
  await page.goto(`${childPath}/plan`);
  await page.locator('[data-tour="plan-stages"]').waitFor();
  const items = await page.getByTestId("plan-item").count();
  if (items < 3) throw new Error(`в плане ${items} упражнений`);
  await shot("plan");
  await page.locator('[data-tour="plan-excluded"]').scrollIntoViewIfNeeded();
  await shot("plan-excluded");
});

await step("начать занятие", async () => {
  await page.goto(`${childPath}/plan`);
  await page.getByTestId("plan-start-lesson").click();
  await page.waitForURL(/\/app\/lessons\/[^/]+$/);
  lessonPath = new URL(page.url()).pathname;
  const start = page.getByRole("button", { name: /Начать занятие/ });
  if (await start.isVisible().catch(() => false)) await start.click();
  await page.locator('[data-tour="lesson-current"]').waitFor();
  await shot("lesson");
});

await step("экран ребёнка: старт → станция → «Готово!» → выход по коду", async () => {
  await page.getByTestId("kid-launch-sheet").click();
  await shot("kid-launch");
  await page.getByTestId("kid-launch-open").click();
  await page.waitForURL(/\/kid\/[^/?]+/);
  await page.getByTestId("kid-start").waitFor();
  await shot("kid-start", { settle: 1200 });
  await page.getByTestId("kid-start").click();
  await page.getByTestId("kid-map").waitFor();
  await shot("kid-map");
  await page.getByTestId("kid-go").click();
  await page.getByTestId("kid-done").waitFor();
  await shot("kid-station", { settle: 2000 });
  const body = await page.locator("body").innerText();
  if (/неправильно|ошибка/i.test(body)) throw new Error("на детском экране слово «неправильно/ошибка»");
  await page.getByTestId("kid-done").click();
  await page.getByTestId("kid-cheer").waitFor();
  await shot("kid-cheer");
  await page.getByTestId("kid-map").waitFor({ state: "visible", timeout: 15_000 }).catch(() => {});
  const lock = page.getByTestId("kid-lock");
  await lock.hover();
  await page.mouse.down();
  await page.waitForTimeout(2700);
  await page.mouse.up();
  await page.getByTestId("kid-exit").waitFor();
  for (const d of "1234") await page.getByTestId(`kid-pin-key-${d}`).click();
  await page.waitForURL(new RegExp(`${lessonPath}$`));
});

await step("оценки специалиста и завершение занятия", async () => {
  await page.locator('[data-tour="lesson-current"]').waitFor();
  for (let i = 0; i < 9; i++) {
    const q = page.getByTestId("lesson-q-2");
    if (!(await q.isVisible().catch(() => false))) break;
    await q.click();
    await page.getByTestId("lesson-eng-4").click();
    if (i === 0) await shot("lesson-rated");
    const next = page.getByTestId("lesson-next");
    if (!(await next.isVisible().catch(() => false)) || !(await next.isEnabled().catch(() => false))) break;
    await next.click();
    await page.waitForTimeout(400);
  }
  await page.getByTestId("lesson-complete").click();
  await page.getByTestId("lesson-complete-confirm").click();
  await page.waitForURL(new RegExp(`${lessonPath}/summary$`), { timeout: 45_000 });
  await page.getByTestId("summary-root").waitFor();
  await shot("summary");
});

await step("динамика", async () => {
  await page.goto(`${childPath}/dynamics`);
  await page.locator('[data-tour="dynamics-chart"]').waitFor();
  await shot("dynamics", { settle: 1500 });
});

await step("отчёт родителю", async () => {
  await page.goto(`${childPath}/report`);
  const report = page.locator('[data-tour="parent-report"]');
  await report.waitFor();
  if ((await report.innerText()).includes("%")) throw new Error("в отчёте родителю есть проценты");
  await shot("report");
});

await step("экран родителя", async () => {
  await page.goto(`${childPath}/family/preview`);
  await page.getByTestId("family-preview").waitFor();
  await shot("parent", { settle: 1200 });
  await shot("parent-full", { full: true });
});

await step("мини-игры без входа", async () => {
  await page.goto("/kid/play");
  await page.getByTestId("kid-play").waitFor();
  await shot("play-menu", { settle: 1200 });
  await page.getByTestId("kid-play-fireflies").click();
  await page.getByTestId("game-start").waitFor();
  await shot("fireflies-intro", { settle: 1000 });
  await page.getByTestId("game-start").click();
  await page.waitForTimeout(2500);
  await shot("fireflies-play", { settle: 200 });
  await page.goto("/kid/play");
  await page.getByTestId("kid-play-gonogo").click();
  await page.getByTestId("game-start").waitFor();
  await shot("gonogo-intro", { settle: 1000 });
});

await browser.close();
console.log(`\n=== ${MODE} · ${BASE} ===`);
for (const r of results) console.log(r);
const uniq = [...new Set(problems)];
console.log(`\nПроблемы (${uniq.length}):`);
for (const p of uniq.slice(0, 40)) console.log(" -", p);
