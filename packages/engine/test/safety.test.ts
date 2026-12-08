import { describe, expect, it } from "vitest";
import { buildPlan, CATALOG, formatReason, rankCandidates, safetyFilter, type PlanInput } from "../src/index";
import { makeInput, makeProfile, modelFromLevels } from "./helpers";

function reasonsOf(input: PlanInput, id: string) {
  return safetyFilter(input).excluded.find((e) => e.exerciseId === id)?.reasons ?? [];
}

function eligibleIds(input: PlanInput): string[] {
  return safetyFilter(input).eligible.map((e) => e.id);
}

describe("жёсткие фильтры безопасности (§6.2)", () => {
  it("ручная техника исключается всегда, одной причиной, текст дословно", () => {
    const input = makeInput();
    const reasons = reasonsOf(input, "CS-000");
    expect(reasons).toEqual([{ code: "excl.manual" }]);
    expect(formatReason(reasons[0]!)).toBe(
      "Ручная техника: система её не планирует и не выдаёт родителям. Применяется только очно, по решению квалифицированного специалиста.",
    );
    expect(eligibleIds(input)).not.toContain("CS-000");
  });

  it("ребёнок без ограничений: исключена только КС", () => {
    const res = safetyFilter(makeInput());
    expect(res.excluded.map((e) => e.exerciseId)).toEqual(["CS-000"]);
    expect(res.eligible).toHaveLength(19);
    expect(res.adaptations).toEqual({});
  });

  it("возраст: исключить, если возраст < age[0]", () => {
    // Рождение 2022-06, дата 2026-12-15: 4 + 183/365 = 4,50 года
    const input = makeInput({ profile: makeProfile({ birthYear: 2022, birthMonth: 6 }), now: new Date("2026-12-15T00:00:00Z") });
    const reasons = reasonsOf(input, "NX-MOT-01");
    expect(reasons).toEqual([{ code: "excl.age", params: { min: 5, max: 10, age: 4.5 } }]);
    expect(formatReason(reasons[0]!)).toBe("Возрастной диапазон упражнения 5–10 лет, ребёнку 4,5.");
    // 4–9 и 4–10 допускаются
    expect(eligibleIds(input).sort()).toEqual(["NX-CRS-02", "NX-REL-01"]);
  });

  it("возраст: исключить, если возраст ≥ age[1] + 1 (возраст с дробью)", () => {
    // ровно 10 лет: «Бревнышко» 5–9 уже нельзя (10 ≥ 9 + 1), 5–10 ещё можно
    const ten = makeInput({ profile: makeProfile({ birthYear: 2016, birthMonth: 12 }), now: new Date("2026-12-15T00:00:00Z") });
    expect(reasonsOf(ten, "NX-MOT-04")).toEqual([{ code: "excl.age", params: { min: 5, max: 9, age: 10 } }]);
    expect(formatReason(reasonsOf(ten, "NX-MOT-04")[0]!)).toBe("Возрастной диапазон упражнения 5–9 лет, ребёнку 10,0.");
    expect(eligibleIds(ten)).toContain("NX-MOT-01");
    // чуть меньше 10: «Бревнышко» ещё допускается
    const almostTen = makeInput({ profile: makeProfile({ birthYear: 2016, birthMonth: 12 }), now: new Date("2026-12-14T00:00:00Z") });
    expect(eligibleIds(almostTen)).toContain("NX-MOT-04");
    // ровно 11: все 5–10 исключены
    const eleven = makeInput({ profile: makeProfile({ birthYear: 2015, birthMonth: 12 }), now: new Date("2026-12-15T00:00:00Z") });
    expect(eligibleIds(eleven)).toEqual([]);
    // ровно 5 лет: нижняя граница включительно
    const five = makeInput({ profile: makeProfile({ birthYear: 2021, birthMonth: 12 }), now: new Date("2026-12-15T00:00:00Z") });
    expect(eligibleIds(five)).toContain("NX-MOT-01");
    expect(eligibleIds(five)).not.toContain("NX-FIN-03"); // 6–10
  });

  it("вестибулярное ограничение исключает упражнения с вестибулярной нагрузкой", () => {
    const input = makeInput({ profile: makeProfile({ constraints: ["vestibular"] }) });
    const reasons = reasonsOf(input, "NX-MOT-04");
    expect(reasons).toEqual([{ code: "excl.vestibular" }]);
    expect(formatReason(reasons[0]!)).toBe(
      "Содержит вестибулярную нагрузку, а в профиле отмечено ограничение вестибулярной нагрузки.",
    );
    expect(eligibleIds(makeInput())).toContain("NX-MOT-04");
  });

  it("ограничение физической нагрузки исключает высокую интенсивность", () => {
    const input = makeInput({ profile: makeProfile({ constraints: ["physical"] }) });
    const reasons = reasonsOf(input, "NX-MOT-03");
    expect(reasons).toEqual([{ code: "excl.physical" }]);
    expect(formatReason(reasons[0]!)).toBe("Высокая интенсивность при отмеченном ограничении физической нагрузки.");
    expect(eligibleIds(input)).toContain("NX-MOT-05"); // средняя интенсивность допускается
  });

  it("стоп-сигнал: пауза, пока remaining > 0; дата, причина и остаток в тексте", () => {
    const model = modelFromLevels();
    model.stop["NX-MOT-01"] = { remaining: 2, date: "2026-12-01", reason: "жалоба на дискомфорт" };
    model.stop["NX-MOT-02"] = { remaining: 1, date: "2026-11-28", reason: "" };
    model.stop["NX-CRS-01"] = { remaining: 0, date: "2026-11-20", reason: "риск падения" };
    const input = makeInput({ model });
    const r1 = reasonsOf(input, "NX-MOT-01");
    expect(r1).toEqual([{ code: "excl.stop", params: { date: "2026-12-01", reason: "жалоба на дискомфорт", remaining: 2 } }]);
    expect(formatReason(r1[0]!)).toBe(
      "Стоп-сигнал на занятии 01.12.2026 (жалоба на дискомфорт). Пауза ещё 2 занятия; вернуть раньше может только специалист.",
    );
    expect(formatReason(reasonsOf(input, "NX-MOT-02")[0]!)).toBe(
      "Стоп-сигнал на занятии 28.11.2026. Пауза ещё 1 занятие; вернуть раньше может только специалист.",
    );
    expect(eligibleIds(input)).toContain("NX-CRS-01"); // пауза закончилась
  });

  it("исключено специалистом вручную", () => {
    const input = makeInput({ profile: makeProfile({ blocked: ["CG-MEM-02"] }) });
    const reasons = reasonsOf(input, "CG-MEM-02");
    expect(reasons).toEqual([{ code: "excl.blocked" }]);
    expect(formatReason(reasons[0]!)).toBe("Исключено специалистом вручную.");
  });

  it("порядок проверок: возраст → vestibular → physical → стоп → blocked; собираются все причины", () => {
    const model = modelFromLevels();
    model.stop["NX-MOT-03"] = { remaining: 1, date: "2026-12-01", reason: "сильная усталость" };
    const input = makeInput({
      model,
      profile: makeProfile({ constraints: ["physical", "vestibular"], blocked: ["NX-MOT-03", "NX-MOT-04"] }),
    });
    expect(reasonsOf(input, "NX-MOT-03").map((r) => r.code)).toEqual(["excl.physical", "excl.stop", "excl.blocked"]);
    expect(reasonsOf(input, "NX-MOT-04").map((r) => r.code)).toEqual(["excl.vestibular", "excl.blocked"]);
    const young = makeInput({ ...input, profile: { ...input.profile, birthYear: 2022 } });
    expect(reasonsOf(young, "NX-MOT-04").map((r) => r.code)).toEqual(["excl.age", "excl.vestibular", "excl.blocked"]);
    expect(reasonsOf(young, "CS-000").map((r) => r.code)).toEqual(["excl.manual"]);
  });

  it("звук — адаптация, а не исключение", () => {
    const input = makeInput({ profile: makeProfile({ constraints: ["sound"] }) });
    const res = safetyFilter(input);
    expect(res.adaptations).toEqual({ "NX-CRS-03": [{ code: "adapt.sound" }], "CG-REG-02": [{ code: "adapt.sound" }] });
    expect(eligibleIds(input)).toEqual(expect.arrayContaining(["NX-CRS-03", "CG-REG-02"]));
    expect(formatReason({ code: "adapt.sound" })).toBe(
      "Адаптация: заменить звуковой сигнал на жест или карточку (чувствительность к звукам).",
    );
  });

  it("фильтры выполняются до скоринга: исключённые не попадают ни в рейтинг, ни в план", () => {
    const model = modelFromLevels({ MOT: 10, REG: 10 });
    model.stop["NX-MOT-01"] = { remaining: 2, date: "2026-12-01", reason: "отказ, плач" };
    const input = makeInput({
      model,
      profile: makeProfile({ constraints: ["vestibular", "physical"], blocked: ["CG-REG-02"] }),
    });
    const excludedIds = safetyFilter(input).excluded.map((e) => e.exerciseId);
    expect(excludedIds.sort()).toEqual(["CG-REG-02", "CS-000", "NX-MOT-01", "NX-MOT-03", "NX-MOT-04"]);
    const ranked = rankCandidates(input).map((c) => c.exerciseId);
    expect(ranked).toHaveLength(CATALOG.length - excludedIds.length);
    for (const id of excludedIds) expect(ranked).not.toContain(id);
    const plan = buildPlan(input);
    for (const id of excludedIds) expect(plan.items.map((i) => i.exerciseId)).not.toContain(id);
    expect(plan.excluded.every((e) => e.reasons.length > 0)).toBe(true);
    expect(plan.stages.safety).toEqual({ excluded: 5, total: 20, excludedIds: safetyFilter(input).excluded.map((e) => e.exerciseId) });
  });
});
