"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { ArrowLeftRight, ArrowRight, CheckCircle2, CircleAlert, Loader2, UserRound } from "lucide-react";
import { useTranslations } from "next-intl";
import { transferChildAction } from "@/app/app/team/transfer/actions";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";

export interface TransferChild {
  id: string;
  displayName: string;
  status: string;
  specialistId: string | null;
  specialistName: string | null;
}

export interface TransferMember {
  id: string;
  name: string;
  role: "owner" | "admin" | "member";
  title: string | null;
  childrenCount: number;
}

interface Done {
  childId: string;
  childName: string;
  toName: string;
  lessonsMoved: number;
}

/**
 * Передача ребёнка: выбрать ребёнка (можно передать ?child=) и нового ведущего специалиста.
 * Итог показывается до отправки («Алина: А → Б»); после — ссылка на профиль ребёнка.
 */
export function TransferForm({
  items,
  members,
  initialChildId,
}: {
  items: TransferChild[];
  members: TransferMember[];
  initialChildId: string | null;
}) {
  const t = useTranslations("team");
  const [childId, setChildId] = useState(initialChildId ?? "");
  const [toId, setToId] = useState("");
  const [done, setDone] = useState<Done | null>(null);
  const [error, setError] = useState<{ message: string; lessonId?: string } | null>(null);
  const [touched, setTouched] = useState(false);
  const [pending, startTransition] = useTransition();
  const doneRef = useRef<HTMLDivElement>(null);

  // Форма сменяется итогом — переводим фокус на него (клавиатура и скринридер не теряются).
  useEffect(() => {
    if (done) doneRef.current?.focus();
  }, [done]);

  const child = items.find((c) => c.id === childId) ?? null;
  const to = members.find((m) => m.id === toId) ?? null;
  const statusLabel = (status: string) =>
    status === "archived" ? t("members.status.archived") : status === "stopped" ? t("members.status.stopped") : null;

  function pickChild(id: string) {
    setChildId(id);
    setError(null);
    setDone(null);
    const next = items.find((c) => c.id === id);
    if (next && next.specialistId === toId) setToId("");
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setTouched(true);
    if (!child || !to) {
      requestAnimationFrame(() => document.getElementById(!child ? "transfer-child" : "transfer-to-first")?.focus());
      return;
    }
    setError(null);
    startTransition(async () => {
      const res = await transferChildAction({ childId: child.id, toMemberId: to.id });
      if (res.ok) {
        setDone({ childId: res.childId, childName: res.childName, toName: res.toName, lessonsMoved: res.lessonsMoved });
        setToId("");
      } else {
        setError({ message: res.error, lessonId: res.lessonId });
      }
    });
  }

  if (done) {
    return (
      <div ref={doneRef} tabIndex={-1} className="space-y-4 outline-none" data-testid="team-transfer-done">
        <div role="status" className="flex items-start gap-3 rounded-xl border border-success/30 bg-success-soft/70 p-4">
          <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-success" aria-hidden />
          <div className="min-w-0 space-y-1">
            <p className="font-semibold">{t("transfer.done", { child: done.childName, to: done.toName })}</p>
            {done.lessonsMoved > 0 && <p className="text-sm">{t("transfer.lessonsMoved", { count: done.lessonsMoved })}</p>}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild className="h-11 rounded-xl px-5">
            <Link href={`/app/children/${encodeURIComponent(done.childId)}`}>
              <UserRound className="size-4" aria-hidden />
              {t("transfer.openChild")}
            </Link>
          </Button>
          <Button
            type="button"
            variant="outline"
            className="h-11 rounded-xl px-5"
            onClick={() => {
              setDone(null);
              setChildId("");
            }}
          >
            <ArrowLeftRight className="size-4" aria-hidden />
            {t("transfer.another")}
          </Button>
        </div>
      </div>
    );
  }

  const childMissing = touched && !child;
  const toMissing = touched && !!child && !to;

  return (
    <form onSubmit={submit} noValidate className="space-y-6">
      <div className="space-y-1.5">
        <Label htmlFor="transfer-child" className="text-[15px] font-semibold">
          {t("transfer.child")}
        </Label>
        <Select value={childId} onValueChange={pickChild}>
          <SelectTrigger
            id="transfer-child"
            data-testid="team-transfer-child"
            aria-invalid={childMissing || undefined}
            aria-describedby={childMissing ? "transfer-child-error" : child ? "transfer-child-lead" : undefined}
            className="h-12 w-full rounded-xl bg-card text-base data-[size=default]:h-12 sm:max-w-md"
          >
            <SelectValue placeholder={t("transfer.childPlaceholder")} />
          </SelectTrigger>
          <SelectContent>
            {items.map((c) => (
              <SelectItem key={c.id} value={c.id} className="min-h-11">
                {c.displayName}
                {statusLabel(c.status) ? ` · ${statusLabel(c.status)}` : ""}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {childMissing && (
          <p id="transfer-child-error" className="flex items-center gap-1.5 text-sm font-medium text-destructive">
            <CircleAlert className="size-4" aria-hidden />
            {t("transfer.pickChild")}
          </p>
        )}
        {child && (
          <p id="transfer-child-lead" className="text-sm text-muted-foreground">
            {child.specialistName ? t("transfer.currentLead", { name: child.specialistName }) : t("transfer.noLead")}
          </p>
        )}
      </div>

      <fieldset aria-describedby={toMissing ? "transfer-to-error" : undefined}>
        <legend className="mb-2 text-[15px] font-semibold">{t("transfer.to")}</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {members.map((m, i) => {
            const isCurrent = !!child && child.specialistId === m.id;
            return (
              <label
                key={m.id}
                className={cn(
                  "flex min-h-16 items-start gap-3 rounded-xl border-2 border-border bg-card p-3.5 transition-colors",
                  isCurrent || !child
                    ? "cursor-not-allowed opacity-60"
                    : "cursor-pointer hover:border-[#d9b99c] has-[:checked]:border-primary has-[:checked]:bg-peach-soft",
                  "has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-ring/40",
                )}
              >
                <input
                  id={i === 0 ? "transfer-to-first" : undefined}
                  type="radio"
                  name="transfer-to"
                  value={m.id}
                  checked={toId === m.id}
                  disabled={isCurrent || !child}
                  onChange={() => {
                    setToId(m.id);
                    setError(null);
                  }}
                  data-testid="team-transfer-member"
                  data-member-name={m.name}
                  className="mt-0.5 size-5 shrink-0 accent-[#a8533a]"
                />
                <span className="min-w-0">
                  <span className="block font-semibold leading-tight">
                    {m.name}
                    {isCurrent && <span className="ml-2 text-sm font-normal text-muted-foreground">· {t("transfer.leadsNow")}</span>}
                  </span>
                  <span className="mt-0.5 block text-sm leading-snug text-muted-foreground">
                    {t(`roleTitles.${m.role}`)}
                    {m.title ? ` · ${m.title}` : ""}
                  </span>
                  <span className="mt-0.5 block text-sm text-muted-foreground">{t("members.children", { count: m.childrenCount })}</span>
                </span>
              </label>
            );
          })}
        </div>
        {toMissing && (
          <p id="transfer-to-error" className="mt-2 flex items-center gap-1.5 text-sm font-medium text-destructive">
            <CircleAlert className="size-4" aria-hidden />
            {t("transfer.pickMember")}
          </p>
        )}
      </fieldset>

      {child && to && (
        <div className="rounded-xl bg-secondary/60 p-4" aria-live="polite">
          <p className="text-sm font-semibold text-muted-foreground">{t("transfer.summary")}</p>
          <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[15px]">
            <span className="font-semibold">{child.displayName}:</span>
            <span>{child.specialistName ?? t("transfer.nobody")}</span>
            <ArrowRight className="size-4 text-primary" aria-hidden />
            <span className="sr-only">→</span>
            <span className="font-semibold">{to.name}</span>
          </p>
        </div>
      )}

      {error && (
        <div role="alert" className="flex items-start gap-2.5 rounded-xl border border-destructive/25 bg-danger-soft px-4 py-3 text-[15px]">
          <CircleAlert className="mt-0.5 size-5 shrink-0 text-destructive" aria-hidden />
          <div className="min-w-0 space-y-1">
            <p className="font-medium text-[#8f3424]">{error.message}</p>
            {error.lessonId && (
              <Link href={`/app/lessons/${encodeURIComponent(error.lessonId)}`} className="inline-flex min-h-11 items-center gap-1 font-semibold underline underline-offset-4">
                {t("transfer.openLesson")}
                <ArrowRight className="size-4" aria-hidden />
              </Link>
            )}
          </div>
        </div>
      )}

      <Button type="submit" className="h-12 rounded-xl px-6 text-[15px]" disabled={pending} data-testid="team-transfer-submit">
        {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <ArrowLeftRight className="size-4" aria-hidden />}
        {pending ? t("transfer.submitting") : t("transfer.submit")}
      </Button>
    </form>
  );
}
