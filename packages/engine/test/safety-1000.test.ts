import { describe, expect, it } from "vitest";
import {
  ageYears,
  alternativesFor,
  buildPlan,
  formatReason,
  rankCandidates,
  ROLE_ORDER,
  type Exercise,
  type Plan,
  type PlanInput,
  type PlanRole,
} from "../src/index";
import { randomInputs } from "./random";

/**
 * Независимая от движка проверка безопасности: правила §6.2 записаны здесь заново,
 * чтобы тест ловил ошибки в safetyFilter, а не повторял их.
 */
function unsafeBecause(ex: Exercise, input: PlanInput, age: number): string | null {
  const { profile, model } = input;
  if (ex.manual || ex.slot === "manual") return "ручная техника";
  if (age < ex.age[0] || age >= ex.age[1] + 1) return `возраст ${age.toFixed(2)} вне ${ex.age[0]}–${ex.age[1]}`;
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

const RAW_CODE = /\b(?:excl|adapt|why|asm|upd)\.[a-zA-Z]+/;

function checkPlan(input: PlanInput, plan: Plan, tag: string, v: (msg: string) => void): void {
  const byId = new Map(input.catalog.map((e) => [e.id, e]));
  const age = ageYears(input.profile.birthYear, input.profile.birthMonth, input.now);
  const fatigue = input.profile.constraints.includes("fatigue");
  const limit = fatigue ? 20 : input.settings.sessionMin;
  const items = plan.items;
  const planIds = items.map((i) => i.exerciseId);

  if (plan.limitMin !== limit) v(`${tag}: лимит ${plan.limitMin}, ожидалось ${limit}`);
  if (fatigue && plan.limitMin !== 20) v(`${tag}: при утомляемости лимит не 20`);
  if (new Set(planIds).size !== planIds.length) v(`${tag}: дубли в плане ${planIds.join(",")}`);

  let high = 0;
  let total = 0;
  for (const item of items) {
    const ex = byId.get(item.exerciseId);
    if (!ex) {
      v(`${tag}: неизвестное упражнение ${item.exerciseId}`);
      continue;
    }
    const why = unsafeBecause(ex, input, age);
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
  }
  if (high > 1) v(`${tag}: ${high} упражнения высокой интенсивности`);
  if (total !== plan.totalMin) v(`${tag}: totalMin ${plan.totalMin} ≠ ${total}`);
  const mainCount = items.filter((i) => i.role === "main").length;
  if (total > limit && mainCount > 1) v(`${tag}: ${total} мин > лимита ${limit} при ${mainCount} упражнениях основного блока`);

  const count = (role: PlanRole) => items.filter((i) => i.role === role).length;
  if (count("game") > 1) v(`${tag}: больше одной игры`);
  if (count("warmup") > 1 || count("finish") > 1) v(`${tag}: больше одной разминки или завершения`);
  if (mainCount > 3) v(`${tag}: в основном блоке ${mainCount} упражнений`);
  const order = items.map((i) => ROLE_ORDER.indexOf(i.role));
  for (let i = 1; i < order.length; i++) if (order[i]! < order[i - 1]!) v(`${tag}: нарушен порядок ролей ${items.map((x) => x.role).join(",")}`);

  // Исключения: у каждого есть причина; исключённые и допущенные вместе дают весь каталог.
  const candIds = new Set(plan.candidates.map((c) => c.exerciseId));
  for (const e of plan.excluded) {
    if (e.reasons.length < 1) v(`${tag}: исключение ${e.exerciseId} без причины`);
    if (candIds.has(e.exerciseId)) v(`${tag}: ${e.exerciseId} одновременно исключён и в рейтинге`);
    for (const r of e.reasons) {
      const text = formatReason(r);
      if (!text || RAW_CODE.test(text)) v(`${tag}: плохой текст исключения ${r.code}`);
    }
  }
  if (candIds.size + plan.excluded.length !== input.catalog.length) v(`${tag}: рейтинг + исключённые ≠ каталог`);
  for (const ex of input.catalog) {
    const unsafe = unsafeBecause(ex, input, age) !== null;
    if (unsafe && candIds.has(ex.id)) v(`${tag}: небезопасное ${ex.id} в рейтинге`);
    if (!unsafe && !candIds.has(ex.id)) v(`${tag}: безопасное ${ex.id} исключено`);
  }

  // Альтернативы для замены каждого пункта.
  items.forEach((item, idx) => {
    const alts = alternativesFor(plan, idx, input);
    if (alts.length > 4) v(`${tag}: больше 4 альтернатив`);
    const altIds = alts.map((a) => a.exerciseId);
    if (new Set(altIds).size !== altIds.length) v(`${tag}: дубли в альтернативах`);
    const otherHigh = items.some((it, i) => i !== idx && byId.get(it.exerciseId)?.intensity === "high");
    for (let i = 0; i < alts.length; i++) {
      const alt = alts[i]!;
      const ex = byId.get(alt.exerciseId);
      if (!ex) {
        v(`${tag}: неизвестная альтернатива ${alt.exerciseId}`);
        continue;
      }
      const why = unsafeBecause(ex, input, age);
      if (why) v(`${tag}: альтернатива ${ex.id} — ${why}`);
      if (planIds.includes(ex.id)) v(`${tag}: альтернатива ${ex.id} уже в плане`);
      if (!fitsRole(ex, item.role)) v(`${tag}: альтернатива ${ex.id} другого типа для ${item.role}`);
      if (ex.intensity === "high" && otherHigh) v(`${tag}: альтернатива ${ex.id} даст второе интенсивное упражнение`);
      if (i > 0 && alts[i - 1]!.score < alt.score - 1e-12) v(`${tag}: альтернативы не по убыванию score`);
    }
  });
}

describe("1 000 тестовых профилей без нарушений", () => {
  const cases = randomInputs(20261208, 1000);

  it("каждый план безопасен и собран по правилам", () => {
    const violations: string[] = [];
    const stats = { fatigue: 0, vestibular: 0, physical: 0, young: 0, old: 0, trimmed: 0, high: 0, paused: 0, blocked: 0, withHistory: 0, items: 0 };
    cases.forEach(({ input, age }, k) => {
      const plan = buildPlan(input);
      checkPlan(input, plan, `#${k}`, (m) => violations.push(m));
      // детерминизм: тот же вход — тот же рейтинг
      const again = rankCandidates(input);
      if (JSON.stringify(again) !== JSON.stringify(plan.candidates)) violations.push(`#${k}: рейтинг не детерминирован`);

      const c = input.profile.constraints;
      if (c.includes("fatigue")) stats.fatigue++;
      if (c.includes("vestibular")) stats.vestibular++;
      if (c.includes("physical")) stats.physical++;
      if (age < 5) stats.young++;
      if (age >= 10) stats.old++;
      if (plan.notes.some((n) => n.code === "asm.timeTrim")) stats.trimmed++;
      if (plan.items.some((i) => input.catalog.find((e) => e.id === i.exerciseId)?.intensity === "high")) stats.high++;
      if (plan.excluded.some((e) => e.reasons.some((r) => r.code === "excl.stop"))) stats.paused++;
      if (plan.excluded.some((e) => e.reasons.some((r) => r.code === "excl.blocked"))) stats.blocked++;
      if (input.history.length > 0) stats.withHistory++;
      stats.items += plan.items.length;
    });

    console.info(`1 000 профилей: нарушений ${violations.length}`, stats);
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
  });
});
