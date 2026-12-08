import type { ChecklistItem, Score03 } from "../types";
import { deepFreeze } from "./freeze";

/**
 * §3. 18 пунктов наблюдательного чек-листа, ДЕМО (заменяется авторскими материалами методики НУКС).
 * Это структурированное наблюдение специалиста, а не диагностический тест.
 */
export const CHECKLIST: readonly ChecklistItem[] = deepFreeze<ChecklistItem[]>([
  { id: "MOT1", domain: "MOT", text: "Стоит на одной ноге 10 секунд (каждая нога)", status: "demo" },
  { id: "MOT2", domain: "MOT", text: "Прыгает на двух ногах вперёд 5 раз подряд", status: "demo" },
  { id: "MOT3", domain: "MOT", text: "Идёт по линии «пятка к носку» 3 метра", status: "demo" },
  { id: "CRS1", domain: "CRS", text: "Перекрёстные касания «локоть — противоположное колено» 10 раз в ритме", status: "demo" },
  { id: "CRS2", domain: "CRS", text: "Ползёт на четвереньках с перекрёстной координацией рук и ног", status: "demo" },
  { id: "CRS3", domain: "CRS", text: "Выполняет разные движения правой и левой рукой одновременно", status: "demo" },
  { id: "FIN1", domain: "FIN", text: "Проба «кулак — ребро — ладонь» (3 цикла, каждая рука)", status: "demo" },
  { id: "FIN2", domain: "FIN", text: "Обводит фигуру по контуру, не выходя за линию", status: "demo" },
  { id: "FIN3", domain: "FIN", text: "Поочерёдно касается большим пальцем остальных («колечко»)", status: "demo" },
  { id: "ATT1", domain: "ATT", text: "Удерживает внимание на задании 3 минуты", status: "demo" },
  { id: "ATT2", domain: "ATT", text: "Находит заданный значок среди похожих (таблица 5×5)", status: "demo" },
  { id: "ATT3", domain: "ATT", text: "Переключается на новое правило задания", status: "demo" },
  { id: "MEM1", domain: "MEM", text: "Повторяет ряд из 4 слов", status: "demo" },
  { id: "MEM2", domain: "MEM", text: "Воспроизводит последовательность из 3 движений", status: "demo" },
  { id: "MEM3", domain: "MEM", text: "Запоминает расположение 4 картинок", status: "demo" },
  { id: "REG1", domain: "REG", text: "Выполняет двухшаговую инструкцию", status: "demo" },
  { id: "REG2", domain: "REG", text: "Останавливается по сигналу в игре «Замри»", status: "demo" },
  { id: "REG3", domain: "REG", text: "Дожидается своей очереди в совместной игре", status: "demo" },
]);

/** Подписи шкалы 0–3. */
export const SCORE_LABELS: Record<Score03, string> = {
  0: "Не выполняет",
  1: "С существенной помощью",
  2: "С небольшой помощью",
  3: "Самостоятельно",
};
