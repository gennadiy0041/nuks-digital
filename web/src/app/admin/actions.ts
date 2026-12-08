"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { teamErrorMessage, validationError, type TeamActionResult } from "@/components/team/action-errors";
import { requirePlatformAdmin } from "@/lib/auth/admin";
import { resolvePlanRequest } from "@/lib/dal/tariff";

const schema = z.object({
  requestId: z.string().trim().min(1).max(64),
  decision: z.enum(["activate", "reject"]),
});

/** Подключить тариф по заявке или отклонить её (только администратор платформы; запись — в журнал центра). */
export async function resolvePlanRequestAction(requestId: string, decision: string): Promise<TeamActionResult> {
  const admin = await requirePlatformAdmin();
  const parsed = schema.safeParse({ requestId, decision });
  if (!parsed.success) return validationError();
  try {
    await resolvePlanRequest(admin, parsed.data.requestId, parsed.data.decision);
    revalidatePath("/admin");
    // Статус заявки и тариф видит руководитель центра на вкладке «Тариф».
    revalidatePath("/app/team/tariff");
    return { ok: true };
  } catch (e) {
    return teamErrorMessage(e);
  }
}
