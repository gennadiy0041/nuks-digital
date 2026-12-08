import { describe, expect, it } from "vitest";
import {
  ageYears,
  CHECKLIST,
  clamp,
  DEMO_CHILDREN,
  difficultyB,
  initModel,
  isAssessmentComplete,
  levelFromTheta,
  levelsFromAssessment,
  levelsFromModel,
  mainDomain,
  mergeReassessment,
  predictP,
  sigmoid,
  thetaFromLevel,
  type AssessmentScores,
} from "../src/index";
import { ex, freezeDeep, levels, modelFromLevels, modelFromTheta } from "./helpers";

const amirScores = DEMO_CHILDREN[0]!.scores;

describe("базовые формулы (§6.1)", () => {
  it("sigmoid: σ(0)=0.5, σ(2)=0.8808, симметрия", () => {
    expect(sigmoid(0)).toBe(0.5);
    expect(sigmoid(2)).toBeCloseTo(0.8807970779778823, 12);
    expect(sigmoid(-2)).toBeCloseTo(0.11920292202211755, 12);
    expect(sigmoid(1.3) + sigmoid(-1.3)).toBeCloseTo(1, 12);
  });

  it("clamp", () => {
    expect(clamp(5, 0, 3)).toBe(3);
    expect(clamp(-1, 0, 3)).toBe(0);
    expect(clamp(2, 0, 3)).toBe(2);
  });

  it("уровень = clamp(round(50 + 20·theta), 0, 100) и обратно theta = (level − 50) / 20", () => {
    expect(levelFromTheta(0)).toBe(50);
    expect(levelFromTheta(0.5)).toBe(60);
    expect(levelFromTheta(0.6)).toBe(62);
    expect(levelFromTheta(-0.3)).toBe(44);
    expect(levelFromTheta(-0.85)).toBe(33);
    expect(levelFromTheta(3)).toBe(100); // 110 → 100
    expect(levelFromTheta(-3)).toBe(0); // −10 → 0
    expect(levelFromTheta(0.025)).toBe(51); // 50.5 → 51 (половина округляется вверх)
    expect(thetaFromLevel(44)).toBeCloseTo(-0.3, 12);
    expect(thetaFromLevel(60)).toBeCloseTo(0.5, 12);
    expect(thetaFromLevel(50)).toBe(0);
    for (let lv = 0; lv <= 100; lv++) expect(levelFromTheta(thetaFromLevel(lv))).toBe(lv);
  });

  it("трудность b = 0.7 · (diff − 3)", () => {
    expect(difficultyB(ex("NX-MOT-01"))).toBeCloseTo(-1.4, 12); // diff 1
    expect(difficultyB(ex("NX-MOT-02"))).toBeCloseTo(-0.7, 12); // diff 2
    expect(difficultyB(ex("NX-MOT-03"))).toBeCloseTo(0, 12); // diff 3
    expect(difficultyB(ex("NX-FIN-03"))).toBeCloseTo(0.7, 12); // diff 4
  });

  it("основной домен = максимальный вес, при равенстве — порядок MOT, CRS, FIN, ATT, MEM, REG", () => {
    expect(mainDomain(ex("NX-MOT-01"))).toBe("MOT");
    expect(mainDomain(ex("NX-CRS-04"))).toBe("CRS"); // CRS 0.5 = FIN 0.5
    expect(mainDomain(ex("NX-FIN-03"))).toBe("FIN"); // FIN 0.4 = ATT 0.4
    expect(mainDomain(ex("NX-MOT-03"))).toBe("MOT"); // MOT 0.5 = REG 0.5
    expect(mainDomain(ex("CG-ATT-02"))).toBe("ATT"); // ATT 0.5 = REG 0.5
    expect(mainDomain(ex("CG-MEM-01"))).toBe("MEM");
    expect(mainDomain(ex("NX-REL-01"))).toBe("REG");
    expect(mainDomain(ex("CS-000"))).toBe("MOT"); // без весов — первый домен
  });

  it("P = σ(1.5 · (Σ w·theta − b − delta)) — ручной расчёт", () => {
    // Амир: MOT 56 → 0.3, REG 44 → −0.3. «Цапля»: MOT 0.7, REG 0.3, diff 1 → b = −1.4.
    // Σ w·theta = 0.7·0.3 + 0.3·(−0.3) = 0.12; x = 1.5·(0.12 + 1.4) = 2.28; P = σ(2.28) = 0.907207
    const model = modelFromLevels({ MOT: 56, CRS: 44, FIN: 56, ATT: 33, MEM: 56, REG: 44 });
    expect(predictP(model, ex("NX-MOT-01"))).toBeCloseTo(0.907207046882843, 10);
    // delta = 0.5 → x = 1.5·(0.12 + 1.4 − 0.5) = 1.53 → σ = 0.822006
    model.delta["NX-MOT-01"] = 0.5;
    expect(predictP(model, ex("NX-MOT-01"))).toBeCloseTo(0.8220063142137535, 10);
    // «Зоркий глаз»: ATT 0.6·(−0.85) + REG 0.4·(−0.3) = −0.63; b = −0.7 → σ(1.5·0.07) = 0.526226
    expect(predictP(model, ex("CG-ATT-01"))).toBeCloseTo(0.5262259093720687, 10);
    // theta = 0: P зависит только от сложности: diff 3 → 0.5, diff 2 → σ(1.05)
    const zero = modelFromTheta();
    expect(predictP(zero, ex("NX-MOT-03"))).toBeCloseTo(0.5, 12);
    expect(predictP(zero, ex("NX-MOT-02"))).toBeCloseTo(sigmoid(1.05), 12);
  });
});

describe("возраст (годы с дробью, день рождения — 15-е число)", () => {
  it("точно в день рождения — целое число лет", () => {
    expect(ageYears(2019, 12, new Date("2026-12-15T00:00:00Z"))).toBe(7);
    expect(ageYears(2021, 1, new Date("2026-01-15T00:00:00Z"))).toBe(5);
  });

  it("дробь — доля года между «днями рождения»", () => {
    // 2025-12-15 → 2026-12-08 = 358 дней из 365
    expect(ageYears(2019, 12, new Date("2026-12-08T00:00:00Z"))).toBeCloseTo(6 + 358 / 365, 12);
    // до дня рождения в текущем году: 2025-06-15 → 2026-03-15 = 273 дня из 365
    expect(ageYears(2020, 6, new Date("2026-03-15T00:00:00Z"))).toBeCloseTo(5 + 273 / 365, 12);
    // високосный год: 2023-03-15 → 2024-03-01 = 352 дня из 366
    expect(ageYears(2019, 3, new Date("2024-03-01T00:00:00Z"))).toBeCloseTo(4 + 352 / 366, 12);
  });

  it("не зависит от времени суток сильнее, чем на долю дня, и монотонен", () => {
    const a = ageYears(2019, 12, new Date("2026-12-08T00:00:00Z"));
    const b = ageYears(2019, 12, new Date("2026-12-08T23:59:59Z"));
    expect(b).toBeGreaterThan(a);
    expect(b - a).toBeLessThan(1 / 365);
  });
});

describe("первичная оценка (§3)", () => {
  it("уровень домена = round(сумма / (пункты · 3) · 100) — Амир", () => {
    // MOT 2+2+1 = 5 → 55.6 → 56; CRS 1+2+1 = 4 → 44; FIN 5 → 56; ATT 3 → 33; MEM 5 → 56; REG 4 → 44
    expect(levelsFromAssessment(amirScores)).toEqual({ MOT: 56, CRS: 44, FIN: 56, ATT: 33, MEM: 56, REG: 44 });
  });

  it("Алина и Даниял", () => {
    expect(levelsFromAssessment(DEMO_CHILDREN[1]!.scores)).toEqual({ MOT: 78, CRS: 67, FIN: 44, ATT: 56, MEM: 44, REG: 67 });
    expect(levelsFromAssessment(DEMO_CHILDREN[2]!.scores)).toEqual({ MOT: 33, CRS: 22, FIN: 33, ATT: 33, MEM: 33, REG: 33 });
  });

  it("все 3 → 100, все 0 → 0", () => {
    const all = (v: 0 | 3): AssessmentScores => Object.fromEntries(CHECKLIST.map((i) => [i.id, v]));
    expect(levelsFromAssessment(all(3))).toEqual(levels({}, 100));
    expect(levelsFromAssessment(all(0))).toEqual(levels({}, 0));
  });

  it("сохранить можно только полную оценку (18 пунктов)", () => {
    expect(isAssessmentComplete(amirScores)).toBe(true);
    const partial: Partial<AssessmentScores> = { ...amirScores };
    delete partial.REG3;
    expect(isAssessmentComplete(partial)).toBe(false);
    expect(isAssessmentComplete({ ...amirScores, MOT1: 4 as never })).toBe(false);
    expect(isAssessmentComplete({})).toBe(false);
    expect(() => levelsFromAssessment(partial as AssessmentScores)).toThrow(/REG3/);
  });
});

describe("модель ребёнка", () => {
  it("initModel: theta из уровней, остальное пустое", () => {
    const m = initModel({ MOT: 56, CRS: 44, FIN: 56, ATT: 33, MEM: 56, REG: 44 });
    expect(m.theta.MOT).toBeCloseTo(0.3, 12);
    expect(m.theta.ATT).toBeCloseTo(-0.85, 12);
    expect(m.delta).toEqual({});
    expect(m.stop).toEqual({});
    expect(m.xp).toBe(0);
    expect(m.badges).toEqual([]);
    expect(m.counts).toEqual({});
    expect(levelsFromModel(m)).toEqual({ MOT: 56, CRS: 44, FIN: 56, ATT: 33, MEM: 56, REG: 44 });
  });

  it("повторная оценка: theta = (theta_модели + theta_оценки) / 2, остальное сохраняется", () => {
    const model = freezeDeep({
      ...modelFromTheta({ MOT: 0.3, ATT: -1 }),
      delta: { "NX-MOT-01": -0.2 },
      stop: { "NX-MOT-03": { remaining: 1, date: "2026-12-01", reason: "отказ, плач" } },
      xp: 230,
      badges: ["first" as const],
      counts: { "NX-REL-01": 2 },
    });
    const merged = mergeReassessment(model, levels({ MOT: 70, ATT: 30 }));
    expect(merged.theta.MOT).toBeCloseTo((0.3 + 1.0) / 2, 12);
    expect(merged.theta.ATT).toBeCloseTo((-1 + -1) / 2, 12);
    expect(merged.theta.CRS).toBeCloseTo(0, 12);
    expect(merged.delta).toEqual({ "NX-MOT-01": -0.2 });
    expect(merged.stop).toEqual({ "NX-MOT-03": { remaining: 1, date: "2026-12-01", reason: "отказ, плач" } });
    expect(merged.xp).toBe(230);
    expect(merged.badges).toEqual(["first"]);
    expect(merged.counts).toEqual({ "NX-REL-01": 2 });
    expect(merged).not.toBe(model);
  });
});
