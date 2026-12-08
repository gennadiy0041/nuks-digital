import { describe, expect, it } from "vitest";
import {
  BADGES,
  DEMO_DATA_NOTE,
  GAME_SPECIALIST_NOTE,
  LEVEL_NAMES,
  STOP_REASONS,
  badgeText,
  demoDataNote,
  gameSpecialistNote,
  levelName,
  stopReasonText,
} from "../src/index";

const CYRILLIC = /[а-яё]/i;
const KAZAKH = /[әғқңөұүһі]/i;

describe("переводы коротких текстов движка (kk/en — черновик)", () => {
  it("ru возвращает исходные константы", () => {
    LEVEL_NAMES.forEach((name, i) => expect(levelName(i)).toBe(name));
    BADGES.forEach((b) => expect(badgeText(b.key)).toEqual({ name: b.name, condition: b.condition }));
    expect(gameSpecialistNote()).toBe(GAME_SPECIALIST_NOTE);
    expect(demoDataNote()).toBe(DEMO_DATA_NOTE);
    STOP_REASONS.forEach((r) => expect(stopReasonText(r)).toBe(r));
  });

  it("каждый уровень, значок и подпись переведены на kk и en", () => {
    for (const lang of ["kk", "en"] as const) {
      LEVEL_NAMES.forEach((name, i) => {
        const t = levelName(i, lang);
        expect(t).not.toBe(name);
        expect(t.length).toBeGreaterThan(0);
        if (lang === "en") expect(t).not.toMatch(CYRILLIC);
      });
      for (const b of BADGES) {
        const t = badgeText(b.key, lang);
        expect(t.name).not.toBe(b.name);
        expect(t.condition).not.toBe(b.condition);
        if (lang === "en") expect(`${t.name} ${t.condition}`).not.toMatch(CYRILLIC);
      }
      for (const text of [gameSpecialistNote(lang), demoDataNote(lang)]) {
        if (lang === "en") expect(text).not.toMatch(CYRILLIC);
        else expect(text).toMatch(KAZAKH);
      }
      for (const r of STOP_REASONS) {
        const text = stopReasonText(r, lang);
        expect(text).not.toBe(r);
        if (lang === "en") expect(text).not.toMatch(CYRILLIC);
      }
    }
  });

  it("причины остановки: стандартные переводятся, свободный текст — как есть", () => {
    expect(stopReasonText("риск падения", "kk")).toBe("құлап қалу қаупі");
    expect(stopReasonText("риск падения", "en")).toBe("risk of falling");
    expect(stopReasonText(" отказ, плач ", "en")).toBe("refusal, crying");
    expect(stopReasonText("жалоба на усталость в ногах", "en")).toBe("complaint of tired legs");
    expect(stopReasonText("устал после прогулки", "kk")).toBe("устал после прогулки");
    expect(stopReasonText("", "en")).toBe("");
  });

  it("незнакомый уровень не падает", () => {
    expect(levelName(99, "kk")).toBe("");
    expect(levelName(-1)).toBe("");
  });
});
