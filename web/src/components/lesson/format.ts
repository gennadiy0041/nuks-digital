import { exerciseText, formatReason, getExercise, type Lang, type Reason } from "@nuks/engine";

/** Локаль next-intl → язык текстов движка (ru, kk, en; kk и en — черновики переводов). */
export function toLang(locale: string): Lang {
  return locale === "kk" || locale === "en" ? locale : "ru";
}

export function exerciseName(id: string, lang: Lang): string {
  const ex = getExercise(id);
  return ex ? exerciseText(ex, lang).name : id;
}

function isReason(value: unknown): value is Reason {
  return typeof value === "object" && value !== null && typeof (value as Reason).code === "string";
}

/** Reason[] из JSON-колонки → тексты движка. `skipAdaptations` — адаптации показываются отдельно. */
export function reasonTexts(value: unknown, lang: Lang, skipAdaptations = false): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter(isReason)
    .filter((r) => !(skipAdaptations && r.code.startsWith("adapt.")))
    .map((r) => formatReason(r, lang));
}
