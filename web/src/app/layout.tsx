import type { Metadata, Viewport } from "next";
import { Golos_Text, Unbounded } from "next/font/google";
import { NextIntlClientProvider } from "next-intl";
import { getLocale } from "next-intl/server";
import { Toaster } from "@/components/ui/sonner";
import "./globals.css";

// next/font скачивает шрифты при сборке и раздаёт их с нашего домена: на клиенте нет запросов к Google.
const golos = Golos_Text({
  subsets: ["latin", "cyrillic", "cyrillic-ext"],
  variable: "--font-golos",
  display: "swap",
});
const unbounded = Unbounded({
  subsets: ["latin", "cyrillic", "cyrillic-ext"],
  variable: "--font-unbounded",
  display: "swap",
});

export const metadata: Metadata = {
  title: { default: "NUKS Digital — цифровой маршрут развития", template: "%s · NUKS Digital" },
  description:
    "Платформа для дефектологов, психологов и логопедов по методике НУКС: оценка, цифровой профиль, AI-план занятия с объяснением, занятие со зверушкой-тренером и понятный отчёт родителю.",
  applicationName: "NUKS Digital",
  icons: { icon: "/icon.png" },
};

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
        <NextIntlClientProvider>{children}</NextIntlClientProvider>
        <Toaster position="top-center" />
      </body>
    </html>
  );
}
