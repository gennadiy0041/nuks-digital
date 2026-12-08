import { describe, expect, it } from "vitest";
import {
  alternativesFor,
  buildPlan,
  formatReason,
  rankCandidates,
  ROLE_ORDER,
  type Candidate,
  type DomainCode,
  type Exercise,
  type Plan,
  type PlanInput,
  type PlanRole,
  type Reason,
} from "../src/index";
import { randomInputs } from "./random";

/**
 * Независимая от движка проверка: правила §6.2 (фильтры, сборка, замены) записаны здесь заново,
 * чтобы тест ловил ошибки движка, а не повторял их. От движка берётся только рейтинг кандидатов
 * (его формулы сверяются отдельно — эталон в recommend.test.ts).
 */

const DOMS: readonly DomainCode[] = ["MOT", "CRS", "FIN", "ATT", "MEM", "REG"];
const isHigh = (ex: Exercise | undefined): boolean => ex?.intensity === "high";

/** Каталог по id; при повторе id действует первая запись. */
function byIdOf(catalog: readonly Exercise[]): Map<string, Exercise> {
  const m = new Map<string, Exercise>();
  for (const ex of catalog) if (!m.has(ex.id)) m.set(ex.id, ex);
  return m;
}

/** «k лет» наступает в k-й день рождения: 15-е число месяца рождения, UTC (без дробного возраста движка). */
function birthday(input: PlanInput, k: number): number {
  return Date.UTC(input.profile.birthYear + k, input.profile.birthMonth - 1, 15);
}

function unsafeBecause(ex: Exercise, input: PlanInput): string | null {
  const { profile, model } = input;
  const t = input.now.getTime();
  if (ex.manual || ex.slot === "manual") return "ручная техника";
  if (t < birthday(input, ex.age[0])) return `младше ${ex.age[0]} лет`;
  if (t >= birthday(input, ex.age[1] + 1)) return `${ex.age[1] + 1} лет или старше`;
  if (profile.constraints.includes("vestibular") && ex.vestibular) return "вестибулярная нагрузка при ограничении";
  if (profile.constraints.includes("physical") && ex.intensity === "high") return "высокая интенсивность при ограничении";
  if ((model.stop[ex.id]?.remaining ?? 0) > 0) return "упражнение на паузе после стоп-сигнала";
  if (profile.blocked.includes(ex.id)) return "исключено специалистом";
  return null;
}

function fitsRole(ex: Exercise, role: PlanRole): boolean {
  if (role === "warmup") return ex.slot === "move" && ex.difficulty <= 2 && ex.intensity !== "high";
  if (role === "main") return ex.slot === "move" || ex.slot === "table";
  if (role === "game") return ex.slot === "game";
  return ex.slot === "finish";
}

function mainDom(ex: Exercise): DomainCode {
  let best: DomainCode = "MOT";
  let w = -Infinity;
  for (const d of DOMS) {
    const x = ex.weights[d] ?? 0;
    if (x > w) {
      w = x;
      best = d;
    }
  }
  return best;
}

/** Приоритеты: 2 домена с самым низким уровнем clamp(round(50 + 20·theta)); равенство — по порядку доменов. */
function priorities(input: PlanInput): DomainCode[] {
  return DOMS.map((d, i) => ({ d, i, lv: Math.min(100, Math.max(0, Math.round(50 + 20 * input.model.theta[d]))) }))
    .sort((a, b) => a.lv - b.lv || a.i - b.i)
    .slice(0, 2)
    .map((x) => x.d);
}

/** §6.2 «Сборка занятия» по тексту спецификации поверх рейтинга движка. */
function assemble(input: PlanInput, ranked: Candidate[], prio: DomainCode[]) {
  const byId = byIdOf(input.catalog);
  const ex = (c: Candidate) => byId.get(c.exerciseId)!;
  // «Занятие не дольше 20 минут» при утомляемости — потолок: более короткая настройка специалиста сохраняется.
  const limit = input.profile.constraints.includes("fatigue") ? Math.min(20, input.settings.sessionMin) : input.settings.sessionMin;
  const chosen = new Set<string>();
  const blockedHigh: string[] = [];
  let high = 0;
  const first = (ok: (e: Exercise) => boolean): Candidate | undefined => {
    for (const c of ranked) {
      if (!ok(ex(c)) || chosen.has(c.exerciseId)) continue;
      if (isHigh(ex(c)) && high >= 1) {
        if (!blockedHigh.includes(c.exerciseId)) blockedHigh.push(c.exerciseId);
        continue;
      }
      chosen.add(c.exerciseId);
      if (isHigh(ex(c))) high += 1;
      return c;
    }
    return undefined;
  };
  const warmup = first((e) => fitsRole(e, "warmup"));
  const game = first((e) => fitsRole(e, "game"));
  const covered = new Set<DomainCode>(game ? [mainDom(ex(game))] : []);
  const main: Candidate[] = [];
  for (const d of prio) {
    if (covered.has(d) || main.length >= 3) continue;
    const c = first((e) => fitsRole(e, "main") && mainDom(e) === d);
    if (c) {
      main.push(c);
      covered.add(d);
    }
  }
  while (main.length < 3) {
    const c = first((e) => fitsRole(e, "main"));
    if (!c) break;
    main.push(c);
  }
  const finish = first((e) => fitsRole(e, "finish"));
  const dur = (c: Candidate | undefined) => (c ? ex(c).durationMin : 0);
  let total = [warmup, ...main, game, finish].reduce((s, c) => s + dur(c), 0);
  const pos = (c: Candidate) => ranked.findIndex((x) => x.exerciseId === c.exerciseId);
  const trimmed: string[] = [];
  while (total > limit && main.length > 1) {
    let idx = 0;
    for (let i = 1; i < main.length; i++) if (pos(main[i]!) > pos(main[idx]!)) idx = i;
    const [removed] = main.splice(idx, 1);
    total -= dur(removed);
    trimmed.push(removed!.exerciseId);
  }
  const highRemains = [warmup, ...main, game, finish].some((c) => c !== undefined && isHigh(ex(c)));
  const notes: Reason[] = [
    ...(highRemains ? blockedHigh.map((id) => ({ code: "asm.highIntensityLimit", params: { exerciseId: id } })) : []),
    ...trimmed.map((id) => ({ code: "asm.timeTrim", params: { exerciseId: id, limit } })),
  ];
  const items: string[] = [];
  if (warmup) items.push(`warmup:${warmup.exerciseId}`);
  for (const c of main) items.push(`main:${c.exerciseId}`);
  if (game) items.push(`game:${game.exerciseId}`);
  if (finish) items.push(`finish:${finish.exerciseId}`);
  return { items, total, limit, notes, blockedHigh, highRemains };
}

/** Замены (§6.2): до 4 лучших того же типа, не из плана, без второго интенсивного, в пределах лимита времени. */
function expectedAlternatives(plan: Plan, idx: number, input: PlanInput, limit: number) {
  const byId = byIdOf(input.catalog);
  const item = plan.items[idx]!;
  const min = (id: string) => byId.get(id)?.durationMin ?? 0;
  const inPlan = new Set(plan.items.map((i) => i.exerciseId));
  const otherHigh = plan.items.some((it, i) => i !== idx && isHigh(byId.get(it.exerciseId)));
  const othersMin = plan.items.reduce((s, it, i) => (i === idx ? s : s + min(it.exerciseId)), 0);
  const counts = { high: 0, time: 0 };
  const ids: string[] = [];
  for (const c of plan.candidates) {
    const e = byId.get(c.exerciseId)!;
    if (inPlan.has(e.id) || !fitsRole(e, item.role)) continue;
    if (isHigh(e) && otherHigh) {
      counts.high += 1;
      continue;
    }
    if (e.durationMin > min(item.exerciseId) && othersMin + e.durationMin > limit) {
      counts.time += 1;
      continue;
    }
    if (ids.length < 4) ids.push(e.id);
  }
  return { ids, counts };
}

const RAW_CODE = /\b(?:excl|adapt|why|asm|upd)\.[a-zA-Z]+/;

interface Coverage {
  highLimitNotes: number;
  highNoteDroppedByTrim: number;
  overLimitOneMain: number;
  altHighFiltered: number;
  altTimeFiltered: number;
  soundAdaptations: number;
}

function checkPlan(input: PlanInput, plan: Plan, tag: string, v: (msg: string) => void, cov: Coverage): void {
  const byId = byIdOf(input.catalog);
  const fatigue = input.profile.constraints.includes("fatigue");
  const limit = fatigue ? Math.min(20, input.settings.sessionMin) : input.settings.sessionMin;
  const sound = input.profile.constraints.includes("sound");
  const items = plan.items;
  const planIds = items.map((i) => i.exerciseId);

  if (plan.limitMin !== limit) v(`${tag}: лимит ${plan.limitMin}, ожидалось ${limit}`);
  if (fatigue && plan.limitMin > 20) v(`${tag}: при утомляемости лимит ${plan.limitMin} > 20`);
  if (plan.limitMin > input.settings.sessionMin) v(`${tag}: лимит ${plan.limitMin} длиннее настройки ${input.settings.sessionMin}`);
  if (new Set(planIds).size !== planIds.length) v(`${tag}: дубли в плане ${planIds.join(",")}`);
  const prio = priorities(input);
  if (JSON.stringify(plan.priorities) !== JSON.stringify(prio)) v(`${tag}: приоритеты ${plan.priorities} вместо ${prio}`);

  let high = 0;
  let total = 0;
  for (const item of items) {
    const ex = byId.get(item.exerciseId);
    if (!ex) {
      v(`${tag}: неизвестное упражнение ${item.exerciseId}`);
      continue;
    }
    const why = unsafeBecause(ex, input);
    if (why) v(`${tag}: в плане ${ex.id} — ${why}`);
    if (!fitsRole(ex, item.role)) v(`${tag}: ${ex.id} не подходит на роль ${item.role}`);
    if (item.role === "warmup" && (ex.difficulty > 2 || ex.intensity === "high")) v(`${tag}: разминка ${ex.id} слишком сложная`);
    if (ex.intensity === "high") high += 1;
    total += ex.durationMin;
    if (item.reasons.length < 1) v(`${tag}: у ${ex.id} нет объяснения`);
    for (const r of item.reasons) {
      const text = formatReason(r);
      if (!text || RAW_CODE.test(text) || text.includes("undefined") || text.includes("NaN")) v(`${tag}: плохой текст причины ${r.code}: ${text}`);
    }
    // адаптация к звукам — ровно у звуковых упражнений при чувствительности к звукам, и она же в объяснении
    const adapt = sound && ex.sound ? [{ code: "adapt.sound" }] : [];
    if (JSON.stringify(item.adaptations) !== JSON.stringify(adapt)) v(`${tag}: адаптации ${ex.id}: ${JSON.stringify(item.adaptations)}`);
    if (adapt.length > 0 && !item.reasons.some((r) => r.code === "adapt.sound")) v(`${tag}: адаптация ${ex.id} не объяснена`);
    const vestSafe = input.profile.constraints.includes("vestibular") && !ex.vestibular;
    if (vestSafe !== item.reasons.some((r) => r.code === "why.vestibularSafe")) v(`${tag}: why.vestibularSafe у ${ex.id}`);
  }
  if (high > 1) v(`${tag}: ${high} упражнения высокой интенсивности`);
  if (total !== plan.totalMin) v(`${tag}: totalMin ${plan.totalMin} ≠ ${total}`);
  const mainCount = items.filter((i) => i.role === "main").length;
  if (total > limit && mainCount > 1) v(`${tag}: ${total} мин > лимита ${limit} при ${mainCount} упражнениях основного блока`);
  if (total > limit && mainCount === 1) cov.overLimitOneMain += 1;

  const count = (role: PlanRole) => items.filter((i) => i.role === role).length;
  if (count("game") > 1) v(`${tag}: больше одной игры`);
  if (count("warmup") > 1 || count("finish") > 1) v(`${tag}: больше одной разминки или завершения`);
  if (mainCount > 3) v(`${tag}: в основном блоке ${mainCount} упражнений`);
  const order = items.map((i) => ROLE_ORDER.indexOf(i.role));
  for (let i = 1; i < order.length; i++) if (order[i]! < order[i - 1]!) v(`${tag}: нарушен порядок ролей ${items.map((x) => x.role).join(",")}`);

  // Сборка целиком (пункты, минуты, заметки) — как в независимой реализации §6.2.
  for (let i = 1; i < plan.candidates.length; i++) {
    if (plan.candidates[i - 1]!.score < plan.candidates[i]!.score - 1e-12) v(`${tag}: рейтинг не по убыванию score`);
  }
  const exp = assemble(input, plan.candidates, prio);
  const got = items.map((i) => `${i.role}:${i.exerciseId}`);
  if (JSON.stringify(got) !== JSON.stringify(exp.items)) v(`${tag}: план ${got.join(" ")} ≠ эталон ${exp.items.join(" ")}`);
  if (plan.totalMin !== exp.total) v(`${tag}: минут ${plan.totalMin} ≠ эталон ${exp.total}`);
  if (JSON.stringify(plan.notes) !== JSON.stringify(exp.notes)) v(`${tag}: заметки ${JSON.stringify(plan.notes)} ≠ эталон ${JSON.stringify(exp.notes)}`);
  if (exp.notes.some((n) => n.code === "asm.highIntensityLimit")) cov.highLimitNotes += 1;
  if (exp.blockedHigh.length > 0 && !exp.highRemains) cov.highNoteDroppedByTrim += 1;

  // Исключения: у каждого есть причина; исключённые и допущенные вместе дают весь каталог.
  const candIds = new Set(plan.candidates.map((c) => c.exerciseId));
  for (const e of plan.excluded) {
    if (e.reasons.length < 1) v(`${tag}: исключение ${e.exerciseId} без причины`);
    if (candIds.has(e.exerciseId)) v(`${tag}: ${e.exerciseId} одновременно исключён и в рейтинге`);
    for (const r of e.reasons) {
      const text = formatReason(r);
      if (!text || RAW_CODE.test(text) || text.includes("NaN")) v(`${tag}: плохой текст исключения ${r.code}`);
      if (r.code === "excl.age") {
        // показанный возраст (один знак, вниз) не противоречит фильтру
        const p = r.params ?? {};
        const a = Number(p.age);
        if (!(a < Number(p.min) || a >= Number(p.max) + 1)) v(`${tag}: ${e.exerciseId}: возраст ${a} в тексте внутри ${p.min}–${p.max}`);
      }
    }
  }
  if (candIds.size + plan.excluded.length !== byId.size) v(`${tag}: рейтинг + исключённые ≠ каталог`);
  if (plan.stages.safety.total !== byId.size) v(`${tag}: stages.safety.total ${plan.stages.safety.total}`);
  for (const ex of byId.values()) {
    const unsafe = unsafeBecause(ex, input) !== null;
    if (unsafe && candIds.has(ex.id)) v(`${tag}: небезопасное ${ex.id} в рейтинге`);
    if (!unsafe && !candIds.has(ex.id)) v(`${tag}: безопасное ${ex.id} исключено`);
  }
  for (const c of plan.candidates) {
    const ex = byId.get(c.exerciseId)!;
    const adapt = sound && ex.sound ? [{ code: "adapt.sound" }] : [];
    if (JSON.stringify(c.adaptations) !== JSON.stringify(adapt)) v(`${tag}: адаптации кандидата ${ex.id}`);
    if (adapt.length > 0) cov.soundAdaptations += 1;
  }

  // Альтернативы для замены каждого пункта.
  items.forEach((item, idx) => {
    const alts = alternativesFor(plan, idx, input);
    const altIds = alts.map((a) => a.exerciseId);
    const want = expectedAlternatives(plan, idx, input, limit);
    cov.altHighFiltered += want.counts.high;
    cov.altTimeFiltered += want.counts.time;
    if (JSON.stringify(altIds) !== JSON.stringify(want.ids)) v(`${tag}: альтернативы для ${item.exerciseId}: ${altIds} ≠ эталон ${want.ids}`);
    const otherHigh = items.some((it, i) => i !== idx && isHigh(byId.get(it.exerciseId)));
    const before = plan.totalMin;
    for (const alt of alts) {
      const ex = byId.get(alt.exerciseId);
      if (!ex) {
        v(`${tag}: неизвестная альтернатива ${alt.exerciseId}`);
        continue;
      }
      const why = unsafeBecause(ex, input);
      if (why) v(`${tag}: альтернатива ${ex.id} — ${why}`);
      if (planIds.includes(ex.id)) v(`${tag}: альтернатива ${ex.id} уже в плане`);
      if (!fitsRole(ex, item.role)) v(`${tag}: альтернатива ${ex.id} другого типа для ${item.role}`);
      if (ex.intensity === "high" && otherHigh) v(`${tag}: альтернатива ${ex.id} даст второе интенсивное упражнение`);
      const after = before - byId.get(item.exerciseId)!.durationMin + ex.durationMin;
      if (after > limit && after > before) v(`${tag}: замена ${item.exerciseId} → ${ex.id}: ${before} → ${after} мин при лимите ${limit}`);
    }
  });
}

describe("1 000 тестовых профилей без нарушений", () => {
  // Трудные случаи: каталог с несколькими интенсивными упражнениями во всех слотах, короткий лимит 0–12 минут,
  // возраст ровно на границе диапазона упражнений или за 1 мс до неё.
  const cases = randomInputs(20261208, 1000, { highClones: 0.3, shortSession: 0.15, ageBoundary: 0.12 });

  it("каждый план безопасен и собран по правилам", () => {
    const violations: string[] = [];
    const stats = { fatigue: 0, vestibular: 0, physical: 0, young: 0, old: 0, trimmed: 0, high: 0, paused: 0, blocked: 0, withHistory: 0, items: 0 };
    const extra = { multiHigh: 0, shortSession: 0, fatigueShort: 0, boundaryExact: 0, boundaryBefore: 0 };
    const cov: Coverage = { highLimitNotes: 0, highNoteDroppedByTrim: 0, overLimitOneMain: 0, altHighFiltered: 0, altTimeFiltered: 0, soundAdaptations: 0 };
    cases.forEach(({ input, boundary }, k) => {
      const plan = buildPlan(input);
      checkPlan(input, plan, `#${k}`, (m) => violations.push(m), cov);
      // детерминизм: тот же вход — тот же рейтинг
      const again = rankCandidates(input);
      if (JSON.stringify(again) !== JSON.stringify(plan.candidates)) violations.push(`#${k}: рейтинг не детерминирован`);

      const c = input.profile.constraints;
      const t = input.now.getTime();
      if (c.includes("fatigue")) stats.fatigue++;
      if (c.includes("vestibular")) stats.vestibular++;
      if (c.includes("physical")) stats.physical++;
      if (t < birthday(input, 5)) stats.young++;
      if (t >= birthday(input, 10)) stats.old++;
      if (plan.notes.some((n) => n.code === "asm.timeTrim")) stats.trimmed++;
      if (plan.items.some((i) => input.catalog.find((e) => e.id === i.exerciseId)?.intensity === "high")) stats.high++;
      if (plan.excluded.some((e) => e.reasons.some((r) => r.code === "excl.stop"))) stats.paused++;
      if (plan.excluded.some((e) => e.reasons.some((r) => r.code === "excl.blocked"))) stats.blocked++;
      if (input.history.length > 0) stats.withHistory++;
      stats.items += plan.items.length;
      if (input.catalog.filter((e) => e.intensity === "high").length > 1) extra.multiHigh++;
      if (input.settings.sessionMin < 15) extra.shortSession++;
      if (c.includes("fatigue") && input.settings.sessionMin < 20) extra.fatigueShort++;
      if (boundary?.exact) extra.boundaryExact++;
      if (boundary && !boundary.exact) extra.boundaryBefore++;
    });

    console.info(`1 000 профилей: нарушений ${violations.length}`, stats, extra, cov);
    expect(violations.slice(0, 20)).toEqual([]);
    expect(violations).toHaveLength(0);

    // тест действительно покрывает трудные случаи
    expect(stats.fatigue).toBeGreaterThan(200);
    expect(stats.vestibular).toBeGreaterThan(200);
    expect(stats.physical).toBeGreaterThan(200);
    expect(stats.young).toBeGreaterThan(100);
    expect(stats.old).toBeGreaterThan(50);
    expect(stats.trimmed).toBeGreaterThan(50);
    expect(stats.high).toBeGreaterThan(20);
    expect(stats.paused).toBeGreaterThan(500);
    expect(stats.blocked).toBeGreaterThan(500);
    expect(stats.withHistory).toBeGreaterThan(800);
    // …и ветки, которые на каталоге MVP с одним интенсивным упражнением не срабатывают
    expect(extra.multiHigh).toBeGreaterThan(200);
    expect(extra.shortSession).toBeGreaterThan(100);
    expect(extra.fatigueShort).toBeGreaterThan(30); // утомляемость при настройке короче 20 минут
    expect(extra.boundaryExact).toBeGreaterThan(30);
    expect(extra.boundaryBefore).toBeGreaterThan(30);
    expect(cov.highLimitNotes).toBeGreaterThan(30); // «не больше одного интенсивного» отклонило кандидата
    expect(cov.highNoteDroppedByTrim).toBeGreaterThan(0); // интенсивное убрано лимитом времени — заметка снята
    expect(cov.overLimitOneMain).toBeGreaterThan(30); // обрезка остановилась на одном пункте основного блока
    expect(cov.altHighFiltered).toBeGreaterThan(30); // замена не дала второе интенсивное
    expect(cov.altTimeFiltered).toBeGreaterThan(100); // замена не вывела занятие за лимит
    expect(cov.soundAdaptations).toBeGreaterThan(200);
  });
});
