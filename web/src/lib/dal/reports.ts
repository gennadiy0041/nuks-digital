import "server-only";
import {
  DOMAIN_CODES,
  STOP_REASONS,
  exerciseText,
  getExercise,
  isManual,
  levelsFromModel,
  priorityDomains,
  type DomainCode,
  type DomainLevels,
  type Lang,
} from "@nuks/engine";
import { z } from "zod";
import type { AuthContext } from "@/lib/auth/context";
import { getAccessibleChild } from "@/lib/dal/access";
import { isDoableAtHome, listHomeTasks, type HomeTaskView, type HomeworkChild } from "@/lib/dal/homework";
import { prisma } from "@/lib/db";
import { modelFromJson } from "@/lib/engine-adapter";

/**
 * Динамика профиля и отчёт родителю. Только чтение; доступ — через getAccessibleChild (организация и специалист).
 */

const levelsSchema = z.object(
  Object.fromEntries(DOMAIN_CODES.map((d) => [d, z.number()])) as Record<DomainCode, z.ZodNumber>,
);

function parseLevels(value: unknown): DomainLevels | null {
  const parsed = levelsSchema.safeParse(value);
  return parsed.success ? (parsed.data as DomainLevels) : null;
}

function levelsAfterLesson(modelAfter: unknown): DomainLevels | null {
  if (!modelAfter) return null;
  try {
    return levelsFromModel(modelFromJson(modelAfter));
  } catch {
    return null;
  }
}

export interface DynamicsPoint {
  id: string;
  kind: "assessment" | "reassessment" | "lesson";
  /** ISO-время точки. */
  at: string;
  levels: DomainLevels;
  lessonId?: string;
  /** Средняя оценка 0–3 по выполненным упражнениям занятия (без остановленных). */
  avgQ: number | null;
  rated: number;
  stopped: number;
}

export interface StopEvent {
  lessonId: string;
  at: string;
  exerciseId: string;
  reason: string;
}

export interface Dynamics {
  points: DynamicsPoint[];
  stops: StopEvent[];
  hasAssessment: boolean;
}

interface LessonRow {
  id: string;
  completedAt: Date | null;
  plannedFor: Date;
  modelAfter: unknown;
  items: { exerciseId: string; removed: boolean; q: number | null; stopped: boolean; stopReason: string | null }[];
}

async function loadSeries(childId: string): Promise<{ points: DynamicsPoint[]; lessons: LessonRow[] }> {
  const [assessments, lessons] = await Promise.all([
    prisma.assessment.findMany({
      where: { childId },
      orderBy: { createdAt: "asc" },
      select: { id: true, kind: true, createdAt: true, levelsAfter: true },
    }),
    prisma.lesson.findMany({
      where: { childId, status: "completed" },
      orderBy: { completedAt: "asc" },
      select: {
        id: true,
        completedAt: true,
        plannedFor: true,
        modelAfter: true,
        items: { select: { exerciseId: true, removed: true, q: true, stopped: true, stopReason: true } },
      },
    }),
  ]);

  const points: DynamicsPoint[] = [];
  assessments.forEach((a, i) => {
    const levels = parseLevels(a.levelsAfter);
    if (!levels) return;
    points.push({
      id: a.id,
      kind: i === 0 || a.kind === "initial" ? "assessment" : "reassessment",
      at: a.createdAt.toISOString(),
      levels,
      avgQ: null,
      rated: 0,
      stopped: 0,
    });
  });
  for (const l of lessons) {
    const levels = levelsAfterLesson(l.modelAfter);
    if (!levels) continue;
    const done = l.items.filter((it) => !it.removed && !it.stopped && it.q !== null);
    const stopped = l.items.filter((it) => !it.removed && it.stopped).length;
    points.push({
      id: l.id,
      kind: "lesson",
      at: (l.completedAt ?? l.plannedFor).toISOString(),
      levels,
      lessonId: l.id,
      avgQ: done.length > 0 ? done.reduce((s, it) => s + (it.q ?? 0), 0) / done.length : null,
      rated: done.length,
      stopped,
    });
  }
  points.sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0));
  return { points, lessons };
}

/** Точки динамики: оценки (уровни после оценки) и завершённые занятия (уровни модели после занятия). */
export async function getDynamics(ctx: AuthContext, childId: string) {
  const child = await getAccessibleChild(ctx, childId);
  const { points, lessons } = await loadSeries(child.id);
  const stops: StopEvent[] = [];
  for (const l of lessons) {
    for (const it of l.items) {
      if (it.removed || !it.stopped) continue;
      stops.push({
        lessonId: l.id,
        at: (l.completedAt ?? l.plannedFor).toISOString(),
        exerciseId: it.exerciseId,
        reason: it.stopReason ?? "",
      });
    }
  }
  return {
    child,
    dynamics: { points, stops, hasAssessment: points.some((p) => p.kind !== "lesson") } satisfies Dynamics,
  };
}

/* ───────────────────────── отчёт родителю ───────────────────────── */

/** Причина остановки — мягкими словами для родителя (без клинических формулировок специалиста). */
export type GentleStopReason = "discomfort" | "tired" | "refusal" | "safety" | "other";

const STOP_REASON_KEYS: Record<string, GentleStopReason> = {
  [STOP_REASONS[0] ?? "жалоба на дискомфорт"]: "discomfort",
  [STOP_REASONS[1] ?? "сильная усталость"]: "tired",
  [STOP_REASONS[2] ?? "отказ, плач"]: "refusal",
  [STOP_REASONS[3] ?? "риск падения"]: "safety",
};

export function gentleStopReason(stored: string | null): GentleStopReason {
  const text = (stored ?? "").toLowerCase();
  for (const [prefix, key] of Object.entries(STOP_REASON_KEYS)) {
    if (text.startsWith(prefix)) return key;
  }
  if (text.includes("устал")) return "tired";
  return "other";
}

export const REPORT_PERIODS = [14, 30, 90] as const;
export type ReportPeriod = (typeof REPORT_PERIODS)[number] | "all";

export function parseReportPeriod(value: string | string[] | undefined): ReportPeriod {
  const v = Array.isArray(value) ? value[0] : value;
  if (v === "all") return "all";
  const n = Number(v);
  return (REPORT_PERIODS as readonly number[]).includes(n) ? (n as ReportPeriod) : 30;
}

/** Порог «стало лучше»: уровень домена вырос не меньше чем на 3 пункта за период (§6.4). */
const BETTER_MIN_DELTA = 3;

export interface ParentReport {
  childName: string;
  centerName: string;
  specialist: { name: string; title: string | null } | null;
  period: ReportPeriod;
  from: string | null;
  to: string;
  hasAssessment: boolean;
  /** Завершённых занятий за всё время (0 — занятия ещё не начинались). */
  totalLessons: number;
  lessonsCount: number;
  /**
   * Упражнения, которые выполнялись в период (названия по порядку первого появления).
   * demo — упражнение из демо-каталога (status ≠ "approved"): в отчёте помечается, пока его не проверят авторы методики.
   */
  exercises: { id: string; name: string; demo: boolean }[];
  better: DomainCode[];
  working: DomainCode[];
  stops: { exercise: string; reason: GentleStopReason; at: string; demo: boolean }[];
  /**
   * Задания домой, которые родитель сейчас может делать: активные, упражнение центр по-прежнему разрешает дома
   * и оно не на паузе после стоп-сигнала (listHomeTasks + isDoableAtHome — то же, что в кабинете родителя и PDF).
   */
  home: { id: string; name: string; demo: boolean }[];
}

/** Поля ребёнка для отчёта: имя, специалист и всё, что нужно фильтрам безопасности заданий домой. */
export interface ReportChild extends HomeworkChild {
  displayName: string;
  specialistId: string | null;
}

export interface BuildReportOptions {
  /** «Сейчас» (конец периода, пауза заданий после стоп-сигнала). */
  now?: Date;
  /** Уже загруженные задания (listHomeTasks на том же языке) — чтобы не читать их дважды. */
  homeTasks?: HomeTaskView[] | Promise<HomeTaskView[]>;
}

function isDemoExercise(ex: { status: string }): boolean {
  return ex.status !== "approved";
}

/** Отчёт для родителя по ребёнку специалиста (доступ проверяется здесь). */
export async function getParentReport(ctx: AuthContext, childId: string, period: ReportPeriod, lang: Lang = "ru") {
  const child = await getAccessibleChild(ctx, childId);
  const report = await buildParentReport(child, ctx.org.name, period, lang);
  return { child, report };
}

/**
 * Сборка отчёта для родителя БЕЗ проверки доступа — вызывать только после неё:
 * кабинет специалиста (getParentReport), кабинет родителя (getGuardedChild), PDF.
 */
export async function buildParentReport(
  child: ReportChild,
  centerName: string,
  period: ReportPeriod,
  lang: Lang = "ru",
  options: BuildReportOptions = {},
): Promise<ParentReport> {
  const now = options.now ?? new Date();
  const from = period === "all" ? null : new Date(now.getTime() - period * 24 * 60 * 60 * 1000);

  const [{ points, lessons }, specialistRow, homeTasks] = await Promise.all([
    loadSeries(child.id),
    child.specialistId
      ? prisma.member.findFirst({
          where: { id: child.specialistId, organizationId: child.organizationId },
          select: { title: true, user: { select: { name: true } } },
        })
      : Promise.resolve(null),
    options.homeTasks ?? listHomeTasks(child, now, lang),
  ]);

  const inPeriod = lessons.filter((l) => {
    const at = l.completedAt ?? l.plannedFor;
    return !from || at >= from;
  });

  const exercises: ParentReport["exercises"] = [];
  const seen = new Set<string>();
  const stops: ParentReport["stops"] = [];
  for (const l of inPeriod) {
    for (const it of l.items) {
      if (it.removed) continue;
      const ex = getExercise(it.exerciseId);
      if (!ex || isManual(ex)) continue;
      const name = exerciseText(ex, lang).name;
      if (it.stopped) {
        stops.push({
          exercise: name,
          reason: gentleStopReason(it.stopReason),
          at: (l.completedAt ?? l.plannedFor).toISOString(),
          demo: isDemoExercise(ex),
        });
        continue;
      }
      if (it.q === null || seen.has(ex.id)) continue;
      seen.add(ex.id);
      exercises.push({ id: ex.id, name, demo: isDemoExercise(ex) });
    }
  }

  // «Что получается лучше»: уровень на начало периода (последняя точка до него, иначе первая в периоде) → последняя точка.
  const last = points[points.length - 1];
  let better: DomainCode[] = [];
  if (last && inPeriod.length > 0) {
    const fromIso = from?.toISOString() ?? null;
    const before = fromIso ? points.filter((p) => p.at < fromIso) : [];
    const start = before[before.length - 1] ?? points[0];
    if (start && start.id !== last.id) {
      better = DOMAIN_CODES.filter((d) => last.levels[d] - start.levels[d] >= BETTER_MIN_DELTA);
    }
  }

  const report: ParentReport = {
    childName: child.displayName,
    centerName,
    specialist: specialistRow ? { name: specialistRow.user.name, title: specialistRow.title } : null,
    period,
    from: from?.toISOString() ?? null,
    to: now.toISOString(),
    hasAssessment: points.some((p) => p.kind !== "lesson"),
    totalLessons: lessons.length,
    lessonsCount: inPeriod.length,
    exercises,
    better,
    working: last ? priorityDomains(last.levels, 2) : [],
    stops,
    // Только то, что родитель сейчас видит как «можно делать» (без снятых центром и поставленных на паузу).
    home: homeTasks.filter(isDoableAtHome).map((task) => ({ id: task.exerciseId, name: task.name, demo: task.demo })),
  };
  return report;
}
