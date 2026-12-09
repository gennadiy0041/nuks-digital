/**
 * Манифест устанавливаемого экрана ребёнка на языке интерфейса: public/kid.webmanifest (ru),
 * public/kid.kk.webmanifest, public/kid.en.webmanifest. Браузер запрашивает манифест без cookie, поэтому файл
 * выбирает сервер по языку запроса страницы (app/kid/layout.tsx). У всех трёх один id "/kid" — это одно приложение;
 * name и short_name совпадают с pwa.kidApp из messages/<locale>/pwa.json (на них ссылаются подсказки по установке).
 */
export const KID_MANIFEST_LOCALES = ["ru", "kk", "en"] as const;

export function kidManifestPath(locale: string | null | undefined): string {
  return locale === "kk" || locale === "en" ? `/kid.${locale}.webmanifest` : "/kid.webmanifest";
}
