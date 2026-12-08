import type { ConstraintInfo, ConstraintKey, DomainCode, GoalInfo, GoalKey, Lang } from "../types";
import { deepFreeze } from "./freeze";

/** §4. Цели семьи и их связь с доменами. */
export const GOALS: readonly GoalInfo[] = deepFreeze<GoalInfo[]>([
  { key: "attention", name: "Удержание внимания на занятиях", domains: ["ATT", "REG"], i18n: { en: "Sustaining attention during sessions" } },
  { key: "school", name: "Подготовка к школе", domains: ["FIN", "MEM", "ATT"], i18n: { en: "School readiness" } },
  { key: "coord", name: "Координация движений", domains: ["MOT", "CRS"], i18n: { en: "Movement coordination" } },
  { key: "selfreg", name: "Саморегуляция и следование правилам", domains: ["REG"], i18n: { en: "Self-regulation and following rules" } },
  { key: "hand", name: "Подготовка руки к письму", domains: ["FIN"], i18n: { en: "Preparing the hand for writing" } },
]);

/** §4. Ограничения (без диагнозов). */
export const CONSTRAINTS: readonly ConstraintInfo[] = deepFreeze<ConstraintInfo[]>([
  {
    key: "vestibular",
    name: "Ограничение вестибулярной нагрузки (кружения, перекаты)",
    source: "со слов законного представителя / по рекомендации врача",
    i18n: { en: { name: "Limited vestibular load (spinning, rolling)", source: "according to the legal guardian / on a doctor's recommendation" } },
  },
  {
    key: "physical",
    name: "Ограничение интенсивной физической нагрузки",
    source: "со слов законного представителя / по рекомендации врача",
    i18n: { en: { name: "Limited intense physical load", source: "according to the legal guardian / on a doctor's recommendation" } },
  },
  {
    key: "fatigue",
    name: "Быстрая утомляемость — занятие не дольше 20 минут",
    source: "наблюдение специалиста",
    i18n: { en: { name: "Tires quickly — session no longer than 20 minutes", source: "specialist's observation" } },
  },
  {
    key: "sound",
    name: "Чувствительность к громким звукам",
    source: "наблюдение специалиста",
    i18n: { en: { name: "Sensitivity to loud sounds", source: "specialist's observation" } },
  },
]);

const GOAL_BY_KEY: ReadonlyMap<string, GoalInfo> = new Map(GOALS.map((g) => [g.key, g]));
const CONSTRAINT_BY_KEY: ReadonlyMap<string, ConstraintInfo> = new Map(CONSTRAINTS.map((c) => [c.key, c]));

export function goalName(key: GoalKey, lang: Lang = "ru"): string {
  const g = GOAL_BY_KEY.get(key);
  if (!g) return String(key);
  return (lang !== "ru" ? g.i18n?.[lang] : undefined) || g.name;
}

export function constraintName(key: ConstraintKey, lang: Lang = "ru"): string {
  const c = CONSTRAINT_BY_KEY.get(key);
  if (!c) return String(key);
  return (lang !== "ru" ? c.i18n?.[lang]?.name : undefined) || c.name;
}

/** Источник сведений об ограничении на нужном языке. */
export function constraintSource(key: ConstraintKey, lang: Lang = "ru"): string {
  const c = CONSTRAINT_BY_KEY.get(key);
  if (!c) return "";
  return (lang !== "ru" ? c.i18n?.[lang]?.source : undefined) || c.source;
}

/** Домены, связанные с целями семьи (объединение, порядок DOMAIN_CODES не гарантируется). */
export function goalDomains(goals: readonly GoalKey[]): Set<DomainCode> {
  const out = new Set<DomainCode>();
  for (const key of goals) {
    const g = GOAL_BY_KEY.get(key);
    if (g) for (const d of g.domains) out.add(d);
  }
  return out;
}
