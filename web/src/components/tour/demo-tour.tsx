"use client";

import { Suspense, useEffect, useId, useMemo, useRef, useState, useSyncExternalStore, useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { ArrowLeft, ArrowRight, Compass, LoaderCircle, Minimize2 } from "lucide-react";
import { toast } from "sonner";
import { CoachImage } from "@/components/coach-image";
import { cn } from "@/lib/utils";
import { buildTourSteps, normalizePath, stepForPath } from "./tour-steps";
import { tourStore } from "./tour-store";

/**
 * Демо-тур по главным экранам кабинета (только для демо-организаций, монтируется в src/app/app/layout.tsx).
 *
 * - Стартует сам по ?tour=1 (после демо-входа; параметр убирается) или при первом визите в демо в этом браузере.
 * - Шаги привязаны к маршрутам; «Дальше» сам открывает нужную страницу (router.push), а если пользователь
 *   перешёл сам — тур догоняет его. Прогресс хранится в localStorage.
 * - Подсвечивает элемент с data-tour="…" (кольцо + мягкое затемнение) и прокручивает к нему. Нет элемента —
 *   карточка показывается без подсветки.
 * - Никогда не блокирует страницу: подсветка не перехватывает клики, карточку можно свернуть (Esc) или завершить.
 * - Уважает prefers-reduced-motion: без плавной прокрутки и анимаций.
 *
 * @param childId          id демо-ребёнка с историей занятий (Амир) — шаги «профиль», «план», «динамика», «отчёт»
 * @param plannedLessonId  id запланированного на сегодня занятия этого ребёнка — шаги «занятие» и «экран ребёнка»
 */
export function DemoTour(props: { childId?: string; plannedLessonId?: string }) {
  // useSearchParams требует границу Suspense при статическом пререндере; тур — необязательный слой, фолбэк пустой.
  return (
    <Suspense fallback={null}>
      <DemoTourInner {...props} />
    </Suspense>
  );
}

function DemoTourInner({ childId, plannedLessonId }: { childId?: string; plannedLessonId?: string }) {
  const t = useTranslations("marketing.tour");
  const pathname = normalizePath(usePathname());
  const searchParams = useSearchParams();
  const router = useRouter();
  const [navigating, startNavigation] = useTransition();
  const snapshot = useSyncExternalStore(tourStore.subscribe, tourStore.getSnapshot, tourStore.getServerSnapshot);
  const cardRef = useRef<HTMLElement>(null);
  const titleId = useId();
  const wantsStart = searchParams.get("tour") === "1";

  // Старт: ?tour=1 (после «Попробовать демо») или первый визит в демо в этом браузере.
  useEffect(() => {
    if (wantsStart) {
      tourStore.set({ status: "active", step: 0, childId, lessonId: plannedLessonId });
      const url = new URL(window.location.href);
      url.searchParams.delete("tour");
      window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
    } else if (tourStore.getSnapshot() === null) {
      tourStore.set({ status: "active", step: 0, childId, lessonId: plannedLessonId });
    }
  }, [wantsStart, childId, plannedLessonId]);

  // Цели закрепляются при старте: если занятие Амира проведут, тур не «перескочит» на другого ребёнка.
  const pinnedChild = snapshot?.childId ?? childId;
  const pinnedLesson = snapshot?.lessonId ?? plannedLessonId;
  const steps = useMemo(() => buildTourSteps(pinnedChild, pinnedLesson), [pinnedChild, pinnedLesson]);
  const index = snapshot ? Math.min(snapshot.step, steps.length - 1) : 0;
  const step = steps[index];
  const active = snapshot?.status === "active";
  const onRoute = !!step && step.route === pathname;

  // Пользователь сам открыл страницу другого шага — тур догоняет его.
  const status = snapshot?.status;
  const storedStep = snapshot?.step;
  useEffect(() => {
    if (status === undefined || status === "done" || storedStep === undefined || navigating) return;
    const i = stepForPath(steps, pathname, storedStep);
    if (i >= 0 && i !== storedStep) tourStore.update({ step: i });
  }, [pathname, navigating, steps, status, storedStep]);

  const rect = useAnchorRect(active && onRoute && !navigating ? (step?.anchor ?? null) : null, cardRef);

  if (!snapshot || !step) return null;

  const total = steps.length;
  const last = index >= total - 1;

  const goTo = (i: number) => {
    const target = steps[i];
    if (!target) return;
    tourStore.update({ step: i, status: "active" });
    if (target.route !== pathname) startNavigation(() => router.push(target.route));
  };
  const finish = () => {
    tourStore.update({ status: "done" });
    toast(t("ended"));
  };
  const minimize = () => tourStore.update({ status: "minimized" });

  const pillClass =
    "fixed right-3 bottom-[calc(4.25rem+env(safe-area-inset-bottom))] z-[46] inline-flex min-h-12 items-center gap-2 rounded-full border border-[#ead3bd] bg-card py-1.5 pr-4 pl-1.5 text-[15px] font-semibold shadow-[0_14px_30px_-14px_rgba(43,27,18,0.55)] transition-colors hover:bg-peach-soft lg:right-6 lg:bottom-6";

  if (snapshot.status === "done") {
    if (pathname !== "/app") return null;
    return (
      <button
        type="button"
        onClick={() => tourStore.set({ status: "active", step: 0, childId, lessonId: plannedLessonId })}
        className={pillClass}
      >
        <span className="flex size-9 items-center justify-center rounded-full bg-peach text-[#8f4430]">
          <Compass className="size-5" aria-hidden />
        </span>
        {t("restart")}
      </button>
    );
  }

  if (snapshot.status === "minimized") {
    return (
      <button type="button" onClick={() => tourStore.update({ status: "active" })} className={pillClass}>
        <span className="size-9 overflow-hidden rounded-full bg-peach">
          <CoachImage coach="bear" variant="avatar" sizes="36px" alt="" />
        </span>
        {t("expand", { current: index + 1, total })}
      </button>
    );
  }

  return (
    <>
      {rect && (
        <div
          aria-hidden
          className="pointer-events-none fixed z-[45] rounded-[1.25rem] transition-[top,left,width,height] duration-300 ease-out"
          style={{
            top: rect.top - 8,
            left: rect.left - 8,
            width: rect.width + 16,
            height: rect.height + 16,
            boxShadow: "0 0 0 3px rgba(168,83,58,0.95), 0 0 0 9px rgba(246,217,188,0.55), 0 0 0 200vmax rgba(43,27,18,0.2)",
          }}
        />
      )}
      <aside
        ref={cardRef}
        aria-labelledby={titleId}
        data-testid="demo-tour"
        onKeyDown={(e) => {
          if (e.key === "Escape") minimize();
        }}
        className="fixed inset-x-0 bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-[46] max-h-[60dvh] overflow-y-auto rounded-t-3xl border-t border-[#ead3bd] bg-card shadow-[0_-18px_40px_-24px_rgba(43,27,18,0.55)] sm:inset-x-auto sm:right-4 sm:bottom-[calc(4.5rem+env(safe-area-inset-bottom))] sm:w-[23.5rem] sm:rounded-3xl sm:border sm:shadow-[0_24px_60px_-24px_rgba(43,27,18,0.6)] lg:right-6 lg:bottom-6 lg:w-[25rem]"
      >
        <div className="flex items-start gap-3 px-4 pt-4 sm:px-5 sm:pt-5">
          <span className="size-11 shrink-0 overflow-hidden rounded-full bg-peach">
            <CoachImage coach="bear" variant="avatar" sizes="44px" alt="" />
          </span>
          <div className="min-w-0 flex-1 pt-0.5">
            <p className="text-[13px] font-semibold text-[#8f4430]">{t("progress", { current: index + 1, total })}</p>
            <p id={titleId} className="font-display text-[17px] leading-snug font-bold">
              {t(`steps.${step.id}.title`)}
            </p>
          </div>
          <button
            type="button"
            onClick={minimize}
            aria-label={t("minimize")}
            className="-mt-1.5 -mr-2 inline-flex size-11 shrink-0 items-center justify-center rounded-xl text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
          >
            <Minimize2 className="size-5" aria-hidden />
          </button>
        </div>

        <div aria-live="polite" className="px-4 pt-2 sm:px-5">
          <p className="text-[15px] leading-relaxed text-foreground/85">{t(`steps.${step.id}.text`)}</p>
          {!onRoute && !navigating && <p className="mt-2 text-sm font-medium text-[#3f5875]">{t("offRoute")}</p>}
        </div>

        <div aria-hidden className="flex gap-1 px-4 pt-3 sm:px-5">
          {steps.map((s, i) => (
            <span key={s.id} className={cn("h-1.5 flex-1 rounded-full", i <= index ? "bg-primary" : "bg-secondary")} />
          ))}
        </div>

        <div className="flex items-center gap-2 px-4 pt-3 pb-4 sm:px-5 sm:pb-5">
          <button
            type="button"
            onClick={finish}
            className="mr-auto inline-flex min-h-11 items-center rounded-xl px-1.5 text-sm font-semibold whitespace-nowrap text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
          >
            {t("end")}
          </button>
          <button
            type="button"
            onClick={() => goTo(Math.max(0, index - 1))}
            disabled={index === 0 || navigating}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-border px-3 text-[15px] font-semibold transition-colors hover:bg-secondary disabled:opacity-45"
          >
            <ArrowLeft className="size-4" aria-hidden />
            {t("back")}
          </button>
          {onRoute || navigating ? (
            <button
              type="button"
              onClick={() => (last ? finish() : goTo(index + 1))}
              disabled={navigating}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-primary px-4 text-[15px] font-semibold text-primary-foreground transition-colors hover:bg-[#954a33] disabled:opacity-80"
            >
              {navigating ? (
                <>
                  {/* Подпись не меняется — кнопки не прыгают; скринридер услышит «Открываем…». */}
                  <span aria-hidden>{t("next")}</span>
                  <span className="sr-only">{t("loading")}</span>
                  <LoaderCircle className="size-4 animate-spin" aria-hidden />
                </>
              ) : (
                <>
                  {last ? t("finish") : t("next")}
                  {!last && <ArrowRight className="size-4" aria-hidden />}
                </>
              )}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => goTo(index)}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-primary px-4 text-[15px] font-semibold text-primary-foreground transition-colors hover:bg-[#954a33]"
            >
              {t("goToStep")}
              <ArrowRight className="size-4" aria-hidden />
            </button>
          )}
        </div>
      </aside>
    </>
  );
}

interface Rect {
  top: number;
  left: number;
  width: number;
  height: number;
}

function isVisible(el: Element): boolean {
  return el.getClientRects().length > 0;
}

function findAnchor(anchor: string): Element | null {
  const all = document.querySelectorAll(`[data-tour="${CSS.escape(anchor)}"]`);
  for (const el of all) if (isVisible(el)) return el;
  return null;
}

/** Прокрутка к якорю так, чтобы он оказался над карточкой тура и под шапкой. */
function scrollToAnchor(el: Element, card: HTMLElement | null, reduceMotion: boolean) {
  const r = el.getBoundingClientRect();
  const desktop = window.matchMedia("(min-width: 1024px)").matches;
  const top = desktop ? 24 : 76; // на телефоне и планшете сверху липкая шапка кабинета
  const cardTop = card?.getBoundingClientRect().top;
  const bottom = cardTop !== undefined ? Math.max(16, window.innerHeight - cardTop + 12) : desktop ? 24 : 80;
  const available = window.innerHeight - top - bottom;
  const delta = r.height <= available ? r.top - top - (available - r.height) / 2 : r.top - top;
  if (Math.abs(delta) < 4) return;
  window.scrollBy({ top: delta, behavior: reduceMotion ? "auto" : "smooth" });
}

/**
 * Где на экране элемент data-tour="anchor": следит за прокруткой, размерами и появлением элемента
 * (страницы других разделов догружаются потоком). Один раз прокручивает к нему.
 */
function useAnchorRect(anchor: string | null, cardRef: React.RefObject<HTMLElement | null>): Rect | null {
  const [state, setState] = useState<{ anchor: string; rect: Rect } | null>(null);

  useEffect(() => {
    if (!anchor) return;
    let frame = 0;
    let el: Element | null = null;
    let scrolled = false;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const measure = () => {
      frame = 0;
      if (!el || !el.isConnected || !isVisible(el)) el = findAnchor(anchor);
      if (!el) {
        setState((prev) => (prev === null ? prev : null));
        return;
      }
      if (!scrolled) {
        scrolled = true;
        scrollToAnchor(el, cardRef.current, reduceMotion);
      }
      const r = el.getBoundingClientRect();
      setState((prev) =>
        prev &&
        prev.anchor === anchor &&
        Math.abs(prev.rect.top - r.top) < 0.5 &&
        Math.abs(prev.rect.left - r.left) < 0.5 &&
        Math.abs(prev.rect.width - r.width) < 0.5 &&
        Math.abs(prev.rect.height - r.height) < 0.5
          ? prev
          : { anchor, rect: { top: r.top, left: r.left, width: r.width, height: r.height } },
      );
    };
    const schedule = () => {
      if (!frame) frame = window.requestAnimationFrame(measure);
    };

    schedule();
    const mutations = new MutationObserver(schedule);
    mutations.observe(document.body, { childList: true, subtree: true });
    const resizes = new ResizeObserver(schedule);
    resizes.observe(document.body);
    window.addEventListener("scroll", schedule, { passive: true, capture: true });
    window.addEventListener("resize", schedule);
    return () => {
      if (frame) window.cancelAnimationFrame(frame);
      mutations.disconnect();
      resizes.disconnect();
      window.removeEventListener("scroll", schedule, { capture: true });
      window.removeEventListener("resize", schedule);
    };
  }, [anchor, cardRef]);

  return anchor && state?.anchor === anchor ? state.rect : null;
}
