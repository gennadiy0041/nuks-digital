import {
  CATALOG,
  CONSTRAINTS,
  GOALS,
  mapDomains,
  mulberry32,
  type ChildModel,
  type ConstraintKey,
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

/**
 * Генератор случайных, но детерминированных входов для buildPlan: возраст 3,5–11 лет, случайные ограничения,
 * цели, ручные исключения, theta ∈ [−2.5, 2.5], поправки delta, активные паузы, история 0–8 занятий,
 * настройки (веса, target 0.55–0.85, sessionMin 15–40).
 */
export function randomInputs(seed: number, count: number): { input: PlanInput; age: number }[] {
  const rnd = mulberry32(seed);
  const pick = <T>(list: readonly T[]): T => list[Math.floor(rnd() * list.length)]!;
  const out: { input: PlanInput; age: number }[] = [];
  for (let k = 0; k < count; k++) {
    const age = 3.5 + rnd() * 7.5;
    const months = Math.round(age * 12);
    const nowIdx = RANDOM_NOW.getUTCFullYear() * 12 + RANDOM_NOW.getUTCMonth();
    const birthIdx = nowIdx - months;
    const birthYear = Math.floor(birthIdx / 12);
    const birthMonth = (birthIdx % 12) + 1;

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

    const input: PlanInput = {
      catalog: [...CATALOG],
      profile: { birthYear, birthMonth, goals, constraints, blocked },
      model,
      history,
      settings: {
        weights: { need: rnd(), diff: rnd(), var: rnd(), eng: rnd() },
        target: 0.55 + rnd() * 0.3,
        sessionMin: 15 + Math.floor(rnd() * 26),
        gamification: true,
        showScores: true,
      },
      assessmentsCount: 1 + Math.floor(rnd() * 2),
      now: RANDOM_NOW,
    };
    out.push({ input, age });
  }
  return out;
}
