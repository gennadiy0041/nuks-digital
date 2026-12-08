"use client";

import { useState, useTransition } from "react";
import { House, Loader2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import type { CoachKey } from "@nuks/engine";
import { assignHomeTaskAction } from "@/app/app/children/[id]/family/actions";
import { DemoBadge } from "@/components/cabinet/demo-badge";
import { CoachImage } from "@/components/coach-image";
import { HOME_NOTE_MAX } from "@/components/parent/rules";
import { Button } from "@/components/ui/button";
import { COACHES } from "@/lib/coaches";
import { cn } from "@/lib/utils";

export interface HomeworkOption {
  id: string;
  name: string;
  coach: CoachKey;
  demo: boolean;
  durationMin: number;
  /** Причины, по которым упражнение сейчас не подходит ребёнку (фильтры безопасности AI-модуля). */
  excluded: string[];
  assigned: boolean;
}

/** «Задать домой»: упражнение из разрешённых центром (карточки), заметка для родителя (необязательно). */
export function HomeworkForm({ childId, options }: { childId: string; options: HomeworkOption[] }) {
  const t = useTranslations("parent.family.homework");
  const tc = useTranslations("parent.common");
  const [picked, setPicked] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!picked) {
      setError(t("pickFirst"));
      document.querySelector<HTMLInputElement>(`input[name="home-exercise-${childId}"]:not(:disabled)`)?.focus();
      return;
    }
    startTransition(async () => {
      try {
        const res = await assignHomeTaskAction(childId, { exerciseId: picked, note });
        if (!res.ok) {
          toast.error(res.error);
          return;
        }
        toast.success(t("assignedToast"));
        setPicked(null);
        setNote("");
        setError(null);
      } catch {
        toast.error(tc("networkError"));
      }
    });
  }

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <fieldset className="space-y-2" aria-describedby={error ? `home-pick-error-${childId}` : undefined}>
        <legend className="mb-2 text-[15px] font-medium">{t("pickLabel")}</legend>
        {/* На планшете карточка во всю ширину — два столбца; на компьютере форма в половине карточки — один. */}
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-1">
          {options.map((o) => {
            const unavailable = o.assigned || o.excluded.length > 0;
            const on = picked === o.id;
            const coach = COACHES[o.coach];
            return (
              <label
                key={o.id}
                className={cn(
                  "flex min-h-16 items-start gap-3 rounded-xl border-2 p-3 transition-colors has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-ring/40",
                  unavailable
                    ? "cursor-not-allowed border-dashed border-border bg-secondary/40"
                    : on
                      ? "cursor-pointer border-primary bg-peach-soft"
                      : "cursor-pointer border-border bg-background hover:border-primary/40",
                )}
              >
                <input
                  type="radio"
                  name={`home-exercise-${childId}`}
                  value={o.id}
                  checked={on}
                  disabled={unavailable}
                  onChange={() => {
                    setPicked(o.id);
                    setError(null);
                  }}
                  className="mt-3 size-4 shrink-0 accent-[var(--primary)]"
                />
                <span className="size-10 shrink-0 overflow-hidden rounded-full" style={{ backgroundColor: coach.soft }}>
                  <CoachImage coach={o.coach} variant="avatar" sizes="40px" alt="" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="font-medium leading-snug">{o.name}</span>
                    {o.demo && <DemoBadge />}
                  </span>
                  <span className="mt-0.5 block text-sm text-muted-foreground">
                    {o.assigned ? t("assigned") : t("minutes", { count: o.durationMin })}
                  </span>
                  {!o.assigned && o.excluded.length > 0 && (
                    <span className="mt-1 block text-sm leading-snug text-foreground/80">
                      <span className="font-medium">{t("excludedTitle")}:</span> {o.excluded.join(" ")}
                    </span>
                  )}
                </span>
              </label>
            );
          })}
        </div>
        {error && (
          <p id={`home-pick-error-${childId}`} role="alert" className="text-sm font-medium text-destructive">
            {error}
          </p>
        )}
      </fieldset>

      <div className="space-y-1.5">
        <label htmlFor={`home-note-${childId}`} className="block text-[15px] font-medium">
          {t("noteLabel")} <span className="font-normal text-muted-foreground">· {t("optional")}</span>
        </label>
        <textarea
          id={`home-note-${childId}`}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={HOME_NOTE_MAX}
          rows={3}
          aria-describedby={`home-note-hint-${childId}`}
          className="block min-h-24 w-full rounded-xl border border-input bg-card px-4 py-3 text-base outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/35"
        />
        <p id={`home-note-hint-${childId}`} className="flex justify-between gap-3 text-sm text-muted-foreground">
          <span>{t("noteHint")}</span>
          <span className="shrink-0 tabular-nums" aria-hidden>
            {note.length}/{HOME_NOTE_MAX}
          </span>
        </p>
      </div>

      <Button type="submit" data-testid="homework-assign" className="h-12 rounded-xl px-5 text-base" disabled={pending}>
        {pending ? <Loader2 className="size-5 animate-spin" aria-hidden /> : <House className="size-5" aria-hidden />}
        {t("assign")}
      </Button>
    </form>
  );
}
