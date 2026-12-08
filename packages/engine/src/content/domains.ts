import type { DomainCode, DomainInfo, Lang } from "../types";
import { deepFreeze } from "./freeze";

/** §2. Порядок кодов фиксирован: MOT, CRS, FIN, ATT, MEM, REG. */
export const DOMAIN_CODES: readonly DomainCode[] = deepFreeze<DomainCode[]>(["MOT", "CRS", "FIN", "ATT", "MEM", "REG"]);

/**
 * §2. Шесть доменов цифрового профиля. Уровень домена — шкала 0–100.
 * kk: проверить носителем (в §2 дан один вариант — он используется и как полное, и как короткое название).
 */
export const DOMAINS: readonly DomainInfo[] = deepFreeze<DomainInfo[]>([
  {
    code: "MOT",
    name: "Общая моторика и равновесие",
    short: "Моторика",
    i18n: {
      kk: { name: "Жалпы моторика", short: "Жалпы моторика" }, // kk: проверить носителем
      en: { name: "Gross motor skills and balance", short: "Gross motor" },
    },
  },
  {
    code: "CRS",
    name: "Реципрокная координация",
    short: "Координация",
    i18n: {
      kk: { name: "Қозғалыс үйлесімі", short: "Қозғалыс үйлесімі" }, // kk: проверить носителем
      en: { name: "Reciprocal coordination", short: "Coordination" },
    },
  },
  {
    code: "FIN",
    name: "Мелкая моторика и зрительно-моторная координация",
    short: "Мелкая моторика",
    i18n: {
      kk: { name: "Ұсақ моторика", short: "Ұсақ моторика" }, // kk: проверить носителем
      en: { name: "Fine motor skills and visual-motor coordination", short: "Fine motor" },
    },
  },
  {
    code: "ATT",
    name: "Внимание",
    short: "Внимание",
    i18n: {
      kk: { name: "Зейін", short: "Зейін" }, // kk: проверить носителем
      en: { name: "Attention", short: "Attention" },
    },
  },
  {
    code: "MEM",
    name: "Рабочая память",
    short: "Память",
    i18n: {
      kk: { name: "Жұмыс жады", short: "Жұмыс жады" }, // kk: проверить носителем
      en: { name: "Working memory", short: "Memory" },
    },
  },
  {
    code: "REG",
    name: "Саморегуляция и следование инструкции",
    short: "Саморегуляция",
    i18n: {
      kk: { name: "Өзін-өзі реттеу", short: "Өзін-өзі реттеу" }, // kk: проверить носителем
      en: { name: "Self-regulation and following instructions", short: "Self-regulation" },
    },
  },
]);

const BY_CODE: ReadonlyMap<string, DomainInfo> = new Map(DOMAINS.map((d) => [d.code, d]));

export function isDomainCode(x: unknown): x is DomainCode {
  return typeof x === "string" && BY_CODE.has(x);
}

export function domainInfo(code: DomainCode): DomainInfo | undefined {
  return BY_CODE.get(code);
}

export function domainName(code: DomainCode, lang: Lang = "ru", short = false): string {
  const info = BY_CODE.get(code);
  if (!info) return String(code);
  if (lang !== "ru") {
    const tr = info.i18n?.[lang];
    const v = tr ? (short ? tr.short : tr.name) : undefined;
    if (v) return v;
  }
  return short ? info.short : info.name;
}
