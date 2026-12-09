import { DOMAIN_CODES, type DomainCode, type Lang } from "@nuks/engine";

/** Цвета доменов (совпадают с токенами --domain-* в globals.css) — для графиков и меток. */
export const DOMAIN_COLORS: Record<DomainCode, string> = {
  MOT: "#a8533a",
  CRS: "#56708f",
  FIN: "#b8841c",
  ATT: "#6e7a33",
  MEM: "#7e5a8c",
  REG: "#2f7f76",
};

/** Фразы о домене для родителя: что тренируем, что получается лучше, над чем продолжаем работать. */
export interface DomainParentText {
  what: string;
  better: string;
  working: string;
}

/**
 * Простые формулировки для родителя: без процентов и терминов, без обещаний эффекта, тёплое «мы»,
 * «по наблюдениям специалиста». Тексты — черновик, согласовать с авторами методики; kk и en — черновой перевод
 * (глоссарий как в messages/*: сабақ / session, маман / specialist).
 * Фразы начинаются со строчной буквы: в отчёте они идут пунктами списка (там первая буква делается заглавной).
 */
const DOMAIN_PARENT_TEXTS: Record<Lang, Record<DomainCode, DomainParentText>> = {
  ru: {
    MOT: {
      what: "равновесие и уверенные движения",
      better: "движения и равновесие стали увереннее",
      working: "продолжаем тренировать равновесие и движения",
    },
    CRS: {
      what: "согласованные движения рук и ног",
      better: "руки и ноги лучше работают вместе",
      working: "продолжаем учить руки и ноги работать вместе",
    },
    FIN: {
      what: "ловкость рук и пальцев",
      better: "пальчики стали ловчее",
      working: "продолжаем готовить руку к письму",
    },
    ATT: {
      what: "внимание",
      better: "дольше удерживает внимание на задании",
      working: "продолжаем тренировать внимание",
    },
    MEM: {
      what: "память",
      better: "лучше запоминает последовательности",
      working: "продолжаем тренировать память",
    },
    REG: {
      what: "умение следовать правилам и останавливаться по сигналу",
      better: "легче следует правилам и инструкциям",
      working: "продолжаем учиться следовать правилам",
    },
  },
  kk: {
    MOT: {
      what: "тепе-теңдік пен сенімді қимылдар",
      better: "қимылдары мен тепе-теңдігі сенімдірек болды",
      working: "тепе-теңдік пен қимылдарды жаттықтыруды жалғастырамыз",
    },
    CRS: {
      what: "қол мен аяқтың үйлесімді қимылы",
      better: "қолы мен аяғы бірге жақсырақ жұмыс істейді",
      working: "қол мен аяқты бірге жұмыс істеуге үйретуді жалғастырамыз",
    },
    FIN: {
      what: "қол мен саусақтардың ептілігі",
      better: "саусақтары ептірек болды",
      working: "қолды жазуға дайындауды жалғастырамыз",
    },
    ATT: {
      what: "зейін",
      better: "тапсырмаға зейінін ұзағырақ ұстайды",
      working: "зейінді жаттықтыруды жалғастырамыз",
    },
    MEM: {
      what: "есте сақтау",
      better: "реттілікті жақсырақ есте сақтайды",
      working: "есте сақтауды жаттықтыруды жалғастырамыз",
    },
    REG: {
      what: "ережелерді сақтау және белгі бойынша тоқтай білу",
      better: "ережелер мен нұсқауларды оңайырақ орындайды",
      working: "ережелерді сақтауды үйренуді жалғастырамыз",
    },
  },
  en: {
    MOT: {
      what: "balance and confident movement",
      better: "movement and balance have become more confident",
      working: "we keep practising balance and movement",
    },
    CRS: {
      what: "coordinated arm and leg movements",
      better: "arms and legs work together better",
      working: "we keep teaching arms and legs to work together",
    },
    FIN: {
      what: "hand and finger dexterity",
      better: "fingers have become nimbler",
      working: "we keep preparing the hand for writing",
    },
    ATT: {
      what: "attention",
      better: "holds attention on a task longer",
      working: "we keep training attention",
    },
    MEM: {
      what: "memory",
      better: "remembers sequences better",
      working: "we keep training memory",
    },
    REG: {
      what: "following rules and stopping on a signal",
      better: "follows rules and instructions more easily",
      working: "we keep learning to follow rules",
    },
  },
};

/** Фразы о домене для родителя на языке интерфейса (неизвестный язык — русский). */
export function domainParentText(code: DomainCode, lang: Lang | string = "ru"): DomainParentText {
  const texts = lang === "kk" || lang === "en" ? DOMAIN_PARENT_TEXTS[lang] : DOMAIN_PARENT_TEXTS.ru;
  return texts[code];
}

/**
 * Пункт отчёта «Над чем продолжаем (будем) работать»: пока занятий не было — что будем тренировать (what),
 * иначе — над чем продолжаем работать (working). Первая буква — заглавная (пункт списка).
 */
export function domainWorkingItem(code: DomainCode, lang: Lang | string, neverStarted: boolean): string {
  const text = domainParentText(code, lang);
  return capitalizeFirst(neverStarted ? text.what : text.working);
}

/** Пункт отчёта «Что получается лучше» с заглавной буквы. */
export function domainBetterItem(code: DomainCode, lang: Lang | string): string {
  return capitalizeFirst(domainParentText(code, lang).better);
}

/** Первая буква — заглавная (кириллица, казахские буквы и латиница). */
export function capitalizeFirst(text: string): string {
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : text;
}

export { DOMAIN_CODES };
