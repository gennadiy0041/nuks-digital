import { describe, expect, it } from "vitest";
import {
  applySessionResults,
  buildPlan,
  DEMO_CHILDREN,
  formatDate,
  formatReason,
  pluralRu,
  REASON_CODES,
  simulateDemoChild,
  type Reason,
} from "../src/index";
import { NOW } from "./helpers";
import { randomInputs } from "./random";

/** Все причины, которые движок реально выдаёт: демо-симуляции + случайные планы + журналы обновления. */
function emittedReasons(): Reason[] {
  const out: Reason[] = [];
  const fromPlan = (plan: ReturnType<typeof buildPlan>) => {
    for (const item of plan.items) out.push(...item.reasons, ...item.adaptations);
    for (const e of plan.excluded) out.push(...e.reasons);
    for (const c of plan.candidates) out.push(...c.adaptations);
    out.push(...plan.notes);
  };
  for (const spec of DEMO_CHILDREN) {
    const sim = simulateDemoChild(spec, NOW);
    for (const s of sim.sessions) {
      fromPlan(s.plan);
      out.push(...s.outcome.journal);
    }
    fromPlan(sim.nextPlan);
  }
  for (const { input } of randomInputs(777, 300)) {
    const plan = buildPlan(input);
    fromPlan(plan);
    // журнал: прогон занятия с крайними результатами (q = 0 / 3 и стопы)
    const results = plan.items.map((it, i) =>
      i % 4 === 3
        ? { exerciseId: it.exerciseId, q: null, engagement: null, stopped: true, stopReason: "риск падения" }
        : { exerciseId: it.exerciseId, q: (i % 2 === 0 ? 3 : 0) as 0 | 3, engagement: 4, stopped: false },
    );
    const outcome = applySessionResults({
      model: input.model,
      planned: plan.items.map((it) => ({ exerciseId: it.exerciseId, P: it.P })),
      results,
      catalog: input.catalog,
      date: "2026-12-08",
      history: input.history,
    });
    out.push(...outcome.journal);
  }
  return out;
}

describe("formatReason: покрытие всех кодов", () => {
  const reasons = emittedReasons();
  const codes = [...new Set(reasons.map((r) => r.code))].sort();

  it("движок выдаёт все коды контракта, и у каждого есть шаблон", () => {
    expect(codes).toEqual(
      [
        "adapt.sound",
        "asm.highIntensityLimit",
        "asm.timeTrim",
        "excl.age",
        "excl.blocked",
        "excl.manual",
        "excl.physical",
        "excl.stop",
        "excl.vestibular",
        "upd.easier",
        "upd.harder",
        "upd.level",
        "upd.stopped",
        "why.difficulty",
        "why.domain",
        "why.goal",
        "why.history",
        "why.role",
        "why.vestibularSafe",
      ].filter((c) => c !== "asm.highIntensityLimit"), // в каталоге одно интенсивное упражнение — проверяется отдельно
    );
    for (const c of codes) expect(REASON_CODES).toContain(c);
    expect(REASON_CODES).toContain("asm.highIntensityLimit");
  });

  it("ни один код и ни один параметр не протекает в текст (ru, en, kk)", () => {
    const leak = /\b(?:excl|adapt|why|asm|upd)\.[a-zA-Z]+|undefined|NaN|\[object|\{|\}/;
    const domainCode = /\b(?:MOT|CRS|FIN|ATT|MEM|REG)\b/;
    for (const r of reasons) {
      for (const lang of ["ru", "en", "kk"] as const) {
        const text = formatReason(r, lang);
        expect(text.length, `${r.code} ${lang}`).toBeGreaterThan(5);
        expect(leak.test(text), `${r.code} ${lang}: ${text}`).toBe(false);
        expect(domainCode.test(text), `${r.code} ${lang}: ${text}`).toBe(false);
      }
      expect(formatReason(r, "kk")).toBe(formatReason(r, "ru"));
    }
  });
});

describe("formatReason: шаблоны §6.3", () => {
  it("домен и приоритет", () => {
    expect(formatReason({ code: "why.domain", params: { domain: "ATT", level: 33, priority: true, avg: 48 } })).toBe(
      "работает на домен «Внимание»: текущий уровень 33/100 — один из двух приоритетов профиля (средний уровень профиля 48)",
    );
    expect(formatReason({ code: "why.domain", params: { domain: "MEM", level: 56 } })).toBe(
      "работает на домен «Рабочая память»: текущий уровень 56/100",
    );
    expect(formatReason({ code: "why.domain", params: { domain: "MEM", level: 56 } }, "en")).toBe(
      "works on the “Working memory” domain: current level 56/100",
    );
  });

  it("цель, сложность, история, вестибулярная безопасность, роль", () => {
    expect(formatReason({ code: "why.goal", params: { goal: "school" } })).toBe("связано с целью: «Подготовка к школе»");
    expect(formatReason({ code: "why.difficulty", params: { diff: 2, p: 74, zone: "in", lo: 60, hi: 80 } })).toBe(
      "сложность 2/5: прогноз самостоятельного выполнения 74% — в целевой зоне 60–80% (посильно, но с усилием)",
    );
    expect(formatReason({ code: "why.difficulty", params: { diff: 1, p: 91, zone: "easier", lo: 60, hi: 80 } })).toBe(
      "сложность 1/5: прогноз самостоятельного выполнения 91% — чуть легче целевой зоны, лучший безопасный вариант",
    );
    expect(formatReason({ code: "why.difficulty", params: { diff: 4, p: 26, zone: "harder", lo: 60, hi: 80 } })).toBe(
      "сложность 4/5: прогноз самостоятельного выполнения 26% — чуть сложнее целевой зоны, нужна помощь специалиста",
    );
    expect(formatReason({ code: "why.history", params: { kind: "repeat" } })).toContain("повторяем для закрепления");
    expect(formatReason({ code: "why.history", params: { kind: "again" } })).toContain("ещё один повтор");
    expect(formatReason({ code: "why.history", params: { kind: "mastered" } })).toContain("освоено — акцент смещается");
    expect(formatReason({ code: "why.history", params: { kind: "maintain" } })).toBe("возвращаем для поддержания навыка");
    expect(formatReason({ code: "why.history", params: { kind: "new" } })).toBe("новое упражнение — разнообразие нагрузки");
    expect(formatReason({ code: "why.vestibularSafe" })).toBe("без вестибулярной нагрузки — учтено ограничение из профиля");
    expect(formatReason({ code: "why.role", params: { role: "warmup" } })).toBe("разминка, низкая или средняя интенсивность");
    expect(formatReason({ code: "why.role", params: { role: "game" } })).toBe(
      "цифровое игровое упражнение, результат фиксируется автоматически",
    );
    expect(formatReason({ code: "why.role", params: { role: "finish" } })).toBe("спокойное завершение");
  });

  it("заметки сборки и журнал", () => {
    expect(formatReason({ code: "asm.timeTrim", params: { exerciseId: "NX-FIN-02", limit: 20 } })).toBe(
      "«Колечко» убрано из плана: занятие не укладывалось в лимит 20 мин.",
    );
    expect(formatReason({ code: "asm.highIntensityLimit", params: { exerciseId: "NX-MOT-03" } })).toBe(
      "«Лягушка и зайчик» не включено: в плане уже есть упражнение высокой интенсивности (не больше одного на занятие).",
    );
    expect(formatReason({ code: "upd.level", params: { domain: "CRS", before: 44, after: 47 } })).toBe(
      "Домен «Реципрокная координация»: 44 → 47",
    );
    expect(formatReason({ code: "upd.level", params: { domain: "CRS", before: 44, after: 47 } }, "en")).toBe(
      "Domain “Reciprocal coordination”: 44 → 47",
    );
    expect(formatReason({ code: "upd.easier", params: { exerciseId: "NX-MOT-01", result: 100, p: 62 } }, "en")).toBe(
      "“Heron”: result 100% with a forecast of 62% — easier than expected; the system will raise the difficulty.",
    );
  });

  it("исключения на английском", () => {
    expect(formatReason({ code: "excl.age", params: { min: 5, max: 10, age: 4.9 } }, "en")).toBe(
      "The exercise age range is 5–10 years; the child is 4.9.",
    );
    expect(formatReason({ code: "excl.stop", params: { date: "2026-12-01", reason: "", remaining: 1 } }, "en")).toBe(
      "Stop signal at the session on 2026-12-01. Paused for 1 more session; only a specialist can bring it back earlier.",
    );
  });

  it("неизвестный код возвращается как есть (ошибка разработчика видна сразу)", () => {
    expect(formatReason({ code: "x.unknown" })).toBe("x.unknown");
  });
});

describe("вспомогательные форматтеры", () => {
  it("множественное число по-русски", () => {
    const w = (n: number) => `${n} ${pluralRu(n, "занятие", "занятия", "занятий")}`;
    expect([1, 2, 4, 5, 11, 12, 14, 21, 22, 25, 101, 111].map(w)).toEqual([
      "1 занятие",
      "2 занятия",
      "4 занятия",
      "5 занятий",
      "11 занятий",
      "12 занятий",
      "14 занятий",
      "21 занятие",
      "22 занятия",
      "25 занятий",
      "101 занятие",
      "111 занятий",
    ]);
  });

  it("даты", () => {
    expect(formatDate("2026-12-01")).toBe("01.12.2026");
    expect(formatDate("2026-12-01T10:00:00Z")).toBe("01.12.2026");
    expect(formatDate("2026-12-01", "en")).toBe("2026-12-01");
    expect(formatDate("вчера")).toBe("вчера");
  });
});
