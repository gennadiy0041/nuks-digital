import { DOMAIN_CODES } from "./content/domains";
import { GOALS } from "./content/goals";
import {
  averageLevel,
  clamp,
  domainsByWeight,
  levelsFromModel,
  mainDomain,
  mapDomains,
  predictP,
  priorityDomains,
  weightOf,
} from "./model";
import { catalogIndex, safetyFilter, type SafetyResult } from "./safety";
import type {
  Candidate,
  DomainCode,
  DomainLevels,
  Exercise,
  GoalInfo,
  History,
  Plan,
  PlanInput,
  PlanItem,
  PlanRole,
  Reason,
  SessionRecord,
  VarietyKind,
} from "./types";

/** Числовые правила подбора и сборки (§6.2). Вынесены, чтобы их можно было показать специалисту. */
export const PLAN_RULES = Object.freeze({
  /** Потолок длительности занятия при быстрой утомляемости (fatigue), минут: min(20, sessionMin). */
  fatigueLimitMin: 20,
  /** Сколько доменов с самым низким уровнем считаются приоритетами. */
  priorityCount: 2,
  /** Множитель потребности для доменов из целей семьи (с потолком 1). */
  goalNeedBoost: 1.25,
  /** Ширина «колокола» соответствия сложности: diffFit = max(0, 1 − |P − target| / 0.35). */
  diffFitWidth: 0.35,
  /** Полуширина целевой зоны для объяснений: |P − target| ≤ 0.10 — «в целевой зоне». */
  zoneHalfWidth: 0.1,
  /** Разминка: слот move, сложность ≤ 2, не высокая интенсивность. */
  warmupMaxDifficulty: 2,
  /** Упражнений в основном блоке не больше. */
  mainMax: 3,
  /** Упражнений высокой интенсивности на занятие не больше. */
  maxHighIntensity: 1,
  /** Порог веса второго домена для объяснения «работает на домен». */
  secondDomainMinWeight: 0.3,
  /** Альтернатив для замены по умолчанию. */
  alternatives: 4,
} as const);

/** variety по истории (§6.2). */
export const VARIETY: Readonly<Record<VarietyKind, number>> = Object.freeze({
  repeat: 0.9,
  again: 0.65,
  mastered: 0.3,
  maintain: 0.8,
  new: 1.0,
});

/** Вовлечённость по умолчанию, если данных нет (0.8 = 4 из 5). */
export const ENGAGEMENT_DEFAULT = 0.8;

/** Порядок ролей в занятии: разминка → основной блок → игра → завершение. */
export const ROLE_ORDER: readonly PlanRole[] = Object.freeze(["warmup", "main", "game", "finish"] as const);

/* ───────────────────────── контекст подбора ───────────────────────── */

interface Context {
  input: PlanInput;
  history: History;
  safety: SafetyResult;
  eligibleById: Map<string, Exercise>;
  levels: DomainLevels;
  avg: number;
  priorities: DomainCode[];
  goals: GoalInfo[];
  need: Record<DomainCode, number>;
}

/** История в хронологическом порядке (стабильная сортировка по дате; порядок внутри дня сохраняется). */
function chronological(history: History): History {
  return history
    .map((s, i) => ({ s, i }))
    .sort((a, b) => (a.s.date < b.s.date ? -1 : a.s.date > b.s.date ? 1 : a.i - b.i))
    .map((x) => x.s);
}

function familyGoals(input: PlanInput): GoalInfo[] {
  const keys = new Set(input.profile.goals);
  return GOALS.filter((g) => keys.has(g.key));
}

function makeContext(input: PlanInput): Context {
  const safety = safetyFilter(input);
  const levels = levelsFromModel(input.model);
  const goals = familyGoals(input);
  const goalDomains = new Set<DomainCode>();
  for (const g of goals) for (const d of g.domains) goalDomains.add(d);
  const need = mapDomains((d) => {
    const base = (100 - levels[d]) / 100;
    return goalDomains.has(d) ? Math.min(1, base * PLAN_RULES.goalNeedBoost) : base;
  });
  return {
    input,
    history: chronological(input.history),
    safety,
    eligibleById: new Map(safety.eligible.map((ex) => [ex.id, ex])),
    levels,
    avg: averageLevel(levels),
    priorities: priorityDomains(levels, PLAN_RULES.priorityCount),
    goals,
    need,
  };
}

function completedItem(session: SessionRecord | undefined, exerciseId: string) {
  return session?.items.find((r) => r.exerciseId === exerciseId && !r.stopped && r.q !== null && r.q !== undefined);
}

/** variety по последнему и предпоследнему занятию (§6.2). */
export function varietyFor(exerciseId: string, history: History): { variety: number; kind: VarietyKind } {
  const last = history[history.length - 1];
  const prev = history[history.length - 2];
  const lr = completedItem(last, exerciseId);
  if (lr && lr.q !== null) {
    const kind: VarietyKind = lr.q <= 1 ? "repeat" : lr.q === 2 ? "again" : "mastered";
    return { variety: VARIETY[kind], kind };
  }
  if (completedItem(prev, exerciseId)) return { variety: VARIETY.maintain, kind: "maintain" };
  return { variety: VARIETY.new, kind: "new" };
}

/** Средняя вовлечённость упражнения (1–5) по всей истории / 5; без данных — 0.8. */
export function engagementFor(exerciseId: string, history: History): number {
  let sum = 0;
  let n = 0;
  for (const s of history) {
    for (const r of s.items) {
      if (r.exerciseId !== exerciseId) continue;
      if (typeof r.engagement !== "number" || !Number.isFinite(r.engagement)) continue;
      sum += clamp(r.engagement, 1, 5);
      n += 1;
    }
  }
  return n > 0 ? sum / n / 5 : ENGAGEMENT_DEFAULT;
}

function scoreCandidate(ex: Exercise, ctx: Context): Candidate {
  const { settings, model } = ctx.input;
  const P = predictP(model, ex);
  let needFit = 0;
  for (const d of DOMAIN_CODES) needFit += weightOf(ex, d) * ctx.need[d];
  const diffFit = Math.max(0, 1 - Math.abs(P - settings.target) / PLAN_RULES.diffFitWidth);
  const { variety, kind } = varietyFor(ex.id, ctx.history);
  const eng = engagementFor(ex.id, ctx.history);
  const w = settings.weights;
  const score = w.need * needFit + w.diff * diffFit + w.var * variety + w.eng * eng;
  return {
    exerciseId: ex.id,
    P,
    needFit,
    diffFit,
    variety,
    varietyKind: kind,
    eng,
    score,
    mainDomain: mainDomain(ex),
    adaptations: (ctx.safety.adaptations[ex.id] ?? []).map(copyReason),
  };
}

/** Разница score меньше этой величины — шум плавающей точки, а не разница в рейтинге. */
const SCORE_EPS = 1e-12;

/** По убыванию score; при равенстве (с точностью до шума плавающей точки) — по id упражнения. */
function byScore(a: Candidate, b: Candidate): number {
  const d = b.score - a.score;
  if (Math.abs(d) > SCORE_EPS) return d;
  return a.exerciseId < b.exerciseId ? -1 : a.exerciseId > b.exerciseId ? 1 : 0;
}

function rank(ctx: Context): Candidate[] {
  return ctx.safety.eligible.map((ex) => scoreCandidate(ex, ctx)).sort(byScore);
}

function copyReason(r: Reason): Reason {
  return r.params ? { code: r.code, params: { ...r.params } } : { code: r.code };
}

/** Скоринг допущенных кандидатов (§6.2), по убыванию score. */
export function rankCandidates(input: PlanInput): Candidate[] {
  return rank(makeContext(input));
}

/* ───────────────────────── правила ролей ───────────────────────── */

export function isHighIntensity(ex: Exercise | undefined): boolean {
  return ex?.intensity === "high";
}

/** Подходит ли упражнение на роль (тип пункта плана). */
export function fitsRole(ex: Exercise, role: PlanRole): boolean {
  switch (role) {
    case "warmup":
      return ex.slot === "move" && ex.difficulty <= PLAN_RULES.warmupMaxDifficulty && ex.intensity !== "high";
    case "main":
      return ex.slot === "move" || ex.slot === "table";
    case "game":
      return ex.slot === "game";
    case "finish":
      return ex.slot === "finish";
    default:
      return false;
  }
}

/**
 * Лимит времени занятия: настройка sessionMin; при fatigue — не больше 20 минут.
 * «Занятие не дольше 20 минут» — потолок: более короткая настройка специалиста сохраняется,
 * иначе ребёнок с быстрой утомляемостью получал бы самое длинное занятие.
 */
export function sessionLimitMin(input: Pick<PlanInput, "profile" | "settings">): number {
  const setting = input.settings.sessionMin;
  return input.profile.constraints.includes("fatigue") ? Math.min(PLAN_RULES.fatigueLimitMin, setting) : setting;
}

/* ───────────────────────── объяснения (§6.3) ───────────────────────── */

/**
 * Зона сложности для объяснения. Считается по округлённым процентам — так, как прогноз видит специалист,
 * чтобы текст «прогноз 80% — в целевой зоне 60–80%» не противоречил сам себе: in — |p − target| ≤ 10 п.п.
 */
export function difficultyZone(
  P: number,
  target: number,
): { p: number; lo: number; hi: number; zone: "in" | "easier" | "harder" } {
  const p = Math.round(P * 100);
  const t = Math.round(target * 100);
  const half = Math.round(PLAN_RULES.zoneHalfWidth * 100);
  const lo = t - half;
  const hi = t + half;
  const zone = p < lo ? "harder" : p > hi ? "easier" : "in";
  return { p, lo, hi, zone };
}

/** Последнее выполнение или остановка упражнения в истории (занятия, где оно стояло, но не выполнялось, не в счёт). */
function lastAttempt(exerciseId: string, history: History): { date: string; stopped: boolean; reason?: string } | undefined {
  for (let i = history.length - 1; i >= 0; i--) {
    const s = history[i];
    if (!s) continue;
    for (let j = s.items.length - 1; j >= 0; j--) {
      const r = s.items[j];
      if (!r || r.exerciseId !== exerciseId) continue;
      if (r.stopped) return { date: s.date, stopped: true, reason: r.stopReason };
      if (r.q !== null && r.q !== undefined) return { date: s.date, stopped: false };
    }
  }
  return undefined;
}

/**
 * Объяснение по истории (§6.3) для упражнения с типом variety `kind`. Скоринг §6.2 смотрит только на два последних
 * занятия, а объяснение — на всю историю, чтобы не вводить специалиста в заблуждение:
 * - последнее появление упражнения — стоп-сигнал (пауза истекла или снята специалистом) → дата и причина стопа;
 * - «новое» (variety 1.0), но упражнение уже выполняли раньше двух последних занятий → `seen`.
 * Порядок истории во входных данных не важен.
 */
export function historyReason(exerciseId: string, kind: VarietyKind, history: History): Reason {
  const params: Record<string, string | number | boolean> = { kind };
  const last = lastAttempt(exerciseId, chronological(history));
  if (last?.stopped) {
    params.stopDate = last.date;
    if (last.reason) params.stopReason = last.reason;
  } else if (last && kind === "new") {
    params.seen = true;
  }
  return { code: "why.history", params };
}

function domainReason(d: DomainCode, ctx: Context): Reason {
  const params: Record<string, string | number | boolean> = { domain: d, level: ctx.levels[d] };
  if (ctx.priorities.includes(d)) {
    params.priority = true;
    params.avg = ctx.avg;
  }
  return { code: "why.domain", params };
}

function explainItem(c: Candidate, ex: Exercise, role: PlanRole, ctx: Context): Reason[] {
  const { profile, settings } = ctx.input;
  const reasons: Reason[] = [domainReason(c.mainDomain, ctx)];

  const second = domainsByWeight(ex).find(
    (d) => d !== c.mainDomain && weightOf(ex, d) >= PLAN_RULES.secondDomainMinWeight && ctx.priorities.includes(d),
  );
  if (second) reasons.push(domainReason(second, ctx));

  for (const g of ctx.goals) {
    if (g.domains.some((d) => weightOf(ex, d) > 0)) reasons.push({ code: "why.goal", params: { goal: g.key } });
  }

  const z = difficultyZone(c.P, settings.target);
  reasons.push({
    code: "why.difficulty",
    params: { diff: ex.difficulty, p: z.p, zone: z.zone, lo: z.lo, hi: z.hi },
  });

  reasons.push(historyReason(c.exerciseId, c.varietyKind, ctx.history));

  // §6.3: «если ограничение есть, а упражнение без нагрузки» — для любого слота.
  if (profile.constraints.includes("vestibular") && !ex.vestibular) {
    reasons.push({ code: "why.vestibularSafe" });
  }

  for (const a of c.adaptations) reasons.push(copyReason(a));

  if (role !== "main") reasons.push({ code: "why.role", params: { role } });
  return reasons;
}

/* ───────────────────────── сборка занятия ───────────────────────── */

/** Полная сборка занятия с объяснениями (§6.2–6.3). */
export function buildPlan(input: PlanInput): Plan {
  const ctx = makeContext(input);
  const candidates = rank(ctx);
  const exOf = (c: Candidate): Exercise => {
    const ex = ctx.eligibleById.get(c.exerciseId);
    if (!ex) throw new Error(`Нет упражнения ${c.exerciseId} среди допущенных`);
    return ex;
  };
  const limit = sessionLimitMin(input);
  const notes: Reason[] = [];
  const noted = new Set<string>();
  const chosen = new Set<string>();
  let highCount = 0;

  /** Можно ли взять кандидата: без дублей и не больше одного упражнения высокой интенсивности. */
  const canTake = (c: Candidate): boolean => {
    if (chosen.has(c.exerciseId)) return false;
    if (isHighIntensity(exOf(c)) && highCount >= PLAN_RULES.maxHighIntensity) {
      if (!noted.has(c.exerciseId)) {
        noted.add(c.exerciseId);
        notes.push({ code: "asm.highIntensityLimit", params: { exerciseId: c.exerciseId } });
      }
      return false;
    }
    return true;
  };
  const take = (c: Candidate): Candidate => {
    chosen.add(c.exerciseId);
    if (isHighIntensity(exOf(c))) highCount += 1;
    return c;
  };
  const pick = (pred: (c: Candidate, ex: Exercise) => boolean): Candidate | undefined => {
    const found = candidates.find((c) => pred(c, exOf(c)) && canTake(c));
    return found ? take(found) : undefined;
  };

  // 1. Разминка: лучший move со сложностью ≤ 2 и не высокой интенсивностью.
  const warmup = pick((_c, ex) => fitsRole(ex, "warmup"));

  // 2. Игра (одна): её основной домен считается покрытым.
  const game = pick((_c, ex) => fitsRole(ex, "game"));
  const covered = new Set<DomainCode>();
  if (game) covered.add(game.mainDomain);

  // 3. Основной блок: приоритетные домены, ещё не покрытые, затем добор до 3 из move/table.
  const main: Candidate[] = [];
  for (const d of ctx.priorities) {
    if (covered.has(d) || main.length >= PLAN_RULES.mainMax) continue;
    const c = pick((cand, ex) => fitsRole(ex, "main") && cand.mainDomain === d);
    if (c) {
      main.push(c);
      covered.add(d);
    }
  }
  while (main.length < PLAN_RULES.mainMax) {
    const c = pick((_c, ex) => fitsRole(ex, "main"));
    if (!c) break;
    main.push(c);
  }

  // 4. Завершение.
  const finish = pick((_c, ex) => fitsRole(ex, "finish"));

  // 5. Лимит времени: убираем из основного блока упражнение с наименьшим score, пока в блоке больше одного.
  const minutes = (list: (Candidate | undefined)[]): number =>
    list.reduce((s, c) => s + (c ? exOf(c).durationMin : 0), 0);
  let total = minutes([warmup, ...main, game, finish]);
  while (total > limit && main.length > 1) {
    let idx = 0;
    for (let i = 1; i < main.length; i++) {
      const a = main[i];
      const b = main[idx];
      if (a && b && byScore(a, b) > 0) idx = i; // a ниже в рейтинге, чем b
    }
    const [removed] = main.splice(idx, 1);
    if (!removed) break;
    total -= exOf(removed).durationMin;
    chosen.delete(removed.exerciseId);
    notes.push({ code: "asm.timeTrim", params: { exerciseId: removed.exerciseId, limit } });
  }

  // Заметка «не включено: в плане уже есть упражнение высокой интенсивности» верна, только пока такое
  // упражнение осталось в плане. Если лимит времени убрал его, заметка ввела бы специалиста в заблуждение.
  const finalHigh = [warmup, ...main, game, finish].some((c) => c !== undefined && isHighIntensity(exOf(c)));
  const planNotes = finalHigh ? notes : notes.filter((n) => n.code !== "asm.highIntensityLimit");

  // 6. Порядок: разминка → основной блок → игра → завершение; у каждого пункта — объяснение.
  const items: PlanItem[] = [];
  const add = (c: Candidate | undefined, role: PlanRole): void => {
    if (!c) return;
    const ex = exOf(c);
    items.push({
      exerciseId: c.exerciseId,
      role,
      P: c.P,
      score: c.score,
      reasons: explainItem(c, ex, role, ctx),
      adaptations: c.adaptations.map(copyReason),
    });
  };
  add(warmup, "warmup");
  for (const c of main) add(c, "main");
  add(game, "game");
  add(finish, "finish");

  const excludedIds = ctx.safety.excluded.map((e) => e.exerciseId);
  const results = ctx.history.reduce((s, sess) => s + sess.items.length, 0);
  return {
    items,
    candidates,
    excluded: ctx.safety.excluded,
    priorities: [...ctx.priorities],
    levels: { ...ctx.levels },
    avg: ctx.avg,
    totalMin: total,
    limitMin: limit,
    stages: {
      data: { assessments: input.assessmentsCount, sessions: ctx.history.length, results },
      // total = допущенные + исключённые (повтор id в каталоге считается один раз, как в safetyFilter)
      safety: { excluded: excludedIds.length, total: ctx.safety.eligible.length + excludedIds.length, excludedIds },
      needs: { priorities: [...ctx.priorities], levels: { ...ctx.levels }, avg: ctx.avg },
      difficulty: { target: input.settings.target },
      plan: { count: items.length, minutes: total, limit },
    },
    notes: planNotes,
  };
}

/* ───────────────────────── замена пункта плана ───────────────────────── */

/**
 * До `limit` (по умолчанию 4) лучших альтернатив для пункта плана `index` того же типа:
 * warmup → move (сложность ≤ 2, не высокая интенсивность); main → move/table; game → game; finish → finish.
 * Замена соблюдает те же правила занятия, что и сборка (§6.2): не предлагает упражнения, уже стоящие в плане;
 * не даёт второго упражнения высокой интенсивности; не выводит занятие за лимит времени (sessionMin, при fatigue —
 * не больше 20 минут) и не удлиняет занятие, которое уже длиннее лимита (исключение п.7 «один пункт основного блока»).
 * Длительность считается по текущим пунктам плана, лимит — по текущему профилю и настройкам.
 */
export function alternativesFor(plan: Plan, index: number, input: PlanInput, limit: number = PLAN_RULES.alternatives): Candidate[] {
  const item = plan.items[index];
  if (!item || limit <= 0) return [];
  const ctx = makeContext(input);
  const catalogById = catalogIndex(input.catalog);
  const minutesOf = (id: string): number => catalogById.get(id)?.durationMin ?? 0;
  const inPlan = new Set(plan.items.map((it) => it.exerciseId));
  const otherHigh = plan.items.filter((it, i) => i !== index && isHighIntensity(catalogById.get(it.exerciseId))).length;
  const sessionLimit = sessionLimitMin(input);
  const itemMin = minutesOf(item.exerciseId);
  const othersMin = plan.items.reduce((s, it, i) => (i === index ? s : s + minutesOf(it.exerciseId)), 0);
  const out: Candidate[] = [];
  for (const c of rank(ctx)) {
    if (out.length >= limit) break;
    if (inPlan.has(c.exerciseId)) continue;
    const ex = ctx.eligibleById.get(c.exerciseId);
    if (!ex || !fitsRole(ex, item.role)) continue;
    if (isHighIntensity(ex) && otherHigh >= PLAN_RULES.maxHighIntensity) continue;
    if (ex.durationMin > itemMin && othersMin + ex.durationMin > sessionLimit) continue;
    out.push(c);
  }
  return out;
}
