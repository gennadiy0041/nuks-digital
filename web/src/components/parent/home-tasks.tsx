import { exerciseText, getExercise } from "@nuks/engine";
import { CalendarCheck, Clock, Hand, House, MessageSquareText, Package, ShieldCheck, TriangleAlert } from "lucide-react";
import { getLocale } from "next-intl/server";
import { DemoBadge } from "@/components/cabinet/demo-badge";
import { CoachImage } from "@/components/coach-image";
import { toLang } from "@/components/lesson/format";
import { CoachLoop } from "@/components/parent/coach-loop";
import { DoneButton } from "@/components/parent/done-button";
import { getParentT } from "@/components/parent/intl";
import { exerciseVideo } from "@/components/parent/media";
import { Bullets, Heading, ParentSection, type HeadingBase } from "@/components/parent/section";
import { COACHES } from "@/lib/coaches";
import type { HomeTaskView } from "@/lib/dal/homework";
import { formatDate } from "@/lib/format";

/**
 * «Задания домой» в кабинете родителя: видео зверушки, инструкция из каталога, меры безопасности,
 * «остановитесь, если», заметка специалиста и большая кнопка «Мы сделали» с последними отметками.
 */
export async function HomeTasksCard({
  childId,
  tasks,
  base,
  childStatus,
  preview,
  now,
}: {
  childId: string;
  tasks: HomeTaskView[];
  base: HeadingBase;
  childStatus: string;
  preview: boolean;
  now: Date;
}) {
  const t = await getParentT("view.home");
  const ready = tasks.filter((task) => task.pausedReasons.length === 0);
  const paused = tasks.filter((task) => task.pausedReasons.length > 0);
  const disabledReason = preview
    ? t("previewDisabled")
    : childStatus === "stopped"
      ? t("stoppedNote")
      : childStatus !== "active"
        ? t("archivedNote")
        : undefined;

  return (
    <ParentSection
      id="home"
      icon={House}
      title={t("title")}
      base={base}
      aside={
        ready.length > 0 ? (
          <span className="inline-flex min-w-8 items-center justify-center rounded-full bg-secondary px-2.5 py-1 text-sm font-semibold">
            <span className="sr-only">{t("countLabel")} </span>
            {ready.length}
          </span>
        ) : undefined
      }
    >
      {tasks.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-2xl bg-secondary/40 px-5 py-8 text-center">
          <div className="w-20" aria-hidden>
            <CoachImage coach="turtle" alt="" sizes="80px" />
          </div>
          <p className="max-w-md text-muted-foreground">{t("empty")}</p>
        </div>
      ) : (
        <div className="space-y-5">
          <div className="space-y-2 text-[15px] leading-relaxed">
            <p>{t("intro")}</p>
            <p className="text-sm text-muted-foreground">{t("catalogNote")}</p>
          </div>
          <ul className="space-y-5">
            {ready.map((task) => (
              <li key={task.taskId}>
                <TaskCard task={task} childId={childId} base={base} disabledReason={disabledReason} now={now} />
              </li>
            ))}
            {paused.map((task) => (
              <li key={task.taskId}>
                <PausedTaskCard task={task} base={base} />
              </li>
            ))}
          </ul>
        </div>
      )}
    </ParentSection>
  );
}

async function TaskCard({
  task,
  childId,
  base,
  disabledReason,
  now,
}: {
  task: HomeTaskView;
  childId: string;
  base: HeadingBase;
  disabledReason?: string;
  now: Date;
}) {
  const [t, locale] = await Promise.all([getParentT("view.home"), getLocale()]);
  const ex = getExercise(task.exerciseId);
  if (!ex) return null;
  const text = exerciseText(ex, toLang(locale));
  const coach = COACHES[task.coach];
  const video = exerciseVideo(task.coach, task.exerciseId);
  const h3 = (base + 1) as 3 | 4;
  const h4 = (base + 2) as 4 | 5;
  const titleId = `task-${task.taskId}-title`;
  const more = task.markCount - task.marks.length;

  return (
    <article aria-labelledby={titleId} className="overflow-hidden rounded-2xl border bg-background">
      <div className="grid @2xl:grid-cols-[minmax(0,19rem)_minmax(0,1fr)]">
        <div className="space-y-2 p-3 @2xl:p-4">
          {video ? (
            <CoachLoop
              mp4={video.mp4}
              webm={video.webm}
              poster={video.poster}
              label={t("video.label", { coach: coach.name, name: text.name })}
              className="mx-auto max-w-[22rem] @2xl:max-w-none"
            />
          ) : (
            <div className="mx-auto max-w-[16rem] rounded-2xl bg-kid-card p-4">
              <CoachImage coach={task.coach} sizes="256px" alt={t("video.still", { coach: coach.name })} />
            </div>
          )}
          {video?.mirrored && <p className="px-1 text-center text-sm text-muted-foreground">{t("mirror")}</p>}
        </div>

        <div className="min-w-0 space-y-4 p-4 pt-1 @2xl:p-5 @2xl:pl-2">
          <header className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <Heading level={h3} id={titleId} className="font-display text-lg leading-snug font-bold tracking-tight @lg:text-xl">
                {text.name}
              </Heading>
              {task.demo && <DemoBadge />}
            </div>
            <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <Clock className="size-4" aria-hidden />
                {t("minutes", { count: ex.durationMin })}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Package className="size-4" aria-hidden />
                {t("equipment", { value: text.equipment })}
              </span>
              <span>{t("coach", { coach: coach.name })}</span>
            </p>
          </header>

          {task.note && (
            <figure className="rounded-xl border-l-4 border-mustard bg-warning-soft/60 px-4 py-3">
              <figcaption className="flex items-center gap-1.5 text-sm font-semibold">
                <MessageSquareText className="size-4 text-primary" aria-hidden />
                {t("noteLabel")}
              </figcaption>
              <blockquote className="mt-1 leading-relaxed whitespace-pre-line">{task.note}</blockquote>
            </figure>
          )}

          <div className="space-y-2">
            <Heading level={h4} className="flex items-center gap-2 font-semibold">
              <Hand className="size-5 text-primary" aria-hidden />
              {t("howTitle")}
            </Heading>
            <ol className="space-y-2">
              {text.instructions.map((step, i) => (
                <li key={i} className="flex gap-3 leading-relaxed">
                  <span className="grid size-7 shrink-0 place-items-center rounded-full bg-peach-soft text-sm font-bold text-primary" aria-hidden>
                    {i + 1}
                  </span>
                  <span className="min-w-0 pt-0.5">{step}</span>
                </li>
              ))}
            </ol>
          </div>

          {text.safety.length > 0 && (
            <div className="space-y-2">
              <Heading level={h4} className="flex items-center gap-2 font-semibold">
                <ShieldCheck className="size-5 text-olive" aria-hidden />
                {t("safetyTitle")}
              </Heading>
              <Bullets items={text.safety} />
            </div>
          )}

          {text.stopSignals.length > 0 && (
            <div className="space-y-2 rounded-xl border border-warning/25 bg-warning-soft p-4">
              <Heading level={h4} className="flex items-center gap-2 font-semibold">
                <TriangleAlert className="size-5 text-warning" aria-hidden />
                {t("stopTitle")}
              </Heading>
              <Bullets items={text.stopSignals} />
              <p className="text-sm leading-relaxed">{t("stopNote")}</p>
            </div>
          )}

          <div className="space-y-3 border-t pt-4">
            <DoneButton
              childId={childId}
              taskId={task.taskId}
              taskName={text.name}
              doneToday={task.doneToday}
              disabledReason={disabledReason}
            />
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                <CalendarCheck className="size-4" aria-hidden />
                {task.marks.length > 0 ? t("marksTitle") : t("marksNone")}
              </span>
              {task.marks.length > 0 && (
                <ul className="flex flex-wrap gap-1.5">
                  {task.marks.map((m) => (
                    <li key={m.id} className="rounded-full bg-success-soft px-2.5 py-0.5 font-medium">
                      {formatDate(m.at, now)}
                    </li>
                  ))}
                  {more > 0 && <li className="px-1 py-0.5 text-muted-foreground">{t("marksMore", { count: more })}</li>}
                </ul>
              )}
            </div>
          </div>
        </div>
      </div>
    </article>
  );
}

/** Задание на паузе (стоп-сигнал, новое ограничение): без видео и инструкции — «пока не делайте». */
async function PausedTaskCard({ task, base }: { task: HomeTaskView; base: HeadingBase }) {
  const t = await getParentT("view.home");
  const coach = COACHES[task.coach];
  return (
    <article className="flex items-start gap-4 rounded-2xl border border-dashed bg-secondary/40 p-4">
      <span className="size-14 shrink-0 overflow-hidden rounded-full" style={{ backgroundColor: coach.soft }}>
        <CoachImage coach={task.coach} variant="avatar" sizes="56px" alt="" />
      </span>
      <div className="min-w-0 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <Heading level={(base + 1) as 3 | 4} className="font-semibold">
            {task.name}
          </Heading>
          {task.demo && <DemoBadge />}
        </div>
        <p className="leading-relaxed text-muted-foreground">{t("paused")}</p>
      </div>
    </article>
  );
}
