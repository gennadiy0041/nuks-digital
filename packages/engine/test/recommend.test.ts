import { describe, expect, it } from "vitest";
import {
  alternativesFor,
  buildPlan,
  CATALOG,
  DEFAULT_SETTINGS,
  DEMO_CHILDREN,
  demoProfile,
  formatReason,
  getExercise,
  historyReason,
  initModel,
  levelsFromAssessment,
  predictP,
  rankCandidates,
  ROLE_ORDER,
  safetyFilter,
  sessionLimitMin,
  sigmoid,
  simulateDemoChild,
  type ChildModel,
  type DomainCode,
  type DomainLevels,
  type Exercise,
  type GoalKey,
  type ItemResult,
  type Plan,
  type PlanInput,
  type SessionRecord,
} from "../src/index";
import { done, ex, freezeDeep, makeInput, makeProfile, makeSettings, modelFromLevels, NOW, session, stopped } from "./helpers";
import { randomInputs } from "./random";

const ids = (plan: Plan) => plan.items.map((i) => i.exerciseId);
const roles = (plan: Plan) => plan.items.map((i) => `${i.role}:${i.exerciseId}`);
const minutes = (plan: Plan) => plan.items.reduce((s, i) => s + ex(i.exerciseId).durationMin, 0);
const candidate = (input: PlanInput, id: string) => {
  const c = rankCandidates(input).find((x) => x.exerciseId === id);
  if (!c) throw new Error(`no candidate ${id}`);
  return c;
};

/**
 * Сценарий A: все уровни 50 (theta = 0), без целей, без истории, настройки по умолчанию.
 * needFit = 0.5 у всех; P зависит только от сложности: diff 2 → σ(1.05) = 0.7408, diffFit = 0.8835;
 * variety = 1 (новое), eng = 0.8 → score = 0.45·0.5 + 0.35·diffFit + 0.10 + 0.08.
 */
const scenarioA = () => makeInput();

const amir = DEMO_CHILDREN[0]!;
const daniyal = DEMO_CHILDREN[2]!;
const amirInput = () =>
  makeInput({ profile: demoProfile(amir), model: initModel(levelsFromAssessment(amir.scores)) });

describe("скоринг кандидатов (§6.2)", () => {
  it("ручной расчёт: theta = 0, diff 2 → P 0.7408, diffFit 0.8835, score 0.7142", () => {
    const c = candidate(scenarioA(), "NX-MOT-02");
    expect(c.P).toBeCloseTo(sigmoid(1.05), 12);
    expect(c.P).toBeCloseTo(0.7407748991821539, 12);
    expect(c.needFit).toBeCloseTo(0.5, 12);
    expect(c.diffFit).toBeCloseTo(1 - (0.7407748991821539 - 0.7) / 0.35, 12);
    expect(c.variety).toBe(1);
    expect(c.varietyKind).toBe("new");
    expect(c.eng).toBe(0.8);
    expect(c.score).toBeCloseTo(0.45 * 0.5 + 0.35 * 0.8835002880509888 + 0.1 * 1 + 0.1 * 0.8, 12);
    expect(c.score).toBeCloseTo(0.714225100817846, 12);
    expect(c.mainDomain).toBe("MOT");
  });

  it("diffFit = max(0, 1 − |P − target| / 0.35): далеко от цели — 0", () => {
    // diff 4 → P = σ(−1.05) = 0.2592: |P − 0.7| = 0.44 > 0.35 → 0
    expect(candidate(scenarioA(), "NX-FIN-03").diffFit).toBe(0);
    // diff 3 → P = 0.5 → 1 − 0.2/0.35 = 0.4286
    expect(candidate(scenarioA(), "NX-MOT-03").diffFit).toBeCloseTo(1 - 0.2 / 0.35, 12);
    // другая цель: target 0.5 → diff 3 попадает точно
    const t5 = makeInput({ settings: makeSettings({ target: 0.5 }) });
    expect(candidate(t5, "NX-MOT-03").diffFit).toBeCloseTo(1, 12);
  });

  it("потребность: (100 − lv)/100, для доменов из целей семьи ×1.25 с потолком 1", () => {
    const weightsNeedOnly = makeSettings({ weights: { need: 1, diff: 0, var: 0, eng: 0 } });
    // FIN 20 → need 0.8; CRS 50 → 0.5. «Колечко»: FIN 0.8, CRS 0.2.
    const noGoal = makeInput({ model: modelFromLevels({ FIN: 20 }), settings: weightsNeedOnly });
    expect(candidate(noGoal, "NX-FIN-02").needFit).toBeCloseTo(0.8 * 0.8 + 0.2 * 0.5, 12);
    expect(candidate(noGoal, "NX-FIN-02").score).toBeCloseTo(0.74, 12);
    // цель «Подготовка руки к письму» (FIN): 0.8 · 1.25 = 1.0
    const withGoal = makeInput({ ...noGoal, profile: makeProfile({ goals: ["hand"] }) });
    expect(candidate(withGoal, "NX-FIN-02").needFit).toBeCloseTo(0.8 * 1 + 0.2 * 0.5, 12);
    // FIN 10 → 0.9 · 1.25 = 1.125 → потолок 1
    const capped = makeInput({ ...withGoal, model: modelFromLevels({ FIN: 10 }) });
    expect(candidate(capped, "NX-FIN-02").needFit).toBeCloseTo(0.8 * 1 + 0.2 * 0.5, 12);
    // цель school (FIN, MEM, ATT): MEM 40 → 0.6 · 1.25 = 0.75; «Что изменилось?»: MEM 0.7, ATT 0.3 (ATT 50 → 0.625)
    const school = makeInput({ model: modelFromLevels({ MEM: 40 }), profile: makeProfile({ goals: ["school"] }), settings: weightsNeedOnly });
    expect(candidate(school, "CG-MEM-02").needFit).toBeCloseTo(0.7 * 0.75 + 0.3 * 0.625, 12);
  });

  it("variety по последнему и предпоследнему занятию", () => {
    const history = [
      session("2026-11-20", [done("NX-FIN-02", 3)]), // старое — не учитывается
      session("2026-11-27", [done("NX-MOT-01", 3), done("NX-MOT-02", 1)]),
      session("2026-12-01", [
        done("NX-MOT-01", 2),
        done("NX-CRS-01", 0),
        done("CG-REG-02", 1),
        done("CG-MEM-02", 3),
        stopped("NX-FIN-01"),
      ]),
    ];
    const input = makeInput({ history });
    const kind = (id: string) => [candidate(input, id).varietyKind, candidate(input, id).variety];
    expect(kind("NX-CRS-01")).toEqual(["repeat", 0.9]); // q = 0
    expect(kind("CG-REG-02")).toEqual(["repeat", 0.9]); // q = 1
    expect(kind("NX-MOT-01")).toEqual(["again", 0.65]); // q = 2
    expect(kind("CG-MEM-02")).toEqual(["mastered", 0.3]); // q = 3
    expect(kind("NX-MOT-02")).toEqual(["maintain", 0.8]); // не было на последнем, было на предпоследнем
    expect(kind("NX-FIN-01")).toEqual(["new", 1]); // на последнем остановлено, раньше не было
    expect(kind("NX-FIN-02")).toEqual(["new", 1]); // было только три занятия назад
    // порядок истории во входных данных не важен — движок сортирует по дате
    const shuffled = makeInput({ history: [history[2]!, history[0]!, history[1]!] });
    expect(candidate(shuffled, "NX-MOT-02").varietyKind).toBe("maintain");
    expect(candidate(shuffled, "NX-MOT-01").varietyKind).toBe("again");
  });

  it("вовлечённость: среднее (1–5) этого упражнения по всей истории / 5, без данных — 0.8", () => {
    const history = [
      session("2026-11-20", [done("NX-MOT-01", 2, 4), done("NX-MOT-02", 2, null)]),
      session("2026-11-27", [done("NX-MOT-01", 3, 2), done("NX-CRS-01", 1, 5)]),
      session("2026-12-01", [done("NX-MOT-01", 3, null)]),
    ];
    const input = makeInput({ history });
    expect(candidate(input, "NX-MOT-01").eng).toBeCloseTo((4 + 2) / 2 / 5, 12);
    expect(candidate(input, "NX-CRS-01").eng).toBeCloseTo(1, 12);
    expect(candidate(input, "NX-MOT-02").eng).toBe(0.8); // только null
    expect(candidate(input, "NX-FIN-02").eng).toBe(0.8); // нет данных
  });

  it("score = w.need·needFit + w.diff·diffFit + w.var·variety + w.eng·eng для всех кандидатов", () => {
    const input = makeInput({
      ...amirInput(),
      settings: makeSettings({ weights: { need: 0.3, diff: 0.2, var: 0.4, eng: 0.1 }, target: 0.6 }),
      history: [session("2026-12-01", [done("CG-MEM-02", 2, 3), done("NX-CRS-01", 3, 5)])],
    });
    for (const c of rankCandidates(input)) {
      const e = ex(c.exerciseId);
      expect(c.P).toBeCloseTo(predictP(input.model, e), 12);
      expect(c.diffFit).toBeCloseTo(Math.max(0, 1 - Math.abs(c.P - 0.6) / 0.35), 12);
      expect(c.score).toBeCloseTo(0.3 * c.needFit + 0.2 * c.diffFit + 0.4 * c.variety + 0.1 * c.eng, 12);
    }
  });

  it("рейтинг по убыванию score, при равенстве — по id", () => {
    const ranked = rankCandidates(scenarioA());
    for (let i = 1; i < ranked.length; i++) expect(ranked[i - 1]!.score).toBeGreaterThanOrEqual(ranked[i]!.score - 1e-12);
    // все упражнения сложности 2 набирают одинаковый score — порядок по id
    expect(ranked.slice(0, 9).map((c) => c.exerciseId)).toEqual([
      "CG-ATT-01",
      "CG-MEM-02",
      "CG-REG-01",
      "NX-CRS-02",
      "NX-FIN-01",
      "NX-FIN-02",
      "NX-MOT-02",
      "NX-MOT-04",
      "NX-MOT-05",
    ]);
    // нулевые веса: все score = 0 → чистый порядок по id
    const zero = rankCandidates(makeInput({ settings: makeSettings({ weights: { need: 0, diff: 0, var: 0, eng: 0 } }) }));
    const zeroIds = zero.map((c) => c.exerciseId);
    expect(zeroIds).toEqual([...zeroIds].sort());
  });

  it("ручной расчёт для Амира (цели attention + school): потребность с повышением ×1.25 и значения кандидатов", () => {
    // уровни 56/44/56/33/56/44; need: MOT .44, CRS .56, FIN .55 (цель), ATT .8375 (цель), MEM .55 (цель), REG .70 (цель)
    const sig = sigmoid;
    const cands = rankCandidates(amirInput());
    const c = (id: string) => cands.find((x) => x.exerciseId === id)!;
    // «Перекрёстное ползание»: θ·w = 0.7·(−0.3) + 0.3·0.3 = −0.12; b = −0.7 → P = σ(0.87)
    const crawl = c("NX-CRS-02");
    expect(crawl.P).toBeCloseTo(sig(0.87), 12);
    expect(crawl.needFit).toBeCloseTo(0.7 * 0.56 + 0.3 * 0.44, 12);
    expect(crawl.diffFit).toBeCloseTo(1 - Math.abs(sig(0.87) - 0.7) / 0.35, 12);
    expect(crawl.score).toBeCloseTo(0.45 * 0.524 + 0.35 * (1 - Math.abs(sig(0.87) - 0.7) / 0.35) + 0.1 * 1 + 0.1 * 0.8, 12);
    // «Зоркий глаз»: θ·w = 0.6·(−0.85) + 0.4·(−0.3) = −0.63 → P = σ(0.105); needFit = 0.6·0.8375 + 0.4·0.7
    expect(c("CG-ATT-01").P).toBeCloseTo(sig(0.105), 12);
    expect(c("CG-ATT-01").needFit).toBeCloseTo(0.7825, 12);
    // «Графический диктант»: P = σ(−1.47) ≈ 0.187 → diffFit = 0 (обрезка max(0, …))
    expect(c("NX-FIN-03").P).toBeCloseTo(sig(-1.47), 12);
    expect(c("NX-FIN-03").diffFit).toBe(0);
    expect(c("NX-FIN-03").needFit).toBeCloseTo(0.4 * 0.55 + 0.4 * 0.8375 + 0.2 * 0.7, 12);
    // без истории: variety 1.0, eng 0.8
    for (const x of cands) expect([x.variety, x.eng]).toEqual([1, 0.8]);
  });

  it("эталон §6.2 (независимая запись формул) = rankCandidates на 400 случайных профилях", () => {
    const D: DomainCode[] = ["MOT", "CRS", "FIN", "ATT", "MEM", "REG"];
    const GOAL_DOMAINS: Record<GoalKey, DomainCode[]> = {
      attention: ["ATT", "REG"],
      school: ["FIN", "MEM", "ATT"],
      coord: ["MOT", "CRS"],
      selfreg: ["REG"],
      hand: ["FIN"],
    };
    const w = (e: Exercise, d: DomainCode) => e.weights[d] ?? 0;
    const level = (theta: number) => Math.min(100, Math.max(0, Math.round(50 + 20 * theta)));
    const refP = (m: ChildModel, e: Exercise) =>
      1 / (1 + Math.exp(-1.5 * (D.reduce((s, d) => s + w(e, d) * m.theta[d], 0) - 0.7 * (e.difficulty - 3) - (m.delta[e.id] ?? 0))));
    const completed = (s: SessionRecord | undefined, id: string): ItemResult | undefined =>
      s?.items.find((r) => r.exerciseId === id && !r.stopped && r.q !== null);
    const refScore = (input: PlanInput, e: Exercise) => {
      const lv = Object.fromEntries(D.map((d) => [d, level(input.model.theta[d])])) as DomainLevels;
      const goal = new Set(input.profile.goals.flatMap((g) => GOAL_DOMAINS[g]));
      const need = (d: DomainCode) => (goal.has(d) ? Math.min(1, ((100 - lv[d]) / 100) * 1.25) : (100 - lv[d]) / 100);
      const P = refP(input.model, e);
      const needFit = D.reduce((s, d) => s + w(e, d) * need(d), 0);
      const diffFit = Math.max(0, 1 - Math.abs(P - input.settings.target) / 0.35);
      const hist = [...input.history].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
      const lr = completed(hist[hist.length - 1], e.id);
      const variety = lr ? (lr.q! <= 1 ? 0.9 : lr.q === 2 ? 0.65 : 0.3) : completed(hist[hist.length - 2], e.id) ? 0.8 : 1.0;
      const engs = hist.flatMap((s) => s.items.filter((r) => r.exerciseId === e.id && typeof r.engagement === "number").map((r) => r.engagement!));
      const eng = engs.length ? engs.reduce((a, b) => a + b, 0) / engs.length / 5 : 0.8;
      const W = input.settings.weights;
      return { P, needFit, diffFit, variety, eng, score: W.need * needFit + W.diff * diffFit + W.var * variety + W.eng * eng };
    };
    for (const { input } of randomInputs(20261208, 400)) {
      const got = rankCandidates(input);
      expect(new Set(got.map((c) => c.exerciseId))).toEqual(new Set(safetyFilter(input).eligible.map((e) => e.id)));
      for (const c of got) {
        const r = refScore(input, ex(c.exerciseId));
        expect(c.P).toBeCloseTo(r.P, 12);
        expect(c.needFit).toBeCloseTo(r.needFit, 12);
        expect(c.diffFit).toBeCloseTo(r.diffFit, 12);
        expect(c.variety).toBe(r.variety);
        expect(c.eng).toBeCloseTo(r.eng, 12);
        expect(c.score).toBeCloseTo(r.score, 12);
      }
      for (let i = 1; i < got.length; i++) expect(got[i - 1]!.score).toBeGreaterThanOrEqual(got[i]!.score - 1e-12);
    }
  });

  it("приоритеты — 2 домена с самым низким уровнем (равенство — по порядку доменов); avg округлён", () => {
    const plan = buildPlan(makeInput({ model: modelFromLevels({ MOT: 60, CRS: 40, FIN: 40, ATT: 30, MEM: 50, REG: 30 }) }));
    expect(plan.priorities).toEqual(["ATT", "REG"]);
    expect(plan.avg).toBe(42); // 250 / 6 = 41.67
    expect(buildPlan(scenarioA()).priorities).toEqual(["MOT", "CRS"]);
    expect(buildPlan(amirInput()).priorities).toEqual(["ATT", "CRS"]); // CRS 44 = REG 44 → CRS раньше
    expect(buildPlan(amirInput()).avg).toBe(48); // 289 / 6 = 48.17
  });
});

describe("сборка занятия (§6.2)", () => {
  it("сценарий A: разминка → основной блок → игра → завершение, ручная сверка", () => {
    const plan = buildPlan(scenarioA());
    expect(roles(plan)).toEqual([
      "warmup:CG-REG-01", // лучший move со сложностью ≤ 2 и не высокой интенсивностью
      "main:NX-MOT-02", // приоритет MOT
      "main:NX-CRS-02", // приоритет CRS
      "main:CG-MEM-02", // добор по score
      "game:CG-ATT-01", // одна игра (покрывает ATT)
      "finish:NX-REL-01",
    ]);
    expect(plan.totalMin).toBe(21);
    expect(plan.limitMin).toBe(25);
    expect(plan.notes).toEqual([]);
  });

  it("план первого занятия Амира, собранный вручную по §6.2", () => {
    const plan = buildPlan(amirInput());
    // приоритеты: ATT 33, затем CRS 44 / REG 44 (равенство — порядок доменов); avg = 289/6 → 48
    expect(plan.priorities).toEqual(["ATT", "CRS"]);
    expect(plan.avg).toBe(48);
    expect(roles(plan)).toEqual([
      "warmup:NX-CRS-02", // лучший move, diff ≤ 2, не high: 0.761 > «Съедобное» 0.751
      "main:NX-CRS-01", // CRS — приоритет, не покрыт; ATT покрыт игрой
      "main:CG-MEM-02", // добор: 0.789
      "main:CG-REG-01", // добор: 0.751
      "game:CG-ATT-01", // 0.708 > «Светлячки» 0.630
      "finish:NX-REL-01",
    ]);
    expect(plan.totalMin).toBe(4 + 3 + 4 + 4 + 3 + 2);
    expect(plan.limitMin).toBe(25);
  });

  it("разминка: только move, сложность ≤ 2, не высокая интенсивность; нет такой — шаг пропускается", () => {
    const hard: Exercise[] = CATALOG.map((e) => (e.slot === "move" && e.intensity !== "high" ? { ...e, difficulty: 3 } : e));
    const plan = buildPlan(makeInput({ catalog: hard }));
    expect(plan.items.find((i) => i.role === "warmup")).toBeUndefined();
    expect(plan.items.map((i) => i.role)).toEqual(["main", "main", "main", "game", "finish"]);
    // лучший move — высокой интенсивности: разминкой не становится
    const model = modelFromLevels({ MOT: 0, REG: 0 });
    const easyHigh = CATALOG.map((e) => (e.id === "NX-MOT-03" ? { ...e, difficulty: 1 } : e));
    const p2 = buildPlan(makeInput({ catalog: easyHigh, model }));
    const warm = p2.items.find((i) => i.role === "warmup")!;
    expect(ex(warm.exerciseId).intensity).not.toBe("high");
    expect(ex(warm.exerciseId).difficulty).toBeLessThanOrEqual(2);
    expect(ex(warm.exerciseId).slot).toBe("move");
  });

  it("одна игра; нет доступных игр — шаг пропускается", () => {
    expect(buildPlan(scenarioA()).items.filter((i) => i.role === "game")).toHaveLength(1);
    const noGames = buildPlan(makeInput({ profile: makeProfile({ blocked: ["CG-ATT-01", "CG-MEM-01"] }) }));
    expect(noGames.items.filter((i) => i.role === "game")).toHaveLength(0);
    const noFinish = buildPlan(makeInput({ profile: makeProfile({ blocked: ["NX-REL-01"] }) }));
    expect(noFinish.items.map((i) => i.role)).not.toContain("finish");
  });

  it("приоритетные домены покрываются: игра покрывает свой домен, остальные — основным блоком", () => {
    // Амир: приоритеты ATT и CRS; игра «Зоркий глаз» (ATT) → в основном блоке есть упражнение с основным доменом CRS
    const plan = buildPlan(amirInput());
    const game = plan.items.find((i) => i.role === "game")!;
    expect(game.exerciseId).toBe("CG-ATT-01");
    const mainCands = plan.items.filter((i) => i.role === "main").map((i) => plan.candidates.find((c) => c.exerciseId === i.exerciseId)!);
    expect(mainCands.map((c) => c.mainDomain)).toContain("CRS");
    expect(mainCands[0]!.mainDomain).toBe("CRS"); // выбран первым — ради приоритета
    // без игр: в основном блоке есть и ATT, и CRS, в порядке приоритетов
    const noGames = buildPlan({ ...amirInput(), profile: { ...demoProfile(amir), blocked: ["CG-ATT-01", "CG-MEM-01"] } });
    const doms = noGames.items
      .filter((i) => i.role === "main")
      .map((i) => noGames.candidates.find((c) => c.exerciseId === i.exerciseId)!.mainDomain);
    expect(doms.slice(0, 2)).toEqual(["ATT", "CRS"]);
  });

  it("не больше одного упражнения высокой интенсивности; пропуск записывается в заметки", () => {
    const hiA = { ...ex("NX-MOT-03"), id: "HI-A", weights: { MOT: 1 }, difficulty: 2 };
    const hiB = { ...ex("NX-MOT-03"), id: "HI-B", weights: { CRS: 1 }, difficulty: 2 };
    const input = makeInput({ catalog: [...CATALOG, hiA, hiB] });
    const plan = buildPlan(input);
    expect(roles(plan)).toEqual([
      "warmup:CG-REG-01",
      "main:HI-A",
      "main:NX-CRS-02", // HI-B был бы лучшим для CRS, но второе интенсивное нельзя
      "main:CG-MEM-02",
      "game:CG-ATT-01",
      "finish:NX-REL-01",
    ]);
    expect(plan.notes).toEqual([{ code: "asm.highIntensityLimit", params: { exerciseId: "HI-B" } }]);
    const high = plan.items.filter((i) => [hiA, hiB, ...CATALOG].find((e) => e.id === i.exerciseId)?.intensity === "high");
    expect(high).toHaveLength(1);
  });

  it("заметка «в плане уже есть упражнение высокой интенсивности» снимается, если лимит времени убрал это упражнение", () => {
    const hiA = { ...ex("NX-MOT-03"), id: "HI-A", weights: { MOT: 1 }, difficulty: 2 };
    const hiB = { ...ex("NX-MOT-03"), id: "HI-B", weights: { CRS: 1 }, difficulty: 2 };
    const catalog = [...CATALOG, hiA, hiB];
    const plan = buildPlan(makeInput({ catalog, settings: makeSettings({ sessionMin: 16 }) }));
    // HI-A был выбран (и из-за него отклонён HI-B), затем убран по времени — интенсивных в плане нет
    expect(roles(plan)).toEqual(["warmup:CG-REG-01", "main:CG-MEM-02", "game:CG-ATT-01", "finish:NX-REL-01"]);
    expect(plan.items.some((i) => catalog.find((e) => e.id === i.exerciseId)?.intensity === "high")).toBe(false);
    expect(plan.notes).toEqual([
      { code: "asm.timeTrim", params: { exerciseId: "NX-CRS-02", limit: 16 } },
      { code: "asm.timeTrim", params: { exerciseId: "HI-A", limit: 16 } },
    ]);
  });

  it("лимит времени: убираются упражнения основного блока с наименьшим score, пока в блоке больше одного", () => {
    const plan = buildPlan(makeInput({ settings: makeSettings({ sessionMin: 15 }) }));
    // 21 мин > 15: уходят NX-MOT-02 и NX-CRS-02 (тот же score, что у CG-MEM-02, но ниже по id-порядку)
    expect(roles(plan)).toEqual(["warmup:CG-REG-01", "main:CG-MEM-02", "game:CG-ATT-01", "finish:NX-REL-01"]);
    expect(plan.totalMin).toBe(13);
    expect(plan.notes).toEqual([
      { code: "asm.timeTrim", params: { exerciseId: "NX-MOT-02", limit: 15 } },
      { code: "asm.timeTrim", params: { exerciseId: "NX-CRS-02", limit: 15 } },
    ]);
    // разные score: удаляются именно самые слабые
    const input = makeInput({ ...amirInput(), settings: makeSettings({ sessionMin: 16 }) });
    const full = buildPlan({ ...input, settings: makeSettings({ sessionMin: 60 }) });
    const trimmed = buildPlan(input);
    const removed = full.items.filter((i) => !ids(trimmed).includes(i.exerciseId));
    const keptMain = trimmed.items.filter((i) => i.role === "main");
    expect(removed.length).toBeGreaterThan(0);
    for (const r of removed) {
      expect(r.role).toBe("main");
      for (const k of keptMain) expect(r.score).toBeLessThanOrEqual(k.score);
    }
    expect(trimmed.totalMin <= 16 || keptMain.length === 1).toBe(true);
  });

  it("в основном блоке остаётся хотя бы одно упражнение, даже если лимит не выдержать", () => {
    const plan = buildPlan(makeInput({ settings: makeSettings({ sessionMin: 5 }) }));
    expect(plan.items.filter((i) => i.role === "main")).toHaveLength(1);
    expect(plan.totalMin).toBeGreaterThan(5);
    expect(plan.totalMin).toBe(minutes(plan));
  });

  it("быстрая утомляемость: не дольше 20 минут, даже если настройка длиннее", () => {
    const plan = buildPlan(makeInput({ profile: makeProfile({ constraints: ["fatigue"] }), settings: makeSettings({ sessionMin: 40 }) }));
    expect(plan.limitMin).toBe(20);
    expect(plan.totalMin).toBeLessThanOrEqual(20);
    expect(plan.notes).toEqual([{ code: "asm.timeTrim", params: { exerciseId: "NX-MOT-02", limit: 20 } }]);
    expect(buildPlan(makeInput({ settings: makeSettings({ sessionMin: 40 }) })).limitMin).toBe(40);
  });

  it("быстрая утомляемость — потолок, а не замена настройки: более короткое занятие специалиста сохраняется", () => {
    // «Занятие не дольше 20 минут» (§2, ограничение fatigue): при настройке 15 минут ребёнок с утомляемостью
    // не должен получать занятие длиннее, чем дети без ограничения.
    const fatigue = makeProfile({ constraints: ["fatigue"] });
    for (const sessionMin of [5, 15, 19, 20]) {
      const input = makeInput({ profile: fatigue, settings: makeSettings({ sessionMin }) });
      const plan = buildPlan(input);
      expect(plan.limitMin, `sessionMin ${sessionMin}`).toBe(sessionMin);
      expect(plan.stages.plan.limit).toBe(sessionMin);
      expect(sessionLimitMin(input)).toBe(sessionMin);
      const mainCount = plan.items.filter((i) => i.role === "main").length;
      expect(plan.totalMin <= sessionMin || mainCount === 1, `sessionMin ${sessionMin}: ${plan.totalMin} мин`).toBe(true);
      // замена тоже держит более короткий лимит
      plan.items.forEach((item, idx) => {
        for (const alt of alternativesFor(plan, idx, input, 20)) {
          const after = plan.totalMin - ex(item.exerciseId).durationMin + ex(alt.exerciseId).durationMin;
          expect(after <= sessionMin || after <= plan.totalMin, `${item.exerciseId} → ${alt.exerciseId}`).toBe(true);
        }
      });
    }
    // тот же лимит, что у ребёнка без ограничения при 15 минутах
    expect(buildPlan(makeInput({ settings: makeSettings({ sessionMin: 15 }) })).limitMin).toBe(15);
  });

  it("порядок ролей и отсутствие дублей", () => {
    for (const input of [scenarioA(), amirInput(), makeInput({ profile: makeProfile({ constraints: ["fatigue", "sound"] }) })]) {
      const plan = buildPlan(input);
      const order = plan.items.map((i) => ROLE_ORDER.indexOf(i.role));
      expect(order).toEqual([...order].sort((a, b) => a - b));
      expect(new Set(ids(plan)).size).toBe(plan.items.length);
      expect(plan.items.filter((i) => i.role === "main").length).toBeLessThanOrEqual(3);
      expect(plan.totalMin).toBe(minutes(plan));
    }
  });

  it("этапы плана (5 стадий)", () => {
    const history = [
      session("2026-11-27", [done("NX-MOT-01", 2), done("CG-ATT-01", 3)]),
      session("2026-12-01", [done("NX-MOT-01", 3), stopped("NX-CRS-01"), done("NX-REL-01", 3)]),
    ];
    const plan = buildPlan(makeInput({ history, assessmentsCount: 2 }));
    expect(plan.stages.data).toEqual({ assessments: 2, sessions: 2, results: 5 });
    expect(plan.stages.safety.total).toBe(20);
    expect(plan.stages.needs.priorities).toEqual(plan.priorities);
    expect(plan.stages.needs.levels).toEqual(plan.levels);
    expect(plan.stages.difficulty).toEqual({ target: 0.7 });
    expect(plan.stages.plan).toEqual({ count: plan.items.length, minutes: plan.totalMin, limit: 25 });
    expect(plan.candidates).toEqual(rankCandidates(makeInput({ history, assessmentsCount: 2 })));
  });

  it("не мутирует входные данные и детерминирован", () => {
    const input = freezeDeep(amirInput());
    const a = buildPlan(input);
    const b = buildPlan(input);
    expect(a).toEqual(b);
    expect(() => alternativesFor(a, 1, input)).not.toThrow();
  });
});

describe("объяснения (§6.3)", () => {
  it("у каждого пункта: домен, сложность, история; роль — кроме основного блока", () => {
    const plan = buildPlan(amirInput());
    for (const item of plan.items) {
      const codes = item.reasons.map((r) => r.code);
      expect(codes[0]).toBe("why.domain");
      expect(codes).toContain("why.difficulty");
      expect(codes).toContain("why.history");
      if (item.role === "main") expect(codes).not.toContain("why.role");
      else expect(item.reasons).toContainEqual({ code: "why.role", params: { role: item.role } });
    }
  });

  it("приоритетный домен помечен, второй домен с весом ≥ 0.3 добавляется, если он приоритет", () => {
    const plan = buildPlan(amirInput());
    const memo = plan.items.find((i) => i.exerciseId === "CG-MEM-02")!; // MEM 0.7, ATT 0.3
    expect(memo.reasons.filter((r) => r.code === "why.domain")).toEqual([
      { code: "why.domain", params: { domain: "MEM", level: 56 } },
      { code: "why.domain", params: { domain: "ATT", level: 33, priority: true, avg: 48 } },
    ]);
    const cross = plan.items.find((i) => i.exerciseId === "NX-CRS-01")!; // CRS 0.8, MOT 0.2
    expect(cross.reasons.filter((r) => r.code === "why.domain")).toEqual([
      { code: "why.domain", params: { domain: "CRS", level: 44, priority: true, avg: 48 } },
    ]);
  });

  it("цели семьи и сложность (зоны in / easier / harder)", () => {
    const plan = buildPlan(amirInput());
    const reasonsOf = (id: string) => plan.items.find((i) => i.exerciseId === id)!.reasons;
    expect(reasonsOf("CG-ATT-01").filter((r) => r.code === "why.goal")).toEqual([
      { code: "why.goal", params: { goal: "attention" } },
      { code: "why.goal", params: { goal: "school" } },
    ]);
    expect(reasonsOf("NX-CRS-01").some((r) => r.code === "why.goal")).toBe(false); // CRS/MOT не в целях
    expect(reasonsOf("NX-CRS-02")).toContainEqual({ code: "why.difficulty", params: { diff: 2, p: 70, zone: "in", lo: 60, hi: 80 } });
    expect(reasonsOf("NX-CRS-01")).toContainEqual({ code: "why.difficulty", params: { diff: 1, p: 86, zone: "easier", lo: 60, hi: 80 } });
    expect(reasonsOf("CG-ATT-01")).toContainEqual({ code: "why.difficulty", params: { diff: 2, p: 53, zone: "harder", lo: 60, hi: 80 } });
  });

  it("«без вестибулярной нагрузки» — у каждого упражнения без нагрузки при ограничении, в любом слоте (§6.3)", () => {
    // §6.3: «(если ограничение есть, а упражнение без нагрузки)» — без условия на слот
    const plan = buildPlan(amirInput());
    const slots = new Set(plan.items.map((i) => ex(i.exerciseId).slot));
    expect([...slots].sort()).toEqual(["finish", "game", "move", "table"]);
    for (const item of plan.items) {
      expect(ex(item.exerciseId).vestibular).toBe(false);
      expect(item.reasons, item.exerciseId).toContainEqual({ code: "why.vestibularSafe" });
    }
    // план демо-ребёнка Амира (ограничение vestibular) на дату NOW
    const sim = simulateDemoChild(amir, NOW);
    for (const item of sim.nextPlan.items) expect(item.reasons, item.exerciseId).toContainEqual({ code: "why.vestibularSafe" });
    // без ограничения объяснения нет
    expect(buildPlan(scenarioA()).items.some((i) => i.reasons.some((r) => r.code === "why.vestibularSafe"))).toBe(false);
  });

  it("адаптация к звукам копируется в пункт плана и в объяснение", () => {
    const plan = buildPlan(makeInput({ profile: demoProfile(daniyal), model: initModel(levelsFromAssessment(daniyal.scores)) }));
    const soundItems = plan.items.filter((i) => getExercise(i.exerciseId)?.sound);
    expect(soundItems.length).toBeGreaterThan(0);
    for (const item of soundItems) {
      expect(item.adaptations).toEqual([{ code: "adapt.sound" }]);
      expect(item.reasons).toContainEqual({ code: "adapt.sound" });
    }
    for (const item of plan.items.filter((i) => !getExercise(i.exerciseId)?.sound)) expect(item.adaptations).toEqual([]);
  });

  it("история в объяснении совпадает с variety кандидата", () => {
    const history = [session("2026-12-01", [done("CG-REG-01", 3), done("NX-MOT-02", 1)])];
    const plan = buildPlan(makeInput({ history }));
    for (const item of plan.items) {
      const c = plan.candidates.find((x) => x.exerciseId === item.exerciseId)!;
      expect(item.reasons).toContainEqual({ code: "why.history", params: { kind: c.varietyKind } });
    }
  });

  it("история: упражнение после паузы стоп-сигнала объясняется стоп-сигналом, а не «новое упражнение»", () => {
    // Стоп 1 декабря; пауза (2 занятия) истекла, записи в модели уже нет; на двух последних занятиях упражнения не было.
    const history = [
      session("2026-11-27", [done("NX-MOT-02", 2)]),
      session("2026-12-01", [stopped("NX-MOT-02", "жалоба на усталость в ногах")]),
      session("2026-12-03", [done("CG-REG-02", 2)]),
      session("2026-12-05", [done("NX-FIN-02", 2)]),
    ];
    const input = makeInput({ history });
    const c = candidate(input, "NX-MOT-02");
    // скоринг §6.2 не меняется: на двух последних занятиях упражнения не было → variety 1.0
    expect(c.varietyKind).toBe("new");
    expect(c.variety).toBe(1);
    const reason = { code: "why.history", params: { kind: "new", stopDate: "2026-12-01", stopReason: "жалоба на усталость в ногах" } };
    expect(historyReason("NX-MOT-02", "new", history)).toEqual(reason);
    expect(formatReason(reason)).toBe("возвращаем после паузы: стоп-сигнал на занятии 1 декабря 2026 (жалоба на усталость в ногах)");
    // в собранном плане — то же объяснение
    const item = buildPlan(input).items.find((i) => i.exerciseId === "NX-MOT-02");
    expect(item, "NX-MOT-02 в плане").toBeDefined();
    expect(item!.reasons).toContainEqual(reason);
    expect(item!.reasons).not.toContainEqual({ code: "why.history", params: { kind: "new" } });
  });

  it("история: «новое упражнение» — только если его ещё не выполняли", () => {
    const history = [
      session("2026-11-24", [done("NX-FIN-02", 3)]),
      session("2026-11-27", [done("CG-REG-01", 2)]),
      session("2026-12-01", [done("CG-MEM-02", 2), { exerciseId: "NX-FIN-01", q: null, engagement: null, stopped: false }]),
    ];
    // выполнялось раньше двух последних занятий
    expect(historyReason("NX-FIN-02", "new", history)).toEqual({ code: "why.history", params: { kind: "new", seen: true } });
    expect(formatReason(historyReason("NX-FIN-02", "new", history))).toBe("не было на двух последних занятиях — разнообразие нагрузки");
    // стояло в плане, но не выполнялось — по-прежнему новое; совсем не было — новое
    expect(historyReason("NX-FIN-01", "new", history)).toEqual({ code: "why.history", params: { kind: "new" } });
    expect(historyReason("NX-MOT-04", "new", history)).toEqual({ code: "why.history", params: { kind: "new" } });
    expect(formatReason(historyReason("NX-MOT-04", "new", history))).toBe("новое упражнение — разнообразие нагрузки");
    // выполнено после стопа — это уже не «возврат после паузы»
    const later = [...history, session("2026-12-03", [stopped("NX-FIN-02")]), session("2026-12-05", [done("NX-FIN-02", 2)])];
    expect(historyReason("NX-FIN-02", "again", later)).toEqual({ code: "why.history", params: { kind: "again" } });
    expect(historyReason("NX-FIN-02", "again", [...later].reverse())).toEqual({ code: "why.history", params: { kind: "again" } });
    // специалист снял паузу раньше: последнее появление — стоп, хотя на предпоследнем занятии упражнение было
    const released = [session("2026-12-01", [done("NX-FIN-02", 3)]), session("2026-12-03", [stopped("NX-FIN-02", "риск падения")])];
    expect(historyReason("NX-FIN-02", "maintain", released)).toEqual({
      code: "why.history",
      params: { kind: "maintain", stopDate: "2026-12-03", stopReason: "риск падения" },
    });
  });
});

describe("альтернативы для замены (alternativesFor)", () => {
  it("того же типа, не из плана, по убыванию score, по умолчанию до 4", () => {
    const input = scenarioA();
    const plan = buildPlan(input);
    const alt = (i: number, limit?: number) => alternativesFor(plan, i, input, limit).map((c) => c.exerciseId);
    expect(alt(0)).toEqual(["NX-MOT-04", "NX-MOT-05", "CG-REG-02", "NX-CRS-01"]); // разминка: move, diff ≤ 2, не high
    expect(alt(1)).toEqual(["NX-FIN-01", "NX-FIN-02", "NX-MOT-04", "NX-MOT-05"]); // основной блок: move/table
    expect(alt(4)).toEqual(["CG-MEM-01"]); // игра
    expect(alt(5)).toEqual([]); // завершение: других нет
    expect(alt(1, 2)).toEqual(["NX-FIN-01", "NX-FIN-02"]);
    expect(alt(99)).toEqual([]);
    expect(alt(-1)).toEqual([]);
  });

  it("только допущенные фильтрами безопасности", () => {
    const input = makeInput({ profile: makeProfile({ constraints: ["vestibular"], blocked: ["NX-FIN-01"] }) });
    const plan = buildPlan(input);
    const mainIdx = plan.items.findIndex((i) => i.role === "main");
    const alts = alternativesFor(plan, mainIdx, input, 20).map((c) => c.exerciseId);
    expect(alts).not.toContain("NX-MOT-04");
    expect(alts).not.toContain("NX-FIN-01");
    expect(alts).not.toContain("CS-000");
  });

  it("не создаёт второе упражнение высокой интенсивности", () => {
    const hiA = { ...ex("NX-MOT-03"), id: "HI-A", weights: { MOT: 1 }, difficulty: 2 };
    const hiB = { ...ex("NX-MOT-03"), id: "HI-B", weights: { CRS: 1 }, difficulty: 2 };
    const input = makeInput({ catalog: [...CATALOG, hiA, hiB] });
    const plan = buildPlan(input);
    const hiIdx = plan.items.findIndex((i) => i.exerciseId === "HI-A");
    const otherMain = plan.items.findIndex((i) => i.role === "main" && i.exerciseId !== "HI-A");
    // замена самого интенсивного упражнения другим интенсивным допустима
    expect(alternativesFor(plan, hiIdx, input)[0]?.exerciseId).toBe("HI-B");
    // а замена другого пункта — нет
    const alts = alternativesFor(plan, otherMain, input, 20).map((c) => c.exerciseId);
    expect(alts).not.toContain("HI-B");
    expect(alts).not.toContain("NX-MOT-03");
  });

  it("быстрая утомляемость (Алина): замена не выводит занятие за 20 минут", () => {
    const alina = DEMO_CHILDREN[1]!;
    const sim = simulateDemoChild(alina, NOW);
    const plan = sim.nextPlan;
    const input: PlanInput = {
      catalog: [...CATALOG],
      profile: demoProfile(alina),
      model: sim.model,
      history: sim.sessions.map((s) => ({ date: s.date, items: s.results })),
      settings: DEFAULT_SETTINGS,
      assessmentsCount: 1,
      now: NOW,
    };
    expect([plan.totalMin, plan.limitMin]).toEqual([19, 20]);
    const swaps: string[] = [];
    plan.items.forEach((item, idx) => {
      for (const a of alternativesFor(plan, idx, input)) {
        const total = plan.totalMin - ex(item.exerciseId).durationMin + ex(a.exerciseId).durationMin;
        expect(total, `${item.exerciseId} → ${a.exerciseId}`).toBeLessThanOrEqual(20);
        swaps.push(`${item.exerciseId}→${a.exerciseId}`);
      }
    });
    // 4-минутное «Что изменилось?» можно заменить 5-минутным (ровно 20), а 3-минутное «Кулак — ребро — ладонь» — нет (21)
    expect(swaps).toContain("CG-MEM-02→NX-CRS-04");
    const finIdx = plan.items.findIndex((i) => i.exerciseId === "NX-FIN-01");
    const finAlts = alternativesFor(plan, finIdx, input, 20).map((c) => c.exerciseId);
    expect(finAlts).not.toContain("NX-CRS-04");
    expect(finAlts).not.toContain("CG-ATT-02");
    expect(finAlts.length).toBeGreaterThan(0);
    // без ограничения fatigue (лимит 25) те же замены допустимы
    const relaxed = { ...input, profile: { ...input.profile, constraints: [] } };
    expect(alternativesFor(plan, finIdx, relaxed, 20).map((c) => c.exerciseId)).toContain("NX-CRS-04");
  });

  it("занятие уже длиннее лимита (один пункт основного блока): замена его не удлиняет", () => {
    const input = makeInput({ model: modelFromLevels({ CRS: 20, FIN: 20 }), settings: makeSettings({ sessionMin: 5 }) });
    const plan = buildPlan(input);
    expect(plan.totalMin).toBeGreaterThan(plan.limitMin);
    expect(plan.items.filter((i) => i.role === "main")).toHaveLength(1);
    const warm = plan.items.findIndex((i) => i.role === "warmup");
    expect(plan.items[warm]?.exerciseId).toBe("NX-CRS-01"); // 3 мин
    const alts = alternativesFor(plan, warm, input).map((c) => c.exerciseId);
    expect(alts).toEqual(["NX-MOT-04", "CG-REG-02", "NX-MOT-01"]); // только 3-минутные
    for (const id of alts) expect(ex(id).durationMin).toBeLessThanOrEqual(3);
    // при большом лимите лучшие — 4-минутные
    const wide = { ...input, settings: makeSettings({ sessionMin: 60 }) };
    expect(alternativesFor(plan, warm, wide).map((c) => c.exerciseId)).toEqual(["CG-REG-01", "NX-MOT-02", "NX-MOT-05", "NX-MOT-04"]);
  });

  it("повтор id в каталоге: везде действует первая запись (как в фильтре безопасности)", () => {
    const hiHigh: Exercise = { ...ex("NX-MOT-03"), id: "HI-A", weights: { MOT: 1 }, difficulty: 2 }; // высокая интенсивность
    const hiLow: Exercise = { ...hiHigh, intensity: "low" }; // тот же id, низкая
    const input = makeInput({ catalog: [hiHigh, ...CATALOG, hiLow] });
    const res = safetyFilter(input);
    expect(res.eligible.filter((e) => e.id === "HI-A")).toEqual([hiHigh]);
    const plan = buildPlan(input);
    expect(ids(plan)).toContain("HI-A");
    expect(plan.stages.safety.total).toBe(res.eligible.length + res.excluded.length);
    expect(plan.stages.safety.total).toBe(CATALOG.length + 1);
    // в плане уже есть HI-A (высокая интенсивность по первой записи) — второе интенсивное не предлагается
    const otherMain = plan.items.findIndex((i) => i.role === "main" && i.exerciseId !== "HI-A");
    expect(alternativesFor(plan, otherMain, input, 20).map((c) => c.exerciseId)).not.toContain("NX-MOT-03");
  });
});
