import type { CoachKey, PlanRole } from "@nuks/engine";

/** Пункт плана для экрана AI-плана: все тексты уже подготовлены на сервере (formatReason, exerciseText). */
export interface PlanItemView {
  id: string;
  position: number;
  exerciseId: string;
  name: string;
  role: PlanRole;
  coach: CoachKey;
  durationMin: number;
  difficulty: number;
  /** Прогноз самостоятельного выполнения 0–1. */
  p: number;
  /** «Упражнение рекомендовано, потому что…» (без адаптаций — они отдельно). */
  reasons: string[];
  adaptations: string[];
  source: "ai" | "specialist";
  accepted: boolean;
  removed: boolean;
  /** Название упражнения AI-плана, которое заменил специалист. */
  replacedFrom: string | null;
  isGame: boolean;
  alternatives: AlternativeView[];
}

export interface AlternativeView {
  exerciseId: string;
  name: string;
  coach: CoachKey;
  p: number;
  durationMin: number;
  difficulty: number;
  reasons: string[];
  adaptations: string[];
}
