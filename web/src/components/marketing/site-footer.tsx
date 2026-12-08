import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { CoachImage } from "@/components/coach-image";
import { LocaleSwitcher } from "@/components/locale-switcher";
import { Container } from "./ui";

/** Подвал публичных страниц: дисклеймер, авторство методики, служебные ссылки. Без внешних ссылок. */
export async function SiteFooter() {
  const t = await getTranslations("marketing.footer");
  const links = [
    { href: "/privacy", label: t("privacy") },
    { href: "/demo", label: t("demo") },
    { href: "/login", label: t("login") },
    { href: "/register", label: t("register") },
  ];

  return (
    <footer className="border-t border-border bg-secondary/60">
      <Container className="grid gap-8 py-10 sm:py-12 lg:grid-cols-[1.6fr_1fr] lg:gap-16">
        <div className="space-y-4">
          <div className="flex items-center gap-3">
            <span className="size-11 shrink-0 overflow-hidden rounded-full bg-peach">
              <CoachImage coach="owl" variant="avatar" sizes="44px" alt="" />
            </span>
            <div>
              <p className="font-display text-lg font-bold tracking-tight">NUKS Digital</p>
              <p className="text-sm text-muted-foreground">{t("tagline")}</p>
            </div>
          </div>
          <p className="max-w-2xl font-medium leading-relaxed">{t("disclaimer")}</p>
          <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">{t("demoNote")}</p>
          <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">{t("method")}</p>
        </div>
        <div className="space-y-5">
          <nav aria-label={t("nav")}>
            <ul className="grid grid-cols-2 gap-1 sm:max-w-sm lg:grid-cols-1">
              {links.map((l) => (
                <li key={l.href}>
                  <Link
                    href={l.href}
                    className="inline-flex min-h-11 items-center rounded-lg px-2 font-medium text-foreground/85 underline-offset-4 hover:text-foreground hover:underline"
                  >
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          {/* Пометка о черновом переводе — один раз на странице, здесь (в шапке для неё нет места). */}
          <LocaleSwitcher note className="px-2" />
        </div>
      </Container>
      <div className="border-t border-border/80">
        <Container className="py-4 text-sm text-muted-foreground">{t("copyright")}</Container>
      </div>
    </footer>
  );
}
