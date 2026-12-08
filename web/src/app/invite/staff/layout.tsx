import type { Metadata } from "next";
import Link from "next/link";
import { CoachImage } from "@/components/coach-image";
import { TEAM_CLIENT_BRANCHES, TeamIntlScope, getTeamT } from "@/components/team/intl";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTeamT("meta");
  // В адресе — токен приглашения: страницу не индексируем.
  return { title: t("invite"), robots: { index: false, follow: false, nocache: true } };
}

/** Страница приглашения специалиста: спокойная оболочка без меню лендинга — только логотип. */
export default async function StaffInviteLayout({ children }: { children: React.ReactNode }) {
  const t = await getTeamT("join");
  return (
    <TeamIntlScope branches={TEAM_CLIENT_BRANCHES.join}>
      <div className="flex min-h-dvh flex-col">
        <header className="border-b border-border/80 bg-background/95">
          <div className="mx-auto flex h-16 max-w-6xl items-center px-4 sm:px-6 lg:px-8">
            <Link href="/" aria-label={t("homeLink")} className="-ml-1 flex items-center gap-2 rounded-xl p-1">
              <span className="size-9 overflow-hidden rounded-full bg-peach">
                <CoachImage coach="bear" variant="avatar" sizes="36px" alt="" />
              </span>
              <span className="font-display text-[17px] font-bold tracking-tight">NUKS Digital</span>
            </Link>
          </div>
        </header>
        <main id="main" tabIndex={-1} className="flex-1 outline-none">
          {children}
        </main>
      </div>
    </TeamIntlScope>
  );
}
