/**
 * Журнал действий человеческим языком: группы действий (фильтр) и краткое описание записи.
 * Без "server-only": группы нужны и клиентскому фильтру. Тексты — из messages/ru/cabinet.json (audit.*).
 */
import { exerciseText, getExercise, type Lang } from "@nuks/engine";

/** Группы для фильтра журнала: точные действия и/или префиксы (просмотры — отдельно, их много). */
export const ACTION_GROUPS: readonly { key: string; actions?: readonly string[]; prefixes?: readonly string[] }[] = [
  // Выгрузка и удаление данных ребёнка (data.*) — вместе с профилями детей.
  { key: "children", actions: ["child.create", "child.update", "child.archive", "child.transfer"], prefixes: ["data."] },
  { key: "views", actions: ["child.view"] },
  { key: "consent", prefixes: ["consent."] },
  { key: "assessment", prefixes: ["assessment."] },
  { key: "plan", prefixes: ["plan."] },
  { key: "lesson", prefixes: ["lesson.", "kid."] },
  { key: "system", prefixes: ["settings.", "account.", "demo."] },
];

export type ActionGroupKey = string;

export function isActionGroup(value: string | null | undefined): value is ActionGroupKey {
  return !!value && ACTION_GROUPS.some((g) => g.key === value);
}

export function groupFilter(group: ActionGroupKey): { actions: readonly string[]; prefixes: readonly string[] } {
  const g = ACTION_GROUPS.find((x) => x.key === group);
  return { actions: g?.actions ?? [], prefixes: g?.prefixes ?? [] };
}

/** Переводчик next-intl (серверный или клиентский) в минимальном виде. */
export interface Translate {
  (key: string, values?: Record<string, string | number>): string;
  has: (key: string) => boolean;
}

type Payload = Record<string, unknown>;

function asRecord(v: unknown): Payload {
  return v && typeof v === "object" && !Array.isArray(v) ? (v as Payload) : {};
}
function str(v: unknown): string | null {
  return typeof v === "string" && v.trim() !== "" ? v : null;
}
function num(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}
function strings(v: unknown): string[] {
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
}

function exId(v: unknown): string | null {
  const s = str(v);
  return s && getExercise(s) ? s : null;
}

function exerciseLabel(id: string, lang: Lang): string {
  const ex = getExercise(id);
  return `«${ex ? exerciseText(ex, lang).name : id}»`;
}

/** Заголовок записи: «Сохранена повторная оценка», «Упражнение возвращено раньше паузы» и т. п. */
export function auditLabel(entry: { action: string; payload: unknown }, t: Translate): string {
  const p = asRecord(entry.payload);
  if (entry.action === "child.update") {
    const kind = str(p.kind);
    if (kind === "pause.release") return t("audit.special.pauseRelease");
    if (kind === "unarchive") return t("audit.special.unarchive");
    const fields = strings(p.fields);
    if (fields.length === 1 && fields[0] === "blocked") return t("audit.special.blocked");
  }
  if (entry.action === "assessment.create") {
    const kind = str(p.kind);
    if (kind === "initial") return t("audit.special.assessmentInitial");
    if (kind === "repeat") return t("audit.special.assessmentRepeat");
  }
  if (entry.action === "consent.grant" && (num(p.superseded) ?? 0) > 0) return t("audit.special.consentRenewed");
  const key = `audit.actions.${entry.action}`;
  return t.has(key) ? t(key) : entry.action;
}

/** Подробности записи (для решений по AI-плану, оценок, согласий, настроек). Без персональных данных. */
export function auditDetails(entry: { action: string; payload: unknown }, t: Translate, lang: Lang = "ru"): string[] {
  const p = asRecord(entry.payload);
  const out: string[] = [];
  const label = (id: string) => exerciseLabel(id, lang);

  // from/to — только если это id упражнения из каталога (у lesson.cancel «from» — статус занятия)
  const from = exId(p.fromExercise) ?? exId(p.from) ?? exId(p.fromExerciseId);
  const to = exId(p.toExercise) ?? exId(p.to) ?? exId(p.toExerciseId);
  if (from && to) out.push(t("audit.details.replace", { from: label(from), to: label(to) }));
  else if (from) out.push(label(from));
  else if (to) out.push(label(to));

  const exerciseId = exId(p.exerciseId);
  if (exerciseId && exerciseId !== from && exerciseId !== to) out.push(label(exerciseId));

  const position = num(p.position);
  if (position !== null && entry.action.startsWith("plan.")) out.push(t("audit.details.position", { n: position + 1 }));

  if (p.all === true) out.push(t("audit.details.acceptedAll"));
  const list = strings(p.exercises).length ? strings(p.exercises) : strings(p.items);
  if (list.length && !exerciseId && !from && !to) out.push(t("audit.details.exerciseCount", { count: list.length }));
  if (p.refreshed === true) out.push(t("audit.details.refreshed"));
  if (p.rebuilt === true) out.push(t("audit.details.rebuilt"));
  if (p.undone === true) out.push(t("audit.details.undone"));

  if (entry.action === "child.view") {
    const page = str(p.page);
    const key = page ? `audit.pages.${page.replace(/\./g, "_")}` : null;
    if (key && t.has(key)) out.push(t("audit.details.page", { page: t(key) }));
  }
  if (entry.action === "kid.pair") {
    const mode = str(p.mode);
    const key = mode ? `audit.details.pair_${mode.replace(/-/g, "_")}` : null;
    if (key && t.has(key)) out.push(t(key));
  }
  if (entry.action === "lesson.complete") {
    const rated = num(p.rated);
    const stopped = num(p.stopped);
    if (rated !== null) out.push(t("audit.details.rated", { count: rated }));
    if (stopped) out.push(t("audit.details.stoppedCount", { count: stopped }));
    const xp = num(p.xp);
    if (xp !== null) out.push(t("audit.details.xp", { value: xp }));
  }

  const fields = strings(p.fields).filter((f) => f !== "blocked" || strings(p.fields).length > 1);
  if (fields.length) {
    const names = fields.map((f) => (t.has(`audit.fields.${f}`) ? t(`audit.fields.${f}`) : f));
    out.push(t("audit.details.fields", { list: names.join(", ") }));
  }
  const added = strings(p.blockedAdded);
  if (added.length) out.push(t("audit.details.blockedAdded", { list: added.map(label).join(", ") }));
  const removed = strings(p.blockedRemoved);
  if (removed.length) out.push(t("audit.details.blockedRemoved", { list: removed.map(label).join(", ") }));

  const reason = str(p.reason) ?? str(p.stopReason);
  if (reason) out.push(t("audit.details.reason", { reason }));

  if (entry.action.startsWith("consent.")) {
    const version = str(p.version);
    if (version) out.push(t("audit.details.consentVersion", { version }));
    if (typeof p.research === "boolean") out.push(t(p.research ? "audit.details.researchYes" : "audit.details.researchNo"));
  }

  if (entry.action === "settings.update") {
    const target = num(p.target);
    const minutes = num(p.sessionMin);
    if (target !== null) out.push(t("audit.details.target", { value: Math.round(target * 100) }));
    if (minutes !== null) out.push(t("audit.details.sessionMin", { value: minutes }));
  }

  if (entry.action === "data.export" && str(p.format) === "json") out.push(t("audit.details.exportJson"));
  if (entry.action === "data.delete") {
    const consents = num(p.consents);
    const assessments = num(p.assessments);
    const lessons = num(p.lessons);
    if (consents !== null && assessments !== null && lessons !== null) {
      out.push(t("audit.details.deleted", { consents, assessments, lessons }));
    }
    const journal = num(p.journal);
    if (journal) out.push(t("audit.details.journalCleared", { count: journal }));
  }

  if (entry.action === "child.update" && str(p.kind) === "unarchive") {
    const status = str(p.status);
    if (status === "stopped") out.push(t("audit.details.unarchivedStopped"));
  }

  const q = num(p.q);
  if (q !== null && entry.action.startsWith("lesson.")) out.push(t("audit.details.score", { q }));
  const engagement = num(p.engagement);
  if (engagement !== null && entry.action.startsWith("lesson.")) out.push(t("audit.details.engagement", { value: engagement }));

  return out;
}
