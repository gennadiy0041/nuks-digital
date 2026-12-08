/**
 * Правила детского режима и мини-игр (общие для сервера и клиента).
 * Всё, что мигает или загорается, — не чаще 1 раза в секунду (порог безопасности — 3 вспышки в секунду).
 */

/** «Зоркий глаз» (go/no-go, §6.6): длительности показа и паузы. */
export const GONOGO_TIMING = {
  normal: { stimulusMs: 1400, blankMs: 800 },
  slow: { stimulusMs: 2200, blankMs: 800 },
} as const;
export type GoNoGoSpeed = keyof typeof GONOGO_TIMING;

/** Тренировка перед игрой: солнышко, облачко, солнышко (не записывается). */
export const GONOGO_PRACTICE: readonly boolean[] = [true, false, true];

/** «Светлячки» (поле 3×3): цепочка растёт после удачной попытки. */
export const FIREFLY_RULES = {
  cells: 9,
  startChain: 2,
  /** Игра заканчивается, когда цепочка из 7 повторена… */
  maxChain: 7,
  /** …или после 10 попыток… */
  maxAttempts: 10,
  /** …или после 2 промахов подряд на одной длине. */
  slipsToStop: 2,
  /** Светлячок горит ~0,7 с, пауза ~0,4 с: меньше 1 вспышки в секунду. */
  onMs: 700,
  gapMs: 400,
  /** Пауза перед показом цепочки. */
  leadMs: 900,
  /** Подсветка касания. */
  tapGlowMs: 380,
} as const;

/** Долгое нажатие на замок для выхода. */
export const EXIT_HOLD_MS = 2000;

/** Опрос состояния занятия: при ошибках пауза растёт, но не больше 5 с (лёгкий запрос, экран не должен отставать). */
export const POLL = { baseMs: 1500, maxMs: 5000 } as const;

/** Неотправленные «Готово!» и результаты игр: повтор с растущей паузой, пока не вернётся связь. */
export const OUTBOX = { retryBaseMs: 1000, retryMaxMs: 8000, waitMs: 4000 } as const;

/** Запрос, на который нет ответа дольше 8 с (зависшая сеть), обрываем и повторяем. */
export const REQUEST_TIMEOUT_MS = 8000;

/** Время показа похвалы после «Готово!». */
export const CHEER_MS = 1900;

/** Код подключения планшета: 8 цифр (10⁸ вариантов), действует 15 минут. */
export const PAIR_CODE_LENGTH = 8;
export const PAIR_CODE_TTL_MIN = 15;
