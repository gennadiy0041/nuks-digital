"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { actionError, invalidInput, type ActionResult } from "@/app/app/lessons/action-result";
import { requireAuth } from "@/lib/auth/context";
import {
  acceptAllPlanItems,
  acceptPlanItem,
  rebuildPlan,
  removePlanItem,
  replacePlanItem,
  resetPlan,
  restorePlanItem,
  startLesson,
} from "@/lib/dal/lessons";

const id = z.string().min(1).max(64);
const lessonInput = z.object({ lessonId: id });
const itemInput = z.object({ lessonId: id, itemId: id });
const replaceInput = z.object({ lessonId: id, itemId: id, exerciseId: z.string().min(1).max(32) });

function revalidatePlan(childId: string) {
  revalidatePath(`/app/children/${childId}/plan`);
  revalidatePath("/app");
}

export async function acceptPlanItemAction(input: z.input<typeof itemInput>): Promise<ActionResult> {
  const ctx = await requireAuth();
  const parsed = itemInput.safeParse(input);
  if (!parsed.success) return invalidInput();
  try {
    revalidatePlan(await acceptPlanItem(ctx, parsed.data.lessonId, parsed.data.itemId));
    return { ok: true };
  } catch (e) {
    return actionError(e);
  }
}

export async function acceptAllPlanItemsAction(input: z.input<typeof lessonInput>): Promise<ActionResult> {
  const ctx = await requireAuth();
  const parsed = lessonInput.safeParse(input);
  if (!parsed.success) return invalidInput();
  try {
    revalidatePlan(await acceptAllPlanItems(ctx, parsed.data.lessonId));
    return { ok: true };
  } catch (e) {
    return actionError(e);
  }
}

export async function replacePlanItemAction(input: z.input<typeof replaceInput>): Promise<ActionResult> {
  const ctx = await requireAuth();
  const parsed = replaceInput.safeParse(input);
  if (!parsed.success) return invalidInput();
  try {
    const { lessonId, itemId, exerciseId } = parsed.data;
    revalidatePlan(await replacePlanItem(ctx, lessonId, itemId, exerciseId));
    return { ok: true };
  } catch (e) {
    return actionError(e);
  }
}

export async function removePlanItemAction(input: z.input<typeof itemInput>): Promise<ActionResult> {
  const ctx = await requireAuth();
  const parsed = itemInput.safeParse(input);
  if (!parsed.success) return invalidInput();
  try {
    revalidatePlan(await removePlanItem(ctx, parsed.data.lessonId, parsed.data.itemId));
    return { ok: true };
  } catch (e) {
    return actionError(e);
  }
}

export async function restorePlanItemAction(input: z.input<typeof itemInput>): Promise<ActionResult> {
  const ctx = await requireAuth();
  const parsed = itemInput.safeParse(input);
  if (!parsed.success) return invalidInput();
  try {
    revalidatePlan(await restorePlanItem(ctx, parsed.data.lessonId, parsed.data.itemId));
    return { ok: true };
  } catch (e) {
    return actionError(e);
  }
}

/** «Вернуть план AI». */
export async function resetPlanAction(input: z.input<typeof lessonInput>): Promise<ActionResult> {
  const ctx = await requireAuth();
  const parsed = lessonInput.safeParse(input);
  if (!parsed.success) return invalidInput();
  try {
    revalidatePlan(await resetPlan(ctx, parsed.data.lessonId));
    return { ok: true };
  } catch (e) {
    return actionError(e);
  }
}

/** «Пересобрать план» по текущему профилю. */
export async function rebuildPlanAction(input: z.input<typeof lessonInput>): Promise<ActionResult> {
  const ctx = await requireAuth();
  const parsed = lessonInput.safeParse(input);
  if (!parsed.success) return invalidInput();
  try {
    revalidatePlan(await rebuildPlan(ctx, parsed.data.lessonId));
    return { ok: true };
  } catch (e) {
    return actionError(e);
  }
}

/** «Начать занятие» со страницы плана: занятие становится активным, клиент переходит на экран проведения. */
export async function startLessonFromPlanAction(
  input: z.input<typeof lessonInput>,
): Promise<ActionResult<{ lessonId: string }>> {
  const ctx = await requireAuth();
  const parsed = lessonInput.safeParse(input);
  if (!parsed.success) return invalidInput();
  try {
    const { childId } = await startLesson(ctx, parsed.data.lessonId);
    revalidatePlan(childId);
    revalidatePath(`/app/lessons/${parsed.data.lessonId}`);
    return { ok: true, lessonId: parsed.data.lessonId };
  } catch (e) {
    return actionError(e);
  }
}
