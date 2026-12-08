"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { teamErrorMessage, validationError, type TeamActionResult } from "@/components/team/action-errors";
import { requireHead } from "@/lib/auth/context";
import { setExerciseHomeSafe } from "@/lib/dal/team";

const schema = z.object({
  exerciseId: z.string().trim().regex(/^[A-Za-z0-9_-]{1,32}$/),
  homeSafe: z.boolean(),
});

/** «Можно давать домой» — решение центра по упражнению каталога (пишется в журнал: exercise.homeSafe). */
export async function setHomeSafeAction(input: {
  exerciseId: string;
  homeSafe: boolean;
}): Promise<TeamActionResult<{ deactivated: number }>> {
  const ctx = await requireHead();
  const parsed = schema.safeParse(input);
  if (!parsed.success) return validationError();
  try {
    const res = await setExerciseHomeSafe(ctx, parsed.data.exerciseId, parsed.data.homeSafe);
    // Список «безопасно дома» нужен и вкладке «Семья» (назначение заданий), и кабинету родителя.
    revalidatePath("/app", "layout");
    revalidatePath("/parent", "layout");
    return { ok: true, deactivated: res.deactivated };
  } catch (e) {
    return teamErrorMessage(e);
  }
}
