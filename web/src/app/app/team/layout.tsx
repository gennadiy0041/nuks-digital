import { TEAM_CLIENT_BRANCHES, TeamIntlScope } from "@/components/team/intl";
import { requireHead } from "@/lib/auth/context";

/**
 * Раздел руководителя центра (/app/team/**): только руководитель и старший специалист, остальным — 404.
 * Каждая страница и каждый Server Action проверяют права сами (requireHead) — layout не перерисовывается при переходах.
 */
export default async function TeamLayout({ children }: { children: React.ReactNode }) {
  await requireHead();
  return (
    <TeamIntlScope branches={TEAM_CLIENT_BRANCHES.cabinet}>
      <div data-tour="team" className="mx-auto max-w-5xl space-y-6">
        {children}
      </div>
    </TeamIntlScope>
  );
}
