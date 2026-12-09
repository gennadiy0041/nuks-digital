import "server-only";
import { cache } from "react";
import {
  CATALOG,
  DOMAIN_CODES,
  exerciseText,
  getExercise,
  levelsFromModel,
  priorityDomains,
  type ChildModel,
  type DomainCode,
  type DomainLevels,
  type Lang,
} from "@nuks/engine";
import { z } from "zod";
import { auditDetails, auditLabel, type Translate } from "@/components/cabinet/audit-format";
import {
  CONSTRAINT_KEYS,
  GOAL_KEYS,
  GUARDIAN_MAX,
  GUARDIAN_MIN,
  NAME_MAX,
  NOTE_MAX,
  isAllowedAge,
  kzYearMonth,
  orderedUnique,
  sameChildName,
} from "@/components/cabinet/child-rules";
import { Prisma } from "@/generated/prisma/client";
import { logAudit, type AuditAction } from "@/lib/audit";
import { childScope, type AuthContext } from "@/lib/auth/context";
import { COACH_KEYS } from "@/lib/coaches";
import { CONSENT_VERSION, GUARDIAN_RELATIONS } from "@/lib/consent";
import { prisma } from "@/lib/db";
import { assertChildWritable, getAccessibleChild } from "@/lib/dal/access";
import { constraintKeySchema, goalKeySchema, isoDate, modelFromRow, toJson } from "@/lib/engine-adapter";
import { formatAgeText } from "@/lib/format";

/* ───────────────────────── Валидация ───────────────────────── */

export const childProfileInputSchema = z.object({
  displayName: z.string().trim().min(1).max(NAME_MAX),
  birthYear: z.number().int().min(1990).max(2100),
  birthMonth: z.number().int().min(1).max(12),
  goals: z.array(goalKeySchema).max(GOAL_KEYS.length),
  constraints: z.array(constraintKeySchema).max(CONSTRAINT_KEYS.length),
  note: z.string().trim().max(NOTE_MAX),
  coach: z.enum(COACH_KEYS),
});
export type ChildProfileInput = z.infer<typeof childProfileInputSchema>;

export const consentInputSchema = z.object({
  guardianName: z.string().trim().min(GUARDIAN_MIN).max(GUARDIAN_MAX),
  relation: z.enum(GUARDIAN_RELATIONS),
  processing: z.literal(true),
  research: z.boolean(),
});
export type ConsentInput = z.infer<typeof consentInputSchema>;

export const newChildInputSchema = z.object({ profile: childProfileInputSchema, consent: consentInputSchema });
export type NewChildInput = z.infer<typeof newChildInputSchema>;

/** Упражнения, которые специалист может исключить вручную (КС не цифруется и в список не входит). */
export const BLOCKABLE_IDS: readonly string[] = CATALOG.filter((ex) => !ex.manual).map((ex) => ex.id);

export const childEditInputSchema = childProfileInputSchema.extend({
  blocked: z.array(z.string().max(32)).max(CATALOG.length),
});
export type ChildEditInput = z.infer<typeof childEditInputSchema>;

const levelsSchema = z.object(
  Object.fromEntries(DOMAIN_CODES.map((d) => [d, z.number()])) as Record<DomainCode, z.ZodNumber>,
);

/* ───────────────────────── Ошибки записи ───────────────────────── */

export type ChildWriteErrorCode = "validation" | "age" | "stopped" | "archived" | "notPaused" | "forbidden" | "confirm";

/** Ошибка записи с кодом: Server Action превращает её в понятное сообщение. */
export class ChildWriteError extends Error {
  readonly code: ChildWriteErrorCode;
  constructor(code: ChildWriteErrorCode) {
    super(code);
    this.code = code;
  }
}

/** Запись только при действующем согласии и активном профиле (архив — отдельное сообщение). */
export function assertWritable(child: { status: string }) {
  if (child.status === "archived") throw new ChildWriteError("archived");
  if (child.status !== "active") throw new ChildWriteError("stopped");
  assertChildWritable(child);
}

/* ───────────────────────── Разбор JSON ───────────────────────── */

export function parseLevels(value: unknown): DomainLevels | null {
  const r = levelsSchema.safeParse(value);
  return r.success ? (r.data as DomainLevels) : null;
}

export function safeModel(row: Parameters<typeof modelFromRow>[0] | null | undefined): ChildModel | null {
  if (!row) return null;
  try {
    return modelFromRow(row);
  } catch {
    return null;
  }
}

export function exerciseName(id: string, lang: Lang = "ru"): string {
  const ex = getExercise(id);
  return ex ? exerciseText(ex, lang).name : id;
}

const STATUS_ORDER: Record<string, number> = { active: 0, stopped: 1, archived: 2 };

/* ───────────────────────── Список детей ───────────────────────── */

export interface ChildListItem {
  id: string;
  displayName: string;
  ageText: string;
  coach: string;
  goals: string[];
  constraints: string[];
  status: string;
  isDemo: boolean;
  levels: DomainLevels | null;
  lastLessonAt: Date | null;
  pausedCount: number;
}

/** Дети в контексте; ageText — на языке интерфейса (locale из getAppLocale()). */
export async function listChildren(ctx: AuthContext, now: Date, locale: string = "ru"): Promise<ChildListItem[]> {
  const rows = await prisma.child.findMany({
    where: { ...childScope(ctx) },
    include: {
      model: true,
      lessons: {
        where: { status: "completed" },
        orderBy: [{ completedAt: "desc" }],
        take: 1,
        select: { completedAt: true, plannedFor: true },
      },
    },
  });
  return rows
    .map((row) => {
      const model = safeModel(row.model);
      const last = row.lessons[0];
      return {
        id: row.id,
        displayName: row.displayName,
        ageText: formatAgeText(row.birthYear, row.birthMonth, now, locale),
        coach: row.coach,
        goals: row.goals,
        constraints: row.constraints,
        status: row.status,
        isDemo: row.isDemo,
        levels: model ? levelsFromModel(model) : null,
        lastLessonAt: last ? (last.completedAt ?? last.plannedFor) : null,
        pausedCount: model ? Object.values(model.stop).filter((s) => s.remaining > 0).length : 0,
      };
    })
    .sort(
      (a, b) =>
        (STATUS_ORDER[a.status] ?? 3) - (STATUS_ORDER[b.status] ?? 3) ||
        a.displayName.localeCompare(b.displayName, "ru"),
    );
}

/* ───────────────────────── Профиль ───────────────────────── */

/** Ребёнок и последнее согласие (общая шапка страниц ребёнка). Чужой ребёнок → 404. Кэш на время запроса. */
export const getChildHeader = cache(async (ctx: AuthContext, childId: string) => {
  const child = await getAccessibleChild(ctx, childId);
  const consent = await prisma.consent.findFirst({
    where: { childId: child.id },
    orderBy: { grantedAt: "desc" },
  });
  return { child, consent };
});

export interface LessonSummaryRow {
  id: string;
  status: string;
  plannedFor: Date;
  completedAt: Date | null;
  exerciseCount: number;
  stoppedCount: number;
  avgQ: number | null;
}

function lessonSummary(lesson: {
  id: string;
  status: string;
  plannedFor: Date;
  completedAt: Date | null;
  items: { removed: boolean; q: number | null; stopped: boolean }[];
}): LessonSummaryRow {
  const items = lesson.items.filter((i) => !i.removed);
  const scored = items.filter((i) => !i.stopped && i.q !== null) as { q: number }[];
  return {
    id: lesson.id,
    status: lesson.status,
    plannedFor: lesson.plannedFor,
    completedAt: lesson.completedAt,
    exerciseCount: items.length,
    stoppedCount: items.filter((i) => i.stopped).length,
    avgQ: scored.length ? scored.reduce((s, i) => s + i.q, 0) / scored.length : null,
  };
}

export interface PauseRow {
  exerciseId: string;
  name: string;
  date: string;
  reason: string;
  remaining: number;
}

export async function getChildProfile(ctx: AuthContext, childId: string, lang: Lang = "ru") {
  const { child, consent } = await getChildHeader(ctx, childId);
  const itemSelect = { select: { removed: true, q: true, stopped: true } } as const;
  const [modelRow, assessmentRows, recentRows, upcomingRow, completedCount] = await Promise.all([
    prisma.childModel.findUnique({ where: { childId: child.id } }),
    prisma.assessment.findMany({ where: { childId: child.id }, orderBy: { createdAt: "asc" } }),
    prisma.lesson.findMany({
      where: { childId: child.id, status: "completed" },
      orderBy: [{ completedAt: "desc" }],
      take: 5,
      include: { items: itemSelect },
    }),
    prisma.lesson.findFirst({
      where: { childId: child.id, status: { in: ["active", "planned"] } },
      orderBy: [{ plannedFor: "asc" }],
      include: { items: itemSelect },
    }),
    prisma.lesson.count({ where: { childId: child.id, status: "completed" } }),
  ]);

  const model = safeModel(modelRow);
  const levels = model ? levelsFromModel(model) : null;
  const assessments = assessmentRows.map((a) => ({
    id: a.id,
    kind: a.kind,
    createdAt: a.createdAt,
    levels: parseLevels(a.levels),
    levelsAfter: parseLevels(a.levelsAfter),
  }));
  const firstLevels = assessments[0]?.levels ?? null;
  const pauses: PauseRow[] = model
    ? Object.entries(model.stop)
        .filter(([, s]) => s.remaining > 0)
        .map(([exerciseId, s]) => ({ exerciseId, name: exerciseName(exerciseId, lang), date: s.date, reason: s.reason, remaining: s.remaining }))
        .sort((a, b) => b.date.localeCompare(a.date))
    : [];

  return {
    child,
    consent,
    model,
    levels,
    firstLevels,
    priorities: levels ? priorityDomains(levels) : [],
    assessments,
    recentLessons: recentRows.map(lessonSummary),
    upcoming: upcomingRow ? lessonSummary(upcomingRow) : null,
    completedCount,
    pauses,
    blocked: child.blocked.map((id) => ({ id, name: exerciseName(id, lang) })),
  };
}

export async function getChildForEdit(ctx: AuthContext, childId: string) {
  const { child } = await getChildHeader(ctx, childId);
  const consents = await prisma.consent.findMany({
    where: { childId: child.id },
    orderBy: { grantedAt: "desc" },
    take: 10,
  });
  return { child, activeConsent: consents.find((c) => !c.revokedAt) ?? null, consents };
}

/* ───────────────────────── Запись ───────────────────────── */

function cleanProfile(p: ChildProfileInput) {
  return {
    displayName: p.displayName.trim(),
    birthYear: p.birthYear,
    birthMonth: p.birthMonth,
    goals: orderedUnique(p.goals, GOAL_KEYS),
    constraints: orderedUnique(p.constraints, CONSTRAINT_KEYS),
    note: p.note.trim() ? p.note.trim() : null,
    coach: p.coach,
  };
}

/** Новый ребёнок + согласие законного представителя одной транзакцией. Возвращает id ребёнка. */
export async function createChild(ctx: AuthContext, input: NewChildInput, now: Date): Promise<string> {
  const parsed = newChildInputSchema.safeParse(input);
  if (!parsed.success) throw new ChildWriteError("validation");
  const { profile, consent } = parsed.data;
  if (!isAllowedAge(profile.birthYear, profile.birthMonth, kzYearMonth(now))) throw new ChildWriteError("age");

  const child = await prisma.$transaction(async (tx) => {
    const created = await tx.child.create({
      data: {
        organizationId: ctx.org.id,
        specialistId: ctx.member.id,
        ...cleanProfile(profile),
        blocked: [],
        status: "active",
      },
    });
    await tx.consent.create({
      data: {
        childId: created.id,
        version: CONSENT_VERSION,
        guardianName: consent.guardianName.trim(),
        relation: consent.relation,
        processing: true,
        research: consent.research,
        recordedById: ctx.user.id,
      },
    });
    return created;
  });

  await logAudit(ctx, "child.create", { childId: child.id });
  await logAudit(ctx, "consent.grant", {
    childId: child.id,
    payload: { version: CONSENT_VERSION, research: consent.research },
  });
  return child.id;
}

/** Изменение профиля и списка исключённых упражнений. В журнал — только названия изменённых полей. */
export async function updateChild(ctx: AuthContext, childId: string, input: ChildEditInput, now: Date) {
  const parsed = childEditInputSchema.safeParse(input);
  if (!parsed.success) throw new ChildWriteError("validation");
  const child = await getAccessibleChild(ctx, childId);
  assertWritable(child);

  const next = cleanProfile(parsed.data);
  const blocked = orderedUnique(parsed.data.blocked, BLOCKABLE_IDS);
  const birthChanged = next.birthYear !== child.birthYear || next.birthMonth !== child.birthMonth;
  if (birthChanged && !isAllowedAge(next.birthYear, next.birthMonth, kzYearMonth(now))) {
    throw new ChildWriteError("age");
  }

  const same = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((v, i) => v === b[i]);
  const changed: string[] = [];
  if (next.displayName !== child.displayName) changed.push("displayName");
  if (birthChanged) changed.push("birth");
  if (!same(next.goals, child.goals)) changed.push("goals");
  if (!same(next.constraints, child.constraints)) changed.push("constraints");
  if ((next.note ?? "") !== (child.note ?? "")) changed.push("note");
  if (next.coach !== child.coach) changed.push("coach");
  if (!same(blocked, child.blocked)) changed.push("blocked");
  if (changed.length === 0) return { changed };

  await prisma.child.update({
    where: { id: child.id, organizationId: ctx.org.id },
    data: { ...next, blocked },
  });
  await logAudit(ctx, "child.update", {
    childId: child.id,
    payload: {
      fields: changed,
      ...(changed.includes("blocked")
        ? {
            blockedAdded: blocked.filter((id) => !child.blocked.includes(id)),
            blockedRemoved: child.blocked.filter((id) => !blocked.includes(id)),
          }
        : {}),
    },
  });
  return { changed };
}

/** Отзыв согласия: обработка останавливается (child.status = "stopped"), история сохраняется. */
export async function revokeConsent(ctx: AuthContext, childId: string) {
  const child = await getAccessibleChild(ctx, childId);
  const now = new Date();
  const revoked = await prisma.$transaction(async (tx) => {
    const r = await tx.consent.updateMany({ where: { childId: child.id, revokedAt: null }, data: { revokedAt: now } });
    if (child.status === "active") {
      await tx.child.update({ where: { id: child.id, organizationId: ctx.org.id }, data: { status: "stopped" } });
    }
    return r.count;
  });
  await logAudit(ctx, "consent.revoke", { childId: child.id, payload: { revoked } });
}

/** Новое согласие: предыдущие действующие закрываются, остановленная обработка возобновляется. */
export async function grantConsent(ctx: AuthContext, childId: string, input: ConsentInput) {
  const parsed = consentInputSchema.safeParse(input);
  if (!parsed.success) throw new ChildWriteError("validation");
  const child = await getAccessibleChild(ctx, childId);
  const now = new Date();
  const superseded = await prisma.$transaction(async (tx) => {
    const prev = await tx.consent.updateMany({ where: { childId: child.id, revokedAt: null }, data: { revokedAt: now } });
    await tx.consent.create({
      data: {
        childId: child.id,
        version: CONSENT_VERSION,
        guardianName: parsed.data.guardianName.trim(),
        relation: parsed.data.relation,
        processing: true,
        research: parsed.data.research,
        recordedById: ctx.user.id,
        grantedAt: now,
      },
    });
    if (child.status === "stopped") {
      await tx.child.update({ where: { id: child.id, organizationId: ctx.org.id }, data: { status: "active" } });
    }
    return prev.count;
  });
  await logAudit(ctx, "consent.grant", {
    childId: child.id,
    payload: { version: CONSENT_VERSION, research: parsed.data.research, superseded },
  });
}

export async function archiveChild(ctx: AuthContext, childId: string) {
  const child = await getAccessibleChild(ctx, childId);
  if (child.status === "archived") return;
  await prisma.child.update({ where: { id: child.id, organizationId: ctx.org.id }, data: { status: "archived" } });
  await logAudit(ctx, "child.archive", { childId: child.id });
}

/** Возврат из архива: при действующем согласии — в работу, иначе обработка остаётся остановленной. */
export async function unarchiveChild(ctx: AuthContext, childId: string): Promise<string> {
  const child = await getAccessibleChild(ctx, childId);
  if (child.status !== "archived") return child.status;
  const active = await prisma.consent.findFirst({ where: { childId: child.id, revokedAt: null, processing: true } });
  const status = active ? "active" : "stopped";
  await prisma.child.update({ where: { id: child.id, organizationId: ctx.org.id }, data: { status } });
  await logAudit(ctx, "child.update", { childId: child.id, payload: { kind: "unarchive", status } });
  return status;
}

/** «Вернуть раньше»: только специалист снимает паузу после стоп-сигнала (stop.remaining = 0). */
export async function releasePause(ctx: AuthContext, childId: string, exerciseId: string) {
  const child = await getAccessibleChild(ctx, childId);
  assertWritable(child);
  // Только упражнения каталога и только собственные ключи записи: «constructor», «__proto__», «toString»
  // нашлись бы в прототипе объекта и испортили бы модель ребёнка (её потом не прочитать).
  if (!getExercise(exerciseId)) throw new ChildWriteError("notPaused");
  const row = await prisma.childModel.findUnique({ where: { childId: child.id } });
  const model = safeModel(row);
  const rec = model && Object.hasOwn(model.stop, exerciseId) ? model.stop[exerciseId] : undefined;
  if (!model || !rec || rec.remaining <= 0) throw new ChildWriteError("notPaused");
  // Новый объект без обращений к прототипу (Object.fromEntries создаёт собственные свойства).
  const stop = Object.fromEntries(
    Object.entries(model.stop).map(([id, s]) => [id, id === exerciseId ? { ...s, remaining: 0 } : s]),
  );
  await prisma.childModel.update({ where: { childId: child.id }, data: { stop: toJson(stop) } });
  await logAudit(ctx, "child.update", {
    childId: child.id,
    payload: { kind: "pause.release", exerciseId, remainingBefore: rec.remaining },
  });
}

/* ───────────────────────── Выгрузка и удаление по запросу ───────────────────────── */

export interface ChildDataFile {
  fileName: string;
  content: string;
}

/** Имя файла без символов, недопустимых в Windows, macOS и Linux. */
function safeFileName(name: string): string {
  const clean = name
    .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, "_")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 120);
  return clean || "nuks-export";
}

/**
 * Имена авторов записей журнала. Автор — не только сотрудник центра: законный представитель (родитель из
 * child_guardian) и бывший сотрудник (членства уже нет, учётная запись осталась) тоже пишут в журнал, и у всех них
 * имя — в учётной записи (user.name). Идентификаторы передаются только из журнала своего центра (organizationId),
 * поэтому чужих людей здесь нет. Учётная запись удалена — имени в карте нет (вызывающий пишет «Пользователь»).
 */
export async function auditActorNames(actorIds: readonly (string | null)[]): Promise<Map<string, string>> {
  const ids = [...new Set(actorIds.filter((x): x is string => !!x))];
  if (ids.length === 0) return new Map();
  const users = await prisma.user.findMany({ where: { id: { in: ids } }, select: { id: true, name: true } });
  return new Map(users.filter((u) => u.name.trim()).map((u) => [u.id, u.name.trim()]));
}

/**
 * Выгрузка всех данных ребёнка одним JSON-файлом по запросу законного представителя (PROMPT §10):
 * профиль, согласия, оценки, цифровой профиль, занятия с результатами и решениями по плану, журнал действий.
 * Без служебных секретов (токен и код детского экрана). Сама выгрузка пишется в журнал.
 */
export async function exportChildData(
  ctx: AuthContext,
  childId: string,
  now: Date,
  t: Translate,
  lang: Lang = "ru",
): Promise<ChildDataFile> {
  const child = await getAccessibleChild(ctx, childId);
  const [consents, assessments, modelRow, lessons, journal] = await Promise.all([
    prisma.consent.findMany({ where: { childId: child.id }, orderBy: { grantedAt: "asc" } }),
    prisma.assessment.findMany({ where: { childId: child.id }, orderBy: { createdAt: "asc" } }),
    prisma.childModel.findUnique({ where: { childId: child.id } }),
    prisma.lesson.findMany({
      where: { childId: child.id },
      orderBy: [{ plannedFor: "asc" }, { createdAt: "asc" }],
      select: {
        status: true,
        plannedFor: true,
        startedAt: true,
        completedAt: true,
        note: true,
        plan: true,
        modelBefore: true,
        modelAfter: true,
        outcome: true,
        items: {
          orderBy: { position: "asc" },
          select: {
            position: true,
            exerciseId: true,
            role: true,
            source: true,
            decision: true,
            predicted: true,
            score: true,
            reasons: true,
            adaptations: true,
            removed: true,
            q: true,
            engagement: true,
            note: true,
            stopped: true,
            stopReason: true,
            gameMetrics: true,
            kidDoneAt: true,
            completedAt: true,
          },
        },
        decisions: {
          orderBy: { createdAt: "asc" },
          select: { type: true, position: true, fromExercise: true, toExercise: true, createdAt: true },
        },
      },
    }),
    prisma.auditLog.findMany({
      where: { organizationId: ctx.org.id, childId: child.id },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      select: { createdAt: true, action: true, payload: true, actorId: true },
    }),
  ]);

  const actorName = await auditActorNames(journal.map((e) => e.actorId));
  const model = safeModel(modelRow);

  const data = {
    format: "nuks-digital/child-data",
    version: 1,
    exportedAt: now.toISOString(),
    notice: t("dataRights.fileNotice"),
    organization: ctx.org.name,
    child: {
      id: child.id,
      displayName: child.displayName,
      birthYear: child.birthYear,
      birthMonth: child.birthMonth,
      goals: child.goals,
      constraints: child.constraints,
      excludedExercises: child.blocked.map((id) => ({ id, name: exerciseName(id, lang) })),
      note: child.note,
      favoriteCoach: child.coach,
      status: child.status,
      demo: child.isDemo,
      createdAt: child.createdAt,
      updatedAt: child.updatedAt,
    },
    consents: consents.map((c) => ({
      version: c.version,
      guardianName: c.guardianName,
      relation: c.relation,
      processing: c.processing,
      research: c.research,
      grantedAt: c.grantedAt,
      revokedAt: c.revokedAt,
    })),
    assessments: assessments.map((a) => ({
      kind: a.kind,
      createdAt: a.createdAt,
      scores: a.scores,
      levels: a.levels,
      levelsAfter: a.levelsAfter,
    })),
    digitalProfile: modelRow
      ? {
          levels: model ? levelsFromModel(model) : null,
          theta: modelRow.theta,
          delta: modelRow.delta,
          pauses: modelRow.stop,
          xp: modelRow.xp,
          badges: modelRow.badges,
          counts: modelRow.counts,
          updatedAt: modelRow.updatedAt,
        }
      : null,
    lessons: lessons.map((l) => ({
      status: l.status,
      plannedFor: l.plannedFor,
      startedAt: l.startedAt,
      completedAt: l.completedAt,
      note: l.note,
      items: l.items.map((i) => ({ ...i, exerciseName: exerciseName(i.exerciseId, lang) })),
      planDecisions: l.decisions,
      aiPlan: l.plan,
      modelBefore: l.modelBefore,
      modelAfter: l.modelAfter,
      outcome: l.outcome,
    })),
    journal: journal.map((e) => ({
      at: e.createdAt,
      action: e.action,
      label: auditLabel(e, t),
      details: auditDetails(e, t, lang),
      by: e.actorId ? (actorName.get(e.actorId) ?? t("common.unknownActor")) : t("common.systemActor"),
    })),
  };

  await logAudit(ctx, "data.export", { childId: child.id, payload: { format: "json" } });
  return {
    fileName: `${safeFileName(t("dataRights.fileName", { name: child.displayName, date: isoDate(now) }))}.json`,
    content: JSON.stringify(data, null, 2),
  };
}

/**
 * Полное удаление данных ребёнка по запросу законного представителя (PROMPT §10). Только руководитель или старший
 * специалист и только с подтверждением именем ребёнка. Каскадом удаляются согласия, оценки, цифровой профиль,
 * занятия с результатами и решениями по плану. Журнал остаётся (кто, когда и что делал), но из записей о ребёнке
 * убираются подробности (уровни, оценки, причины остановок). Запись об удалении — без личных данных, только счётчики.
 */
export async function deleteChildData(ctx: AuthContext, childId: string, confirmName: string): Promise<void> {
  if (!ctx.isHead) throw new ChildWriteError("forbidden");
  const child = await getAccessibleChild(ctx, childId);
  if (!sameChildName(confirmName, child.displayName)) throw new ChildWriteError("confirm");
  const action: AuditAction = "data.delete";

  await prisma.$transaction(async (tx) => {
    const [consents, assessments, lessons] = await Promise.all([
      tx.consent.count({ where: { childId: child.id } }),
      tx.assessment.count({ where: { childId: child.id } }),
      tx.lesson.count({ where: { childId: child.id } }),
    ]);
    const journal = await tx.auditLog.updateMany({
      where: { organizationId: ctx.org.id, childId: child.id },
      data: { payload: Prisma.DbNull },
    });
    await tx.child.delete({ where: { id: child.id, organizationId: ctx.org.id } });
    // Запись об удалении — в той же транзакции: удалить данные без следа в журнале нельзя.
    await tx.auditLog.create({
      data: {
        organizationId: ctx.org.id,
        actorId: ctx.user.id,
        childId: child.id,
        action,
        payload: { consents, assessments, lessons, journal: journal.count },
      },
    });
  });
}
