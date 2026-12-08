import { describe, expect, it } from "vitest";
import { GAME_THRESHOLDS, goNoGoMetrics, goNoGoSchedule, sequenceMetrics, type GoNoGoTrial } from "../src/index";

function maxFalseRun(seq: boolean[]): number {
  let run = 0;
  let max = 0;
  for (const t of seq) {
    run = t ? 0 : run + 1;
    max = Math.max(max, run);
  }
  return max;
}

describe("«Зоркий глаз»: расписание показов", () => {
  it("20 показов, ровно 14 солнышек, первое — солнышко, не больше 2 облачков подряд (300 сидов)", () => {
    for (let seed = 1; seed <= 300; seed++) {
      const s = goNoGoSchedule(seed);
      expect(s).toHaveLength(20);
      expect(s.filter(Boolean)).toHaveLength(14);
      expect(s[0]).toBe(true);
      expect(maxFalseRun(s)).toBeLessThanOrEqual(2);
    }
  });

  it("детерминировано по сиду и различается между сидами", () => {
    expect(goNoGoSchedule(42)).toEqual(goNoGoSchedule(42));
    const distinct = new Set(Array.from({ length: 50 }, (_, i) => goNoGoSchedule(i + 1).map(Number).join("")));
    expect(distinct.size).toBeGreaterThan(30);
  });

  it("другие длины и доли", () => {
    const s = goNoGoSchedule(7, 10, 0.5);
    expect(s).toHaveLength(10);
    expect(s.filter(Boolean)).toHaveLength(5);
    expect(s[0]).toBe(true);
    expect(maxFalseRun(s)).toBeLessThanOrEqual(2);
    expect(goNoGoSchedule(7, 20, 1)).toEqual(Array(20).fill(true));
    expect(goNoGoSchedule(7, 20, 0)).toEqual(Array(20).fill(false));
    expect(goNoGoSchedule(7, 0)).toEqual([]);
    // облачков больше, чем 2 × солнышек: число солнышек и первое солнышко сохраняются
    const sparse = goNoGoSchedule(7, 10, 0.2);
    expect(sparse.filter(Boolean)).toHaveLength(2);
    expect(sparse[0]).toBe(true);
    expect(maxFalseRun(sparse)).toBeLessThanOrEqual(4);
  });
});

describe("«Зоркий глаз»: метрики", () => {
  const trial = (target: boolean, responded: boolean, rtMs: number | null = null): GoNoGoTrial => ({ target, responded, rtMs });

  it("точность = (попадания + верные пропуски облачков) / показы; время — среднее по попаданиям", () => {
    const rts = [400, 450, 500, 550, 600, 650, 700, 750, 800, 850, 900, 950];
    const trials: GoNoGoTrial[] = [
      ...rts.map((rt) => trial(true, true, rt)), // 12 попаданий
      trial(true, false),
      trial(true, false), // 2 пропуска
      trial(false, true, 300), // 1 лишнее нажатие
      ...Array.from({ length: 5 }, () => trial(false, false)), // 5 верных пропусков
    ];
    const m = goNoGoMetrics(trials);
    expect(m).toEqual({
      kind: "gonogo",
      trials: 20,
      accuracy: 17 / 20,
      hits: 12,
      targets: 14,
      falseAlarms: 1,
      nonTargets: 6,
      meanRtMs: 675, // (400 + … + 950) / 12
      stars: 2,
      q: 2,
    });
  });

  it("пороги звёзд и оценки 0–3", () => {
    const withAccuracy = (correct: number) =>
      goNoGoMetrics(Array.from({ length: 20 }, (_, i) => trial(true, i < correct, i < correct ? 500 : null)));
    expect([withAccuracy(18).stars, withAccuracy(18).q]).toEqual([3, 3]); // 0.90
    expect([withAccuracy(17).stars, withAccuracy(17).q]).toEqual([2, 2]); // 0.85
    expect([withAccuracy(15).stars, withAccuracy(15).q]).toEqual([2, 2]); // 0.75
    expect([withAccuracy(14).stars, withAccuracy(14).q]).toEqual([1, 1]); // 0.70
    expect([withAccuracy(12).stars, withAccuracy(12).q]).toEqual([1, 1]); // 0.60
    expect([withAccuracy(11).stars, withAccuracy(11).q]).toEqual([1, 0]); // 0.55
    expect(GAME_THRESHOLDS.gonogo).toEqual({ q: [0.6, 0.75, 0.9], stars: [0.75, 0.9] });
  });

  it("нет попаданий — время ответа null; пустая игра — нули", () => {
    expect(goNoGoMetrics([trial(true, false), trial(false, false)]).meanRtMs).toBeNull();
    expect(goNoGoMetrics([])).toMatchObject({ trials: 0, accuracy: 0, meanRtMs: null, stars: 1, q: 0 });
  });
});

describe("«Светлячки»: метрики", () => {
  it("звёзды: ≥ 5 → 3, ≥ 4 → 2, иначе 1; оценка: ≥ 3 → 1, ≥ 4 → 2, ≥ 5 → 3", () => {
    expect(sequenceMetrics(6, 7)).toEqual({ kind: "sequence", maxChain: 6, attempts: 7, stars: 3, q: 3 });
    expect(sequenceMetrics(5, 6)).toMatchObject({ stars: 3, q: 3 });
    expect(sequenceMetrics(4, 5)).toMatchObject({ stars: 2, q: 2 });
    expect(sequenceMetrics(3, 4)).toMatchObject({ stars: 1, q: 1 });
    expect(sequenceMetrics(2, 3)).toMatchObject({ stars: 1, q: 0 });
    expect(sequenceMetrics(0, 0)).toMatchObject({ stars: 1, q: 0 });
  });
});
