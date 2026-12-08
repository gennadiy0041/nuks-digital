"use server";

import { revalidatePath } from "next/cache";
import { getTranslations } from "next-intl/server";
import { requireAuth } from "@/lib/auth/context";
import { ChildWriteError, createChild, type NewChildInput } from "@/lib/dal/children";

export type CreateChildResult = { ok: true; childId: string } | { ok: false; error: string };

/** Новый ребёнок + согласие законного представителя (одна транзакция, журнал child.create и consent.grant). */
export async function createChildAction(input: NewChildInput): Promise<CreateChildResult> {
  const ctx = await requireAuth();
  try {
    const childId = await createChild(ctx, input, new Date());
    revalidatePath("/app", "layout");
    return { ok: true, childId };
  } catch (e) {
    if (e instanceof ChildWriteError) {
      const t = await getTranslations("cabinet");
      return { ok: false, error: t(`errors.${e.code}`) };
    }
    throw e;
  }
}
