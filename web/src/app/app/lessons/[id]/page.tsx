import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ChevronRight } from "lucide-react";
import {
  GAME_THRESHOLDS,
  exerciseText,
  gameSpecialistNote,
  getExercise,
  scoreLabel,
  type GameMetrics,
  type PlanRole,
} from "@nuks/engine";
import { exerciseName, reasonTexts, stopReasonLabels, stopReasonOptions, toLang } from "@/components/lesson/format";
import { LessonRunner } from "@/components/lesson/lesson-runner";
import { Notice } from "@/components/lesson/notice";
import type { LessonStatus, RunnerItem, RunnerRefs } from "@/components/lesson/runner-types";
import { getAppLocale } from "@/i18n/locale";
import { requireAuth } from "@/lib/auth/context";
import { coachForExercise } from "@/lib/coaches";
import { getAccessibleLesson } from "@/lib/dal/access";
import { activeItemsOf, logChildView } from "@/lib/dal/lessons";
import { getSettings } from "@/lib/dal/settings";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("lesson.run");
  return { title: t("title") };
}

const STATUSES: readonly LessonStatus[] = ["draft", "planned", "active", "completed", "cancelled"];

export default async function LessonPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireAuth();
  const { id } = await params;
  const lesson = await getAccessibleLesson(ctx, id);
  const [settings, t, locale] = await Promise.all([getSettings(ctx), getTranslations("lesson"), getAppLocale()]);
  const lang = toLang(locale);
  await logChildView(ctx, lesson.childId, "lesson", { lessonId: lesson.id });

  const status = STATUSES.includes(lesson.status as LessonStatus) ? (lesson.status as LessonStatus) : "planned";
  const items: RunnerItem[] = activeItemsOf(lesson.items).map((it) => {
    const ex = getExercise(it.exerciseId);
    const texts = ex ? exerciseText(ex, lang) : null;
    return {
      id: it.id,
      position: it.position,
      exerciseId: it.exerciseId,
      name: texts?.name ?? exerciseName(it.exerciseId, lang),
      role: it.role as PlanRole,
      coach: coachForExercise(it.exerciseId).key,
      durationMin: ex?.durationMin ?? 0,
      difficulty: ex?.difficulty ?? 0,
      goal: texts?.goal ?? "",
      equipment: texts?.equipment ?? "—",
      instructions: texts?.instructions ?? [],
      // «Нет» в каталоге — «мер нет»; переводы идут по тем же индексам, поэтому сверяемся с русским списком
      safety: (texts?.safety ?? []).filter((_, i) => ex?.safety[i] !== "Нет"),
      stopSignals: texts?.stopSignals ?? [],
      expectedResult: texts?.expectedResult ?? "",
      criterion: texts?.criterion ?? "",
      adaptations: reasonTexts(it.adaptations, lang),
      predicted: it.predicted,
      game: ex?.game ?? null,
      source: it.source === "specialist" ? "specialist" : "ai",
      q: it.q,
      engagement: it.engagement,
      note: it.note,
      stopped: it.stopped,
      stopReason: it.stopReason,
      gameMetrics: (it.gameMetrics ?? null) as GameMetrics | null,
      kidDoneAt: it.kidDoneAt?.toISOString() ?? null,
    };
  });

  const refs: RunnerRefs = {
    scoreLabels: [scoreLabel(0, lang), scoreLabel(1, lang), scoreLabel(2, lang), scoreLabel(3, lang)],
    stopReasons: stopReasonOptions(lang),
    // Записанные причины (в том числе из демо-истории) — чтобы плашка «Остановлено» показала их на языке интерфейса.
    stopReasonLabels: stopReasonLabels(lang, lesson.items.map((it) => it.stopReason)),
    gameNote: gameSpecialistNote(lang),
    thresholds: {
      gonogo: [...GAME_THRESHOLDS.gonogo.q],
      sequence: [...GAME_THRESHOLDS.sequence.q],
    },
  };

  return (
    <div className="space-y-4">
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
              href={`/app/children/${lesson.childId}/plan`}
              className="inline-flex min-h-11 items-center rounded-lg px-1 hover:text-foreground"
            >
              {t("run.toPlan")}
            </Link>
          </li>
        </ol>
      </nav>

      {items.length === 0 ? (
        <Notice
          title={t("run.notFoundItems")}
          text={t("plan.items.emptyText")}
          action={{ href: `/app/children/${lesson.childId}/plan`, label: t("run.toPlan") }}
        />
      ) : (
        <LessonRunner
          key={`${lesson.id}:${status}:${lesson.child.status}`}
          lesson={{
            id: lesson.id,
            childId: lesson.childId,
            childName: lesson.child.displayName,
            status,
            // Отзыв согласия останавливает обработку: экран занятия — только для просмотра (запись отклонит сервер).
            childStatus:
              lesson.child.status === "active" ? "active" : lesson.child.status === "archived" ? "archived" : "stopped",
            plannedFor: lesson.plannedFor.toISOString(),
            startedAt: lesson.startedAt?.toISOString() ?? null,
            completedAt: lesson.completedAt?.toISOString() ?? null,
            currentIndex: lesson.currentIndex,
            kidPairedAt: lesson.kidPairedAt?.toISOString() ?? null,
          }}
          initialItems={items}
          showScores={settings.showScores}
          refs={refs}
        />
      )}
    </div>
  );
}
