import type { Metadata } from "next";
import Link from "next/link";
import { LogOut } from "lucide-react";
import { logout } from "@/app/app/actions";
import { CoachImage } from "@/components/coach-image";
import { LocaleNote, LocaleSwitcher } from "@/components/locale-switcher";
import { TEAM_CLIENT_BRANCHES, TeamIntlScope, getTeamT } from "@/components/team/intl";
import { requirePlatformAdmin } from "@/lib/auth/admin";
import { isMemberOfAny } from "@/lib/dal/team";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTeamT("meta");
  return {
    title: { default: t("admin"), template: `%s · NUKS Digital` },
    robots: { index: false, follow: false, nocache: true },
  };
}

/** Администрирование платформы (/admin): только адреса из ADMIN_EMAILS, остальным — 404. Не индексируется. */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const admin = await requirePlatformAdmin();
  const t = await getTeamT("admin");
  const hasCabinet = await isMemberOfAny(admin.id);

  return (
    <TeamIntlScope branches={TEAM_CLIENT_BRANCHES.admin}>
      <div className="min-h-dvh">
        <a
          href="#main"
          className="sr-only z-50 rounded-xl bg-primary px-4 py-3 font-semibold text-primary-foreground focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
        >
          {t("skipLink")}
        </a>
        <header className="sticky top-0 z-30 border-b bg-background/90 backdrop-blur">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
            <Link href="/" className="flex items-center gap-2">
              <span className="size-8 overflow-hidden rounded-full bg-peach">
                <CoachImage coach="owl" variant="avatar" sizes="32px" alt="" />
              </span>
              <span className="font-display text-base font-bold">NUKS Digital</span>
            </Link>
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="hidden text-muted-foreground sm:inline">{t("signedInAs", { email: admin.email })}</span>
              {hasCabinet && (
                <Link href="/app" className="inline-flex min-h-11 items-center rounded-xl px-3 font-medium hover:bg-secondary">
                  {t("toCabinet")}
                </Link>
              )}
              <LocaleSwitcher compact />
              <form action={logout}>
                <button type="submit" className="inline-flex min-h-11 items-center gap-2 rounded-xl px-3 font-medium hover:bg-secondary">
                  <LogOut className="size-4" aria-hidden />
                  {t("logout")}
                </button>
              </form>
            </div>
          </div>
        </header>
        <main id="main" tabIndex={-1} className="mx-auto max-w-6xl space-y-6 px-4 py-6 outline-none sm:px-6 lg:py-10">
          <LocaleNote />
          {children}
        </main>
      </div>
    </TeamIntlScope>
  );
}
