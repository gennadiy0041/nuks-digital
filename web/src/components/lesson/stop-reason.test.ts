import { STOP_REASONS } from "@nuks/engine";
import { describe, expect, it } from "vitest";
import { formatDecimal } from "./bits";
import { stopReasonFor, stopReasonLabels, stopReasonOptions } from "./format";
import { displayStopReason } from "./stop-reason";

describe("причина остановки на языке интерфейса", () => {
  it("кнопки окна «Стоп»: в БД уходит русский канонический текст, подпись — перевод", () => {
    for (const lang of ["ru", "kk", "en"] as const) {
      const options = stopReasonOptions(lang);
      expect(options.map((o) => o.value)).toEqual([...STOP_REASONS]);
      if (lang === "ru") expect(options.every((o) => o.label === o.value)).toBe(true);
      else expect(options.every((o) => o.label !== o.value)).toBe(true);
      if (lang === "en") expect(options.some((o) => /[а-яё]/i.test(o.label))).toBe(false);
    }
    expect(stopReasonOptions("en").map((o) => o.label)).toContain("severe tiredness");
    expect(stopReasonOptions("kk").map((o) => o.label)).toContain("қатты шаршау");
  });

  it("русский текст не меняется ни в каком виде", () => {
    for (const stored of ["сильная усталость", "сильная усталость: хотел пить", "мама забрала раньше", "отказ, плач"]) {
      expect(stopReasonFor(stored, "ru")).toBe(stored);
    }
  });

  it("стандартная причина и её уточнение: переводится только причина", () => {
    expect(stopReasonFor("сильная усталость", "en")).toBe("severe tiredness");
    expect(stopReasonFor("сильная усталость: хотел пить", "en")).toBe("severe tiredness: хотел пить");
    expect(stopReasonFor("риск падения: скользкий пол", "kk")).toBe("құлап қалу қаупі: скользкий пол");
    // Причина из демо-истории (не входит в STOP_REASONS, но переведена в движке)
    expect(stopReasonFor("жалоба на усталость в ногах", "en")).toBe("complaint of tired legs");
  });

  it("свободный текст специалиста остаётся как введён", () => {
    expect(stopReasonFor("мама забрала раньше", "en")).toBe("мама забрала раньше");
    expect(stopReasonFor("заметка: важно", "kk")).toBe("заметка: важно");
  });

  it("клиентский словарь: записанные причины без перевода в словарь не попадают", () => {
    const labels = stopReasonLabels("en", ["мама забрала раньше", null, "жалоба на усталость в ногах: после прыжков"]);
    expect(Object.hasOwn(labels, "мама забрала раньше")).toBe(false);
    expect(labels["жалоба на усталость в ногах"]).toBe("complaint of tired legs");
    expect(displayStopReason("жалоба на усталость в ногах: после прыжков", labels)).toBe(
      "complaint of tired legs: после прыжков",
    );
    // Опрос состояния отдаёт сырой текст из БД — тот же словарь переводит и новые остановки
    expect(displayStopReason("отказ, плач: устал", labels)).toBe("refusal, crying: устал");
  });

  it("ключи прототипа объекта не принимаются за переводы", () => {
    expect(displayStopReason("constructor", {})).toBe("constructor");
    expect(displayStopReason("toString: x", {})).toBe("toString: x");
  });
});

describe("десятичные числа для специалиста", () => {
  it("ru и kk — запятая (как раньше), en — точка", () => {
    expect(formatDecimal(2.345)).toBe("2,3");
    expect(formatDecimal(2.346, 2, "ru")).toBe("2,35");
    expect(formatDecimal(0.5, 2, "kk")).toBe("0,50");
    expect(formatDecimal(0.5, 2, "en")).toBe("0.50");
  });
});
