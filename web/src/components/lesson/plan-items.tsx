"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";
import {
  ArrowLeftRight,
  Check,
  ChevronDown,
  Clock,
  Hand,
  Loader2,
  Play,
  RotateCcw,
  Undo2,
  UserRoundCheck,
  Wand2,
  X,
} from "lucide-react";
import {
  acceptAllPlanItemsAction,
  acceptPlanItemAction,
  rebuildPlanAction,
  removePlanItemAction,
  replacePlanItemAction,
  resetPlanAction,
  restorePlanItemAction,
  startLessonFromPlanAction,
} from "@/app/app/children/[id]/plan/actions";
import { DemoContentBadge } from "@/components/ai-badge";
import { CoachImage } from "@/components/coach-image";
import { DifficultyDots, RoleBadge } from "@/components/lesson/bits";
import type { AlternativeView, PlanItemView } from "@/components/lesson/plan-types";
import { useReturnFocus } from "@/components/lesson/use-return-focus";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { COACHES, coachName } from "@/lib/coaches";
import { formatPercent } from "@/lib/format";
import { cn } from "@/lib/utils";

type Result = { ok: true } | { ok: false; error: string };

/** Общий запуск Server Action: ошибка — в тост, успех — колбэк. Страница обновляется через revalidatePath. */
function useAction() {
  const t = useTranslations("lesson");
  const [pending, startTransition] = useTransition();
  const [busy, setBusy] = useState<string | null>(null);
  function run(key: string, action: () => Promise<Result>, after?: () => void) {
    setBusy(key);
    startTransition(async () => {
      try {
        const res = await action();
        if (!res.ok) toast.error(res.error);
        else after?.();
      } catch {
        toast.error(t("errors.generic"));
      } finally {
        setBusy(null);
      }
    });
  }
  return { pending, busy, run };
}

function Spinner({ show, children }: { show: boolean; children: React.ReactNode }) {
  return show ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <>{children}</>;
}

/** Текст адаптации с выделенным «Адаптация:». */
function AdaptationNote({ text }: { text: string }) {
  const i = text.indexOf(":");
  const head = i > 0 && i < 24 ? text.slice(0, i + 1) : null;
  return (
    <div className="flex gap-2 rounded-xl border border-ai/20 bg-ai-soft px-3 py-2 text-sm leading-snug text-foreground">
      <Hand className="mt-0.5 size-4 shrink-0 text-ai" aria-hidden />
      <p>
        {head ? (
          <>
            <span className="font-semibold">{head}</span>
            {text.slice(i + 1)}
          </>
        ) : (
          text
        )}
      </p>
    </div>
  );
}

function ReasonList({ reasons }: { reasons: string[] }) {
  return (
    <ul className="space-y-1.5 text-sm leading-snug">
      {reasons.map((r, i) => (
        <li key={i} className="flex gap-2">
          <span className="mt-[7px] size-1.5 shrink-0 rounded-full bg-ai" aria-hidden />
          <span>{r}</span>
        </li>
      ))}
    </ul>
  );
}

/** Кнопка «Пересобрать план» с подтверждением (для баннера «профиль изменился»). */
export function RebuildPlanButton({ lessonId, className }: { lessonId: string; className?: string }) {
  const t = useTranslations("lesson");
  const { pending, busy, run } = useAction();
  const [open, setOpen] = useState(false);
  const focus = useReturnFocus();
  return (
    <>
      <Button
        className={cn("h-11 rounded-xl px-4", className)}
        onClick={(e) => {
          focus.remember(e.currentTarget);
          setOpen(true);
        }}
        disabled={pending}
      >
        <Spinner show={busy === "rebuild"}>
          <Wand2 aria-hidden />
        </Spinner>
        {t("plan.stale.action")}
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        onCloseAutoFocus={(e) => focus.restore(e)}
        title={t("plan.items.rebuildTitle")}
        text={t("plan.items.rebuildText")}
        onConfirm={() => run("rebuild", () => rebuildPlanAction({ lessonId }))}
      />
    </>
  );
}

function ConfirmDialog({
  open,
  onOpenChange,
  onCloseAutoFocus,
  title,
  text,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCloseAutoFocus: (event: Event) => void;
  title: string;
  text: string;
  onConfirm: () => void;
}) {
  const t = useTranslations("lesson");
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent onCloseAutoFocus={onCloseAutoFocus}>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{text}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel className="h-11 rounded-xl">{t("plan.items.cancel")}</AlertDialogCancel>
          <AlertDialogAction className="h-11 rounded-xl" onClick={onConfirm}>
            {t("plan.items.confirm")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export function PlanItems({
  lessonId,
  status,
  showScores,
  items,
  limitMin,
  notes,
}: {
  lessonId: string;
  status: "planned" | "active";
  showScores: boolean;
  items: PlanItemView[];
  limitMin: number;
  notes: string[];
}) {
  const t = useTranslations("lesson");
  const router = useRouter();
  const { pending, busy, run } = useAction();
  const [replaceId, setReplaceId] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<"reset" | "rebuild" | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const replaceFocus = useReturnFocus();
  const confirmFocus = useReturnFocus();
  const acceptAllRef = useRef<HTMLButtonElement>(null);
  const resetRef = useRef<HTMLButtonElement>(null);
  /** «Принять всё» исчезает после успеха — фокус переходит на следующую кнопку панели (до этого срока). */
  const acceptAllFocusUntil = useRef<number | null>(null);

  const editable = status === "planned";
  const active = items.filter((i) => !i.removed);
  const minutes = active.reduce((s, i) => s + i.durationMin, 0);
  const over = minutes - limitMin;
  const hasPending = active.some((i) => !i.accepted);
  const replaceItem = items.find((i) => i.id === replaceId) ?? null;

  useEffect(() => {
    const until = acceptAllFocusUntil.current;
    if (until === null || pending) return;
    if (!hasPending) {
      acceptAllFocusUntil.current = null;
      resetRef.current?.focus();
      return;
    }
    if (document.activeElement === document.body) acceptAllRef.current?.focus();
    if (Date.now() > until) acceptAllFocusUntil.current = null;
  }, [pending, hasPending]);

  /** Сообщение для скринридера (одинаковый текст подряд тоже должен прозвучать). */
  function announce(text: string) {
    setAnnouncement((prev) => (prev === text ? `${text} ` : text));
  }

  function start() {
    run("start", () => startLessonFromPlanAction({ lessonId }), () => router.push(`/app/lessons/${lessonId}`));
  }

  return (
    <section
      data-tour="plan-items"
      aria-labelledby="plan-items-title"
      className="rounded-2xl border bg-card p-4 shadow-xs sm:p-6"
    >
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <h3 id="plan-items-title" className="font-display text-lg font-bold tracking-tight sm:text-xl">
            {t("plan.items.title")}
          </h3>
          <p className="max-w-prose text-sm text-muted-foreground">{t("plan.items.subtitle")}</p>
        </div>
        {editable && (
          <div className="flex flex-wrap gap-2">
            {hasPending && (
              <Button
                ref={acceptAllRef}
                variant="secondary"
                className="h-11 rounded-xl px-4"
                disabled={pending}
                onClick={() => {
                  acceptAllFocusUntil.current = Date.now() + 3000;
                  run(
                    "acceptAll",
                    () => acceptAllPlanItemsAction({ lessonId }),
                    () => announce(t("plan.items.announceAcceptedAll")),
                  );
                }}
              >
                <Spinner show={busy === "acceptAll"}>
                  <Check aria-hidden />
                </Spinner>
                {t("plan.items.acceptAll")}
              </Button>
            )}
            <Button
              ref={resetRef}
              variant="outline"
              className="h-11 rounded-xl px-4"
              disabled={pending}
              onClick={(e) => {
                confirmFocus.remember(e.currentTarget);
                setConfirm("reset");
              }}
            >
              <Spinner show={busy === "reset"}>
                <RotateCcw aria-hidden />
              </Spinner>
              {t("plan.items.resetAi")}
            </Button>
            <Button
              variant="outline"
              className="h-11 rounded-xl px-4"
              disabled={pending}
              onClick={(e) => {
                confirmFocus.remember(e.currentTarget);
                setConfirm("rebuild");
              }}
            >
              <Spinner show={busy === "rebuild"}>
                <Wand2 aria-hidden />
              </Spinner>
              {t("plan.items.rebuild")}
            </Button>
          </div>
        )}
      </div>

      {active.length === 0 && (
        <div className="mb-3 rounded-xl border border-warning/30 bg-warning-soft p-4 text-sm">
          <p className="font-semibold">{t("plan.items.emptyTitle")}</p>
          <p className="mt-1">{t("plan.items.emptyText")}</p>
        </div>
      )}

      <div role="status" className="sr-only">
        {announcement}
      </div>

      {/* Отдельный контейнер для списка и итоговой панели: «липкая» панель не поднимается выше начала списка
          и не закрывает заголовок, подзаголовок и кнопки «Принять всё / Вернуть план AI / Пересобрать план». */}
      <div>
        <ol className="space-y-3">
          {items.map((item, i) => (
            <PlanItemCard
              key={item.id}
              item={item}
              number={i + 1}
              showScores={showScores}
              editable={editable}
              pending={pending}
              busy={busy}
              onAccept={() =>
                run(
                  `accept:${item.id}`,
                  () => acceptPlanItemAction({ lessonId, itemId: item.id }),
                  () => announce(t("plan.item.announceAccepted", { name: item.name })),
                )
              }
              onReplace={(opener) => {
                replaceFocus.remember(opener);
                setReplaceId(item.id);
              }}
              onRemove={() =>
                run(
                  `remove:${item.id}`,
                  () => removePlanItemAction({ lessonId, itemId: item.id }),
                  () => announce(t("plan.item.announceRemoved", { name: item.name })),
                )
              }
              onRestore={() =>
                run(
                  `restore:${item.id}`,
                  () => restorePlanItemAction({ lessonId, itemId: item.id }),
                  () => announce(t("plan.item.announceRestored", { name: item.name })),
                )
              }
            />
          ))}
        </ol>

        {notes.length > 0 && (
          <div className="mt-4 rounded-xl bg-secondary/60 p-3 text-sm">
            <p className="font-semibold">{t("plan.items.notesTitle")}</p>
            <ul className="mt-1 space-y-1 text-muted-foreground">
              {notes.map((n, i) => (
                <li key={i}>{n}</li>
              ))}
            </ul>
          </div>
        )}

        {/* Итог и «Начать занятие»: прилипает к низу экрана, пока специалист просматривает список. */}
        <div className="sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-20 mt-4 lg:bottom-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-card/95 p-3 shadow-lg backdrop-blur sm:p-4">
            <div className="min-w-0 text-sm">
              <p className="flex items-center gap-1.5 font-semibold">
                <Clock className="size-4 text-muted-foreground" aria-hidden />
                {t("plan.items.total", { count: active.length, minutes, limit: limitMin })}
              </p>
              {over > 0 && <p className="mt-0.5 text-destructive">{t("plan.items.overLimit", { over })}</p>}
            </div>
            {status === "active" ? (
              <Button asChild className="h-12 w-full rounded-xl px-6 text-base sm:w-auto">
                <Link href={`/app/lessons/${lessonId}`} data-testid="plan-start-lesson">
                  <Play aria-hidden />
                  {t("plan.start.continue")}
                </Link>
              </Button>
            ) : (
              <Button
                data-testid="plan-start-lesson"
                className="h-12 w-full rounded-xl px-6 text-base sm:w-auto"
                disabled={pending || active.length === 0}
                onClick={start}
              >
                <Spinner show={busy === "start"}>
                  <Play aria-hidden />
                </Spinner>
                {busy === "start" ? t("plan.start.starting") : t("plan.start.button")}
              </Button>
            )}
          </div>
        </div>
      </div>

      <Dialog open={replaceItem !== null} onOpenChange={(open) => !open && setReplaceId(null)}>
        {replaceItem && (
          <DialogContent
            className="max-h-[90dvh] overflow-y-auto rounded-2xl sm:max-w-2xl"
            onCloseAutoFocus={(e) => replaceFocus.restore(e)}
          >
            <DialogHeader>
              <DialogTitle className="font-display text-lg">
                {t("plan.replace.title", { name: replaceItem.name })}
              </DialogTitle>
              <DialogDescription>
                {t("plan.replace.description", { role: t(`roles.${replaceItem.role}`) })}
              </DialogDescription>
            </DialogHeader>
            {replaceItem.alternatives.length === 0 ? (
              <p className="rounded-xl bg-secondary/60 p-4 text-sm">{t("plan.replace.empty")}</p>
            ) : (
              <ul className="space-y-2">
                {replaceItem.alternatives.map((alt) => (
                  <li key={alt.exerciseId}>
                    <AlternativeOption
                      alt={alt}
                      showScores={showScores}
                      disabled={pending}
                      busy={busy === `replace:${replaceItem.id}:${alt.exerciseId}`}
                      onChoose={() =>
                        run(
                          `replace:${replaceItem.id}:${alt.exerciseId}`,
                          () =>
                            replacePlanItemAction({ lessonId, itemId: replaceItem.id, exerciseId: alt.exerciseId }),
                          () => {
                            setReplaceId(null);
                            announce(t("plan.item.announceReplaced", { name: alt.name }));
                          },
                        )
                      }
                    />
                  </li>
                ))}
              </ul>
            )}
          </DialogContent>
        )}
      </Dialog>

      <ConfirmDialog
        open={confirm === "reset"}
        onOpenChange={(open) => !open && setConfirm(null)}
        onCloseAutoFocus={(e) => confirmFocus.restore(e)}
        title={t("plan.items.resetTitle")}
        text={t("plan.items.resetText")}
        onConfirm={() =>
          run("reset", () => resetPlanAction({ lessonId }), () => announce(t("plan.items.announceReset")))
        }
      />
      <ConfirmDialog
        open={confirm === "rebuild"}
        onOpenChange={(open) => !open && setConfirm(null)}
        onCloseAutoFocus={(e) => confirmFocus.restore(e)}
        title={t("plan.items.rebuildTitle")}
        text={t("plan.items.rebuildText")}
        onConfirm={() =>
          run("rebuild", () => rebuildPlanAction({ lessonId }), () => announce(t("plan.items.announceRebuilt")))
        }
      />
    </section>
  );
}

type FocusControl = "accept" | "replace" | "remove" | "restore";

function PlanItemCard({
  item,
  number,
  showScores,
  editable,
  pending,
  busy,
  onAccept,
  onReplace,
  onRemove,
  onRestore,
}: {
  item: PlanItemView;
  number: number;
  showScores: boolean;
  editable: boolean;
  pending: boolean;
  busy: string | null;
  onAccept: () => void;
  onReplace: (opener: HTMLElement) => void;
  onRemove: () => void;
  onRestore: () => void;
}) {
  const t = useTranslations("lesson");
  const locale = useLocale();
  const coach = COACHES[item.coach];
  const specialist = item.source === "specialist";
  const acceptRef = useRef<HTMLButtonElement>(null);
  const replaceRef = useRef<HTMLButtonElement>(null);
  const removeRef = useRef<HTMLButtonElement>(null);
  const restoreRef = useRef<HTMLButtonElement>(null);
  /**
   * Нажатая кнопка после действия исчезает («Убрать» → «Вернуть», «Принять» → нет кнопки), и фокус падал на <body>.
   * Здесь — куда перевести фокус, когда придёт новое состояние, и какая кнопка держит его до тех пор.
   */
  const focusIntent = useRef<{ target: FocusControl; hold: FocusControl; until: number } | null>(null);

  useEffect(() => {
    const want = focusIntent.current;
    if (!want || pending) return;
    const refs = { accept: acceptRef, replace: replaceRef, remove: removeRef, restore: restoreRef };
    const target = refs[want.target].current;
    if (target) {
      focusIntent.current = null;
      target.focus();
      return;
    }
    // Новое состояние ещё не пришло (или действие не удалось): фокус не должен остаться на <body>.
    if (document.activeElement === document.body || document.activeElement === null) refs[want.hold].current?.focus();
    if (Date.now() > want.until) focusIntent.current = null;
  }, [pending, item.removed, item.accepted]);

  function act(target: FocusControl, hold: FocusControl, action: () => void) {
    focusIntent.current = { target, hold, until: Date.now() + 3000 };
    action();
  }

  return (
    <li
      data-testid="plan-item"
      data-exercise={item.exerciseId}
      data-removed={item.removed || undefined}
      className={cn(
        "rounded-2xl border p-3 transition-colors sm:p-4",
        item.removed ? "border-dashed bg-muted/50" : "bg-card",
      )}
    >
      <div className="flex gap-3 sm:gap-4">
        <div
          className={cn("size-12 shrink-0 overflow-hidden rounded-2xl sm:size-16", item.removed && "opacity-50 grayscale")}
          style={{ backgroundColor: coach.soft }}
        >
          <CoachImage coach={item.coach} variant="avatar" sizes="64px" alt={coachName(item.coach, locale)} />
        </div>

        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-muted-foreground tabular-nums">{number}.</span>
            <RoleBadge role={item.role} label={t(`roles.${item.role}`)} />
            {item.removed ? (
              <span className="rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium text-muted-foreground">
                {t("plan.item.removed")}
              </span>
            ) : specialist ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-ai-soft px-2.5 py-0.5 text-xs font-semibold text-ai">
                <UserRoundCheck className="size-3.5" aria-hidden />
                {t("plan.item.replacedBySpecialist")}
              </span>
            ) : item.accepted ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-success-soft px-2.5 py-0.5 text-xs font-semibold text-foreground">
                <Check className="size-3.5 text-success" aria-hidden />
                {t("plan.item.accepted")}
              </span>
            ) : (
              <span className="rounded-full border px-2.5 py-0.5 text-xs font-medium text-muted-foreground">
                {t("plan.item.pending")}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <h4
              className={cn(
                "text-base leading-snug font-semibold sm:text-lg",
                item.removed && "text-muted-foreground line-through",
              )}
            >
              {item.name}
            </h4>
            <DemoContentBadge />
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
            <span className="inline-flex items-center gap-1">
              <Clock className="size-4" aria-hidden />
              {t("units.minutes", { count: item.durationMin })}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <DifficultyDots value={item.difficulty} label={t("units.difficulty", { value: item.difficulty })} />
              <span aria-hidden>{t("units.difficulty", { value: item.difficulty })}</span>
            </span>
            {showScores && (
              <span className="rounded-full bg-secondary px-2 py-0.5 font-semibold text-foreground tabular-nums">
                {t("units.forecast", { value: formatPercent(item.p) })}
              </span>
            )}
          </div>

          {specialist && item.replacedFrom && (
            <p className="text-sm text-muted-foreground">{t("plan.item.replacedFrom", { name: item.replacedFrom })}</p>
          )}
          {item.isGame && !item.removed && <p className="text-sm text-muted-foreground">{t("plan.item.game")}</p>}

          {item.adaptations.map((a, i) => (
            <AdaptationNote key={i} text={a} />
          ))}

          {item.reasons.length > 0 && (
            <details className="group rounded-xl bg-secondary/50 open:bg-secondary/70">
              <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 rounded-xl px-3 text-sm font-semibold [&::-webkit-details-marker]:hidden">
                {t("plan.item.why")}
                <ChevronDown className="size-4 shrink-0 transition-transform group-open:rotate-180" aria-hidden />
              </summary>
              <div className="space-y-2 px-3 pb-3">
                <p className="text-xs font-medium text-muted-foreground">
                  {specialist ? t("plan.item.whySpecialist") : t("plan.item.whyTitle")}
                </p>
                <ReasonList reasons={item.reasons} />
              </div>
            </details>
          )}
        </div>
      </div>

      {editable && (
        <div className="mt-3 flex flex-wrap gap-1.5 border-t pt-3 sm:gap-2">
          {item.removed ? (
            <Button
              ref={restoreRef}
              variant="outline"
              className="h-11 flex-1 rounded-xl px-3 sm:flex-none sm:px-4"
              data-testid="plan-item-restore"
              disabled={pending}
              onClick={() => act("remove", "restore", onRestore)}
            >
              <Spinner show={busy === `restore:${item.id}`}>
                <Undo2 aria-hidden />
              </Spinner>
              {t("plan.item.restore")}
            </Button>
          ) : (
            <>
              {!item.accepted && (
                <Button
                  ref={acceptRef}
                  variant="outline"
                  className="h-11 flex-1 rounded-xl px-3 sm:flex-none sm:px-4"
                  data-testid="plan-item-accept"
                  disabled={pending}
                  onClick={() => act("replace", "accept", onAccept)}
                >
                  <Spinner show={busy === `accept:${item.id}`}>
                    <Check aria-hidden />
                  </Spinner>
                  {t("plan.item.accept")}
                </Button>
              )}
              <Button
                ref={replaceRef}
                variant="outline"
                className="h-11 flex-1 rounded-xl px-3 sm:flex-none sm:px-4"
                data-testid="plan-item-replace"
                disabled={pending}
                onClick={(e) => onReplace(e.currentTarget)}
              >
                <ArrowLeftRight aria-hidden />
                {t("plan.item.replace")}
              </Button>
              <Button
                ref={removeRef}
                variant="ghost"
                className="h-11 flex-1 rounded-xl px-3 text-muted-foreground hover:text-foreground sm:flex-none sm:px-4"
                data-testid="plan-item-remove"
                disabled={pending}
                onClick={() => act("restore", "remove", onRemove)}
              >
                <Spinner show={busy === `remove:${item.id}`}>
                  <X aria-hidden />
                </Spinner>
                {t("plan.item.remove")}
              </Button>
            </>
          )}
        </div>
      )}
    </li>
  );
}

function AlternativeOption({
  alt,
  showScores,
  disabled,
  busy,
  onChoose,
}: {
  alt: AlternativeView;
  showScores: boolean;
  disabled: boolean;
  busy: boolean;
  onChoose: () => void;
}) {
  const t = useTranslations("lesson");
  const coach = COACHES[alt.coach];
  return (
    <div className="flex flex-col gap-3 rounded-2xl border bg-card p-3 sm:flex-row sm:items-start">
      <div className="flex min-w-0 flex-1 gap-3">
        <span className="size-12 shrink-0 overflow-hidden rounded-xl" style={{ backgroundColor: coach.soft }}>
          <CoachImage coach={alt.coach} variant="avatar" sizes="48px" alt="" />
        </span>
        <div className="min-w-0 flex-1 space-y-1.5">
          <p className="flex flex-wrap items-center gap-2">
            <span className="font-semibold">{alt.name}</span>
            <DemoContentBadge />
          </p>
          <p className="flex flex-wrap gap-x-3 gap-y-1 text-sm text-muted-foreground">
            <span>{t("units.minutes", { count: alt.durationMin })}</span>
            <span>{t("units.difficulty", { value: alt.difficulty })}</span>
            {showScores && (
              <span className="font-semibold text-foreground tabular-nums">
                {t("units.forecast", { value: formatPercent(alt.p) })}
              </span>
            )}
          </p>
          <ReasonList reasons={alt.reasons} />
          {alt.adaptations.map((a, i) => (
            <AdaptationNote key={i} text={a} />
          ))}
        </div>
      </div>
      <Button
        data-testid="alt-option"
        data-exercise={alt.exerciseId}
        className="h-11 w-full shrink-0 rounded-xl px-5 sm:w-auto"
        disabled={disabled}
        onClick={onChoose}
        aria-label={t("plan.replace.choose", { name: alt.name })}
      >
        <Spinner show={busy}>
          <ArrowLeftRight aria-hidden />
        </Spinner>
        {t("plan.item.choose")}
      </Button>
    </div>
  );
}
