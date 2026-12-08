import { describe, expect, it } from "vitest";
import {
  applySessionResults,
  BADGES,
  CATALOG,
  goNoGoMetrics,
  LEVEL_NAMES,
  levelForXp,
  sequenceMetrics,
  streakLength,
  XP_RULES,
  type BadgeKey,
  type ChildModel,
  type History,
  type ItemResult,
} from "../src/index";
import { done, modelFromTheta, session, stopped } from "./helpers";

function outcome(results: ItemResult[], history: History = [], model: ChildModel = modelFromTheta(), date = "2026-12-08") {
  return applySessionResults({ model, planned: [], results, catalog: [...CATALOG], date, history });
}

/** Метрики «Зоркого глаза» с заданной точностью из 20 показов (14 целевых, 6 нецелевых). */
function gonogo(correct: number) {
  const misses = Math.max(0, 20 - correct);
  const trials = [
    ...Array.from({ length: 14 }, (_, i) => ({ target: true, responded: i >= misses, rtMs: 600 })),
    ...Array.from({ length: 6 }, () => ({ target: false, responded: false, rtMs: null })),
  ];
  return goNoGoMetrics(trials);
}

describe("XP (§6.5)", () => {
  it("10 за упражнение при q ≥ 1, 5 при q = 0 или стопе, +20 за занятие", () => {
    const out = outcome([done("NX-MOT-01", 3), done("NX-MOT-02", 0), stopped("NX-MOT-03"), done("NX-REL-01", 1)]);
    expect(out.xp).toEqual({ exercises: 10 + 5 + 5 + 10, session: 20, streakBonus: 0, total: 50 });
    expect(out.model.xp).toBe(50);
    expect(XP_RULES).toEqual({ exerciseDone: 10, exerciseTried: 5, session: 20, streakBonus: 15, streakMin: 3, streakGapDays: 5 });
  });

  it("+15, если серия с этим занятием ≥ 3", () => {
    const history = [session("2026-11-28", [done("NX-MOT-01", 2)]), session("2026-12-03", [done("NX-MOT-01", 2)])];
    const out = outcome([done("NX-REL-01", 3)], history, modelFromTheta(), "2026-12-08");
    expect(out.streak).toBe(3);
    expect(out.xp).toEqual({ exercises: 10, session: 20, streakBonus: 15, total: 45 });
    // перерыв 6 дней рвёт серию
    const broken = outcome([done("NX-REL-01", 3)], history, modelFromTheta(), "2026-12-09");
    expect(broken.streak).toBe(1);
    expect(broken.xp.streakBonus).toBe(0);
  });

  it("XP копится в модели, уровень до и после", () => {
    const model = { ...modelFromTheta(), xp: 90 };
    const out = outcome([done("NX-MOT-01", 3)], [], model);
    expect(out.model.xp).toBe(120);
    expect(out.levelBefore).toBe(0);
    expect(out.levelAfter).toBe(1);
  });

  it("занятие без единой попытки не засчитывается", () => {
    const out = outcome([{ exerciseId: "NX-MOT-01", q: null, engagement: null, stopped: false }]);
    expect(out.xp).toEqual({ exercises: 0, session: 0, streakBonus: 0, total: 0 });
    expect(out.newBadges).toEqual([]);
    expect(out.streak).toBe(0);
  });
});

describe("серия занятий", () => {
  it("подряд идущие занятия с перерывом не больше 5 дней, считая от последнего", () => {
    expect(streakLength([])).toBe(0);
    expect(streakLength(["2026-12-01"])).toBe(1);
    expect(streakLength(["2026-11-20", "2026-11-25", "2026-11-30"])).toBe(3); // перерывы ровно 5 дней
    expect(streakLength(["2026-11-19", "2026-11-25", "2026-11-30"])).toBe(2); // 6 дней рвут серию
    expect(streakLength(["2026-11-01", "2026-11-25", "2026-11-27", "2026-11-30"])).toBe(3);
    expect(streakLength(["2026-11-30", "2026-11-25", "2026-11-27"])).toBe(3); // порядок не важен
    expect(streakLength(["2026-11-30", "2026-11-30"])).toBe(2); // два занятия в один день
    expect(streakLength(["2026-11-28T10:00:00+05:00", "2026-12-02T23:30:00Z"])).toBe(2); // полные ISO-строки
    expect(streakLength(["не дата", "2026-12-02"])).toBe(1);
    // переход через месяц и год
    expect(streakLength(["2026-12-29", "2027-01-02"])).toBe(2);
  });
});

describe("уровни (T(k) = 50·k·(k+1))", () => {
  it("пороги и названия", () => {
    expect(LEVEL_NAMES).toEqual(["Путник", "Следопыт", "Разведчик", "Исследователь", "Знаток степи", "Хранитель маршрута", "Мастер пути"]);
    expect(levelForXp(0)).toEqual({ level: 0, name: "Путник", floor: 0, next: 100, progress: 0 });
    expect(levelForXp(50)).toEqual({ level: 0, name: "Путник", floor: 0, next: 100, progress: 0.5 });
    expect(levelForXp(99).level).toBe(0);
    expect(levelForXp(100)).toEqual({ level: 1, name: "Следопыт", floor: 100, next: 300, progress: 0 });
    expect(levelForXp(299).level).toBe(1);
    expect(levelForXp(300).name).toBe("Разведчик");
    expect(levelForXp(600).name).toBe("Исследователь");
    expect(levelForXp(1000).name).toBe("Знаток степи");
    expect(levelForXp(1500).name).toBe("Хранитель маршрута");
    expect(levelForXp(2100)).toEqual({ level: 6, name: "Мастер пути", floor: 2100, next: null, progress: 1 });
    expect(levelForXp(1_000_000).level).toBe(6); // потолок — последний уровень
    expect(levelForXp(-10).level).toBe(0);
  });
});

describe("значки (§6.5)", () => {
  const badgesFor = (results: ItemResult[], history: History = [], model: ChildModel = modelFromTheta()) =>
    outcome(results, history, model).newBadges;

  it("список значков и условия", () => {
    expect(BADGES.map((b) => [b.key, b.name, b.condition])).toEqual([
      ["first", "Первый шаг", "Первое занятие"],
      ["streak3", "Три встречи", "3 занятия без пропусков"],
      ["steady", "Устойчивый", "«Цапля» — самостоятельно (q = 3)"],
      ["eagle", "Зоркий глаз", "Точность 90% в «Зорком глазе»"],
      ["firefly", "Светлячок", "Цепочка из 4 в «Светлячках»"],
      ["half", "Пол-маршрута", "6 занятий"],
      ["effort", "Старание", "20 упражнений попробовано"],
      ["calm", "Спокойствие", "«Воздушный шар» 5 раз"],
    ]);
  });

  it("«Первый шаг» — за первое занятие, один раз", () => {
    const first = outcome([done("NX-MOT-01", 1)]);
    expect(first.newBadges).toEqual(["first"]);
    expect(first.model.badges).toEqual(["first"]);
    const second = outcome([done("NX-MOT-01", 1)], [session("2026-11-01", [done("NX-MOT-01", 1)])], first.model);
    expect(second.newBadges).toEqual([]);
    expect(second.model.badges).toEqual(["first"]);
  });

  it("«Три встречи» — серия из 3 занятий", () => {
    const model: ChildModel = { ...modelFromTheta(), badges: ["first"] };
    const history = [session("2026-11-30", [done("NX-MOT-01", 2)]), session("2026-12-04", [done("NX-MOT-01", 2)])];
    expect(badgesFor([done("NX-MOT-01", 2)], history, model)).toEqual(["streak3"]);
    expect(badgesFor([done("NX-MOT-01", 2)], [history[1]!], model)).toEqual([]);
  });

  it("«Устойчивый» — «Цапля» самостоятельно (q = 3)", () => {
    const model: ChildModel = { ...modelFromTheta(), badges: ["first"] };
    expect(badgesFor([done("NX-MOT-01", 3)], [], model)).toEqual(["steady"]);
    expect(badgesFor([done("NX-MOT-01", 2)], [], model)).toEqual([]);
  });

  it("«Зоркий глаз» — точность ≥ 90% в «Зорком глазе»", () => {
    const model: ChildModel = { ...modelFromTheta(), badges: ["first"] };
    const g90 = gonogo(18);
    expect(g90.accuracy).toBe(0.9);
    expect(badgesFor([{ ...done("CG-ATT-01", g90.q), game: g90 }], [], model)).toEqual(["eagle"]);
    const g85 = gonogo(17);
    expect(badgesFor([{ ...done("CG-ATT-01", g85.q), game: g85 }], [], model)).toEqual([]);
  });

  it("«Светлячок» — цепочка из 4 в «Светлячках»", () => {
    const model: ChildModel = { ...modelFromTheta(), badges: ["first"] };
    const s4 = sequenceMetrics(4, 5);
    expect(badgesFor([{ ...done("CG-MEM-01", s4.q), game: s4 }], [], model)).toEqual(["firefly"]);
    const s3 = sequenceMetrics(3, 4);
    expect(badgesFor([{ ...done("CG-MEM-01", s3.q), game: s3 }], [], model)).toEqual([]);
  });

  it("«Пол-маршрута» — 6 занятий; «Старание» — 20 попыток со стопами", () => {
    const model: ChildModel = { ...modelFromTheta(), badges: ["first", "streak3"] };
    const history = Array.from({ length: 5 }, (_, i) =>
      session(`2026-11-0${i + 1}`, [done("NX-MOT-02", 2), done("NX-CRS-01", 2), stopped("NX-MOT-03")]),
    ); // 15 попыток
    const b = badgesFor([done("NX-MOT-02", 2), done("NX-CRS-01", 1), stopped("NX-FIN-01"), done("CG-MEM-02", 0)], history, model);
    expect(b).toEqual(["half"]); // 19 попыток — «Старания» ещё нет
    const b2 = badgesFor(
      [done("NX-MOT-02", 2), done("NX-CRS-01", 1), stopped("NX-FIN-01"), done("CG-MEM-02", 0), stopped("NX-FIN-02")],
      history,
      model,
    );
    expect(b2).toEqual(["half", "effort"]); // 20 попыток
  });

  it("«Спокойствие» — «Воздушный шар» 5 раз (по счётчику выполнений)", () => {
    const model: ChildModel = { ...modelFromTheta(), badges: ["first"], counts: { "NX-REL-01": 4 } };
    const out = outcome([done("NX-REL-01", 2)], [], model);
    expect(out.newBadges).toEqual(["calm"]);
    expect(out.model.counts["NX-REL-01"]).toBe(5);
    expect(badgesFor([stopped("NX-REL-01")], [], model)).toEqual([]);
  });

  it("новые значки дописываются к старым без повторов, в порядке списка", () => {
    const model: ChildModel = { ...modelFromTheta(), badges: ["calm"] as BadgeKey[], counts: { "NX-REL-01": 9 } };
    const out = outcome([done("NX-MOT-01", 3), done("NX-REL-01", 3)], [], model);
    expect(out.newBadges).toEqual(["first", "steady"]);
    expect(out.model.badges).toEqual(["calm", "first", "steady"]);
  });
});
