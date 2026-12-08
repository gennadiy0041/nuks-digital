import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** Возраст «7 лет», «5 лет 11 мес.» для интерфейса специалиста. */
export function formatAge(birthYear: number, birthMonth: number, now = new Date()): string {
  let months = (now.getFullYear() - birthYear) * 12 + (now.getMonth() + 1 - birthMonth);
  if (months < 0) months = 0;
  const y = Math.floor(months / 12);
  const m = months % 12;
  const yWord = pluralRu(y, "год", "года", "лет");
  return m === 0 ? `${y} ${yWord}` : `${y} ${yWord} ${m} мес.`;
}

export function pluralRu(n: number, one: string, few: string, many: string): string {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return one;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
  return many;
}
