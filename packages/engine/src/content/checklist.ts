import type { ChecklistItem, Lang, Score03 } from "../types";
import { deepFreeze } from "./freeze";

/**
 * §3. 18 пунктов наблюдательного чек-листа, ДЕМО (заменяется авторскими материалами методики НУКС).
 * Это структурированное наблюдение специалиста, а не диагностический тест.
 * Переводы (i18n.kk, i18n.en) — черновики: kk требует проверки носителем языка, en — редактуры.
 */
export const CHECKLIST: readonly ChecklistItem[] = deepFreeze<ChecklistItem[]>([
  {
    id: "MOT1",
    domain: "MOT",
    text: "Стоит на одной ноге 10 секунд (каждая нога)",
    status: "demo",
    i18n: { kk: "Бір аяқпен 10 секунд тұрады (әр аяқпен)", en: "Stands on one leg for 10 seconds (each leg)" },
  },
  {
    id: "MOT2",
    domain: "MOT",
    text: "Прыгает на двух ногах вперёд 5 раз подряд",
    status: "demo",
    i18n: { kk: "Екі аяқпен алға қарай қатарынан 5 рет секіреді", en: "Jumps forward on both feet 5 times in a row" },
  },
  {
    id: "MOT3",
    domain: "MOT",
    text: "Идёт по линии «пятка к носку» 3 метра",
    status: "demo",
    i18n: { kk: "Сызық бойымен «өкшені ұшқа тигізіп» 3 метр жүреді", en: "Walks heel-to-toe along a line for 3 meters" },
  },
  {
    id: "CRS1",
    domain: "CRS",
    text: "Перекрёстные касания «локоть — противоположное колено» 10 раз в ритме",
    status: "demo",
    i18n: {
      kk: "«Шынтақ — қарама-қарсы тізе» айқас жанасуларын ырғақпен 10 рет орындайды",
      en: "Cross touches “elbow to opposite knee” 10 times in rhythm",
    },
  },
  {
    id: "CRS2",
    domain: "CRS",
    text: "Ползёт на четвереньках с перекрёстной координацией рук и ног",
    status: "demo",
    i18n: {
      kk: "Қол мен аяқтың айқас үйлесімімен төрттағандап еңбектейді",
      en: "Crawls on hands and knees with cross coordination of arms and legs",
    },
  },
  {
    id: "CRS3",
    domain: "CRS",
    text: "Выполняет разные движения правой и левой рукой одновременно",
    status: "demo",
    i18n: {
      kk: "Оң және сол қолмен бір мезгілде әртүрлі қимылдар жасайды",
      en: "Makes different movements with the right and left hands at the same time",
    },
  },
  {
    id: "FIN1",
    domain: "FIN",
    text: "Проба «кулак — ребро — ладонь» (3 цикла, каждая рука)",
    status: "demo",
    i18n: { kk: "«Жұдырық — қыр — алақан» сынамасы (3 цикл, әр қолмен)", en: "“Fist — edge — palm” test (3 cycles, each hand)" },
  },
  {
    id: "FIN2",
    domain: "FIN",
    text: "Обводит фигуру по контуру, не выходя за линию",
    status: "demo",
    i18n: {
      kk: "Пішінді сызықтан шығармай контуры бойынша сызып шығады",
      en: "Traces a shape along its outline without going over the line",
    },
  },
  {
    id: "FIN3",
    domain: "FIN",
    text: "Поочерёдно касается большим пальцем остальных («колечко»)",
    status: "demo",
    i18n: {
      kk: "Бас бармағымен қалған саусақтарға кезекпен тиеді («сақина»)",
      en: "Touches the thumb to each of the other fingers in turn (“finger rings”)",
    },
  },
  {
    id: "ATT1",
    domain: "ATT",
    text: "Удерживает внимание на задании 3 минуты",
    status: "demo",
    i18n: { kk: "Тапсырмаға 3 минут бойы зейінін ұстай алады", en: "Keeps attention on a task for 3 minutes" },
  },
  {
    id: "ATT2",
    domain: "ATT",
    text: "Находит заданный значок среди похожих (таблица 5×5)",
    status: "demo",
    i18n: {
      kk: "Ұқсас белгілердің арасынан берілген белгіні табады (5×5 кесте)",
      en: "Finds the given symbol among similar ones (5×5 table)",
    },
  },
  {
    id: "ATT3",
    domain: "ATT",
    text: "Переключается на новое правило задания",
    status: "demo",
    i18n: { kk: "Тапсырманың жаңа ережесіне ауыса алады", en: "Switches to a new task rule" },
  },
  {
    id: "MEM1",
    domain: "MEM",
    text: "Повторяет ряд из 4 слов",
    status: "demo",
    i18n: { kk: "4 сөзден тұратын қатарды қайталайды", en: "Repeats a series of 4 words" },
  },
  {
    id: "MEM2",
    domain: "MEM",
    text: "Воспроизводит последовательность из 3 движений",
    status: "demo",
    i18n: { kk: "3 қимылдан тұратын тізбекті қайталап жасайды", en: "Reproduces a sequence of 3 movements" },
  },
  {
    id: "MEM3",
    domain: "MEM",
    text: "Запоминает расположение 4 картинок",
    status: "demo",
    i18n: { kk: "4 суреттің орналасуын есте сақтайды", en: "Remembers where 4 pictures are placed" },
  },
  {
    id: "REG1",
    domain: "REG",
    text: "Выполняет двухшаговую инструкцию",
    status: "demo",
    i18n: { kk: "Екі қадамды нұсқауды орындайды", en: "Follows a two-step instruction" },
  },
  {
    id: "REG2",
    domain: "REG",
    text: "Останавливается по сигналу в игре «Замри»",
    status: "demo",
    i18n: { kk: "«Қатып қал» ойынында белгі бойынша тоқтайды", en: "Stops on a signal in the “Freeze” game" },
  },
  {
    id: "REG3",
    domain: "REG",
    text: "Дожидается своей очереди в совместной игре",
    status: "demo",
    i18n: { kk: "Бірлескен ойында өз кезегін күтеді", en: "Waits for their turn in a group game" },
  },
]);

/**
 * Подписи шкалы 0–3: русский текст в полях 0–3, переводы — в поле `i18n` (как у пунктов чек-листа).
 * `i18n` неперечисляемое: Object.keys / Object.values по-прежнему дают только четыре подписи.
 */
export type ScoreLabels = Record<Score03, string> & {
  readonly i18n: Readonly<Record<Exclude<Lang, "ru">, Readonly<Record<Score03, string>>>>;
};

const SCORE_LABELS_I18N: ScoreLabels["i18n"] = deepFreeze({
  kk: { 0: "Орындамайды", 1: "Едәуір көмекпен", 2: "Аздаған көмекпен", 3: "Өз бетінше" },
  en: { 0: "Does not perform", 1: "With substantial help", 2: "With a little help", 3: "Independently" },
});

/** Подписи шкалы 0–3. */
export const SCORE_LABELS: ScoreLabels = Object.freeze(
  Object.defineProperty(
    {
      0: "Не выполняет",
      1: "С существенной помощью",
      2: "С небольшой помощью",
      3: "Самостоятельно",
    },
    "i18n",
    { value: SCORE_LABELS_I18N, enumerable: false },
  ) as ScoreLabels,
);

/** Текст пункта чек-листа на нужном языке (откат на ru). */
export function checklistText(item: ChecklistItem, lang: Lang = "ru"): string {
  return (lang !== "ru" ? item.i18n?.[lang] : undefined) || item.text;
}

/** Подпись балла 0–3 на нужном языке (откат на ru). */
export function scoreLabel(score: Score03, lang: Lang = "ru"): string {
  return (lang !== "ru" ? SCORE_LABELS.i18n[lang]?.[score] : undefined) || SCORE_LABELS[score];
}
