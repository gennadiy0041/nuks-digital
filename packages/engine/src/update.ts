import { DOMAIN_CODES } from "./content/domains";
import {
  earnedBadges,
  isAttempt,
  isCompletedSession,
  levelForXp,
  streakLength,
  XP_RULES,
  xpForItem,
} from "./gamification";
import { clamp, cloneModel, levelsFromModel, predictP, weightOf } from "./model";
import type { Exercise, LevelChange, Reason, SessionOutcome, SessionOutcomeInput } from "./types";

/** Правила обновления модели (§6.4). */
export const UPDATE_RULES = Object.freeze({
  /** theta[d] += 0.5 · w_d · err */
  thetaRate: 0.5,
  /** delta[ex] −= 0.25 · err */
  deltaRate: 0.25,
  /** Запись в журнал при |err| ≥ 0.25. */
  journalErr: 0.25,
  /** Пауза после стоп-сигнала, занятий. */
  stopPauseSessions: 2,
  /** Запись «Домен X: A → B» при изменении уровня на ≥ 3 пункта. */
  levelJournalMin: 3,
} as const);

/** Варианты причины остановки упражнения (§6.4). */
export const STOP_REASONS: readonly string[] = Object.freeze([
  "жалоба на дискомфорт",
  "сильная усталость",
  "отказ, плач",
  "риск падения",
]);

const EPS = 1e-9;

/**
 * §6.4 + §6.5: обновление модели, журнал адаптации, паузы, XP, уровни, значки, серия.
 *
 * - Прогноз берётся из плана (`planned[].P` на момент планирования); если пункта нет в плане — из модели до занятия.
 * - Выполненное упражнение: o = q/3, err = o − P; theta[d] += 0.5·w_d·err; delta[ex] −= 0.25·err;
 *   при |err| ≥ 0.25 — запись upd.easier / upd.harder.
 * - Остановленное: stop[ex] = { remaining: 2, date, reason }, запись upd.stopped.
 * - После занятия паузы остальных упражнений уменьшаются на 1 (записи с 0 удаляются).
 * - Занятие засчитывается (XP за занятие, серия, паузы), если хотя бы одно упражнение выполнено или остановлено.
 * - levelChanges — все домены, уровень которых изменился; в журнал (upd.level) попадают изменения ≥ 3 пунктов.
 */
export function applySessionResults(input: SessionOutcomeInput): SessionOutcome {
  const { model, planned, results, catalog, date, history } = input;
  const exById = new Map<string, Exercise>();
  for (const ex of catalog) if (!exById.has(ex.id)) exById.set(ex.id, ex);
  const plannedP = new Map<string, number>();
  for (const p of planned) if (!plannedP.has(p.exerciseId)) plannedP.set(p.exerciseId, p.P);

  const levelsBefore = levelsFromModel(model);
  const next = cloneModel(model);
  const journal: Reason[] = [];
  const stoppedNow = new Set<string>();
  let xpExercises = 0;

  for (const r of results) {
    xpExercises += xpForItem(r);
    if (r.stopped) {
      const reason = r.stopReason ?? "";
      next.stop[r.exerciseId] = { remaining: UPDATE_RULES.stopPauseSessions, date, reason };
      stoppedNow.add(r.exerciseId);
      journal.push({
        code: "upd.stopped",
        params: { exerciseId: r.exerciseId, reason, remaining: UPDATE_RULES.stopPauseSessions },
      });
      continue;
    }
    if (r.q === null || r.q === undefined) continue; // не выполнялось — модель не меняется
    const q = clamp(Math.round(r.q), 0, 3);
    next.counts[r.exerciseId] = (next.counts[r.exerciseId] ?? 0) + 1;
    const ex = exById.get(r.exerciseId);
    if (!ex) continue;
    const P = plannedP.get(r.exerciseId) ?? predictP(model, ex);
    const o = q / 3;
    const err = o - P;
    for (const d of DOMAIN_CODES) {
      const w = weightOf(ex, d);
      if (w !== 0) next.theta[d] = (next.theta[d] ?? 0) + UPDATE_RULES.thetaRate * w * err;
    }
    next.delta[ex.id] = (next.delta[ex.id] ?? 0) - UPDATE_RULES.deltaRate * err;
    if (Math.abs(err) >= UPDATE_RULES.journalErr - EPS) {
      journal.push({
        code: err > 0 ? "upd.easier" : "upd.harder",
        params: { exerciseId: ex.id, result: Math.round(o * 100), p: Math.round(P * 100) },
      });
    }
  }

  const completed = results.some(isAttempt);

  // Паузы остальных упражнений уменьшаются на 1 после занятия.
  if (completed) {
    for (const [id, rec] of Object.entries(next.stop)) {
      if (stoppedNow.has(id)) continue;
      const remaining = rec.remaining - 1;
      if (remaining <= 0) delete next.stop[id];
      else next.stop[id] = { ...rec, remaining };
    }
  }

  // Уровни доменов до → после.
  const levelsAfter = levelsFromModel(next);
  const levelChanges: LevelChange[] = DOMAIN_CODES.filter((d) => levelsAfter[d] !== levelsBefore[d]).map((d) => ({
    domain: d,
    before: levelsBefore[d],
    after: levelsAfter[d],
  }));
  for (const ch of levelChanges) {
    if (Math.abs(ch.after - ch.before) >= UPDATE_RULES.levelJournalMin) {
      journal.push({ code: "upd.level", params: { domain: ch.domain, before: ch.before, after: ch.after } });
    }
  }

  // Геймификация (§6.5).
  const prevDates = history.filter(isCompletedSession).map((s) => s.date);
  const streak = streakLength(completed ? [...prevDates, date] : prevDates);
  const sessionXp = completed ? XP_RULES.session : 0;
  const streakBonus = completed && streak >= XP_RULES.streakMin ? XP_RULES.streakBonus : 0;
  const total = xpExercises + sessionXp + streakBonus;
  next.xp = model.xp + total;

  const had = new Set(model.badges);
  const newBadges = earnedBadges({ history, results, counts: next.counts, streak }).filter((b) => !had.has(b));
  next.badges = [...model.badges, ...newBadges];

  return {
    model: next,
    journal,
    levelsBefore,
    levelsAfter,
    levelChanges,
    xp: { exercises: xpExercises, session: sessionXp, streakBonus, total },
    newBadges,
    levelBefore: levelForXp(model.xp).level,
    levelAfter: levelForXp(next.xp).level,
    streak,
  };
}
