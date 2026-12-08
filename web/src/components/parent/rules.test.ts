import { randomBytes } from "node:crypto";
import { CATALOG } from "@nuks/engine";
import { describe, expect, it } from "vitest";
import { exerciseVideo } from "./media";
import { isGuardianRelation, relationKey } from "./relation";
import { FamilyError, firstName, isInviteToken } from "./rules";

describe("токен приглашения", () => {
  it("32 случайных байта в base64url проходят проверку формата", () => {
    for (let i = 0; i < 50; i++) expect(isInviteToken(randomBytes(32).toString("base64url"))).toBe(true);
  });

  it("всё остальное отклоняется до запроса к БД", () => {
    for (const bad of ["", "abc", "a".repeat(42), "a".repeat(44), `${"a".repeat(42)}=`, `${"a".repeat(42)}/`, null, 42, undefined]) {
      expect(isInviteToken(bad)).toBe(false);
    }
  });
});

describe("имя ребёнка на странице приглашения", () => {
  it("только первое слово", () => {
    expect(firstName("Амир")).toBe("Амир");
    expect(firstName("  Алина  К.  ")).toBe("Алина");
  });
});

describe("законный представитель", () => {
  it("значения из БД → ключи переводов", () => {
    expect(relationKey("мать")).toBe("mother");
    expect(relationKey("отец")).toBe("father");
    expect(relationKey("законный представитель")).toBe("guardian");
    expect(relationKey("кто-то ещё")).toBe("guardian");
    expect(isGuardianRelation("мать")).toBe(true);
    expect(isGuardianRelation("бабушка")).toBe(false);
  });
});

describe("видео задания домой", () => {
  it("у упражнения с анимацией — своё видео, а не петля «ожидание»", () => {
    const v = exerciseVideo("monkey", "NX-FIN-01");
    expect(v?.mp4 ?? v?.webm).toMatch(/NX-FIN-01/);
  });

  it("без анимации упражнения — null (карточка покажет статичную фигурку)", () => {
    expect(exerciseVideo("bear", "NO-SUCH-EXERCISE")).toBeNull();
  });

  it("пути только локальные /coaches/…", () => {
    for (const ex of CATALOG) {
      const v = exerciseVideo(ex.coach ?? "bear", ex.id);
      for (const src of [v?.mp4, v?.webm, v?.poster]) if (src) expect(src.startsWith("/coaches/")).toBe(true);
    }
  });
});

describe("FamilyError", () => {
  it("несёт код для перевода сообщения", () => {
    const e = new FamilyError("taskPaused");
    expect(e).toBeInstanceOf(Error);
    expect(e.code).toBe("taskPaused");
  });
});
