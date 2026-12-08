import Link from "next/link";
import { ArrowLeftRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { AuthContext } from "@/lib/auth/context";
import { getChildLeadName } from "@/lib/dal/team";
import { getTeamT } from "./intl";

/**
 * Блок в профиле ребёнка (вкладка «Профиль» → изменение) для руководителя и старшего специалиста:
 * кто ведёт ребёнка и ссылка «Передать другому специалисту» → /app/team/transfer?child=<id>.
 * Рядовому специалисту не показывается (передача — только через руководителя).
 */
export async function ChildTransferLink({ ctx, childId }: { ctx: AuthContext; childId: string }) {
  if (!ctx.isHead) return null;
  const [t, lead] = await Promise.all([getTeamT("childEdit"), getChildLeadName(ctx, childId)]);
  return (
    <section aria-labelledby="child-transfer-title" className="rounded-2xl border bg-card p-5 shadow-sm sm:p-7" data-testid="child-transfer">
      <h2 id="child-transfer-title" className="text-lg font-semibold">
        {t("transferTitle")}
      </h2>
      <p className="mt-1 font-medium">{lead ? t("lead", { name: lead }) : t("noLead")}</p>
      <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{t("transferText")}</p>
      <Button asChild variant="outline" className="mt-4 h-11 rounded-xl px-5">
        <Link href={`/app/team/transfer?child=${encodeURIComponent(childId)}`} data-testid="child-transfer-link">
          <ArrowLeftRight className="size-4" aria-hidden />
          {t("transferLink")}
        </Link>
      </Button>
    </section>
  );
}
