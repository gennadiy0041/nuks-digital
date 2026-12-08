"use server";

import { revalidatePath } from "next/cache";
import { getTranslations } from "next-intl/server";
import { z } from "zod";
import { requireAuth } from "@/lib/auth/context";
import { ProcessingStoppedError } from "@/lib/dal/access";
import {
  ChildWriteError,
  archiveChild,
  grantConsent,
  releasePause,
  revokeConsent,
  unarchiveChild,
  updateChild,
  type ChildEditInput,
  type ConsentInput,
} from "@/lib/dal/children";

export type ActionResult<T = object> = ({ ok: true } & T) | { ok: false; error: string };

const idSchema = z.string().trim().min(1).max(64);

/** Ожидаемые ошибки записи → понятное сообщение; остальное (в т. ч. 404 чужого ребёнка) пробрасывается. */
async function toError(e: unknown): Promise<{ ok: false; error: string }> {
  const t = await getTranslations("cabinet");
  if (e instanceof ChildWriteError) return { ok: false, error: t(`errors.${e.code}`) };
  if (e instanceof ProcessingStoppedError) return { ok: false, error: t("errors.stopped") };
  throw e;
}

/** Все страницы кабинета динамические: сбрасываем клиентский кэш маршрутов кабинета целиком. */
function refresh() {
  revalidatePath("/app", "layout");
}

export async function updateChildAction(childId: string, input: ChildEditInput): Promise<ActionResult<{ changed: number }>> {
  const ctx = await requireAuth();
  const id = idSchema.parse(childId);
  try {
    const { changed } = await updateChild(ctx, id, input, new Date());
    refresh();
    return { ok: true, changed: changed.length };
  } catch (e) {
    return toError(e);
  }
}

export async function revokeConsentAction(childId: string): Promise<ActionResult> {
  const ctx = await requireAuth();
  const id = idSchema.parse(childId);
  await revokeConsent(ctx, id);
  refresh();
  return { ok: true };
}

export async function grantConsentAction(childId: string, input: ConsentInput): Promise<ActionResult> {
  const ctx = await requireAuth();
  const id = idSchema.parse(childId);
  try {
    await grantConsent(ctx, id, input);
    refresh();
    return { ok: true };
  } catch (e) {
    return toError(e);
  }
}

export async function archiveChildAction(childId: string): Promise<ActionResult> {
  const ctx = await requireAuth();
  const id = idSchema.parse(childId);
  await archiveChild(ctx, id);
  refresh();
  return { ok: true };
}

export async function unarchiveChildAction(childId: string): Promise<ActionResult<{ status: string }>> {
  const ctx = await requireAuth();
  const id = idSchema.parse(childId);
  const status = await unarchiveChild(ctx, id);
  refresh();
  return { ok: true, status };
}

/** «Вернуть раньше» на профиле: снять паузу после стоп-сигнала (только специалист, пишется в журнал). */
export async function releasePauseAction(childId: string, exerciseId: string): Promise<ActionResult> {
  const ctx = await requireAuth();
  const id = idSchema.parse(childId);
  const ex = z.string().trim().min(1).max(32).parse(exerciseId);
  try {
    await releasePause(ctx, id, ex);
    refresh();
    return { ok: true };
  } catch (e) {
    return toError(e);
  }
}
