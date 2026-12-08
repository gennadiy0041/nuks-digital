import { describe, expect, it } from "vitest";
import {
  buildPlan,
  CATALOG,
  DEFAULT_SETTINGS,
  DEMO_CHILDREN,
  DEMO_SPECIALIST,
  demoProfile,
  DOMAIN_CODES,
  getExercise,
  initModel,
  levelsFromAssessment,
  levelsFromModel,
  simulateDemoChild,
  type History,
  type SimulatedChild,
} from "../src/index";
import { isoDaysAgo, NOW } from "./helpers";

const [amirSpec, alinaSpec, daniyalSpec] = DEMO_CHILDREN;
const amir = simulateDemoChild(amirSpec!, NOW);
const alina = simulateDemoChild(alinaSpec!, NOW);
const daniyal = simulateDemoChild(daniyalSpec!, NOW);
const all: SimulatedChild[] = [amir, alina, daniyal];

describe("демо-дети (§8)", () => {
  it("три вымышленных ребёнка с данными из спецификации", () => {
    expect(DEMO_SPECIALIST).toEqual({
      name: "Демо-специалист",
      title: "Специалист коррекционно-развивающих занятий",
      center: "Демо-центр развития, г. Кокшетау",
    });
    expect(DEMO_CHILDREN.map((c) => [c.id, c.name, c.birth, c.goals, c.constraints, c.seed])).toEqual([
      ["amir", "Амир", "2019-12", ["attention", "school"], ["vestibular"], 17],
      ["alina", "Алина", "2019-03", ["school", "hand"], ["fatigue"], 11],
      ["daniyal", "Даниял", "2021-01", ["coord"], ["sound"], 3],
    ]);
    expect(amirSpec!.note).toBe("Любит машинки и конструктор. Быстрее включается в задание после двигательной разминки.");
    expect(alinaSpec!.note).toBe("Застенчива в начале занятия, лучше работает за столом.");
    expect(daniyalSpec!.note).toBe("Первичная оценка проведена, занятия не начаты.");
    expect(amirSpec!.sessionDaysAgo).toEqual([24, 21, 17, 14, 10, 7, 3]);
    expect(alinaSpec!.sessionDaysAgo).toEqual([13, 9, 6]);
    expect(daniyalSpec!.sessionDaysAgo).toEqual([]);
    expect([amirSpec!.assessmentDaysAgo, alinaSpec!.assessmentDaysAgo, daniyalSpec!.assessmentDaysAgo]).toEqual([26, 15, 2]);
    expect(amirSpec!.growth).toEqual({ MOT: 0.1, CRS: 0.16, FIN: 0.08, ATT: 0.15, MEM: 0.06, REG: 0.12 });
    expect(alinaSpec!.growth).toEqual({ MOT: 0.05, CRS: 0.06, FIN: 0.1, ATT: 0.06, MEM: 0.08, REG: 0.05 });
    expect(amirSpec!.stopOnSession).toEqual({ session: 6, reason: "жалоба на усталость в ногах" });
    expect(alinaSpec!.stopOnSession).toBeUndefined();
    expect(Object.values(daniyalSpec!.scores).filter((v) => v === 0)).toHaveLength(1);
    expect(daniyalSpec!.scores.CRS3).toBe(0);
  });

  it("детерминирована: одинаковые (spec, now) → одинаковый результат", () => {
    for (const spec of DEMO_CHILDREN) {
      const a = simulateDemoChild(spec, new Date(NOW.getTime()));
      const b = simulateDemoChild(spec, new Date(NOW.getTime()));
      expect(a).toEqual(b);
      expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    }
  });

  it("даты: оценка и занятия отсчитываются от now (UTC, YYYY-MM-DD)", () => {
    expect(amir.assessment.date).toBe(isoDaysAgo(26));
    expect(amir.sessions.map((s) => s.date)).toEqual([24, 21, 17, 14, 10, 7, 3].map((d) => isoDaysAgo(d)));
    expect(alina.sessions.map((s) => s.date)).toEqual(["2026-11-25", "2026-11-29", "2026-12-02"]);
    expect(daniyal.assessment.date).toBe("2026-12-06");
    const later = simulateDemoChild(amirSpec!, new Date("2027-02-01T12:00:00Z"));
    expect(later.sessions[0]!.date).toBe("2027-01-08");
  });

  it("Амир: 7 занятий, ровно один стоп — на 6-м, основное двигательное упражнение", () => {
    expect(amir.sessions).toHaveLength(7);
    const stops = amir.sessions.flatMap((s, i) => s.results.filter((r) => r.stopped).map((r) => ({ i, r })));
    expect(stops).toHaveLength(1);
    const { i, r } = stops[0]!;
    expect(i).toBe(5);
    expect(r.stopReason).toBe("жалоба на усталость в ногах");
    expect(r.q).toBeNull();
    const item = amir.sessions[5]!.plan.items.find((it) => it.exerciseId === r.exerciseId)!;
    expect(item.role).toBe("main");
    expect(getExercise(r.exerciseId)?.slot).toBe("move");
    // первое двигательное упражнение основного блока
    const firstMainMove = amir.sessions[5]!.plan.items.find((it) => it.role === "main" && getExercise(it.exerciseId)?.slot === "move");
    expect(firstMainMove?.exerciseId).toBe(r.exerciseId);
    // пауза: на 7-м занятии и в следующем плане упражнение исключено по стоп-сигналу
    for (const plan of [amir.sessions[6]!.plan, amir.nextPlan]) {
      expect(plan.items.map((x) => x.exerciseId)).not.toContain(r.exerciseId);
      expect(plan.excluded.find((e) => e.exerciseId === r.exerciseId)?.reasons[0]?.code).toBe("excl.stop");
    }
    expect(amir.model.stop[r.exerciseId]).toEqual({ remaining: 1, date: amir.sessions[5]!.date, reason: "жалоба на усталость в ногах" });
    // вестибулярное ограничение соблюдено во всех планах
    for (const s of amir.sessions) expect(s.plan.items.some((x) => getExercise(x.exerciseId)?.vestibular)).toBe(false);
  });

  it("Алина: 3 занятия в пределах 20 минут (быстрая утомляемость)", () => {
    expect(alina.sessions).toHaveLength(3);
    for (const s of [...alina.sessions.map((x) => x.plan), alina.nextPlan]) {
      expect(s.limitMin).toBe(20);
      expect(s.totalMin <= 20 || s.items.filter((x) => x.role === "main").length === 1).toBe(true);
    }
    expect(alina.sessions.flatMap((s) => s.results).some((r) => r.stopped)).toBe(false);
  });

  it("Даниял: занятий нет, модель = первичная оценка, план следующего занятия готов", () => {
    expect(daniyal.sessions).toEqual([]);
    expect(daniyal.model).toEqual(initModel(levelsFromAssessment(daniyalSpec!.scores)));
    expect(daniyal.nextPlan.items.length).toBeGreaterThan(0);
    expect(daniyal.nextPlan.stages.data).toEqual({ assessments: 1, sessions: 0, results: 0 });
  });

  it("все уровни в пределах 0–100, результаты согласованы", () => {
    for (const child of all) {
      for (const lv of [child.assessment.levels, levelsFromModel(child.model), child.nextPlan.levels]) {
        for (const d of DOMAIN_CODES) expect(lv[d]).toBeGreaterThanOrEqual(0);
        for (const d of DOMAIN_CODES) expect(lv[d]).toBeLessThanOrEqual(100);
      }
      for (const s of child.sessions) {
        for (const lv of [s.outcome.levelsBefore, s.outcome.levelsAfter]) {
          for (const d of DOMAIN_CODES) expect(lv[d] >= 0 && lv[d] <= 100).toBe(true);
        }
        expect(s.results.map((r) => r.exerciseId)).toEqual(s.plan.items.map((i) => i.exerciseId));
        for (const r of s.results) {
          if (r.stopped) {
            expect(r.q).toBeNull();
            continue;
          }
          expect([0, 1, 2, 3]).toContain(r.q);
          expect(Number.isInteger(r.engagement) && r.engagement! >= 1 && r.engagement! <= 5).toBe(true);
          if (r.game?.kind === "gonogo") {
            const g = r.game;
            expect([g.trials, g.targets, g.nonTargets]).toEqual([20, 14, 6]);
            expect(g.hits).toBeLessThanOrEqual(14);
            expect(g.falseAlarms).toBeLessThanOrEqual(6);
            expect(g.accuracy).toBeCloseTo((g.hits + g.nonTargets - g.falseAlarms) / g.trials, 12);
            expect(g.accuracy).toBeGreaterThanOrEqual(0.55);
            expect(g.meanRtMs).not.toBeNull();
            expect(r.q).toBe(g.q);
          }
          if (r.game?.kind === "sequence") {
            expect(r.q).toBe(r.game.q);
            expect(r.game.maxChain).toBe(2 + r.game.q);
          }
        }
      }
    }
  });

  it("цепочка моделей и XP сходятся; следующий план = buildPlan на дату now", () => {
    for (const child of all) {
      child.sessions.forEach((s, i) => {
        if (i > 0) expect(s.modelBefore).toBe(child.sessions[i - 1]!.outcome.model);
      });
      const last = child.sessions[child.sessions.length - 1];
      if (last) expect(child.model).toBe(last.outcome.model);
      expect(child.model.xp).toBe(child.sessions.reduce((s, x) => s + x.outcome.xp.total, 0));
      const history: History = child.sessions.map((s) => ({ date: s.date, items: s.results }));
      const again = buildPlan({
        catalog: [...CATALOG],
        profile: demoProfile(child.spec),
        model: child.model,
        history,
        settings: DEFAULT_SETTINGS,
        assessmentsCount: 1,
        now: NOW,
      });
      expect(again).toEqual(child.nextPlan);
    }
    expect(amir.model.badges).toContain("first");
    expect(amir.model.badges).toContain("half"); // 6+ занятий
  });
});
