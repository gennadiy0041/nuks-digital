import { CATALOG } from "./content/catalog";
import { DOMAIN_CODES } from "./content/domains";
import { deepFreeze } from "./content/freeze";
import { DEMO_DATA_NOTE_I18N } from "./content/labels";
import { GONOGO_DEFAULTS, goNoGoMetrics, goNoGoScore, sequenceMetrics, type GoNoGoTrial } from "./games";
import { clamp, difficultyB, initModel, levelsFromAssessment, mapDomains, sigmoid, weightOf } from "./model";
import { buildPlan } from "./recommend";
import { mulberry32 } from "./rng";
import { catalogIndex } from "./safety";
import { DEFAULT_SETTINGS } from "./settings";
import { applySessionResults } from "./update";
import type {
  ChildModel,
  ChildProfile,
  DemoChildSpec,
  DomainCode,
  EngineSettings,
  Exercise,
  GoNoGoMetrics,
  History,
  ItemResult,
  Lang,
  Plan,
  Score03,
  SimulatedChild,
  SimulatedSession,
} from "./types";

/** §8 */
export const DEMO_SPECIALIST = {
  name: "Демо-специалист",
  title: "Специалист коррекционно-развивающих занятий",
  center: "Демо-центр развития, г. Кокшетау",
} as const;

/** Подпись на графиках демо-профиля (§8). */
export const DEMO_DATA_NOTE = "Данные демо-профиля смоделированы программой и не являются результатом применения методики";

/** Подпись демо-профиля на языке интерфейса. */
export function demoDataNote(lang: Lang = "ru"): string {
  return lang === "kk" || lang === "en" ? DEMO_DATA_NOTE_I18N[lang] : DEMO_DATA_NOTE;
}

const DAY_MS = 86_400_000;

/** §8: три вымышленных ребёнка. */
export const DEMO_CHILDREN: readonly DemoChildSpec[] = deepFreeze<DemoChildSpec[]>([
  {
    id: "amir",
    name: "Амир",
    birth: "2019-12",
    goals: ["attention", "school"],
    constraints: ["vestibular"],
    note: "Любит машинки и конструктор. Быстрее включается в задание после двигательной разминки.",
    scores: {
      MOT1: 2, MOT2: 2, MOT3: 1,
      CRS1: 1, CRS2: 2, CRS3: 1,
      FIN1: 1, FIN2: 2, FIN3: 2,
      ATT1: 1, ATT2: 1, ATT3: 1,
      MEM1: 2, MEM2: 2, MEM3: 1,
      REG1: 2, REG2: 1, REG3: 1,
    },
    assessmentDaysAgo: 26,
    sessionDaysAgo: [24, 21, 17, 14, 10, 7, 3],
    growth: { MOT: 0.1, CRS: 0.16, FIN: 0.08, ATT: 0.15, MEM: 0.06, REG: 0.12 },
    seed: 17,
    stopOnSession: { session: 6, reason: "жалоба на усталость в ногах" },
  },
  {
    id: "alina",
    name: "Алина",
    birth: "2019-03",
    goals: ["school", "hand"],
    constraints: ["fatigue"],
    note: "Застенчива в начале занятия, лучше работает за столом.",
    scores: {
      MOT1: 3, MOT2: 2, MOT3: 2,
      CRS1: 2, CRS2: 2, CRS3: 2,
      FIN1: 1, FIN2: 1, FIN3: 2,
      ATT1: 2, ATT2: 2, ATT3: 1,
      MEM1: 1, MEM2: 2, MEM3: 1,
      REG1: 2, REG2: 2, REG3: 2,
    },
    assessmentDaysAgo: 15,
    sessionDaysAgo: [13, 9, 6],
    growth: { MOT: 0.05, CRS: 0.06, FIN: 0.1, ATT: 0.06, MEM: 0.08, REG: 0.05 },
    seed: 11,
  },
  {
    id: "daniyal",
    name: "Даниял",
    birth: "2021-01",
    goals: ["coord"],
    constraints: ["sound"],
    note: "Первичная оценка проведена, занятия не начаты.",
    scores: {
      MOT1: 1, MOT2: 1, MOT3: 1,
      CRS1: 1, CRS2: 1, CRS3: 0,
      FIN1: 1, FIN2: 1, FIN3: 1,
      ATT1: 1, ATT2: 1, ATT3: 1,
      MEM1: 1, MEM2: 1, MEM3: 1,
      REG1: 1, REG2: 1, REG3: 1,
    },
    assessmentDaysAgo: 2,
    sessionDaysAgo: [],
    growth: { MOT: 0, CRS: 0, FIN: 0, ATT: 0, MEM: 0, REG: 0 },
    seed: 3,
  },
]);

/** Дата YYYY-MM-DD по UTC. */
export function isoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/** Профиль ребёнка для движка из демо-спецификации (birth "YYYY-MM"). */
export function demoProfile(spec: DemoChildSpec): ChildProfile {
  const m = /^(\d{4})-(\d{1,2})$/.exec(spec.birth);
  if (!m) throw new Error(`Некорректная дата рождения демо-ребёнка: ${spec.birth}`);
  return {
    birthYear: Number(m[1]),
    birthMonth: Number(m[2]),
    goals: [...spec.goals],
    constraints: [...spec.constraints],
    blocked: [],
  };
}

/** «Истинная» вероятность успеха: σ(1.5·(Σ w·trueTheta − b)), без индивидуальной поправки delta. */
function trueP(trueTheta: Record<DomainCode, number>, ex: Exercise): number {
  let ability = 0;
  for (const d of DOMAIN_CODES) ability += weightOf(ex, d) * trueTheta[d];
  return sigmoid(1.5 * (ability - difficultyB(ex)));
}

/**
 * Метрики «Зоркого глаза» для симуляции (§8): точность — ровно 0.55 + 0.12·q + rnd·0.08, среднее время —
 * 720 − 60·q + rnd·80 мс. Звёзды и оценка игры выводятся из этой точности (§6.6, GAME_THRESHOLDS).
 * Счётчики показов (20: 14 солнышек, 6 облачков) — ближайшее к точности целое число верных ответов из 20;
 * ошибки делятся на лишние нажатия (не больше 6) и пропуски. Поэтому (hits + верные пропуски) / 20
 * отличается от точности не больше чем на 1/40: формула §8 непрерывна, а показов 20.
 */
function simulatedGoNoGo(q: number, rnd: () => number): GoNoGoMetrics {
  const trials = GONOGO_DEFAULTS.trials;
  const targets = Math.round(trials * GONOGO_DEFAULTS.targetShare);
  const nonTargets = trials - targets;
  const accuracy = clamp(0.55 + 0.12 * q + rnd() * 0.08, 0, 1);
  const rt = Math.round(720 - 60 * q + rnd() * 80);
  const correct = clamp(Math.round(accuracy * trials), 0, trials);
  const errors = trials - correct;
  const falseAlarms = Math.min(nonTargets, Math.ceil(errors / 2));
  const misses = Math.min(targets, errors - falseAlarms);
  const hits = targets - misses;
  const list: GoNoGoTrial[] = [];
  for (let i = 0; i < targets; i++) list.push({ target: true, responded: i < hits, rtMs: i < hits ? rt : null });
  for (let i = 0; i < nonTargets; i++) list.push({ target: false, responded: i < falseAlarms, rtMs: null });
  return { ...goNoGoMetrics(list), accuracy, ...goNoGoScore(accuracy) };
}

/** Пункт для стоп-сигнала: первое двигательное упражнение основного блока (запасные варианты — по порядку). */
function stopTargetIndex(plan: Plan, exById: Map<string, Exercise>): number {
  const isMove = (id: string): boolean => exById.get(id)?.slot === "move";
  const order = [
    plan.items.findIndex((it) => it.role === "main" && isMove(it.exerciseId)),
    plan.items.findIndex((it) => it.role === "main"),
    plan.items.findIndex((it) => isMove(it.exerciseId)),
    plan.items.length > 0 ? 0 : -1,
  ];
  return order.find((i) => i >= 0) ?? -1;
}

/**
 * Моделирует историю демо-ребёнка той же моделью, что работает в системе (§8): оценка за assessmentDaysAgo
 * дней до now, занятия по sessionDaysAgo, планы через buildPlan, результаты из «истинной» вероятности,
 * обновление через applySessionResults. Детерминирована при одинаковых (spec, now).
 */
export function simulateDemoChild(
  spec: DemoChildSpec,
  now: Date,
  catalog: readonly Exercise[] = CATALOG,
  settings: EngineSettings = DEFAULT_SETTINGS,
): SimulatedChild {
  const rnd = mulberry32(spec.seed);
  const cat = [...catalog];
  const exById = catalogIndex(cat);
  const profile = demoProfile(spec);
  const levels = levelsFromAssessment(spec.scores);
  const assessment = {
    date: isoDate(new Date(now.getTime() - spec.assessmentDaysAgo * DAY_MS)),
    scores: { ...spec.scores },
    levels,
  };

  let model: ChildModel = initModel(levels);
  const trueTheta = mapDomains((d) => model.theta[d]);
  const history: History = [];
  const sessions: SimulatedSession[] = [];
  const daysAgo = [...spec.sessionDaysAgo].sort((a, b) => b - a);

  daysAgo.forEach((ago, i) => {
    const sessionNow = new Date(now.getTime() - ago * DAY_MS);
    const date = isoDate(sessionNow);
    const plan = buildPlan({
      catalog: cat,
      profile,
      model,
      history,
      settings,
      assessmentsCount: 1,
      now: sessionNow,
    });
    const stopIdx = spec.stopOnSession && spec.stopOnSession.session === i + 1 ? stopTargetIndex(plan, exById) : -1;

    const results: ItemResult[] = plan.items.map((item, idx) => {
      if (idx === stopIdx && spec.stopOnSession) {
        return {
          exerciseId: item.exerciseId,
          q: null,
          engagement: null,
          stopped: true,
          stopReason: spec.stopOnSession.reason,
        };
      }
      const ex = exById.get(item.exerciseId);
      const Pt = ex ? trueP(trueTheta, ex) : 0.5;
      // §8: q — число успехов в 3 попытках; для игр это и есть результат пункта, метрики игры выводятся из q.
      let successes = 0;
      for (let k = 0; k < 3; k++) if (rnd() < Pt) successes += 1;
      const q = successes as Score03;
      const engagement = clamp(Math.round(3 + rnd() * 2 + (q >= 2 ? 0.4 : -0.4)), 1, 5);
      if (ex?.game === "gonogo") {
        return { exerciseId: item.exerciseId, q, engagement, stopped: false, game: simulatedGoNoGo(q, rnd) };
      }
      if (ex?.game === "sequence") {
        const chain = 2 + q;
        return { exerciseId: item.exerciseId, q, engagement, stopped: false, game: sequenceMetrics(chain, chain) };
      }
      return { exerciseId: item.exerciseId, q, engagement, stopped: false };
    });

    const outcome = applySessionResults({
      model,
      planned: plan.items.map((it) => ({ exerciseId: it.exerciseId, P: it.P })),
      results,
      catalog: cat,
      date,
      history,
    });
    sessions.push({ date, plan, results, modelBefore: model, outcome });
    history.push({ date, items: results });
    model = outcome.model;
    for (const d of DOMAIN_CODES) trueTheta[d] += spec.growth[d] ?? 0;
  });

  const nextPlan = buildPlan({
    catalog: cat,
    profile,
    model,
    history,
    settings,
    assessmentsCount: 1,
    now,
  });

  return { spec, assessment, model, sessions, nextPlan };
}
