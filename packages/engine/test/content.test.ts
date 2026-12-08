import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  BASE_STOP_SIGNALS,
  CATALOG,
  CHECKLIST,
  CONSTRAINTS,
  constraintName,
  DOMAIN_CODES,
  domainName,
  DOMAINS,
  exerciseText,
  getExercise,
  goalName,
  GOALS,
  MANUAL_CARD_TEXT,
  SCORE_LABELS,
  type CoachKey,
} from "../src/index";
import { ex } from "./helpers";

describe("домены (§2)", () => {
  it("6 доменов в фиксированном порядке", () => {
    expect(DOMAIN_CODES).toEqual(["MOT", "CRS", "FIN", "ATT", "MEM", "REG"]);
    expect(DOMAINS.map((d) => d.code)).toEqual([...DOMAIN_CODES]);
  });

  it("названия ru / коротко / kk / en", () => {
    expect(domainName("FIN")).toBe("Мелкая моторика и зрительно-моторная координация");
    expect(domainName("FIN", "ru", true)).toBe("Мелкая моторика");
    expect(domainName("REG")).toBe("Саморегуляция и следование инструкции");
    expect(domainName("CRS", "kk")).toBe("Қозғалыс үйлесімі");
    expect(domainName("MEM", "kk", true)).toBe("Жұмыс жады");
    expect(domainName("ATT", "en")).toBe("Attention");
  });
});

describe("чек-лист (§3)", () => {
  it("18 пунктов, по 3 на домен, все — демо", () => {
    expect(CHECKLIST).toHaveLength(18);
    for (const d of DOMAIN_CODES) {
      expect(CHECKLIST.filter((i) => i.domain === d).map((i) => i.id)).toEqual([`${d}1`, `${d}2`, `${d}3`]);
    }
    expect(CHECKLIST.every((i) => i.status === "demo")).toBe(true);
  });

  it("тексты дословно", () => {
    expect(CHECKLIST.find((i) => i.id === "MOT3")?.text).toBe("Идёт по линии «пятка к носку» 3 метра");
    expect(CHECKLIST.find((i) => i.id === "ATT2")?.text).toBe("Находит заданный значок среди похожих (таблица 5×5)");
    expect(CHECKLIST.find((i) => i.id === "REG2")?.text).toBe("Останавливается по сигналу в игре «Замри»");
    expect(SCORE_LABELS[0]).toBe("Не выполняет");
    expect(SCORE_LABELS[3]).toBe("Самостоятельно");
  });
});

describe("цели и ограничения (§4)", () => {
  it("цели и их домены", () => {
    expect(GOALS.map((g) => [g.key, g.domains])).toEqual([
      ["attention", ["ATT", "REG"]],
      ["school", ["FIN", "MEM", "ATT"]],
      ["coord", ["MOT", "CRS"]],
      ["selfreg", ["REG"]],
      ["hand", ["FIN"]],
    ]);
    expect(goalName("attention")).toBe("Удержание внимания на занятиях");
    expect(goalName("hand")).toBe("Подготовка руки к письму");
    expect(goalName("school", "kk")).toBe("Подготовка к школе"); // kk — откат на ru
    expect(goalName("school", "en")).toBe("School readiness");
  });

  it("ограничения и источники сведений", () => {
    expect(CONSTRAINTS.map((c) => [c.key, c.name, c.source])).toEqual([
      ["vestibular", "Ограничение вестибулярной нагрузки (кружения, перекаты)", "со слов законного представителя / по рекомендации врача"],
      ["physical", "Ограничение интенсивной физической нагрузки", "со слов законного представителя / по рекомендации врача"],
      ["fatigue", "Быстрая утомляемость — занятие не дольше 20 минут", "наблюдение специалиста"],
      ["sound", "Чувствительность к громким звукам", "наблюдение специалиста"],
    ]);
    expect(constraintName("fatigue")).toBe("Быстрая утомляемость — занятие не дольше 20 минут");
  });
});

/** docs/CHARACTERS.md §3. */
const COACHES: Record<string, CoachKey> = {
  "NX-MOT-01": "bear",
  "NX-CRS-01": "bear",
  "NX-MOT-02": "fox",
  "NX-MOT-03": "rabbit",
  "CG-REG-02": "rabbit",
  "NX-FIN-01": "monkey",
  "NX-CRS-03": "monkey",
  "NX-REL-01": "turtle",
  "NX-CRS-02": "turtle",
  "NX-MOT-04": "hedgehog",
  "NX-FIN-02": "monkey",
  "NX-CRS-04": "hedgehog",
  "NX-MOT-05": "bear",
  "CG-REG-01": "bear",
  "CG-ATT-01": "owl",
  "CG-MEM-01": "firefly",
  "CG-ATT-02": "fox",
  "CG-MEM-02": "owl",
  "NX-FIN-03": "owl",
};

describe("каталог (§5)", () => {
  it("20 записей с уникальными id, все — демо и не для дома", () => {
    expect(CATALOG).toHaveLength(20);
    expect(new Set(CATALOG.map((e) => e.id)).size).toBe(20);
    expect(CATALOG.every((e) => e.status === "demo" && e.homeSafe === false)).toBe(true);
  });

  it("веса доменов в сумме дают 1 (кроме ручной техники)", () => {
    for (const e of CATALOG.filter((x) => !x.manual)) {
      const sum = Object.values(e.weights).reduce((s, w) => s + (w ?? 0), 0);
      expect(sum, e.id).toBeCloseTo(1, 10);
    }
  });

  it("категории, интенсивность, вестибулярная нагрузка, звук, игры", () => {
    expect(ex("NX-MOT-01").category).toBe("neuro");
    expect(ex("CG-ATT-02").category).toBe("cognitive");
    expect(ex("NX-REL-01").category).toBe("finish");
    expect(ex("CS-000").category).toBe("craniosacral");
    expect(CATALOG.filter((e) => e.intensity === "high").map((e) => e.id)).toEqual(["NX-MOT-03"]);
    expect(CATALOG.filter((e) => e.vestibular).map((e) => e.id)).toEqual(["NX-MOT-04"]);
    expect(CATALOG.filter((e) => e.sound).map((e) => e.id)).toEqual(["NX-CRS-03", "CG-REG-02"]);
    expect(ex("NX-MOT-04").intensity).toBe("medium");
    expect(ex("NX-MOT-01").intensity).toBe("low");
    expect(ex("CS-000").intensity).toBe("none");
    expect(ex("CG-ATT-01").game).toBe("gonogo");
    expect(ex("CG-MEM-01").game).toBe("sequence");
    expect(CATALOG.filter((e) => e.slot === "game").map((e) => e.id)).toEqual(["CG-ATT-01", "CG-MEM-01"]);
    expect(CATALOG.filter((e) => e.slot === "finish").map((e) => e.id)).toEqual(["NX-REL-01"]);
  });

  it("тренеры по CHARACTERS.md §3; у КС тренера нет", () => {
    for (const e of CATALOG) {
      if (e.id === "CS-000") expect(e.coach).toBeUndefined();
      else expect(e.coach, e.id).toBe(COACHES[e.id]);
    }
  });

  it("показания к остановке: BASE копируется, свои списки сохраняются", () => {
    expect(BASE_STOP_SIGNALS).toEqual([
      "Ребёнок жалуется на головокружение, боль или дискомфорт",
      "Бледность, сильная усталость, одышка",
      "Плач, выраженный отказ, нарастающее возбуждение",
      "Потеря равновесия с риском падения",
    ]);
    expect(ex("NX-MOT-01").stopSignals).toEqual([...BASE_STOP_SIGNALS]);
    expect(ex("NX-MOT-01").stopSignals).not.toBe(BASE_STOP_SIGNALS);
    expect(ex("CG-ATT-01").stopSignals).toEqual([
      "Жалобы на глаза",
      "Сильное возбуждение",
      "Плач, выраженный отказ, нарастающее возбуждение",
    ]);
    expect(ex("NX-REL-01").stopSignals).toEqual(["Головокружение", "Дискомфорт"]);
  });

  it("заблокированная карточка КС", () => {
    const cs = ex("CS-000");
    expect(cs.manual).toBe(true);
    expect(cs.slot).toBe("manual");
    expect(cs.weights).toEqual({});
    expect(cs.instructions).toEqual(["Не цифровизуется."]);
    expect(MANUAL_CARD_TEXT).toBe(
      "Ручные техники выполняются только очно специалистом с соответствующей подготовкой. AI-модуль их не рекомендует, родителям они не выдаются. Доказательная база направления ограничена.",
    );
  });

  it("getExercise и exerciseText с откатом на ru", () => {
    expect(getExercise("NX-MOT-01")?.name).toBe("Цапля");
    expect(getExercise("NOPE")).toBeUndefined();
    const ru = exerciseText(ex("NX-MOT-01"));
    expect(ru.name).toBe("Цапля");
    const en = exerciseText(ex("NX-MOT-01"), "en");
    expect(en.name).toBe("Heron");
    expect(en.instructions).toEqual(ru.instructions); // перевода нет — ru
    const kk = exerciseText(ex("NX-MOT-01"), "kk");
    expect(kk).toEqual(ru);
    kk.instructions.push("x"); // копия, каталог не меняется
    expect(ex("NX-MOT-01").instructions).toHaveLength(3);
  });

  it("контент заморожен от случайных мутаций", () => {
    expect(Object.isFrozen(CATALOG)).toBe(true);
    expect(Object.isFrozen(ex("NX-MOT-01").instructions)).toBe(true);
    expect(() => {
      (ex("NX-MOT-01") as { name: string }).name = "x";
    }).toThrow(TypeError);
  });
});

/* ───────── сверка с docs/NUKS_SPEC.md (если документ рядом) ───────── */

const specPath = fileURLToPath(new URL("../../../docs/NUKS_SPEC.md", import.meta.url));
const hasSpec = existsSync(specPath);

describe.skipIf(!hasSpec)("контент совпадает с NUKS_SPEC.md дословно", () => {
  const spec = hasSpec ? readFileSync(specPath, "utf8").replace(/\r\n/g, "\n") : "";
  const blocks = [...spec.matchAll(/```json\n([\s\S]*?)\n```/g)].map((m) => m[1] ?? "");

  it("каталог: все поля всех 20 записей", () => {
    const base = JSON.parse(blocks[0] ?? "[]") as string[];
    const raw = JSON.parse(blocks[1] ?? "[]") as Record<string, unknown>[];
    expect(raw).toHaveLength(20);
    const CAT: Record<string, string> = { Нейрофизические: "neuro", Когнитивные: "cognitive", Завершение: "finish", Краниосакральное: "craniosacral" };
    const INT: Record<string, string> = { низкая: "low", средняя: "medium", высокая: "high", "—": "none" };
    expect(CATALOG.map((e) => e.id)).toEqual(raw.map((r) => r.id));
    for (const r of raw) {
      const e = ex(String(r.id));
      expect(e.name).toBe(r.name);
      expect(e.category).toBe(CAT[String(r.cat)]);
      expect(e.slot).toBe(r.slot);
      expect(e.game).toBe(r.game);
      expect(e.manual).toBe(r.manual);
      expect(e.weights).toEqual(r.w);
      expect(e.goal).toBe(r.goal);
      expect(e.age).toEqual(r.age);
      expect(e.difficulty).toBe(r.diff);
      expect(e.durationMin).toBe(r.dur);
      expect(e.equipment).toBe(r.equip);
      expect(e.intensity).toBe(INT[String(r.intensity)]);
      expect(e.vestibular).toBe(r.vest);
      expect(e.sound).toBe(r.sound);
      expect(e.instructions).toEqual(r.instr);
      expect(e.safety).toEqual(r.safety);
      expect(e.stopSignals).toEqual(r.stop === "BASE" ? base : r.stop);
      expect(e.expectedResult).toBe(r.result);
      expect(e.criterion).toBe(r.crit);
    }
  });

  it("чек-лист и названия доменов", () => {
    for (const item of CHECKLIST) {
      expect(spec).toContain(`| ${item.id} | ${item.domain} | ${item.text} |`);
    }
    for (const d of DOMAINS) {
      expect(spec).toContain(`| ${d.code} | ${d.name} | ${d.short} | ${d.i18n?.kk?.name} |`);
    }
    for (const g of GOALS) expect(spec).toContain(`| ${g.key} | ${g.name} | ${g.domains.join(", ")} |`);
    for (const c of CONSTRAINTS) expect(spec).toContain(`| ${c.key} | ${c.name} | ${c.source} |`);
  });
});
