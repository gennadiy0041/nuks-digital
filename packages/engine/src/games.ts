import { GAME_SPECIALIST_NOTE_I18N } from "./content/labels";
import { mulberry32 } from "./rng";
import type { GoNoGoMetrics, Lang, Score03, SequenceMetrics } from "./types";

/**
 * Пороги перевода игровых метрик в оценку 0–3 (предложение; показываются специалисту, он может исправить).
 * gonogo: точность ≥ q1 → 1, ≥ q2 → 2, ≥ q3 → 3, иначе 0. Звёзды: ≥ 0.90 → 3, ≥ 0.75 → 2, иначе 1.
 * sequence: цепочка ≥ q1 → 1, ≥ q2 → 2, ≥ q3 → 3, иначе 0. Звёзды: ≥ 5 → 3, ≥ 4 → 2, иначе 1.
 */
export const GAME_THRESHOLDS = {
  gonogo: { q: [0.6, 0.75, 0.9] as const, stars: [0.75, 0.9] as const },
  sequence: { q: [3, 4, 5] as const, stars: [4, 5] as const },
} as const;

/** Параметры «Зоркого глаза» по умолчанию (§6.6): 20 показов, 70% солнышек, не больше 2 облачков подряд. */
export const GONOGO_DEFAULTS = { trials: 20, targetShare: 0.7, maxNonTargetRun: 2 } as const;

/** Подпись для специалиста (§6.6). */
export const GAME_SPECIALIST_NOTE = "Игровые показатели фиксируют выполнение упражнения. Это не психометрический тест.";

/** Подпись для специалиста на языке интерфейса. */
export function gameSpecialistNote(lang: Lang = "ru"): string {
  return lang === "kk" || lang === "en" ? GAME_SPECIALIST_NOTE_I18N[lang] : GAME_SPECIALIST_NOTE;
}

export interface GoNoGoTrial {
  target: boolean;
  responded: boolean;
  rtMs: number | null;
}

const EPS = 1e-9;

/** Оценка 0–3 по возрастающим порогам [q1, q2, q3]. */
function scoreByThresholds(value: number, t: readonly [number, number, number]): Score03 {
  if (value >= t[2] - EPS) return 3;
  if (value >= t[1] - EPS) return 2;
  if (value >= t[0] - EPS) return 1;
  return 0;
}

/** Звёзды 1–3 по порогам [две звезды, три звезды]. */
function starsByThresholds(value: number, t: readonly [number, number]): 1 | 2 | 3 {
  if (value >= t[1] - EPS) return 3;
  if (value >= t[0] - EPS) return 2;
  return 1;
}

/**
 * Детерминированная последовательность показов: true — солнышко (нажать), false — облачко.
 * Ровно round(n·share) солнышек, первый показ — солнышко, не больше 2 облачков подряд
 * (гарантируется, когда облачков не больше 2 × солнышек; иначе облачка распределяются максимально равномерно).
 */
export function goNoGoSchedule(
  seed: number,
  n: number = GONOGO_DEFAULTS.trials,
  targetShare: number = GONOGO_DEFAULTS.targetShare,
): boolean[] {
  const total = Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0;
  const share = Number.isFinite(targetShare) ? Math.min(1, Math.max(0, targetShare)) : GONOGO_DEFAULTS.targetShare;
  const targets = Math.min(total, Math.round(total * share));
  const nonTargets = total - targets;
  if (targets === 0) return Array.from({ length: total }, () => false);

  // Облачка раскладываются по «промежуткам» после каждого солнышка, в каждом не больше cap.
  const cap = Math.max(GONOGO_DEFAULTS.maxNonTargetRun, Math.ceil(nonTargets / targets));
  const gaps = Array.from({ length: targets }, () => 0);
  const rnd = mulberry32(seed);
  for (let k = 0; k < nonTargets; k++) {
    const open: number[] = [];
    gaps.forEach((g, i) => {
      if (g < cap) open.push(i);
    });
    const pickIdx = open[Math.floor(rnd() * open.length)] ?? open[0] ?? 0;
    gaps[pickIdx] = (gaps[pickIdx] ?? 0) + 1;
  }
  const out: boolean[] = [];
  for (const g of gaps) {
    out.push(true);
    for (let j = 0; j < g; j++) out.push(false);
  }
  return out;
}

/** Звёзды (§6.6: ≥ 90% → 3, ≥ 75% → 2, иначе 1) и оценка 0–3 по точности «Зоркого глаза» (GAME_THRESHOLDS.gonogo). */
export function goNoGoScore(accuracy: number): { stars: 1 | 2 | 3; q: Score03 } {
  return {
    stars: starsByThresholds(accuracy, GAME_THRESHOLDS.gonogo.stars),
    q: scoreByThresholds(accuracy, GAME_THRESHOLDS.gonogo.q),
  };
}

export function goNoGoMetrics(trials: GoNoGoTrial[]): GoNoGoMetrics {
  let targets = 0;
  let nonTargets = 0;
  let hits = 0;
  let falseAlarms = 0;
  let correctRejections = 0;
  let rtSum = 0;
  let rtCount = 0;
  for (const t of trials) {
    if (t.target) {
      targets += 1;
      if (t.responded) {
        hits += 1;
        if (typeof t.rtMs === "number" && Number.isFinite(t.rtMs)) {
          rtSum += t.rtMs;
          rtCount += 1;
        }
      }
    } else {
      nonTargets += 1;
      if (t.responded) falseAlarms += 1;
      else correctRejections += 1;
    }
  }
  const n = trials.length;
  const accuracy = n > 0 ? (hits + correctRejections) / n : 0;
  return {
    kind: "gonogo",
    trials: n,
    accuracy,
    hits,
    targets,
    falseAlarms,
    nonTargets,
    meanRtMs: rtCount > 0 ? Math.round(rtSum / rtCount) : null,
    ...goNoGoScore(accuracy),
  };
}

export function sequenceMetrics(maxChain: number, attempts: number): SequenceMetrics {
  const chain = Number.isFinite(maxChain) ? Math.max(0, Math.floor(maxChain)) : 0;
  const tries = Number.isFinite(attempts) ? Math.max(0, Math.floor(attempts)) : 0;
  return {
    kind: "sequence",
    maxChain: chain,
    attempts: tries,
    stars: starsByThresholds(chain, GAME_THRESHOLDS.sequence.stars),
    q: scoreByThresholds(chain, GAME_THRESHOLDS.sequence.q),
  };
}
