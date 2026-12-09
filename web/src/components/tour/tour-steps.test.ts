import { describe, expect, it } from "vitest";
import ru from "../../../messages/ru/marketing.json";
import kk from "../../../messages/kk/marketing.json";
import en from "../../../messages/en/marketing.json";
import { buildTourSteps, normalizePath, stepForPath } from "./tour-steps";

describe("buildTourSteps", () => {
  it("без ребёнка и занятия — только главная и список детей", () => {
    expect(buildTourSteps().map((s) => s.id)).toEqual(["today", "children"]);
  });

  it("полный тур демо — 10 шагов, последний — экран родителя", () => {
    const steps = buildTourSteps("child_1", "lesson_1");
    expect(steps.map((s) => s.id)).toEqual([
      "today",
      "children",
      "profile",
      "plan",
      "excluded",
      "lesson",
      "kid",
      "dynamics",
      "report",
      "parent",
    ]);
    expect(steps.at(-1)).toMatchObject({ route: "/app/children/child_1/family/preview", anchor: "parent-view" });
  });

  it("без занятия на сегодня шаги ребёнка остаются, включая экран родителя", () => {
    expect(buildTourSteps("child_1").map((s) => s.id)).toEqual([
      "today",
      "children",
      "profile",
      "plan",
      "excluded",
      "dynamics",
      "report",
      "parent",
    ]);
  });

  it("id в маршрутах экранируются", () => {
    const steps = buildTourSteps("a/b", "x y");
    expect(steps.find((s) => s.id === "parent")?.route).toBe("/app/children/a%2Fb/family/preview");
    expect(steps.find((s) => s.id === "lesson")?.route).toBe("/app/lessons/x%20y");
  });
});

describe("stepForPath", () => {
  const steps = buildTourSteps("c", "l");

  it("предпросмотр кабинета родителя (и со слэшем в конце) — шаг parent", () => {
    const i = steps.findIndex((s) => s.id === "parent");
    expect(i).toBe(9);
    expect(stepForPath(steps, "/app/children/c/family/preview", 0)).toBe(i);
    expect(stepForPath(steps, "/app/children/c/family/preview/", 0)).toBe(i);
  });

  it("вкладка «Семья» — вне маршрута тура", () => {
    expect(stepForPath(steps, "/app/children/c/family", 9)).toBe(-1);
  });

  it("на странице с двумя шагами берётся ближайший к текущему", () => {
    const plan = steps.findIndex((s) => s.id === "plan");
    expect(stepForPath(steps, "/app/children/c/plan", 0)).toBe(plan);
    expect(stepForPath(steps, "/app/children/c/plan", 9)).toBe(plan + 1);
  });

  it("normalizePath не трогает корень", () => {
    expect(normalizePath("/")).toBe("/");
    expect(normalizePath("/app///")).toBe("/app");
  });
});

describe("тексты шагов тура", () => {
  const ids = buildTourSteps("c", "l").map((s) => s.id);
  for (const [locale, messages] of Object.entries({ ru, kk, en })) {
    it(`${locale}: у каждого шага есть заголовок и текст`, () => {
      const texts = messages.tour.steps as Record<string, { title?: string; text?: string }>;
      for (const id of ids) {
        expect(texts[id]?.title, `${locale} ${id}.title`).toBeTruthy();
        expect(texts[id]?.text, `${locale} ${id}.text`).toBeTruthy();
      }
    });
  }
});
