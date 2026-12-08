import "server-only";
import {
  CHECKLIST,
  initModel,
  isAssessmentComplete,
  levelsFromAssessment,
  levelsFromModel,
  mergeReassessment,
  type AssessmentScores,
  type DomainLevels,
  type Score03,
} from "@nuks/engine";
import { z } from "zod";
import { logAudit } from "@/lib/audit";
import type { AuthContext } from "@/lib/auth/context";
import { prisma } from "@/lib/db";
import { getAccessibleChild } from "@/lib/dal/access";
import { ChildWriteError, assertWritable, getChildHeader, parseLevels, safeModel } from "@/lib/dal/children";
import { modelToRow, toJson } from "@/lib/engine-adapter";

export type AssessmentKind = "initial" | "repeat";

const scoreSchema = z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]);
const ITEM_IDS = new Set(CHECKLIST.map((i) => i.id));

/** Только пункты чек-листа, каждый 0–3; все 18 обязательны. */
export const assessmentScoresSchema = z
  .record(z.string(), scoreSchema)
  .refine((s) => Object.keys(s).every((k) => ITEM_IDS.has(k)), "unknown item")
  .refine((s) => isAssessmentComplete(s as Partial<AssessmentScores>), "incomplete");

export async function getAssessmentPageData(ctx: AuthContext, childId: string) {
  const { child } = await getChildHeader(ctx, childId);
  const [modelRow, last, count] = await Promise.all([
    prisma.childModel.findUnique({ where: { childId: child.id } }),
    prisma.assessment.findFirst({ where: { childId: child.id }, orderBy: { createdAt: "desc" } }),
    prisma.assessment.count({ where: { childId: child.id } }),
  ]);
  const model = safeModel(modelRow);
  return {
    child,
    kind: (count === 0 ? "initial" : "repeat") as AssessmentKind,
    count,
    lastAssessment: last ? { createdAt: last.createdAt, levels: parseLevels(last.levels) } : null,
    theta: model ? { ...model.theta } : null,
    currentLevels: model ? levelsFromModel(model) : null,
  };
}

export interface SavedAssessment {
  kind: AssessmentKind;
  levels: DomainLevels;
  levelsAfter: DomainLevels;
}

/**
 * Сохранение оценки (§3): первичная → initModel, повторная → mergeReassessment (50/50).
 * Пишет оценку, обновляет модель ребёнка и журнал. При остановленной обработке — ChildWriteError.
 */
export async function saveAssessment(ctx: AuthContext, childId: string, rawScores: unknown): Promise<SavedAssessment> {
  const parsed = assessmentScoresSchema.safeParse(rawScores);
  if (!parsed.success) throw new ChildWriteError("validation");
  const scores: AssessmentScores = {};
  for (const item of CHECKLIST) scores[item.id] = parsed.data[item.id] as Score03;

  const child = await getAccessibleChild(ctx, childId);
  assertWritable(child);
  const levels = levelsFromAssessment(scores);

  const result = await prisma.$transaction(async (tx) => {
    const [count, modelRow] = await Promise.all([
      tx.assessment.count({ where: { childId: child.id } }),
      tx.childModel.findUnique({ where: { childId: child.id } }),
    ]);
    const kind: AssessmentKind = count === 0 ? "initial" : "repeat";
    const current = safeModel(modelRow);
    const next = kind === "initial" ? initModel(levels) : mergeReassessment(current ?? initModel(levels), levels);
    const levelsAfter = levelsFromModel(next);
    await tx.assessment.create({
      data: {
        childId: child.id,
        authorId: ctx.user.id,
        kind,
        scores: toJson(scores),
        levels: toJson(levels),
        levelsAfter: toJson(levelsAfter),
      },
    });
    await tx.childModel.upsert({
      where: { childId: child.id },
      create: { childId: child.id, ...modelToRow(next) },
      update: modelToRow(next),
    });
    return { kind, levels, levelsAfter };
  });

  await logAudit(ctx, "assessment.create", {
    childId: child.id,
    payload: { kind: result.kind, levels: toJson(result.levels), levelsAfter: toJson(result.levelsAfter) },
  });
  return result;
}
