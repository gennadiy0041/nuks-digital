/**
 * Причина остановки упражнения на языке интерфейса — без движка, годится и для клиентских компонентов.
 *
 * В БД (LessonItem.stopReason) хранится русский канонический текст: стандартная причина (STOP_REASONS движка),
 * «причина: уточнение» или свободный текст специалиста (lib/dal/lessons.ts → composeStopReason). Переводится только
 * стандартная часть; уточнение и свободный текст остаются как введены.
 * `labels` — переводы стандартных причин, их готовит сервер (components/lesson/format.ts → stopReasonLabels).
 */
export type StopReasonLabels = Readonly<Record<string, string>>;

/** Подписи кнопок причин в окне «Стоп»: value — русский канонический текст (его и пишем в БД), label — перевод. */
export interface StopReasonOption {
  value: string;
  label: string;
}

function labelOf(labels: StopReasonLabels, key: string): string | undefined {
  return Object.hasOwn(labels, key) ? labels[key] : undefined;
}

export function displayStopReason(stored: string, labels: StopReasonLabels): string {
  const text = stored.trim();
  const whole = labelOf(labels, text);
  if (whole !== undefined) return whole;
  const sep = text.indexOf(": ");
  if (sep > 0) {
    const head = labelOf(labels, text.slice(0, sep));
    if (head !== undefined) return `${head}: ${text.slice(sep + 2)}`;
  }
  return stored;
}
