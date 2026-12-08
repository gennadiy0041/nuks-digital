import type { ConstraintInfo, ConstraintKey, DomainCode, GoalInfo, GoalKey, Lang } from "../types";
import { deepFreeze } from "./freeze";

/** §4. Цели семьи и их связь с доменами. Переводы kk и en — черновики (kk: проверить носителем). */
export const GOALS: readonly GoalInfo[] = deepFreeze<GoalInfo[]>([
  {
    key: "attention",
    name: "Удержание внимания на занятиях",
    domains: ["ATT", "REG"],
    i18n: { kk: "Сабақта зейінді ұстап тұру", en: "Sustaining attention during sessions" },
  },
  { key: "school", name: "Подготовка к школе", domains: ["FIN", "MEM", "ATT"], i18n: { kk: "Мектепке дайындық", en: "School readiness" } },
  { key: "coord", name: "Координация движений", domains: ["MOT", "CRS"], i18n: { kk: "Қозғалыстарды үйлестіру", en: "Movement coordination" } },
  {
    key: "selfreg",
    name: "Саморегуляция и следование правилам",
    domains: ["REG"],
    i18n: { kk: "Өзін-өзі реттеу және ережелерді сақтау", en: "Self-regulation and following rules" },
  },
  { key: "hand", name: "Подготовка руки к письму", domains: ["FIN"], i18n: { kk: "Қолды жазуға дайындау", en: "Preparing the hand for writing" } },
]);

const SOURCE_GUARDIAN = {
  kk: "заңды өкілдің айтуы бойынша / дәрігердің ұсынымы бойынша",
  en: "according to the legal guardian / on a doctor’s recommendation",
} as const;
const SOURCE_SPECIALIST = { kk: "маманның бақылауы", en: "specialist’s observation" } as const;

/** §4. Ограничения (без диагнозов). Переводы kk и en — черновики (kk: проверить носителем). */
export const CONSTRAINTS: readonly ConstraintInfo[] = deepFreeze<ConstraintInfo[]>([
  {
    key: "vestibular",
    name: "Ограничение вестибулярной нагрузки (кружения, перекаты)",
    source: "со слов законного представителя / по рекомендации врача",
    i18n: {
      kk: { name: "Вестибулярлық жүктемені шектеу (айналу, домалау)", source: SOURCE_GUARDIAN.kk },
      en: { name: "Limited vestibular load (spinning, rolling)", source: SOURCE_GUARDIAN.en },
    },
  },
  {
    key: "physical",
    name: "Ограничение интенсивной физической нагрузки",
    source: "со слов законного представителя / по рекомендации врача",
    i18n: {
      kk: { name: "Қарқынды дене жүктемесін шектеу", source: SOURCE_GUARDIAN.kk },
      en: { name: "Limited intense physical load", source: SOURCE_GUARDIAN.en },
    },
  },
  {
    key: "fatigue",
    name: "Быстрая утомляемость — занятие не дольше 20 минут",
    source: "наблюдение специалиста",
    i18n: {
      kk: { name: "Тез шаршағыштық — сабақ 20 минуттан аспайды", source: SOURCE_SPECIALIST.kk },
      en: { name: "Tires quickly — session no longer than 20 minutes", source: SOURCE_SPECIALIST.en },
    },
  },
  {
    key: "sound",
    name: "Чувствительность к громким звукам",
    source: "наблюдение специалиста",
    i18n: {
      kk: { name: "Қатты дыбыстарға сезімталдық", source: SOURCE_SPECIALIST.kk },
      en: { name: "Sensitivity to loud sounds", source: SOURCE_SPECIALIST.en },
    },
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
