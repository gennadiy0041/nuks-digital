import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  applySessionResults,
  buildPlan,
  CATALOG,
  DEMO_CHILDREN,
  formatDate,
  formatReason,
  pluralRu,
  REASON_CODES,
  simulateDemoChild,
  STOP_REASONS,
  type Exercise,
  type Reason,
} from "../src/index";
import { makeInput, makeProfile, modelFromLevels, NOW } from "./helpers";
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
  // Редкие ветки на упражнениях каталога (названия резолвятся): второе интенсивное упражнение
  // («Канатоходец» и «Перекрёстное ползание» помечены интенсивными — лучшие для приоритетов MOT и CRS),
  // возраст не вычисляется, стоп-сигнал с неизвестным остатком паузы.
  const twoHigh: Exercise[] = CATALOG.map((e) =>
    e.id === "NX-MOT-02" || e.id === "NX-CRS-02" ? { ...e, intensity: "high" as const } : e,
  );
  fromPlan(buildPlan(makeInput({ catalog: twoHigh })));
  fromPlan(buildPlan(makeInput({ profile: makeProfile({ birthYear: Number.NaN }) })));
  const unknownPause = modelFromLevels();
  unknownPause.stop["NX-MOT-01"] = { remaining: Number.NaN, date: "2026-12-01", reason: "риск падения" };
  fromPlan(buildPlan(makeInput({ model: unknownPause })));
  return out;
}

describe("formatReason: покрытие всех кодов", () => {
  const reasons = emittedReasons();
  const codes = [...new Set(reasons.map((r) => r.code))].sort();

  it("движок выдаёт все коды, и у каждого есть шаблон", () => {
    expect(codes).toEqual([
      "adapt.sound",
      "asm.highIntensityLimit",
      "asm.timeTrim",
      "excl.age",
      "excl.ageUnknown",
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
    ]);
    expect([...REASON_CODES].sort()).toEqual(codes); // ни одного недостижимого шаблона
  });

  it("ни один код и ни один параметр не протекает в текст (ru, en, kk)", () => {
    for (const r of reasons) {
      for (const lang of ["ru", "en", "kk"] as const) {
        const text = formatReason(r, lang);
        expect(text.length, `${r.code} ${lang}`).toBeGreaterThan(5);
        expect(LEAK.test(text), `${r.code} ${lang}: ${text}`).toBe(false);
        expect(DOMAIN_CODE.test(text), `${r.code} ${lang}: ${text}`).toBe(false);
      }
    }
  });

  it("kk — свой текст на казахском, en — без кириллицы (кроме причины стопа, которую ввёл специалист)", () => {
    for (const r of reasons) expectTranslated(r);
  });
});

/** Утечки кодов, параметров и служебных значений в текст. */
const LEAK = /\b(?:excl|adapt|why|asm|upd)\.[a-zA-Z]+|undefined|NaN|\[object|\{|\}/;
const DOMAIN_CODE = /\b(?:MOT|CRS|FIN|ATT|MEM|REG)\b/;
const CYRILLIC = /[а-яёәғқңөұүһі]/i;
const KAZAKH_LETTER = /[әғқңөұүһі]/i;
/** Обрывки русских шаблонов в kk-тексте (откат на ru или недопереведённый шаблон). */
const RUSSIAN_IN_KK = /упражнен|заняти|специалист|ребён|сложност|прогноз|уровень|домен «|возвращаем|пауза|исключ|результат/i;

/** Текст без свободного текста из параметров: причина стопа выводится как есть, на языке специалиста. */
function withoutFreeText(text: string, r: Reason): string {
  let out = text;
  for (const key of ["reason", "stopReason"]) {
    const v = r.params?.[key];
    if (typeof v === "string" && v) out = out.split(`(${v})`).join("");
  }
  return out;
}

function expectTranslated(r: Reason) {
  const ru = formatReason(r, "ru");
  const kk = formatReason(r, "kk");
  const en = formatReason(r, "en");
  expect(kk, `${r.code}: kk = ru`).not.toBe(ru);
  expect(KAZAKH_LETTER.test(kk), `${r.code} kk: ${kk}`).toBe(true);
  expect(RUSSIAN_IN_KK.test(withoutFreeText(kk, r)), `${r.code} kk: ${kk}`).toBe(false);
  expect(CYRILLIC.test(withoutFreeText(en, r)), `${r.code} en: ${en}`).toBe(false);
}

describe("formatReason: каждый код на kk и en без утечек", () => {
  /** Полный набор параметров (все коды берут из него своё) и крайние наборы. */
  const FULL: Reason["params"] = {
    domain: "ATT",
    level: 33,
    priority: true,
    avg: 48,
    goal: "school",
    diff: 2,
    p: 74,
    zone: "in",
    lo: 60,
    hi: 80,
    kind: "repeat",
    role: "warmup",
    exerciseId: "NX-MOT-01",
    limit: 20,
    result: 100,
    before: 44,
    after: 47,
    min: 5,
    max: 10,
    age: 4.9,
    date: "2026-12-01",
    reason: "",
    remaining: 1,
  };
  const VARIANTS: Reason["params"][] = [
    FULL,
    {},
    { ...FULL, priority: false, zone: "easier", kind: "again", role: "main", remaining: 5 },
    { ...FULL, zone: "harder", kind: "mastered", role: "game", reason: "риск падения" },
    { ...FULL, zone: "?", kind: "maintain", role: "finish", remaining: "2" },
    { ...FULL, kind: "new", seen: true, role: "?" },
    { ...FULL, kind: "new", stopDate: "2026-11-30", stopReason: "отказ, плач" },
    { ...FULL, kind: "?", domain: "REG", goal: "hand", exerciseId: "CG-MEM-01", remaining: Number.NaN },
  ];

  it("все шаблоны, все языки, все варианты параметров", () => {
    expect(REASON_CODES.length).toBeGreaterThanOrEqual(20);
    for (const code of REASON_CODES) {
      for (const params of VARIANTS) {
        const r: Reason = { code, params };
        for (const lang of ["ru", "kk", "en"] as const) {
          const text = formatReason(r, lang);
          expect(text.length, `${code} ${lang}`).toBeGreaterThan(5);
          expect(LEAK.test(text), `${code} ${lang}: ${text}`).toBe(false);
          expect(DOMAIN_CODE.test(text), `${code} ${lang}: ${text}`).toBe(false);
          expect(text.trim(), `${code} ${lang}: пробелы по краям`).toBe(text);
          expect(text, `${code} ${lang}: двойной пробел`).not.toContain("  ");
        }
        expectTranslated(r);
      }
    }
  });

  it("незнакомый язык — русский шаблон", () => {
    for (const code of REASON_CODES) {
      const r: Reason = { code, params: FULL };
      expect(formatReason(r, "de" as never)).toBe(formatReason(r, "ru"));
    }
  });
});

describe("formatReason: казахские шаблоны", () => {
  it("объяснения §6.3", () => {
    expect(formatReason({ code: "why.domain", params: { domain: "ATT", level: 33, priority: true, avg: 48 } }, "kk")).toBe(
      "«Зейін» доменіне бағытталған: қазіргі деңгейі 33/100 — профильдің екі басымдығының бірі (профильдің орташа деңгейі 48)",
    );
    expect(formatReason({ code: "why.domain", params: { domain: "MEM", level: 56 } }, "kk")).toBe(
      "«Жұмыс жады» доменіне бағытталған: қазіргі деңгейі 56/100",
    );
    expect(formatReason({ code: "why.goal", params: { goal: "school" } }, "kk")).toBe("мақсатпен байланысты: «Мектепке дайындық»");
    expect(formatReason({ code: "why.difficulty", params: { diff: 2, p: 74, zone: "in", lo: 60, hi: 80 } }, "kk")).toBe(
      "күрделілігі 2/5: өз бетінше орындау болжамы 74% — 60–80% мақсатты аймақта (шамасы келеді, бірақ күш салуды талап етеді)",
    );
    expect(formatReason({ code: "why.history", params: { kind: "new" } }, "kk")).toBe("жаңа жаттығу — жүктемені әртараптандыру");
    expect(formatReason({ code: "why.history", params: { kind: "new", stopDate: "2026-12-01", stopReason: "риск падения" } }, "kk")).toBe(
      "үзілістен кейін қайтарамыз: 2026 ж. 1 желтоқсан күнгі сабақта тоқтау белгісі берілген (құлап қалу қаупі)",
    );
    expect(formatReason({ code: "why.role", params: { role: "finish" } }, "kk")).toBe("сабырлы аяқтау");
    expect(formatReason({ code: "why.vestibularSafe" }, "kk")).toBe("вестибулярлық жүктеме жоқ — профильдегі шектеу ескерілді");
  });

  it("исключения, сборка и журнал", () => {
    expect(formatReason({ code: "excl.age", params: { min: 5, max: 10, age: 4.9 } }, "kk")).toBe(
      "Жаттығудың жас аралығы — 5–10 жас, баланың жасы — 4,9.",
    );
    expect(formatReason({ code: "excl.stop", params: { date: "2026-12-01", reason: "", remaining: 1 } }, "kk")).toBe(
      "2026 ж. 1 желтоқсан күнгі сабақта тоқтау белгісі берілді. Үзіліс тағы 1 сабаққа созылады; жаттығуды ертерек тек маман қайтара алады.",
    );
    expect(formatReason({ code: "excl.stop", params: { date: "", reason: "отказ, плач" } }, "kk")).toBe(
      "Сабақта тоқтау белгісі берілді (бас тарту, жылау). Үзіліс жалғасуда; жаттығуды ертерек тек маман қайтара алады.",
    );
    expect(formatReason({ code: "asm.timeTrim", params: { exerciseId: "NX-FIN-02", limit: 20 } }, "kk")).toBe(
      "«Сақина» жаттығуы жоспардан алынды: сабақ 20 минуттық шектеуге сыймады.",
    );
    expect(formatReason({ code: "upd.stopped", params: { exerciseId: "NX-MOT-01", reason: "риск падения", remaining: 2 } }, "kk")).toBe(
      "«Құтан» жаттығуы тоқтатылды (құлап қалу қаупі). Үзіліс 2 сабаққа созылады; жаттығуды ертерек тек маман қайтара алады.",
    );
    expect(formatReason({ code: "upd.easier", params: { exerciseId: "NX-MOT-01", result: 100, p: 62 } }, "kk")).toBe(
      "«Құтан»: нәтиже 100%, болжам 62% болған — жаттығу күтілгеннен жеңіл; жүйе күрделілігін арттырады.",
    );
    expect(formatReason({ code: "upd.level", params: { domain: "CRS", before: 44, after: 47 } }, "kk")).toBe(
      "«Қозғалыс үйлесімі» домені: 44 → 47",
    );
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
      "Упражнение «Колечко» убрано из плана: занятие не укладывалось в лимит 20 мин.",
    );
    expect(formatReason({ code: "asm.highIntensityLimit", params: { exerciseId: "NX-MOT-03" } })).toBe(
      "Упражнение «Лягушка и зайчик» не включено: в плане уже есть упражнение высокой интенсивности (не больше одного на занятие).",
    );
    expect(formatReason({ code: "upd.stopped", params: { exerciseId: "NX-MOT-01", reason: "риск падения", remaining: 2 } })).toBe(
      "Упражнение «Цапля» остановлено (риск падения). Пауза на 2 занятия; вернуть раньше может только специалист.",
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

  it("ru: причастие согласуется со словом «упражнение», а не с названием (женский род, множественное число)", () => {
    // Названия не среднего рода: «Сортировка по правилу», «Цапля» (ж. р.), «Лягушка и зайчик» (мн. ч.).
    // Раньше: «Сортировка по правилу» убрано…, «Лягушка и зайчик» остановлено…
    const alina = simulateDemoChild(DEMO_CHILDREN[1]!, NOW);
    const amir = simulateDemoChild(DEMO_CHILDREN[0]!, NOW);
    const shipped = [
      ...alina.sessions.flatMap((s) => s.plan.notes),
      ...amir.sessions.flatMap((s) => s.outcome.journal.filter((j) => j.code === "upd.stopped")),
    ].map((r) => formatReason(r));
    expect(shipped).toEqual([
      "Упражнение «Сортировка по правилу» убрано из плана: занятие не укладывалось в лимит 20 мин.",
      "Упражнение «Колечко» убрано из плана: занятие не укладывалось в лимит 20 мин.",
      "Упражнение «Лягушка и зайчик» остановлено (жалоба на усталость в ногах). Пауза на 2 занятия; вернуть раньше может только специалист.",
    ]);
    for (const code of ["asm.timeTrim", "asm.highIntensityLimit", "upd.stopped"]) {
      for (const e of CATALOG.filter((x) => !x.manual)) {
        const text = formatReason({ code, params: { exerciseId: e.id, limit: 20, reason: "риск падения", remaining: 2 } });
        expect(text.startsWith(`Упражнение «${e.name}» `), text).toBe(true);
      }
    }
  });

  it("исключения: возраст не вычисляется; стоп-сигнал с неизвестным остатком паузы", () => {
    expect(formatReason({ code: "excl.ageUnknown", params: { min: 6, max: 10 } })).toBe(
      "Не удалось определить возраст ребёнка: проверьте год и месяц рождения в профиле. Возрастной диапазон упражнения 6–10 лет.",
    );
    expect(formatReason({ code: "excl.stop", params: { date: "2026-12-01", reason: "" } })).toBe(
      "Стоп-сигнал на занятии 1 декабря 2026. Пауза продолжается; вернуть раньше может только специалист.",
    );
    // число в строке по-прежнему понимается
    expect(formatReason({ code: "excl.stop", params: { date: "2026-12-01", reason: "", remaining: "2" } })).toBe(
      "Стоп-сигнал на занятии 1 декабря 2026. Пауза ещё 2 занятия; вернуть раньше может только специалист.",
    );
  });
});

/* ───────── тексты §6.2–§6.4 сверяются с docs/NUKS_SPEC.md (если документ рядом) ───────── */

const specPath = fileURLToPath(new URL("../../../docs/NUKS_SPEC.md", import.meta.url));
const hasSpec = existsSync(specPath);

describe.skipIf(!hasSpec)("тексты совпадают с NUKS_SPEC.md", () => {
  const spec = hasSpec ? readFileSync(specPath, "utf8").replace(/\r\n/g, "\n") : "";
  const section = (start: string, end: string): string => {
    const a = spec.indexOf(start);
    const b = spec.indexOf(end, a + start.length);
    if (a < 0 || b < 0) throw new Error(`нет раздела ${start} … ${end}`);
    return spec.slice(a, b);
  };
  const quoted = (text: string, re: RegExp): string => {
    const m = re.exec(text);
    if (!m || m[1] === undefined) throw new Error(`нет в спецификации: ${re}`);
    return m[1];
  };
  const s62 = section("### 6.2", "Скоринг кандидатов");
  const s63 = section("### 6.3", "### 6.4");
  const s64 = section("### 6.4", "### 6.5");
  /** Фрагмент обязан стоять в спецификации — так тест привязан к источнику правды. */
  const frag = (sec: string, f: string): string => {
    expect(sec, f).toContain(f);
    return f.slice(1, -1);
  };

  it("§6.2: исключения и адаптация — дословно", () => {
    expect(formatReason({ code: "excl.manual" })).toBe(quoted(s62, /`manual` → исключить: «([^»]+)»/));
    expect(formatReason({ code: "excl.vestibular" })).toBe(quoted(s62, /→ «(Содержит вестибулярную[^»]+)»/));
    expect(formatReason({ code: "excl.physical" })).toBe(quoted(s62, /→ «(Высокая интенсивность[^»]+)»/));
    expect(formatReason({ code: "excl.blocked" })).toBe(quoted(s62, /→ «(Исключено специалистом вручную\.)»/));
    expect(formatReason({ code: "adapt.sound" })).toBe(quoted(s62, /→\n?«(Адаптация: [^»]+)»/));
    const age = quoted(s62, /→ «(Возрастной диапазон[^»]+)»/).replace("A–B", "6–10").replace("X,Y", "5,8");
    expect(formatReason({ code: "excl.age", params: { min: 6, max: 10, age: 5.8 } })).toBe(age);
    const stop = quoted(s62, /→ «(Стоп-сигнал на занятии[^»]+)»/)
      .replace("ДАТА", "1 декабря 2026")
      .replace("(причина)", "(жалоба на усталость в ногах)")
      .replace("N занятий", "5 занятий");
    expect(formatReason({ code: "excl.stop", params: { date: "2026-12-01", reason: "жалоба на усталость в ногах", remaining: 5 } })).toBe(stop);
  });

  it("§6.3: шаблоны объяснений", () => {
    frag(s63, "«работает на домен «X»: текущий уровень N/100»");
    frag(s63, "«— один из двух приоритетов профиля (средний уровень профиля M)»");
    expect(formatReason({ code: "why.domain", params: { domain: "ATT", level: 33, priority: true, avg: 48 } })).toBe(
      "работает на домен «Внимание»: текущий уровень 33/100 — один из двух приоритетов профиля (средний уровень профиля 48)",
    );
    frag(s63, "«связано с целью: «Цель»»");
    frag(s63, "«сложность D/5: прогноз самостоятельного выполнения P%»");
    const zones = {
      in: frag(s63, "«в целевой зоне 60–80% (посильно, но с усилием)»"),
      easier: frag(s63, "«чуть легче целевой зоны, лучший безопасный вариант»"),
      harder: frag(s63, "«чуть сложнее целевой зоны, нужна помощь специалиста»"),
    };
    for (const [zone, f] of Object.entries(zones)) {
      const text = formatReason({ code: "why.difficulty", params: { diff: 3, p: 70, zone, lo: 60, hi: 80 } });
      expect(text.startsWith("сложность 3/5: прогноз самостоятельного выполнения 70%"), text).toBe(true);
      expect(text).toContain(f);
    }
    expect(formatReason({ code: "why.vestibularSafe" })).toBe(frag(s63, "«без вестибулярной нагрузки — учтено ограничение из профиля»"));
    expect(formatReason({ code: "why.role", params: { role: "warmup" } })).toBe(frag(s63, "«разминка, низкая или средняя интенсивность»"));
    expect(formatReason({ code: "why.role", params: { role: "game" } })).toBe(frag(s63, "«цифровое игровое упражнение, результат фиксируется автоматически»"));
    expect(formatReason({ code: "why.role", params: { role: "finish" } })).toBe(frag(s63, "«спокойное завершение»"));
  });

  it("§6.4: журнал и варианты причины остановки", () => {
    frag(s64, "«результат X% при прогнозе P% — упражнение легче/сложнее, чем ожидалось; система повысит/снизит сложность…»");
    expect(formatReason({ code: "upd.easier", params: { exerciseId: "NX-MOT-01", result: 100, p: 62 } })).toContain(
      "результат 100% при прогнозе 62% — упражнение легче, чем ожидалось; система повысит сложность",
    );
    expect(formatReason({ code: "upd.harder", params: { exerciseId: "NX-MOT-01", result: 0, p: 62 } })).toContain(
      "результат 0% при прогнозе 62% — упражнение сложнее, чем ожидалось; система снизит сложность",
    );
    frag(s64, "«Домен «X»: A → B»");
    expect(formatReason({ code: "upd.level", params: { domain: "ATT", before: 33, after: 36 } })).toBe("Домен «Внимание»: 33 → 36");
    const reasons = [...quoted(s64, /\(варианты: ([^)]+)\)/).matchAll(/«([^»]+)»/g)].map((m) => m[1]);
    expect([...STOP_REASONS]).toEqual(reasons);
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

  it("даты: kk — «2026 ж. 1 желтоқсан», как Intl.DateTimeFormat('kk', { dateStyle: 'long' })", () => {
    expect(formatDate("2026-12-01", "kk")).toBe("2026 ж. 1 желтоқсан");
    expect(formatDate("2026-12-01T10:00:00Z", "kk")).toBe("2026 ж. 1 желтоқсан");
    const months = Array.from({ length: 12 }, (_, i) => formatDate(`2027-${String(i + 1).padStart(2, "0")}-08`, "kk"));
    expect(months).toEqual(
      ["қаңтар", "ақпан", "наурыз", "сәуір", "мамыр", "маусым", "шілде", "тамыз", "қыркүйек", "қазан", "қараша", "желтоқсан"].map(
        (m) => `2027 ж. 8 ${m}`,
      ),
    );
    if (Intl.DateTimeFormat.supportedLocalesOf(["kk"]).length > 0) {
      const intl = new Intl.DateTimeFormat("kk", { dateStyle: "long", timeZone: "UTC" });
      for (let i = 0; i < 12; i++) expect(months[i]).toBe(intl.format(new Date(Date.UTC(2027, i, 8))));
    }
    expect(formatDate("вчера", "kk")).toBe("вчера");
    expect(formatDate("2026-13-01", "kk")).toBe("2026-13-01");
  });

  it("даты: ru — «1 декабря 2026», как в интерфейсе кабинета; en — ISO", () => {
    expect(formatDate("2026-12-01")).toBe("1 декабря 2026");
    expect(formatDate("2026-12-01T10:00:00Z")).toBe("1 декабря 2026");
    const months = Array.from({ length: 12 }, (_, i) => formatDate(`2027-${String(i + 1).padStart(2, "0")}-08`));
    expect(months).toEqual([
      "8 января 2027",
      "8 февраля 2027",
      "8 марта 2027",
      "8 апреля 2027",
      "8 мая 2027",
      "8 июня 2027",
      "8 июля 2027",
      "8 августа 2027",
      "8 сентября 2027",
      "8 октября 2027",
      "8 ноября 2027",
      "8 декабря 2027",
    ]);
    expect(formatDate("2026-12-01", "en")).toBe("2026-12-01");
    expect(formatDate("вчера")).toBe("вчера");
    // несуществующий месяц выводится как есть
    expect(formatDate("2026-13-01")).toBe("2026-13-01");
  });

  it("история: возврат после паузы стоп-сигнала и «не было на двух последних занятиях»", () => {
    const stop = { code: "why.history", params: { kind: "new", stopDate: "2026-12-01", stopReason: "риск падения" } };
    expect(formatReason(stop)).toBe("возвращаем после паузы: стоп-сигнал на занятии 1 декабря 2026 (риск падения)");
    expect(formatReason(stop, "en")).toBe("back after a pause: stop signal at the session on 2026-12-01 (risk of falling)");
    // Свободный текст специалиста не переводится.
    const free = { code: "why.history", params: { kind: "new", stopDate: "2026-12-01", stopReason: "устал после прогулки" } };
    expect(formatReason(free, "en")).toBe("back after a pause: stop signal at the session on 2026-12-01 (устал после прогулки)");
    expect(formatReason({ code: "why.history", params: { kind: "new", stopDate: "2026-12-01" } })).toBe(
      "возвращаем после паузы: стоп-сигнал на занятии 1 декабря 2026",
    );
    const seen = { code: "why.history", params: { kind: "new", seen: true } };
    expect(formatReason(seen)).toBe("не было на двух последних занятиях — разнообразие нагрузки");
    expect(formatReason(seen, "en")).toBe("not in the last two sessions — variety of load");
    expect(formatReason({ code: "why.history", params: { kind: "new" } })).toBe("новое упражнение — разнообразие нагрузки");
  });
});
