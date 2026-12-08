import { DEFAULT_LOCALE, TIME_ZONE, isLocale, type Locale } from "@/i18n/config";

/**
 * Даты, время, числа и возраст на языке интерфейса (ru, kk, en), всегда по времени Казахстана.
 * Серверный компонент: `const locale = await getAppLocale()` (src/i18n/locale.ts); клиентский: `useLocale()`.
 * Второй аргумент formatDate / formatDateTime — «сейчас» (Date) или параметры `{ locale, now }`.
 */

/** Тег Intl: казахский — kk-KZ («8 желтоқсан»), английский — британский порядок («8 December»). */
const INTL_TAG: Record<Locale, string> = { ru: "ru-RU", kk: "kk-KZ", en: "en-GB" };

export function intlTag(locale: string | undefined | null): string {
  return INTL_TAG[isLocale(locale) ? locale : DEFAULT_LOCALE];
}

const DATE_OPTIONS = {
  date: { day: "numeric", month: "long" },
  dateYear: { day: "numeric", month: "long", year: "numeric" },
  short: { day: "2-digit", month: "2-digit", year: "numeric" },
  time: { hour: "2-digit", minute: "2-digit" },
} as const satisfies Record<string, Intl.DateTimeFormatOptions>;

const cache = new Map<string, Intl.DateTimeFormat>();

/**
 * Кэшируемый Intl.DateTimeFormat в поясе Казахстана. Для своих вариантов (день недели, «8 дек.» на осях графиков):
 * `dateFormatter(locale, { weekday: "long", day: "numeric", month: "long" })`.
 */
export function dateFormatter(locale: string | undefined | null, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const tag = intlTag(locale);
  const key = `${tag}|${JSON.stringify(options)}`;
  let f = cache.get(key);
  if (!f) {
    f = new Intl.DateTimeFormat(tag, { timeZone: TIME_ZONE, ...options });
    cache.set(key, f);
  }
  return f;
}

export interface FormatOptions {
  locale?: Locale | string;
  now?: Date;
}

function toDate(d: Date | string): Date {
  return typeof d === "string" ? new Date(d) : d;
}

function readOptions(arg: Date | FormatOptions | undefined): { locale: string; now: Date } {
  if (arg instanceof Date) return { locale: DEFAULT_LOCALE, now: arg };
  return { locale: arg?.locale ?? DEFAULT_LOCALE, now: arg?.now ?? new Date() };
}

/** «8 декабря» / «8 желтоқсан» / «8 December» (с годом, если он не текущий). */
export function formatDate(d: Date | string, arg?: Date | FormatOptions): string {
  const { locale, now } = readOptions(arg);
  const date = toDate(d);
  const sameYear = date.getFullYear() === now.getFullYear();
  return dateFormatter(locale, sameYear ? DATE_OPTIONS.date : DATE_OPTIONS.dateYear).format(date);
}

/** «08.12.2026» (en — «08/12/2026»). */
export function formatDateShort(d: Date | string, locale: Locale | string = DEFAULT_LOCALE): string {
  return dateFormatter(locale, DATE_OPTIONS.short).format(toDate(d));
}

/** «11:00» по времени Казахстана. */
export function formatTime(d: Date | string, locale: Locale | string = DEFAULT_LOCALE): string {
  return dateFormatter(locale, DATE_OPTIONS.time).format(toDate(d));
}

/** «8 декабря, 11:00» */
export function formatDateTime(d: Date | string, arg?: Date | FormatOptions): string {
  const { locale } = readOptions(arg);
  return `${formatDate(d, arg)}, ${formatTime(d, locale)}`;
}

/** Целые числа и суммы: «19 900» (en — «19,900»). */
export function formatNumber(n: number, locale: Locale | string = DEFAULT_LOCALE, options?: Intl.NumberFormatOptions): string {
  return new Intl.NumberFormat(intlTag(locale), options).format(n);
}

/** Полных месяцев с даты рождения (год и месяц, без дня). */
export function ageInMonths(birthYear: number, birthMonth: number, now = new Date()): number {
  const months = (now.getFullYear() - birthYear) * 12 + (now.getMonth() + 1 - birthMonth);
  return Math.max(0, months);
}

function pluralRuWord(n: number, one: string, few: string, many: string): string {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return one;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
  return many;
}

/** Возраст: «7 лет 9 мес.» / «7 жас 9 ай» / «7 yrs 9 mo» («7 лет», если месяцев 0). */
export function formatAgeText(birthYear: number, birthMonth: number, now = new Date(), locale: Locale | string = DEFAULT_LOCALE): string {
  const months = ageInMonths(birthYear, birthMonth, now);
  const y = Math.floor(months / 12);
  const m = months % 12;
  if (locale === "kk") return m === 0 ? `${y} жас` : `${y} жас ${m} ай`;
  if (locale === "en") {
    const years = `${y} ${y === 1 ? "yr" : "yrs"}`;
    return m === 0 ? years : `${years} ${m} mo`;
  }
  const yWord = pluralRuWord(y, "год", "года", "лет");
  return m === 0 ? `${y} ${yWord}` : `${y} ${yWord} ${m} мес.`;
}

/** Начало и конец текущих суток по Казахстану (UTC+5) — для «занятий на сегодня». */
export function kzDayBounds(now = new Date()): { start: Date; end: Date } {
  const offset = 5 * 60 * 60 * 1000;
  const local = new Date(now.getTime() + offset);
  const startLocal = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate());
  return { start: new Date(startLocal - offset), end: new Date(startLocal - offset + 24 * 60 * 60 * 1000) };
}

/** Сколько часов осталось до удаления демо-песочницы. */
export function hoursUntil(date: Date | null | undefined, now = new Date()): number | null {
  if (!date) return null;
  return Math.max(0, Math.round((date.getTime() - now.getTime()) / 3_600_000));
}

/**
 * Проценты для специалиста: 0.734 → «73%». Без пробела — как в шаблонах объяснений AI-модуля (NUKS_SPEC §6.3–§6.4:
 * «прогноз самостоятельного выполнения P%», «результат X% при прогнозе P%»), которые стоят рядом на тех же экранах.
 * Родителю проценты не показываем.
 */
export function formatPercent(x: number): string {
  return `${Math.round(x * 100)}%`;
}
