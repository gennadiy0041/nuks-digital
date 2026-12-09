"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Check, Gamepad2, Loader2, OctagonPause, Star, Undo2 } from "lucide-react";
import type { GameMetrics } from "@nuks/engine";
import type { NoteSaveResult, RunnerItem, RunnerRefs } from "@/components/lesson/runner-types";
import { displayStopReason, type StopReasonOption } from "@/components/lesson/stop-reason";
import { focusWhenReady, useReturnFocus } from "@/components/lesson/use-return-focus";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { formatPercent } from "@/lib/format";
import { cn } from "@/lib/utils";

/** stopped — занятие открыто, но обработка данных остановлена (согласие отозвано): только просмотр. */
export type RatingMode = "planned" | "active" | "readonly" | "stopped";

function capitalize(s: string): string {
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
}

/** Оценка текущего упражнения: q 0–3, вовлечённость 1–5, заметка, «Стоп», показатели мини-игры. */
export function RatingPanel({
  item,
  mode,
  refs,
  onRate,
  onEngage,
  onNote,
  onStop,
  onUnstop,
}: {
  item: RunnerItem;
  mode: RatingMode;
  refs: RunnerRefs;
  onRate: (q: number | null) => void;
  onEngage: (value: number) => void;
  onNote: (note: string) => Promise<NoteSaveResult>;
  onStop: (reason: string, details: string) => Promise<boolean>;
  onUnstop: () => void;
}) {
  const t = useTranslations("lesson.run");
  const editable = mode === "active";
  const [stopOpen, setStopOpen] = useState(false);
  const stopFocus = useReturnFocus();
  const undoRef = useRef<HTMLButtonElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const stopButtonRef = useRef<HTMLButtonElement>(null);
  const qRefs = useRef<(HTMLButtonElement | null)[]>([]);
  /**
   * Нажатая кнопка после действия исчезает («Отменить остановку» → снова «Стоп», «Снять оценку», «Принять оценку N»),
   * и фокус падал на <body>. Здесь — куда перевести фокус, когда придёт новое состояние пункта.
   */
  const focusAfter = useRef<(() => HTMLElement | null) | null>(null);

  useEffect(() => {
    const pick = focusAfter.current;
    if (!pick) return;
    focusAfter.current = null;
    const target = pick();
    if (target) focusWhenReady(target);
  }, [item.stopped, item.q]);

  function rateKeepingFocus(q: number | null, focusQ: number) {
    focusAfter.current = () => qRefs.current[focusQ] ?? null;
    onRate(q);
  }

  return (
    <section aria-labelledby="rating-title" className="space-y-5 rounded-3xl border bg-card p-4 shadow-xs sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2
          id="rating-title"
          ref={headingRef}
          tabIndex={-1}
          className="font-display text-lg font-bold tracking-tight outline-none sm:text-xl"
        >
          {t("rating.title")}
        </h2>
        {editable && !item.stopped && (
          <Button
            ref={stopButtonRef}
            variant="outline"
            data-testid="lesson-stop"
            className="h-11 rounded-xl border-destructive/50 px-4 font-semibold text-destructive hover:bg-danger-soft hover:text-destructive"
            onClick={(e) => {
              stopFocus.remember(e.currentTarget);
              setStopOpen(true);
            }}
          >
            <OctagonPause aria-hidden />
            {t("stop.button")}
          </Button>
        )}
      </div>

      {mode === "planned" && <p className="rounded-xl bg-secondary/70 p-3 text-sm">{t("rating.planned")}</p>}
      {mode === "readonly" && <p className="rounded-xl bg-secondary/70 p-3 text-sm">{t("rating.readOnly")}</p>}
      {mode === "stopped" && <p className="rounded-xl bg-secondary/70 p-3 text-sm">{t("rating.stopped")}</p>}

      <div className="grid gap-3 rounded-2xl bg-secondary/50 p-4 text-sm leading-snug sm:grid-cols-2">
        <div>
          <p className="font-semibold">{t("card.criterion")}</p>
          <p className="mt-0.5">{item.criterion}</p>
        </div>
        <div>
          <p className="font-semibold">{t("card.expected")}</p>
          <p className="mt-0.5">{item.expectedResult}</p>
        </div>
      </div>

      {item.game && (
        <GamePanel
          kind={item.game}
          metrics={item.gameMetrics}
          q={item.q}
          refs={refs}
          editable={editable}
          onApply={(q) => rateKeepingFocus(q, q)}
        />
      )}

      {item.stopped && (
        <div className="flex flex-col gap-3 rounded-2xl border-2 border-destructive/40 bg-danger-soft p-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="font-semibold">{t("stop.stoppedTitle")}</p>
            {item.stopReason && (
              <p className="text-sm">
                {t("stop.stoppedReason", { reason: displayStopReason(item.stopReason, refs.stopReasonLabels) })}
              </p>
            )}
          </div>
          {editable && (
            <Button
              ref={undoRef}
              variant="outline"
              className="h-11 rounded-xl bg-card px-4"
              onClick={() => {
                focusAfter.current = () => stopButtonRef.current;
                onUnstop();
              }}
            >
              <Undo2 aria-hidden />
              {t("stop.undo")}
            </Button>
          )}
        </div>
      )}

      <fieldset className="space-y-2">
        <legend className="mb-2 text-sm font-bold">{t("rating.q")}</legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {refs.scoreLabels.map((label, q) => {
            const selected = item.q === q;
            return (
              <button
                key={q}
                ref={(el) => {
                  qRefs.current[q] = el;
                }}
                type="button"
                data-testid={`lesson-q-${q}`}
                aria-pressed={selected}
                disabled={!editable}
                onClick={() => onRate(q)}
                className={cn(
                  "flex min-h-20 flex-col items-center justify-center gap-1 rounded-2xl border-2 px-2 py-2 text-center transition-colors focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring",
                  selected
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-card hover:border-primary/50 hover:bg-peach-soft",
                  !editable && !selected && "opacity-60",
                  !editable && "cursor-default",
                )}
              >
                <span className="font-display text-2xl leading-none font-bold">{q}</span>
                <span className="text-sm leading-tight font-medium">{label}</span>
              </button>
            );
          })}
        </div>
        {editable && item.q !== null && (
          <button
            type="button"
            onClick={() => rateKeepingFocus(null, item.q ?? 0)}
            className="min-h-11 rounded-lg px-1 text-sm font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
          >
            {t("rating.clearQ")}
          </button>
        )}
      </fieldset>

      <fieldset>
        <legend className="mb-2 text-sm font-bold">{t("rating.engagement")}</legend>
        <div className="flex items-center gap-2">
          <span className="hidden text-xs text-muted-foreground sm:inline">{t("rating.engagementLow")}</span>
          <div className="grid w-full grid-cols-5 gap-2 sm:w-80">
            {[1, 2, 3, 4, 5].map((v) => {
              const selected = item.engagement === v;
              return (
                <button
                  key={v}
                  type="button"
                  data-testid={`lesson-eng-${v}`}
                  aria-pressed={selected}
                  aria-label={t("rating.engagementValue", { value: v })}
                  disabled={!editable}
                  onClick={() => onEngage(v)}
                  className={cn(
                    "min-h-12 rounded-xl border-2 text-lg font-bold tabular-nums transition-colors focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring",
                    selected
                      ? "border-ai bg-ai text-white"
                      : "border-border bg-card hover:border-ai/50 hover:bg-ai-soft",
                    !editable && !selected && "opacity-60",
                    !editable && "cursor-default",
                  )}
                >
                  {v}
                </button>
              );
            })}
          </div>
          <span className="hidden text-xs text-muted-foreground sm:inline">{t("rating.engagementHigh")}</span>
        </div>
        <div className="mt-1 flex justify-between text-xs text-muted-foreground sm:hidden">
          <span>{t("rating.engagementLow")}</span>
          <span>{t("rating.engagementHigh")}</span>
        </div>
      </fieldset>

      <NoteField key={item.id} initial={item.note ?? ""} editable={editable} onSave={onNote} />

      {editable && (
        <StopDialog
          open={stopOpen}
          onOpenChange={setStopOpen}
          reasons={refs.stopReasons}
          // После остановки кнопки «Стоп» уже нет — фокус переходит на «Отменить остановку» в плашке «Остановлено».
          onCloseAutoFocus={(e) => stopFocus.restore(e, () => undoRef.current ?? headingRef.current)}
          onStop={async (reason, details) => {
            const ok = await onStop(reason, details);
            if (ok) setStopOpen(false);
            return ok;
          }}
        />
      )}
    </section>
  );
}

function NoteField({
  initial,
  editable,
  onSave,
}: {
  initial: string;
  editable: boolean;
  onSave: (note: string) => Promise<NoteSaveResult>;
}) {
  const t = useTranslations("lesson.run.rating");
  const tOffline = useTranslations("pwa.runner");
  const [value, setValue] = useState(initial);
  const [saved, setSaved] = useState(initial);
  // queued — без связи: заметка сохранена на устройстве и отправится из очереди.
  const [state, setState] = useState<"idle" | "saving" | "saved" | "queued">("idle");
  const dirty = value.trim() !== saved.trim();

  async function save() {
    if (!dirty || !editable) return;
    setState("saving");
    const result = await onSave(value);
    if (result) {
      setSaved(value);
      setState(result === "queued" ? "queued" : "saved");
    } else {
      setState("idle");
    }
  }

  return (
    <div className="space-y-2">
      <Label htmlFor="lesson-note" className="text-sm font-bold">
        {t("note")}
      </Label>
      <Textarea
        id="lesson-note"
        value={value}
        maxLength={1000}
        rows={2}
        disabled={!editable}
        placeholder={t("notePlaceholder")}
        onChange={(e) => {
          setValue(e.target.value);
          setState("idle");
        }}
        onBlur={save}
        className="min-h-20 rounded-xl text-base"
      />
      <div className="flex min-h-11 items-center gap-3">
        {editable && dirty && (
          <Button variant="secondary" className="h-11 rounded-xl px-4" onClick={save} disabled={state === "saving"}>
            {state === "saving" ? <Loader2 className="animate-spin" aria-hidden /> : <Check aria-hidden />}
            {t("noteSave")}
          </Button>
        )}
        <span aria-live="polite" data-testid="lesson-note-status" className="text-sm text-muted-foreground">
          {state === "saved" && !dirty ? t("noteSaved") : state === "queued" && !dirty ? tOffline("noteQueued") : ""}
        </span>
      </div>
    </div>
  );
}

function StopDialog({
  open,
  onOpenChange,
  onCloseAutoFocus,
  reasons,
  onStop,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCloseAutoFocus: (event: Event) => void;
  reasons: StopReasonOption[];
  onStop: (reason: string, details: string) => Promise<boolean>;
}) {
  const t = useTranslations("lesson.run.stop");
  const options: StopReasonOption[] = [...reasons, { value: "other", label: t("other") }];
  const [reason, setReason] = useState<string>("");
  const [details, setDetails] = useState("");
  const [busy, setBusy] = useState(false);
  const valid = reason !== "" && (reason !== "other" || details.trim() !== "");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!valid || busy) return;
    setBusy(true);
    const ok = await onStop(reason, details);
    setBusy(false);
    if (ok) {
      setReason("");
      setDetails("");
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="max-h-[90dvh] overflow-y-auto rounded-2xl sm:max-w-lg"
        onCloseAutoFocus={onCloseAutoFocus}
      >
        <DialogHeader>
          <DialogTitle className="font-display text-lg">{t("title")}</DialogTitle>
          <DialogDescription>{t("description")}</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <fieldset className="space-y-2">
            <legend className="mb-1 text-sm font-bold">{t("reason")}</legend>
            {options.map((r) => (
              <label
                key={r.value}
                className="flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border-2 px-3 py-2 has-checked:border-primary has-checked:bg-peach-soft"
              >
                <input
                  type="radio"
                  name="stop-reason"
                  value={r.value}
                  checked={reason === r.value}
                  onChange={() => setReason(r.value)}
                  className="size-5 accent-[var(--primary)]"
                />
                <span className="font-medium">{capitalize(r.label)}</span>
              </label>
            ))}
          </fieldset>
          <div className="space-y-2">
            <Label htmlFor="stop-details">{reason === "other" ? t("details") : t("detailsOptional")}</Label>
            <Textarea
              id="stop-details"
              value={details}
              maxLength={500}
              rows={2}
              placeholder={t("detailsPlaceholder")}
              onChange={(e) => setDetails(e.target.value)}
              className="rounded-xl text-base"
            />
          </div>
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" className="h-11 rounded-xl" onClick={() => onOpenChange(false)}>
              {t("cancel")}
            </Button>
            <Button
              type="submit"
              data-testid="lesson-stop-confirm"
              className="h-11 rounded-xl bg-destructive px-5 text-white hover:bg-destructive/90"
              disabled={!valid || busy}
            >
              {busy ? <Loader2 className="animate-spin" aria-hidden /> : <OctagonPause aria-hidden />}
              {t("confirm")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function Stars({ value, label }: { value: number; label: string }) {
  return (
    <span className="inline-flex items-center gap-0.5" role="img" aria-label={label}>
      {[1, 2, 3].map((n) => (
        <Star
          key={n}
          className={cn("size-5", n <= value ? "fill-mustard text-mustard" : "text-foreground/25")}
          aria-hidden
        />
      ))}
    </span>
  );
}

function GamePanel({
  kind,
  metrics,
  q,
  refs,
  editable,
  onApply,
}: {
  kind: "gonogo" | "sequence";
  metrics: GameMetrics | null;
  q: number | null;
  refs: RunnerRefs;
  editable: boolean;
  onApply: (q: number) => void;
}) {
  const t = useTranslations("lesson.run.game");
  if (!metrics) {
    return (
      <div className="flex gap-3 rounded-2xl border border-ai/25 bg-ai-soft/60 p-4 text-sm leading-snug">
        <Gamepad2 className="mt-0.5 size-5 shrink-0 text-ai" aria-hidden />
        <div className="space-y-1">
          <p>{t("waiting")}</p>
          <p className="text-muted-foreground">{refs.gameNote}</p>
        </div>
      </div>
    );
  }
  const th = kind === "gonogo" ? refs.thresholds.gonogo : refs.thresholds.sequence;
  const stats: { label: string; value: React.ReactNode }[] =
    metrics.kind === "gonogo"
      ? [
          { label: t("accuracy"), value: formatPercent(metrics.accuracy) },
          { label: t("hits"), value: t("of", { value: metrics.hits, total: metrics.targets }) },
          { label: t("falseAlarms"), value: t("of", { value: metrics.falseAlarms, total: metrics.nonTargets }) },
          { label: t("meanRt"), value: metrics.meanRtMs === null ? "—" : t("ms", { value: metrics.meanRtMs }) },
        ]
      : [
          { label: t("maxChain"), value: metrics.maxChain },
          { label: t("attempts"), value: metrics.attempts },
        ];

  return (
    <div className="space-y-3 rounded-2xl border border-ai/25 bg-ai-soft/60 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-2 font-semibold">
          <Gamepad2 className="size-5 text-ai" aria-hidden />
          {t("title")}
        </p>
        <Stars value={metrics.stars} label={`${t("stars")}: ${metrics.stars} / 3`} />
      </div>
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label} className="rounded-xl bg-card p-3">
            <dt className="text-xs text-muted-foreground">{s.label}</dt>
            <dd className="mt-0.5 text-lg font-bold tabular-nums">{s.value}</dd>
          </div>
        ))}
      </dl>
      <p className="text-sm font-medium">
        {t("suggested", { q: metrics.q, label: refs.scoreLabels[metrics.q] ?? "" })}
      </p>
      <p className="text-xs text-muted-foreground">
        {kind === "gonogo"
          ? t("thresholdsGonogo", { q1: formatPercent(th[0]), q2: formatPercent(th[1]), q3: formatPercent(th[2]) })
          : t("thresholdsSequence", { q1: th[0], q2: th[1], q3: th[2] })}
      </p>
      {q === metrics.q ? (
        <p className="flex items-center gap-1.5 text-sm">
          <Check className="size-4 text-success" aria-hidden />
          {t("applied")}
        </p>
      ) : (
        editable && (
          <Button variant="secondary" className="h-11 rounded-xl bg-card px-4" onClick={() => onApply(metrics.q)}>
            <Check aria-hidden />
            {t("apply", { q: metrics.q })}
          </Button>
        )
      )}
      <p className="text-xs text-muted-foreground">{refs.gameNote}</p>
    </div>
  );
}
