import {
  CATALOG,
  CONSTRAINTS,
  GOALS,
  getExercise,
  mapDomains,
  mulberry32,
  type ChildModel,
  type ConstraintKey,
  type Exercise,
  type GoalKey,
  type History,
  type ItemResult,
  type PlanInput,
  type Score03,
} from "../src/index";

/** Дата, на которую строятся случайные профили. */
export const RANDOM_NOW = new Date("2026-12-08T09:00:00Z");

const DAY_MS = 86_400_000;
const STOP_REASONS = ["жалоба на дискомфорт", "сильная усталость", "отказ, плач", "риск падения", ""];
const PLANNABLE = CATALOG.filter((e) => !e.manual).map((e) => e.id);

function iso(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function clone(id: string, over: Partial<Exercise>): Exercise {
  const base = getExercise(id);
  if (!base) throw new Error(`no exercise ${id}`);
  return { ...base, ...over };
}

/**
 * Клоны упражнений высокой интенсивности во всех слотах. В каталоге MVP интенсивное упражнение одно
 * (NX-MOT-03), поэтому правило «не больше одного на занятие» на нём одном проверить нельзя.
 */
export const HIGH_CLONES: readonly Exercise[] = [
  clone("NX-CRS-01", { id: "HI-MOVE-1", intensity: "high" }),
  clone("NX-MOT-01", { id: "HI-MOVE-2", intensity: "high", age: [4, 10] }),
  clone("CG-REG-01", { id: "HI-MOVE-VEST", intensity: "high", vestibular: true }),
  clone("NX-FIN-02", { id: "HI-TABLE-1", intensity: "high" }),
  clone("CG-MEM-02", { id: "HI-TABLE-2", intensity: "high", difficulty: 1 }),
  clone("NX-CRS-03", { id: "HI-TABLE-SOUND", intensity: "high" }),
  clone("CG-ATT-01", { id: "HI-GAME", intensity: "high" }),
  clone("NX-REL-01", { id: "HI-FINISH", intensity: "high" }),
];

/** Границы возрастных диапазонов каталога: age[0] ∈ {4, 5, 6}, age[1] + 1 ∈ {10, 11}. */
const AGE_BOUNDARIES = [4, 5, 6, 10, 11] as const;

export interface RandomOptions {
  /** Доля профилей, у которых в каталог добавлены HIGH_CLONES (с паузами и ручными исключениями). */
  highClones?: number;
  /** Доля профилей с коротким лимитом занятия 0–12 минут (п.7: «пока в основном блоке больше одного»). */
  shortSession?: number;
  /** Доля профилей ровно в день рождения на границе возраста упражнений или за 1 мс до него. */
  ageBoundary?: number;
}

/** Профиль ровно на границе возраста (или за 1 мс до неё). */
export interface BoundaryCase {
  years: number;
  exact: boolean;
}

/**
 * Генератор случайных, но детерминированных входов для buildPlan: возраст 3,5–11 лет, случайные ограничения,
 * цели, ручные исключения, theta ∈ [−2.5, 2.5], поправки delta, активные паузы, история 0–8 занятий,
 * настройки (веса, target 0.55–0.85, sessionMin 15–40).
 * Опции добавляют трудные случаи; без опций поток ГПСЧ и результат прежние (на них опираются другие тесты).
 */
export function randomInputs(
  seed: number,
  count: number,
  opts: RandomOptions = {},
): { input: PlanInput; age: number; boundary?: BoundaryCase }[] {
  const rnd = mulberry32(seed);
  const pick = <T>(list: readonly T[]): T => list[Math.floor(rnd() * list.length)]!;
  const out: { input: PlanInput; age: number; boundary?: BoundaryCase }[] = [];
  for (let k = 0; k < count; k++) {
    let age = 3.5 + rnd() * 7.5;
    const months = Math.round(age * 12);
    const nowIdx = RANDOM_NOW.getUTCFullYear() * 12 + RANDOM_NOW.getUTCMonth();
    const birthIdx = nowIdx - months;
    let birthYear = Math.floor(birthIdx / 12);
    let birthMonth = (birthIdx % 12) + 1;

    const constraints = CONSTRAINTS.map((c) => c.key).filter(() => rnd() < 0.35) as ConstraintKey[];
    const goals = GOALS.map((g) => g.key).filter(() => rnd() < 0.35) as GoalKey[];
    const blocked = CATALOG.map((e) => e.id).filter(() => rnd() < 0.08);

    const model: ChildModel = {
      theta: mapDomains(() => -2.5 + rnd() * 5),
      delta: {},
      stop: {},
      xp: Math.floor(rnd() * 800),
      badges: [],
      counts: {},
    };
    for (const id of PLANNABLE) {
      if (rnd() < 0.4) model.delta[id] = -1 + rnd() * 2;
      const r = rnd();
      if (r < 0.1) {
        model.stop[id] = { remaining: 1 + Math.floor(rnd() * 2), date: "2026-11-30", reason: pick(STOP_REASONS) };
      } else if (r < 0.14) {
        model.stop[id] = { remaining: 0, date: "2026-11-01", reason: pick(STOP_REASONS) }; // пауза закончилась
      }
    }

    const sessions = Math.floor(rnd() * 9); // 0–8
    const history: History = [];
    let day = RANDOM_NOW.getTime() - (sessions * 4 + 2) * DAY_MS;
    for (let s = 0; s < sessions; s++) {
      day += Math.floor(1 + rnd() * 7) * DAY_MS;
      const n = 3 + Math.floor(rnd() * 4);
      const items: ItemResult[] = [];
      for (let i = 0; i < n; i++) {
        const id = pick(PLANNABLE);
        if (rnd() < 0.1) {
          items.push({ exerciseId: id, q: null, engagement: null, stopped: true, stopReason: pick(STOP_REASONS) });
        } else {
          items.push({
            exerciseId: id,
            q: Math.floor(rnd() * 4) as Score03,
            engagement: rnd() < 0.2 ? null : 1 + Math.floor(rnd() * 5),
            stopped: false,
          });
        }
      }
      history.push({ date: iso(new Date(Math.min(day, RANDOM_NOW.getTime()))), items });
    }

    const settings = {
      weights: { need: rnd(), diff: rnd(), var: rnd(), eng: rnd() },
      target: 0.55 + rnd() * 0.3,
      sessionMin: 15 + Math.floor(rnd() * 26),
      gamification: true,
      showScores: true,
    };
    const assessmentsCount = 1 + Math.floor(rnd() * 2);

    // Трудные случаи (дополнительные броски ГПСЧ — только если опция включена).
    let catalog: Exercise[] = [...CATALOG];
    let now = RANDOM_NOW;
    let boundary: BoundaryCase | undefined;
    if (opts.highClones && rnd() < opts.highClones) {
      catalog = [...CATALOG, ...HIGH_CLONES];
      for (const c of HIGH_CLONES) {
        if (rnd() < 0.4) model.delta[c.id] = -1 + rnd() * 2;
        const r = rnd();
        if (r < 0.1) blocked.push(c.id);
        else if (r < 0.2) model.stop[c.id] = { remaining: 1 + Math.floor(rnd() * 2), date: "2026-11-30", reason: pick(STOP_REASONS) };
      }
    }
    if (opts.shortSession && rnd() < opts.shortSession) settings.sessionMin = Math.floor(rnd() * 13);
    if (opts.ageBoundary && rnd() < opts.ageBoundary) {
      const years = pick(AGE_BOUNDARIES);
      const exact = rnd() < 0.5;
      // день рождения (15-е число) — ближайший не раньше RANDOM_NOW, чтобы история оставалась в прошлом
      birthMonth = 1 + Math.floor(rnd() * 12);
      const anniversaryYear = Date.UTC(2026, birthMonth - 1, 15) >= RANDOM_NOW.getTime() ? 2026 : 2027;
      birthYear = anniversaryYear - years;
      now = new Date(Date.UTC(anniversaryYear, birthMonth - 1, 15) - (exact ? 0 : 1));
      age = exact ? years : years - 1e-9;
      boundary = { years, exact };
    }

    const input: PlanInput = {
      catalog,
      profile: { birthYear, birthMonth, goals, constraints, blocked },
      model,
      history,
      settings,
      assessmentsCount,
      now,
    };
    out.push(boundary ? { input, age, boundary } : { input, age });
  }
  return out;
}
