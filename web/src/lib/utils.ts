import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import { formatAgeText } from "@/lib/format";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** Возраст по году и месяцу рождения на языке интерфейса (см. formatAgeText в lib/format.ts). */
export function formatAge(birthYear: number, birthMonth: number, now = new Date(), locale: string = "ru"): string {
  return formatAgeText(birthYear, birthMonth, now, locale);
}

export function pluralRu(n: number, one: string, few: string, many: string): string {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return one;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
  return many;
}
