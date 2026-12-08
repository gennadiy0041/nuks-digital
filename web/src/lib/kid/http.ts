import "server-only";
import { getLocale } from "next-intl/server";
import type { KidLang } from "./types";

/** Ответ API детского экрана: без кэширования (состояние меняется каждую секунду). */
export function kidJson(body: unknown, status = 200): Response {
  return Response.json(body, {
    status,
    headers: { "Cache-Control": "no-store, max-age=0", "X-Robots-Tag": "noindex" },
  });
}

/** Тело запроса как JSON с ограничением размера (данные игр — несколько килобайт). */
export async function readJsonBody(request: Request, maxBytes = 16_384): Promise<unknown> {
  const text = await request.text();
  if (text.length > maxBytes) return null;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}

/** Язык текстов упражнений для детского экрана (cookie NEXT_LOCALE через next-intl). */
export async function kidLang(): Promise<KidLang> {
  try {
    const locale = await getLocale();
    return locale === "kk" || locale === "en" ? locale : "ru";
  } catch {
    return "ru";
  }
}
