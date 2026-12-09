import type { Metadata } from "next";
import Link from "next/link";
import {
  AlertTriangle,
  Archive,
  CalendarClock,
  ChevronRight,
  ClipboardCheck,
  ClipboardList,
  FileText,
  LineChart,
  Lock,
  PauseCircle,
  Pencil,
  ShieldOff,
  Sparkles,
} from "lucide-react";
import { getTranslations } from "next-intl/server";
import { averageLevel, demoDataNote, domainName, stopReasonText } from "@nuks/engine";
import { DemoBadge } from "@/components/cabinet/demo-badge";
import { DomainLevelBars } from "@/components/cabinet/domain-bars";
import { DomainRadarLazy } from "@/components/cabinet/domain-radar-lazy";
import { ReleasePauseButton } from "@/components/cabinet/release-pause-button";
import { ConstraintChips, EmptyState, GoalChips, Section } from "@/components/cabinet/ui";
import { formatScore, formatWhen, quote } from "@/components/cabinet/when";
import { toLang } from "@/components/lesson/format";
import { Button } from "@/components/ui/button";
import { getAppLocale } from "@/i18n/locale";
import { logAudit } from "@/lib/audit";
import { requireAuth } from "@/lib/auth/context";
import { getChildProfile } from "@/lib/dal/children";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("cabinet");
  return { title: t("profile.metaTitle") };
}

type ActionItem = {
  key: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  hint?: string;
  primary?: boolean;
  disabled?: boolean;
};

function ActionLink({ item }: { item: ActionItem }) {
  const Icon = item.icon;
  const body = (
    <>
      <Icon className="size-5 shrink-0" aria-hidden />
      <span className="min-w-0 flex-1 text-left">
        <span className="block leading-snug">{item.label}</span>
        {item.hint && <span className="block text-xs font-normal opacity-80">{item.hint}</span>}
      </span>
      {!item.disabled && <ChevronRight className="size-4 shrink-0 opacity-70" aria-hidden />}
    </>
  );
  const cls = cn(
    "flex min-h-12 w-full items-center gap-3 rounded-xl px-4 py-2.5 text-[15px] font-medium transition-colors",
    item.primary && !item.disabled
      ? "bg-primary text-primary-foreground hover:bg-primary/90"
      : "border bg-background hover:bg-secondary/70",
    item.disabled && "cursor-not-allowed border-dashed bg-muted/50 text-muted-foreground",
  );
  if (item.disabled) {
    return (
      <span className={cls} aria-disabled="true">
        {body}
      </span>
    );
  }
  return (
    <Link href={item.href} className={cls} data-testid={`profile-action-${item.key}`}>
      {body}
    </Link>
  );
}

export default async function ChildProfilePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await requireAuth();
  const locale = await getAppLocale();
  const lang = toLang(locale);
  const data = await getChildProfile(ctx, id, lang);
  // Доступ к данным ребёнка пишется в журнал (требование к работе с данными детей).
  await logAudit(ctx, "child.view", { childId: data.child.id, payload: { page: "profile" } });

  const t = await getTranslations("cabinet");
  const now = new Date();
  const { child, levels, firstLevels, priorities, assessments, pauses } = data;
  const base = `/app/children/${child.id}`;
  const writable = child.status === "active";
  const assessed = !!levels && assessments.length > 0;
  const firstAssessment = assessments[0];
  const blockedReason = child.status === "archived" ? t("profile.hintArchived") : t("profile.hintStopped");

  const actions: ActionItem[] = assessed
    ? [
        { key: "plan", href: `${base}/plan`, icon: Sparkles, label: t("profile.actions.plan"), primary: true, disabled: !writable, hint: writable ? undefined : blockedReason },
        { key: "assessment", href: `${base}/assessment`, icon: ClipboardCheck, label: t("profile.actions.reassess"), disabled: !writable, hint: writable ? undefined : blockedReason },
        { key: "dynamics", href: `${base}/dynamics`, icon: LineChart, label: t("profile.actions.dynamics") },
        { key: "report", href: `${base}/report`, icon: FileText, label: t("profile.actions.report") },
        { key: "edit", href: `${base}/edit`, icon: Pencil, label: t("profile.actions.edit") },
      ]
    : [
        { key: "assessment", href: `${base}/assessment`, icon: ClipboardList, label: t("profile.actions.assess"), primary: true, disabled: !writable, hint: writable ? undefined : blockedReason },
        { key: "plan", href: `${base}/plan`, icon: Sparkles, label: t("profile.actions.plan"), disabled: true, hint: t("profile.hintAfterAssessment") },
        { key: "dynamics", href: `${base}/dynamics`, icon: LineChart, label: t("profile.actions.dynamics"), disabled: true, hint: t("profile.hintAfterAssessment") },
        { key: "report", href: `${base}/report`, icon: FileText, label: t("profile.actions.report"), disabled: true, hint: t("profile.hintAfterAssessment") },
        { key: "edit", href: `${base}/edit`, icon: Pencil, label: t("profile.actions.edit") },
      ];

  const upcoming = data.upcoming;
  const upcomingHref = upcoming ? (upcoming.status === "active" ? `/app/lessons/${upcoming.id}` : `${base}/plan`) : null;

  return (
    <div className="flex flex-col gap-6">
      {child.status === "stopped" && (
        <div role="status" className="flex flex-col gap-3 rounded-2xl border border-destructive/25 bg-danger-soft p-4 sm:flex-row sm:items-center sm:p-5">
          <ShieldOff className="size-6 shrink-0 text-destructive" aria-hidden />
          <div className="min-w-0 flex-1">
            <p className="font-semibold">{t("profile.stoppedTitle")}</p>
            <p className="text-sm text-foreground/80">{t("profile.stoppedText")}</p>
          </div>
          <Button asChild className="h-11 rounded-xl">
            <Link href={`${base}/edit#consent`}>{t("profile.stoppedAction")}</Link>
          </Button>
        </div>
      )}
      {child.status === "archived" && (
        <div role="status" className="flex flex-col gap-3 rounded-2xl border bg-secondary/60 p-4 sm:flex-row sm:items-center sm:p-5">
          <Archive className="size-6 shrink-0 text-muted-foreground" aria-hidden />
          <div className="min-w-0 flex-1">
            <p className="font-semibold">{t("profile.archivedTitle")}</p>
            <p className="text-sm text-muted-foreground">{t("profile.archivedText")}</p>
          </div>
          <Button asChild variant="outline" className="h-11 rounded-xl">
            <Link href={`${base}/edit#archive`}>{t("profile.archivedAction")}</Link>
          </Button>
        </div>
      )}

      <div className="flex flex-col gap-6 lg:grid lg:grid-cols-[minmax(0,1fr)_19rem] lg:items-start xl:grid-cols-[minmax(0,1fr)_21rem]">
        {/* Левая колонка на ноутбуке; на телефоне блоки перемешиваются с правыми через order */}
        <div className="contents lg:flex lg:min-w-0 lg:flex-col lg:gap-6">
          <Section
            title={t("profile.digitalTitle")}
            description={assessed ? t("profile.digitalText") : undefined}
            data-tour="digital-profile"
            className="order-1 @container"
          >
            {assessed && levels ? (
              <div className="space-y-5">
                <div className="grid items-center gap-6 @xl:grid-cols-[minmax(0,1fr)_minmax(0,300px)] @2xl:grid-cols-[minmax(0,1fr)_minmax(0,340px)]">
                  <DomainLevelBars levels={levels} baseline={firstLevels} priorities={priorities} />
                  <DomainRadarLazy levels={levels} baseline={firstLevels} />
                </div>
                <div className="grid gap-3 rounded-xl bg-secondary/50 p-4 text-sm sm:grid-cols-2">
                  <p>
                    <span className="font-semibold">{t("profile.priorities")}: </span>
                    {priorities.map((d) => quote(domainName(d, lang, true), locale)).join(t("profile.and"))}
                    <span className="text-muted-foreground"> — {t("profile.prioritiesHint")}</span>
                  </p>
                  <p>
                    <span className="font-semibold">{t("profile.average")}: </span>
                    {averageLevel(levels)}/100
                    {firstAssessment && (
                      <span className="text-muted-foreground">
                        {" "}
                        · {t("profile.changeSince", { date: formatDate(firstAssessment.createdAt, { locale, now }) })}
                      </span>
                    )}
                  </p>
                </div>
                {child.isDemo && <p className="text-xs text-muted-foreground italic">{demoDataNote(lang)}.</p>}
              </div>
            ) : (
              <EmptyState
                coach="owl"
                title={t("profile.emptyTitle")}
                description={t("profile.emptyText")}
                action={
                  writable ? (
                    <Button asChild className="h-11 rounded-xl px-5">
                      <Link href={`${base}/assessment`}>
                        <ClipboardList className="size-4" aria-hidden />
                        {t("profile.actions.assess")}
                      </Link>
                    </Button>
                  ) : undefined
                }
              />
            )}
          </Section>

          {pauses.length > 0 && (
            <Section
              id="pauses"
              title={t("pauses.title")}
              description={t("pauses.text")}
              className="order-4 scroll-mt-24"
            >
              <ul className="space-y-3">
                {pauses.map((p) => (
                  <li key={p.exerciseId} className="flex flex-col gap-3 rounded-xl border bg-warning-soft/50 p-4 sm:flex-row sm:items-center">
                    <PauseCircle className="hidden size-6 shrink-0 text-warning sm:block" aria-hidden />
                    <div className="min-w-0 flex-1 space-y-1">
                      <p className="flex flex-wrap items-center gap-2 font-semibold">
                        {p.name} <DemoBadge />
                      </p>
                      <p className="text-sm text-foreground/80">
                        {t("pauses.stopOn", { date: formatDate(new Date(`${p.date}T12:00:00+05:00`), { locale, now }) })}
                        {p.reason && <>: {stopReasonText(p.reason, lang)}</>}
                      </p>
                      <p className="text-sm font-medium">{t("pauses.remaining", { count: p.remaining })}</p>
                    </div>
                    <ReleasePauseButton childId={child.id} exerciseId={p.exerciseId} exerciseName={p.name} disabled={!writable} />
                  </li>
                ))}
              </ul>
            </Section>
          )}

          <Section
            title={t("profile.lessonsTitle")}
            description={data.completedCount > 0 ? t("profile.lessonsTotal", { count: data.completedCount }) : undefined}
            action={
              data.completedCount > 0 ? (
                <Link href={`${base}/dynamics`} className="inline-flex min-h-11 items-center gap-1 rounded-lg px-2 text-sm font-medium text-primary hover:underline">
                  {t("profile.toDynamics")}
                  <ChevronRight className="size-4" aria-hidden />
                </Link>
              ) : undefined
            }
            className="order-6"
          >
            {data.recentLessons.length === 0 ? (
              <p className="rounded-xl bg-secondary/40 p-4 text-sm text-muted-foreground">{t("profile.noLessons")}</p>
            ) : (
              <ul className="-my-1 divide-y">
                {data.recentLessons.map((l) => (
                  <li key={l.id}>
                    <Link
                      href={`/app/lessons/${l.id}/summary`}
                      className="group -mx-2 flex min-h-14 items-center gap-3 rounded-lg px-2 py-2.5 hover:bg-secondary/50"
                    >
                      <span className="flex min-w-0 flex-1 flex-col sm:flex-row sm:items-center sm:gap-3">
                        <span className="shrink-0 text-sm font-medium sm:w-36">{formatDate(l.completedAt ?? l.plannedFor, { locale, now })}</span>
                        <span className="min-w-0 text-sm text-muted-foreground">
                          {t("common.exercises", { count: l.exerciseCount })}
                          {l.stoppedCount > 0 && <> · {t("profile.stoppedCount", { count: l.stoppedCount })}</>}
                        </span>
                      </span>
                      <span className="shrink-0 text-sm">
                        {l.avgQ !== null ? (
                          <>
                            <span className="font-semibold tabular-nums">{formatScore(l.avgQ, locale)}</span>
                            <span className="text-muted-foreground"> {t("profile.ofThree")}</span>
                          </>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </span>
                      <ChevronRight className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" aria-hidden />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            {data.recentLessons.length > 0 && <p className="mt-3 text-xs text-muted-foreground">{t("profile.avgHint")}</p>}
          </Section>

          <Section title={t("profile.assessmentsTitle")} className="order-7">
            {assessments.length === 0 ? (
              <p className="rounded-xl bg-secondary/40 p-4 text-sm text-muted-foreground">{t("profile.noAssessments")}</p>
            ) : (
              <ol className="space-y-2">
                {[...assessments].reverse().map((a) => (
                  <li key={a.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border px-4 py-3">
                    <span className="text-sm font-medium">{formatDate(a.createdAt, { locale, now })}</span>
                    <span
                      className={cn(
                        "rounded-full px-2 py-0.5 text-xs font-medium",
                        a.kind === "initial" ? "bg-accent text-accent-foreground" : "bg-secondary text-foreground",
                      )}
                    >
                      {a.kind === "initial" ? t("profile.kindInitial") : t("profile.kindRepeat")}
                    </span>
                    {a.levels && (
                      <span className="text-sm text-muted-foreground">
                        {t("profile.assessmentAvg", { value: averageLevel(a.levels) })}
                        {a.kind !== "initial" && a.levelsAfter && (
                          <> · {t("profile.assessmentMerged", { value: averageLevel(a.levelsAfter) })}</>
                        )}
                      </span>
                    )}
                  </li>
                ))}
              </ol>
            )}
          </Section>
        </div>

        <div className="contents lg:flex lg:flex-col lg:gap-6">
          <Section title={t("profile.actionsTitle")} data-tour="profile-actions" className="order-2">
            {upcoming && upcomingHref && writable && (
              <Link
                href={upcomingHref}
                className="mb-4 flex min-h-12 items-center gap-3 rounded-xl bg-peach-soft px-4 py-3 hover:bg-peach/70"
              >
                <CalendarClock className="size-5 shrink-0 text-primary" aria-hidden />
                <span className="min-w-0 flex-1 text-sm">
                  <span className="block font-semibold">
                    {upcoming.status === "active" ? t("profile.upcomingActive") : t("profile.upcomingPlanned")}
                  </span>
                  <span className="block text-foreground/80">
                    {formatWhen(upcoming.plannedFor, now, t, { locale })} · {t("common.exercises", { count: upcoming.exerciseCount })}
                  </span>
                </span>
                <ChevronRight className="size-4 shrink-0" aria-hidden />
              </Link>
            )}
            <div className="grid gap-2">
              {actions.map((a) => (
                <ActionLink key={a.key} item={a} />
              ))}
            </div>
          </Section>

          <Section title={t("profile.aboutTitle")} className="order-3">
            <dl className="space-y-4">
              <div>
                <dt className="mb-1.5 text-sm font-semibold">{t("profile.goals")}</dt>
                <dd>
                  {child.goals.length ? <GoalChips goals={child.goals} /> : <span className="text-sm text-muted-foreground">{t("profile.notSet")}</span>}
                </dd>
              </div>
              <div>
                <dt className="mb-1.5 text-sm font-semibold">{t("profile.constraints")}</dt>
                <dd>
                  {child.constraints.length ? (
                    <ConstraintChips constraints={child.constraints} withSource />
                  ) : (
                    <span className="text-sm text-muted-foreground">{t("profile.noConstraints")}</span>
                  )}
                </dd>
              </div>
              {child.note && (
                <div>
                  <dt className="mb-1.5 text-sm font-semibold">{t("profile.note")}</dt>
                  <dd className="rounded-xl bg-secondary/40 px-3 py-2 text-sm whitespace-pre-line">{child.note}</dd>
                </div>
              )}
            </dl>
          </Section>

          <Section
            title={t("profile.blockedTitle")}
            action={
              writable ? (
                <Link href={`${base}/edit#blocked`} className="inline-flex min-h-11 items-center rounded-lg px-2 text-sm font-medium text-primary hover:underline">
                  {t("profile.blockedEdit")}
                </Link>
              ) : undefined
            }
            className="order-5"
          >
            {data.blocked.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t("profile.blockedEmpty")}</p>
            ) : (
              <ul className="space-y-2">
                {data.blocked.map((b) => (
                  <li key={b.id} className="flex items-center gap-2 text-sm">
                    <Lock className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                    <span className="font-medium">{b.name}</span>
                    <DemoBadge />
                  </li>
                ))}
              </ul>
            )}
            {data.blocked.length > 0 && (
              <p className="mt-3 flex items-start gap-2 text-xs text-muted-foreground">
                <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                {t("profile.blockedHint")}
              </p>
            )}
          </Section>
        </div>
      </div>
    </div>
  );
}
