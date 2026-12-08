"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getParentT } from "@/components/parent/intl";
import { DATA_REQUEST_TYPES, FamilyError, MAX_ACTIVE_TASKS, MAX_PENDING_INVITES } from "@/components/parent/rules";
import { auth } from "@/lib/auth";
import { requireParent } from "@/lib/auth/parent";
import { createDataRequest } from "@/lib/dal/data-requests";
import { markHomeTaskDone } from "@/lib/dal/homework";
import { parentGrantConsent, parentRevokeConsent } from "@/lib/dal/parents";

/**
 * Действия кабинета родителя. Каждое: вход + законный представитель этого ребёнка (requireParent + getGuardedChild
 * внутри DAL), проверка ввода (zod), запись в журнал (в DAL), обновление страниц /parent.
 */

export type ParentActionResult<T = object> = ({ ok: true } & T) | { ok: false; error: string };

const idSchema = z.string().trim().min(1).max(64);

async function toError(e: unknown): Promise<{ ok: false; error: string }> {
  if (e instanceof FamilyError) {
    const t = await getParentT("errors");
    return { ok: false, error: t(e.code, { max: e.code === "tooManyInvites" ? MAX_PENDING_INVITES : MAX_ACTIVE_TASKS }) };
  }
  throw e;
}

function refresh() {
  revalidatePath("/parent", "layout");
}

/** «Мы сделали»: отметка задания домой (не чаще раза в день). */
export async function markHomeTaskDoneAction(childId: string, taskId: string): Promise<ParentActionResult<{ created: boolean }>> {
  const ctx = await requireParent();
  try {
    const { created } = await markHomeTaskDone(ctx, idSchema.parse(childId), idSchema.parse(taskId));
    refresh();
    return { ok: true, created };
  } catch (e) {
    return toError(e);
  }
}

/** Отзыв согласия: обработка данных ребёнка останавливается. */
export async function revokeConsentAction(childId: string): Promise<ParentActionResult<{ changed: boolean }>> {
  const ctx = await requireParent();
  try {
    const { changed } = await parentRevokeConsent(ctx, idSchema.parse(childId));
    refresh();
    return { ok: true, changed };
  } catch (e) {
    return toError(e);
  }
}

const grantSchema = z.object({ processing: z.literal(true), research: z.boolean() });

/** Согласие снова (или изменение отдельного согласия на обезличенные данные). */
export async function grantConsentAction(
  childId: string,
  input: { processing: boolean; research: boolean },
): Promise<ParentActionResult> {
  const ctx = await requireParent();
  const parsed = grantSchema.safeParse(input);
  if (!parsed.success) return toError(new FamilyError("validation"));
  try {
    await parentGrantConsent(ctx, idSchema.parse(childId), parsed.data);
    refresh();
    return { ok: true };
  } catch (e) {
    return toError(e);
  }
}

/** Запрос выгрузки или удаления данных — его исполняет центр. */
export async function createDataRequestAction(childId: string, type: string): Promise<ParentActionResult> {
  const ctx = await requireParent();
  const parsed = z.enum(DATA_REQUEST_TYPES).safeParse(type);
  if (!parsed.success) return toError(new FamilyError("validation"));
  try {
    await createDataRequest(ctx, idSchema.parse(childId), parsed.data);
    refresh();
    return { ok: true };
  } catch (e) {
    return toError(e);
  }
}

/** Выход из кабинета родителя — на страницу входа. */
export async function parentLogoutAction() {
  await auth.api.signOut({ headers: await headers() });
  redirect("/login");
}
