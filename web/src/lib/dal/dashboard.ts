import "server-only";
import { cache } from "react";
import { getExercise } from "@nuks/engine";
import { childScope, type AuthContext } from "@/lib/auth/context";
import { prisma } from "@/lib/db";
import { exerciseName, safeModel } from "@/lib/dal/children";
import { formatAgeText, kzDayBounds } from "@/lib/format";

const DAY_MS = 24 * 60 * 60 * 1000;
/** Повторная оценка: прошло больше 30 дней или проведено ≥ 6 занятий с последней оценки. */
export const REASSESS_AFTER_DAYS = 30;
export const REASSESS_AFTER_LESSONS = 6;

/** Понедельник 00:00 — следующий понедельник 00:00 по Казахстану. */
export function kzWeekBounds(now: Date): { start: Date; end: Date } {
  const { start: dayStart } = kzDayBounds(now);
  const weekday = new Date(dayStart.getTime() + 5 * 60 * 60 * 1000).getUTCDay(); // 0 — воскресенье
  const sinceMonday = (weekday + 6) % 7;
  const start = new Date(dayStart.getTime() - sinceMonday * DAY_MS);
  return { start, end: new Date(start.getTime() + 7 * DAY_MS) };
}

/* ───────────────────────── Занятия на сегодня ───────────────────────── */

export interface TodayLesson {
  id: string;
  status: "planned" | "active";
  plannedFor: Date;
  exerciseCount: number;
  minutes: number;
  child: { id: string; displayName: string; coach: string; ageText: string };
}

/** Занятия на сегодня; возраст ребёнка — на языке интерфейса (locale из getAppLocale()). */
export async function getTodayLessons(ctx: AuthContext, now: Date, locale: string = "ru"): Promise<TodayLesson[]> {
  const { start, end } = kzDayBounds(now);
  const rows = await prisma.lesson.findMany({
    where: {
      status: { in: ["planned", "active"] },
      plannedFor: { gte: start, lt: end },
      child: { ...childScope(ctx), status: "active" },
    },
    orderBy: [{ plannedFor: "asc" }],
    include: {
      child: { select: { id: true, displayName: true, coach: true, birthYear: true, birthMonth: true } },
      items: { where: { removed: false }, select: { exerciseId: true } },
    },
  });
  return rows.map((l) => ({
    id: l.id,
    status: l.status === "active" ? "active" : "planned",
    plannedFor: l.plannedFor,
    exerciseCount: l.items.length,
    minutes: l.items.reduce((s, i) => s + (getExercise(i.exerciseId)?.durationMin ?? 0), 0),
    child: {
      id: l.child.id,
      displayName: l.child.displayName,
      coach: l.child.coach,
      ageText: formatAgeText(l.child.birthYear, l.child.birthMonth, now, locale),
    },
  }));
}

/* ───────────────────────── Напоминания ───────────────────────── */

interface ReminderChild {
  childId: string;
  childName: string;
  coach: string;
}

export type Reminder =
  | (ReminderChild & { kind: "consent" })
  | (ReminderChild & { kind: "pause"; exerciseId: string; exerciseName: string; date: string; reason: string; remaining: number })
  | (ReminderChild & { kind: "noAssessment" })
  | (ReminderChild & { kind: "reassess"; lastAssessedAt: Date; daysSince: number; lessonsSince: number });

/** Стоп-сигналы, пора повторить оценку, нет оценки, отозвано согласие. Кэш на время запроса (главная + счётчик). */
export const getReminders = cache(async (ctx: AuthContext, now: Date): Promise<Reminder[]> => {
  const children = await prisma.child.findMany({
    where: { ...childScope(ctx), status: { in: ["active", "stopped"] } },
    select: {
      id: true,
      displayName: true,
      coach: true,
      status: true,
      model: true,
      assessments: { orderBy: { createdAt: "desc" }, take: 1, select: { createdAt: true } },
    },
  });
  const activeIds = children.filter((c) => c.status === "active").map((c) => c.id);
  const completed = activeIds.length
    ? await prisma.lesson.findMany({
        where: { childId: { in: activeIds }, status: "completed" },
        select: { childId: true, completedAt: true, plannedFor: true },
      })
    : [];

  const consent: Reminder[] = [];
  const pauses: Reminder[] = [];
  const missing: Reminder[] = [];
  const reassess: Reminder[] = [];

  for (const c of [...children].sort((a, b) => a.displayName.localeCompare(b.displayName, "ru"))) {
    const base: ReminderChild = { childId: c.id, childName: c.displayName, coach: c.coach };
    if (c.status === "stopped") {
      consent.push({ ...base, kind: "consent" });
      continue;
    }
    const model = safeModel(c.model);
    if (model) {
      for (const [exerciseId, s] of Object.entries(model.stop)) {
        if (s.remaining > 0) {
          pauses.push({ ...base, kind: "pause", exerciseId, exerciseName: exerciseName(exerciseId), date: s.date, reason: s.reason, remaining: s.remaining });
        }
      }
    }
    const last = c.assessments[0];
    if (!last) {
      missing.push({ ...base, kind: "noAssessment" });
      continue;
    }
    const daysSince = Math.floor((now.getTime() - last.createdAt.getTime()) / DAY_MS);
    const lessonsSince = completed.filter(
      (l) => l.childId === c.id && (l.completedAt ?? l.plannedFor).getTime() > last.createdAt.getTime(),
    ).length;
    if (daysSince > REASSESS_AFTER_DAYS || lessonsSince >= REASSESS_AFTER_LESSONS) {
      reassess.push({ ...base, kind: "reassess", lastAssessedAt: last.createdAt, daysSince, lessonsSince });
    }
  }
  return [...consent, ...pauses, ...missing, ...reassess];
});

/* ───────────────────────── Короткая статистика ───────────────────────── */

export interface DashboardStats {
  /** В работе — только дети с действующим согласием (status = active). */
  children: number;
  /** Обработка остановлена (согласие отозвано): не «в работе», показываются отдельно. */
  stopped: number;
  weekDone: number;
  /** Впереди — только занятия детей в работе: при остановленной обработке занятие провести нельзя. */
  weekPlanned: number;
  completedTotal: number;
}

export async function getDashboardStats(ctx: AuthContext, now: Date): Promise<DashboardStats> {
  const { start, end } = kzWeekBounds(now);
  const scope = { child: { ...childScope(ctx) } };
  const [children, stopped, weekDone, weekPlanned, completedTotal] = await Promise.all([
    prisma.child.count({ where: { ...childScope(ctx), status: "active" } }),
    prisma.child.count({ where: { ...childScope(ctx), status: "stopped" } }),
    prisma.lesson.count({ where: { ...scope, status: "completed", completedAt: { gte: start, lt: end } } }),
    prisma.lesson.count({
      where: {
        child: { ...childScope(ctx), status: "active" },
        status: { in: ["planned", "active"] },
        plannedFor: { gte: start, lt: end },
      },
    }),
    prisma.lesson.count({ where: { ...scope, status: "completed" } }),
  ]);
  return { children, stopped, weekDone, weekPlanned, completedTotal };
}

/** Есть ли у специалиста дети вообще (для приветственного экрана нового аккаунта). */
export async function countChildren(ctx: AuthContext): Promise<number> {
  return prisma.child.count({ where: { ...childScope(ctx) } });
}

/* ───────────────────────── Демо: три экрана ───────────────────────── */

/**
 * Демо-ребёнок с законным представителем (Амир) — для ссылки «Экран родителя» на главной демо-кабинета.
 * Только в демо-организации и в пределах childScope(ctx).
 */
export async function getDemoFamilyChildId(ctx: AuthContext): Promise<string | null> {
  if (!ctx.org.isDemo) return null;
  const child = await prisma.child.findFirst({
    where: { ...childScope(ctx), isDemo: true, guardians: { some: {} } },
    orderBy: { createdAt: "asc" },
    select: { id: true },
  });
  return child?.id ?? null;
}
