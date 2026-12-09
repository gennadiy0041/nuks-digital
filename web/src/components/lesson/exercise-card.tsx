"use client";

import { useLocale, useTranslations } from "next-intl";
import { AlertTriangle, CheckCircle2, Hand, Package, ShieldCheck } from "lucide-react";
import { DemoContentBadge } from "@/components/ai-badge";
import { CoachImage } from "@/components/coach-image";
import { DifficultyDots, RoleBadge } from "@/components/lesson/bits";
import { CountdownTimer } from "@/components/lesson/lesson-timer";
import type { RunnerItem } from "@/components/lesson/runner-types";
import { COACHES, coachName } from "@/lib/coaches";
import { formatPercent } from "@/lib/format";

/**
 * Текущее упражнение на экране специалиста: тренер, название, таймер, инструкция, оборудование,
 * меры безопасности, крупный блок «Остановить, если», адаптации.
 */
export function ExerciseCard({
  item,
  number,
  total,
  showScores,
  timerEnabled,
}: {
  item: RunnerItem;
  number: number;
  total: number;
  showScores: boolean;
  timerEnabled: boolean;
}) {
  const t = useTranslations("lesson");
  const locale = useLocale();
  const coach = COACHES[item.coach];

  return (
    <article aria-labelledby="exercise-title" className="overflow-hidden rounded-3xl border bg-card shadow-xs">
      <div className="flex flex-col gap-4 p-4 sm:flex-row sm:items-start sm:p-6">
        <div className="flex min-w-0 flex-1 gap-4">
          <div
            className="w-20 shrink-0 self-start overflow-hidden rounded-2xl p-1 sm:w-28"
            style={{ backgroundColor: coach.soft }}
          >
            <CoachImage coach={item.coach} sizes="112px" alt={coachName(item.coach, locale)} />
          </div>
          <div className="min-w-0 space-y-2">
            <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
              <span className="font-semibold text-foreground">{t("run.stationOf", { n: number, total })}</span>
              <RoleBadge role={item.role} label={t(`roles.${item.role}`)} />
            </div>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <h2 id="exercise-title" className="font-display text-xl leading-tight font-bold tracking-tight sm:text-2xl">
                {item.name}
              </h2>
              <DemoContentBadge />
            </div>
            <p className="text-sm text-muted-foreground">
              <span className="font-medium text-foreground">{t("run.card.goal")}:</span> {item.goal}
            </p>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
              <span>{t("units.minutes", { count: item.durationMin })}</span>
              <span className="inline-flex items-center gap-1.5">
                <DifficultyDots value={item.difficulty} label={t("units.difficulty", { value: item.difficulty })} />
                <span aria-hidden>{t("units.difficulty", { value: item.difficulty })}</span>
              </span>
              {showScores && (
                <span className="font-semibold text-foreground tabular-nums">
                  {t("units.forecast", { value: formatPercent(item.predicted) })}
                </span>
              )}
            </div>
            {item.kidDoneAt && (
              <p className="inline-flex items-center gap-1.5 rounded-full bg-success-soft px-3 py-1 text-sm font-semibold">
                <CheckCircle2 className="size-4 text-success" aria-hidden />
                {t("run.kidDone")}
              </p>
            )}
          </div>
        </div>
        <CountdownTimer key={item.id} durationSec={Math.max(1, item.durationMin) * 60} disabled={!timerEnabled} />
      </div>

      {item.adaptations.length > 0 && (
        <div className="mx-4 mb-4 space-y-2 sm:mx-6">
          {item.adaptations.map((a, i) => (
            <div
              key={i}
              className="flex gap-3 rounded-2xl border border-ai/25 bg-ai-soft px-4 py-3 text-sm leading-snug"
            >
              <Hand className="mt-0.5 size-5 shrink-0 text-ai" aria-hidden />
              <p>{a}</p>
            </div>
          ))}
        </div>
      )}

      <div className="grid gap-5 border-t p-4 sm:p-6 md:grid-cols-2">
        <div className="space-y-5">
          <div>
            <h3 className="mb-2 text-sm font-bold tracking-wide text-muted-foreground uppercase">
              {t("run.card.instruction")}
            </h3>
            <ol className="space-y-2.5">
              {item.instructions.map((step, i) => (
                <li key={i} className="flex gap-3 leading-snug">
                  <span className="grid size-7 shrink-0 place-items-center rounded-full bg-secondary text-sm font-bold tabular-nums">
                    {i + 1}
                  </span>
                  <span className="pt-0.5">{step}</span>
                </li>
              ))}
            </ol>
          </div>
          <div className="flex gap-3 rounded-2xl bg-secondary/60 p-3 text-sm">
            <Package className="mt-0.5 size-5 shrink-0 text-muted-foreground" aria-hidden />
            <p>
              <span className="font-semibold">{t("run.card.equipment")}:</span> {item.equipment}
            </p>
          </div>
        </div>

        <div className="space-y-4">
          <div className="rounded-2xl border-2 border-destructive/40 bg-danger-soft p-4">
            <h3 className="flex items-center gap-2 font-bold text-destructive">
              <AlertTriangle className="size-5 shrink-0" aria-hidden />
              {t("run.card.stopIf")}
            </h3>
            <ul className="mt-2 space-y-1.5 text-sm leading-snug">
              {item.stopSignals.map((s, i) => (
                <li key={i} className="flex gap-2">
                  <span className="mt-[7px] size-1.5 shrink-0 rounded-full bg-destructive" aria-hidden />
                  <span>{s}</span>
                </li>
              ))}
            </ul>
          </div>
          {item.safety.length > 0 && (
            <div>
              <h3 className="mb-2 flex items-center gap-2 text-sm font-bold tracking-wide text-muted-foreground uppercase">
                <ShieldCheck className="size-4" aria-hidden />
                {t("run.card.safety")}
              </h3>
              <ul className="space-y-1.5 text-sm leading-snug">
                {item.safety.map((s, i) => (
                  <li key={i} className="flex gap-2">
                    <span className="mt-[7px] size-1.5 shrink-0 rounded-full bg-success" aria-hidden />
                    <span>{s}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </article>
  );
}
