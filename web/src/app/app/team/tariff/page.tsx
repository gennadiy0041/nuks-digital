import type { Metadata } from "next";
import { BadgeCheck, Clock, Info, ReceiptText } from "lucide-react";
import { TeamSection } from "@/components/team/bits";
import { getTeamT } from "@/components/team/intl";
import { PlanRequestForm } from "@/components/team/plan-request-form";
import { TeamHeader } from "@/components/team/team-header";
import { getAppLocale } from "@/i18n/locale";
import { requireHead } from "@/lib/auth/context";
import { PLAN_PRICES, REQUESTABLE_PLANS, getTariffOverview, type RequestablePlan } from "@/lib/dal/tariff";
import { formatDate, formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTeamT("meta");
  return { title: t("tariff") };
}

const STATUS_TONE: Record<string, string> = {
  open: "border-warning/40 bg-warning-soft text-warning",
  activated: "border-success/40 bg-success-soft text-[#4a6123]",
  rejected: "border-border bg-secondary text-muted-foreground",
};

/** Тариф центра: текущий план (по умолчанию — пилот), цены пилотного этапа, заявка без онлайн-оплаты и её статус. */
export default async function TariffPage() {
  const ctx = await requireHead();
  const t = await getTeamT("tariff");
  const [ta, locale] = await Promise.all([getTeamT(), getAppLocale()]);
  const now = new Date();
  const overview = await getTariffOverview(ctx);
  const price = (p: RequestablePlan) => {
    // «19 900» (ru, kk) / «19,900» (en)
    const v = formatNumber(PLAN_PRICES[p].amount, locale);
    return PLAN_PRICES[p].from ? t("priceFrom", { price: v }) : t("price", { price: v });
  };
  const prices = { center: price("center"), private: price("private") };
  const active = overview.planStatus === "active";

  return (
    <>
      <TeamHeader area={ta("area")} orgName={ctx.org.name} title={t("title")} description={t("subtitle")} />

      <section aria-labelledby="tariff-current" className="rounded-2xl border bg-card p-5 shadow-sm sm:p-6">
        <p id="tariff-current" className="text-sm font-semibold text-muted-foreground">
          {t("current")}
        </p>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <BadgeCheck className="size-7 text-primary" aria-hidden />
          <p className="font-display text-2xl font-bold" data-testid="team-tariff-plan">
            {t(`plans.${overview.plan}`)}
          </p>
          <span
            className={cn(
              "rounded-full border px-2.5 py-0.5 text-sm font-semibold",
              active ? "border-success/40 bg-success-soft text-[#4a6123]" : "border-border bg-secondary text-muted-foreground",
            )}
          >
            {active ? t("status.active") : t("status.inactive")}
          </span>
        </div>
        <p className="mt-2 max-w-2xl text-muted-foreground">{t(`planText.${overview.plan}`)}</p>
      </section>

      <TeamSection
        id="prices"
        title={
          <span className="inline-flex flex-wrap items-center gap-2">
            {t("pricesTitle")}
            <span className="rounded-full border border-warning/30 bg-warning-soft px-2 py-0.5 text-xs font-semibold text-warning">
              {t("pricesBadge")}
            </span>
          </span>
        }
        description={t("pricesNote")}
      >
        <ul className="grid gap-3 sm:grid-cols-2">
          {REQUESTABLE_PLANS.map((p) => (
            <li
              key={p}
              className={cn(
                "relative flex flex-col gap-2 rounded-2xl border-2 p-5",
                overview.plan === p ? "border-primary bg-peach-soft" : "border-border bg-background",
              )}
            >
              <p className="flex flex-wrap items-center gap-2 font-semibold">
                {t(`plans.${p}`)}
                {overview.plan === p && (
                  <span className="rounded-full bg-primary px-2 py-0.5 text-xs font-semibold text-primary-foreground">{t("yours")}</span>
                )}
              </p>
              <p>
                <span className="font-display text-3xl font-bold tracking-tight">{prices[p]}</span>{" "}
                <span className="text-muted-foreground">{t("perMonth")}</span>
              </p>
              <p className="text-sm text-muted-foreground">{t(`planCards.${p}`)}</p>
            </li>
          ))}
        </ul>
      </TeamSection>

      <TeamSection
        id="request"
        title={
          <span className="inline-flex items-center gap-2">
            <ReceiptText className="size-5 text-primary" aria-hidden />
            {t("formTitle")}
          </span>
        }
        description={t("formText")}
      >
        {overview.isDemo && (
          <p className="mb-4 flex items-start gap-2 rounded-xl bg-secondary/60 px-4 py-3 text-sm">
            <Info className="mt-0.5 size-4 shrink-0 text-denim" aria-hidden />
            {t("demoNote")}
          </p>
        )}
        {overview.open ? (
          <div className="flex items-start gap-3 rounded-xl border border-warning/30 bg-warning-soft p-4" data-testid="team-plan-open">
            <Clock className="mt-0.5 size-5 shrink-0 text-warning" aria-hidden />
            <div className="space-y-1 text-sm">
              <p className="font-semibold text-foreground">{t("openTitle")}</p>
              <p>
                {t("openText", {
                  plan: t(`plans.${overview.open.plan}`),
                  date: formatDate(overview.open.createdAt, { locale, now }),
                  contact: overview.open.contact ?? "—",
                })}
              </p>
              <p className="text-muted-foreground">{t("openNote")}</p>
            </div>
          </div>
        ) : (
          <PlanRequestForm defaultPlan={overview.kind} defaultContact={ctx.user.isDemo ? "" : ctx.user.email} prices={prices} />
        )}

        <div className="mt-6 border-t pt-5">
          <h3 className="font-semibold">{t("history")}</h3>
          {overview.requests.length === 0 ? (
            <p className="mt-2 text-sm text-muted-foreground">{t("historyEmpty")}</p>
          ) : (
            <ul className="mt-3 divide-y rounded-xl border" data-testid="team-plan-history">
              {overview.requests.map((r) => (
                <li key={r.id} className="flex flex-col gap-1.5 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <p className="font-medium">
                      {t("historyItem", { plan: t(`plans.${r.plan}`), date: formatDate(r.createdAt, { locale, now }) })}
                    </p>
                    {r.resolvedAt && <p className="text-sm text-muted-foreground">{t("resolved", { date: formatDate(r.resolvedAt, { locale, now }) })}</p>}
                  </div>
                  <span className={cn("w-fit rounded-full border px-2.5 py-0.5 text-sm font-semibold", STATUS_TONE[r.status])}>
                    {t(`requestStatus.${r.status}`)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </TeamSection>
    </>
  );
}
