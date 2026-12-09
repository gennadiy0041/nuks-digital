import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  BADGES,
  BASE_STOP_SIGNALS,
  CATALOG,
  CHECKLIST,
  CONSTRAINTS,
  constraintName,
  constraintSource,
  DEFAULT_SETTINGS,
  DEMO_CHILDREN,
  DEMO_DATA_NOTE,
  DEMO_SPECIALIST,
  DOMAIN_CODES,
  domainName,
  DOMAINS,
  exerciseText,
  GAME_SPECIALIST_NOTE,
  getExercise,
  goalName,
  GOALS,
  LEVEL_NAMES,
  MANUAL_CARD_TEXT,
  SCORE_LABELS,
  type CoachKey,
  type Exercise,
} from "../src/index";
import { manualCardText } from "../src/content/catalog";
import { checklistText, scoreLabel } from "../src/content/checklist";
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
    expect(goalName("school", "kk")).toBe("Мектепке дайындық");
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
      "Ручные техники выполняются только очно специалистом с соответствующей подготовкой. AI-модуль их не рекомендует, родителям они не выдаются. В систематических обзорах 2024 года польза не подтверждена.",
    );
  });

  it("getExercise и exerciseText: переводы kk/en и откат на ru по каждому полю", () => {
    expect(getExercise("NX-MOT-01")?.name).toBe("Цапля");
    expect(getExercise("NOPE")).toBeUndefined();
    const ru = exerciseText(ex("NX-MOT-01"));
    expect(ru.name).toBe("Цапля");
    const en = exerciseText(ex("NX-MOT-01"), "en");
    expect(en.name).toBe("Heron");
    expect(en.instructions[0]).toBe("Stand up straight, hands on hips.");
    const kk = exerciseText(ex("NX-MOT-01"), "kk");
    expect(kk.name).toBe("Құтан");
    expect(kk.stopSignals).toHaveLength(BASE_STOP_SIGNALS.length);
    // нет перевода поля (или пустое поле) — берётся ru
    const partial: Exercise = { ...ex("NX-MOT-01"), i18n: { en: { name: "Heron", goal: "", instructions: [] } } };
    const fallback = exerciseText(partial, "en");
    expect(fallback.name).toBe("Heron");
    expect(fallback.goal).toBe(ru.goal);
    expect(fallback.instructions).toEqual(ru.instructions);
    expect(exerciseText(partial, "kk")).toEqual(ru);
    kk.instructions.push("x"); // копия, каталог не меняется
    expect(ex("NX-MOT-01").i18n?.kk?.instructions).toHaveLength(3);
    fallback.instructions.push("x");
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

/* ───────── переводы kk и en (черновики: kk — проверить носителем языка) ───────── */

const TR_LANGS = ["kk", "en"] as const;
const TEXT_FIELDS = ["name", "goal", "equipment", "expectedResult", "criterion"] as const;
const LIST_FIELDS = ["instructions", "safety", "stopSignals"] as const;
const CYRILLIC = /[а-яёәғқңөұүһі]/i;
const KAZAKH_LETTER = /[әғқңөұүһі]/i;
/** Обрывки непереведённого русского в kk: служебные слова и частые корни. */
const RUSSIAN_IN_KK =
  /(?<![а-яёәғқңөұүһі])(?:и|в|на|для|по|из|при|без|или)(?![а-яёәғқңөұүһі])|упражнен|ребён|специалист|заняти|выполн|равновес|внимани|движени/i;

/** Все тексты упражнения на языке перевода — с проверкой, что поле переведено. */
function translatedTexts(e: Exercise, lang: (typeof TR_LANGS)[number]): string[] {
  const tr = e.i18n?.[lang];
  expect(tr, `${e.id} ${lang}`).toBeDefined();
  const out: string[] = [];
  for (const f of TEXT_FIELDS) {
    const v = tr?.[f];
    expect(typeof v === "string" && v.length > 0, `${e.id} ${lang}.${f}`).toBe(true);
    out.push(v ?? "");
  }
  for (const f of LIST_FIELDS) {
    expect(tr?.[f], `${e.id} ${lang}.${f}`).toHaveLength(e[f].length);
    out.push(...(tr?.[f] ?? []));
  }
  return out;
}

function checkKk(text: string, where: string) {
  expect(RUSSIAN_IN_KK.test(text), `${where}: ${text}`).toBe(false);
}

function checkEn(text: string, where: string) {
  expect(CYRILLIC.test(text), `${where}: ${text}`).toBe(false);
}

describe("переводы kk и en", () => {
  it("каталог: все поля всех 20 записей переведены, списки той же длины, что ru", () => {
    for (const e of CATALOG) {
      for (const lang of TR_LANGS) {
        const texts = translatedTexts(e, lang);
        for (const t of texts) (lang === "kk" ? checkKk : checkEn)(t, `${e.id} ${lang}`);
        if (lang === "kk") expect(texts.some((t) => KAZAKH_LETTER.test(t)), e.id).toBe(true);
        // перевод — не копия русского (кроме «—» у КС)
        const ru = exerciseText(e);
        const tr = exerciseText(e, lang);
        for (const f of TEXT_FIELDS) if (ru[f] !== "—") expect(tr[f], `${e.id} ${lang}.${f}`).not.toBe(ru[f]);
        for (const f of LIST_FIELDS) tr[f].forEach((t, i) => expect(t, `${e.id} ${lang}.${f}[${i}]`).not.toBe(ru[f][i]));
      }
    }
  });

  it("каталог: одинаковая русская строка везде переведена одинаково (в т. ч. базовые показания к остановке)", () => {
    for (const lang of TR_LANGS) {
      const seen = new Map<string, string>();
      const remember = (ru: string, tr: string, where: string) => {
        const prev = seen.get(ru);
        if (prev !== undefined) expect(tr, `${where}: «${ru}»`).toBe(prev);
        else seen.set(ru, tr);
      };
      for (const e of CATALOG) {
        const ru = exerciseText(e);
        const tr = exerciseText(e, lang);
        for (const f of TEXT_FIELDS) remember(ru[f], tr[f], `${e.id} ${lang}.${f}`);
        for (const f of LIST_FIELDS) ru[f].forEach((t, i) => remember(t, tr[f][i] ?? "", `${e.id} ${lang}.${f}[${i}]`));
      }
      const baseTr = exerciseText(ex("NX-MOT-01"), lang).stopSignals;
      BASE_STOP_SIGNALS.forEach((t, i) => expect(seen.get(t), `${lang} BASE[${i}]`).toBe(baseTr[i]));
    }
  });

  it("каталог: имена в игре и в детском экране совпадают с названиями упражнений", () => {
    expect(exerciseText(ex("CG-ATT-01"), "kk").name).toBe("Қырағы көз");
    expect(exerciseText(ex("CG-MEM-01"), "kk").name).toBe("Жарқырауықтар");
    expect(exerciseText(ex("CG-REG-02"), "kk").name).toBe("Қатып қал — қозғал");
    expect(checklistText(CHECKLIST.find((i) => i.id === "REG2")!, "kk")).toContain("«Қатып қал»");
    expect(exerciseText(ex("NX-FIN-02"), "kk").name).toBe("Сақина");
    expect(checklistText(CHECKLIST.find((i) => i.id === "FIN3")!, "kk")).toContain("«сақина»");
  });

  it("заблокированная карточка КС: название, тексты и текст карточки", () => {
    expect(exerciseText(ex("CS-000"), "kk").name).toBe("Краниосакралдық бағыт");
    expect(exerciseText(ex("CS-000"), "en").instructions).toEqual(["Not digitized."]);
    expect(manualCardText()).toBe(MANUAL_CARD_TEXT);
    expect(manualCardText("ru")).toBe(MANUAL_CARD_TEXT);
    const kk = manualCardText("kk");
    expect(kk).not.toBe(MANUAL_CARD_TEXT);
    expect(KAZAKH_LETTER.test(kk)).toBe(true);
    checkKk(kk, "manualCardText kk");
    checkEn(manualCardText("en"), "manualCardText en");
    expect(manualCardText("de" as never)).toBe(MANUAL_CARD_TEXT);
  });

  it("чек-лист: 18 пунктов на kk и en, откат на ru", () => {
    for (const item of CHECKLIST) {
      for (const lang of TR_LANGS) {
        const t = item.i18n?.[lang] ?? "";
        expect(t.length, `${item.id} ${lang}`).toBeGreaterThan(5);
        expect(t, `${item.id} ${lang}`).not.toBe(item.text);
        expect(checklistText(item, lang)).toBe(t);
        if (lang === "kk") checkKk(t, item.id);
        else checkEn(t, item.id);
      }
      expect(checklistText(item)).toBe(item.text);
      expect(checklistText({ ...item, i18n: undefined }, "kk")).toBe(item.text);
    }
    expect(checklistText(CHECKLIST[0]!, "kk")).toBe("Бір аяқпен 10 секунд тұрады (әр аяқпен)");
    expect(checklistText(CHECKLIST[0]!, "en")).toBe("Stands on one leg for 10 seconds (each leg)");
  });

  it("шкала 0–3: переводы в неперечисляемом поле i18n, перебор даёт только четыре подписи", () => {
    expect(Object.keys(SCORE_LABELS)).toEqual(["0", "1", "2", "3"]);
    expect(Object.values(SCORE_LABELS)).toEqual(["Не выполняет", "С существенной помощью", "С небольшой помощью", "Самостоятельно"]);
    expect(JSON.parse(JSON.stringify(SCORE_LABELS))).toEqual({ ...SCORE_LABELS });
    expect(Object.isFrozen(SCORE_LABELS)).toBe(true);
    expect(Object.isFrozen(SCORE_LABELS.i18n.kk)).toBe(true);
    expect([0, 1, 2, 3].map((s) => scoreLabel(s as 0 | 1 | 2 | 3, "kk"))).toEqual([
      "Орындамайды",
      "Едәуір көмекпен",
      "Аздаған көмекпен",
      "Өз бетінше",
    ]);
    expect([0, 1, 2, 3].map((s) => SCORE_LABELS.i18n.en[s as 0 | 1 | 2 | 3])).toEqual([
      "Does not perform",
      "With substantial help",
      "With a little help",
      "Independently",
    ]);
    expect(scoreLabel(3)).toBe("Самостоятельно");
    expect(scoreLabel(3, "de" as never)).toBe("Самостоятельно");
  });

  it("цели, ограничения и источники сведений на kk и en", () => {
    for (const g of GOALS) {
      for (const lang of TR_LANGS) {
        const t = goalName(g.key, lang);
        expect(t, `${g.key} ${lang}`).not.toBe(g.name);
        if (lang === "kk") checkKk(t, g.key);
        else checkEn(t, g.key);
      }
    }
    for (const c of CONSTRAINTS) {
      for (const lang of TR_LANGS) {
        const name = constraintName(c.key, lang);
        const src = constraintSource(c.key, lang);
        expect(name, `${c.key} ${lang}`).not.toBe(c.name);
        expect(src, `${c.key} ${lang}`).not.toBe(c.source);
        for (const t of [name, src]) (lang === "kk" ? checkKk : checkEn)(t, `${c.key} ${lang}`);
      }
    }
    expect(goalName("hand", "kk")).toBe("Қолды жазуға дайындау");
    expect(constraintName("fatigue", "kk")).toBe("Тез шаршағыштық — сабақ 20 минуттан аспайды");
    expect(constraintSource("fatigue", "kk")).toBe("маманның бақылауы");
    expect(constraintSource("vestibular", "en")).toBe("according to the legal guardian / on a doctor’s recommendation");
  });

  it("домены: kk и en у всех шести", () => {
    for (const d of DOMAIN_CODES) {
      for (const lang of TR_LANGS) {
        for (const short of [false, true]) {
          const t = domainName(d, lang, short);
          expect(t, `${d} ${lang}`).not.toBe(domainName(d, "ru", short));
          if (lang === "en") checkEn(t, d);
        }
      }
    }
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

  /** Текст между двумя заголовками спецификации. */
  const section = (start: string, end: string): string => {
    const a = spec.indexOf(start);
    const b = spec.indexOf(end, a + start.length);
    if (a < 0 || b < 0) throw new Error(`нет раздела ${start} … ${end}`);
    return spec.slice(a, b);
  };
  const rows = (text: string, re: RegExp): string[][] => [...text.matchAll(re)].map((m) => m.slice(1).map((s) => s ?? ""));
  const quoted = (text: string, re: RegExp): string => {
    const m = re.exec(text);
    if (!m || m[1] === undefined) throw new Error(`нет в спецификации: ${re}`);
    return m[1];
  };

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

  it("таблицы §2–§4 целиком: порядок строк и ни одной лишней; шкала 0–3", () => {
    const s2 = rows(section("## 2.", "## 3."), /^\| (MOT|CRS|FIN|ATT|MEM|REG) \| ([^|]+?) \| ([^|]+?) \| ([^|]+?) \|$/gm);
    expect(DOMAINS.map((d) => [d.code, d.name, d.short, d.i18n?.kk?.name ?? ""])).toEqual(s2);
    const s3 = section("## 3.", "## 4.");
    const items = rows(s3, /^\| ((?:MOT|CRS|FIN|ATT|MEM|REG)\d) \| (MOT|CRS|FIN|ATT|MEM|REG) \| ([^|]+?) \|$/gm);
    expect(items).toHaveLength(18);
    expect(CHECKLIST.map((i) => [i.id, i.domain, i.text])).toEqual(items);
    const scale = rows(quoted(s3, /(Шкала 0–3: [^\n]+)/), /(\d) — «([^»]+)»/g);
    expect(scale.map(([k, v]) => [Number(k), v])).toEqual(([0, 1, 2, 3] as const).map((k) => [k, SCORE_LABELS[k]]));
    const s4 = section("## 4.", "## 5.");
    const goals = rows(s4, /^\| (attention|school|coord|selfreg|hand) \| ([^|]+?) \| ([^|]+?) \|$/gm);
    expect(GOALS.map((g) => [g.key, g.name, g.domains.join(", ")])).toEqual(goals);
    const cons = rows(s4, /^\| (vestibular|physical|fatigue|sound) \| ([^|]+?) \| ([^|]+?) \|$/gm);
    expect(CONSTRAINTS.map((c) => [c.key, c.name, c.source])).toEqual(cons);
  });

  it("текст заблокированной карточки КС (§5)", () => {
    const card = quoted(spec, /Текст заблокированной карточки КС: «([^»]+)»/).replace(/\n/g, " ");
    // в спецификации точка стоит после закрывающей кавычки — в тексте карточки она допустима
    expect(MANUAL_CARD_TEXT.replace(/\.$/, "")).toBe(card);
  });

  it("§6.5 названия уровней и значки; §6.6 подпись для специалиста; §7 настройки по умолчанию", () => {
    const s65 = section("### 6.5", "### 6.6");
    expect([...LEVEL_NAMES]).toEqual(quoted(s65, /названия уровней: ([^\n]+?)\.\n/).split(", "));
    const badges = rows(s65, /^\| (first|streak3|steady|eagle|firefly|half|effort|calm) \| ([^|]+?) \| ([^|]+?) \|$/gm);
    expect(BADGES.map((b) => [b.key, b.name, b.condition])).toEqual(badges);
    const s66 = section("### 6.6", "## 7.");
    expect(GAME_SPECIALIST_NOTE).toBe(quoted(s66, /Подпись для специалиста: «([^»]+)»/));
    const { lang: _lang, ...defaults } = JSON.parse(blocks[2] ?? "{}") as Record<string, unknown>;
    expect({ ...DEFAULT_SETTINGS }).toEqual(defaults); // lang не входит в контракт EngineSettings
  });

  it("§8 демо-данные: специалист, дети, баллы оценки, расписание, рост, seed, особое", () => {
    const s8 = section("## 8.", "## 9.");
    const parts = [...quoted(s8, /(Демо-специалист: [^\n]+)/).matchAll(/«([^»]+)»/g)].map((m) => m[1]);
    expect([DEMO_SPECIALIST.name, DEMO_SPECIALIST.title, DEMO_SPECIALIST.center]).toEqual(parts);
    expect(DEMO_DATA_NOTE).toBe(quoted(s8, /Подпись на графиках: «([^»]+)»/));
    const kids = rows(s8, /^\| (amir|alina|daniyal) \| ([^|]+?) \| (\d{4}-\d{2}) \| ([^|]+?) \| ([^|]+?) \| ([^|]+?) \|$/gm);
    expect(DEMO_CHILDREN.map((c) => [c.id, c.name, c.birth, c.goals.join(", "), c.constraints.join(", "), c.note])).toEqual(kids);
    const byName = new Map(DEMO_CHILDREN.map((c) => [c.name, c]));
    const listed = rows(s8, /^- (Амир|Алина): (.+)\.$/gm);
    expect(listed).toHaveLength(2);
    for (const [name, list] of listed) {
      const want = Object.fromEntries((list ?? "").split(", ").map((p) => [p.split(" ")[0] ?? "", Number(p.split(" ")[1])]));
      expect(Object.keys(want)).toHaveLength(18);
      expect({ ...byName.get(name ?? "")?.scores }).toEqual(want);
    }
    expect(s8).toContain("- Даниял: все пункты 1, кроме CRS3 = 0.");
    expect({ ...byName.get("Даниял")?.scores }).toEqual(Object.fromEntries(CHECKLIST.map((i) => [i.id, i.id === "CRS3" ? 0 : 1])));
    const sched = rows(s8, /^\| (Амир|Алина|Даниял) \| (\d+) \| ([^|]+?) \| ([^|]+?) \| (\d+) \| ([^|]+?) \|$/gm);
    expect(sched).toHaveLength(3);
    for (const [name, assess, sessions, growth, seed, special] of sched) {
      const c = byName.get(name ?? "")!;
      expect(c.assessmentDaysAgo).toBe(Number(assess));
      expect(c.sessionDaysAgo).toEqual(sessions === "—" ? [] : (sessions ?? "").split(", ").map(Number));
      const g: Record<string, number> = Object.fromEntries(DOMAIN_CODES.map((d) => [d, 0]));
      for (const m of (growth ?? "").matchAll(/([A-Z]{3}) (\.\d+)/g)) g[m[1] ?? ""] = Number(`0${m[2]}`);
      expect({ ...c.growth }).toEqual(g);
      expect(c.seed).toBe(Number(seed));
      const sm = /^на (\d+)-м занятии стоп основного двигательного упражнения: «([^»]+)»$/.exec(special ?? "");
      expect(c.stopOnSession).toEqual(sm ? { session: Number(sm[1]), reason: sm[2] } : undefined);
      if (!sm) expect(special).toBe("—");
    }
  });
});

/* ───────── тренеры сверяются с docs/CHARACTERS.md §3 (если документ рядом) ───────── */

const charsPath = fileURLToPath(new URL("../../../docs/CHARACTERS.md", import.meta.url));
const hasChars = existsSync(charsPath);

describe.skipIf(!hasChars)("тренеры совпадают с CHARACTERS.md §3", () => {
  it("19 упражнений: id, тренер и название; у КС тренера нет", () => {
    const md = hasChars ? readFileSync(charsPath, "utf8").replace(/\r\n/g, "\n") : "";
    const a = md.indexOf("## 3.");
    const s3 = md.slice(a, md.indexOf("## 4.", a));
    const ANIMAL: Record<string, CoachKey> = {
      Медвежонок: "bear",
      Обезьянка: "monkey",
      Зайчик: "rabbit",
      Лиса: "fox",
      Черепаха: "turtle",
      Ёжик: "hedgehog",
      Сова: "owl",
      Светлячок: "firefly",
    };
    const table = [...s3.matchAll(/^\| ([^|]+?) \| ((?:NX|CG)-[A-Z]{3}-\d{2}) \| ([^|]+?) \| (\d) \|$/gm)];
    expect(table).toHaveLength(19);
    expect(new Set(table.map((m) => m[2])).size).toBe(19);
    for (const [, title, id, animal] of table) {
      const e = getExercise(id ?? "");
      expect(e, id).toBeDefined();
      expect(e?.coach, `${id} ${animal}`).toBe(ANIMAL[animal ?? ""]);
      expect((title ?? "").startsWith(e?.name ?? "\u0000"), `${id}: ${title} vs ${e?.name}`).toBe(true);
    }
    expect(getExercise("CS-000")?.coach).toBeUndefined();
  });
});
