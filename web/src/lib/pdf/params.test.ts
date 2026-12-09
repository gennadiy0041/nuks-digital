import { describe, expect, it } from "vitest";
import {
  asciiFileName,
  cleanFileNamePart,
  contentDisposition,
  encodeRfc5987,
  isValidChildId,
  kzIsoDate,
  parseReportPdfParams,
  reportFileName,
  reportPdfHref,
  resolvePdfLocale,
} from "./params";

const parse = (query: string) => parseReportPdfParams(new URLSearchParams(query));

describe("parseReportPdfParams", () => {
  it("по умолчанию — версия для родителя за 30 дней, язык интерфейса", () => {
    expect(parse("")).toEqual({ ok: true, value: { audience: "parent", period: 30, lang: null } });
  });

  it("принимает все аудитории и периоды", () => {
    expect(parse("audience=specialist&period=14")).toEqual({
      ok: true,
      value: { audience: "specialist", period: 14, lang: null },
    });
    expect(parse("audience=parent&period=90")).toMatchObject({ ok: true, value: { period: 90 } });
    expect(parse("period=all")).toMatchObject({ ok: true, value: { period: "all" } });
    expect(parse("period=30&lang=kk")).toMatchObject({ ok: true, value: { period: 30, lang: "kk" } });
  });

  it("пустое значение — как отсутствующее; регистр и пробелы не важны", () => {
    expect(parse("audience=&period=")).toEqual({ ok: true, value: { audience: "parent", period: 30, lang: null } });
    expect(parse("audience=%20Specialist%20&period=ALL")).toMatchObject({
      ok: true,
      value: { audience: "specialist", period: "all" },
    });
  });

  it("неизвестные значения — ошибка с именем параметра", () => {
    expect(parse("audience=admin")).toEqual({ ok: false, field: "audience" });
    expect(parse("period=7")).toEqual({ ok: false, field: "period" });
    expect(parse("period=030")).toEqual({ ok: false, field: "period" });
    expect(parse("period=-30")).toEqual({ ok: false, field: "period" });
    expect(parse("period=toString")).toEqual({ ok: false, field: "period" });
    expect(parse("period=__proto__")).toEqual({ ok: false, field: "period" });
    expect(parse("lang=de")).toEqual({ ok: false, field: "lang" });
  });

  it("повтор параметра — ошибка, а не «первое значение»", () => {
    expect(parse("audience=parent&audience=specialist")).toEqual({ ok: false, field: "audience" });
    expect(parse("period=14&period=14")).toEqual({ ok: false, field: "period" });
  });
});

describe("resolvePdfLocale", () => {
  it("явный ?lang= важнее cookie; иначе cookie; иначе русский", () => {
    expect(resolvePdfLocale("kk", "en")).toBe("kk");
    expect(resolvePdfLocale(null, "en")).toBe("en");
    expect(resolvePdfLocale(null, "de")).toBe("ru");
    expect(resolvePdfLocale(null, undefined)).toBe("ru");
  });
});

describe("isValidChildId / reportPdfHref", () => {
  it("cuid проходит, мусор — нет", () => {
    expect(isValidChildId("cmabc123xyz0000def456ghi")).toBe(true);
    expect(isValidChildId("")).toBe(false);
    expect(isValidChildId("../etc/passwd")).toBe(false);
    expect(isValidChildId("a".repeat(65))).toBe(false);
  });

  it("ссылка на PDF с параметрами", () => {
    expect(reportPdfHref("ck1", "parent", 30)).toBe("/api/reports/ck1?audience=parent&period=30");
    expect(reportPdfHref("ck 1", "specialist", "all")).toBe("/api/reports/ck%201?audience=specialist&period=all");
    expect(reportPdfHref("ck1", "parent", 90, "kk")).toBe("/api/reports/ck1?audience=parent&period=90&lang=kk");
    expect(reportPdfHref("ck1", "specialist", 14, "en")).toBe("/api/reports/ck1?audience=specialist&period=14&lang=en");
    expect(reportPdfHref("ck1", "parent", 30, null)).toBe("/api/reports/ck1?audience=parent&period=30");
  });
});

describe("kzIsoDate", () => {
  it("дата по Казахстану (UTC+5), а не по UTC", () => {
    expect(kzIsoDate(new Date("2026-12-08T10:00:00Z"))).toBe("2026-12-08");
    // 20:30 UTC 8 декабря — уже 01:30 9 декабря в Алматы
    expect(kzIsoDate(new Date("2026-12-08T20:30:00Z"))).toBe("2026-12-09");
    expect(kzIsoDate(new Date("2026-01-01T18:59:00Z"))).toBe("2026-01-01");
  });
});

describe("имя файла", () => {
  const day = new Date("2026-12-08T10:00:00Z");

  it("«NUKS Digital — <имя> — <YYYY-MM-DD>.pdf»", () => {
    expect(reportFileName("Амир", day)).toBe("NUKS Digital — Амир — 2026-12-08.pdf");
    expect(reportFileName("Әлихан Ғалымұлы", day)).toBe("NUKS Digital — Әлихан Ғалымұлы — 2026-12-08.pdf");
  });

  it("убирает символы, недопустимые в именах файлов, управляющие и bidi-символы", () => {
    expect(cleanFileNamePart('Амир/К.\\ "мл" <1>|?*:')).toBe("Амир К. мл 1");
    expect(cleanFileNamePart("Амир\r\nX")).toBe("Амир X");
    expect(cleanFileNamePart("Амир‮fdp.exe")).toBe("Амир fdp.exe");
    expect(cleanFileNamePart("  ..Амир..  ")).toBe("Амир");
    expect(reportFileName("///", day)).toBe("NUKS Digital — 2026-12-08.pdf");
  });

  it("обрезает длинное имя по символам, не разрывая суррогатные пары", () => {
    const name = "😀".repeat(70);
    const part = cleanFileNamePart(name);
    expect(Array.from(part)).toHaveLength(60);
    expect(part.endsWith("😀")).toBe(true);
  });

  it("ASCII-вариант: транслитерация русских и казахских букв", () => {
    expect(asciiFileName("NUKS Digital — Амир — 2026-12-08.pdf")).toBe("NUKS Digital - Amir - 2026-12-08.pdf");
    expect(asciiFileName("Әлихан Ғалымұлы Щука Жанар Ёлка Үміт Қуаныш")).toBe(
      "Alikhan Galymuly Shchuka Zhanar Elka Umit Quanysh",
    );
    expect(asciiFileName('«Ромашка» "№1"')).toBe("Romashka No1");
    expect(asciiFileName("测试")).toBe("report.pdf");
  });
});

describe("Content-Disposition (RFC 5987/8187)", () => {
  it("кодирует UTF-8 и символы вне attr-char", () => {
    expect(encodeRfc5987("Амир")).toBe("%D0%90%D0%BC%D0%B8%D1%80");
    expect(encodeRfc5987("a'b(c)*d e!~")).toBe("a%27b%28c%29%2Ad%20e!~");
  });

  it("attachment с ASCII-именем и filename*", () => {
    const header = contentDisposition("NUKS Digital — Амир — 2026-12-08.pdf");
    expect(header).toBe(
      "attachment; filename=\"NUKS Digital - Amir - 2026-12-08.pdf\"; filename*=UTF-8''NUKS%20Digital%20%E2%80%94%20%D0%90%D0%BC%D0%B8%D1%80%20%E2%80%94%202026-12-08.pdf",
    );
    // заголовок — только печатаемый ASCII (иначе Headers бросит исключение)
    expect(/^[\x20-\x7e]+$/.test(header)).toBe(true);
    expect(() => new Headers({ "Content-Disposition": header })).not.toThrow();
  });

  it("filename* декодируется обратно в исходное имя", () => {
    const name = reportFileName("Ұлжан (тест) 'кавычки'", new Date("2026-12-08T10:00:00Z"));
    const header = contentDisposition(name);
    const encoded = /filename\*=UTF-8''(.+)$/.exec(header)![1]!;
    expect(decodeURIComponent(encoded)).toBe(name);
  });
});
