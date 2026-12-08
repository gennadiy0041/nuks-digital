/**
 * Мост между строками БД и типами AI-модуля (@nuks/engine).
 * Без "server-only": используется и приложением, и сидом. JSON-колонки валидируются zod.
 */
import {
  CATALOG,
  DEFAULT_SETTINGS,
  DOMAIN_CODES,
  type ChildModel,
  type ChildProfile,
  type ConstraintKey,
  type EngineSettings,
  type GameMetrics,
  type GoalKey,
  type History,
  type ItemResult,
  type Plan,
  type PlanInput,
  type Score03,
} from "@nuks/engine";
import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";

const GOAL_KEYS = ["attention", "school", "coord", "selfreg", "hand"] as const;
const CONSTRAINT_KEYS = ["vestibular", "physical", "fatigue", "sound"] as const;

export const goalKeySchema = z.enum(GOAL_KEYS);
export const constraintKeySchema = z.enum(CONSTRAINT_KEYS);

const thetaSchema = z.object(
  Object.fromEntries(DOMAIN_CODES.map((d) => [d, z.number()])) as Record<(typeof DOMAIN_CODES)[number], z.ZodNumber>,
);
const stopRecordSchema = z.object({ remaining: z.number(), date: z.string(), reason: z.string() });

export const childModelSchema = z.object({
  theta: thetaSchema,
  delta: z.record(z.string(), z.number()),
  stop: z.record(z.string(), stopRecordSchema),
  xp: z.number(),
  badges: z.array(z.string()),
  counts: z.record(z.string(), z.number()),
});

/** Строка child_model → ChildModel. */
export function modelFromRow(row: {
  theta: unknown;
  delta: unknown;
  stop: unknown;
  xp: number;
  badges: string[];
  counts: unknown;
}): ChildModel {
  return childModelSchema.parse({ ...row }) as ChildModel;
}

/** Произвольный JSON (modelBefore/modelAfter) → ChildModel. */
export function modelFromJson(value: unknown): ChildModel {
  return childModelSchema.parse(value) as ChildModel;
}

/** ChildModel → поля строки child_model. */
export function modelToRow(model: ChildModel) {
  return {
    theta: model.theta as unknown as Prisma.InputJsonValue,
    delta: model.delta as unknown as Prisma.InputJsonValue,
    stop: model.stop as unknown as Prisma.InputJsonValue,
    xp: model.xp,
    badges: [...model.badges],
    counts: model.counts as unknown as Prisma.InputJsonValue,
  };
}

export function toJson<T>(value: T): Prisma.InputJsonValue {
  return value as unknown as Prisma.InputJsonValue;
}

export function profileFromChild(child: {
  birthYear: number;
  birthMonth: number;
  goals: string[];
  constraints: string[];
  blocked: string[];
}): ChildProfile {
  return {
    birthYear: child.birthYear,
    birthMonth: child.birthMonth,
    goals: child.goals.filter((g): g is GoalKey => (GOAL_KEYS as readonly string[]).includes(g)),
    constraints: child.constraints.filter((c): c is ConstraintKey => (CONSTRAINT_KEYS as readonly string[]).includes(c)),
    blocked: [...child.blocked],
  };
}

const weightsSchema = z.object({ need: z.number(), diff: z.number(), var: z.number(), eng: z.number() });

export function settingsFromRow(
  row: { weights: unknown; target: number; sessionMin: number; gamification: boolean; showScores: boolean } | null,
): EngineSettings {
  if (!row) return { ...DEFAULT_SETTINGS, weights: { ...DEFAULT_SETTINGS.weights } };
  const weights = weightsSchema.safeParse(row.weights);
  return {
    weights: weights.success ? weights.data : { ...DEFAULT_SETTINGS.weights },
    target: row.target,
    sessionMin: row.sessionMin,
    gamification: row.gamification,
    showScores: row.showScores,
  };
}

export interface LessonItemRow {
  exerciseId: string;
  position: number;
  removed: boolean;
  q: number | null;
  engagement: number | null;
  stopped: boolean;
  stopReason: string | null;
  note: string | null;
  gameMetrics: unknown;
}

/** Результат пункта занятия или null, если пункт не выполнялся (нет оценки и не остановлен). */
export function itemResultFromRow(item: LessonItemRow): ItemResult | null {
  if (item.removed) return null;
  if (!item.stopped && item.q === null) return null;
  return {
    exerciseId: item.exerciseId,
    q: item.stopped ? null : (item.q as Score03),
    engagement: item.engagement,
    stopped: item.stopped,
    stopReason: item.stopReason ?? undefined,
    note: item.note ?? undefined,
    game: (item.gameMetrics ?? undefined) as GameMetrics | undefined,
  };
}

/** Завершённые занятия → история для движка (хронологически). */
export function historyFromLessons(
  lessons: { status: string; completedAt: Date | null; plannedFor: Date; items: LessonItemRow[] }[],
): History {
  return lessons
    .filter((l) => l.status === "completed")
    .sort((a, b) => (a.completedAt ?? a.plannedFor).getTime() - (b.completedAt ?? b.plannedFor).getTime())
    .map((l) => ({
      date: isoDate(l.completedAt ?? l.plannedFor),
      items: [...l.items]
        .sort((a, b) => a.position - b.position)
        .map(itemResultFromRow)
        .filter((r): r is ItemResult => r !== null),
    }));
}

export function planFromJson(value: unknown): Plan {
  return value as Plan;
}

/** YYYY-MM-DD в часовом поясе Казахстана (UTC+5). */
export function isoDate(d: Date): string {
  const local = new Date(d.getTime() + 5 * 60 * 60 * 1000);
  return local.toISOString().slice(0, 10);
}

/** "YYYY-MM-DD" + час по Казахстану → Date. */
export function dateAtKz(isoDay: string, hour = 10, minute = 0): Date {
  const [y, m, d] = isoDay.slice(0, 10).split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d, hour - 5, minute));
}

export function buildPlanInput(args: {
  child: { birthYear: number; birthMonth: number; goals: string[]; constraints: string[]; blocked: string[] };
  model: ChildModel;
  history: History;
  settings: EngineSettings;
  assessmentsCount: number;
  now: Date;
}): PlanInput {
  return {
    catalog: [...CATALOG],
    profile: profileFromChild(args.child),
    model: args.model,
    history: args.history,
    settings: args.settings,
    assessmentsCount: args.assessmentsCount,
    now: args.now,
  };
}
