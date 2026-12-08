import type { Metadata, Viewport } from "next";
import { Golos_Text, Unbounded } from "next/font/google";
import { getLocale, getTranslations } from "next-intl/server";
import { Toaster } from "@/components/ui/sonner";
import { IntlScope } from "@/i18n/scope";
import "./globals.css";

// next/font скачивает шрифты при сборке и раздаёт их с нашего домена: на клиенте нет запросов к Google.
// `subsets` — только то, что ПРЕДЗАГРУЖАЕТСЯ (Link: rel=preload) на каждой странице. Остальные наборы символов остаются
// в CSS с unicode-range и грузятся по требованию: cyrillic-ext — для казахского текста, латиница Unbounded — для
// латинских букв и цифр в заголовках. Golos (основной текст): латиница нужна на любой странице — в ней пробел,
// цифры и знаки препинания. Unbounded (заголовки): кириллица.
const golos = Golos_Text({
  subsets: ["latin", "cyrillic"],
  variable: "--font-golos",
  display: "swap",
});
const unbounded = Unbounded({
  subsets: ["cyrillic"],
  variable: "--font-unbounded",
  display: "swap",
});

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("common");
  return {
    title: { default: t("meta.title"), template: `%s · ${t("appName")}` },
    description: t("meta.description"),
    applicationName: t("appName"),
    // Значок вкладки — app/favicon.ico (16–64 px, 13 КБ). PNG 256 px нужен только для «На экран Домой»:
    // как apple-touch-icon его не скачивают на каждой странице.
    icons: { apple: "/icon.png" },
  };
}

export const viewport: Viewport = {
  themeColor: "#f6d9bc",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const locale = await getLocale();
  return (
    <html lang={locale} className={`${golos.variable} ${unbounded.variable}`}>
      <body className="min-h-dvh bg-background font-sans text-foreground antialiased">
        <IntlScope namespaces={["common"]}>{children}</IntlScope>
        <Toaster position="top-center" />
      </body>
    </html>
  );
}
