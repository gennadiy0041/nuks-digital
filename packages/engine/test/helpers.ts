import {
  CATALOG,
  DEFAULT_SETTINGS,
  DOMAIN_CODES,
  getExercise,
  initModel,
  thetaFromLevel,
  type ChildModel,
  type ChildProfile,
  type DomainCode,
  type DomainLevels,
  type EngineSettings,
  type Exercise,
  type ItemResult,
  type PlanInput,
  type Score03,
  type SessionRecord,
} from "../src/index";

/** Фиксированная «текущая» дата тестов. */
export const NOW = new Date("2026-12-08T09:00:00Z");

export const DAY_MS = 86_400_000;

export function levels(partial: Partial<DomainLevels> = {}, base = 50): DomainLevels {
  return {
    MOT: partial.MOT ?? base,
    CRS: partial.CRS ?? base,
    FIN: partial.FIN ?? base,
    ATT: partial.ATT ?? base,
    MEM: partial.MEM ?? base,
    REG: partial.REG ?? base,
  };
}

export function modelFromLevels(partial: Partial<DomainLevels> = {}, base = 50): ChildModel {
  return initModel(levels(partial, base));
}

export function modelFromTheta(theta: Partial<Record<DomainCode, number>> = {}): ChildModel {
  const m = initModel(levels());
  for (const d of DOMAIN_CODES) m.theta[d] = theta[d] ?? 0;
  return m;
}

/** Ребёнок ~7,5 лет на дату NOW (рождение 2019-06). */
export function makeProfile(over: Partial<ChildProfile> = {}): ChildProfile {
  return { birthYear: 2019, birthMonth: 6, goals: [], constraints: [], blocked: [], ...over };
}

export function makeSettings(over: Partial<EngineSettings> = {}): EngineSettings {
  return {
    ...DEFAULT_SETTINGS,
    weights: { ...DEFAULT_SETTINGS.weights },
    ...over,
  };
}

export function makeInput(over: Partial<PlanInput> = {}): PlanInput {
  return {
    catalog: [...CATALOG],
    profile: makeProfile(),
    model: modelFromLevels(),
    history: [],
    settings: makeSettings(),
    assessmentsCount: 1,
    now: NOW,
    ...over,
  };
}

export function ex(id: string): Exercise {
  const found = getExercise(id);
  if (!found) throw new Error(`no exercise ${id}`);
  return found;
}

export function done(exerciseId: string, q: Score03, engagement: number | null = 4): ItemResult {
  return { exerciseId, q, engagement, stopped: false };
}

export function stopped(exerciseId: string, reason = "сильная усталость"): ItemResult {
  return { exerciseId, q: null, engagement: null, stopped: true, stopReason: reason };
}

export function session(date: string, items: ItemResult[]): SessionRecord {
  return { date, items };
}

export function isoDaysAgo(days: number, now: Date = NOW): string {
  return new Date(now.getTime() - days * DAY_MS).toISOString().slice(0, 10);
}

/** Рекурсивная заморозка входных данных: движок не должен их мутировать. */
export function freezeDeep<T>(value: T): T {
  if (value !== null && typeof value === "object" && !(value instanceof Date) && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const key of Object.keys(value)) freezeDeep((value as Record<string, unknown>)[key]);
  }
  return value;
}

/** Тета по уровню (для ручных расчётов в тестах). */
export const th = thetaFromLevel;
