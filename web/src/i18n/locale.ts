import "server-only";
import { getLocale } from "next-intl/server";
import { DEFAULT_LOCALE, isLocale, type Locale } from "./config";

/** Язык текущего запроса (cookie NEXT_LOCALE) для серверных компонентов: форматирование дат, тексты движка. */
export async function getAppLocale(): Promise<Locale> {
  const locale = await getLocale();
  return isLocale(locale) ? locale : DEFAULT_LOCALE;
}
