import { TIME_ZONE } from "@/i18n/config";

const dateFmt = new Intl.DateTimeFormat("ru-RU", { timeZone: TIME_ZONE, day: "numeric", month: "long" });
const dateYearFmt = new Intl.DateTimeFormat("ru-RU", { timeZone: TIME_ZONE, day: "numeric", month: "long", year: "numeric" });
const shortFmt = new Intl.DateTimeFormat("ru-RU", { timeZone: TIME_ZONE, day: "2-digit", month: "2-digit", year: "numeric" });
const timeFmt = new Intl.DateTimeFormat("ru-RU", { timeZone: TIME_ZONE, hour: "2-digit", minute: "2-digit" });

/** «8 декабря» (или «8 декабря 2025», если год не текущий). */
export function formatDate(d: Date | string, now = new Date()): string {
  const date = typeof d === "string" ? new Date(d) : d;
  return date.getFullYear() === now.getFullYear() ? dateFmt.format(date) : dateYearFmt.format(date);
}

/** «08.12.2026» */
export function formatDateShort(d: Date | string): string {
  return shortFmt.format(typeof d === "string" ? new Date(d) : d);
}

/** «11:00» по времени Казахстана. */
export function formatTime(d: Date | string): string {
  return timeFmt.format(typeof d === "string" ? new Date(d) : d);
}

/** «8 декабря, 11:00» */
export function formatDateTime(d: Date | string, now = new Date()): string {
  return `${formatDate(d, now)}, ${formatTime(d)}`;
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
