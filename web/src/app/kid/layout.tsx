import type { Metadata, Viewport } from "next";
import { getTranslations } from "next-intl/server";
import { KidGuards } from "@/components/kid/kid-guards";
import { RegisterServiceWorker } from "@/components/pwa/register-sw";
import { getAppLocale } from "@/i18n/locale";
import { IntlScope } from "@/i18n/scope";
import { COACHES } from "@/lib/coaches";
import { kidManifestPath } from "@/lib/kid/manifest";
import { getPwaTranslations } from "@/lib/offline/messages";
import "./kid.css";

export async function generateMetadata(): Promise<Metadata> {
  const [t, tMeta, locale] = await Promise.all([
    getPwaTranslations("kidApp"),
    getTranslations("kid.meta"),
    getAppLocale(),
  ]);
  return {
    title: tMeta("title"),
    robots: { index: false, follow: false },
    referrer: "no-referrer",
    // Экран ребёнка — отдельное устанавливаемое приложение (полный экран, старт с /kid), не кабинет.
    // Манифест браузер запрашивает без cookie — файл на языке интерфейса выбираем здесь (lib/kid/manifest.ts).
    manifest: kidManifestPath(locale),
    appleWebApp: { capable: true, title: t("name"), statusBarStyle: "black-translucent" },
    icons: { apple: "/icons/kid-apple-180.png" },
  };
}

/** Картинки всех зверушек: без связи экран ребёнка показывает их на старте, карте и станциях. */
const COACH_IMAGES = Object.values(COACHES).flatMap((c) => [c.still, c.avatar]);

export const viewport: Viewport = {
  themeColor: "#f7dcc1",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

/**
 * Детский режим: во весь экран, без навигации, ссылок наружу и аналитики.
 * Тёплый персиковый фон с войлочной фактурой, как на листе референсов.
 * Service worker (components/pwa/register-sw.tsx) кэширует экран занятия и видео зверушек: при коротком
 * обрыве связи экран продолжает работать, отметки ждут в очереди (lib/kid/outbox.ts).
 */
export default function KidLayout({ children }: { children: React.ReactNode }) {
  return (
    <IntlScope namespaces={["common", "kid"]}>
    <div className="kid-root fixed inset-0 overflow-hidden bg-kid-bg text-kid-ink">
      <div className="felt h-full w-full bg-kid-bg">
        <svg
          aria-hidden
          className="pointer-events-none absolute inset-x-0 bottom-0 h-[22%] w-full"
          viewBox="0 0 1200 200"
          preserveAspectRatio="none"
        >
          <path d="M0 120 C 220 60 420 150 640 100 S 1020 50 1200 110 L1200 200 L0 200 Z" fill="#efc9a6" opacity="0.55" />
          <path d="M0 160 C 260 120 520 190 780 150 S 1080 120 1200 150 L1200 200 L0 200 Z" fill="#e9bd95" opacity="0.45" />
        </svg>
        {children}
      </div>
      <KidGuards />
      <RegisterServiceWorker warm urls={COACH_IMAGES} />
    </div>
    </IntlScope>
  );
}
