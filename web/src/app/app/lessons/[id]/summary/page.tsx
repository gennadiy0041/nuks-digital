import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Award, CalendarClock, ChevronRight, FileText, LineChart, Sparkles } from "lucide-react";
import { z } from "zod";
import {
  BADGES,
  DOMAIN_CODES,
  badgeText,
  domainName,
  formatReason,
  getExercise,
  levelForXp,
  levelName,
  type BadgeKey,
  type DomainCode,
  type Reason,
} from "@nuks/engine";
import { AiBadge, DemoContentBadge } from "@/components/ai-badge";
import { LevelChangeList, type LevelChangeRow } from "@/components/charts/level-change";
import { formatDecimal, Section } from "@/components/lesson/bits";
import { exerciseName, stopReasonFor, toLang } from "@/components/lesson/format";
import { Notice } from "@/components/lesson/notice";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { getAppLocale } from "@/i18n/locale";
import { requireAuth } from "@/lib/auth/context";
import { getAccessibleLesson } from "@/lib/dal/access";
import { activeItemsOf, logChildView } from "@/lib/dal/lessons";
import { getSettings } from "@/lib/dal/settings";
import { formatDate, formatPercent, formatTime } from "@/lib/format";
import { cn } from "@/lib/utils";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("lesson.summary");
  return { title: t("title") };
}

const levelsSchema = z.object(
  Object.fromEntries(DOMAIN_CODES.map((d) => [d, z.number()])) as Record<DomainCode, z.ZodNumber>,
);
const outcomeSchema = z.looseObject({
  journal: z.array(z.looseObject({ code: z.string() })),
  levelsBefore: levelsSchema,
  levelsAfter: levelsSchema,
  xp: z.object({ exercises: z.number(), session: z.number(), streakBonus: z.number(), total: z.number() }),
  newBadges: z.array(z.string()),
  levelBefore: z.number(),
  levelAfter: z.number(),
  streak: z.number(),
  model: z.looseObject({ xp: z.number() }),
});

function StatTile({ label, value, hint }: { label: string; value: React.ReactNode; hint?: string }) {
  return (
    <div className="rounded-2xl border bg-card p-4 shadow-xs">
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">{value}</p>
      {hint && <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

export default async function LessonSummaryPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireAuth();
  const { id } = await params;
  const lesson = await getAccessibleLesson(ctx, id);
  const [t, locale, settings] = await Promise.all([getTranslations("lesson"), getAppLocale(), getSettings(ctx)]);
  const lang = toLang(locale);
  await logChildView(ctx, lesson.childId, "lesson.summary", { lessonId: lesson.id });

  if (lesson.status === "cancelled") {
    return (
      <Notice
        coach="turtle"
        title={t("summary.cancelled")}
        text={t("run.cancelled.text")}
        action={{ href: `/app/children/${lesson.childId}/plan`, label: t("summary.next.plan") }}
      />
    );
  }
  const outcome = outcomeSchema.safeParse(lesson.outcome);
  if (lesson.status !== "completed" || !outcome.success) {
    return (
      <Notice
        title={t("summary.notCompleted")}
        text={t("run.planned.text")}
        action={{ href: `/app/lessons/${lesson.id}`, label: t("summary.backToLesson") }}
      />
    );
  }
  const o = outcome.data;
  const items = activeItemsOf(lesson.items);
  const rated = items.filter((i) => !i.stopped && i.q !== null);
  const stopped = items.filter((i) => i.stopped);
  const avgQ = rated.length > 0 ? rated.reduce((s, i) => s + (i.q ?? 0), 0) / rated.length : null;
  const level = levelForXp(o.model.xp);
  const levelTitle = levelName(level.level, lang) || level.name;
  const badges = o.newBadges
    .filter((key): key is BadgeKey => BADGES.some((b) => b.key === key))
    .map((key) => ({ key, ...badgeText(key, lang) }));
  const levelRows: LevelChangeRow[] = DOMAIN_CODES.map((d) => ({
    domain: d,
    name: domainName(d, lang, true),
    before: o.levelsBefore[d],
    after: o.levelsAfter[d],
  }));
  const journal = o.journal.map((r) => formatReason(r as Reason, lang));
  const doneAt = lesson.completedAt ?? lesson.updatedAt;
  const when = lesson.startedAt
    ? `${formatDate(doneAt, { locale })}, ${formatTime(lesson.startedAt, locale)}–${formatTime(doneAt, locale)}`
    : formatDate(doneAt, { locale });

  const rows = items.map((it) => {
    const status = it.stopped
      ? t("summary.table.stopped", { reason: it.stopReason ? stopReasonFor(it.stopReason, lang) : "—" })
      : it.q !== null
        ? t("summary.table.done")
        : t("summary.table.skipped");
    return {
      id: it.id,
      name: exerciseName(it.exerciseId, lang),
      isDemo: getExercise(it.exerciseId)?.status !== "approved",
      specialist: it.source === "specialist",
      forecast: formatPercent(it.predicted),
      result: it.q !== null && !it.stopped ? t("summary.table.resultValue", { q: it.q, pct: formatPercent(it.q / 3) }) : "—",
      engagement: it.engagement !== null ? `${it.engagement}/5` : "—",
      status,
      stopped: it.stopped,
      skipped: !it.stopped && it.q === null,
      // Заметка специалиста — только здесь, для разбора занятия; в отчёт родителю она не попадает.
      note: it.note?.trim() || null,
    };
  });

  return (
    <div data-tour="lesson-summary" data-testid="summary-root" className="mx-auto max-w-5xl space-y-6">
      <nav aria-label={t("run.breadcrumbs")} className="text-sm text-muted-foreground">
        <ol className="flex flex-wrap items-center gap-1">
          <li>
            <Link href="/app/children" className="inline-flex min-h-11 items-center rounded-lg px-1 hover:text-foreground">
              {t("run.children")}
            </Link>
          </li>
          <li aria-hidden>
            <ChevronRight className="size-4" />
          </li>
          <li>
            <Link
              href={`/app/children/${lesson.childId}`}
              className="inline-flex min-h-11 items-center rounded-lg px-1 hover:text-foreground"
            >
              {lesson.child.displayName}
            </Link>
          </li>
          <li aria-hidden>
            <ChevronRight className="size-4" />
          </li>
          <li>
            <Link
              href={`/app/lessons/${lesson.id}`}
              className="inline-flex min-h-11 items-center rounded-lg px-1 hover:text-foreground"
            >
              {t("run.title")}
            </Link>
          </li>
        </ol>
      </nav>

      <header className="space-y-1">
        <h1 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">{t("summary.title")}</h1>
        <p className="flex items-center gap-2 text-muted-foreground">
          <CalendarClock className="size-4" aria-hidden />
          {t("summary.subtitle", { name: lesson.child.displayName, date: when })}
        </p>
      </header>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile
          label={t("summary.tiles.rated")}
          value={t("summary.tiles.ratedValue", { rated: rated.length, total: items.length })}
        />
        <StatTile label={t("summary.tiles.stopped")} value={stopped.length} />
        <StatTile
          label={t("summary.tiles.avgQ")}
          value={avgQ === null ? "—" : t("summary.tiles.avgQValue", { value: formatDecimal(avgQ, 1, locale) })}
        />
        <StatTile label={t("summary.tiles.xp")} value={`+${o.xp.total} XP`} />
      </div>

      <Section title={t("summary.table.title")}>
        {/* Телефон: карточки; планшет и ноутбук: таблица */}
        <ul className="space-y-2 md:hidden">
          {rows.map((r) => (
            <li key={r.id} className="rounded-2xl border p-3">
              <p className="flex flex-wrap items-center gap-2 font-semibold">
                {r.name}
                {r.isDemo && <DemoContentBadge />}
              </p>
              {r.specialist && <p className="text-xs text-muted-foreground">{t("summary.table.specialist")}</p>}
              <dl className="mt-2 grid grid-cols-3 gap-2 text-sm">
                <div>
                  <dt className="text-xs text-muted-foreground">{t("summary.table.forecast")}</dt>
                  <dd className="tabular-nums">{r.forecast}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">{t("summary.table.result")}</dt>
                  <dd className="font-semibold whitespace-nowrap tabular-nums">{r.result}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">{t("summary.table.engagement")}</dt>
                  <dd className="tabular-nums">{r.engagement}</dd>
                </div>
              </dl>
              <p className={cn("mt-2 text-sm", r.stopped && "font-medium text-destructive", r.skipped && "text-muted-foreground")}>
                {r.status}
              </p>
              {r.note && (
                <p className="mt-2 rounded-xl bg-secondary/60 px-3 py-2 text-sm leading-snug whitespace-pre-line">
                  <span className="font-semibold">{t("summary.table.note")}:</span> {r.note}
                </p>
              )}
            </li>
          ))}
        </ul>
        <div className="hidden overflow-x-auto rounded-xl border md:block">
          <table className="w-full text-sm">
            <thead className="bg-secondary/60 text-left text-xs text-muted-foreground">
              <tr>
                <th scope="col" className="px-3 py-2 font-semibold">
                  {t("summary.table.exercise")}
                </th>
                <th scope="col" className="px-3 py-2 text-right font-semibold">
                  {t("summary.table.forecast")}
                </th>
                <th scope="col" className="px-3 py-2 text-right font-semibold">
                  {t("summary.table.result")}
                </th>
                <th scope="col" className="px-3 py-2 text-right font-semibold">
                  {t("summary.table.engagement")}
                </th>
                <th scope="col" className="px-3 py-2 font-semibold">
                  {t("summary.table.status")}
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-t align-top">
                  <th scope="row" className="px-3 py-2.5 text-left font-medium">
                    <span className="flex flex-wrap items-center gap-2">
                      {r.name}
                      {r.isDemo && <DemoContentBadge />}
                    </span>
                    {r.specialist && (
                      <span className="block text-xs font-normal text-muted-foreground">
                        {t("summary.table.specialist")}
                      </span>
                    )}
                    {r.note && (
                      <span className="mt-1.5 block max-w-prose rounded-lg bg-secondary/60 px-2.5 py-1.5 text-sm leading-snug font-normal whitespace-pre-line">
                        <span className="font-semibold">{t("summary.table.note")}:</span> {r.note}
                      </span>
                    )}
                  </th>
                  <td className="px-3 py-2.5 text-right whitespace-nowrap tabular-nums">{r.forecast}</td>
                  <td className="px-3 py-2.5 text-right font-semibold whitespace-nowrap tabular-nums">{r.result}</td>
                  <td className="px-3 py-2.5 text-right whitespace-nowrap tabular-nums">{r.engagement}</td>
                  <td
                    className={cn(
                      "px-3 py-2.5",
                      r.stopped && "font-medium text-destructive",
                      r.skipped && "text-muted-foreground",
                    )}
                  >
                    {r.status}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>

      <div className="grid gap-6">
        <Section title={t("summary.profile.title")} subtitle={t("summary.profile.subtitle")}>
          <LevelChangeList
            rows={levelRows}
            labels={{
              before: t("summary.profile.before"),
              after: t("summary.profile.after"),
              unchanged: t("summary.profile.unchanged"),
            }}
          />
        </Section>

        <Section title={t("summary.journal.title")} actions={<AiBadge className="text-xs" />}>
          {journal.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("summary.journal.empty")}</p>
          ) : (
            <ul className="space-y-2 text-sm leading-snug">
              {journal.map((line, i) => (
                <li key={i} className="flex gap-2.5 rounded-xl bg-ai-soft/60 px-3 py-2">
                  <Sparkles className="mt-0.5 size-4 shrink-0 text-ai" aria-hidden />
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          )}
        </Section>
      </div>

      {settings.gamification && (
        <Section title={t("summary.rewards.title")}>
          <div className="grid gap-6 md:grid-cols-2">
            <div className="space-y-3">
              <p className="text-2xl font-semibold">{t("summary.rewards.xp", { value: o.xp.total })}</p>
              <ul className="space-y-1 text-sm text-muted-foreground">
                <li>{t("summary.rewards.exercises", { value: o.xp.exercises })}</li>
                {o.xp.session > 0 && <li>{t("summary.rewards.session", { value: o.xp.session })}</li>}
                {o.xp.streakBonus > 0 && <li>{t("summary.rewards.streak", { value: o.xp.streakBonus })}</li>}
              </ul>
              {o.streak > 1 && <p className="text-sm">{t("summary.rewards.streakCount", { count: o.streak })}</p>}
            </div>
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-semibold">{t("summary.rewards.level", { name: levelTitle })}</p>
                {o.levelAfter > o.levelBefore && (
                  <span className="rounded-full bg-success-soft px-2.5 py-0.5 text-xs font-semibold">
                    {t("summary.rewards.levelUp")}
                  </span>
                )}
              </div>
              <Progress
                value={Math.round(level.progress * 100)}
                aria-label={t("summary.rewards.level", { name: levelTitle })}
                className="h-2.5 bg-secondary"
              />
              <p className="text-sm text-muted-foreground">
                {level.next === null
                  ? t("summary.rewards.maxLevel", { xp: o.model.xp })
                  : t("summary.rewards.progress", { xp: o.model.xp, left: level.next - o.model.xp })}
              </p>
              <div>
                <p className="mb-2 text-sm font-semibold">{t("summary.rewards.badges")}</p>
                {badges.length === 0 ? (
                  <p className="text-sm text-muted-foreground">{t("summary.rewards.noBadges")}</p>
                ) : (
                  <ul className="flex flex-wrap gap-2">
                    {badges.map((b) => (
                      <li
                        key={b.key}
                        className="flex items-center gap-2 rounded-2xl border bg-peach-soft px-3 py-2 text-sm"
                        title={b.condition}
                      >
                        <Award className="size-5 text-primary" aria-hidden />
                        <span>
                          <span className="block font-semibold">{b.name}</span>
                          <span className="block text-xs text-muted-foreground">{b.condition}</span>
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </div>
        </Section>
      )}

      <Section title={t("summary.next.title")}>
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
          <Button asChild className="h-12 rounded-xl px-6 text-base">
            <Link href={`/app/children/${lesson.childId}/plan`}>
              <Sparkles aria-hidden />
              {t("summary.next.plan")}
            </Link>
          </Button>
          <Button asChild variant="outline" className="h-12 rounded-xl px-5">
            <Link href={`/app/children/${lesson.childId}/dynamics`}>
              <LineChart aria-hidden />
              {t("summary.next.dynamics")}
            </Link>
          </Button>
          <Button asChild variant="outline" className="h-12 rounded-xl px-5">
            <Link href={`/app/children/${lesson.childId}/report`}>
              <FileText aria-hidden />
              {t("summary.next.report")}
            </Link>
          </Button>
        </div>
      </Section>
    </div>
  );
}
