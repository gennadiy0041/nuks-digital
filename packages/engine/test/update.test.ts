import { describe, expect, it } from "vitest";
import {
  applySessionResults,
  CATALOG,
  formatReason,
  sigmoid,
  type ChildModel,
  type ItemResult,
  type SessionOutcomeInput,
} from "../src/index";
import { done, freezeDeep, modelFromTheta, stopped } from "./helpers";

function run(model: ChildModel, results: ItemResult[], planned: { exerciseId: string; P: number }[], over: Partial<SessionOutcomeInput> = {}) {
  return applySessionResults({ model, planned, results, catalog: [...CATALOG], date: "2026-12-08", history: [], ...over });
}

describe("обновление модели (§6.4)", () => {
  it("выполнено лучше прогноза: theta += 0.5·w·err, delta −= 0.25·err, запись «легче»", () => {
    // «Цапля»: MOT 0.7, REG 0.3. P = 0.6 (из плана), q = 3 → o = 1, err = 0.4
    const out = run(modelFromTheta(), [done("NX-MOT-01", 3)], [{ exerciseId: "NX-MOT-01", P: 0.6 }]);
    expect(out.model.theta.MOT).toBeCloseTo(0.5 * 0.7 * 0.4, 12); // 0.14
    expect(out.model.theta.REG).toBeCloseTo(0.5 * 0.3 * 0.4, 12); // 0.06
    expect(out.model.theta.CRS).toBe(0);
    expect(out.model.delta["NX-MOT-01"]).toBeCloseTo(-0.1, 12);
    // уровни: MOT 50 → round(52.8) = 53 (≥ 3 — в журнал), REG 50 → 51 (только в levelChanges)
    expect(out.levelsBefore.MOT).toBe(50);
    expect(out.levelsAfter.MOT).toBe(53);
    expect(out.levelsAfter.REG).toBe(51);
    expect(out.levelChanges).toEqual([
      { domain: "MOT", before: 50, after: 53 },
      { domain: "REG", before: 50, after: 51 },
    ]);
    expect(out.journal).toEqual([
      { code: "upd.easier", params: { exerciseId: "NX-MOT-01", result: 100, p: 60 } },
      { code: "upd.level", params: { domain: "MOT", before: 50, after: 53 } },
    ]);
    expect(formatReason(out.journal[0]!)).toBe(
      "«Цапля»: результат 100% при прогнозе 60% — упражнение легче, чем ожидалось; система повысит сложность.",
    );
    expect(formatReason(out.journal[1]!)).toBe("Домен «Общая моторика и равновесие»: 50 → 53");
    expect(out.model.counts).toEqual({ "NX-MOT-01": 1 });
  });

  it("выполнено хуже прогноза: запись «сложнее»", () => {
    // «Перекрёстный марш»: CRS 0.8, MOT 0.2. P = 0.6, q = 1 → err = 1/3 − 0.6 = −0.2667
    const err = 1 / 3 - 0.6;
    const out = run(modelFromTheta(), [done("NX-CRS-01", 1)], [{ exerciseId: "NX-CRS-01", P: 0.6 }]);
    expect(out.model.theta.CRS).toBeCloseTo(0.5 * 0.8 * err, 12);
    expect(out.model.theta.MOT).toBeCloseTo(0.5 * 0.2 * err, 12);
    expect(out.model.delta["NX-CRS-01"]).toBeCloseTo(-0.25 * err, 12);
    expect(out.journal).toEqual([{ code: "upd.harder", params: { exerciseId: "NX-CRS-01", result: 33, p: 60 } }]);
    expect(formatReason(out.journal[0]!)).toBe(
      "«Перекрёстный марш»: результат 33% при прогнозе 60% — упражнение сложнее, чем ожидалось; система снизит сложность.",
    );
    expect(out.levelChanges).toEqual([
      { domain: "MOT", before: 50, after: 49 },
      { domain: "CRS", before: 50, after: 48 },
    ]);
  });

  it("порог журнала |err| ≥ 0.25", () => {
    const journalCodes = (P: number, q: 0 | 1 | 2 | 3) =>
      run(modelFromTheta(), [done("NX-MOT-01", q)], [{ exerciseId: "NX-MOT-01", P }]).journal.filter((r) => r.code.startsWith("upd.e") || r.code.startsWith("upd.h")).map((r) => r.code);
    expect(journalCodes(0.75, 3)).toEqual(["upd.easier"]); // err = 0.25
    expect(journalCodes(0.76, 3)).toEqual([]); // err = 0.24
    expect(journalCodes(0.25, 0)).toEqual(["upd.harder"]); // err = −0.25
    expect(journalCodes(0.24, 0)).toEqual([]);
    expect(journalCodes(0.6, 2)).toEqual([]); // err = 0.067
  });

  it("используется прогноз из плана, а не пересчитанный по модели", () => {
    const strong = modelFromTheta({ MOT: 2, REG: 2 }); // по модели P ≈ 0.99
    const out = run(strong, [done("NX-MOT-01", 3)], [{ exerciseId: "NX-MOT-01", P: 0.2 }]);
    expect(out.model.delta["NX-MOT-01"]).toBeCloseTo(-0.25 * 0.8, 12);
    expect(out.journal[0]).toEqual({ code: "upd.easier", params: { exerciseId: "NX-MOT-01", result: 100, p: 20 } });
  });

  it("пункт вне плана — прогноз по модели до занятия", () => {
    // theta = 0, «Канатоходец» diff 2 → P = σ(1.05) = 0.7408; q = 3 → err = 0.2592
    const P = sigmoid(1.05);
    const out = run(modelFromTheta(), [done("NX-MOT-02", 3)], []);
    expect(out.model.delta["NX-MOT-02"]).toBeCloseTo(-0.25 * (1 - P), 12);
    expect(out.journal[0]).toEqual({ code: "upd.easier", params: { exerciseId: "NX-MOT-02", result: 100, p: 74 } });
  });

  it("delta накапливается между занятиями", () => {
    const model = { ...modelFromTheta(), delta: { "NX-MOT-01": -0.1 } };
    const out = run(model, [done("NX-MOT-01", 3)], [{ exerciseId: "NX-MOT-01", P: 0.6 }]);
    expect(out.model.delta["NX-MOT-01"]).toBeCloseTo(-0.2, 12);
  });

  it("остановленное упражнение: пауза на 2 занятия с датой и причиной, модель уровня не меняется", () => {
    const out = run(modelFromTheta(), [stopped("NX-MOT-03", "риск падения")], [{ exerciseId: "NX-MOT-03", P: 0.5 }], { date: "2026-12-01" });
    expect(out.model.stop).toEqual({ "NX-MOT-03": { remaining: 2, date: "2026-12-01", reason: "риск падения" } });
    expect(out.model.theta).toEqual(modelFromTheta().theta);
    expect(out.model.delta).toEqual({});
    expect(out.model.counts).toEqual({});
    expect(out.journal).toEqual([{ code: "upd.stopped", params: { exerciseId: "NX-MOT-03", reason: "риск падения", remaining: 2 } }]);
    expect(formatReason(out.journal[0]!)).toBe(
      "«Лягушка и зайчик» остановлено (риск падения). Пауза на 2 занятия; вернуть раньше может только специалист.",
    );
    expect(out.levelChanges).toEqual([]);
  });

  it("после занятия паузы остальных упражнений уменьшаются на 1, нули удаляются", () => {
    const model: ChildModel = {
      ...modelFromTheta(),
      stop: {
        "NX-MOT-01": { remaining: 2, date: "2026-12-01", reason: "отказ, плач" },
        "NX-MOT-02": { remaining: 1, date: "2026-11-28", reason: "сильная усталость" },
        "NX-CRS-01": { remaining: 0, date: "2026-11-20", reason: "" },
      },
    };
    const out = run(model, [done("NX-REL-01", 3), stopped("NX-FIN-01", "жалоба на дискомфорт")], [], { date: "2026-12-05" });
    expect(out.model.stop).toEqual({
      "NX-MOT-01": { remaining: 1, date: "2026-12-01", reason: "отказ, плач" },
      "NX-FIN-01": { remaining: 2, date: "2026-12-05", reason: "жалоба на дискомфорт" },
    });
    // повторный стоп того же упражнения снова ставит паузу 2
    const again = run(out.model, [stopped("NX-MOT-01", "риск падения")], [], { date: "2026-12-08" });
    expect(again.model.stop["NX-MOT-01"]).toEqual({ remaining: 2, date: "2026-12-08", reason: "риск падения" });
    expect(again.model.stop["NX-FIN-01"]?.remaining).toBe(1);
  });

  it("счётчики выполнений: только выполненные; невыполненный пункт ничего не меняет", () => {
    const model = { ...modelFromTheta(), counts: { "NX-REL-01": 2 } };
    const skipped: ItemResult = { exerciseId: "CG-MEM-02", q: null, engagement: null, stopped: false };
    const out = run(model, [done("NX-REL-01", 0), stopped("NX-MOT-01"), skipped], []);
    expect(out.model.counts).toEqual({ "NX-REL-01": 3 });
    expect(out.model.delta["CG-MEM-02"]).toBeUndefined();
    expect(out.xp.exercises).toBe(5 + 5); // q = 0 → 5, стоп → 5, невыполненный → 0
  });

  it("не мутирует входные данные", () => {
    const model = freezeDeep({
      ...modelFromTheta({ ATT: -0.5 }),
      delta: { "CG-ATT-01": 0.1 },
      stop: { "NX-MOT-01": { remaining: 1, date: "2026-12-01", reason: "x" } },
      counts: { "NX-REL-01": 1 },
      badges: ["first" as const],
    });
    const results = freezeDeep([done("CG-ATT-01", 2), stopped("NX-CRS-02")]);
    const out = run(model, results, freezeDeep([{ exerciseId: "CG-ATT-01", P: 0.5 }]), { history: freezeDeep([]) });
    expect(out.model).not.toBe(model);
    expect(model.stop["NX-MOT-01"]?.remaining).toBe(1);
    expect(out.model.stop["NX-MOT-01"]).toBeUndefined();
  });
});
