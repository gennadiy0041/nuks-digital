import { deepFreeze } from "./content/freeze";
import { translatedBadge, translatedLevelName } from "./content/labels";
import type { BadgeKey, History, ItemResult, Lang, SessionRecord, XpLevel } from "./types";

/** §6.5 */
export const XP_RULES = { exerciseDone: 10, exerciseTried: 5, session: 20, streakBonus: 15, streakMin: 3, streakGapDays: 5 } as const;
export const LEVEL_NAMES: readonly string[] = ["Путник", "Следопыт", "Разведчик", "Исследователь", "Знаток степи", "Хранитель маршрута", "Мастер пути"];

/** §6.5: значки (названия и условия дословно из таблицы). */
export const BADGES: readonly { key: BadgeKey; name: string; condition: string }[] = deepFreeze<
  { key: BadgeKey; name: string; condition: string }[]
>([
  { key: "first", name: "Первый шаг", condition: "Первое занятие" },
  { key: "streak3", name: "Три встречи", condition: "3 занятия без пропусков" },
  { key: "steady", name: "Устойчивый", condition: "«Цапля» — самостоятельно (q = 3)" },
  { key: "eagle", name: "Зоркий глаз", condition: "Точность 90% в «Зорком глазе»" },
  { key: "firefly", name: "Светлячок", condition: "Цепочка из 4 в «Светлячках»" },
  { key: "half", name: "Пол-маршрута", condition: "6 занятий" },
  { key: "effort", name: "Старание", condition: "20 упражнений попробовано" },
  { key: "calm", name: "Спокойствие", condition: "«Воздушный шар» 5 раз" },
]);

/** Название уровня на языке интерфейса (kk/en — черновой перевод; незнакомый уровень — русское или пусто). */
export function levelName(level: number, lang: Lang = "ru"): string {
  if (lang === "kk" || lang === "en") return translatedLevelName(level, lang) ?? LEVEL_NAMES[level] ?? "";
  return LEVEL_NAMES[level] ?? "";
}

/** Название и условие значка на языке интерфейса. */
export function badgeText(key: BadgeKey, lang: Lang = "ru"): { name: string; condition: string } {
  const ru = BADGES.find((b) => b.key === key);
  const base = { name: ru?.name ?? key, condition: ru?.condition ?? "" };
  if (lang === "kk" || lang === "en") return translatedBadge(key, lang) ?? base;
  return base;
}

/** Числовые условия значков (§6.5). */
export const BADGE_RULES = Object.freeze({
  streak3: { streak: 3 },
  steady: { exerciseId: "NX-MOT-01", q: 3 },
  eagle: { exerciseId: "CG-ATT-01", accuracy: 0.9 },
  firefly: { exerciseId: "CG-MEM-01", chain: 4 },
  half: { sessions: 6 },
  effort: { attempts: 20 },
  calm: { exerciseId: "NX-REL-01", times: 5 },
} as const);

/** Порог уровня T(k) = 50·k·(k+1): 0, 100, 300, 600, 1000, 1500, 2100. */
export function xpThreshold(k: number): number {
  return 50 * k * (k + 1);
}

/** Пороги T(k) = 50·k·(k+1). */
export function levelForXp(xp: number): XpLevel {
  const x = Number.isFinite(xp) ? Math.max(0, xp) : 0;
  const maxLevel = LEVEL_NAMES.length - 1;
  let k = 0;
  while (k < maxLevel && xpThreshold(k + 1) <= x) k += 1;
  const floor = xpThreshold(k);
  const next = k < maxLevel ? xpThreshold(k + 1) : null;
  const progress = next === null ? 1 : Math.min(1, Math.max(0, (x - floor) / (next - floor)));
  return { level: k, name: LEVEL_NAMES[k] ?? "", floor, next, progress };
}

/** День по календарю из ISO-строки (берётся дата YYYY-MM-DD, время и пояс игнорируются). NaN, если не дата. */
export function dayNumber(iso: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) return Number.NaN;
  return Math.round(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) / 86_400_000);
}

/** Длина текущей серии: подряд идущие занятия с перерывом не больше 5 дней (даты в любом порядке). */
export function streakLength(dates: string[]): number {
  const days = dates
    .map(dayNumber)
    .filter((d) => Number.isFinite(d))
    .sort((a, b) => a - b);
  if (days.length === 0) return 0;
  let streak = 1;
  for (let i = days.length - 1; i > 0; i--) {
    const cur = days[i];
    const prev = days[i - 1];
    if (cur === undefined || prev === undefined || cur - prev > XP_RULES.streakGapDays) break;
    streak += 1;
  }
  return streak;
}

/** Попытка упражнения: выполнено (есть оценка) или остановлено. */
export function isAttempt(r: ItemResult): boolean {
  return r.stopped || (r.q !== null && r.q !== undefined);
}

/** Завершённое занятие: хотя бы одно упражнение выполнено или остановлено. */
export function isCompletedSession(s: SessionRecord): boolean {
  return s.items.some(isAttempt);
}

/** XP за одно упражнение: 10 при q ≥ 1; 5 при q = 0 или остановке; 0, если упражнение не выполнялось. */
export function xpForItem(r: ItemResult): number {
  if (r.stopped) return XP_RULES.exerciseTried;
  if (r.q === null || r.q === undefined) return 0;
  return r.q >= 1 ? XP_RULES.exerciseDone : XP_RULES.exerciseTried;
}

export interface BadgeContext {
  /** Предыдущие занятия (без текущего). */
  history: History;
  /** Результаты текущего занятия. */
  results: ItemResult[];
  /** Счётчики выполнений после текущего занятия. */
  counts: Record<string, number>;
  /** Серия с учётом текущего занятия. */
  streak: number;
}

/** Все значки, условия которых выполнены (по истории и текущему занятию), в порядке BADGES. */
export function earnedBadges(ctx: BadgeContext): BadgeKey[] {
  const current: SessionRecord = { date: "", items: ctx.results };
  const all = [...ctx.history, current];
  const sessions = all.filter(isCompletedSession).length;
  const attempts = all.reduce((s, sess) => s + sess.items.filter(isAttempt).length, 0);
  const any = (pred: (r: ItemResult) => boolean): boolean => all.some((s) => s.items.some((r) => !r.stopped && pred(r)));
  const ok: Record<BadgeKey, boolean> = {
    first: sessions >= 1,
    streak3: ctx.streak >= BADGE_RULES.streak3.streak,
    steady: any((r) => r.exerciseId === BADGE_RULES.steady.exerciseId && r.q === BADGE_RULES.steady.q),
    eagle: any(
      (r) =>
        r.exerciseId === BADGE_RULES.eagle.exerciseId &&
        r.game?.kind === "gonogo" &&
        r.game.accuracy >= BADGE_RULES.eagle.accuracy - 1e-9,
    ),
    firefly: any(
      (r) =>
        r.exerciseId === BADGE_RULES.firefly.exerciseId &&
        r.game?.kind === "sequence" &&
        r.game.maxChain >= BADGE_RULES.firefly.chain,
    ),
    half: sessions >= BADGE_RULES.half.sessions,
    effort: attempts >= BADGE_RULES.effort.attempts,
    calm: (ctx.counts[BADGE_RULES.calm.exerciseId] ?? 0) >= BADGE_RULES.calm.times,
  };
  return BADGES.map((b) => b.key).filter((k) => ok[k]);
}
