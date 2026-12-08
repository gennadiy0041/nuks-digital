"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { teamErrorMessage, type TeamActionResult } from "@/components/team/action-errors";
import { getTeamT } from "@/components/team/intl";
import { requireHead } from "@/lib/auth/context";
import { COMMENT_MAX, CONTACT_MAX, REQUESTABLE_PLANS, createPlanRequest } from "@/lib/dal/tariff";

type Field = "plan" | "contact" | "comment";
export type PlanRequestResult = TeamActionResult | { ok: false; error?: string; fieldErrors: Partial<Record<Field, string>> };

const schema = z.object({
  plan: z.enum(REQUESTABLE_PLANS, { error: "plan" }),
  contact: z.string().trim().min(3, "contact").max(CONTACT_MAX, "tooLong"),
  comment: z.string().trim().max(COMMENT_MAX, "tooLong"),
});

/** Заявка на тариф: без онлайн-оплаты, не больше одной открытой у центра (пишется в журнал: plan.request). */
export async function requestPlanAction(input: { plan: string; contact: string; comment: string }): Promise<PlanRequestResult> {
  const ctx = await requireHead();
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    const t = await getTeamT("tariff.errors");
    const fieldErrors: Partial<Record<Field, string>> = {};
    for (const issue of parsed.error.issues) {
      const name = issue.path[0] as Field | undefined;
      if (!name || fieldErrors[name]) continue;
      fieldErrors[name] = t(issue.message === "tooLong" ? "tooLong" : name === "plan" ? "plan" : "contact");
    }
    return { ok: false, fieldErrors };
  }
  try {
    await createPlanRequest(ctx, {
      plan: parsed.data.plan,
      contact: parsed.data.contact,
      comment: parsed.data.comment || null,
    });
    revalidatePath("/app/team/tariff");
    return { ok: true };
  } catch (e) {
    return teamErrorMessage(e);
  }
}
