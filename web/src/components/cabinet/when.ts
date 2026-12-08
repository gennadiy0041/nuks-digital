import { TIME_ZONE } from "@/i18n/config";
import { formatDate, formatTime } from "@/lib/format";

const dayKeyFmt = new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit" });
const DAY_MS = 24 * 60 * 60 * 1000;

/** «2026-12-08» — календарный день по Казахстану. */
export function kzDayKey(d: Date): string {
  return dayKeyFmt.format(d);
}

/** Сегодня / вчера / завтра относительно now (по Казахстану) или null. */
export function relativeDay(d: Date, now: Date): "today" | "yesterday" | "tomorrow" | null {
  const key = kzDayKey(d);
  if (key === kzDayKey(now)) return "today";
  if (key === kzDayKey(new Date(now.getTime() - DAY_MS))) return "yesterday";
  if (key === kzDayKey(new Date(now.getTime() + DAY_MS))) return "tomorrow";
  return null;
}

/**
 * «сегодня, 11:00», «вчера, 15:20», «5 декабря, 10:00». Слова «сегодня/вчера/завтра» — из переводов (when.*).
 * Только на сервере или с переданным now: в клиентском рендере new Date() недопустим.
 */
export function formatWhen(d: Date, now: Date, t: (key: string, values?: Record<string, string>) => string, withTime = true): string {
  const rel = relativeDay(d, now);
  const time = formatTime(d);
  if (rel) return withTime ? t(`when.${rel}At`, { time }) : t(`when.${rel}`);
  return withTime ? `${formatDate(d, now)}, ${time}` : formatDate(d, now);
}

/** Дробная оценка 0–3 по-русски: 2,1. */
export function formatScore(x: number): string {
  return x.toFixed(1).replace(".", ",");
}
