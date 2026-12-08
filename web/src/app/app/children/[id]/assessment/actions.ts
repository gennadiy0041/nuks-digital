"use server";

import { revalidatePath } from "next/cache";
import { getTranslations } from "next-intl/server";
import { z } from "zod";
import { requireAuth } from "@/lib/auth/context";
import { ProcessingStoppedError } from "@/lib/dal/access";
import { saveAssessment, type AssessmentKind } from "@/lib/dal/assessments";
import { ChildWriteError } from "@/lib/dal/children";

export type SaveAssessmentResult = { ok: true; kind: AssessmentKind } | { ok: false; error: string };

/** Сохранить оценку (все 18 пунктов, 0–3). Первичная → новая модель, повторная → слияние 50/50. */
export async function saveAssessmentAction(childId: string, scores: Record<string, number>): Promise<SaveAssessmentResult> {
  const ctx = await requireAuth();
  const id = z.string().trim().min(1).max(64).parse(childId);
  try {
    const saved = await saveAssessment(ctx, id, scores);
    revalidatePath("/app", "layout");
    return { ok: true, kind: saved.kind };
  } catch (e) {
    const t = await getTranslations("cabinet");
    if (e instanceof ChildWriteError) return { ok: false, error: t(`errors.${e.code}`) };
    if (e instanceof ProcessingStoppedError) return { ok: false, error: t("errors.stopped") };
    throw e;
  }
}
