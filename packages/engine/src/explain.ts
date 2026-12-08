import { exerciseText, getExercise } from "./content/catalog";
import { domainName, isDomainCode } from "./content/domains";
import { GOALS, goalName } from "./content/goals";
import { stopReasonText } from "./content/labels";
import type { GoalKey, Lang, Reason } from "./types";

/**
 * Локализация кодов причин (Reason) по шаблонам §6.2–§6.4.
 * ru — основной язык (тексты исключений дословно из §6.2), en и kk — переводы по смыслу (черновики:
 * kk требует проверки носителем языка). У каждого кода есть шаблон на всех трёх языках.
 * kk: окончания стоят на словах шаблона («жаттығуы», «доменіне», «сабаққа», «күнгі»), а не на подставленных
 * названиях и датах — иначе пришлось бы угадывать сингармонизм у произвольного названия.
 * Свободный текст из параметров (причина стоп-сигнала, которую ввёл специалист) выводится как есть.
 */

type Params = Record<string, string | number | boolean>;
type Template = (p: Params, lang: Lang) => string;

function str(p: Params, key: string): string {
  const v = p[key];
  return v === undefined ? "" : String(v);
}

/** Конечное число из параметра (число или числовая строка); undefined, если его нет. */
function optNum(p: Params, key: string): number | undefined {
  const v = p[key];
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v))) return Number(v);
  return undefined;
}

function num(p: Params, key: string, fallback = 0): number {
  return optNum(p, key) ?? fallback;
}

function flag(p: Params, key: string): boolean {
  const v = p[key];
  return v === true || v === "true";
}

/** Русская форма множественного числа: 1 занятие, 2 занятия, 5 занятий. */
export function pluralRu(n: number, one: string, few: string, many: string): string {
  const a = Math.abs(Math.trunc(n));
  const n10 = a % 10;
  const n100 = a % 100;
  if (n10 === 1 && n100 !== 11) return one;
  if (n10 >= 2 && n10 <= 4 && (n100 < 12 || n100 > 14)) return few;
  return many;
}

/** Число с одним знаком после запятой: ru и kk — «4,9», en — «4.9». */
function decimal1(x: number, lang: Lang): string {
  const s = x.toFixed(1);
  return lang === "en" ? s : s.replace(".", ",");
}

const MONTHS_GENITIVE_RU = [
  "января",
  "февраля",
  "марта",
  "апреля",
  "мая",
  "июня",
  "июля",
  "августа",
  "сентября",
  "октября",
  "ноября",
  "декабря",
] as const;

const MONTHS_KK = [
  "қаңтар",
  "ақпан",
  "наурыз",
  "сәуір",
  "мамыр",
  "маусым",
  "шілде",
  "тамыз",
  "қыркүйек",
  "қазан",
  "қараша",
  "желтоқсан",
] as const;

/**
 * ISO-дата (YYYY-MM-DD…) → ru «1 декабря 2026» (как даты в интерфейсе кабинета), kk «2026 ж. 1 желтоқсан»
 * (как Intl.DateTimeFormat("kk", { dateStyle: "long" })), en «YYYY-MM-DD». Непонятная строка выводится как есть.
 */
export function formatDate(iso: string, lang: Lang = "ru"): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) return iso;
  const [, y, mo, d] = m;
  if (lang === "en") return `${y}-${mo}-${d}`;
  if (lang === "kk") {
    const month = MONTHS_KK[Number(mo) - 1];
    return month ? `${y} ж. ${Number(d)} ${month}` : iso;
  }
  const month = MONTHS_GENITIVE_RU[Number(mo) - 1];
  return month ? `${Number(d)} ${month} ${y}` : iso;
}

function domainOf(p: Params, lang: Lang): string {
  const d = str(p, "domain");
  return isDomainCode(d) ? domainName(d, lang) : d;
}

const GOAL_KEYS: ReadonlySet<string> = new Set(GOALS.map((g) => g.key));

function goalOf(p: Params, lang: Lang): string {
  const g = str(p, "goal");
  return GOAL_KEYS.has(g) ? goalName(g as GoalKey, lang) : g;
}

function exerciseOf(p: Params, lang: Lang): string {
  const id = str(p, "exerciseId");
  const ex = getExercise(id);
  return ex ? exerciseText(ex, lang).name : id;
}

/** Кавычки: ru и kk — «ёлочки», en — “лапки”. */
function q(text: string, lang: Lang): string {
  return lang === "en" ? `“${text}”` : `«${text}»`;
}

function sessionsWord(n: number, lang: Lang): string {
  return lang === "ru" ? pluralRu(n, "занятие", "занятия", "занятий") : n === 1 ? "session" : "sessions";
}

/** « (причина)» или пусто. */
function reasonTail(p: Params, key: string): string {
  const reason = str(p, key);
  return reason ? ` (${reason})` : "";
}

/** kk: «2026 ж. 1 желтоқсан күнгі сабақта» — «күнгі» отдельным словом, без окончаний на дате. */
function kkSessionOn(iso: string): string {
  const date = formatDate(iso, "kk");
  return date ? `${date} күнгі сабақта` : "сабақта";
}

/** История (§6.2–§6.3): variety по последнему и предпоследнему занятию. */
const HISTORY_TEXT: Record<Lang, Record<string, string>> = {
  ru: {
    repeat: "на прошлом занятии было трудно — повторяем для закрепления",
    again: "ещё один повтор: на прошлом занятии получилось с небольшой помощью",
    mastered: "освоено — акцент смещается, упражнение будет реже",
    maintain: "возвращаем для поддержания навыка",
    new: "новое упражнение — разнообразие нагрузки",
    // variety «новое», но упражнение уже выполняли — раньше двух последних занятий (historyReason → seen)
    seen: "не было на двух последних занятиях — разнообразие нагрузки",
  },
  kk: {
    repeat: "өткен сабақта қиын болды — бекіту үшін қайталаймыз",
    again: "тағы бір қайталау: өткен сабақта аздаған көмекпен орындалды",
    mastered: "меңгерілді — басты назар ауысады, жаттығу сиректеу беріледі",
    maintain: "дағдыны сақтап тұру үшін қайтарамыз",
    new: "жаңа жаттығу — жүктемені әртараптандыру",
    seen: "соңғы екі сабақта болған жоқ — жүктемені әртараптандыру",
  },
  en: {
    repeat: "it was hard last session — repeating to consolidate",
    again: "one more repetition: last session it went with a little help",
    mastered: "mastered — the focus shifts, the exercise will appear less often",
    maintain: "bringing it back to maintain the skill",
    new: "a new exercise — variety of load",
    seen: "not in the last two sessions — variety of load",
  },
};

const HISTORY_FALLBACK: Record<Lang, string> = {
  ru: "учтена история занятий",
  kk: "сабақтар тарихы ескерілді",
  en: "session history taken into account",
};

/**
 * Текст истории: последнее появление упражнения — стоп-сигнал (stopDate, stopReason) → «возвращаем после паузы…»;
 * иначе — по типу variety (§6.3), «новое» с флагом seen — «не было на двух последних занятиях».
 */
function historyText(p: Params, l: Lang): string {
  const stopDate = str(p, "stopDate");
  if (stopDate) {
    const tail = reasonTail(p, "stopReason");
    if (l === "kk") return `үзілістен кейін қайтарамыз: ${kkSessionOn(stopDate)} тоқтау белгісі берілген${tail}`;
    const head = l === "ru" ? "возвращаем после паузы: стоп-сигнал на занятии" : "back after a pause: stop signal at the session on";
    return `${head} ${formatDate(stopDate, l)}${tail}`;
  }
  const kind = str(p, "kind");
  const key = kind === "new" && flag(p, "seen") ? "seen" : kind;
  return HISTORY_TEXT[l][key] ?? HISTORY_FALLBACK[l];
}

/** Роль пункта плана (§6.3). */
const ROLE_TEXT: Record<Lang, Record<string, string>> = {
  ru: {
    warmup: "разминка, низкая или средняя интенсивность",
    main: "основной блок занятия",
    game: "цифровое игровое упражнение, результат фиксируется автоматически",
    finish: "спокойное завершение",
  },
  kk: {
    warmup: "дене қыздыру, қарқындылығы төмен немесе орташа",
    main: "сабақтың негізгі бөлігі",
    game: "цифрлық ойын-жаттығу, нәтиже автоматты түрде тіркеледі",
    finish: "сабырлы аяқтау",
  },
  en: {
    warmup: "warm-up, low or medium intensity",
    main: "main block of the session",
    game: "digital game exercise, the result is recorded automatically",
    finish: "calm finish",
  },
};

const ROLE_FALLBACK: Record<Lang, string> = { ru: "часть занятия", kk: "сабақтың бір бөлігі", en: "part of the session" };

const TEMPLATES: Record<string, Record<Lang, Template>> = {
  /* ───── исключения (§6.2, тексты ru дословно) ───── */
  "excl.manual": {
    ru: () =>
      "Ручная техника: система её не планирует и не выдаёт родителям. Применяется только очно, по решению квалифицированного специалиста.",
    kk: () =>
      "Қолмен орындалатын техника: жүйе оны жоспарламайды және ата-аналарға бермейді. Тек бетпе-бет, білікті маманның шешімі бойынша қолданылады.",
    en: () =>
      "Manual technique: the system does not plan it or give it to parents. It is applied only in person, at the decision of a qualified specialist.",
  },
  "excl.age": {
    ru: (p, l) =>
      `Возрастной диапазон упражнения ${num(p, "min")}–${num(p, "max")} лет, ребёнку ${decimal1(num(p, "age"), l)}.`,
    kk: (p, l) =>
      `Жаттығудың жас аралығы — ${num(p, "min")}–${num(p, "max")} жас, баланың жасы — ${decimal1(num(p, "age"), l)}.`,
    en: (p, l) =>
      `The exercise age range is ${num(p, "min")}–${num(p, "max")} years; the child is ${decimal1(num(p, "age"), l)}.`,
  },
  "excl.ageUnknown": {
    ru: (p) =>
      `Не удалось определить возраст ребёнка: проверьте год и месяц рождения в профиле. Возрастной диапазон упражнения ${num(p, "min")}–${num(p, "max")} лет.`,
    kk: (p) =>
      `Баланың жасын анықтау мүмкін болмады: профильдегі туған жылы мен айын тексеріңіз. Жаттығудың жас аралығы — ${num(p, "min")}–${num(p, "max")} жас.`,
    en: (p) =>
      `The child’s age could not be determined: check the birth year and month in the profile. The exercise age range is ${num(p, "min")}–${num(p, "max")} years.`,
  },
  "excl.vestibular": {
    ru: () => "Содержит вестибулярную нагрузку, а в профиле отмечено ограничение вестибулярной нагрузки.",
    kk: () => "Жаттығуда вестибулярлық жүктеме бар, ал профильде вестибулярлық жүктемені шектеу белгіленген.",
    en: () => "Contains vestibular load, and the profile notes a restriction on vestibular load.",
  },
  "excl.physical": {
    ru: () => "Высокая интенсивность при отмеченном ограничении физической нагрузки.",
    kk: () => "Қарқындылығы жоғары, ал профильде дене жүктемесін шектеу белгіленген.",
    en: () => "High intensity while the profile notes a restriction on physical load.",
  },
  "excl.stop": {
    ru: (p, l) => {
      const n = optNum(p, "remaining");
      const reason = str(p, "reason");
      const pause = n === undefined ? "Пауза продолжается" : `Пауза ещё ${n} ${sessionsWord(n, l)}`;
      return `Стоп-сигнал на занятии ${formatDate(str(p, "date"), l)}${reason ? ` (${reason})` : ""}. ${pause}; вернуть раньше может только специалист.`;
    },
    kk: (p) => {
      const n = optNum(p, "remaining");
      const pause = n === undefined ? "Үзіліс жалғасуда" : `Үзіліс тағы ${n} сабаққа созылады`;
      const head = kkSessionOn(str(p, "date"));
      return `${head.charAt(0).toUpperCase()}${head.slice(1)} тоқтау белгісі берілді${reasonTail(p, "reason")}. ${pause}; жаттығуды ертерек тек маман қайтара алады.`;
    },
    en: (p, l) => {
      const n = optNum(p, "remaining");
      const reason = str(p, "reason");
      const pause = n === undefined ? "The pause continues" : `Paused for ${n} more ${sessionsWord(n, l)}`;
      return `Stop signal at the session on ${formatDate(str(p, "date"), l)}${reason ? ` (${reason})` : ""}. ${pause}; only a specialist can bring it back earlier.`;
    },
  },
  "excl.blocked": {
    ru: () => "Исключено специалистом вручную.",
    kk: () => "Маман өзі алып тастаған.",
    en: () => "Excluded manually by the specialist.",
  },

  /* ───── адаптации ───── */
  "adapt.sound": {
    ru: () => "Адаптация: заменить звуковой сигнал на жест или карточку (чувствительность к звукам).",
    kk: () => "Бейімдеу: дыбыстық белгіні ыммен немесе карточкамен ауыстыру (дыбыстарға сезімталдық).",
    en: () => "Adaptation: replace the sound signal with a gesture or a card (sensitivity to sounds).",
  },

  /* ───── «Упражнение рекомендовано, потому что…» (§6.3) ───── */
  "why.domain": {
    ru: (p, l) =>
      `работает на домен ${q(domainOf(p, l), l)}: текущий уровень ${num(p, "level")}/100` +
      (flag(p, "priority") ? ` — один из двух приоритетов профиля (средний уровень профиля ${num(p, "avg")})` : ""),
    kk: (p, l) =>
      `${q(domainOf(p, l), l)} доменіне бағытталған: қазіргі деңгейі ${num(p, "level")}/100` +
      (flag(p, "priority") ? ` — профильдің екі басымдығының бірі (профильдің орташа деңгейі ${num(p, "avg")})` : ""),
    en: (p, l) =>
      `works on the ${q(domainOf(p, l), l)} domain: current level ${num(p, "level")}/100` +
      (flag(p, "priority") ? ` — one of the two profile priorities (average profile level ${num(p, "avg")})` : ""),
  },
  "why.goal": {
    ru: (p, l) => `связано с целью: ${q(goalOf(p, l), l)}`,
    kk: (p, l) => `мақсатпен байланысты: ${q(goalOf(p, l), l)}`,
    en: (p, l) => `linked to the goal: ${q(goalOf(p, l), l)}`,
  },
  "why.difficulty": {
    ru: (p) => {
      const head = `сложность ${num(p, "diff")}/5: прогноз самостоятельного выполнения ${num(p, "p")}%`;
      switch (str(p, "zone")) {
        case "in":
          return `${head} — в целевой зоне ${num(p, "lo", 60)}–${num(p, "hi", 80)}% (посильно, но с усилием)`;
        case "easier":
          return `${head} — чуть легче целевой зоны, лучший безопасный вариант`;
        case "harder":
          return `${head} — чуть сложнее целевой зоны, нужна помощь специалиста`;
        default:
          return head;
      }
    },
    kk: (p) => {
      const head = `күрделілігі ${num(p, "diff")}/5: өз бетінше орындау болжамы ${num(p, "p")}%`;
      switch (str(p, "zone")) {
        case "in":
          return `${head} — ${num(p, "lo", 60)}–${num(p, "hi", 80)}% мақсатты аймақта (шамасы келеді, бірақ күш салуды талап етеді)`;
        case "easier":
          return `${head} — мақсатты аймақтан сәл жеңіл, ең жақсы қауіпсіз нұсқа`;
        case "harder":
          return `${head} — мақсатты аймақтан сәл қиын, маманның көмегі қажет`;
        default:
          return head;
      }
    },
    en: (p) => {
      const head = `difficulty ${num(p, "diff")}/5: predicted independent success ${num(p, "p")}%`;
      switch (str(p, "zone")) {
        case "in":
          return `${head} — within the ${num(p, "lo", 60)}–${num(p, "hi", 80)}% target zone (achievable, with effort)`;
        case "easier":
          return `${head} — slightly easier than the target zone, the best safe option`;
        case "harder":
          return `${head} — slightly harder than the target zone, the specialist’s help is needed`;
        default:
          return head;
      }
    },
  },
  "why.history": {
    ru: (p, l) => historyText(p, l),
    kk: (p, l) => historyText(p, l),
    en: (p, l) => historyText(p, l),
  },
  "why.vestibularSafe": {
    ru: () => "без вестибулярной нагрузки — учтено ограничение из профиля",
    kk: () => "вестибулярлық жүктеме жоқ — профильдегі шектеу ескерілді",
    en: () => "no vestibular load — the restriction in the profile is taken into account",
  },
  "why.role": {
    ru: (p) => ROLE_TEXT.ru[str(p, "role")] ?? ROLE_FALLBACK.ru,
    kk: (p) => ROLE_TEXT.kk[str(p, "role")] ?? ROLE_FALLBACK.kk,
    en: (p) => ROLE_TEXT.en[str(p, "role")] ?? ROLE_FALLBACK.en,
  },

  /* ───── заметки сборки (ru: «Упражнение «…» …» — причастие согласуется со словом «упражнение», а не с названием) ───── */
  "asm.timeTrim": {
    ru: (p, l) =>
      `Упражнение ${q(exerciseOf(p, l), l)} убрано из плана: занятие не укладывалось в лимит ${num(p, "limit")} мин.`,
    kk: (p, l) =>
      `${q(exerciseOf(p, l), l)} жаттығуы жоспардан алынды: сабақ ${num(p, "limit")} минуттық шектеуге сыймады.`,
    en: (p, l) =>
      `${q(exerciseOf(p, l), l)} was removed from the plan: the session did not fit the ${num(p, "limit")}-minute limit.`,
  },
  "asm.highIntensityLimit": {
    ru: (p, l) =>
      `Упражнение ${q(exerciseOf(p, l), l)} не включено: в плане уже есть упражнение высокой интенсивности (не больше одного на занятие).`,
    kk: (p, l) =>
      `${q(exerciseOf(p, l), l)} жаттығуы қосылмады: жоспарда қарқындылығы жоғары жаттығу бар (бір сабаққа біреуден артық емес).`,
    en: (p, l) =>
      `${q(exerciseOf(p, l), l)} was not included: the plan already has a high-intensity exercise (no more than one per session).`,
  },

  /* ───── журнал обновления (§6.4) ───── */
  "upd.easier": {
    ru: (p, l) =>
      `${q(exerciseOf(p, l), l)}: результат ${num(p, "result")}% при прогнозе ${num(p, "p")}% — упражнение легче, чем ожидалось; система повысит сложность.`,
    kk: (p, l) =>
      `${q(exerciseOf(p, l), l)}: нәтиже ${num(p, "result")}%, болжам ${num(p, "p")}% болған — жаттығу күтілгеннен жеңіл; жүйе күрделілігін арттырады.`,
    en: (p, l) =>
      `${q(exerciseOf(p, l), l)}: result ${num(p, "result")}% with a forecast of ${num(p, "p")}% — easier than expected; the system will raise the difficulty.`,
  },
  "upd.harder": {
    ru: (p, l) =>
      `${q(exerciseOf(p, l), l)}: результат ${num(p, "result")}% при прогнозе ${num(p, "p")}% — упражнение сложнее, чем ожидалось; система снизит сложность.`,
    kk: (p, l) =>
      `${q(exerciseOf(p, l), l)}: нәтиже ${num(p, "result")}%, болжам ${num(p, "p")}% болған — жаттығу күтілгеннен қиын; жүйе күрделілігін төмендетеді.`,
    en: (p, l) =>
      `${q(exerciseOf(p, l), l)}: result ${num(p, "result")}% with a forecast of ${num(p, "p")}% — harder than expected; the system will lower the difficulty.`,
  },
  "upd.stopped": {
    ru: (p, l) => {
      const n = num(p, "remaining", 2);
      const reason = str(p, "reason");
      return `Упражнение ${q(exerciseOf(p, l), l)} остановлено${reason ? ` (${reason})` : ""}. Пауза на ${n} ${sessionsWord(n, l)}; вернуть раньше может только специалист.`;
    },
    kk: (p, l) => {
      const n = num(p, "remaining", 2);
      return `${q(exerciseOf(p, l), l)} жаттығуы тоқтатылды${reasonTail(p, "reason")}. Үзіліс ${n} сабаққа созылады; жаттығуды ертерек тек маман қайтара алады.`;
    },
    en: (p, l) => {
      const n = num(p, "remaining", 2);
      const reason = str(p, "reason");
      return `${q(exerciseOf(p, l), l)} was stopped${reason ? ` (${reason})` : ""}. Paused for ${n} ${sessionsWord(n, l)}; only a specialist can bring it back earlier.`;
    },
  },
  "upd.level": {
    ru: (p, l) => `Домен ${q(domainOf(p, l), l)}: ${num(p, "before")} → ${num(p, "after")}`,
    kk: (p, l) => `${q(domainOf(p, l), l)} домені: ${num(p, "before")} → ${num(p, "after")}`,
    en: (p, l) => `Domain ${q(domainOf(p, l), l)}: ${num(p, "before")} → ${num(p, "after")}`,
  },
};

/** Коды, для которых есть шаблоны (для проверок и интерфейса). */
export const REASON_CODES: readonly string[] = Object.freeze(Object.keys(TEMPLATES));

/** Локализует код причины по шаблонам §6.3 (ru, kk, en; незнакомый язык — ru). */
export function formatReason(reason: Reason, lang: Lang = "ru"): string {
  const tl: Lang = lang === "kk" || lang === "en" ? lang : "ru";
  const tpl = TEMPLATES[reason.code];
  if (!tpl) return reason.code;
  return tpl[tl](localizeStopReasons(reason.params ?? {}, tl), tl);
}

/** Стандартные причины остановки (хранятся по-русски) — на язык интерфейса; свободный текст специалиста не меняется. */
function localizeStopReasons(p: Params, lang: Lang): Params {
  if (lang === "ru") return p;
  let out = p;
  for (const key of ["reason", "stopReason"] as const) {
    const v = p[key];
    if (typeof v === "string" && v) {
      const t = stopReasonText(v, lang);
      if (t !== v) out = { ...out, [key]: t };
    }
  }
  return out;
}
