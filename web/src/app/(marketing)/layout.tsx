import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { SiteFooter } from "@/components/marketing/site-footer";
import { SiteHeader } from "@/components/marketing/site-header";
import { IntlScope } from "@/i18n/scope";
import { getAuthContext } from "@/lib/auth/context";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("marketing.meta");
  return {
    // Публичный адрес приложения = BETTER_AUTH_URL (Railway / сервер в РК); нужен для абсолютных ссылок Open Graph.
    metadataBase: new URL(process.env.BETTER_AUTH_URL || "http://localhost:3000"),
    openGraph: {
      type: "website",
      locale: "ru_KZ",
      siteName: "NUKS Digital",
      images: [{ url: "/og.png", width: 1200, height: 630, alt: t("ogAlt") }],
    },
    twitter: { card: "summary_large_image", images: ["/og.png"] },
  };
}

/** Есть ли сессия с организацией (для «В кабинет» вместо «Войти»). Ошибка базы не должна ронять лендинг. */
async function isSignedIn(): Promise<boolean> {
  try {
    return (await getAuthContext()) !== null;
  } catch {
    return false;
  }
}

/**
 * Тексты для клиентских компонентов публичных страниц: формы входа, регистрации, заявки на пилот и кнопка демо.
 * Остальное (лендинг, политика, шапка, подвал) рендерится на сервере — его тексты в браузер не уходят.
 */
const CLIENT_MESSAGES = [
  "common",
  "marketing.optional",
  "marketing.auth",
  "marketing.login",
  "marketing.register",
  "marketing.demo",
  "marketing.pilot",
];

/** Оболочка публичных страниц: шапка, контент, подвал. Кабинет (/app) и детский режим (/kid) её не используют. */
export default async function MarketingLayout({ children }: { children: React.ReactNode }) {
  const t = await getTranslations("marketing");
  const signedIn = await isSignedIn();
  return (
    <IntlScope namespaces={CLIENT_MESSAGES}>
    <div className="flex min-h-dvh flex-col">
      <a
        href="#main"
        className="sr-only z-50 rounded-xl bg-primary px-4 py-3 font-semibold text-primary-foreground focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        {t("skipLink")}
      </a>
      <SiteHeader signedIn={signedIn} />
      <main id="main" tabIndex={-1} className="flex-1 outline-none">
        {children}
      </main>
      <SiteFooter />
    </div>
    </IntlScope>
  );
}
