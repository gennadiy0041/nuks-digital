import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Check, History, Lock, UserPlus, Users } from "lucide-react";
import { TeamSection } from "@/components/team/bits";
import { getTeamT } from "@/components/team/intl";
import { TeamHeader } from "@/components/team/team-header";
import { TransferForm } from "@/components/team/transfer-form";
import { Button } from "@/components/ui/button";
import { getAppLocale } from "@/i18n/locale";
import { requireHead } from "@/lib/auth/context";
import { listTeam, listTransferChildren, recentTransfers } from "@/lib/dal/team";
import { formatDate } from "@/lib/format";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTeamT("meta");
  return { title: t("transfer") };
}

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

/** Передача ребёнка другому специалисту центра: вся история остаётся при ребёнке, событие — в журнале. */
export default async function TransferPage({ searchParams }: { searchParams: SearchParams }) {
  const ctx = await requireHead();
  const [t, locale] = await Promise.all([getTeamT(), getAppLocale()]);
  const now = new Date();
  const sp = await searchParams;
  const [items, members, history] = await Promise.all([listTransferChildren(ctx), listTeam(ctx), recentTransfers(ctx)]);
  const requested = Array.isArray(sp.child) ? sp.child[0] : sp.child;
  // id ребёнка из адреса принимаем, только если он есть в центре
  const initialChildId = requested && items.some((c) => c.id === requested) ? requested : null;
  const moves = t.raw("transfer.moves") as string[];
  const stays = t.raw("transfer.stays") as string[];

  return (
    <>
      <TeamHeader area={t("area")} orgName={ctx.org.name} title={t("transfer.title")} description={t("transfer.subtitle")} />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_18rem] lg:items-start">
        <TeamSection id="transfer" title={t("transfer.formTitle")} className="min-w-0">
          {items.length === 0 ? (
            <div className="flex flex-col items-start gap-3 rounded-xl bg-secondary/40 p-5">
              <p className="text-muted-foreground">{t("transfer.noChildren")}</p>
              <Button asChild className="h-11 rounded-xl px-5">
                <Link href="/app/children/new">
                  <UserPlus className="size-4" aria-hidden />
                  {t("transfer.addChild")}
                </Link>
              </Button>
            </div>
          ) : members.length < 2 && !items.some((c) => !c.specialistId) ? (
            <div className="flex flex-col items-start gap-3 rounded-xl bg-secondary/40 p-5">
              <p className="text-muted-foreground">{t("transfer.noMembers")}</p>
              <Button asChild variant="outline" className="h-11 rounded-xl px-5">
                <Link href="/app/team#invite">
                  <Users className="size-4" aria-hidden />
                  {t("transfer.toTeam")}
                </Link>
              </Button>
            </div>
          ) : (
            <TransferForm
              items={items}
              members={members.map((m) => ({
                id: m.id,
                name: m.name,
                role: m.role,
                title: m.title,
                childrenCount: m.children.length,
              }))}
              initialChildId={initialChildId}
            />
          )}
        </TeamSection>

        <aside className="space-y-4" aria-label={t("transfer.movesTitle")}>
          <div className="rounded-2xl border bg-card p-5 shadow-sm">
            <h2 className="font-semibold">{t("transfer.movesTitle")}</h2>
            <ul className="mt-3 space-y-2 text-sm">
              {moves.map((m) => (
                <li key={m} className="flex items-start gap-2">
                  <Check className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />
                  {m}
                </li>
              ))}
            </ul>
            <h2 className="mt-5 font-semibold">{t("transfer.staysTitle")}</h2>
            <ul className="mt-3 space-y-2 text-sm">
              {stays.map((m) => (
                <li key={m} className="flex items-start gap-2">
                  <Lock className="mt-0.5 size-4 shrink-0 text-denim" aria-hidden />
                  {m}
                </li>
              ))}
            </ul>
          </div>
        </aside>
      </div>

      <TeamSection
        id="history"
        title={
          <span className="inline-flex items-center gap-2">
            <History className="size-5 text-primary" aria-hidden />
            {t("transfer.history")}
          </span>
        }
      >
        {history.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("transfer.historyEmpty")}</p>
        ) : (
          <ol className="divide-y rounded-xl border" data-testid="team-transfer-history">
            {history.map((h) => (
              <li key={h.id} className="flex flex-col gap-1 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  {h.childId && h.childName ? (
                    <Link href={`/app/children/${encodeURIComponent(h.childId)}`} className="font-semibold text-primary hover:underline">
                      {h.childName}
                    </Link>
                  ) : (
                    <span className="text-muted-foreground">{t("transfer.deletedChild")}</span>
                  )}
                  <span className="text-muted-foreground">·</span>
                  <span>{h.fromName ?? t("transfer.nobody")}</span>
                  <ArrowRight className="size-4 text-primary" aria-hidden />
                  <span className="sr-only">→</span>
                  <span className="font-medium">{h.toName ?? t("common.unknownPerson")}</span>
                </p>
                <p className="text-sm text-muted-foreground">
                  {t("transfer.historyBy", { date: formatDate(h.at, { locale, now }), name: h.actorName ?? t("common.unknownPerson") })}
                </p>
              </li>
            ))}
          </ol>
        )}
      </TeamSection>
    </>
  );
}
