import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import {
  ArrowRight,
  BellRing,
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  ClipboardCheck,
  ClipboardList,
  Gamepad2,
  HeartHandshake,
  PauseCircle,
  ShieldOff,
  Sparkles,
  UserPlus,
  Users,
} from "lucide-react";
import { getTranslations } from "next-intl/server";
import { stopReasonText, type Lang } from "@nuks/engine";
import { auditDetails, auditLabel } from "@/components/cabinet/audit-format";
import { ChildAvatar } from "@/components/cabinet/child-avatar";
import { CardSkeleton, StatsSkeleton } from "@/components/cabinet/skeletons";
import { EmptyState, Section } from "@/components/cabinet/ui";
import { formatWhen } from "@/components/cabinet/when";
import { CoachImage } from "@/components/coach-image";
import { exerciseName, toLang } from "@/components/lesson/format";
import { Button } from "@/components/ui/button";
import type { Locale } from "@/i18n/config";
import { getAppLocale } from "@/i18n/locale";
import { requireAuth, type AuthContext } from "@/lib/auth/context";
import {
  countChildren,
  getDashboardStats,
  getDemoFamilyChildId,
  getReminders,
  getTodayLessons,
  type Reminder,
} from "@/lib/dal/dashboard";
import { getRecentActivity } from "@/lib/dal/journal";
import { dateFormatter, formatDate, formatTime } from "@/lib/format";
import { cn } from "@/lib/utils";

type T = (key: string, values?: Record<string, string | number>) => string;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("cabinet");
  return { title: t("dashboard.metaTitle") };
}

/** Час по Казахстану (0–23) для приветствия: только число, от языка не зависит. */
const hourFmt = dateFormatter("ru", { hour: "numeric", hourCycle: "h23" });

function greetingKey(now: Date): "morning" | "day" | "evening" | "night" {
  const h = Number(hourFmt.format(now));
  if (h >= 5 && h < 12) return "morning";
  if (h >= 12 && h < 18) return "day";
  if (h >= 18 && h < 23) return "evening";
  return "night";
}

/* ───────────────────────── Короткая статистика ───────────────────────── */

async function StatsRow({ ctx, now }: { ctx: AuthContext; now: Date }) {
  const t = await getTranslations("cabinet");
  const [stats, reminders] = await Promise.all([getDashboardStats(ctx, now), getReminders(ctx, now)]);
  const week = stats.weekDone + stats.weekPlanned;
  // Подпись согласуется с числом («3 ребёнка в работе», «5 занятий на этой неделе») и читается после него.
  const tiles = [
    {
      key: "children",
      icon: Users,
      value: stats.children,
      label: t("dashboard.stats.children", { count: stats.children }),
      hint: stats.stopped > 0 ? t("dashboard.stats.childrenStopped", { count: stats.stopped }) : undefined,
    },
    {
      key: "week",
      icon: CalendarDays,
      value: week,
      label: t("dashboard.stats.week", { count: week }),
      hint: t("dashboard.stats.weekHint", { done: stats.weekDone, planned: stats.weekPlanned }),
    },
    {
      key: "completed",
      icon: CheckCircle2,
      value: stats.completedTotal,
      label: t("dashboard.stats.completed", { count: stats.completedTotal }),
    },
    {
      key: "attention",
      icon: BellRing,
      value: reminders.length,
      label: t("dashboard.stats.attention", { count: reminders.length }),
      hint: reminders.length > 0 ? t("dashboard.stats.attentionHint") : undefined,
      accent: reminders.length > 0,
    },
  ];
  return (
    <section aria-label={t("dashboard.stats.label")}>
      <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {tiles.map(({ key, icon: Icon, value, label, hint, accent }) => (
          <li key={key} className={cn("rounded-2xl border bg-card p-4 shadow-sm", accent && "border-warning/40 bg-warning-soft/40")}>
            <p>
              <span className="block font-display text-3xl font-bold tabular-nums">{value}</span>
              <span className="mt-1 flex items-start gap-1.5 text-sm leading-snug text-muted-foreground">
                <Icon className={cn("mt-0.5 size-4 shrink-0", accent ? "text-warning" : "text-denim")} aria-hidden />
                <span>
                  {label}
                  {hint && <span className="block text-xs">{hint}</span>}
                </span>
              </span>
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}

/* ───────────────────────── Занятия на сегодня ───────────────────────── */

async function TodaySection({ ctx, now, locale }: { ctx: AuthContext; now: Date; locale: Locale }) {
  const t = await getTranslations("cabinet");
  const lessons = await getTodayLessons(ctx, now, locale);
  return (
    <Section
      id="today"
      title={t("dashboard.today.title")}
      data-tour="today"
      action={
        lessons.length > 0 ? (
          <span className="rounded-full bg-secondary px-3 py-1 text-sm font-semibold">{t("dashboard.today.count", { count: lessons.length })}</span>
        ) : undefined
      }
    >
      {lessons.length === 0 ? (
        <EmptyState
          compact
          coach="turtle"
          title={t("dashboard.today.emptyTitle")}
          description={t("dashboard.today.emptyText")}
          action={
            <Button asChild variant="outline" className="h-11 rounded-xl px-5">
              <Link href="/app/children">{t("dashboard.today.emptyAction")}</Link>
            </Button>
          }
        />
      ) : (
        <ul className="space-y-3">
          {lessons.map((l) => {
            const active = l.status === "active";
            return (
              <li
                key={l.id}
                className={cn(
                  "flex flex-col gap-3 rounded-2xl border p-3 sm:flex-row sm:items-center sm:p-4",
                  active ? "border-success/40 bg-success-soft/40" : "bg-background",
                )}
              >
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <span className="flex h-12 w-16 shrink-0 items-center justify-center rounded-xl bg-peach-soft font-display text-base font-bold tabular-nums">
                    {formatTime(l.plannedFor, locale)}
                  </span>
                  <ChildAvatar coach={l.child.coach} size={48} />
                  <div className="min-w-0">
                    {/* Возраст — в строке подробностей: она переносится целыми частями, на узкой колонке ничего не обрезается */}
                    <p className="font-semibold break-words">{l.child.displayName}</p>
                    <p className="text-sm text-muted-foreground">
                      {t.rich("dashboard.today.meta", {
                        age: l.child.ageText,
                        exercises: t("common.exercises", { count: l.exerciseCount }),
                        minutes: l.minutes,
                        nw: (chunks) => <span className="whitespace-nowrap">{chunks}</span>,
                      })}
                    </p>
                    {active && (
                      <span className="mt-1 inline-flex items-center gap-1.5 rounded-full bg-success-soft px-2 py-0.5 text-xs font-semibold">
                        <span className="size-1.5 rounded-full bg-success" aria-hidden />
                        {t("dashboard.today.active")}
                      </span>
                    )}
                  </div>
                </div>
                <Button asChild className="h-11 rounded-xl px-4 sm:shrink-0" variant={active ? "default" : "outline"}>
                  <Link href={active ? `/app/lessons/${l.id}` : `/app/children/${l.child.id}/plan`}>
                    {active ? t("dashboard.today.continue") : t("dashboard.today.openPlan")}
                    <ArrowRight className="size-4" aria-hidden />
                  </Link>
                </Button>
              </li>
            );
          })}
        </ul>
      )}
    </Section>
  );
}

/* ───────────────────────── Напоминания ───────────────────────── */

function reminderView(r: Reminder, t: T, now: Date, locale: Locale, lang: Lang) {
  const profile = `/app/children/${r.childId}`;
  switch (r.kind) {
    case "consent":
      return {
        icon: ShieldOff,
        tone: "bg-danger-soft text-destructive",
        title: t("dashboard.reminders.consentTitle", { name: r.childName }),
        text: t("dashboard.reminders.consentText"),
        action: t("dashboard.reminders.consentAction"),
        href: `${profile}/edit#consent`,
      };
    case "pause":
      return {
        icon: PauseCircle,
        tone: "bg-warning-soft text-warning",
        title: t("dashboard.reminders.pauseTitle", { name: r.childName, exercise: exerciseName(r.exerciseId, lang) }),
        text: t("dashboard.reminders.pauseText", {
          date: formatDate(new Date(`${r.date}T12:00:00+05:00`), { locale, now }),
          // Стандартная причина хранится по-русски — переводится; свободный текст специалиста — как есть.
          reason: r.reason ? `: ${stopReasonText(r.reason, lang)}` : "",
          remaining: r.remaining,
        }),
        action: t("dashboard.reminders.pauseAction"),
        href: `${profile}#pauses`,
      };
    case "noAssessment":
      return {
        icon: ClipboardList,
        tone: "bg-accent text-accent-foreground",
        title: t("dashboard.reminders.noAssessmentTitle", { name: r.childName }),
        text: t("dashboard.reminders.noAssessmentText"),
        action: t("dashboard.reminders.noAssessmentAction"),
        href: `${profile}/assessment`,
      };
    case "reassess":
      return {
        icon: ClipboardCheck,
        tone: "bg-ai-soft text-ai",
        title: t("dashboard.reminders.reassessTitle", { name: r.childName }),
        text:
          r.lessonsSince >= 6
            ? t("dashboard.reminders.reassessLessons", { date: formatDate(r.lastAssessedAt, { locale, now }), count: r.lessonsSince })
            : t("dashboard.reminders.reassessDays", { date: formatDate(r.lastAssessedAt, { locale, now }), days: r.daysSince }),
        action: t("dashboard.reminders.reassessAction"),
        href: `${profile}/assessment`,
      };
  }
}

async function RemindersSection({ ctx, now, locale }: { ctx: AuthContext; now: Date; locale: Locale }) {
  const t = await getTranslations("cabinet");
  const lang = toLang(locale);
  const reminders = await getReminders(ctx, now);
  return (
    <Section
      id="reminders"
      title={t("dashboard.reminders.title")}
      description={t("dashboard.reminders.description")}
      data-tour="reminders"
      className="scroll-mt-24"
    >
      {reminders.length === 0 ? (
        <EmptyState compact coach="owl" title={t("dashboard.reminders.emptyTitle")} description={t("dashboard.reminders.emptyText")} />
      ) : (
        <ul className="space-y-2.5">
          {reminders.map((r, i) => {
            const v = reminderView(r, t, now, locale, lang);
            const Icon = v.icon;
            return (
              <li key={`${r.kind}-${r.childId}-${i}`}>
                <Link
                  href={v.href}
                  className="group flex items-start gap-3 rounded-2xl border bg-background p-3 transition-colors hover:border-primary/40 hover:bg-secondary/40"
                >
                  <span className={cn("flex size-10 shrink-0 items-center justify-center rounded-xl", v.tone)} aria-hidden>
                    <Icon className="size-5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm leading-snug font-semibold">{v.title}</span>
                    <span className="mt-0.5 block text-sm text-muted-foreground">{v.text}</span>
                    <span className="mt-1.5 inline-flex min-h-6 items-center gap-1 text-sm font-semibold text-primary">
                      {v.action}
                      <ChevronRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden />
                    </span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </Section>
  );
}

/* ───────────────────────── Последние действия ───────────────────────── */

async function ActivitySection({ ctx, now, locale }: { ctx: AuthContext; now: Date; locale: Locale }) {
  const t = await getTranslations("cabinet");
  const lang = toLang(locale);
  const entries = await getRecentActivity(ctx, 6);
  return (
    <Section
      title={t("dashboard.activity.title")}
      description={t("dashboard.activity.description")}
      action={
        <Link href="/app/journal" className="inline-flex min-h-11 items-center gap-1 rounded-lg px-2 text-sm font-semibold text-primary hover:underline">
          {t("dashboard.activity.all")}
          <ChevronRight className="size-4" aria-hidden />
        </Link>
      }
    >
      {entries.length === 0 ? (
        <p className="rounded-xl bg-secondary/40 p-4 text-sm text-muted-foreground">{t("dashboard.activity.empty")}</p>
      ) : (
        <ol className="-my-2 divide-y">
          {entries.map((e) => {
            const details = auditDetails(e, t, lang);
            const actor = e.isMe ? t("common.you") : (e.actorName ?? t("common.unknownActor"));
            return (
              <li key={e.id} className="flex flex-col gap-0.5 py-3 sm:flex-row sm:gap-4">
                <span className="shrink-0 text-sm text-muted-foreground tabular-nums sm:w-36">{formatWhen(e.createdAt, now, t, { locale })}</span>
                <div className="min-w-0 text-sm">
                  <p className="font-medium">
                    {auditLabel(e, t)}
                    {e.child && (
                      <>
                        {" · "}
                        <Link href={`/app/children/${e.child.id}`} className="text-primary hover:underline">
                          {e.child.displayName}
                        </Link>
                      </>
                    )}
                  </p>
                  <p className="text-muted-foreground">
                    {actor}
                    {details.length > 0 && <> · {details.join(" · ")}</>}
                  </p>
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </Section>
  );
}

/* ───────────────────────── Новый аккаунт ───────────────────────── */

async function Welcome() {
  const t = await getTranslations("cabinet");
  const steps = [
    { icon: UserPlus, title: t("dashboard.welcome.step1Title"), text: t("dashboard.welcome.step1Text") },
    { icon: ClipboardList, title: t("dashboard.welcome.step2Title"), text: t("dashboard.welcome.step2Text") },
    { icon: Sparkles, title: t("dashboard.welcome.step3Title"), text: t("dashboard.welcome.step3Text") },
  ];
  return (
    <section aria-labelledby="welcome-title" className="rounded-2xl border bg-card p-5 shadow-sm sm:p-8">
      <h2 id="welcome-title" className="font-display text-xl font-bold tracking-tight sm:text-2xl">
        {t("dashboard.welcome.title")}
      </h2>
      <p className="mt-2 max-w-2xl text-muted-foreground">{t("dashboard.welcome.text")}</p>
      <ol className="mt-6 grid gap-3 md:grid-cols-3">
        {steps.map(({ icon: Icon, title, text }, i) => (
          <li key={title} className="rounded-2xl bg-secondary/50 p-4">
            <span className="flex items-center gap-2 text-sm font-semibold text-primary">
              <span className="flex size-7 items-center justify-center rounded-full bg-primary text-primary-foreground">{i + 1}</span>
              <Icon className="size-4" aria-hidden />
            </span>
            <p className="mt-3 font-semibold">{title}</p>
            <p className="mt-1 text-sm text-muted-foreground">{text}</p>
          </li>
        ))}
      </ol>
      <Button asChild className="mt-6 h-12 rounded-xl px-6 text-base">
        <Link href="/app/children/new">
          <UserPlus className="size-4" aria-hidden />
          {t("dashboard.welcome.action")}
        </Link>
      </Button>
    </section>
  );
}

/* ───────────────────────── Страница ───────────────────────── */

/* ───────────────────────── Демо: три экрана ───────────────────────── */

/** Только в демо: специалист, ребёнок и родитель — каждый экран в один клик (для жюри и первого знакомства). */
async function DemoScreens({ ctx }: { ctx: AuthContext }) {
  const t = await getTranslations("cabinet");
  const familyChildId = await getDemoFamilyChildId(ctx);
  const tiles = [
    { key: "specialist", icon: ClipboardCheck, href: "/app?tour=1", tint: "bg-denim/10 text-denim" },
    { key: "kid", icon: Gamepad2, href: "/kid/play", tint: "bg-[#2f7f76]/10 text-[#2f7f76]" },
    ...(familyChildId
      ? [{ key: "parent", icon: HeartHandshake, href: `/app/children/${familyChildId}/family/preview`, tint: "bg-[#a8533a]/10 text-[#8f4430]" }]
      : []),
  ] as const;
  return (
    <section aria-labelledby="demo-screens-title" data-testid="demo-screens" className="rounded-3xl border bg-card p-4 shadow-sm sm:p-5">
      <h2 id="demo-screens-title" className="font-display text-lg font-bold">
        {t("dashboard.demoScreens.title")}
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">{t("dashboard.demoScreens.lead")}</p>
      <ul className="mt-4 grid gap-3 md:grid-cols-3">
        {tiles.map(({ key, icon: Icon, href, tint }) => (
          <li key={key}>
            <Link
              href={href}
              data-testid={`demo-screen-${key}`}
              className="group flex h-full min-h-24 items-start gap-3 rounded-2xl border bg-background p-4 transition-colors hover:border-foreground/25 hover:bg-secondary/60"
            >
              <span className={cn("flex size-11 shrink-0 items-center justify-center rounded-xl", tint)}>
                <Icon className="size-5" aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1 font-semibold">
                  {t(`dashboard.demoScreens.${key}.title`)}
                  <ChevronRight className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" aria-hidden />
                </span>
                <span className="mt-0.5 block text-sm leading-snug text-muted-foreground">{t(`dashboard.demoScreens.${key}.text`)}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default async function DashboardPage() {
  const ctx = await requireAuth();
  const [t, locale] = await Promise.all([getTranslations("cabinet"), getAppLocale()]);
  // Одно «сейчас» на запрос: секции и кэш напоминаний используют один и тот же объект.
  const now = new Date();
  const childCount = await countChildren(ctx);
  // «вторник, 8 декабря» / «8 желтоқсан, сейсенбі» / «Tuesday 8 December»
  const day = dateFormatter(locale, { weekday: "long", day: "numeric", month: "long" }).format(now);
  const name = ctx.user.name.trim() || ctx.user.email;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <section className="felt relative flex min-h-36 items-center overflow-hidden rounded-3xl bg-peach-soft px-5 py-6 sm:min-h-40 sm:px-8 sm:py-8">
        <div className="relative max-w-[calc(100%-6rem)] sm:max-w-[calc(100%-10rem)]">
          <p className="text-sm font-medium text-foreground/75 first-letter:uppercase">
            {t("dashboard.subtitle", { date: day, org: ctx.org.name })}
          </p>
          <h1 className="mt-1.5 font-display text-2xl leading-tight font-bold tracking-tight sm:text-3xl">
            {t(`greeting.${greetingKey(now)}`, { name })}
          </h1>
        </div>
        <div className="pointer-events-none absolute right-3 -bottom-2 w-20 sm:right-8 sm:w-[6.5rem]" aria-hidden>
          <CoachImage coach="bear" alt="" breathe priority sizes="112px" />
        </div>
      </section>

      {ctx.org.isDemo && childCount > 0 && (
        <Suspense fallback={<CardSkeleton rows={1} />}>
          <DemoScreens ctx={ctx} />
        </Suspense>
      )}

      {childCount === 0 ? (
        <Welcome />
      ) : (
        <>
          <Suspense fallback={<StatsSkeleton />}>
            <StatsRow ctx={ctx} now={now} />
          </Suspense>
          <div className="grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:items-start">
            <Suspense fallback={<CardSkeleton rows={2} />}>
              <TodaySection ctx={ctx} now={now} locale={locale} />
            </Suspense>
            <Suspense fallback={<CardSkeleton rows={3} />}>
              <RemindersSection ctx={ctx} now={now} locale={locale} />
            </Suspense>
          </div>
        </>
      )}

      <Suspense fallback={<CardSkeleton rows={4} />}>
        <ActivitySection ctx={ctx} now={now} locale={locale} />
      </Suspense>
    </div>
  );
}
