import "server-only";
import {
  CATALOG,
  DOMAIN_CODES,
  exclusionReasons,
  exerciseText,
  formatReason,
  getExercise,
  initModel,
  isManual,
  type ChildModel,
  type CoachKey,
  type DomainLevels,
  type Exercise,
  type Lang,
} from "@nuks/engine";
import { z } from "zod";
import {
  FamilyError,
  HOME_NOTE_MAX,
  MARKS_SHOWN,
  MAX_ACTIVE_TASKS,
} from "@/components/parent/rules";
import { logAudit, logAuditFor } from "@/lib/audit";
import type { AuthContext } from "@/lib/auth/context";
import { getGuardedChild, type ParentContext } from "@/lib/auth/parent";
import { coachForExercise } from "@/lib/coaches";
import { prisma } from "@/lib/db";
import { getAccessibleChild } from "@/lib/dal/access";
import { safeModel } from "@/lib/dal/children";
import { profileFromChild } from "@/lib/engine-adapter";
import { kzDayBounds } from "@/lib/format";

/**
 * Задания домой. Давать домой можно только упражнения, которые центр отметил как безопасные для дома
 * (OrgExerciseSetting.homeSafe; в каталоге по умолчанию — ни одно), и только если их пропускают те же жёсткие
 * фильтры безопасности, что и AI-план (возраст, ограничения, пауза после стоп-сигнала, ручное исключение).
 * Родитель отмечает «сделали» не чаще раза в день на задание.
 */

/** Поля ребёнка, нужные для проверок (без вывода наружу). */
export interface HomeworkChild {
  id: string;
  organizationId: string;
  status: string;
  birthYear: number;
  birthMonth: number;
  goals: string[];
  constraints: string[];
  blocked: string[];
}

export interface HomeExercise {
  id: string;
  name: string;
  coach: CoachKey;
  /** Демо-контент каталога (status ≠ "approved"): в интерфейсе — метка «демо». */
  demo: boolean;
  durationMin: number;
}

export interface HomeExerciseOption extends HomeExercise {
  /** Почему упражнение сейчас нельзя дать этому ребёнку (тексты AI-модуля); пусто — можно. */
  excluded: string[];
  /** Уже задано (активное задание). */
  assigned: boolean;
}

export interface HomeTaskMark {
  id: string;
  at: Date;
  byUserId: string;
}

export interface HomeTaskView extends HomeExercise {
  taskId: string;
  exerciseId: string;
  note: string | null;
  createdAt: Date;
  /** Центр всё ещё разрешает упражнение дома. */
  allowed: boolean;
  /** Причины паузы для этого ребёнка (фильтры безопасности); родителю — только «пока не делайте». */
  pausedReasons: string[];
  /** Последние отметки «сделали» (новые сверху). */
  marks: HomeTaskMark[];
  markCount: number;
  doneToday: boolean;
}

function isDemoExercise(ex: Exercise): boolean {
  return ex.status !== "approved";
}

function toHomeExercise(ex: Exercise, lang: Lang): HomeExercise {
  return {
    id: ex.id,
    name: exerciseText(ex, lang).name,
    coach: ex.coach ?? coachForExercise(ex.id).key,
    demo: isDemoExercise(ex),
    durationMin: ex.durationMin,
  };
}

/** Упражнения, которые центр разрешил давать домой (порядок каталога; ручные техники КС — никогда). */
export async function homeSafeExercises(organizationId: string, lang: Lang = "ru"): Promise<HomeExercise[]> {
  const rows = await prisma.orgExerciseSetting.findMany({
    where: { organizationId, homeSafe: true },
    select: { exerciseId: true },
  });
  const allowed = new Set(rows.map((r) => r.exerciseId));
  return CATALOG.filter((ex) => allowed.has(ex.id) && !isManual(ex)).map((ex) => toHomeExercise(ex, lang));
}

const NEUTRAL_LEVELS = Object.fromEntries(DOMAIN_CODES.map((d) => [d, 50])) as DomainLevels;

/** Модель ребёнка для фильтров (нужны только паузы после стоп-сигнала). */
async function childModelFor(childId: string): Promise<ChildModel> {
  const row = await prisma.childModel.findUnique({ where: { childId } });
  return safeModel(row) ?? initModel(NEUTRAL_LEVELS);
}

/** Жёсткие фильтры безопасности AI-модуля для упражнения и ребёнка (пустой список — можно). */
function exclusionTexts(ex: Exercise, child: HomeworkChild, model: ChildModel, now: Date, lang: Lang = "ru"): string[] {
  return exclusionReasons(ex, { profile: profileFromChild(child), model, now }).map((r) => formatReason(r, lang));
}

/** Варианты для формы «Задать домой»: разрешённые центром упражнения и почему какое-то нельзя этому ребёнку. */
export async function homeworkOptions(child: HomeworkChild, now: Date, lang: Lang = "ru"): Promise<HomeExerciseOption[]> {
  const [exercises, model, active] = await Promise.all([
    homeSafeExercises(child.organizationId, lang),
    childModelFor(child.id),
    prisma.homeTask.findMany({ where: { childId: child.id, active: true }, select: { exerciseId: true } }),
  ]);
  const assigned = new Set(active.map((t) => t.exerciseId));
  return exercises.map((e) => {
    const ex = getExercise(e.id)!;
    return { ...e, excluded: exclusionTexts(ex, child, model, now, lang), assigned: assigned.has(e.id) };
  });
}

/** Активные задания ребёнка с отметками. Доступ к ребёнку проверяет вызывающий код. */
export async function listHomeTasks(child: HomeworkChild, now: Date, lang: Lang = "ru"): Promise<HomeTaskView[]> {
  const [tasks, settings, model] = await Promise.all([
    prisma.homeTask.findMany({
      where: { childId: child.id, active: true, child: { organizationId: child.organizationId } },
      orderBy: { createdAt: "asc" },
      select: {
        id: true,
        exerciseId: true,
        note: true,
        createdAt: true,
        logs: { orderBy: { doneAt: "desc" }, take: MARKS_SHOWN, select: { id: true, doneAt: true, userId: true } },
        _count: { select: { logs: true } },
      },
    }),
    prisma.orgExerciseSetting.findMany({
      where: { organizationId: child.organizationId, homeSafe: true },
      select: { exerciseId: true },
    }),
    childModelFor(child.id),
  ]);
  const allowed = new Set(settings.map((s) => s.exerciseId));
  const { start, end } = kzDayBounds(now);
  const out: HomeTaskView[] = [];
  for (const task of tasks) {
    const ex = getExercise(task.exerciseId);
    if (!ex || isManual(ex)) continue;
    out.push({
      ...toHomeExercise(ex, lang),
      taskId: task.id,
      exerciseId: ex.id,
      note: task.note,
      createdAt: task.createdAt,
      allowed: allowed.has(ex.id),
      pausedReasons: exclusionTexts(ex, child, model, now, lang),
      marks: task.logs.map((l) => ({ id: l.id, at: l.doneAt, byUserId: l.userId })),
      markCount: task._count.logs,
      doneToday: task.logs.some((l) => l.doneAt >= start && l.doneAt < end),
    });
  }
  return out;
}

/**
 * Задание, которое родитель сейчас видит как «можно делать»: центр всё ещё разрешает упражнение дома и оно не на паузе
 * после стоп-сигнала, нового ограничения или ручного исключения. Одно правило для кабинета родителя, отчёта и PDF.
 */
export function isDoableAtHome(task: Pick<HomeTaskView, "allowed" | "pausedReasons">): boolean {
  return task.allowed && task.pausedReasons.length === 0;
}

/* ───────────────────────── Специалист ───────────────────────── */

const assignSchema = z.object({
  exerciseId: z.string().trim().regex(/^[A-Za-z0-9_-]{1,32}$/),
  note: z.string().trim().max(HOME_NOTE_MAX),
});
export type AssignHomeTaskInput = z.input<typeof assignSchema>;

function assertActive(child: { status: string }) {
  if (child.status === "archived") throw new FamilyError("archived");
  if (child.status !== "active") throw new FamilyError("stopped");
}

/** Задать упражнение домой. Только при действующем согласии, только разрешённое центром и допущенное фильтрами. */
export async function assignHomeTask(ctx: AuthContext, childId: string, input: AssignHomeTaskInput, now = new Date()) {
  const parsed = assignSchema.safeParse(input);
  if (!parsed.success) throw new FamilyError("validation");
  const child = await getAccessibleChild(ctx, childId);
  assertActive(child);

  const ex = getExercise(parsed.data.exerciseId);
  if (!ex || isManual(ex)) throw new FamilyError("notHomeSafe");
  const setting = await prisma.orgExerciseSetting.findFirst({
    where: { organizationId: ctx.org.id, exerciseId: ex.id, homeSafe: true },
    select: { exerciseId: true },
  });
  if (!setting) throw new FamilyError("notHomeSafe");
  if (exclusionTexts(ex, child, await childModelFor(child.id), now).length > 0) throw new FamilyError("excluded");

  const note = parsed.data.note || null;
  const task = await prisma.$transaction(async (tx) => {
    // Блокировка строки ребёнка: два одновременных «Задать» не создадут дубль и не превысят лимит.
    await tx.$queryRaw`SELECT id FROM child WHERE id = ${child.id} FOR UPDATE`;
    const active = await tx.homeTask.findMany({ where: { childId: child.id, active: true }, select: { exerciseId: true } });
    if (active.some((t) => t.exerciseId === ex.id)) throw new FamilyError("alreadyAssigned");
    if (active.length >= MAX_ACTIVE_TASKS) throw new FamilyError("tooManyTasks");
    return tx.homeTask.create({
      data: { childId: child.id, exerciseId: ex.id, assignedByUserId: ctx.user.id, note },
      select: { id: true },
    });
  });
  await logAudit(ctx, "homework.assign", {
    childId: child.id,
    payload: { taskId: task.id, exerciseId: ex.id, withNote: note !== null },
  });
  return task.id;
}

/** Убрать задание (active = false): у родителя оно исчезает, отметки остаются в истории. */
export async function removeHomeTask(ctx: AuthContext, childId: string, taskId: string) {
  const child = await getAccessibleChild(ctx, childId);
  const task = await prisma.homeTask.findFirst({
    where: { id: taskId, childId: child.id, active: true },
    select: { id: true, exerciseId: true },
  });
  if (!task) throw new FamilyError("taskGone");
  const res = await prisma.homeTask.updateMany({ where: { id: task.id, childId: child.id, active: true }, data: { active: false } });
  if (res.count === 0) throw new FamilyError("taskGone");
  await logAudit(ctx, "homework.remove", { childId: child.id, payload: { taskId: task.id, exerciseId: task.exerciseId } });
}

/* ───────────────────────── Родитель ───────────────────────── */

/**
 * «Мы сделали»: не чаще одной отметки на задание в день (сутки по Казахстану), от любого законного представителя.
 * Только при действующем согласии и только для задания, которое сейчас можно делать дома.
 */
export async function markHomeTaskDone(ctx: ParentContext, childId: string, taskId: string, now = new Date()) {
  const guarded = getGuardedChild(ctx, childId);
  const child = await prisma.child.findFirst({
    where: { id: guarded.childId, organizationId: guarded.organizationId },
    select: {
      id: true,
      organizationId: true,
      status: true,
      birthYear: true,
      birthMonth: true,
      goals: true,
      constraints: true,
      blocked: true,
    },
  });
  if (!child) throw new FamilyError("taskGone");
  assertActive(child);

  const task = await prisma.homeTask.findFirst({
    where: { id: taskId, childId: child.id, active: true },
    select: { id: true, exerciseId: true },
  });
  const ex = task ? getExercise(task.exerciseId) : undefined;
  if (!task || !ex || isManual(ex)) throw new FamilyError("taskGone");
  // Те же фильтры, что и у AI-плана: после стоп-сигнала или нового ограничения задание на паузе.
  if (exclusionTexts(ex, child, await childModelFor(child.id), now).length > 0) throw new FamilyError("taskPaused");

  const { start, end } = kzDayBounds(now);
  const created = await prisma.$transaction(async (tx) => {
    // Блокировка задания: одновременные нажатия мамы и папы дадут одну отметку за день.
    const locked = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM home_task WHERE id = ${task.id} AND active = true FOR UPDATE`;
    if (locked.length === 0) throw new FamilyError("taskGone");
    const setting = await tx.orgExerciseSetting.findFirst({
      where: { organizationId: child.organizationId, exerciseId: task.exerciseId, homeSafe: true },
      select: { exerciseId: true },
    });
    if (!setting) throw new FamilyError("taskGone");
    const today = await tx.homeTaskLog.findFirst({
      where: { taskId: task.id, doneAt: { gte: start, lt: end } },
      select: { id: true },
    });
    if (today) return false;
    await tx.homeTaskLog.create({ data: { taskId: task.id, userId: ctx.user.id, doneAt: now } });
    return true;
  });

  if (created) {
    await logAuditFor({ organizationId: child.organizationId, actorId: ctx.user.id }, "homework.done", {
      childId: child.id,
      payload: { taskId: task.id, exerciseId: task.exerciseId },
    });
  }
  return { created };
}
