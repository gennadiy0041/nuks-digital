/**
 * PDF-отчёт: разбор параметров запроса, язык, имя файла и заголовок Content-Disposition.
 * Чистые функции без БД и Next — покрыты юнит-тестами (params.test.ts).
 */
import { DEFAULT_LOCALE, TIME_ZONE, isLocale, type Locale } from "@/i18n/config";
import type { ReportPeriod } from "@/lib/dal/reports";

/** parent — простым языком, без уровней и процентов; specialist — то же плюс уровни доменов и занятия. */
export const REPORT_AUDIENCES = ["parent", "specialist"] as const;
export type ReportAudience = (typeof REPORT_AUDIENCES)[number];

/** Те же периоды, что у страницы отчёта (REPORT_PERIODS в lib/dal/reports.ts) и «всё время». */
const PERIODS: Record<string, ReportPeriod> = { "14": 14, "30": 30, "90": 90, all: "all" };

export const DEFAULT_AUDIENCE: ReportAudience = "parent";
export const DEFAULT_PERIOD: ReportPeriod = 30;

export interface ReportPdfParams {
  audience: ReportAudience;
  period: ReportPeriod;
  /** Язык документа из ?lang=; null — язык интерфейса (cookie NEXT_LOCALE). */
  lang: Locale | null;
}

export type ReportPdfParamsResult =
  | { ok: true; value: ReportPdfParams }
  | { ok: false; field: "audience" | "period" | "lang" };

/**
 * Одно значение параметра: нет или пусто — null; повтор (?a=1&a=2) — ошибка, чтобы не было двусмысленности.
 */
function single(sp: URLSearchParams, name: string): { ok: true; value: string | null } | { ok: false } {
  const all = sp.getAll(name);
  if (all.length > 1) return { ok: false };
  const v = (all[0] ?? "").trim().toLowerCase();
  return { ok: true, value: v === "" ? null : v };
}

/** ?audience=parent|specialist&period=14|30|90|all&lang=ru|kk|en. Без параметра — значение по умолчанию. */
export function parseReportPdfParams(sp: URLSearchParams): ReportPdfParamsResult {
  const audience = single(sp, "audience");
  if (!audience.ok || (audience.value !== null && !(REPORT_AUDIENCES as readonly string[]).includes(audience.value))) {
    return { ok: false, field: "audience" };
  }
  const period = single(sp, "period");
  if (!period.ok || (period.value !== null && !Object.hasOwn(PERIODS, period.value))) {
    return { ok: false, field: "period" };
  }
  const lang = single(sp, "lang");
  if (!lang.ok || (lang.value !== null && !isLocale(lang.value))) return { ok: false, field: "lang" };

  return {
    ok: true,
    value: {
      audience: (audience.value as ReportAudience | null) ?? DEFAULT_AUDIENCE,
      period: period.value !== null ? PERIODS[period.value]! : DEFAULT_PERIOD,
      lang: (lang.value as Locale | null) ?? null,
    },
  };
}

/** Язык документа: явный ?lang=, иначе язык интерфейса из cookie, иначе русский. */
export function resolvePdfLocale(lang: Locale | null, cookieValue: string | null | undefined): Locale {
  if (lang) return lang;
  return isLocale(cookieValue) ? cookieValue : DEFAULT_LOCALE;
}

/** id ребёнка (cuid) — до запроса в БД отсекаем мусор. */
export function isValidChildId(id: string): boolean {
  return /^[A-Za-z0-9_-]{1,64}$/.test(id);
}

/**
 * Ссылка на PDF для страниц кабинета (специалиста и родителя). lang — язык интерфейса страницы: документ будет на нём,
 * даже если файл откроют по ссылке в другом браузере (без cookie языка).
 */
export function reportPdfHref(childId: string, audience: ReportAudience, period: ReportPeriod, lang?: Locale | null): string {
  const q = new URLSearchParams({ audience, period: String(period) });
  if (lang && isLocale(lang)) q.set("lang", lang);
  return `/api/reports/${encodeURIComponent(childId)}?${q.toString()}`;
}

/* ───────────────────────── имя файла ───────────────────────── */

const isoDayFmt = new Intl.DateTimeFormat("en-CA", {
  timeZone: TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** «2026-12-08» — дата по Казахстану (а не UTC: отчёт, скачанный в 02:00 по Алматы, не получит вчерашнюю дату). */
export function kzIsoDate(d: Date): string {
  const parts = isoDayFmt.formatToParts(d);
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

/**
 * Часть имени файла: без символов, недопустимых в Windows, macOS и Linux, без управляющих и bidi-символов
 * (иначе «Амир\u202Efdp.exe» показался бы как другое имя), без точек по краям. Длина — по символам, а не по UTF-16.
 */
export function cleanFileNamePart(value: string, max = 60): string {
  const cleaned = value
    .normalize("NFC")
    .replace(/[\\/:*?"<>|\u0000-\u001f\u007f-\u009f\u200e\u200f\u202a-\u202e\u2066-\u2069]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^[.\s]+|[.\s]+$/g, "");
  return Array.from(cleaned).slice(0, max).join("").trim();
}

/** «NUKS Digital — Амир — 2026-12-08.pdf» */
export function reportFileName(childName: string, date: Date): string {
  const name = cleanFileNamePart(childName);
  const day = kzIsoDate(date);
  return name ? `NUKS Digital — ${name} — ${day}.pdf` : `NUKS Digital — ${day}.pdf`;
}

/** Транслитерация русских и казахских букв — для ASCII-имени старых клиентов (filename="…"). */
const TRANSLIT: Record<string, string> = {
  а: "a", б: "b", в: "v", г: "g", д: "d", е: "e", ё: "e", ж: "zh", з: "z", и: "i", й: "y", к: "k", л: "l",
  м: "m", н: "n", о: "o", п: "p", р: "r", с: "s", т: "t", у: "u", ф: "f", х: "kh", ц: "ts", ч: "ch", ш: "sh",
  щ: "shch", ъ: "", ы: "y", ь: "", э: "e", ю: "yu", я: "ya",
  ә: "a", ғ: "g", қ: "q", ң: "n", ө: "o", ұ: "u", ү: "u", һ: "h", і: "i",
  "—": "-", "–": "-", "«": "", "»": "", "„": "", "“": "", "”": "", "№": "No",
};

/** ASCII-вариант имени файла: транслитерация, остальное не-ASCII и кавычки убираются. */
export function asciiFileName(fileName: string): string {
  const out = Array.from(fileName.normalize("NFC"))
    .map((ch) => {
      const lower = ch.toLowerCase();
      const tr = TRANSLIT[lower];
      if (tr === undefined) return ch;
      return ch !== lower && tr.length > 0 ? tr.charAt(0).toUpperCase() + tr.slice(1) : tr;
    })
    .join("")
    .replace(/[^\x20-\x7e]/g, "")
    .replace(/["\\]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return out || "report.pdf";
}

/** RFC 5987 / RFC 8187: percent-encoding UTF-8; символы ' ( ) * тоже кодируются (их нет среди attr-char). */
export function encodeRfc5987(value: string): string {
  return encodeURIComponent(value).replace(
    /['()*]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase().padStart(2, "0")}`,
  );
}

/** Content-Disposition: attachment с ASCII-именем для старых клиентов и UTF-8-именем (filename*) для остальных. */
export function contentDisposition(fileName: string): string {
  return `attachment; filename="${asciiFileName(fileName)}"; filename*=UTF-8''${encodeRfc5987(fileName)}`;
}
