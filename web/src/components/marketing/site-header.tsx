import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { CoachImage } from "@/components/coach-image";
import { LocaleSwitcher } from "@/components/locale-switcher";
import { HeaderActions, type HeaderLink } from "./header-actions";

/** Шапка публичных страниц: логотип, якоря лендинга, «Войти» и главная кнопка «Попробовать демо». */
export async function SiteHeader({ signedIn }: { signedIn: boolean }) {
  const t = await getTranslations("marketing.header");
  const links: HeaderLink[] = [
    { href: "/#how", label: t("links.how") },
    { href: "/#for-whom", label: t("links.forWhom") },
    { href: "/#safety", label: t("links.safety") },
    { href: "/#evidence", label: t("links.evidence") },
    { href: "/#pricing", label: t("links.pricing") },
    { href: "/#pilot", label: t("links.pilot") },
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-border/80 bg-background/95">
      <div className="relative mx-auto flex h-16 max-w-6xl items-center gap-2 px-4 sm:px-6 lg:px-8">
        <Link href="/" aria-label={t("home")} className="-ml-1 flex shrink-0 items-center gap-2 rounded-xl p-1">
          <span className="size-9 shrink-0 overflow-hidden rounded-full bg-peach">
            <CoachImage coach="bear" variant="avatar" sizes="36px" alt="" />
          </span>
          <span className="font-display text-[17px] font-bold tracking-tight">NUKS Digital</span>
        </Link>

        {/* Ссылки и переключатель языка помещаются в одну строку и на 1280 px: казахские и английские подписи длиннее русских. */}
        <nav aria-label={t("nav")} className="ml-2 hidden xl:block">
          <ul className="flex items-center">
            {links.map((l) => (
              <li key={l.href}>
                <Link
                  href={l.href}
                  className="inline-flex min-h-11 items-center rounded-xl px-2 text-sm font-medium text-foreground/80 transition-colors hover:bg-secondary hover:text-foreground"
                >
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <div className="ml-auto flex shrink-0 items-center gap-1.5 sm:gap-2">
          {/* Язык: в шапке — с планшета; на телефоне — в меню (в шапке не хватает места) и в подвале. */}
          <LocaleSwitcher compact className="hidden md:flex" />
          <HeaderActions
            signedIn={signedIn}
            links={links}
            menuExtra={<LocaleSwitcher className="mt-2 border-t border-border/80 px-3 pt-3 md:hidden" />}
            labels={{
              login: t("login"),
              cabinet: t("cabinet"),
              demo: t("demo"),
              demoShort: t("demoShort"),
              menuOpen: t("menuOpen"),
              menuClose: t("menuClose"),
              nav: t("nav"),
            }}
          />
        </div>
      </div>
    </header>
  );
}
