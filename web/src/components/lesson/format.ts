import { STOP_REASONS, exerciseText, formatReason, getExercise, stopReasonText, type Lang, type Reason } from "@nuks/engine";
import { displayStopReason, type StopReasonOption } from "./stop-reason";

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

/** Кнопки причин в окне «Стоп»: в БД уходит русский канонический текст, на кнопке — перевод. */
export function stopReasonOptions(lang: Lang): StopReasonOption[] {
  return STOP_REASONS.map((value) => ({ value, label: stopReasonText(value, lang) }));
}

/**
 * Переводы стандартных причин остановки для клиента (components/lesson/stop-reason.ts → displayStopReason):
 * STOP_REASONS и уже записанные причины (например, из демо-истории), если у них есть перевод.
 * Свободный текст специалиста в словарь не попадает и показывается как есть.
 */
export function stopReasonLabels(lang: Lang, stored: readonly (string | null | undefined)[] = []): Record<string, string> {
  const out: Record<string, string> = {};
  for (const value of STOP_REASONS) out[value] = stopReasonText(value, lang);
  for (const raw of stored) {
    const text = raw?.trim();
    if (!text) continue;
    const sep = text.indexOf(": ");
    for (const key of sep > 0 ? [text, text.slice(0, sep)] : [text]) {
      const label = stopReasonText(key, lang);
      if (label !== key) out[key] = label;
    }
  }
  return out;
}

/** Записанная причина остановки на языке интерфейса (серверные страницы). */
export function stopReasonFor(stored: string, lang: Lang): string {
  return displayStopReason(stored, stopReasonLabels(lang, [stored]));
}
