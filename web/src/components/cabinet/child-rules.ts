/**
 * Общие правила профиля ребёнка для форм (клиент) и DAL (сервер).
 * Минимум данных: имя или псевдоним, год и месяц рождения, цели, ограничения без диагнозов.
 */
import type { ConstraintKey, GoalKey } from "@nuks/engine";

export const NAME_MAX = 60;
export const NOTE_MAX = 500;
export const GUARDIAN_MIN = 2;
export const GUARDIAN_MAX = 120;
/** Возраст детей в системе: от 3 до 11 лет включительно (3 г. 0 мес. — 11 л. 11 мес.). */
export const AGE_MIN_YEARS = 3;
export const AGE_MAX_YEARS = 11;

export const GOAL_KEYS: readonly GoalKey[] = ["attention", "school", "coord", "selfreg", "hand"];
export const CONSTRAINT_KEYS: readonly ConstraintKey[] = ["vestibular", "physical", "fatigue", "sound"];

/** Год и месяц «сейчас» по Казахстану (UTC+5) — считается на сервере и передаётся в формы. */
export function kzYearMonth(now: Date): { year: number; month: number } {
  const local = new Date(now.getTime() + 5 * 60 * 60 * 1000);
  return { year: local.getUTCFullYear(), month: local.getUTCMonth() + 1 };
}

/** Полных месяцев жизни на дату (год, месяц). */
export function ageInMonths(birthYear: number, birthMonth: number, today: { year: number; month: number }): number {
  return (today.year - birthYear) * 12 + (today.month - birthMonth);
}

export function isAllowedAge(birthYear: number, birthMonth: number, today: { year: number; month: number }): boolean {
  const months = ageInMonths(birthYear, birthMonth, today);
  return months >= AGE_MIN_YEARS * 12 && months <= AGE_MAX_YEARS * 12 + 11;
}

/** Годы рождения для выбора: дети 3–11 лет (по убыванию — младшие сверху). */
export function birthYearOptions(today: { year: number; month: number }): number[] {
  const out: number[] = [];
  for (let y = today.year - AGE_MIN_YEARS; y >= today.year - AGE_MAX_YEARS - 1; y--) {
    // Год подходит, если хотя бы один месяц даёт допустимый возраст.
    for (let m = 1; m <= 12; m++) {
      if (isAllowedAge(y, m, today)) {
        out.push(y);
        break;
      }
    }
  }
  return out;
}

/** Возраст в годах и месяцах без new Date() в рендере (для клиента — по году и месяцу «сегодня» с сервера). */
export function ageParts(birthYear: number, birthMonth: number, today: { year: number; month: number }) {
  const months = Math.max(0, ageInMonths(birthYear, birthMonth, today));
  return { years: Math.floor(months / 12), months: months % 12 };
}

/** Уникальные значения в порядке справочника (для целей, ограничений и исключённых упражнений). */
export function orderedUnique<T extends string>(values: readonly string[], order: readonly T[]): T[] {
  const set = new Set(values);
  return order.filter((v) => set.has(v));
}

/** Подтверждение удаления данных именем ребёнка: без учёта регистра, лишних пробелов и «ё»/«е». */
export function sameChildName(typed: string, displayName: string): boolean {
  const norm = (s: string) => s.trim().replace(/\s+/g, " ").toLocaleLowerCase("ru").replace(/ё/g, "е");
  const a = norm(typed);
  return a !== "" && a === norm(displayName);
}
