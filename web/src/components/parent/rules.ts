/**
 * Общие правила семьи (кабинет родителя, вкладка «Семья», приглашения) для форм (клиент) и DAL (сервер).
 * Без "server-only": лимиты нужны и полям ввода.
 */

/** Ссылка-приглашение родителя действует 7 дней и подходит для одного входа. */
export const INVITE_TTL_DAYS = 7;
/** Не больше 5 действующих приглашений на ребёнка: лишние ссылки — лишний риск. */
export const MAX_PENDING_INVITES = 5;
/** Ожидающие приглашения показываются специалисту 30 дней (в том числе истёкшие — их можно убрать). */
export const INVITE_LIST_DAYS = 30;

/** Заметка специалиста к заданию домой. */
export const HOME_NOTE_MAX = 300;
/** Не больше 8 активных заданий домой на ребёнка: родителю нужен короткий понятный список. */
export const MAX_ACTIVE_TASKS = 8;
/** Сколько последних отметок «сделали» показывать. */
export const MARKS_SHOWN = 6;

/** Ответ центра на запрос родителя (выгрузка или удаление данных). */
export const RESOLVE_COMMENT_MAX = 500;
/** Отклонить запрос можно только с объяснением для родителя. */
export const REJECT_COMMENT_MIN = 5;

/** Регистрация родителя по приглашению. */
export const PARENT_NAME_MIN = 2;
export const PARENT_NAME_MAX = 80;
export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 128;

/** Периоды отчёта в кабинете родителя (значения parseReportPeriod из lib/dal/reports.ts). */
export const PARENT_PERIODS = ["30", "90", "all"] as const;

/** Типы запросов законного представителя (DataRequest.type). */
export const DATA_REQUEST_TYPES = ["export", "delete"] as const;
export type DataRequestType = (typeof DATA_REQUEST_TYPES)[number];

/** Токен приглашения: 32 случайных байта в base64url (43 символа). В БД — только sha256. */
export const INVITE_TOKEN_RE = /^[A-Za-z0-9_-]{43}$/;

export function isInviteToken(value: unknown): value is string {
  return typeof value === "string" && INVITE_TOKEN_RE.test(value);
}

/** Первое слово имени (имя ребёнка на странице приглашения — без фамилии и прочего). */
export function firstName(displayName: string): string {
  const first = displayName.trim().split(/\s+/)[0] ?? "";
  return first || displayName.trim();
}

export type FamilyErrorCode =
  | "validation"
  | "stopped"
  | "archived"
  | "tooManyInvites"
  | "inviteGone"
  | "inviteExpired"
  | "inviteUsed"
  | "guardianGone"
  | "notHomeSafe"
  | "excluded"
  | "alreadyAssigned"
  | "tooManyTasks"
  | "taskGone"
  | "taskPaused"
  | "requestOpen"
  | "requestGone"
  | "headOnly"
  | "commentRequired";

/** Ожидаемая ошибка семьи: Server Action превращает её в понятное сообщение (parent.errors.<code>). */
export class FamilyError extends Error {
  readonly code: FamilyErrorCode;
  constructor(code: FamilyErrorCode) {
    super(code);
    this.code = code;
  }
}
