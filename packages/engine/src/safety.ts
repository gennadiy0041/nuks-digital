import { ageYears } from "./model";
import type { Exclusion, Exercise, PlanInput, Reason } from "./types";

export interface SafetyResult {
  /** Допущенные упражнения (все жёсткие фильтры пройдены). */
  eligible: Exercise[];
  /** Исключённые, у каждого — причины человеческим языком (коды excl.*). */
  excluded: Exclusion[];
  /** Адаптации допущенных (adapt.sound), exerciseId → причины. */
  adaptations: Record<string, Reason[]>;
}

/** Ручная техника (КС): флаг manual или слот manual. */
export function isManual(ex: Exercise): boolean {
  return ex.manual === true || ex.slot === "manual";
}

/** Возраст ребёнка вне диапазона упражнения: возраст < age[0] или возраст ≥ age[1] + 1. */
export function outsideAgeRange(ex: Exercise, age: number): boolean {
  return age < ex.age[0] || age >= ex.age[1] + 1;
}

/**
 * Возраст для текста причины: один знак после запятой, округление вниз (4,96 → 4,9, а не «5,0»),
 * чтобы текст не противоречил фильтру «возраст < age[0]».
 */
export function ageForDisplay(age: number): number {
  return Math.floor(age * 10) / 10;
}

/** Пауза после стоп-сигнала ещё активна. */
export function isPaused(input: Pick<PlanInput, "model">, exerciseId: string): boolean {
  const rec = input.model.stop[exerciseId];
  return rec !== undefined && rec.remaining > 0;
}

/**
 * Причины исключения упражнения (пустой список — упражнение допущено). Порядок проверок §6.2:
 * manual → возраст → vestibular → physical → стоп-пауза → blocked. Ручная техника исключается сразу
 * (остальные проверки к ней не относятся); у остальных собираются все сработавшие причины.
 */
export function exclusionReasons(ex: Exercise, input: Pick<PlanInput, "profile" | "model" | "now">): Reason[] {
  if (isManual(ex)) return [{ code: "excl.manual" }];
  const { profile, model } = input;
  const reasons: Reason[] = [];
  const age = ageYears(profile.birthYear, profile.birthMonth, input.now);
  if (outsideAgeRange(ex, age)) {
    reasons.push({ code: "excl.age", params: { min: ex.age[0], max: ex.age[1], age: ageForDisplay(age) } });
  }
  if (profile.constraints.includes("vestibular") && ex.vestibular) {
    reasons.push({ code: "excl.vestibular" });
  }
  if (profile.constraints.includes("physical") && ex.intensity === "high") {
    reasons.push({ code: "excl.physical" });
  }
  const stop = model.stop[ex.id];
  if (stop !== undefined && stop.remaining > 0) {
    reasons.push({
      code: "excl.stop",
      params: { date: stop.date, reason: stop.reason, remaining: stop.remaining },
    });
  }
  if (profile.blocked.includes(ex.id)) {
    reasons.push({ code: "excl.blocked" });
  }
  return reasons;
}

/** Адаптации допущенного упражнения (не исключение): звуковой сигнал при чувствительности к звукам. */
export function adaptationsFor(ex: Exercise, input: Pick<PlanInput, "profile">): Reason[] {
  const out: Reason[] = [];
  if (input.profile.constraints.includes("sound") && ex.sound) out.push({ code: "adapt.sound" });
  return out;
}

/** §6.2: жёсткие фильтры ДО любого скоринга: manual → возраст → vestibular → physical → стоп-пауза → blocked. */
export function safetyFilter(input: PlanInput): SafetyResult {
  const eligible: Exercise[] = [];
  const excluded: Exclusion[] = [];
  const adaptations: Record<string, Reason[]> = {};
  const seen = new Set<string>();
  for (const ex of input.catalog) {
    if (seen.has(ex.id)) continue; // защита от дублей в каталоге
    seen.add(ex.id);
    const reasons = exclusionReasons(ex, input);
    if (reasons.length > 0) {
      excluded.push({ exerciseId: ex.id, reasons });
      continue;
    }
    eligible.push(ex);
    const adapt = adaptationsFor(ex, input);
    if (adapt.length > 0) adaptations[ex.id] = adapt;
  }
  return { eligible, excluded, adaptations };
}
