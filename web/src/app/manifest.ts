import type { MetadataRoute } from "next";
import { createTranslator } from "next-intl";
import { DEFAULT_LOCALE } from "@/i18n/config";
import pwa from "../../messages/ru/pwa.json";

/**
 * Манифест кабинета: устанавливаемое приложение «NUKS Digital» (start_url /app).
 * Экран ребёнка ставится отдельным приложением со своим манифестом — public/kid.webmanifest
 * (подключён в app/kid/layout.tsx), поэтому на одном планшете у них разные значки и названия.
 * Браузер запрашивает манифест без cookie, так что язык — по умолчанию (ru); от запроса ничего не зависит,
 * и файл собирается статически.
 */
export default function manifest(): MetadataRoute.Manifest {
  const t = createTranslator({ locale: DEFAULT_LOCALE, messages: { pwa }, namespace: "pwa.manifest" });
  return {
    id: "/app",
    name: t("name"),
    short_name: t("shortName"),
    description: t("description"),
    lang: DEFAULT_LOCALE,
    dir: "ltr",
    start_url: "/app",
    scope: "/",
    display: "standalone",
    orientation: "any",
    theme_color: "#f6d9bc",
    background_color: "#fbf6ef",
    categories: ["education", "productivity"],
    icons: [
      { src: "/icons/app-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/app-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/app-maskable-192.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
      { src: "/icons/app-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: t("shortcutChildren"), url: "/app/children" },
      { name: t("shortcutKid"), description: t("shortcutKidDescription"), url: "/kid" },
    ],
  };
}
