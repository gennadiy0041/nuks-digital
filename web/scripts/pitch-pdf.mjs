// PDF презентации: печатает страницу /pitch (1 слайд = 1 страница 1280×720) и, по желанию, снимает слайды в PNG.
//   node scripts/pitch-pdf.mjs <base-url> <out.pdf> [shots-dir] [phone-shots-dir]
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "@playwright/test";

const BASE = (process.argv[2] ?? "http://localhost:3000").replace(/\/$/, "");
const OUT = process.argv[3] ?? "public/pitch.pdf";
const SHOTS = process.argv[4];
const PHONE = process.argv[5];

const browser = await chromium.launch({ channel: "msedge", headless: true });

async function ready(page) {
  await page.goto(`${BASE}/pitch`, { waitUntil: "networkidle" });
  // На next dev в углу висит значок Next.js (nextjs-portal) — в PDF и скриншотах он не нужен.
  await page.addStyleTag({ content: "nextjs-portal { display: none !important; }" });
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(async () => {
    await Promise.all(
      [...document.images].map((img) => (img.complete ? null : new Promise((r) => img.addEventListener("load", r, { once: true })))),
    );
  });
  await page.waitForTimeout(600);
}

// Экран: слайды по 1280 px (окно 1312×816 → ширина слайда ровно 1280)
{
  const page = await browser.newPage({ viewport: { width: 1312, height: 816 }, deviceScaleFactor: 1 });
  await ready(page);
  if (SHOTS) {
    mkdirSync(SHOTS, { recursive: true });
    const slides = page.locator("section.slide");
    const count = await slides.count();
    for (let i = 0; i < count; i++) await slides.nth(i).screenshot({ path: join(SHOTS, `slide-${i + 1}.png`) });
    console.log(`slides: ${count}`);
  }
  // Переполнение: содержимое слайда не должно вылезать за 16:9
  const overflow = await page.evaluate(() =>
    [...document.querySelectorAll("section.slide")].map((s, i) => {
      const box = s.getBoundingClientRect();
      let maxBottom = 0;
      s.querySelectorAll(".slide-in *").forEach((el) => {
        const r = el.getBoundingClientRect();
        if (r.height > 0) maxBottom = Math.max(maxBottom, r.bottom - box.top);
      });
      return { slide: i + 1, height: Math.round(box.height), content: Math.round(maxBottom) };
    }),
  );
  for (const o of overflow) if (o.content > o.height + 1) console.log(`OVERFLOW slide ${o.slide}: ${o.content} > ${o.height}`);
  await page.close();
}

// Телефон: страница читается в столбик
if (PHONE) {
  mkdirSync(PHONE, { recursive: true });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await ready(page);
  const ox = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  console.log(`phone horizontal overflow: ${ox}px`);
  const slides = page.locator("section.slide");
  const count = await slides.count();
  for (let i = 0; i < count; i++) await slides.nth(i).screenshot({ path: join(PHONE, `phone-slide-${i + 1}.png`) });
  await page.close();
}

// PDF
{
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await ready(page);
  await page.emulateMedia({ media: "print" });
  await page.pdf({ path: OUT, width: "1280px", height: "720px", printBackground: true, preferCSSPageSize: true });
  console.log(`pdf: ${OUT}`);
  await page.close();
}

await browser.close();
