import { describe, expect, it } from "vitest";
import { formatScore, formatWhen, quote, relativeDay } from "./when";

// 8 декабря 2026, 16:00 по Казахстану (UTC+5)
const NOW = new Date("2026-12-08T11:00:00Z");
const t = (key: string, values?: Record<string, string>) => `${key}${values?.time ? `|${values.time}` : ""}`;

describe("relativeDay", () => {
  it("считает дни по времени Казахстана, а не UTC", () => {
    expect(relativeDay(new Date("2026-12-07T19:30:00Z"), NOW)).toBe("today"); // 8 дек., 00:30 в Алматы
    expect(relativeDay(new Date("2026-12-07T18:30:00Z"), NOW)).toBe("yesterday");
    expect(relativeDay(new Date("2026-12-09T05:00:00Z"), NOW)).toBe("tomorrow");
    expect(relativeDay(new Date("2026-12-05T05:00:00Z"), NOW)).toBeNull();
  });
});

describe("formatWhen", () => {
  const d = new Date("2026-12-05T05:00:00Z"); // 5 декабря, 10:00

  it("по умолчанию — русский, как раньше", () => {
    expect(formatWhen(d, NOW, t)).toBe("5 декабря, 10:00");
  });

  it("дата на языке интерфейса", () => {
    expect(formatWhen(d, NOW, t, { locale: "kk" })).toBe("5 желтоқсан, 10:00");
    expect(formatWhen(d, NOW, t, { locale: "en" })).toBe("5 December, 10:00");
  });

  it("сегодня/вчера — из переводов, время в поясе Казахстана", () => {
    expect(formatWhen(new Date("2026-12-08T06:00:00Z"), NOW, t, { locale: "en" })).toBe("when.todayAt|11:00");
    expect(formatWhen(new Date("2026-12-07T06:00:00Z"), NOW, t, { withTime: false })).toBe("when.yesterday");
  });

  it("другой год — с годом", () => {
    expect(formatWhen(new Date("2025-11-03T05:00:00Z"), NOW, t, { locale: "en", withTime: false })).toBe("3 November 2025");
  });
});

describe("formatScore", () => {
  it("один знак после запятой, разделитель по языку", () => {
    expect(formatScore(2.14)).toBe("2,1");
    expect(formatScore(2, "kk")).toBe("2,0");
    expect(formatScore(2.16, "en")).toBe("2.2");
  });
});

describe("quote", () => {
  it("ёлочки для ru и kk, английские кавычки для en", () => {
    expect(quote("Внимание")).toBe("«Внимание»");
    expect(quote("Зейін", "kk")).toBe("«Зейін»");
    expect(quote("Attention", "en")).toBe("“Attention”");
  });
});
