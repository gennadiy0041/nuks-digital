/**
 * Журнал действий человеческим языком: список действий, группы (фильтр), заголовок и подробности записи, подпись автора.
 * Без "server-only": группы нужны и клиентскому фильтру. Тексты — messages/<locale>/cabinet.json (audit.*), на языке
 * интерфейса; названия упражнений — из движка (exerciseText), стандартные причины остановки — stopReasonText.
 * Сохранённые данные (имена, должности, свободный текст причины) показываются как введены.
 */
import { STOP_REASONS, exerciseText, getExercise, stopReasonText, type Lang } from "@nuks/engine";
import { relationKey } from "@/components/parent/relation";

/**
 * Все действия журнала. Тип AuditAction (lib/audit.ts) выводится отсюда; у каждого действия есть подпись
 * в ru/kk/en и ровно одна группа фильтра (проверяет audit-format.test.ts, он же ищет новые действия в коде).
 */
export const AUDIT_ACTIONS = [
  "account.register",
  "demo.create",
  "child.create",
  "child.view",
  "child.update",
  "child.archive",
  "child.transfer",
  "consent.grant",
  "consent.revoke",
  "assessment.create",
  "plan.create",
  "plan.accept",
  "plan.replace",
  "plan.remove",
  "plan.restore",
  "plan.reset",
  "lesson.start",
  "lesson.result",
  "lesson.stop",
  "lesson.complete",
  "lesson.cancel",
  "kid.pair",
  "settings.update",
  "data.export",
  "data.delete",
  // Фаза 3: семья
  "parent.invite",
  "parent.accept",
  "parent.revoke",
  "parent.view",
  "homework.assign",
  "homework.remove",
  "homework.done",
  "data.request",
  "data.request.resolve",
  "report.pdf",
  // Фаза 3: команда центра и тариф
  "staff.invite",
  "staff.join",
  "staff.role",
  "staff.remove",
  "exercise.homeSafe",
  "plan.request",
  "plan.activate",
] as const;

export type AuditActionName = (typeof AUDIT_ACTIONS)[number];

/** Группы для фильтра журнала: точные действия и/или префиксы. Группы не пересекаются. */
export const ACTION_GROUPS: readonly { key: string; actions?: readonly string[]; prefixes?: readonly string[] }[] = [
  // Выгрузка и удаление данных ребёнка — вместе с профилями детей (запросы родителей на них — в «Семье»).
  { key: "children", actions: ["child.create", "child.update", "child.archive", "data.export", "data.delete"] },
  // Доступ к данным ребёнка: просмотры кабинета и скачанные PDF-отчёты (просмотры родителя — в «Семье»).
  { key: "views", actions: ["child.view", "report.pdf"] },
  { key: "consent", prefixes: ["consent."] },
  { key: "assessment", prefixes: ["assessment."] },
  // Решения по AI-плану — списком: plan.request / plan.activate (тариф) сюда не попадают.
  { key: "plan", actions: ["plan.create", "plan.accept", "plan.replace", "plan.remove", "plan.restore", "plan.reset"] },
  { key: "lesson", prefixes: ["lesson.", "kid."] },
  { key: "family", actions: ["data.request", "data.request.resolve"], prefixes: ["parent.", "homework."] },
  { key: "team", actions: ["plan.request", "plan.activate", "child.transfer"], prefixes: ["staff.", "exercise."] },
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

/** Группы, в которые попадает действие (по тем же правилам, что и запрос журнала). */
export function groupsOf(action: string): string[] {
  return ACTION_GROUPS.filter((g) => g.actions?.includes(action) || g.prefixes?.some((p) => action.startsWith(p))).map((g) => g.key);
}

/**
 * Ключ подписи действия в audit.actions: первая часть — раздел, остальные через «_»
 * («data.request.resolve» → «data.request_resolve»), чтобы «data.request» и «data.request.resolve» не конфликтовали.
 */
export function actionMessageKey(action: string): string {
  const [head, ...rest] = action.split(".");
  return rest.length ? `${head}.${rest.join("_")}` : head;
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

/** Название упражнения в кавычках языка: «…» (ru, kk), “…” (en). */
function exerciseLabel(id: string, lang: Lang): string {
  const ex = getExercise(id);
  const name = ex ? exerciseText(ex, lang).name : id;
  return lang === "en" ? `“${name}”` : `«${name}»`;
}

/** Подпись из словаря audit.<group>.<value> или null (неизвестное значение не показываем кодом). */
function known(t: Translate, group: string, value: unknown): string | null {
  const s = str(value);
  if (!s || !/^[A-Za-z0-9_-]+$/.test(s)) return null;
  const key = `audit.${group}.${s}`;
  return t.has(key) ? t(key) : null;
}

/** Кто сделал запись по смыслу действия: родитель или администратор платформы (null — по членству в центре). */
export type ActorHint = "parent" | "platformAdmin" | null;

/** Действия, которые делает только законный представитель (кабинет родителя). */
const PARENT_ACTIONS: ReadonlySet<string> = new Set(["parent.accept", "parent.view", "homework.done", "data.request"]);

export function actorHint(entry: { action: string; payload: unknown }): ActorHint {
  const by = str(asRecord(entry.payload).by);
  if (by === "platform-admin") return "platformAdmin";
  if (by === "parent" || PARENT_ACTIONS.has(entry.action)) return "parent";
  return null;
}

/** Автор записи для показа: участник команды, родитель, администратор платформы, бывший сотрудник. */
export type ActorKind = "member" | "parent" | "platformAdmin" | "former" | "unknown" | "system";

/** Подпись автора: «Айгерим (родитель)», «Администратор платформы», «Бекзат (не в команде)». */
export function actorLabel(kind: ActorKind, name: string | null, t: Translate): string {
  const n = name?.trim() || null;
  switch (kind) {
    case "system":
      return t("common.systemActor");
    case "platformAdmin":
      return t("audit.actors.platformAdmin");
    case "parent":
      return n ? t("audit.actors.parentNamed", { name: n }) : t("audit.actors.parent");
    case "former":
      return n ? t("audit.actors.former", { name: n }) : t("common.unknownActor");
    case "member":
      return n ?? t("common.unknownActor");
    default:
      return t("common.unknownActor");
  }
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
  if (entry.action === "parent.revoke") {
    const kind = str(p.kind);
    if (kind === "invite") return t("audit.special.parentInviteRevoked");
    if (kind === "guardian") return t("audit.special.parentAccessClosed");
  }
  if (entry.action === "staff.invite" && p.revoked === true) return t("audit.special.staffInviteRevoked");
  if (entry.action === "plan.request" && p.rejected === true) return t("audit.special.planRequestRejected");

  let label: string;
  if (entry.action === "consent.grant" && (num(p.superseded) ?? 0) > 0) label = t("audit.special.consentRenewed");
  else {
    const key = `audit.actions.${actionMessageKey(entry.action)}`;
    label = t.has(key) ? t(key) : entry.action;
  }
  // Согласие оформил или отозвал сам законный представитель в кабинете родителя
  if (entry.action.startsWith("consent.") && str(p.by) === "parent") return t("audit.special.byParent", { label });
  return label;
}

/** Подробности записи (решения по AI-плану, оценки, согласия, семья, команда, тариф). Без данных о здоровье ребёнка. */
export function auditDetails(entry: { action: string; payload: unknown }, t: Translate, lang: Lang = "ru"): string[] {
  const p = asRecord(entry.payload);
  const out: string[] = [];
  const label = (id: string) => exerciseLabel(id, lang);
  const push = (s: string | null) => {
    if (s) out.push(s);
  };

  // from/to — только если это id упражнения из каталога (у lesson.cancel «from» — статус занятия,
  // у child.transfer — специалисты, у staff.role — роли)
  const from = exId(p.fromExercise) ?? exId(p.from) ?? exId(p.fromExerciseId);
  const to = exId(p.toExercise) ?? exId(p.to) ?? exId(p.toExerciseId);
  if (from && to) out.push(t("audit.details.replace", { from: label(from), to: label(to) }));
  else if (from) out.push(label(from));
  else if (to) out.push(label(to));

  const exerciseId = exId(p.exerciseId);
  if (exerciseId && exerciseId !== from && exerciseId !== to) out.push(label(exerciseId));

  const position = num(p.position);
  if (position !== null && PLAN_DECISIONS.has(entry.action)) out.push(t("audit.details.position", { n: position + 1 }));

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
    if (str(p.via) === "tablet-code") out.push(t("audit.details.pair_tablet_code"));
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
  if (reason) out.push(t("audit.details.reason", { reason: reasonText(reason, lang) }));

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

  familyDetails(entry.action, p, t, push);
  teamDetails(entry.action, p, t, push);

  return out;
}

/**
 * Причина остановки: стандартная (STOP_REASONS, хранится по-русски) — на языке интерфейса, в том числе
 * с уточнением специалиста («сильная усталость: …» — уточнение как введено); свой текст — как есть.
 */
function reasonText(reason: string, lang: Lang): string {
  const base = STOP_REASONS.find((r) => reason.startsWith(`${r}: `));
  if (base) return `${stopReasonText(base, lang)}${reason.slice(base.length)}`;
  return stopReasonText(reason, lang);
}

/** Действия с AI-планом, у которых position — место упражнения в плане. */
const PLAN_DECISIONS: ReadonlySet<string> = new Set(["plan.accept", "plan.replace", "plan.remove", "plan.restore"]);

/** Период страницы или отчёта: «14», «30», «90» (дней) или «all». */
function periodText(value: unknown, t: Translate): string | null {
  const s = str(value) ?? (num(value) !== null ? String(value) : null);
  if (s === "all") return t("audit.details.periodAll");
  const days = s && /^\d{1,3}$/.test(s) ? Number(s) : null;
  return days ? t("audit.details.periodDays", { count: days }) : null;
}

function relationText(value: unknown, t: Translate): string | null {
  const s = str(value);
  return s ? t("audit.details.relation", { relation: t(`audit.relations.${relationKey(s)}`) }) : null;
}

function roleText(value: unknown, t: Translate): string | null {
  return known(t, "roles", value);
}

function planText(value: unknown, t: Translate): string | null {
  return known(t, "plans", value);
}

/** Семья: приглашения и доступ родителя, задания домой, запросы на данные, PDF-отчёты. */
function familyDetails(action: string, p: Payload, t: Translate, push: (s: string | null) => void) {
  switch (action) {
    case "parent.invite":
      push(relationText(p.relation, t));
      return;
    case "parent.accept":
      push(relationText(p.relation, t));
      if (p.newAccount === true) push(t("audit.details.newAccount"));
      if (p.alreadyGuardian === true) push(t("audit.details.alreadyGuardian"));
      return;
    case "parent.revoke":
      if (str(p.kind) === "guardian") push(relationText(p.relation, t));
      return;
    case "parent.view":
      push(periodText(p.period, t));
      return;
    case "homework.assign":
      if (p.withNote === true) push(t("audit.details.withNote"));
      return;
    case "homework.remove":
      if (str(p.cause) === "homeSafe.off") push(t("audit.details.homeSafeOff"));
      return;
    case "data.request":
      push(known(t, "requestTypes", p.type));
      return;
    case "data.request.resolve": {
      push(known(t, "requestTypes", p.type));
      push(known(t, "requestStatus", p.status));
      return;
    }
    case "report.pdf": {
      push(known(t, "audiences", p.audience));
      push(periodText(p.period, t));
      const language = known(t, "languages", p.locale);
      if (language) push(t("audit.details.language", { language }));
      return;
    }
  }
}

/** Команда центра, упражнения для дома, тариф, передача ребёнка. Имена специалистов — как в аккаунте. */
function teamDetails(action: string, p: Payload, t: Translate, push: (s: string | null) => void) {
  const role = (v: unknown) => {
    const r = roleText(v, t);
    return r ? t("audit.details.role", { role: r }) : null;
  };
  switch (action) {
    case "staff.invite":
      if (p.revoked === true) return;
      push(role(p.role));
      push(str(p.title));
      return;
    case "staff.join":
      push(str(p.name));
      push(role(p.role));
      push(str(p.title));
      if (p.newAccount === true) push(t("audit.details.newAccount"));
      return;
    case "staff.role": {
      const fromRole = roleText(p.from, t);
      const toRole = roleText(p.to, t);
      const name = str(p.name);
      if (fromRole && toRole) {
        push(name ? t("audit.details.roleChangeNamed", { name, from: fromRole, to: toRole }) : t("audit.details.roleChange", { from: fromRole, to: toRole }));
      } else push(name);
      return;
    }
    case "staff.remove":
      push(str(p.name));
      push(role(p.role));
      push(str(p.title));
      return;
    case "exercise.homeSafe": {
      if (typeof p.homeSafe === "boolean") push(t(p.homeSafe ? "audit.details.homeSafeYes" : "audit.details.homeSafeNo"));
      const n = num(p.tasksDeactivated);
      if (n) push(t("audit.details.tasksDeactivated", { count: n }));
      return;
    }
    case "plan.request": {
      const plan = planText(p.plan, t);
      if (plan) push(t("audit.details.plan", { plan }));
      return;
    }
    case "plan.activate": {
      const plan = planText(p.plan, t);
      const previous = planText(p.previousPlan, t);
      if (plan && previous && previous !== plan) push(t("audit.details.planChange", { from: previous, to: plan }));
      else if (plan) push(t("audit.details.plan", { plan }));
      return;
    }
    case "child.transfer": {
      const toName = str(p.toName);
      if (toName) {
        const fromName = str(p.fromName) ?? t("audit.details.noLead");
        push(t("audit.details.transfer", { from: fromName, to: toName }));
      }
      const moved = num(p.lessonsMoved);
      if (moved) push(t("audit.details.lessonsMoved", { count: moved }));
      return;
    }
  }
}
