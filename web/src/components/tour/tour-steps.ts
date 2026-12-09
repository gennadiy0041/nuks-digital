/**
 * Шаги демо-тура: маршрут + якорь data-tour="…" на странице. Тексты — messages/<locale>/marketing.json → tour.steps.<id>.
 * Шаги без нужного id (нет ребёнка или занятия) просто пропускаются.
 */
export type TourStepId =
  | "today"
  | "children"
  | "profile"
  | "plan"
  | "excluded"
  | "lesson"
  | "kid"
  | "dynamics"
  | "report"
  | "parent";

export interface TourStep {
  id: TourStepId;
  route: string;
  /** Значение data-tour="…": по нему тур понимает, что страница шага открыта. */
  anchor: string;
  /**
   * С какой стороны держать карточку тура на планшете и ноутбуке (по умолчанию справа).
   * Слева — там, где справа внизу прилипает главная кнопка страницы.
   */
  side?: "left";
}

export function buildTourSteps(childId?: string, lessonId?: string): TourStep[] {
  const steps: TourStep[] = [
    { id: "today", route: "/app", anchor: "today" },
    { id: "children", route: "/app/children", anchor: "children-list" },
  ];
  const child = childId ? `/app/children/${encodeURIComponent(childId)}` : null;
  if (child) {
    steps.push(
      { id: "profile", route: child, anchor: "digital-profile" },
      // На странице плана внизу справа прилипает «Начать занятие» (plan-items.tsx) — карточку держим слева.
      { id: "plan", route: `${child}/plan`, anchor: "plan-stages", side: "left" },
      { id: "excluded", route: `${child}/plan`, anchor: "plan-excluded", side: "left" },
    );
  }
  if (lessonId) {
    const lesson = `/app/lessons/${encodeURIComponent(lessonId)}`;
    steps.push({ id: "lesson", route: lesson, anchor: "lesson-current" }, { id: "kid", route: lesson, anchor: "kid-launch" });
  }
  if (child) {
    steps.push(
      { id: "dynamics", route: `${child}/dynamics`, anchor: "dynamics-chart" },
      { id: "report", route: `${child}/report`, anchor: "parent-report" },
      { id: "parent", route: `${child}/family/preview`, anchor: "parent-view" },
    );
  }
  return steps;
}

/** Путь без завершающего слэша (кроме корня). */
export function normalizePath(pathname: string): string {
  return pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
}

/** Шаг для текущей страницы: ближайший к текущему среди шагов этого маршрута. */
export function stepForPath(steps: TourStep[], pathname: string, current: number): number {
  const path = normalizePath(pathname);
  let best = -1;
  steps.forEach((s, i) => {
    if (s.route !== path) return;
    if (best === -1 || Math.abs(i - current) < Math.abs(best - current)) best = i;
  });
  return best;
}
