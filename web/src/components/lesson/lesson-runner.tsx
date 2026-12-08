"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import {
  Archive,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  CircleSlash,
  Flag,
  Loader2,
  MonitorSmartphone,
  OctagonPause,
  Play,
  ShieldOff,
  Sparkles,
} from "lucide-react";
import {
  cancelLessonAction,
  completeLessonAction,
  recordResultAction,
  setCurrentIndexAction,
  startLessonAction,
  stopItemAction,
  unstopItemAction,
} from "@/app/app/lessons/[id]/actions";
import { KidLaunchPanel } from "@/components/kid/kid-launch-panel";
import { ExerciseCard } from "@/components/lesson/exercise-card";
import { ElapsedClock } from "@/components/lesson/lesson-timer";
import { RatingPanel, type RatingMode } from "@/components/lesson/rating-panel";
import type {
  LessonStateDto,
  RunnerItem,
  RunnerItemState,
  RunnerLesson,
  RunnerRefs,
} from "@/components/lesson/runner-types";
import { useReturnFocus } from "@/components/lesson/use-return-focus";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

type Result<T extends object = object> = ({ ok: true } & T) | { ok: false; error: string };

const POLL_MS = 2500;

function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function sameState(a: RunnerItemState, b: RunnerItemState): boolean {
  return (
    a.q === b.q &&
    a.engagement === b.engagement &&
    a.note === b.note &&
    a.stopped === b.stopped &&
    a.stopReason === b.stopReason &&
    a.kidDoneAt === b.kidDoneAt &&
    JSON.stringify(a.gameMetrics) === JSON.stringify(b.gameMetrics)
  );
}

/**
 * Экран специалиста во время занятия. Состояние живёт здесь (оптимистично), сервер — источник правды:
 * каждое действие — Server Action, а пока занятие идёт, раз в ~2,5 с приходит состояние с сервера
 * (оценки, «Готово» и метрики игр с детского экрана, текущая станция). Смена статуса занятия пересоздаёт компонент (key).
 * Если согласие отозвано (или профиль в архиве), экран только для просмотра: понятное объяснение и отмена занятия.
 */
export function LessonRunner({
  lesson,
  initialItems,
  showScores,
  refs,
}: {
  lesson: RunnerLesson;
  initialItems: RunnerItem[];
  showScores: boolean;
  refs: RunnerRefs;
}) {
  const t = useTranslations("lesson");
  const router = useRouter();
  const [items, setItems] = useState(initialItems);
  const [currentIndex, setCurrentIndex] = useState(lesson.currentIndex);
  const [kidPairedAt, setKidPairedAt] = useState(lesson.kidPairedAt);
  const [busy, setBusy] = useState<"start" | "complete" | "cancel" | null>(null);
  const [completeOpen, setCompleteOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const pending = useRef(0);
  const lastMutationEnd = useRef(0);
  /** Занятие завершено или отменено с этого экрана: идёт переход, опрос больше не нужен (и не дёргает refresh). */
  const leaving = useRef(false);
  const completeFocus = useReturnFocus();
  const cancelFocus = useReturnFocus();

  const status = lesson.status;
  const notStarted = status === "planned" || status === "draft";
  const open = notStarted || status === "active";
  // Отзыв согласия останавливает обработку: ничего не записываем, остаётся только отменить занятие.
  const processingStopped = lesson.childStatus !== "active";
  const live = open && !processingStopped;
  const running = status === "active" && !processingStopped;
  const mode: RatingMode =
    open && processingStopped ? "stopped" : status === "active" ? "active" : notStarted ? "planned" : "readonly";

  // Текущая станция: первый неубранный пункт с position ≥ currentIndex; если нет — маршрут пройден (показываем последний).
  const found = items.findIndex((i) => i.position >= currentIndex);
  const routeDone = items.length > 0 && found === -1;
  const ci = found === -1 ? Math.max(0, items.length - 1) : found;
  const current = items[ci];
  const rated = items.filter((i) => !i.stopped && i.q !== null).length;
  const stopped = items.filter((i) => i.stopped).length;

  /* ───── живое состояние ───── */
  useEffect(() => {
    if (!running) return;
    let cancelled = false;
    let inFlight = false;
    const poll = async () => {
      if (leaving.current || inFlight || document.visibilityState === "hidden" || pending.current > 0) return;
      inFlight = true;
      const requestedAt = performance.now();
      try {
        const res = await fetch(`/api/lessons/${lesson.id}/state`, { cache: "no-store" });
        if (!res.ok || cancelled) return;
        const data = (await res.json()) as LessonStateDto;
        // Ответ, запрошенный до последнего действия специалиста, устарел — не затираем оптимистичные изменения.
        if (cancelled || leaving.current || pending.current > 0 || requestedAt < lastMutationEnd.current) return;
        // Занятие завершили или отменили в другой вкладке, либо отозвали согласие: страница перерисуется
        // с сервера (новый key) — итоговый баннер или режим «только просмотр» с объяснением.
        if (data.status !== "active" || data.childStatus !== "active") {
          router.refresh();
          return;
        }
        setCurrentIndex(data.currentIndex);
        setKidPairedAt(data.kidPairedAt);
        setItems((prev) => {
          let changed = false;
          const next = prev.map((it) => {
            const s = data.items.find((x) => x.id === it.id);
            if (!s || sameState(it, s)) return it;
            changed = true;
            return { ...it, ...s, id: it.id };
          });
          return changed ? next : prev;
        });
      } catch {
        // Связь пропала — попробуем на следующем тике.
      } finally {
        inFlight = false;
      }
    };
    const id = window.setInterval(poll, POLL_MS);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [running, lesson.id, router]);

  /* ───── действия ───── */
  const mutate = useCallback(
    async <T extends object>(action: () => Promise<Result<T>>, rollback?: () => void): Promise<Result<T> | null> => {
      pending.current += 1;
      try {
        const res = await action();
        if (!res.ok) {
          rollback?.();
          toast.error(res.error);
          // Сервер отказал (согласие отозвано, занятие уже завершено…): сверяем экран с сервером, чтобы вместо
          // череды ошибок специалист увидел понятное состояние и что делать дальше.
          router.refresh();
        }
        return res;
      } catch {
        rollback?.();
        toast.error(t("errors.generic"));
        return null;
      } finally {
        pending.current -= 1;
        lastMutationEnd.current = performance.now();
      }
    },
    [t, router],
  );

  const patchItem = useCallback((id: string, patch: Partial<RunnerItemState>) => {
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, ...patch } : it)));
  }, []);

  function snapshot(it: RunnerItem): Partial<RunnerItemState> {
    return { q: it.q, stopped: it.stopped, stopReason: it.stopReason, engagement: it.engagement, note: it.note };
  }

  function rate(it: RunnerItem, q: number | null) {
    if (mode !== "active") return;
    const prev = snapshot(it);
    patchItem(it.id, q === null ? { q: null } : { q, stopped: false, stopReason: null });
    void mutate(() => recordResultAction({ lessonId: lesson.id, itemId: it.id, q }), () => patchItem(it.id, prev));
  }

  function engage(it: RunnerItem, value: number) {
    if (mode !== "active" || it.engagement === value) return;
    const prev = snapshot(it);
    patchItem(it.id, { engagement: value });
    void mutate(
      () => recordResultAction({ lessonId: lesson.id, itemId: it.id, engagement: value }),
      () => patchItem(it.id, prev),
    );
  }

  async function saveNote(it: RunnerItem, note: string): Promise<boolean> {
    const res = await mutate(() => recordResultAction({ lessonId: lesson.id, itemId: it.id, note }));
    if (res?.ok) patchItem(it.id, { note: note.trim() || null });
    return !!res?.ok;
  }

  async function stop(it: RunnerItem, reason: string, details: string): Promise<boolean> {
    const res = await mutate(() =>
      stopItemAction({ lessonId: lesson.id, itemId: it.id, reason, details: details.trim() || null }),
    );
    if (res?.ok) patchItem(it.id, { stopped: true, stopReason: res.stopReason, q: null });
    return !!res?.ok;
  }

  function unstop(it: RunnerItem) {
    const prev = snapshot(it);
    patchItem(it.id, { stopped: false, stopReason: null });
    void mutate(() => unstopItemAction({ lessonId: lesson.id, itemId: it.id }), () => patchItem(it.id, prev));
  }

  function goTo(index: number) {
    const target = items[index];
    if (!target) return;
    const prevIndex = currentIndex;
    setCurrentIndex(target.position);
    window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? "auto" : "smooth" });
    if (!live) return;
    void mutate(
      () => setCurrentIndexAction({ lessonId: lesson.id, position: target.position }),
      () => setCurrentIndex(prevIndex),
    );
  }

  async function start() {
    setBusy("start");
    const res = await mutate(() => startLessonAction({ lessonId: lesson.id }));
    if (res?.ok) router.refresh();
    else setBusy(null);
  }

  async function complete() {
    setBusy("complete");
    const res = await mutate(() => completeLessonAction({ lessonId: lesson.id }));
    if (res?.ok) {
      leaving.current = true;
      router.push(`/app/lessons/${lesson.id}/summary`);
    } else setBusy(null);
  }

  async function cancel() {
    setBusy("cancel");
    const res = await mutate(() => cancelLessonAction({ lessonId: lesson.id }));
    if (res?.ok) {
      leaving.current = true;
      // После отзыва согласия новый план не составляется — возвращаемся в профиль, где можно оформить согласие.
      router.push(`/app/children/${lesson.childId}${processingStopped ? "" : "/plan"}`);
    } else setBusy(null);
  }

  function openComplete(e: React.MouseEvent<HTMLElement>) {
    completeFocus.remember(e.currentTarget);
    setCompleteOpen(true);
  }

  function openCancel(e: React.MouseEvent<HTMLElement>) {
    cancelFocus.remember(e.currentTarget);
    setCancelOpen(true);
  }

  const archived = lesson.childStatus === "archived";

  /* ───── разметка ───── */
  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0 space-y-1.5">
          <h1 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">
            {t("run.title")} · {lesson.childName}
          </h1>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
            <StatusChip status={status} label={t(`run.status.${status}`)} />
            {running && lesson.startedAt && <ElapsedClock since={lesson.startedAt} />}
            {items.length > 0 && <span>{t("run.stationOf", { n: ci + 1, total: items.length })}</span>}
          </div>
        </div>
        {running && (
          <div className="flex w-full gap-2 sm:w-auto">
            <Button
              variant="ghost"
              className="h-11 rounded-xl px-3 text-muted-foreground"
              onClick={openCancel}
              disabled={busy !== null}
              aria-label={t("run.cancel.button")}
              title={t("run.cancel.button")}
            >
              <CircleSlash aria-hidden />
              <span className="hidden sm:inline">{t("run.cancel.button")}</span>
            </Button>
            <Button
              data-testid="lesson-complete"
              className="h-11 flex-1 rounded-xl px-5 sm:flex-none"
              onClick={openComplete}
              disabled={busy !== null}
            >
              <Flag aria-hidden />
              {t("run.complete.button")}
            </Button>
          </div>
        )}
      </header>

      {open && processingStopped && (
        <div
          role="status"
          data-testid="lesson-processing-stopped"
          className={cn(
            "flex flex-col gap-3 rounded-2xl border p-4 sm:flex-row sm:items-center sm:p-5",
            archived ? "bg-secondary/60" : "border-destructive/25 bg-danger-soft",
          )}
        >
          {archived ? (
            <Archive className="size-6 shrink-0 text-muted-foreground" aria-hidden />
          ) : (
            <ShieldOff className="size-6 shrink-0 text-destructive" aria-hidden />
          )}
          <div className="min-w-0 flex-1 space-y-1">
            <p className="font-semibold">{t(archived ? "run.halted.archivedTitle" : "run.halted.title")}</p>
            <p className="text-sm text-foreground/80">{t(archived ? "run.halted.archivedText" : "run.halted.text")}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button asChild className="h-11 rounded-xl px-4">
              <Link href={`/app/children/${lesson.childId}/edit#${archived ? "archive" : "consent"}`}>
                {t(archived ? "run.halted.archivedAction" : "run.halted.consentAction")}
              </Link>
            </Button>
            <Button
              variant="outline"
              className="h-11 rounded-xl border-destructive/50 bg-card px-4 text-destructive hover:bg-danger-soft hover:text-destructive"
              onClick={openCancel}
              disabled={busy !== null}
            >
              <CircleSlash aria-hidden />
              {t("run.cancel.button")}
            </Button>
          </div>
        </div>
      )}

      {notStarted && !processingStopped && (
        <Banner tone="peach">
          <div className="space-y-1">
            <p className="font-semibold">{t("run.planned.title")}</p>
            <p className="text-sm">{t(status === "draft" ? "run.planned.textDraft" : "run.planned.text")}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline" className="h-12 rounded-xl bg-card px-4">
              <Link href={`/app/children/${lesson.childId}/plan`}>{t("run.planned.editPlan")}</Link>
            </Button>
            <Button className="h-12 rounded-xl px-6 text-base" onClick={start} disabled={busy !== null}>
              {busy === "start" ? <Loader2 className="animate-spin" aria-hidden /> : <Play aria-hidden />}
              {t("run.planned.start")}
            </Button>
          </div>
        </Banner>
      )}
      {status === "completed" && (
        <Banner tone="success">
          <div className="space-y-1">
            <p className="font-semibold">{t("run.completed.title")}</p>
            <p className="text-sm">{t("run.completed.text")}</p>
          </div>
          <Button asChild className="h-12 rounded-xl px-6 text-base">
            <Link href={`/app/lessons/${lesson.id}/summary`}>{t("run.completed.summary")}</Link>
          </Button>
        </Banner>
      )}
      {status === "cancelled" && (
        <Banner tone="muted">
          <div className="space-y-1">
            <p className="font-semibold">{t("run.cancelled.title")}</p>
            <p className="text-sm">{t("run.cancelled.text")}</p>
          </div>
          <Button asChild variant="outline" className="h-12 rounded-xl bg-card px-4">
            <Link href={`/app/children/${lesson.childId}/plan`}>{t("run.cancelled.plan")}</Link>
          </Button>
        </Banner>
      )}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,15rem)_minmax(0,1fr)] xl:grid-cols-[minmax(0,17rem)_minmax(0,1fr)]">
        {/* Не <aside>: маршрут — часть экрана занятия (у него свой ориентир nav), а второй безымянный
            complementary рядом с боковым меню кабинета сбивает навигацию скринридера. */}
        <div className="min-w-0 space-y-4 lg:sticky lg:top-6 lg:self-start">
          <StationList items={items} current={ci} routeDone={routeDone} onSelect={goTo} />
          {/* Черновик ещё не стал занятием: экран ребёнка подключается к назначенному или идущему занятию. */}
          {live && status !== "draft" && <KidScreenCard lessonId={lesson.id} paired={kidPairedAt !== null} />}
        </div>

        <div className="min-w-0 space-y-4">
          {routeDone && running && (
            <Banner tone="success">
              <p className="flex items-center gap-2 text-sm font-semibold">
                <Sparkles className="size-4" aria-hidden />
                {t("run.routeDone")}
              </p>
            </Banner>
          )}
          {current && (
            <>
              <div data-tour="lesson-current">
                <ExerciseCard
                  item={current}
                  number={ci + 1}
                  total={items.length}
                  showScores={showScores}
                  timerEnabled={running}
                />
              </div>
              <RatingPanel
                item={current}
                mode={mode}
                refs={refs}
                onRate={(q) => rate(current, q)}
                onEngage={(v) => engage(current, v)}
                onNote={(note) => saveNote(current, note)}
                onStop={(reason, details) => stop(current, reason, details)}
                onUnstop={() => unstop(current)}
              />
              <nav aria-label={t("run.nav.label")} className="flex items-center justify-between gap-3">
                <Button
                  variant="outline"
                  className="h-12 rounded-xl px-4"
                  onClick={() => goTo(ci - 1)}
                  disabled={ci === 0}
                >
                  <ArrowLeft aria-hidden />
                  {t("run.nav.prev")}
                </Button>
                {ci < items.length - 1 ? (
                  <Button data-testid="lesson-next" className="h-12 rounded-xl px-5" onClick={() => goTo(ci + 1)}>
                    {t("run.nav.next")}
                    <ArrowRight aria-hidden />
                  </Button>
                ) : (
                  <Button data-testid="lesson-next" className="h-12 rounded-xl px-5" disabled>
                    {t("run.nav.next")}
                    <ArrowRight aria-hidden />
                  </Button>
                )}
              </nav>
              {running && ci === items.length - 1 && (
                <p className="text-center text-sm text-muted-foreground">
                  {t("run.lastStation")}{" "}
                  <button
                    type="button"
                    onClick={openComplete}
                    className="min-h-11 font-semibold text-primary underline-offset-4 hover:underline"
                  >
                    {t("run.complete.button")}
                  </button>
                </p>
              )}
            </>
          )}
        </div>
      </div>

      <AlertDialog open={completeOpen} onOpenChange={(next) => busy === null && setCompleteOpen(next)}>
        <AlertDialogContent onCloseAutoFocus={(e) => completeFocus.restore(e)}>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("run.complete.title")}</AlertDialogTitle>
            <AlertDialogDescription>
              {rated + stopped > 0
                ? t("run.complete.text", { rated, total: items.length, stopped })
                : t("run.complete.nothing")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="h-11 rounded-xl" disabled={busy !== null}>
              {t("run.complete.back")}
            </AlertDialogCancel>
            {rated + stopped > 0 ? (
              <Button
                data-testid="lesson-complete-confirm"
                className="h-11 rounded-xl px-5"
                onClick={complete}
                disabled={busy !== null}
              >
                {busy === "complete" ? <Loader2 className="animate-spin" aria-hidden /> : <Flag aria-hidden />}
                {t("run.complete.confirm")}
              </Button>
            ) : (
              <Button
                variant="outline"
                className="h-11 rounded-xl border-destructive/50 px-5 text-destructive hover:bg-danger-soft hover:text-destructive"
                onClick={cancel}
                disabled={busy !== null}
              >
                {busy === "cancel" ? <Loader2 className="animate-spin" aria-hidden /> : <CircleSlash aria-hidden />}
                {t("run.cancel.confirm")}
              </Button>
            )}
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={cancelOpen} onOpenChange={(next) => busy === null && setCancelOpen(next)}>
        <AlertDialogContent onCloseAutoFocus={(e) => cancelFocus.restore(e)}>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("run.cancel.title")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t(processingStopped ? "run.cancel.textStopped" : "run.cancel.text")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="h-11 rounded-xl" disabled={busy !== null}>
              {t("run.cancel.keep")}
            </AlertDialogCancel>
            <Button
              variant="outline"
              className="h-11 rounded-xl border-destructive/50 px-5 text-destructive hover:bg-danger-soft hover:text-destructive"
              onClick={cancel}
              disabled={busy !== null}
            >
              {busy === "cancel" ? <Loader2 className="animate-spin" aria-hidden /> : <CircleSlash aria-hidden />}
              {t("run.cancel.confirm")}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function StatusChip({ status, label }: { status: RunnerLesson["status"]; label: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold text-foreground",
        status === "active" && "bg-success-soft",
        (status === "planned" || status === "draft") && "bg-peach-soft",
        status === "completed" && "bg-ai-soft",
        status === "cancelled" && "bg-muted",
      )}
    >
      <span
        className={cn(
          "size-2 rounded-full",
          status === "active" && "bg-success",
          (status === "planned" || status === "draft") && "bg-primary",
          status === "completed" && "bg-ai",
          status === "cancelled" && "bg-muted-foreground",
        )}
        aria-hidden
      />
      {label}
    </span>
  );
}

function Banner({ tone, children }: { tone: "peach" | "success" | "muted"; children: React.ReactNode }) {
  return (
    <div
      className={cn(
        "flex flex-col gap-3 rounded-2xl border p-4 sm:flex-row sm:items-center sm:justify-between",
        tone === "peach" && "border-primary/25 bg-peach-soft",
        tone === "success" && "border-success/25 bg-success-soft",
        tone === "muted" && "bg-muted",
      )}
    >
      {children}
    </div>
  );
}

/** Маршрут занятия: на телефоне — горизонтальная лента, на планшете в альбомной и ноутбуке — список. */
function StationList({
  items,
  current,
  routeDone,
  onSelect,
}: {
  items: RunnerItem[];
  current: number;
  routeDone: boolean;
  onSelect: (index: number) => void;
}) {
  const t = useTranslations("lesson");
  const listRef = useRef<HTMLOListElement>(null);

  // На телефоне лента прокручивается к текущей станции (без вертикального скролла страницы).
  useEffect(() => {
    const ol = listRef.current;
    if (!ol || ol.scrollWidth <= ol.clientWidth) return;
    const el = ol.querySelector<HTMLElement>("[data-current=\"true\"]");
    if (!el) return;
    ol.scrollTo({ left: Math.max(0, el.offsetLeft - 8), behavior: prefersReducedMotion() ? "auto" : "smooth" });
  }, [current]);

  return (
    <nav aria-label={t("run.stations")} className="rounded-2xl border bg-card p-2 shadow-xs lg:p-3">
      <p className="hidden px-2 pb-2 text-sm font-bold lg:block">{t("run.stations")}</p>
      <ol
        ref={listRef}
        className="relative flex gap-2 overflow-x-auto pb-1 [scrollbar-width:thin] lg:flex-col lg:overflow-visible lg:pb-0"
      >
        {items.map((it, i) => {
          const isCurrent = i === current && !routeDone;
          const done = !it.stopped && it.q !== null;
          return (
            <li key={it.id} className="shrink-0 lg:shrink" data-current={i === current}>
              <button
                type="button"
                onClick={() => onSelect(i)}
                aria-current={isCurrent ? "step" : undefined}
                className={cn(
                  "flex min-h-14 w-44 items-center gap-2.5 rounded-xl border-2 px-2.5 py-2 text-left transition-colors focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring lg:w-full",
                  isCurrent ? "border-primary bg-peach-soft" : "border-transparent hover:bg-secondary/70",
                  i === current && routeDone && "border-border",
                )}
              >
                <span
                  className={cn(
                    "grid size-8 shrink-0 place-items-center rounded-full text-sm font-bold tabular-nums",
                    done ? "bg-success text-white" : it.stopped ? "bg-destructive text-white" : "bg-secondary",
                    isCurrent && !done && !it.stopped && "bg-primary text-primary-foreground",
                  )}
                  aria-hidden
                >
                  {done ? (
                    <CheckCircle2 className="size-4" />
                  ) : it.stopped ? (
                    <OctagonPause className="size-4" />
                  ) : (
                    i + 1
                  )}
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-sm leading-tight font-semibold lg:line-clamp-2 lg:whitespace-normal">{it.name}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {it.stopped
                      ? t("run.stationStatus.stopped")
                      : done
                        ? t("run.stationStatus.rated", { q: it.q ?? 0 })
                        : isCurrent
                          ? t("run.stationStatus.current")
                          : t(`roles.${it.role}`)}
                    {it.kidDoneAt && !done && !it.stopped ? " · ✓" : ""}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

/** Запуск детского экрана: панель агента «Детский режим» в боковой шторке. */
function KidScreenCard({ lessonId, paired }: { lessonId: string; paired: boolean }) {
  const t = useTranslations("lesson.run.kid");
  return (
    <div
      data-tour="kid-launch"
      className="felt flex flex-wrap items-center gap-3 rounded-2xl border bg-kid-card p-3 shadow-xs lg:items-start lg:p-4"
    >
      <div className="flex min-w-0 flex-1 gap-3">
        <MonitorSmartphone className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
        <div className="min-w-0 space-y-1">
          <p className="font-semibold">{t("title")}</p>
          <p className="hidden text-sm leading-snug text-muted-foreground lg:block">{t("text")}</p>
          {paired && (
            <p className="flex items-center gap-1.5 text-sm font-medium">
              <span className="size-2 rounded-full bg-success" aria-hidden />
              {t("paired")}
            </p>
          )}
        </div>
      </div>
      <Sheet>
        <SheetTrigger asChild>
          <Button data-testid="kid-launch-sheet" className="h-11 shrink-0 rounded-xl px-4 lg:basis-full" variant="secondary">
            <MonitorSmartphone aria-hidden />
            {t("open")}
          </Button>
        </SheetTrigger>
        <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-md">
          <SheetHeader>
            <SheetTitle className="font-display text-lg">{t("title")}</SheetTitle>
            <SheetDescription>{t("sheetDescription")}</SheetDescription>
          </SheetHeader>
          <div className="px-4 pb-6">
            <KidLaunchPanel lessonId={lessonId} />
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}
