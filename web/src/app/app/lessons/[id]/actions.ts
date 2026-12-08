"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { actionError, invalidInput, type ActionResult } from "@/app/app/lessons/action-result";
import { requireAuth } from "@/lib/auth/context";
import {
  cancelLesson,
  completeLesson,
  recordResult,
  setCurrentIndex,
  startLesson,
  stopItem,
  unstopItem,
} from "@/lib/dal/lessons";

const id = z.string().min(1).max(64);
const lessonInput = z.object({ lessonId: id });
const itemInput = z.object({ lessonId: id, itemId: id });
const resultInput = z
  .object({
    lessonId: id,
    itemId: id,
    q: z.number().int().min(0).max(3).nullable().optional(),
    engagement: z.number().int().min(1).max(5).nullable().optional(),
    note: z.string().max(1000).nullable().optional(),
  })
  .refine((v) => v.q !== undefined || v.engagement !== undefined || v.note !== undefined);
const stopInput = z.object({
  lessonId: id,
  itemId: id,
  reason: z.string().min(1).max(120),
  details: z.string().max(500).nullable().optional(),
});
const indexInput = z.object({ lessonId: id, position: z.number().int().min(0).max(200) });

/** Ребёнок: профиль и вложенные страницы (план, динамика, отчёт) увидят свежие данные. */
function revalidateChild(childId: string) {
  revalidatePath(`/app/children/${childId}`, "layout");
}

export async function startLessonAction(input: z.input<typeof lessonInput>): Promise<ActionResult> {
  const ctx = await requireAuth();
  const parsed = lessonInput.safeParse(input);
  if (!parsed.success) return invalidInput();
  try {
    const { childId } = await startLesson(ctx, parsed.data.lessonId);
    revalidatePath(`/app/lessons/${parsed.data.lessonId}`);
    revalidatePath("/app");
    revalidateChild(childId);
    return { ok: true };
  } catch (e) {
    return actionError(e);
  }
}

export async function recordResultAction(input: z.input<typeof resultInput>): Promise<ActionResult> {
  const ctx = await requireAuth();
  const parsed = resultInput.safeParse(input);
  if (!parsed.success) return invalidInput();
  try {
    const { lessonId, itemId, q, engagement, note } = parsed.data;
    const { childId } = await recordResult(ctx, lessonId, itemId, { q, engagement, note });
    revalidateChild(childId);
    return { ok: true };
  } catch (e) {
    return actionError(e);
  }
}

export async function stopItemAction(input: z.input<typeof stopInput>): Promise<ActionResult<{ stopReason: string }>> {
  const ctx = await requireAuth();
  const parsed = stopInput.safeParse(input);
  if (!parsed.success) return invalidInput();
  try {
    const { lessonId, itemId, reason, details } = parsed.data;
    const { childId, stopReason } = await stopItem(ctx, lessonId, itemId, reason, details);
    revalidateChild(childId);
    return { ok: true, stopReason };
  } catch (e) {
    return actionError(e);
  }
}

export async function unstopItemAction(input: z.input<typeof itemInput>): Promise<ActionResult> {
  const ctx = await requireAuth();
  const parsed = itemInput.safeParse(input);
  if (!parsed.success) return invalidInput();
  try {
    const { childId } = await unstopItem(ctx, parsed.data.lessonId, parsed.data.itemId);
    revalidateChild(childId);
    return { ok: true };
  } catch (e) {
    return actionError(e);
  }
}

/** Текущая станция (currentIndex = position пункта) — её показывает детский экран. Навигация, в журнал не пишется. */
export async function setCurrentIndexAction(
  input: z.input<typeof indexInput>,
): Promise<ActionResult<{ position: number }>> {
  const ctx = await requireAuth();
  const parsed = indexInput.safeParse(input);
  if (!parsed.success) return invalidInput();
  try {
    const position = await setCurrentIndex(ctx, parsed.data.lessonId, parsed.data.position);
    return { ok: true, position };
  } catch (e) {
    return actionError(e);
  }
}

export async function completeLessonAction(input: z.input<typeof lessonInput>): Promise<ActionResult> {
  const ctx = await requireAuth();
  const parsed = lessonInput.safeParse(input);
  if (!parsed.success) return invalidInput();
  try {
    const { childId } = await completeLesson(ctx, parsed.data.lessonId);
    revalidatePath(`/app/lessons/${parsed.data.lessonId}`, "layout");
    revalidatePath("/app");
    revalidateChild(childId);
    return { ok: true };
  } catch (e) {
    return actionError(e);
  }
}

export async function cancelLessonAction(input: z.input<typeof lessonInput>): Promise<ActionResult<{ childId: string }>> {
  const ctx = await requireAuth();
  const parsed = lessonInput.safeParse(input);
  if (!parsed.success) return invalidInput();
  try {
    const { childId } = await cancelLesson(ctx, parsed.data.lessonId);
    revalidatePath(`/app/lessons/${parsed.data.lessonId}`, "layout");
    revalidatePath("/app");
    revalidateChild(childId);
    return { ok: true, childId };
  } catch (e) {
    return actionError(e);
  }
}
