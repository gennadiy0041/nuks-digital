import "server-only";
import {
  CATALOG,
  STOP_REASONS,
  alternativesFor,
  applySessionResults,
  averageLevel,
  buildPlan,
  difficultyZone,
  getExercise,
  levelsFromModel,
  priorityDomains,
  type Candidate,
  type ChildModel,
  type GameMetrics,
  type ItemResult,
  type Plan,
  type PlanInput,
  type PlanItem,
  type PlanRole,
  type Reason,
} from "@nuks/engine";
import type { Child, LessonItem, Prisma } from "@/generated/prisma/client";
import { logAudit } from "@/lib/audit";
import { childScope, type AuthContext } from "@/lib/auth/context";
import { assertChildWritable, getAccessibleChild, getAccessibleLesson } from "@/lib/dal/access";
import { getSettings, type SpecialistSettingsView } from "@/lib/dal/settings";
import { prisma } from "@/lib/db";
import {
  buildPlanInput,
  historyFromLessons,
  isoDate,
  itemResultFromRow,
  modelFromRow,
  modelToRow,
  planFromJson,
  toJson,
} from "@/lib/engine-adapter";

/**
 * Занятие: AI-план, решения специалиста по плану, проведение и итоги (§6.2–§6.5 спецификации).
 *
 * Контракт `lesson.currentIndex` — общий с детским экраном (lib/kid/types.ts): это `LessonItem.position` текущей
 * станции; текущая станция — первый НЕубранный пункт с position ≥ currentIndex, если такого нет — маршрут пройден.
 * Детский экран тоже двигает currentIndex («Готово», выбор станции на карте).
 */

/* ───────────────────────── ошибки ───────────────────────── */

export type LessonErrorCode =
  | "notPlanned"
  | "notActive"
  | "alreadyFinished"
  | "itemNotFound"
  | "itemRemoved"
  | "alternativeNotAllowed"
  | "emptyPlan"
  | "nothingRated"
  | "needsAssessment"
  | "invalidReason";

/** Ошибка предметной логики: специалисту показывается понятный текст (messages lesson.errors.<code>). */
export class LessonActionError extends Error {
  readonly code: LessonErrorCode;
  constructor(code: LessonErrorCode) {
    super(code);
    this.name = "LessonActionError";
    this.code = code;
  }
}

/* ───────────────────────── помощники ───────────────────────── */

type ItemLike = Pick<LessonItem, "position" | "removed">;

function byPosition(a: ItemLike, b: ItemLike): number {
  return a.position - b.position;
}

/** Неубранные пункты по порядку — это и есть станции занятия. */
export function activeItemsOf<T extends ItemLike>(items: readonly T[]): T[] {
  return items.filter((i) => !i.removed).sort(byPosition);
}

/** Текущая станция по контракту currentIndex: первый неубранный пункт с position ≥ currentIndex (или null). */
export function currentStationOf<T extends ItemLike>(items: readonly T[], currentIndex: number): T | null {
  return activeItemsOf(items).find((i) => i.position >= currentIndex) ?? null;
}

function reasonsOf(value: unknown): Reason[] {
  return Array.isArray(value) ? (value as Reason[]) : [];
}

function toPlanItem(i: LessonItem): PlanItem {
  return {
    exerciseId: i.exerciseId,
    role: i.role as PlanRole,
    P: i.predicted,
    score: i.score,
    reasons: reasonsOf(i.reasons),
    adaptations: reasonsOf(i.adaptations),
  };
}

/** Текущий план: снимок AI-плана с пунктами из БД (включая убранные — чтобы альтернативы не дублировали их). */
function currentPlanOf(stored: Plan, items: readonly LessonItem[]): Plan {
  return { ...stored, items: [...items].sort(byPosition).map(toPlanItem) };
}

function itemsFromPlan(plan: Plan): Prisma.LessonItemCreateWithoutLessonInput[] {
  return plan.items.map((it, position) => ({
    position,
    exerciseId: it.exerciseId,
    role: it.role,
    source: "ai",
    decision: "pending",
    predicted: it.P,
    score: it.score,
    reasons: toJson(it.reasons),
    adaptations: toJson(it.adaptations),
  }));
}

/**
 * Отпечаток плана: если он изменился, профиль или настройки поменялись после составления плана.
 * Только массивы и скаляры: JSONB в Postgres переставляет ключи объектов, сравнивать объекты строкой нельзя.
 */
function planSignature(plan: Plan): string {
  const d = plan.stages.data;
  return JSON.stringify([
    plan.items.map((it) => [it.exerciseId, it.role, Math.round(it.P * 1e6)]),
    plan.excluded.map((e) => [e.exerciseId, e.reasons.map((r) => r.code)]),
    [d.assessments, d.sessions, d.results],
    plan.stages.difficulty.target,
    plan.limitMin,
  ]);
}

function sameSignature(stored: unknown, signature: string): boolean {
  try {
    return planSignature(planFromJson(stored)) === signature;
  } catch {
    return false;
  }
}

/** Объяснение для альтернативы (кандидата): домен, сложность и история — те же шаблоны, что у AI-плана. */
export function candidateReasons(c: Candidate, input: PlanInput): Reason[] {
  const levels = levelsFromModel(input.model);
  const priorities = priorityDomains(levels, 2);
  const domain: Record<string, string | number | boolean> = { domain: c.mainDomain, level: levels[c.mainDomain] };
  if (priorities.includes(c.mainDomain)) {
    domain.priority = true;
    domain.avg = averageLevel(levels);
  }
  const z = difficultyZone(c.P, input.settings.target);
  return [
    { code: "why.domain", params: domain },
    {
      code: "why.difficulty",
      params: { diff: getExercise(c.exerciseId)?.difficulty ?? 0, p: z.p, zone: z.zone, lo: z.lo, hi: z.hi },
    },
    { code: "why.history", params: { kind: c.varietyKind } },
    ...c.adaptations,
  ];
}

/* ───────────────────────── контекст AI-модуля ───────────────────────── */

export interface PlanContext {
  model: ChildModel;
  input: PlanInput;
  settings: SpecialistSettingsView;
}

/** Модель, история, настройки и число оценок ребёнка → вход движка. null — оценки ещё не было. */
async function loadPlanContext(ctx: AuthContext, child: Child, now: Date): Promise<PlanContext | null> {
  const [modelRow, completed, assessmentsCount, settings] = await Promise.all([
    prisma.childModel.findUnique({ where: { childId: child.id } }),
    prisma.lesson.findMany({
      where: { childId: child.id, status: "completed" },
      select: { status: true, completedAt: true, plannedFor: true, items: true },
    }),
    prisma.assessment.count({ where: { childId: child.id } }),
    getSettings(ctx),
  ]);
  if (!modelRow) return null;
  const model = modelFromRow(modelRow);
  const input = buildPlanInput({
    child,
    model,
    history: historyFromLessons(completed),
    settings,
    assessmentsCount,
    now,
  });
  return { model, input, settings };
}

const planInclude = {
  items: { orderBy: { position: "asc" } },
  decisions: { orderBy: { createdAt: "asc" } },
} as const satisfies Prisma.LessonInclude;

/* ───────────────────────── AI-план ───────────────────────── */

export type PlannedLessonResult =
  | { needsAssessment: true; child: Child }
  | {
      needsAssessment: false;
      child: Child;
      lesson: Prisma.LessonGetPayload<{ include: typeof planInclude }>;
      context: PlanContext;
      /** План составлен по прежнему профилю, а специалист уже принимал решения: предложить «Пересобрать план». */
      stale: boolean;
    };

/**
 * Занятие, к которому относится AI-план ребёнка: идущее (active) или ближайшее запланированное; если нет — создаётся
 * из buildPlan. Запланированный план без решений специалиста тихо обновляется, если профиль изменился
 * (например, после повторной оценки). Создание сериализовано advisory-блокировкой по ребёнку — без дублей.
 */
export async function getOrCreatePlannedLesson(ctx: AuthContext, childId: string): Promise<PlannedLessonResult> {
  const child = await getAccessibleChild(ctx, childId);
  assertChildWritable(child);
  const now = new Date();
  const context = await loadPlanContext(ctx, child, now);
  if (!context) return { needsAssessment: true, child };

  const fresh = buildPlan(context.input);
  const signature = planSignature(fresh);

  const result = await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${child.id}))`;
    const existing =
      (await tx.lesson.findFirst({
        where: { childId: child.id, status: "active" },
        orderBy: { startedAt: "desc" },
        include: planInclude,
      })) ??
      (await tx.lesson.findFirst({
        where: { childId: child.id, status: "planned" },
        orderBy: { plannedFor: "asc" },
        include: planInclude,
      }));

    if (!existing) {
      const lesson = await tx.lesson.create({
        data: {
          childId: child.id,
          specialistUserId: ctx.user.id,
          status: "planned",
          plannedFor: now,
          plan: toJson(fresh),
          modelBefore: toJson(context.model),
          items: { create: itemsFromPlan(fresh) },
        },
        include: planInclude,
      });
      return { lesson, change: "created" as const, stale: false };
    }
    if (existing.status !== "planned" || sameSignature(existing.plan, signature)) {
      return { lesson: existing, change: null, stale: false };
    }
    if (existing.decisions.length === 0) {
      const lesson = await tx.lesson.update({
        where: { id: existing.id },
        data: {
          plan: toJson(fresh),
          modelBefore: toJson(context.model),
          currentIndex: 0,
          items: { deleteMany: {}, create: itemsFromPlan(fresh) },
        },
        include: planInclude,
      });
      return { lesson, change: "refreshed" as const, stale: false };
    }
    return { lesson: existing, change: null, stale: true };
  });

  if (result.change) {
    await logAudit(ctx, "plan.create", {
      childId: child.id,
      payload: {
        lessonId: result.lesson.id,
        refreshed: result.change === "refreshed",
        items: result.lesson.items.map((i) => i.exerciseId),
      },
    });
  }
  return { needsAssessment: false, child, lesson: result.lesson, context, stale: result.stale };
}

/** Альтернативы для каждого неубранного пункта плана (до 4, того же типа, без нарушений безопасности). */
export function alternativesByItem(
  input: PlanInput,
  storedPlan: unknown,
  items: readonly LessonItem[],
): Map<string, Candidate[]> {
  const plan = currentPlanOf(planFromJson(storedPlan), items);
  const sorted = [...items].sort(byPosition);
  const out = new Map<string, Candidate[]>();
  sorted.forEach((it, index) => {
    if (!it.removed) out.set(it.id, alternativesFor(plan, index, input, 4));
  });
  return out;
}

type AccessibleLesson = Awaited<ReturnType<typeof getAccessibleLesson>>;

async function plannedLesson(ctx: AuthContext, lessonId: string): Promise<AccessibleLesson> {
  const lesson = await getAccessibleLesson(ctx, lessonId);
  assertChildWritable(lesson.child);
  if (lesson.status !== "planned") throw new LessonActionError("notPlanned");
  return lesson;
}

function findItem(lesson: AccessibleLesson, itemId: string): LessonItem {
  const item = lesson.items.find((i) => i.id === itemId);
  if (!item) throw new LessonActionError("itemNotFound");
  return item;
}

function decisionData(
  ctx: AuthContext,
  lessonId: string,
  type: "accept" | "replace" | "remove" | "restore" | "reset",
  item?: { position: number; from?: string | null; to?: string | null },
): Prisma.PlanDecisionUncheckedCreateInput {
  return {
    lessonId,
    actorId: ctx.user.id,
    type,
    position: item?.position ?? null,
    fromExercise: item?.from ?? null,
    toExercise: item?.to ?? null,
  };
}

/** «Принять» пункт плана. Возвращает id ребёнка (для revalidatePath). */
export async function acceptPlanItem(ctx: AuthContext, lessonId: string, itemId: string): Promise<string> {
  const lesson = await plannedLesson(ctx, lessonId);
  const item = findItem(lesson, itemId);
  if (item.removed) throw new LessonActionError("itemRemoved");
  if (item.decision === "accepted") return lesson.childId;
  await prisma.$transaction([
    prisma.lessonItem.update({ where: { id: item.id }, data: { decision: "accepted" } }),
    prisma.planDecision.create({
      data: decisionData(ctx, lesson.id, "accept", { position: item.position, from: item.exerciseId, to: item.exerciseId }),
    }),
  ]);
  await logAudit(ctx, "plan.accept", {
    childId: lesson.childId,
    payload: { lessonId: lesson.id, position: item.position, exerciseId: item.exerciseId },
  });
  return lesson.childId;
}

/** «Принять всё»: все ещё не принятые неубранные пункты. */
export async function acceptAllPlanItems(ctx: AuthContext, lessonId: string): Promise<string> {
  const lesson = await plannedLesson(ctx, lessonId);
  const pending = activeItemsOf(lesson.items).filter((i) => i.decision !== "accepted");
  if (pending.length === 0) return lesson.childId;
  await prisma.$transaction([
    prisma.lessonItem.updateMany({
      where: { lessonId: lesson.id, id: { in: pending.map((i) => i.id) } },
      data: { decision: "accepted" },
    }),
    prisma.planDecision.createMany({
      data: pending.map((i) =>
        decisionData(ctx, lesson.id, "accept", { position: i.position, from: i.exerciseId, to: i.exerciseId }),
      ),
    }),
  ]);
  await logAudit(ctx, "plan.accept", {
    childId: lesson.childId,
    payload: { lessonId: lesson.id, all: true, exercises: pending.map((i) => i.exerciseId) },
  });
  return lesson.childId;
}

/** «Заменить» — только на одну из альтернатив alternativesFor (проверяется на сервере заново). */
export async function replacePlanItem(
  ctx: AuthContext,
  lessonId: string,
  itemId: string,
  toExerciseId: string,
): Promise<string> {
  const lesson = await plannedLesson(ctx, lessonId);
  const item = findItem(lesson, itemId);
  if (item.removed) throw new LessonActionError("itemRemoved");
  const context = await loadPlanContext(ctx, lesson.child, new Date());
  if (!context) throw new LessonActionError("needsAssessment");

  const sorted = [...lesson.items].sort(byPosition);
  const index = sorted.findIndex((i) => i.id === item.id);
  const plan = currentPlanOf(planFromJson(lesson.plan), lesson.items);
  const chosen = alternativesFor(plan, index, context.input, 4).find((c) => c.exerciseId === toExerciseId);
  if (!chosen) throw new LessonActionError("alternativeNotAllowed");

  await prisma.$transaction([
    prisma.lessonItem.update({
      where: { id: item.id },
      data: {
        exerciseId: chosen.exerciseId,
        source: "specialist",
        decision: "accepted",
        predicted: chosen.P,
        score: chosen.score,
        reasons: toJson(candidateReasons(chosen, context.input)),
        adaptations: toJson(chosen.adaptations),
      },
    }),
    prisma.planDecision.create({
      data: decisionData(ctx, lesson.id, "replace", {
        position: item.position,
        from: item.exerciseId,
        to: chosen.exerciseId,
      }),
    }),
  ]);
  await logAudit(ctx, "plan.replace", {
    childId: lesson.childId,
    payload: { lessonId: lesson.id, position: item.position, from: item.exerciseId, to: chosen.exerciseId },
  });
  return lesson.childId;
}

/** «Убрать» (пункт остаётся в плане зачёркнутым, его можно вернуть). */
export async function removePlanItem(ctx: AuthContext, lessonId: string, itemId: string): Promise<string> {
  const lesson = await plannedLesson(ctx, lessonId);
  const item = findItem(lesson, itemId);
  if (item.removed) return lesson.childId;
  await prisma.$transaction([
    prisma.lessonItem.update({ where: { id: item.id }, data: { removed: true } }),
    prisma.planDecision.create({
      data: decisionData(ctx, lesson.id, "remove", { position: item.position, from: item.exerciseId }),
    }),
  ]);
  await logAudit(ctx, "plan.remove", {
    childId: lesson.childId,
    payload: { lessonId: lesson.id, position: item.position, exerciseId: item.exerciseId },
  });
  return lesson.childId;
}

/** «Вернуть» убранный пункт. */
export async function restorePlanItem(ctx: AuthContext, lessonId: string, itemId: string): Promise<string> {
  const lesson = await plannedLesson(ctx, lessonId);
  const item = findItem(lesson, itemId);
  if (!item.removed) return lesson.childId;
  await prisma.$transaction([
    prisma.lessonItem.update({ where: { id: item.id }, data: { removed: false } }),
    prisma.planDecision.create({
      data: decisionData(ctx, lesson.id, "restore", { position: item.position, to: item.exerciseId }),
    }),
  ]);
  await logAudit(ctx, "plan.restore", {
    childId: lesson.childId,
    payload: { lessonId: lesson.id, position: item.position, exerciseId: item.exerciseId },
  });
  return lesson.childId;
}

/** «Вернуть план AI»: пункты заново из сохранённого снимка AI-плана, решения специалиста сбрасываются. */
export async function resetPlan(ctx: AuthContext, lessonId: string): Promise<string> {
  const lesson = await plannedLesson(ctx, lessonId);
  const plan = planFromJson(lesson.plan);
  await prisma.$transaction([
    prisma.lesson.update({
      where: { id: lesson.id },
      data: { currentIndex: 0, items: { deleteMany: {}, create: itemsFromPlan(plan) } },
    }),
    prisma.planDecision.create({ data: decisionData(ctx, lesson.id, "reset") }),
  ]);
  await logAudit(ctx, "plan.reset", { childId: lesson.childId, payload: { lessonId: lesson.id, rebuilt: false } });
  return lesson.childId;
}

/** «Пересобрать план»: новый AI-план по текущему профилю, настройкам и истории. */
export async function rebuildPlan(ctx: AuthContext, lessonId: string): Promise<string> {
  const lesson = await plannedLesson(ctx, lessonId);
  const context = await loadPlanContext(ctx, lesson.child, new Date());
  if (!context) throw new LessonActionError("needsAssessment");
  const fresh = buildPlan(context.input);
  await prisma.$transaction([
    prisma.lesson.update({
      where: { id: lesson.id },
      data: {
        plan: toJson(fresh),
        modelBefore: toJson(context.model),
        currentIndex: 0,
        items: { deleteMany: {}, create: itemsFromPlan(fresh) },
      },
    }),
    prisma.planDecision.create({ data: decisionData(ctx, lesson.id, "reset") }),
  ]);
  await logAudit(ctx, "plan.reset", {
    childId: lesson.childId,
    payload: { lessonId: lesson.id, rebuilt: true, items: fresh.items.map((i) => i.exerciseId) },
  });
  return lesson.childId;
}

/* ───────────────────────── проведение занятия ───────────────────────── */

async function activeLesson(ctx: AuthContext, lessonId: string): Promise<AccessibleLesson> {
  const lesson = await getAccessibleLesson(ctx, lessonId);
  assertChildWritable(lesson.child);
  if (lesson.status !== "active") {
    throw new LessonActionError(lesson.status === "planned" ? "notActive" : "alreadyFinished");
  }
  return lesson;
}

/**
 * Начать занятие: planned → active. Неубранные пункты считаются принятыми (специалист начал занятие с этим планом),
 * детский экран начинает с первой станции.
 */
export async function startLesson(ctx: AuthContext, lessonId: string): Promise<{ childId: string }> {
  const lesson = await getAccessibleLesson(ctx, lessonId);
  assertChildWritable(lesson.child);
  if (lesson.status === "active") return { childId: lesson.childId };
  if (lesson.status !== "planned") throw new LessonActionError("alreadyFinished");
  const active = activeItemsOf(lesson.items);
  const first = active[0];
  if (!first) throw new LessonActionError("emptyPlan");

  const started = await prisma.$transaction(async (tx) => {
    const res = await tx.lesson.updateMany({
      where: { id: lesson.id, status: "planned" },
      data: { status: "active", startedAt: new Date(), currentIndex: first.position },
    });
    if (res.count === 0) return false;
    await tx.lessonItem.updateMany({
      where: { lessonId: lesson.id, removed: false, decision: { not: "accepted" } },
      data: { decision: "accepted" },
    });
    return true;
  });
  if (started) {
    await logAudit(ctx, "lesson.start", {
      childId: lesson.childId,
      payload: { lessonId: lesson.id, exercises: active.map((i) => i.exerciseId) },
    });
  }
  return { childId: lesson.childId };
}

export interface ResultPatch {
  /** 0–3; null — снять оценку. */
  q?: number | null;
  /** 1–5; null — снять отметку. */
  engagement?: number | null;
  note?: string | null;
}

/** Оценка упражнения (q 0–3), вовлечённость 1–5, заметка. Оценка снимает «стоп» с упражнения. */
export async function recordResult(
  ctx: AuthContext,
  lessonId: string,
  itemId: string,
  patch: ResultPatch,
): Promise<{ childId: string }> {
  const lesson = await activeLesson(ctx, lessonId);
  const item = findItem(lesson, itemId);
  if (item.removed) throw new LessonActionError("itemRemoved");
  const data: Prisma.LessonItemUpdateInput = {};
  if (patch.q !== undefined) {
    data.q = patch.q;
    if (patch.q !== null) {
      data.stopped = false;
      data.stopReason = null;
      data.completedAt = new Date();
    } else if (!item.stopped) {
      data.completedAt = null;
    }
  }
  if (patch.engagement !== undefined) data.engagement = patch.engagement;
  if (patch.note !== undefined) {
    const note = patch.note?.trim() ?? "";
    data.note = note === "" ? null : note;
  }
  await prisma.lessonItem.update({ where: { id: item.id }, data });
  await logAudit(ctx, "lesson.result", {
    childId: lesson.childId,
    payload: {
      lessonId: lesson.id,
      position: item.position,
      exerciseId: item.exerciseId,
      ...(patch.q !== undefined ? { q: patch.q } : {}),
      ...(patch.engagement !== undefined ? { engagement: patch.engagement } : {}),
      ...(patch.note !== undefined ? { note: true } : {}),
    },
  });
  return { childId: lesson.childId };
}

/** Причина остановки: одна из STOP_REASONS (+ уточнение) или «другое» со свободным текстом. */
export function composeStopReason(reason: string, details?: string | null): string {
  const extra = details?.trim() ?? "";
  if (reason === "other") {
    if (!extra) throw new LessonActionError("invalidReason");
    return extra;
  }
  if (!STOP_REASONS.includes(reason)) throw new LessonActionError("invalidReason");
  return extra ? `${reason}: ${extra}` : reason;
}

/** «Стоп»: упражнение остановлено, оценка снимается. После занятия AI-модуль поставит его на паузу на 2 занятия. */
export async function stopItem(
  ctx: AuthContext,
  lessonId: string,
  itemId: string,
  reason: string,
  details?: string | null,
): Promise<{ childId: string; stopReason: string }> {
  const lesson = await activeLesson(ctx, lessonId);
  const item = findItem(lesson, itemId);
  if (item.removed) throw new LessonActionError("itemRemoved");
  const stopReason = composeStopReason(reason, details);
  await prisma.lessonItem.update({
    where: { id: item.id },
    data: { stopped: true, stopReason, q: null, completedAt: new Date() },
  });
  await logAudit(ctx, "lesson.stop", {
    childId: lesson.childId,
    payload: { lessonId: lesson.id, position: item.position, exerciseId: item.exerciseId, reason: stopReason },
  });
  return { childId: lesson.childId, stopReason };
}

/** Отменить остановку (если стоп нажат по ошибке). */
export async function unstopItem(ctx: AuthContext, lessonId: string, itemId: string): Promise<{ childId: string }> {
  const lesson = await activeLesson(ctx, lessonId);
  const item = findItem(lesson, itemId);
  if (!item.stopped) return { childId: lesson.childId };
  await prisma.lessonItem.update({
    where: { id: item.id },
    data: { stopped: false, stopReason: null, completedAt: item.q === null ? null : item.completedAt },
  });
  await logAudit(ctx, "lesson.stop", {
    childId: lesson.childId,
    payload: { lessonId: lesson.id, position: item.position, exerciseId: item.exerciseId, undone: true },
  });
  return { childId: lesson.childId };
}

/**
 * Текущая станция (её показывает детский экран): currentIndex = position выбранного неубранного пункта.
 * Возвращает position, который записан.
 */
export async function setCurrentIndex(ctx: AuthContext, lessonId: string, position: number): Promise<number> {
  const lesson = await getAccessibleLesson(ctx, lessonId);
  assertChildWritable(lesson.child);
  if (lesson.status !== "planned" && lesson.status !== "active") throw new LessonActionError("alreadyFinished");
  const active = activeItemsOf(lesson.items);
  const target =
    active.find((i) => i.position === position) ??
    active.find((i) => i.position > position) ??
    active[active.length - 1];
  if (!target) throw new LessonActionError("emptyPlan");
  if (target.position !== lesson.currentIndex) {
    await prisma.lesson.update({ where: { id: lesson.id }, data: { currentIndex: target.position } });
  }
  return target.position;
}

/**
 * «Завершить занятие»: applySessionResults по текущей модели ребёнка → в одной транзакции обновляются ChildModel
 * и занятие (completed, modelAfter, outcome). Без единой оценки или остановки завершить нельзя.
 */
export async function completeLesson(ctx: AuthContext, lessonId: string): Promise<{ childId: string }> {
  const lesson = await activeLesson(ctx, lessonId);
  const active = activeItemsOf(lesson.items);
  const results = active.map(itemResultFromRow).filter((r): r is ItemResult => r !== null);
  if (results.length === 0) throw new LessonActionError("nothingRated");

  const [modelRow, completed] = await Promise.all([
    prisma.childModel.findUnique({ where: { childId: lesson.childId } }),
    prisma.lesson.findMany({
      where: { childId: lesson.childId, status: "completed" },
      select: { status: true, completedAt: true, plannedFor: true, items: true },
    }),
  ]);
  if (!modelRow) throw new LessonActionError("needsAssessment");
  const model = modelFromRow(modelRow);
  const now = new Date();
  const outcome = applySessionResults({
    model,
    planned: active.map((i) => ({ exerciseId: i.exerciseId, P: i.predicted })),
    results,
    catalog: [...CATALOG],
    date: isoDate(now),
    history: historyFromLessons(completed),
  });

  await prisma.$transaction(async (tx) => {
    const res = await tx.lesson.updateMany({
      where: { id: lesson.id, status: "active" },
      data: {
        status: "completed",
        completedAt: now,
        modelBefore: toJson(model),
        modelAfter: toJson(outcome.model),
        outcome: toJson(outcome),
        // За последней станцией: маршрут пройден (как у демо-занятий).
        currentIndex: lesson.items.reduce((m, i) => Math.max(m, i.position + 1), 0),
      },
    });
    if (res.count === 0) throw new LessonActionError("alreadyFinished");
    await tx.childModel.update({ where: { childId: lesson.childId }, data: modelToRow(outcome.model) });
  });

  await logAudit(ctx, "lesson.complete", {
    childId: lesson.childId,
    payload: {
      lessonId: lesson.id,
      rated: results.filter((r) => !r.stopped).length,
      stopped: results.filter((r) => r.stopped).length,
      xp: outcome.xp.total,
      newBadges: outcome.newBadges,
    },
  });
  return { childId: lesson.childId };
}

/** «Отменить занятие»: planned/active → cancelled. Модель ребёнка не меняется. */
export async function cancelLesson(ctx: AuthContext, lessonId: string): Promise<{ childId: string }> {
  const lesson = await getAccessibleLesson(ctx, lessonId);
  if (lesson.status !== "planned" && lesson.status !== "active") throw new LessonActionError("alreadyFinished");
  await prisma.lesson.updateMany({
    where: { id: lesson.id, status: { in: ["planned", "active"] } },
    data: { status: "cancelled" },
  });
  await logAudit(ctx, "lesson.cancel", {
    childId: lesson.childId,
    payload: { lessonId: lesson.id, from: lesson.status },
  });
  return { childId: lesson.childId };
}

/**
 * Живое состояние занятия для экрана специалиста (опрос каждые ~2,5 с): статус, текущая станция, результаты,
 * метрики игр и отметки «Готово» с детского экрана. null — занятия нет или оно недоступно в контексте.
 */
export async function getLessonState(ctx: AuthContext, lessonId: string) {
  const lesson = await prisma.lesson.findFirst({
    where: { id: lessonId, child: childScope(ctx) },
    select: {
      status: true,
      currentIndex: true,
      kidPairedAt: true,
      items: {
        where: { removed: false },
        orderBy: { position: "asc" },
        select: {
          id: true,
          q: true,
          engagement: true,
          note: true,
          stopped: true,
          stopReason: true,
          gameMetrics: true,
          kidDoneAt: true,
        },
      },
    },
  });
  if (!lesson) return null;
  return {
    status: lesson.status,
    currentIndex: lesson.currentIndex,
    kidPairedAt: lesson.kidPairedAt?.toISOString() ?? null,
    items: lesson.items.map((i) => ({
      id: i.id,
      q: i.q,
      engagement: i.engagement,
      note: i.note,
      stopped: i.stopped,
      stopReason: i.stopReason,
      gameMetrics: (i.gameMetrics ?? null) as GameMetrics | null,
      kidDoneAt: i.kidDoneAt?.toISOString() ?? null,
    })),
  };
}

/** Журнал доступа к данным ребёнка (страницы плана, занятия, динамики и отчёта). */
export async function logChildView(ctx: AuthContext, childId: string, page: string, extra?: Record<string, string>) {
  await logAudit(ctx, "child.view", { childId, payload: { page, ...extra } });
}
