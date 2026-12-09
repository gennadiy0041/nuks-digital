import type { Metadata } from "next";
import { Building2, CalendarCheck, Inbox, Megaphone, Users } from "lucide-react";
import { quote } from "@/components/cabinet/when";
import { AdminRequestActions } from "@/components/team/admin-request-actions";
import { TeamSection } from "@/components/team/bits";
import { getTeamT } from "@/components/team/intl";
import { getAppLocale } from "@/i18n/locale";
import { requirePlatformAdmin } from "@/lib/auth/admin";
import {
  isPlanKey,
  listOpenPlanRequests,
  listPilotRequests,
  listResolvedPlanRequests,
  platformCounts,
} from "@/lib/dal/tariff";
import { formatDateTime, formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTeamT("meta");
  return { title: t("admin") };
}

const PILOT_LIMIT = 100;

/**
 * Администрирование платформы: заявки на тарифы (подключить / отклонить), заявки на пилот с лендинга (только чтение),
 * общие показатели «реальные / демо». Только для ADMIN_EMAILS.
 */
export default async function AdminPage() {
  await requirePlatformAdmin();
  const [t, tt, locale] = await Promise.all([getTeamT("admin"), getTeamT("tariff"), getAppLocale()]);
  const now = new Date();
  const dateTime = (d: Date) => formatDateTime(d, { locale, now });
  const [counts, open, resolved, pilot] = await Promise.all([
    platformCounts(),
    listOpenPlanRequests(),
    listResolvedPlanRequests(10),
    listPilotRequests(PILOT_LIMIT),
  ]);
  const planName = (p: string) => (isPlanKey(p) ? tt(`plans.${p}`) : p);
  const tiles = [
    { key: "organizations", icon: Building2, value: counts.organizations },
    { key: "children", icon: Users, value: counts.children },
    { key: "lessons", icon: CalendarCheck, value: counts.lessons },
  ] as const;

  return (
    <>
      <div className="space-y-1.5">
        <h1 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">{t("title")}</h1>
        <p className="max-w-3xl text-muted-foreground">{t("subtitle")}</p>
      </div>

      <section aria-labelledby="admin-stats" className="space-y-3">
        <h2 id="admin-stats" className="text-lg font-semibold">
          {t("statsTitle")}
        </h2>
        <ul className="grid gap-3 sm:grid-cols-3" data-testid="admin-stats">
          {tiles.map(({ key, icon: Icon, value }) => (
            <li key={key} className="rounded-2xl border bg-card p-4 shadow-sm">
              <p className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
                <Icon className="size-4" aria-hidden />
                {t(`stats.${key}`)}
              </p>
              <p className="mt-2 font-display text-3xl font-bold tabular-nums">{formatNumber(value.real + value.demo, locale)}</p>
              <p className="mt-1 text-sm">
                <span className="font-medium">{t("real", { count: value.real })}</span>
                <span className="text-muted-foreground"> · {t("demo", { count: value.demo })}</span>
              </p>
            </li>
          ))}
        </ul>
        <p className="text-sm text-muted-foreground">{t("statsNote")}</p>
      </section>

      <TeamSection
        id="plan-requests"
        title={
          <span className="inline-flex items-center gap-2">
            <Inbox className="size-5 text-primary" aria-hidden />
            {t("requestsTitle")}
            {open.length > 0 && (
              <span className="rounded-full bg-warning-soft px-2 py-0.5 text-sm font-semibold text-warning">{open.length}</span>
            )}
          </span>
        }
      >
        {open.length === 0 ? (
          <p className="rounded-xl bg-secondary/40 px-4 py-5 text-center text-sm text-muted-foreground">{t("requestsEmpty")}</p>
        ) : (
          <ul className="divide-y rounded-xl border" data-testid="admin-plan-requests">
            {open.map((r) => (
              <li key={r.id} data-testid="admin-plan-request" className="flex flex-col gap-3 px-4 py-4 lg:flex-row lg:items-start lg:justify-between">
                <div className="min-w-0 space-y-1 text-sm">
                  <p className="flex flex-wrap items-center gap-2 text-base">
                    <span className="font-semibold">{r.organization.name}</span>
                    <span className="text-muted-foreground">
                      {t(`kind.${r.organization.kind === "private" ? "private" : "center"}`)}
                      {r.organization.city ? ` · ${r.organization.city}` : ""}
                    </span>
                    {r.organization.isDemo && (
                      <span className="rounded-full border border-warning/30 bg-warning-soft px-2 py-0.5 text-xs font-semibold text-warning">
                        {t("demoOrg")}
                      </span>
                    )}
                  </p>
                  <p className="font-medium">{t("requestPlan", { plan: planName(r.plan) })}</p>
                  <p className="text-muted-foreground">
                    {t("currentPlan", {
                      plan: planName(r.organization.plan),
                      status: r.organization.planStatus === "active" ? tt("status.active") : tt("status.inactive"),
                    })}
                  </p>
                  {r.requester && <p className="break-words">{t("requester", { name: r.requester.name, email: r.requester.email })}</p>}
                  {r.contact && <p className="break-words">{t("contact", { contact: r.contact })}</p>}
                  {r.comment && <p className="rounded-lg bg-secondary/50 px-3 py-2 break-words">{quote(r.comment, locale)}</p>}
                  <p className="text-muted-foreground">{t("received", { date: dateTime(r.createdAt) })}</p>
                </div>
                <AdminRequestActions requestId={r.id} orgName={r.organization.name} planLabel={planName(r.plan)} />
              </li>
            ))}
          </ul>
        )}

        {resolved.length > 0 && (
          <div className="mt-6 border-t pt-5">
            <h3 className="font-semibold">{t("resolvedTitle")}</h3>
            <ul className="mt-3 space-y-2 text-sm">
              {resolved.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="font-medium">{r.organization.name}</span>
                  <span className="text-muted-foreground">· {quote(planName(r.plan), locale)} ·</span>
                  <span
                    className={cn(
                      "rounded-full border px-2 py-0.5 text-xs font-semibold",
                      r.status === "activated" ? "border-success/40 bg-success-soft text-[#4a6123]" : "bg-secondary text-muted-foreground",
                    )}
                  >
                    {tt(`requestStatus.${r.status}`)}
                  </span>
                  {r.resolvedAt && <span className="text-muted-foreground">{dateTime(r.resolvedAt)}</span>}
                </li>
              ))}
            </ul>
          </div>
        )}
      </TeamSection>

      <TeamSection
        id="pilot"
        title={
          <span className="inline-flex items-center gap-2">
            <Megaphone className="size-5 text-primary" aria-hidden />
            {t("pilotTitle")}
          </span>
        }
        description={
          pilot.total > 0
            ? `${t("pilotTotal", { count: pilot.total })}${pilot.total > pilot.items.length ? `. ${t("pilotShown", { count: pilot.items.length })}` : ""}`
            : undefined
        }
      >
        {pilot.items.length === 0 ? (
          <p className="rounded-xl bg-secondary/40 px-4 py-5 text-center text-sm text-muted-foreground">{t("pilotEmpty")}</p>
        ) : (
          <ul className="divide-y rounded-xl border" data-testid="admin-pilot-requests">
            {pilot.items.map((p) => (
              <li key={p.id} className="space-y-1 px-4 py-3.5 text-sm">
                <p className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                  <span className="text-base font-semibold">{p.name}</span>
                  {(p.org || p.city) && <span className="text-muted-foreground">{[p.org, p.city].filter(Boolean).join(" · ")}</span>}
                </p>
                {p.role && <p>{t("pilotRole", { value: p.role })}</p>}
                <p className="break-words">{t("pilotContact", { value: p.contact })}</p>
                {p.message && <p className="rounded-lg bg-secondary/50 px-3 py-2 break-words whitespace-pre-line">{p.message}</p>}
                <p className="text-muted-foreground">{dateTime(p.createdAt)}</p>
              </li>
            ))}
          </ul>
        )}
      </TeamSection>
    </>
  );
}
