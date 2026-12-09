"use client";

import { Suspense, useEffect, useId, useMemo, useRef, useState, useSyncExternalStore, useTransition } from "react";
import { createPortal } from "react-dom";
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
 *   Свёрнутый тур не висит над страницей: на ноутбуке он встаёт под боковое меню, на телефоне и планшете —
 *   в липкую шапку, между логотипом и «Выйти». Нижний край экрана остаётся липким кнопкам «Сохранить» и т. п.
 * - Открытая карточка ничего не прячет навсегда: <main> получает нижний отступ под неё, так что конец страницы
 *   («Следующее», «Весь журнал», липкие кнопки в конце формы) докручивается выше карточки. На страницах с липкой
 *   кнопкой справа (план) и вне маршрута тура (оценка, настройки…) карточка на планшете и ноутбуке стоит слева,
 *   а на телефоне переход на страницу вне тура сворачивает тур в шапку.
 * - Уважает prefers-reduced-motion: без плавной прокрутки и анимаций.
 *
 * @param childId          id демо-ребёнка с историей занятий (Амир) — шаги «профиль», «план», «динамика», «отчёт», «экран родителя»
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
  // Места для свёрнутого тура в оболочке кабинета: меню ноутбука статично, место в шапке создаём сами (ниже).
  const sidebarDock = useSyncExternalStore(noopSubscribe, findSidebarDock, noDock);
  const headerDock = useSyncExternalStore(noopSubscribe, findHeaderDock, noDock);
  const headerSlot = useSyncExternalStore(headerSlotStore.subscribe, headerSlotStore.get, noDock);
  const cardRef = useRef<HTMLElement>(null);
  // Куда вернуть фокус после «Свернуть» / «Продолжить тур», чтобы он не терялся на <body>.
  const pendingFocus = useRef<"card" | "pill" | null>(null);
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

  // Телефон: специалист сам ушёл со страниц тура (оценка, настройки…) — шторка закрыла бы треть экрана и липкое
  // «Сохранить», поэтому тур сворачивается в шапку. Только при переходе: «Продолжить тур» на такой странице
  // открывает карточку с «Перейти к шагу», как на планшете и ноутбуке.
  const lastPath = useRef<string | null>(null);
  useEffect(() => {
    const prev = lastPath.current;
    lastPath.current = pathname;
    if (prev === null || prev === pathname || status !== "active" || navigating) return;
    if (stepForPath(steps, pathname, storedStep ?? 0) >= 0) return;
    if (window.matchMedia("(min-width: 640px)").matches) return;
    tourStore.update({ status: "minimized" });
  }, [pathname, navigating, steps, status, storedStep]);

  const rect = useAnchorRect(active && onRoute && !navigating ? (step?.anchor ?? null) : null, cardRef);

  // Фокус после смены вида (карточка ↔ плашка): на карточку или на видимую сейчас плашку.
  useEffect(() => {
    const target = pendingFocus.current;
    if (!target) return;
    pendingFocus.current = null;
    if (target === "card") {
      cardRef.current?.focus({ preventScroll: true });
      return;
    }
    const pills = document.querySelectorAll<HTMLElement>('[data-testid="demo-tour-pill"]');
    for (const pill of pills) {
      if (isVisible(pill)) {
        pill.focus({ preventScroll: true });
        return;
      }
    }
  });

  // Место для плашки в шапке телефона и планшета готовим сразу: «Свернуть» тогда в том же кадре показывает плашку
  // и переводит на неё фокус. Пустой узел нулевой ширины шапку не сдвигает.
  useEffect(() => {
    headerSlotStore.attach();
    return headerSlotStore.detach;
  }, []);

  useCardClearance(cardRef, active);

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
  const minimize = () => {
    if (cardRef.current?.contains(document.activeElement)) pendingFocus.current = "pill";
    tourStore.update({ status: "minimized" });
  };

  if (snapshot.status === "done" || snapshot.status === "minimized") {
    // «Пройти тур» после завершения — только на главной кабинета; свёрнутый тур — на любой странице.
    if (snapshot.status === "done" && pathname !== "/app") return null;
    const resume = snapshot.status === "minimized";
    const open = () => {
      pendingFocus.current = "card";
      if (resume) tourStore.update({ status: "active" });
      else tourStore.set({ status: "active", step: 0, childId, lessonId: plannedLessonId });
    };
    const icon = resume ? (
      <span className="size-9 shrink-0 overflow-hidden rounded-full bg-peach">
        <CoachImage coach="bear" variant="avatar" sizes="36px" alt="" />
      </span>
    ) : (
      <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-peach text-[#8f4430]">
        <Compass className="size-5" aria-hidden />
      </span>
    );
    const progress = { current: index + 1, total };

    // Ноутбук: строка под боковым меню, рядом с разделами кабинета.
    const sidebarPill = (
      <div className="mt-5">
        <button
          type="button"
          onClick={open}
          data-testid="demo-tour-pill"
          className="flex min-h-14 w-full items-center gap-3 rounded-2xl border border-[#ead3bd] bg-peach-soft/70 py-2 pr-3 pl-2 text-left transition-colors hover:bg-peach-soft"
        >
          {icon}
          <span className="min-w-0">
            <span className="block text-[15px] leading-tight font-semibold">{resume ? t("resume") : t("restart")}</span>
            {resume && <span className="mt-0.5 block text-[13px] font-medium text-[#8f4430]">{t("stepOf", progress)}</span>}
          </span>
        </button>
      </div>
    );

    // Телефон и планшет: в липкой шапке, в свободном месте между логотипом и «Выйти» (см. headerSlotStore).
    // Планшет — медвежонок и полная подпись; телефон от 390 px — компас и «4 из 9», 360–389 px — только компас.
    // На экранах меньше 360 px места в шапке нет — плашка встаёт под шапку справа.
    const label = resume ? t("expand", progress) : t("restart");
    const headerPill = (
      <button
        type="button"
        onClick={open}
        aria-label={label}
        data-testid="demo-tour-pill"
        className="absolute top-1/2 left-1/2 inline-flex min-h-11 min-w-11 -translate-x-1/2 -translate-y-1/2 items-center justify-center gap-1 rounded-full border border-[#ead3bd] bg-peach-soft/70 px-2 text-sm font-semibold whitespace-nowrap text-foreground transition-colors hover:bg-peach-soft max-[360px]:top-full max-[360px]:right-3 max-[360px]:left-auto max-[360px]:mt-2 max-[360px]:translate-x-0 max-[360px]:translate-y-0 max-[360px]:bg-card max-[360px]:shadow-[0_14px_30px_-14px_rgba(43,27,18,0.55)] sm:gap-2 sm:py-1 sm:pr-4 sm:pl-1 sm:text-[15px]"
      >
        <Compass className="size-5 shrink-0 text-[#8f4430] sm:hidden" aria-hidden />
        <span className="hidden sm:contents">{icon}</span>
        {resume && <span className="hidden min-[390px]:inline sm:hidden">{t("count", progress)}</span>}
        <span className="hidden sm:inline">{label}</span>
      </button>
    );

    // Запасной вариант, если оболочка кабинета поменялась и мест не нашлось: сверху справа, не над липкими кнопками.
    const floatingClass =
      "fixed top-20 right-3 z-[46] inline-flex min-h-11 items-center gap-2 rounded-full border border-[#ead3bd] bg-card py-1 pr-4 pl-1 text-[15px] font-semibold whitespace-nowrap shadow-[0_14px_30px_-14px_rgba(43,27,18,0.55)] transition-colors hover:bg-peach-soft lg:top-6 lg:right-6";

    return (
      <>
        {sidebarDock ? (
          createPortal(sidebarPill, sidebarDock)
        ) : (
          <button type="button" onClick={open} data-testid="demo-tour-pill" className={cn(floatingClass, "hidden lg:inline-flex")}>
            {icon}
            {label}
          </button>
        )}
        {headerSlot ? (
          createPortal(headerPill, headerSlot)
        ) : headerDock ? null : (
          <button type="button" onClick={open} data-testid="demo-tour-pill" className={cn(floatingClass, "lg:hidden")}>
            {icon}
            {label}
          </button>
        )}
      </>
    );
  }

  // Карточка слева (планшет и ноутбук; на ноутбуке — у левого края основной колонки): на шагах, где справа внизу
  // прилипает главная кнопка страницы (план), и вне маршрута тура — там у форм липкое «Сохранить» тоже справа.
  const left = onRoute || navigating ? step.side === "left" : true;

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
        tabIndex={-1}
        aria-labelledby={titleId}
        data-testid="demo-tour"
        onKeyDown={(e) => {
          if (e.key === "Escape") minimize();
        }}
        className={cn(
          "fixed inset-x-0 bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-[46] max-h-[60dvh] overflow-y-auto rounded-t-3xl border-t border-[#ead3bd] bg-card shadow-[0_-18px_40px_-24px_rgba(43,27,18,0.55)] outline-none sm:inset-x-auto sm:bottom-[calc(4.5rem+env(safe-area-inset-bottom))] sm:w-[23.5rem] sm:rounded-3xl sm:border sm:shadow-[0_24px_60px_-24px_rgba(43,27,18,0.6)] lg:bottom-6 lg:w-[25rem]",
          // Левый край основной колонки на ноутбуке: боковое меню 16rem + отступ колонки 2.5rem (src/app/app/layout.tsx).
          left
            ? "sm:left-4 lg:left-[calc(max(0px,50%_-_700px)_+_18.5rem)]"
            : "sm:right-4 lg:right-6",
        )}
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

// Места для свёрнутого тура: элементы оболочки кабинета не меняются между страницами, подписка не нужна.
const noopSubscribe = () => () => {};
const noDock = () => null;

/** Боковое меню кабинета (components/app-shell/sidebar-nav.tsx, видно с lg): ссылки разделов несут data-tour="nav-…". */
function findSidebarDock(): HTMLElement | null {
  return document.querySelector('[data-tour="nav-app"]')?.closest("nav") ?? null;
}

/** Липкая шапка кабинета на телефоне и планшете — соседка <main id="main"> (src/app/app/layout.tsx). */
function findHeaderDock(): HTMLElement | null {
  const el = document.getElementById("main")?.previousElementSibling;
  return el instanceof HTMLElement && el.tagName === "HEADER" ? el : null;
}

/**
 * Место для плашки в шапке: пустой <div> нулевой ширины перед формой «Выйти». Шапка — flex с justify-between,
 * поэтому он встаёт ровно посередине свободного промежутка между логотипом и «Выйти», а плашка центрируется
 * на нём и не наезжает ни на что (на телефоне 390 px промежуток ~100 px). Шапку рисует сервер — свой узел
 * добавляем после гидратации и убираем, когда плашка не нужна.
 */
const headerSlotStore = (() => {
  let slot: HTMLElement | null = null;
  const listeners = new Set<() => void>();
  const emit = () => listeners.forEach((l) => l());
  return {
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    get: (): HTMLElement | null => (slot?.isConnected ? slot : null),
    attach() {
      const header = findHeaderDock();
      const logout = header?.lastElementChild;
      if (!header || !logout || (slot?.isConnected && slot.parentElement === header)) return;
      slot?.remove();
      slot = document.createElement("div");
      // Меньше 360 px слот не «relative»: плашка позиционируется от шапки и встаёт под неё (места в строке нет).
      slot.className = "w-0 shrink-0 self-center min-[360px]:relative";
      header.insertBefore(slot, logout);
      emit();
    },
    detach() {
      if (!slot) return;
      slot.remove();
      slot = null;
      emit();
    },
  };
})();

/**
 * Пока открыта карточка, низ страницы должен докручиваться выше неё: <main> получает нижний отступ
 * «от верха карточки до низа экрана». Иначе последние кнопки страницы («Следующее», «Весь журнал») и липкие
 * «Сохранить» в конце формы навсегда оставались бы под карточкой. Свой стиль <main> возвращаем при закрытии.
 */
function useCardClearance(cardRef: React.RefObject<HTMLElement | null>, enabled: boolean) {
  useEffect(() => {
    const main = document.getElementById("main");
    const card = cardRef.current;
    if (!enabled || !main || !card) return;
    const own = main.style.paddingBottom;
    const update = () => {
      main.style.paddingBottom = own;
      const base = parseFloat(getComputedStyle(main).paddingBottom) || 0;
      const need = Math.ceil(window.innerHeight - card.getBoundingClientRect().top + 16);
      if (need > base) main.style.paddingBottom = `${need}px`;
    };
    update();
    const sizes = new ResizeObserver(update);
    sizes.observe(card);
    window.addEventListener("resize", update);
    return () => {
      sizes.disconnect();
      window.removeEventListener("resize", update);
      main.style.paddingBottom = own;
    };
  }, [cardRef, enabled]);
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
