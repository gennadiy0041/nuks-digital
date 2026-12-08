"use client";

import { useState, useTransition } from "react";
import { CheckCircle2, Loader2, PartyPopper } from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { markHomeTaskDoneAction } from "@/app/parent/actions";
import { cn } from "@/lib/utils";

/**
 * Большая кнопка «Мы сделали» (≥ 56 px). После отметки — спокойное «Сегодня сделали» (одна отметка в день).
 * Кнопка не становится disabled, а получает aria-disabled: фокус остаётся на месте, скринридер слышит новое состояние.
 */
export function DoneButton({
  childId,
  taskId,
  taskName,
  doneToday,
  disabledReason,
}: {
  childId: string;
  taskId: string;
  /** Название упражнения — в имени кнопки для скринридера («Мы сделали: Цапля»). */
  taskName: string;
  doneToday: boolean;
  /** Почему отмечать нельзя (обработка остановлена, предпросмотр) — кнопка неактивна, причина видна рядом. */
  disabledReason?: string;
}) {
  const t = useTranslations("parent.view.home");
  const tc = useTranslations("parent.common");
  const [pending, startTransition] = useTransition();
  const [justDone, setJustDone] = useState(false);
  const done = doneToday || justDone;
  const inactive = done || pending || !!disabledReason;
  const reasonId = `done-reason-${taskId}`;

  function mark() {
    if (inactive) return;
    startTransition(async () => {
      try {
        const res = await markHomeTaskDoneAction(childId, taskId);
        if (!res.ok) {
          toast.error(res.error);
          return;
        }
        setJustDone(true);
        toast.success(res.created ? t("doneSaved") : t("doneAlready"));
      } catch {
        toast.error(tc("networkError"));
      }
    });
  }

  return (
    <div className="space-y-2">
      <button
        type="button"
        data-testid="homework-done"
        onClick={mark}
        aria-disabled={inactive || undefined}
        aria-label={`${done ? t("doneToday") : t("done")}: ${taskName}`}
        aria-describedby={disabledReason ? reasonId : undefined}
        className={cn(
          "inline-flex min-h-14 w-full items-center justify-center gap-2.5 rounded-2xl px-6 text-lg font-semibold transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50",
          done
            ? "cursor-default border-2 border-success/40 bg-success-soft text-foreground [&_svg]:text-success"
            : disabledReason
              ? "cursor-not-allowed bg-secondary text-muted-foreground"
              : "bg-primary text-primary-foreground shadow-[0_10px_24px_-14px_rgba(168,83,58,0.9)] hover:bg-primary-hover active:translate-y-px",
        )}
      >
        {pending ? (
          <Loader2 className="size-6 animate-spin" aria-hidden />
        ) : done ? (
          <CheckCircle2 className="size-6" aria-hidden />
        ) : (
          <PartyPopper className="size-6" aria-hidden />
        )}
        {done ? t("doneToday") : t("done")}
      </button>
      {disabledReason && !done && (
        <p id={reasonId} className="text-center text-sm text-muted-foreground">
          {disabledReason}
        </p>
      )}
    </div>
  );
}
