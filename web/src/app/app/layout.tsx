import type { Metadata } from "next";
import Link from "next/link";
import { LogOut } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { DemoBanner } from "@/components/demo-banner";
import { MobileNav, SidebarNav } from "@/components/app-shell/sidebar-nav";
import { CoachImage } from "@/components/coach-image";
import { LocaleNote, LocaleSwitcher } from "@/components/locale-switcher";
import { DemoTour } from "@/components/tour/demo-tour";
import { IntlScope } from "@/i18n/scope";
import { requireAuth } from "@/lib/auth/context";
import { prisma } from "@/lib/db";
import { hoursUntil } from "@/lib/format";
import { logout } from "./actions";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("common");
  return {
    // Шаблон нужен и здесь: строковый title без шаблона сбрасывает шаблон корневого layout для вложенных страниц
    // (тогда вкладка «Дети» вместо «Дети · NUKS Digital»). default тоже проходит через корневой шаблон.
    title: { default: t("shell.title"), template: `%s · ${t("appName")}` },
    robots: { index: false, follow: false },
  };
}

/** Для демо-тура: ребёнок с историей занятий (Амир) и его занятие на сегодня. */
async function demoTourTargets(orgId: string) {
  const lesson = await prisma.lesson.findFirst({
    where: { status: "planned", child: { organizationId: orgId, isDemo: true } },
    orderBy: { plannedFor: "asc" },
    select: { id: true, childId: true },
  });
  return { childId: lesson?.childId, plannedLessonId: lesson?.id };
}

export default async function CabinetLayout({ children }: { children: React.ReactNode }) {
  const ctx = await requireAuth();
  const t = await getTranslations("common");
  const tour = ctx.org.isDemo ? await demoTourTargets(ctx.org.id) : null;

  return (
    <IntlScope namespaces={["common", "cabinet", "lesson", "marketing.tour", "kid.launch", "pwa.runner"]}>
    <div className="min-h-dvh">
      <a
        href="#main"
        className="sr-only z-50 rounded-xl bg-primary px-4 py-3 font-semibold text-primary-foreground focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        {t("shell.skipLink")}
      </a>
      {ctx.org.isDemo && <DemoBanner hoursLeft={hoursUntil(ctx.org.demoExpiresAt)} />}
      <div className="mx-auto flex max-w-[1400px]">
        <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col gap-6 border-r bg-card/60 px-4 py-6 lg:flex">
          <Link href="/app" className="flex items-center gap-2 px-2" aria-label={t("shell.home")}>
            <span className="size-9 overflow-hidden rounded-full bg-peach">
              <CoachImage coach="bear" variant="avatar" sizes="36px" alt="" />
            </span>
            <span className="font-display text-lg font-bold tracking-tight">NUKS Digital</span>
          </Link>
          <SidebarNav isHead={ctx.isHead} />
          <div className="mt-auto space-y-3">
            <LocaleSwitcher note className="px-1" />
            <div className="rounded-xl bg-secondary/70 p-3 text-sm">
              <p className="font-semibold leading-snug">{ctx.org.name}</p>
              <p className="mt-1 text-muted-foreground">
                {ctx.user.name}
                {ctx.member.title ? ` · ${ctx.member.title}` : ""}
              </p>
            </div>
            <form action={logout}>
              <button
                type="submit"
                className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-[15px] font-medium text-foreground/80 hover:bg-secondary"
              >
                <LogOut className="size-5" aria-hidden />
                {t("actions.logout")}
              </button>
            </form>
          </div>
        </aside>

        <div className="min-w-0 flex-1">
          <header className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b bg-background/90 px-4 py-3 backdrop-blur lg:hidden">
            <Link href="/app" className="flex items-center gap-2" aria-label={t("shell.home")}>
              <span className="size-8 overflow-hidden rounded-full bg-peach">
                <CoachImage coach="bear" variant="avatar" sizes="32px" alt="" />
              </span>
              {/* До 480 px — только медвежонок: посередине шапки встаёт свёрнутый демо-тур (demo-tour.tsx). */}
              <span className="hidden font-display text-base font-bold min-[480px]:inline">NUKS Digital</span>
            </Link>
            <div className="flex items-center gap-1">
              <LocaleSwitcher compact />
              <form action={logout}>
                <button
                  type="submit"
                  aria-label={t("actions.logout")}
                  className="flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-xl px-2 text-sm font-medium hover:bg-secondary sm:px-3"
                >
                  <LogOut className="size-4" aria-hidden />
                  <span className="hidden sm:inline">{t("actions.logout")}</span>
                </button>
              </form>
            </div>
          </header>
          <main id="main" tabIndex={-1} className="px-4 pt-6 pb-28 outline-none sm:px-6 lg:px-10 lg:pb-12">
            {/* На телефоне и планшете пометка о черновом переводе — здесь; на ноутбуке — под переключателем в боковой панели. */}
            <LocaleNote className="-mt-2 mb-4 lg:hidden" />
            {children}
          </main>
        </div>
      </div>
      <MobileNav isHead={ctx.isHead} />
      {tour && <DemoTour childId={tour.childId} plannedLessonId={tour.plannedLessonId} />}
    </div>
    </IntlScope>
  );
}
