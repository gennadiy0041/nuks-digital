"use client";

import { CloudOff, RefreshCw, RotateCw, Send } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";

/**
 * Спокойная плашка экрана занятия: связи нет (оценки копятся на устройстве), идёт отправка накопленного
 * или отправить не получается. Число ждущих изменений — рядом, без тревожных цветов.
 * Текст подсказки про «Завершить занятие» связан с кнопкой через id (aria-describedby).
 */
export function LessonOfflineBanner({
  offline,
  pending,
  sending,
  stuck,
  hintId,
  onRetry,
  onReload,
}: {
  offline: boolean;
  pending: number;
  sending: boolean;
  stuck: boolean;
  /** id подсказки о завершении занятия (для aria-describedby кнопки «Завершить занятие»). */
  hintId: string;
  onRetry: () => void;
  onReload: () => void;
}) {
  const t = useTranslations("pwa.runner");
  const title = stuck ? t("stuckTitle") : offline ? t("offlineTitle") : t("syncingTitle");
  const Icon = stuck ? RotateCw : offline ? CloudOff : RefreshCw;

  return (
    <section
      data-testid="lesson-offline-banner"
      data-state={stuck ? "stuck" : offline ? "offline" : "syncing"}
      aria-labelledby="lesson-offline-title"
      className="flex flex-col gap-3 rounded-2xl border border-ai/25 bg-ai-soft p-4 sm:flex-row sm:items-center sm:gap-4"
    >
      <div className="flex min-w-0 flex-1 gap-3">
        <Icon
          className={
            !stuck && !offline && sending
              ? "mt-0.5 size-6 shrink-0 text-ai motion-safe:animate-spin motion-safe:[animation-duration:2s]"
              : "mt-0.5 size-6 shrink-0 text-ai"
          }
          aria-hidden
        />
        <div className="min-w-0 space-y-1">
          <p id="lesson-offline-title" role="status" className="leading-snug font-semibold text-balance">
            {title}
          </p>
          {stuck ? (
            <p className="text-sm leading-snug text-foreground/80">{t("stuckText")}</p>
          ) : (
            offline && <p className="hidden text-sm leading-snug text-foreground/80 sm:block">{t("offlineText")}</p>
          )}
          <p id={hintId} className="text-sm leading-snug text-foreground/80">
            {offline ? t("completeWaitOnline") : t("completeWaitQueue")}
          </p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2 sm:flex-col sm:items-end lg:flex-row lg:items-center">
        {pending > 0 && (
          <span
            data-testid="lesson-offline-pending"
            className="inline-flex min-h-9 items-center rounded-full bg-card px-3 text-sm font-semibold tabular-nums text-ai shadow-xs"
          >
            {t("pending", { count: pending })}
          </span>
        )}
        {stuck ? (
          <Button variant="outline" className="h-11 rounded-xl bg-card px-4" onClick={onReload}>
            <RotateCw aria-hidden />
            {t("reload")}
          </Button>
        ) : (
          !offline &&
          pending > 0 &&
          !sending && (
            <Button variant="outline" className="h-11 rounded-xl bg-card px-4" onClick={onRetry}>
              <Send aria-hidden />
              {t("retryNow")}
            </Button>
          )
        )}
      </div>
    </section>
  );
}
