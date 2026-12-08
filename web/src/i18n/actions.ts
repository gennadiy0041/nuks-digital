"use server";

import { cookies } from "next/headers";
import { LOCALE_COOKIE, isLocale } from "./config";

/** Год в секундах: выбранный язык интерфейса помним долго (техническая cookie, см. /privacy → «Cookie»). */
const ONE_YEAR = 60 * 60 * 24 * 365;

/**
 * Язык интерфейса без префикса в адресе: next-intl читает cookie NEXT_LOCALE в src/i18n/request.ts.
 * Значение приходит из браузера, поэтому проверяем его по LOCALES; неизвестный язык игнорируем.
 * После вызова клиент делает router.refresh() — страница перерисовывается на новом языке.
 */
export async function setLocale(locale: string): Promise<{ ok: boolean }> {
  if (typeof locale !== "string" || !isLocale(locale)) return { ok: false };
  (await cookies()).set(LOCALE_COOKIE, locale, {
    maxAge: ONE_YEAR,
    path: "/",
    sameSite: "lax",
    httpOnly: true,
  });
  return { ok: true };
}
