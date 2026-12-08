import type { BadgeKey, Lang } from "../types";
import { deepFreeze } from "./freeze";

/**
 * Переводы коротких текстов движка, которые показываются ребёнку, родителю и специалисту:
 * причины остановки, уровни и значки (§6.5), подписи мини-игр (§6.6) и демо-профиля (§8).
 * Русский — источник (константы в update.ts, gamification.ts, games.ts, demo.ts не меняются).
 * ДЕМО: kk и en — черновой перевод, требует проверки носителем языка.
 */
type Translated = Readonly<Record<Exclude<Lang, "ru">, string>>;

/**
 * Стандартные причины остановки (STOP_REASONS) и причина из демо-истории Амира.
 * В БД хранится русский текст — он же ключ. Свободный текст специалиста показывается как есть.
 */
const STOP_REASON_I18N: Readonly<Record<string, Translated>> = deepFreeze({
  "жалоба на дискомфорт": { kk: "ыңғайсыздыққа шағым", en: "complaint of discomfort" },
  "сильная усталость": { kk: "қатты шаршау", en: "severe tiredness" },
  "отказ, плач": { kk: "бас тарту, жылау", en: "refusal, crying" },
  "риск падения": { kk: "құлап қалу қаупі", en: "risk of falling" },
  "жалоба на усталость в ногах": { kk: "аяғы талғанына шағым", en: "complaint of tired legs" },
});

/** Причина остановки на языке интерфейса: стандартная — переводится, свободный текст — как есть. */
export function stopReasonText(reason: string, lang: Lang = "ru"): string {
  if (lang !== "kk" && lang !== "en") return reason;
  return STOP_REASON_I18N[reason.trim()]?.[lang] ?? reason;
}

/** Уровни маршрута (§6.5), порядок как в LEVEL_NAMES. */
const LEVEL_NAMES_I18N: Readonly<Record<Exclude<Lang, "ru">, readonly string[]>> = deepFreeze({
  kk: ["Жолаушы", "Ізшіл", "Барлаушы", "Зерттеуші", "Дала білгірі", "Маршрут сақшысы", "Жол шебері"],
  en: ["Wanderer", "Tracker", "Scout", "Explorer", "Steppe expert", "Route keeper", "Path master"],
});

export function translatedLevelName(level: number, lang: Exclude<Lang, "ru">): string | undefined {
  return LEVEL_NAMES_I18N[lang][level];
}

/** Значки (§6.5): название и условие. */
const BADGE_I18N: Readonly<Record<Exclude<Lang, "ru">, Readonly<Record<BadgeKey, { name: string; condition: string }>>>> = deepFreeze({
  kk: {
    first: { name: "Алғашқы қадам", condition: "Алғашқы сабақ" },
    streak3: { name: "Үш кездесу", condition: "Үзіліссіз 3 сабақ" },
    steady: { name: "Орнықты", condition: "«Құтан» — өз бетінше (q = 3)" },
    eagle: { name: "Қырағы көз", condition: "«Қырағы көз» ойынында 90% дәлдік" },
    firefly: { name: "Жарқырауық", condition: "«Жарқырауықтар» ойынында 4 тізбек" },
    half: { name: "Жолдың жартысы", condition: "6 сабақ" },
    effort: { name: "Талпыныс", condition: "20 жаттығу жасап көрді" },
    calm: { name: "Сабырлылық", condition: "«Әуе шары» 5 рет" },
  },
  en: {
    first: { name: "First step", condition: "First session" },
    streak3: { name: "Three meetings", condition: "3 sessions without a gap" },
    steady: { name: "Steady", condition: "“Heron” on their own (q = 3)" },
    eagle: { name: "Sharp Eye", condition: "90% accuracy in “Sharp Eye”" },
    firefly: { name: "Firefly", condition: "A chain of 4 in “Fireflies”" },
    half: { name: "Halfway", condition: "6 sessions" },
    effort: { name: "Effort", condition: "20 exercises tried" },
    calm: { name: "Calm", condition: "“Balloon” 5 times" },
  },
});

export function translatedBadge(key: BadgeKey, lang: Exclude<Lang, "ru">): { name: string; condition: string } | undefined {
  return BADGE_I18N[lang][key];
}

/** Подпись под мини-игрой для специалиста (§6.6). */
export const GAME_SPECIALIST_NOTE_I18N: Translated = deepFreeze({
  kk: "Ойын көрсеткіштері жаттығудың орындалуын тіркейді. Бұл психометриялық тест емес.",
  en: "Game metrics record how the exercise was done. This is not a psychometric test.",
});

/** Подпись на графиках демо-профиля (§8). */
export const DEMO_DATA_NOTE_I18N: Translated = deepFreeze({
  kk: "Демо-профиль деректерін бағдарлама модельдеген, олар әдістемені қолданудың нәтижесі емес",
  en: "Demo profile data are simulated by the program and are not results of applying the method",
});
