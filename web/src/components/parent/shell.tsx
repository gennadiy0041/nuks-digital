import Link from "next/link";
import { BriefcaseBusiness, Leaf, LogOut } from "lucide-react";
import { parentLogoutAction } from "@/app/parent/actions";
import { CoachImage } from "@/components/coach-image";
import { LocaleNote, LocaleSwitcher } from "@/components/locale-switcher";
import { ChildSwitcher } from "@/components/parent/child-switcher";
import { getParentT } from "@/components/parent/intl";
import { cn } from "@/lib/utils";

/**
 * Оболочка кабинета родителя и страницы приглашения: тёплая спокойная шапка (название приложения, выбор ребёнка,
 * язык, «Выйти») и подвал с оговоркой «Система не ставит диагнозов…». Телефон — в первую очередь.
 *
 * Язык — прямо в шапке (компактный select «Рус · Қаз · Eng»): родитель, который не читает по-русски, находит его
 * сразу, и он не занимает отдельную строку над содержимым. На 390 px шапка вмещает логотип, язык и «Выйти»;
 * если в ней ещё выбор ребёнка или ссылка в кабинет специалиста — на телефоне остаётся только значок-логотип.
 * Пометка «перевод черновой» (kk/en) — тонкой строкой сразу под шапкой; в ru её нет.
 */
export async function ParentHeader({
  homeHref,
  childItems = [],
  signedIn,
  staffLink = false,
}: {
  homeHref: string;
  childItems?: { id: string; name: string; coach: string }[];
  signedIn: boolean;
  /** У пользователя есть и кабинет специалиста. */
  staffLink?: boolean;
}) {
  const t = await getParentT("shell");
  const crowded = childItems.length > 1 || staffLink;
  return (
    <>
      <header className="sticky top-0 z-30 border-b border-[#ead3bd] bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/85">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-2 px-4 py-2.5 sm:px-6">
          <Link href={homeHref} className="flex min-h-11 min-w-0 items-center gap-2.5 rounded-xl pr-1" aria-label={t("home")}>
            <span className="size-9 shrink-0 overflow-hidden rounded-full bg-peach">
              <CoachImage coach="bear" variant="avatar" sizes="36px" alt="" />
            </span>
            <span className={cn("min-w-0 leading-tight", crowded && "hidden sm:block")}>
              <span className="block font-display text-base font-bold tracking-tight whitespace-nowrap">NUKS Digital</span>
              <span className={cn("hidden text-xs text-muted-foreground", crowded ? "md:block" : "min-[420px]:block")}>
                {t("tagline")}
              </span>
            </span>
          </Link>
          <div className="flex shrink-0 items-center gap-1.5">
            {childItems.length > 1 && <ChildSwitcher items={childItems} />}
            {staffLink && (
              <Link
                href="/app"
                className="inline-flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm font-medium hover:bg-secondary"
                aria-label={t("toCabinet")}
              >
                <BriefcaseBusiness className="size-5" aria-hidden />
                <span className="hidden sm:inline" aria-hidden>
                  {t("toCabinet")}
                </span>
              </Link>
            )}
            <LocaleSwitcher compact />
            {signedIn && (
              <form action={parentLogoutAction}>
                <button
                  type="submit"
                  className="inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-xl px-3 text-sm font-medium hover:bg-secondary"
                  aria-label={t("logout")}
                >
                  <LogOut className="size-5" aria-hidden />
                  <span className="hidden sm:inline" aria-hidden>
                    {t("logout")}
                  </span>
                </button>
              </form>
            )}
          </div>
        </div>
      </header>
      <LocaleNote className="mx-auto w-full max-w-3xl px-4 pt-3 sm:px-6" />
    </>
  );
}

export async function ParentFooter({ demo = false }: { demo?: boolean }) {
  const t = await getParentT("shell");
  return (
    <footer className="mt-auto border-t border-[#ead3bd] bg-peach-soft/50">
      <div className="mx-auto max-w-3xl space-y-3 px-4 py-6 text-sm sm:px-6">
        <p className="flex gap-2 leading-relaxed">
          <Leaf className="mt-0.5 size-4 shrink-0 text-olive" aria-hidden />
          {t("disclaimer")}
        </p>
        {demo && <p className="text-muted-foreground">{t("demo")}</p>}
        <p>
          <Link href="/privacy" className="inline-flex min-h-11 items-center font-medium text-primary underline-offset-4 hover:underline">
            {t("privacy")}
          </Link>
        </p>
      </div>
    </footer>
  );
}
