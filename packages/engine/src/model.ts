import { CHECKLIST } from "./content/checklist";
import { DOMAIN_CODES } from "./content/domains";
import type { AssessmentScores, ChildModel, DomainCode, DomainLevels, Exercise, Score03 } from "./types";

/** Запись по всем шести доменам в порядке DOMAIN_CODES. */
export function mapDomains<T>(fn: (d: DomainCode) => T): Record<DomainCode, T> {
  return { MOT: fn("MOT"), CRS: fn("CRS"), FIN: fn("FIN"), ATT: fn("ATT"), MEM: fn("MEM"), REG: fn("REG") };
}

export function sigmoid(x: number): number {
  return 1 / (1 + Math.exp(-x));
}

export function clamp(x: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, x));
}

/** clamp(round(50 + 20·theta), 0, 100) */
export function levelFromTheta(theta: number): number {
  return clamp(Math.round(50 + 20 * theta), 0, 100);
}

/** (level − 50) / 20 */
export function thetaFromLevel(level: number): number {
  return (level - 50) / 20;
}

export function levelsFromModel(model: ChildModel): DomainLevels {
  return mapDomains((d) => levelFromTheta(model.theta[d] ?? 0));
}

/** Средний уровень профиля (округлён до целого). */
export function averageLevel(levels: DomainLevels): number {
  let sum = 0;
  for (const d of DOMAIN_CODES) sum += levels[d];
  return Math.round(sum / DOMAIN_CODES.length);
}

/** Два домена с самым низким уровнем; при равенстве — по порядку DOMAIN_CODES. */
export function priorityDomains(levels: DomainLevels, count = 2): DomainCode[] {
  return DOMAIN_CODES.map((d, i) => ({ d, i, lv: levels[d] }))
    .sort((a, b) => a.lv - b.lv || a.i - b.i)
    .slice(0, count)
    .map((x) => x.d);
}

/** b_ex = 0.7 · (diff − 3) */
export function difficultyB(ex: Exercise): number {
  return 0.7 * (ex.difficulty - 3);
}

/** Вес домена в упражнении (0, если домен не задан). */
export function weightOf(ex: Exercise, d: DomainCode): number {
  const w = ex.weights[d];
  return typeof w === "number" && Number.isFinite(w) ? w : 0;
}

/** Домены упражнения по убыванию веса (только с весом > 0); при равенстве — по порядку DOMAIN_CODES. */
export function domainsByWeight(ex: Exercise): DomainCode[] {
  return DOMAIN_CODES.map((d, i) => ({ d, i, w: weightOf(ex, d) }))
    .filter((x) => x.w > 0)
    .sort((a, b) => b.w - a.w || a.i - b.i)
    .map((x) => x.d);
}

/** Домен с максимальным весом; при равенстве — первый по порядку DOMAIN_CODES (у ручной техники без весов — MOT). */
export function mainDomain(ex: Exercise): DomainCode {
  let best: DomainCode = "MOT";
  let bestW = -Infinity;
  for (const d of DOMAIN_CODES) {
    const w = weightOf(ex, d);
    if (w > bestW) {
      best = d;
      bestW = w;
    }
  }
  return best;
}

/** P = σ(1.5 · (Σ_d w_d·theta_d − b_ex − delta_ex)) */
export function predictP(model: ChildModel, ex: Exercise): number {
  let ability = 0;
  for (const d of DOMAIN_CODES) ability += weightOf(ex, d) * (model.theta[d] ?? 0);
  const delta = model.delta[ex.id] ?? 0;
  return sigmoid(1.5 * (ability - difficultyB(ex) - delta));
}

/**
 * Возраст в годах с дробью на дату now. День рождения считается 15-м числом месяца рождения (UTC):
 * целые годы — по календарю, дробь — доля пройденного года между «днями рождения».
 */
export function ageYears(birthYear: number, birthMonth: number, now: Date): number {
  const t = now.getTime();
  const anniversary = (k: number): number => Date.UTC(birthYear + k, birthMonth - 1, 15);
  let years = now.getUTCFullYear() - birthYear;
  if (t < anniversary(years)) years -= 1;
  const start = anniversary(years);
  const end = anniversary(years + 1);
  return years + (t - start) / (end - start);
}

function isScore03(v: unknown): v is Score03 {
  return v === 0 || v === 1 || v === 2 || v === 3;
}

export function isAssessmentComplete(scores: Partial<AssessmentScores>): boolean {
  return CHECKLIST.every((item) => isScore03(scores[item.id]));
}

/** round(сумма баллов домена / (число пунктов · 3) · 100). Бросает ошибку, если оценка неполная. */
export function levelsFromAssessment(scores: AssessmentScores): DomainLevels {
  const missing = CHECKLIST.filter((item) => !isScore03(scores[item.id])).map((item) => item.id);
  if (missing.length > 0) {
    throw new Error(`Оценка неполная: не заполнены пункты ${missing.join(", ")} (нужны все ${CHECKLIST.length}).`);
  }
  return mapDomains((d) => {
    const items = CHECKLIST.filter((item) => item.domain === d);
    if (items.length === 0) return 0;
    const sum = items.reduce((s, item) => s + (scores[item.id] ?? 0), 0);
    return Math.round((sum / (items.length * 3)) * 100);
  });
}

/** Новая модель после первичной оценки: theta из уровней; delta = {}, stop = {}, xp = 0, badges = [], counts = {}. */
export function initModel(levels: DomainLevels): ChildModel {
  return {
    theta: mapDomains((d) => thetaFromLevel(levels[d])),
    delta: {},
    stop: {},
    xp: 0,
    badges: [],
    counts: {},
  };
}

/** Глубокая копия модели (движок никогда не мутирует входные данные). */
export function cloneModel(model: ChildModel): ChildModel {
  const stop: ChildModel["stop"] = {};
  for (const [id, rec] of Object.entries(model.stop)) stop[id] = { ...rec };
  return {
    theta: mapDomains((d) => model.theta[d] ?? 0),
    delta: { ...model.delta },
    stop,
    xp: model.xp,
    badges: [...model.badges],
    counts: { ...model.counts },
  };
}

/** Повторная оценка: theta_d = (theta_model_d + theta_assess_d) / 2; остальное сохраняется. */
export function mergeReassessment(model: ChildModel, levels: DomainLevels): ChildModel {
  const next = cloneModel(model);
  next.theta = mapDomains((d) => ((model.theta[d] ?? 0) + thetaFromLevel(levels[d])) / 2);
  return next;
}
