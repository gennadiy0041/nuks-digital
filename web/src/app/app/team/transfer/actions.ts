"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { teamErrorMessage, validationError } from "@/components/team/action-errors";
import { requireHead } from "@/lib/auth/context";
import { TeamError, transferChild } from "@/lib/dal/team";

export type TransferResult =
  | { ok: true; childId: string; childName: string; toName: string; lessonsMoved: number }
  | { ok: false; error: string; lessonId?: string };

const schema = z.object({
  childId: z.string().trim().min(1).max(64),
  toMemberId: z.string().trim().min(1).max(64),
});

/** Передать ребёнка другому специалисту центра (руководитель / старший специалист). Пишется в журнал (child.transfer). */
export async function transferChildAction(input: { childId: string; toMemberId: string }): Promise<TransferResult> {
  const ctx = await requireHead();
  const parsed = schema.safeParse(input);
  if (!parsed.success) return validationError();
  try {
    const res = await transferChild(ctx, parsed.data.childId, parsed.data.toMemberId);
    // Видимость ребёнка меняется во всём кабинете (списки, главная, журнал у специалистов).
    revalidatePath("/app", "layout");
    return { ok: true, ...res };
  } catch (e) {
    const err = await teamErrorMessage(e);
    return e instanceof TeamError && e.lessonId ? { ...err, lessonId: e.lessonId } : err;
  }
}
