import { describe, expect, it } from "vitest";
import {
  applySessionResults,
  CATALOG,
  formatReason,
  goNoGoMetrics,
  initModel,
  mulberry32,
  safetyFilter,
  sequenceMetrics,
  sigmoid,
  type BadgeKey,
  type ChildModel,
  type DomainCode,
  type DomainLevels,
  type Exercise,
  type History,
  type ItemResult,
  type Score03,
  type SessionOutcomeInput,
} from "../src/index";
import { done, freezeDeep, levels, makeInput, modelFromTheta, stopped } from "./helpers";

function run(model: ChildModel, results: ItemResult[], planned: { exerciseId: string; P: number }[], over: Partial<SessionOutcomeInput> = {}) {
  return applySessionResults({ model, planned, results, catalog: [...CATALOG], date: "2026-12-08", history: [], ...over });
}

describe("обновление модели (§6.4)", () => {
  it("выполнено лучше прогноза: theta += 0.5·w·err, delta −= 0.25·err, запись «легче»", () => {
    // «Цапля»: MOT 0.7, REG 0.3. P = 0.6 (из плана), q = 3 → o = 1, err = 0.4
    const out = run(modelFromTheta(), [done("NX-MOT-01", 3)], [{ exerciseId: "NX-MOT-01", P: 0.6 }]);
    expect(out.model.theta.MOT).toBeCloseTo(0.5 * 0.7 * 0.4, 12); // 0.14
    expect(out.model.theta.REG).toBeCloseTo(0.5 * 0.3 * 0.4, 12); // 0.06
    expect(out.model.theta.CRS).toBe(0);
    expect(out.model.delta["NX-MOT-01"]).toBeCloseTo(-0.1, 12);
    // уровни: MOT 50 → round(52.8) = 53 (≥ 3 — в журнал), REG 50 → 51 (только в levelChanges)
    expect(out.levelsBefore.MOT).toBe(50);
    expect(out.levelsAfter.MOT).toBe(53);
    expect(out.levelsAfter.REG).toBe(51);
    expect(out.levelChanges).toEqual([
      { domain: "MOT", before: 50, after: 53 },
      { domain: "REG", before: 50, after: 51 },
    ]);
    expect(out.journal).toEqual([
      { code: "upd.easier", params: { exerciseId: "NX-MOT-01", result: 100, p: 60 } },
      { code: "upd.level", params: { domain: "MOT", before: 50, after: 53 } },
    ]);
    expect(formatReason(out.journal[0]!)).toBe(
      "«Цапля»: результат 100% при прогнозе 60% — упражнение легче, чем ожидалось; система повысит сложность.",
    );
    expect(formatReason(out.journal[1]!)).toBe("Домен «Общая моторика и равновесие»: 50 → 53");
    expect(out.model.counts).toEqual({ "NX-MOT-01": 1 });
  });

  it("выполнено хуже прогноза: запись «сложнее»", () => {
    // «Перекрёстный марш»: CRS 0.8, MOT 0.2. P = 0.6, q = 1 → err = 1/3 − 0.6 = −0.2667
    const err = 1 / 3 - 0.6;
    const out = run(modelFromTheta(), [done("NX-CRS-01", 1)], [{ exerciseId: "NX-CRS-01", P: 0.6 }]);
    expect(out.model.theta.CRS).toBeCloseTo(0.5 * 0.8 * err, 12);
    expect(out.model.theta.MOT).toBeCloseTo(0.5 * 0.2 * err, 12);
    expect(out.model.delta["NX-CRS-01"]).toBeCloseTo(-0.25 * err, 12);
    expect(out.journal).toEqual([{ code: "upd.harder", params: { exerciseId: "NX-CRS-01", result: 33, p: 60 } }]);
    expect(formatReason(out.journal[0]!)).toBe(
      "«Перекрёстный марш»: результат 33% при прогнозе 60% — упражнение сложнее, чем ожидалось; система снизит сложность.",
    );
    expect(out.levelChanges).toEqual([
      { domain: "MOT", before: 50, after: 49 },
      { domain: "CRS", before: 50, after: 48 },
    ]);
  });

  it("порог журнала |err| ≥ 0.25", () => {
    const journalCodes = (P: number, q: 0 | 1 | 2 | 3) =>
      run(modelFromTheta(), [done("NX-MOT-01", q)], [{ exerciseId: "NX-MOT-01", P }]).journal.filter((r) => r.code.startsWith("upd.e") || r.code.startsWith("upd.h")).map((r) => r.code);
    expect(journalCodes(0.75, 3)).toEqual(["upd.easier"]); // err = 0.25
    expect(journalCodes(0.76, 3)).toEqual([]); // err = 0.24
    expect(journalCodes(0.25, 0)).toEqual(["upd.harder"]); // err = −0.25
    expect(journalCodes(0.24, 0)).toEqual([]);
    expect(journalCodes(0.6, 2)).toEqual([]); // err = 0.067
  });

  it("запись об уровне домена: изменение ровно на 3 пункта — в журнал, на 2 — нет", () => {
    // «Воздушный шар»: REG 1.0. err = 0.3 → REG += 0.15 → 50 → 53; err = 0.2 → +0.1 → 52
    const three = run(modelFromTheta(), [done("NX-REL-01", 3)], [{ exerciseId: "NX-REL-01", P: 0.7 }]);
    expect(three.levelsAfter.REG).toBe(53);
    expect(three.journal).toContainEqual({ code: "upd.level", params: { domain: "REG", before: 50, after: 53 } });
    const two = run(modelFromTheta(), [done("NX-REL-01", 3)], [{ exerciseId: "NX-REL-01", P: 0.8 }]);
    expect(two.levelsAfter.REG).toBe(52);
    expect(two.levelChanges).toEqual([{ domain: "REG", before: 50, after: 52 }]);
    expect(two.journal.some((r) => r.code === "upd.level")).toBe(false);
  });

  it("используется прогноз из плана, а не пересчитанный по модели", () => {
    const strong = modelFromTheta({ MOT: 2, REG: 2 }); // по модели P ≈ 0.99
    const out = run(strong, [done("NX-MOT-01", 3)], [{ exerciseId: "NX-MOT-01", P: 0.2 }]);
    expect(out.model.delta["NX-MOT-01"]).toBeCloseTo(-0.25 * 0.8, 12);
    expect(out.journal[0]).toEqual({ code: "upd.easier", params: { exerciseId: "NX-MOT-01", result: 100, p: 20 } });
  });

  it("пункт вне плана — прогноз по модели до занятия", () => {
    // theta = 0, «Канатоходец» diff 2 → P = σ(1.05) = 0.7408; q = 3 → err = 0.2592
    const P = sigmoid(1.05);
    const out = run(modelFromTheta(), [done("NX-MOT-02", 3)], []);
    expect(out.model.delta["NX-MOT-02"]).toBeCloseTo(-0.25 * (1 - P), 12);
    expect(out.journal[0]).toEqual({ code: "upd.easier", params: { exerciseId: "NX-MOT-02", result: 100, p: 74 } });
  });

  it("delta накапливается между занятиями", () => {
    const model = { ...modelFromTheta(), delta: { "NX-MOT-01": -0.1 } };
    const out = run(model, [done("NX-MOT-01", 3)], [{ exerciseId: "NX-MOT-01", P: 0.6 }]);
    expect(out.model.delta["NX-MOT-01"]).toBeCloseTo(-0.2, 12);
  });

  it("остановленное упражнение: пауза на 2 занятия с датой и причиной, модель уровня не меняется", () => {
    const out = run(modelFromTheta(), [stopped("NX-MOT-03", "риск падения")], [{ exerciseId: "NX-MOT-03", P: 0.5 }], { date: "2026-12-01" });
    expect(out.model.stop).toEqual({ "NX-MOT-03": { remaining: 2, date: "2026-12-01", reason: "риск падения" } });
    expect(out.model.theta).toEqual(modelFromTheta().theta);
    expect(out.model.delta).toEqual({});
    expect(out.model.counts).toEqual({});
    expect(out.journal).toEqual([{ code: "upd.stopped", params: { exerciseId: "NX-MOT-03", reason: "риск падения", remaining: 2 } }]);
    expect(formatReason(out.journal[0]!)).toBe(
      "Упражнение «Лягушка и зайчик» остановлено (риск падения). Пауза на 2 занятия; вернуть раньше может только специалист.",
    );
    expect(out.levelChanges).toEqual([]);
  });

  it("после занятия паузы остальных упражнений уменьшаются на 1, нули удаляются", () => {
    const model: ChildModel = {
      ...modelFromTheta(),
      stop: {
        "NX-MOT-01": { remaining: 2, date: "2026-12-01", reason: "отказ, плач" },
        "NX-MOT-02": { remaining: 1, date: "2026-11-28", reason: "сильная усталость" },
        "NX-CRS-01": { remaining: 0, date: "2026-11-20", reason: "" },
      },
    };
    const out = run(model, [done("NX-REL-01", 3), stopped("NX-FIN-01", "жалоба на дискомфорт")], [], { date: "2026-12-05" });
    expect(out.model.stop).toEqual({
      "NX-MOT-01": { remaining: 1, date: "2026-12-01", reason: "отказ, плач" },
      "NX-FIN-01": { remaining: 2, date: "2026-12-05", reason: "жалоба на дискомфорт" },
    });
    // повторный стоп того же упражнения снова ставит паузу 2
    const again = run(out.model, [stopped("NX-MOT-01", "риск падения")], [], { date: "2026-12-08" });
    expect(again.model.stop["NX-MOT-01"]).toEqual({ remaining: 2, date: "2026-12-08", reason: "риск падения" });
    expect(again.model.stop["NX-FIN-01"]?.remaining).toBe(1);
  });

  it("пауза 2 занятия: упражнение исключено ровно на 2 следующих занятия, на третьем снова доступно", () => {
    const input = makeInput({ model: initModel(levels({ MOT: 56, CRS: 44, FIN: 56, ATT: 33, MEM: 56, REG: 44 })) });
    const excludedAt = (m: ChildModel) => safetyFilter({ ...input, model: m }).excluded.some((e) => e.exerciseId === "NX-CRS-02");
    const history: History = [];
    const stop = stopped("NX-CRS-02", "риск падения");
    let model = run(input.model, [stop], [], { date: "2026-12-01", history }).model;
    history.push({ date: "2026-12-01", items: [stop] });
    expect(excludedAt(model)).toBe(true); // занятие N+1
    for (const date of ["2026-12-03", "2026-12-05"]) {
      const items = [done("NX-REL-01", 2)];
      model = run(model, items, [], { date, history: [...history] }).model;
      history.push({ date, items });
      if (date === "2026-12-03") expect(excludedAt(model)).toBe(true); // занятие N+2
    }
    expect(excludedAt(model)).toBe(false); // занятие N+3
    expect(model.stop).toEqual({});
  });

  it("счётчики выполнений: только выполненные; невыполненный пункт ничего не меняет", () => {
    const model = { ...modelFromTheta(), counts: { "NX-REL-01": 2 } };
    const skipped: ItemResult = { exerciseId: "CG-MEM-02", q: null, engagement: null, stopped: false };
    const out = run(model, [done("NX-REL-01", 0), stopped("NX-MOT-01"), skipped], []);
    expect(out.model.counts).toEqual({ "NX-REL-01": 3 });
    expect(out.model.delta["CG-MEM-02"]).toBeUndefined();
    expect(out.xp.exercises).toBe(5 + 5); // q = 0 → 5, стоп → 5, невыполненный → 0
  });

  it("не мутирует входные данные", () => {
    const model = freezeDeep({
      ...modelFromTheta({ ATT: -0.5 }),
      delta: { "CG-ATT-01": 0.1 },
      stop: { "NX-MOT-01": { remaining: 1, date: "2026-12-01", reason: "x" } },
      counts: { "NX-REL-01": 1 },
      badges: ["first" as const],
    });
    const results = freezeDeep([done("CG-ATT-01", 2), stopped("NX-CRS-02")]);
    const out = run(model, results, freezeDeep([{ exerciseId: "CG-ATT-01", P: 0.5 }]), { history: freezeDeep([]) });
    expect(out.model).not.toBe(model);
    expect(model.stop["NX-MOT-01"]?.remaining).toBe(1);
    expect(out.model.stop["NX-MOT-01"]).toBeUndefined();
  });
});

/* ───────── эталон §6.4 + §6.5: формулы записаны заново по тексту спецификации ───────── */

const D: DomainCode[] = ["MOT", "CRS", "FIN", "ATT", "MEM", "REG"];
const BADGE_ORDER: BadgeKey[] = ["first", "streak3", "steady", "eagle", "firefly", "half", "effort", "calm"];
const w = (ex: Exercise, d: DomainCode): number => ex.weights[d] ?? 0;
const refLevels = (theta: Record<DomainCode, number>): DomainLevels =>
  Object.fromEntries(D.map((d) => [d, Math.min(100, Math.max(0, Math.round(50 + 20 * theta[d])))])) as DomainLevels;
const refP = (m: ChildModel, ex: Exercise): number =>
  1 / (1 + Math.exp(-1.5 * (D.reduce((s, d) => s + w(ex, d) * m.theta[d], 0) - 0.7 * (ex.difficulty - 3) - (m.delta[ex.id] ?? 0))));
const attempted = (r: ItemResult): boolean => r.stopped || r.q !== null;
const dayNo = (iso: string): number => {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  return Math.round(Date.UTC(y!, m! - 1, d!) / 86_400_000);
};
/** Серия: подряд идущие занятия с перерывом не больше 5 дней, считая от последнего. */
function refStreak(dates: string[]): number {
  const days = dates.map(dayNo).sort((a, b) => a - b);
  if (!days.length) return 0;
  let n = 1;
  for (let i = days.length - 1; i > 0 && days[i]! - days[i - 1]! <= 5; i--) n++;
  return n;
}

function refApply(model: ChildModel, planned: { exerciseId: string; P: number }[], results: ItemResult[], date: string, history: History) {
  const byId = new Map(CATALOG.map((e) => [e.id, e]));
  const theta = { ...model.theta };
  const delta = { ...model.delta };
  const stop: ChildModel["stop"] = {};
  for (const [k, v] of Object.entries(model.stop)) stop[k] = { ...v };
  const counts = { ...model.counts };
  const journal: string[] = [];
  const stoppedNow = new Set<string>();
  let xpEx = 0;
  for (const r of results) {
    xpEx += r.stopped ? 5 : r.q === null ? 0 : r.q >= 1 ? 10 : 5;
    if (r.stopped) {
      stop[r.exerciseId] = { remaining: 2, date, reason: r.stopReason ?? "" };
      stoppedNow.add(r.exerciseId);
      journal.push(`stopped:${r.exerciseId}`);
      continue;
    }
    if (r.q === null) continue;
    counts[r.exerciseId] = (counts[r.exerciseId] ?? 0) + 1;
    const ex = byId.get(r.exerciseId)!;
    const P = planned.find((p) => p.exerciseId === ex.id)?.P ?? refP(model, ex);
    const err = r.q / 3 - P;
    for (const d of D) theta[d] += 0.5 * w(ex, d) * err;
    delta[ex.id] = (delta[ex.id] ?? 0) - 0.25 * err;
    if (Math.abs(err) >= 0.25) journal.push(`${err > 0 ? "easier" : "harder"}:${ex.id}:${Math.round((r.q / 3) * 100)}:${Math.round(P * 100)}`);
  }
  const completed = results.some(attempted);
  if (completed) {
    for (const [k, v] of Object.entries(stop)) {
      if (stoppedNow.has(k)) continue;
      if (v.remaining - 1 <= 0) delete stop[k];
      else stop[k] = { ...v, remaining: v.remaining - 1 };
    }
  }
  const before = refLevels(model.theta);
  const after = refLevels(theta);
  for (const d of D) if (Math.abs(after[d] - before[d]) >= 3) journal.push(`level:${d}:${before[d]}:${after[d]}`);
  const dates = history.filter((s) => s.items.some(attempted)).map((s) => s.date);
  const streak = refStreak(completed ? [...dates, date] : dates);
  const xp = xpEx + (completed ? 20 : 0) + (completed && streak >= 3 ? 15 : 0);
  const sessionsItems = [...history.map((s) => s.items), results];
  const nSessions = sessionsItems.filter((items) => items.some(attempted)).length;
  const all = sessionsItems.flat();
  const ok: Record<BadgeKey, boolean> = {
    first: nSessions >= 1,
    streak3: streak >= 3,
    steady: all.some((r) => !r.stopped && r.exerciseId === "NX-MOT-01" && r.q === 3),
    eagle: all.some((r) => !r.stopped && r.exerciseId === "CG-ATT-01" && r.game?.kind === "gonogo" && r.game.accuracy >= 0.9),
    firefly: all.some((r) => !r.stopped && r.exerciseId === "CG-MEM-01" && r.game?.kind === "sequence" && r.game.maxChain >= 4),
    half: nSessions >= 6,
    effort: all.filter(attempted).length >= 20,
    calm: (counts["NX-REL-01"] ?? 0) >= 5,
  };
  const newBadges = BADGE_ORDER.filter((k) => ok[k] && !model.badges.includes(k));
  return { theta, delta, stop, counts, journal, streak, xp, newBadges };
}

describe("эталон §6.4 / §6.5 (независимая запись формул)", () => {
  it("= applySessionResults на 600 случайных занятиях: theta, delta, паузы, счётчики, журнал, серия, XP, значки", () => {
    const rnd = mulberry32(777);
    const ids = CATALOG.filter((e) => !e.manual).map((e) => e.id);
    const pick = <T,>(xs: readonly T[]): T => xs[Math.floor(rnd() * xs.length)]!;
    const iso = (day: number) => new Date(Date.UTC(2026, 10, 1) + day * 86_400_000).toISOString().slice(0, 10);
    for (let k = 0; k < 600; k++) {
      const model: ChildModel = {
        theta: { MOT: rnd() * 4 - 2, CRS: rnd() * 4 - 2, FIN: rnd() * 4 - 2, ATT: rnd() * 4 - 2, MEM: rnd() * 4 - 2, REG: rnd() * 4 - 2 },
        delta: {},
        stop: {},
        xp: Math.floor(rnd() * 500),
        badges: [],
        counts: {},
      };
      for (const id of ids) {
        if (rnd() < 0.3) model.delta[id] = rnd() * 2 - 1;
        if (rnd() < 0.1) model.stop[id] = { remaining: 1 + Math.floor(rnd() * 2), date: "2026-10-30", reason: "x" };
      }
      model.counts["NX-REL-01"] = Math.floor(rnd() * 6);
      model.badges = BADGE_ORDER.filter(() => rnd() < 0.2);
      const randomItem = (id: string): ItemResult => {
        const u = rnd();
        if (u < 0.12) return { exerciseId: id, q: null, engagement: null, stopped: true, stopReason: "сильная усталость" };
        if (u < 0.22) return { exerciseId: id, q: null, engagement: null, stopped: false };
        const q = Math.floor(rnd() * 4) as Score03;
        if (id === "CG-ATT-01") {
          const correct = 12 + Math.floor(rnd() * 9); // 12–20 верных из 20
          const trials = Array.from({ length: 20 }, (_, t) => ({ target: t < 14, responded: t < 14 ? t < correct - 6 : false, rtMs: 600 }));
          return { exerciseId: id, q, engagement: 4, stopped: false, game: goNoGoMetrics(trials) };
        }
        if (id === "CG-MEM-01") return { exerciseId: id, q, engagement: 4, stopped: false, game: sequenceMetrics(2 + Math.floor(rnd() * 4), 5) };
        return { exerciseId: id, q, engagement: 4, stopped: false };
      };
      const history: History = [];
      let day = 0;
      const nh = Math.floor(rnd() * 9);
      for (let s = 0; s < nh; s++) {
        day += 1 + Math.floor(rnd() * 8);
        history.push({ date: iso(day), items: Array.from({ length: 1 + Math.floor(rnd() * 4) }, () => randomItem(pick(ids))) });
      }
      const date = iso(day + 1 + Math.floor(rnd() * 8));
      const n = Math.floor(rnd() * 6);
      const results: ItemResult[] = [];
      const planned: { exerciseId: string; P: number }[] = [];
      const used = new Set<string>();
      for (let i = 0; i < n; i++) {
        const id = pick(ids);
        if (used.has(id)) continue;
        used.add(id);
        if (rnd() < 0.7) planned.push({ exerciseId: id, P: rnd() });
        results.push(randomItem(id));
      }
      const got = applySessionResults({ model, planned, results, catalog: [...CATALOG], date, history });
      const ref = refApply(model, planned, results, date, history);
      expect(got.newBadges).toEqual(ref.newBadges);
      for (const d of D) expect(got.model.theta[d]).toBeCloseTo(ref.theta[d], 12);
      expect(Object.keys(got.model.delta).sort()).toEqual(Object.keys(ref.delta).sort());
      for (const [id, v] of Object.entries(ref.delta)) expect(got.model.delta[id]).toBeCloseTo(v, 12);
      expect(got.model.stop).toEqual(ref.stop);
      expect(got.model.counts).toEqual(ref.counts);
      expect(got.streak).toBe(ref.streak);
      expect(got.xp.total).toBe(ref.xp);
      expect(got.model.xp).toBe(model.xp + ref.xp);
      const journal = got.journal.map((r) => {
        const p = r.params ?? {};
        if (r.code === "upd.stopped") return `stopped:${String(p.exerciseId)}`;
        if (r.code === "upd.level") return `level:${String(p.domain)}:${String(p.before)}:${String(p.after)}`;
        return `${r.code === "upd.easier" ? "easier" : "harder"}:${String(p.exerciseId)}:${String(p.result)}:${String(p.p)}`;
      });
      expect(journal).toEqual(ref.journal);
    }
  });
});
