import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { PlayCircle, RefreshCw } from "lucide-react";
import { domainName, getExercise, isManual, manualCardText, type PlanRole } from "@nuks/engine";
import { AiBadge } from "@/components/ai-badge";
import { exerciseName, reasonTexts, toLang } from "@/components/lesson/format";
import { Notice } from "@/components/lesson/notice";
import { PlanItems, RebuildPlanButton } from "@/components/lesson/plan-items";
import {
  PlanCandidates,
  PlanDecisions,
  PlanExcluded,
  PlanStages,
  type CandidateRow,
  type DecisionView,
  type ExcludedView,
  type StagesView,
} from "@/components/lesson/plan-sections";
import type { PlanItemView } from "@/components/lesson/plan-types";
import { Button } from "@/components/ui/button";
import { getAppLocale } from "@/i18n/locale";
import { requireAuth } from "@/lib/auth/context";
import { coachForExercise } from "@/lib/coaches";
import { getAccessibleChild } from "@/lib/dal/access";
import {
  activeItemsOf,
  alternativesByItem,
  candidateReasons,
  getOrCreatePlannedLesson,
  logChildView,
} from "@/lib/dal/lessons";
import { planFromJson } from "@/lib/engine-adapter";
import { formatDateTime } from "@/lib/format";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("lesson.plan");
  return { title: t("title") };
}

const DECISION_TYPES = new Set(["accept", "replace", "remove", "restore", "reset"]);

export default async function PlanPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireAuth();
  const { id } = await params;
  const child = await getAccessibleChild(ctx, id);
  const t = await getTranslations("lesson");
  const locale = await getAppLocale();
  const lang = toLang(locale);

  if (child.status !== "active") {
    return <Notice coach="turtle" headingLevel={2} title={t("plan.stopped.title")} text={t("plan.stopped.text")} />;
  }

  const result = await getOrCreatePlannedLesson(ctx, child.id);
  await logChildView(ctx, child.id, "plan");
  if (result.needsAssessment) {
    return (
      <Notice
        headingLevel={2}
        title={t("plan.needsAssessment.title")}
        text={t("plan.needsAssessment.text")}
        action={{ href: `/app/children/${child.id}/assessment`, label: t("plan.needsAssessment.cta") }}
      />
    );
  }

  const { lesson, context, stale } = result;
  const stored = planFromJson(lesson.plan);
  // Черновик и назначенное занятие на этой странице ведут себя одинаково: план можно менять до старта.
  const status = lesson.status === "active" ? "active" : "planned";
  const showScores = context.settings.showScores;
  const alternatives =
    status === "planned" ? alternativesByItem(context.input, lesson.plan, lesson.items) : new Map<string, never[]>();
  const active = activeItemsOf(lesson.items);

  const items: PlanItemView[] = lesson.items.map((it) => {
    const ex = getExercise(it.exerciseId);
    const original = stored.items[it.position];
    return {
      id: it.id,
      position: it.position,
      exerciseId: it.exerciseId,
      name: exerciseName(it.exerciseId, lang),
      role: it.role as PlanRole,
      coach: coachForExercise(it.exerciseId).key,
      durationMin: ex?.durationMin ?? 0,
      difficulty: ex?.difficulty ?? 0,
      p: it.predicted,
      reasons: reasonTexts(it.reasons, lang, true),
      adaptations: reasonTexts(it.adaptations, lang),
      source: it.source === "specialist" ? "specialist" : "ai",
      accepted: it.decision === "accepted",
      removed: it.removed,
      replacedFrom:
        it.source === "specialist" && original && original.exerciseId !== it.exerciseId
          ? exerciseName(original.exerciseId, lang)
          : null,
      isGame: ex?.slot === "game",
      alternatives: (alternatives.get(it.id) ?? []).map((c) => {
        const alt = getExercise(c.exerciseId);
        return {
          exerciseId: c.exerciseId,
          name: exerciseName(c.exerciseId, lang),
          coach: coachForExercise(c.exerciseId).key,
          p: c.P,
          durationMin: alt?.durationMin ?? 0,
          difficulty: alt?.difficulty ?? 0,
          reasons: reasonTexts(candidateReasons(c, context.input), lang, true),
          adaptations: reasonTexts(c.adaptations, lang),
        };
      }),
    };
  });

  const stages: StagesView = {
    assessments: stored.stages.data.assessments,
    sessions: stored.stages.data.sessions,
    results: stored.stages.data.results,
    excluded: stored.stages.safety.excluded,
    total: stored.stages.safety.total,
    excludedNames: stored.stages.safety.excludedIds.map((exId) => exerciseName(exId, lang)),
    priorities: stored.stages.needs.priorities.map((d) => ({
      code: d,
      name: domainName(d, lang, true),
      level: stored.stages.needs.levels[d],
    })),
    avg: stored.stages.needs.avg,
    target: stored.stages.difficulty.target,
    count: active.length,
    minutes: active.reduce((s, it) => s + (getExercise(it.exerciseId)?.durationMin ?? 0), 0),
    limit: stored.limitMin,
    fatigue: child.constraints.includes("fatigue") && 20 < context.settings.sessionMin,
  };

  const excluded: ExcludedView[] = stored.excluded
    .map((e) => {
      const ex = getExercise(e.exerciseId);
      return {
        exerciseId: e.exerciseId,
        name: exerciseName(e.exerciseId, lang),
        reasons: reasonTexts(e.reasons, lang),
        manual: ex ? isManual(ex) : false,
      };
    })
    .sort((a, b) => Number(a.manual) - Number(b.manual));

  const inPlan = new Set(active.map((it) => it.exerciseId));
  const candidates: CandidateRow[] = stored.candidates.map((c) => ({
    exerciseId: c.exerciseId,
    name: exerciseName(c.exerciseId, lang),
    p: c.P,
    needFit: c.needFit,
    diffFit: c.diffFit,
    variety: c.variety,
    eng: c.eng,
    score: c.score,
    inPlan: inPlan.has(c.exerciseId),
  }));

  const decisions: DecisionView[] = lesson.decisions
    .filter((d) => DECISION_TYPES.has(d.type))
    .slice(-12)
    .reverse()
    .map((d) => ({
      id: d.id,
      type: d.type as DecisionView["type"],
      from: d.fromExercise ? exerciseName(d.fromExercise, lang) : null,
      to: d.toExercise ? exerciseName(d.toExercise, lang) : null,
      at: d.createdAt,
    }));

  return (
    <div className="space-y-6 lg:space-y-8">
      <header className="space-y-2">
        <AiBadge />
        <h2 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">{t("plan.title")}</h2>
        <p className="text-muted-foreground">
          {lesson.status === "draft"
            ? t("plan.subtitleDraft")
            : t("plan.subtitle", { date: formatDateTime(lesson.plannedFor, { locale }) })}
        </p>
      </header>

      {stale && status === "planned" && (
        <div
          role="status"
          className="flex flex-col gap-3 rounded-2xl border border-warning/40 bg-warning-soft p-4 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex gap-3">
            <RefreshCw className="mt-0.5 size-5 shrink-0 text-warning" aria-hidden />
            <div>
              <p className="font-semibold">{t("plan.stale.title")}</p>
              <p className="text-sm">{t("plan.stale.text")}</p>
            </div>
          </div>
          <RebuildPlanButton lessonId={lesson.id} />
        </div>
      )}

      {status === "active" && (
        <div className="flex flex-col gap-3 rounded-2xl border border-ai/30 bg-ai-soft p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex gap-3">
            <PlayCircle className="mt-0.5 size-5 shrink-0 text-ai" aria-hidden />
            <div>
              <p className="font-semibold">{t("plan.active.title")}</p>
              <p className="text-sm">{t("plan.active.text")}</p>
            </div>
          </div>
          <Button asChild variant="outline" className="h-11 rounded-xl bg-card px-4">
            <Link href={`/app/lessons/${lesson.id}`}>{t("plan.start.continue")}</Link>
          </Button>
        </div>
      )}

      <PlanStages stages={stages} />

      <PlanItems
        lessonId={lesson.id}
        status={status}
        showScores={showScores}
        items={items}
        limitMin={stored.limitMin}
        notes={reasonTexts(stored.notes, lang)}
      />

      <PlanExcluded items={excluded} manualText={manualCardText(lang)} />

      {showScores && <PlanCandidates rows={candidates} weights={context.settings.weights} />}

      <PlanDecisions decisions={decisions} />
    </div>
  );
}
