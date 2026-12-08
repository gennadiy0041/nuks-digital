import Link from "next/link";
import { useTranslations } from "next-intl";
import { Compass, Info } from "lucide-react";

/**
 * Баннер демо-песочницы (§6 «Демо: данные вымышленные»): вымышленные дети, демонстрационные упражнения, дисклеймер,
 * удаление через сутки и ссылка на тур. Отдельный ориентир (aside) — его находят и при переходе по ориентирам.
 * Ссылка на тур обтекается текстом справа: на телефоне она не ложится поверх текста и не занимает отдельную строку.
 * С sm только верхний отрицательный отступ (подпись ссылки — на уровне первой строки): нижний край ссылки остаётся
 * в её «поле обтекания», и вторая строка текста тоже обходит ссылку, а не проходит под её нижней частью.
 */
export function DemoBanner({ hoursLeft }: { hoursLeft?: number | null }) {
  const t = useTranslations("common");
  const hours = hoursLeft ?? null;
  return (
    <aside aria-label={t("demoBannerLabel")} className="border-b border-warning/25 bg-warning-soft text-warning">
      <div className="mx-auto flow-root max-w-7xl px-4 py-2 text-sm leading-5 font-medium">
        <Link
          href="/app?tour=1"
          className="float-right ml-3 inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2 font-semibold underline-offset-4 hover:underline sm:-mt-2"
        >
          <Compass className="size-4" aria-hidden />
          {t("demoBannerTour")}
        </Link>
        <p className="sm:py-0.5">
          <Info className="mr-2 inline-block size-4 align-[-3px]" aria-hidden />
          <span className="sm:hidden">{t("demoBanner")}</span>
          <span className="hidden sm:inline">{t("demoBannerFull")}</span>
          {hours !== null && <> {t("demoBannerExpires", { hours })}</>}
        </p>
      </div>
    </aside>
  );
}
