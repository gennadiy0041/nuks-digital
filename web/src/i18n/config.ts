export const LOCALES = ["ru", "kk", "en"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "ru";
export const LOCALE_COOKIE = "NEXT_LOCALE";
/** Казахстан с 2024 года живёт в UTC+5. */
export const TIME_ZONE = "Asia/Almaty";

/**
 * Пространства сообщений: по одному JSON на область (messages/<locale>/<ns>.json).
 * Отсутствующие в kk/en ключи берутся из ru.
 */
export const NAMESPACES = ["common", "marketing", "cabinet", "lesson", "kid", "parent", "team", "pwa", "pdf"] as const;
export type Namespace = (typeof NAMESPACES)[number];

export function isLocale(value: string | undefined | null): value is Locale {
  return !!value && (LOCALES as readonly string[]).includes(value);
}
