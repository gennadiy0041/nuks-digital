"use server";

import { revalidatePath } from "next/cache";
import { getTranslations } from "next-intl/server";
import { z } from "zod";
import { toLang } from "@/components/lesson/format";
import { getParentT } from "@/components/parent/intl";
import { FamilyError, MAX_ACTIVE_TASKS, MAX_PENDING_INVITES } from "@/components/parent/rules";
import { getAppLocale } from "@/i18n/locale";
import { requireAuth } from "@/lib/auth/context";
import { exportChildData, type ChildDataFile } from "@/lib/dal/children";
import { hasOpenRequest, resolveDataRequest } from "@/lib/dal/data-requests";
import { assignHomeTask, removeHomeTask } from "@/lib/dal/homework";
import { createParentInvite, revokeGuardian, revokeParentInvite } from "@/lib/dal/parents";
import { formatDate } from "@/lib/format";

/**
 * Вкладка «Семья» кабинета специалиста: приглашения родителей, доступ, задания домой, запросы на данные.
 * В каждом действии — вход (requireAuth), доступ к ребёнку (getAccessibleChild в DAL), проверка ввода, журнал.
 */

export type FamilyActionResult<T = object> = ({ ok: true } & T) | { ok: false; error: string };

const idSchema = z.string().trim().min(1).max(64);

async function toError(e: unknown): Promise<{ ok: false; error: string }> {
  if (e instanceof FamilyError) {
    const t = await getParentT("errors");
    return { ok: false, error: t(e.code, { max: e.code === "tooManyInvites" ? MAX_PENDING_INVITES : MAX_ACTIVE_TASKS }) };
  }
  throw e;
}

function refresh(childId: string) {
  revalidatePath(`/app/children/${childId}`, "layout");
}

/** Новое приглашение: ссылка показывается один раз (в БД — только хэш токена). */
export async function createParentInviteAction(
  childId: string,
  relation: string,
): Promise<FamilyActionResult<{ token: string; expiresText: string }>> {
  const ctx = await requireAuth();
  const id = idSchema.parse(childId);
  try {
    const { token, expiresAt } = await createParentInvite(ctx, id, z.string().max(40).parse(relation));
    refresh(id);
    return { ok: true, token, expiresText: formatDate(expiresAt, { locale: await getAppLocale() }) };
  } catch (e) {
    return toError(e);
  }
}

export async function revokeParentInviteAction(childId: string, inviteId: string): Promise<FamilyActionResult> {
  const ctx = await requireAuth();
  const id = idSchema.parse(childId);
  try {
    await revokeParentInvite(ctx, id, idSchema.parse(inviteId));
    refresh(id);
    return { ok: true };
  } catch (e) {
    return toError(e);
  }
}

export async function revokeGuardianAction(childId: string, guardianId: string): Promise<FamilyActionResult> {
  const ctx = await requireAuth();
  const id = idSchema.parse(childId);
  try {
    await revokeGuardian(ctx, id, idSchema.parse(guardianId));
    refresh(id);
    return { ok: true };
  } catch (e) {
    return toError(e);
  }
}

export async function assignHomeTaskAction(
  childId: string,
  input: { exerciseId: string; note: string },
): Promise<FamilyActionResult> {
  const ctx = await requireAuth();
  const id = idSchema.parse(childId);
  try {
    await assignHomeTask(ctx, id, {
      exerciseId: z.string().max(64).parse(input?.exerciseId),
      note: z.string().max(2000).parse(input?.note ?? ""),
    });
    refresh(id);
    return { ok: true };
  } catch (e) {
    if (e instanceof z.ZodError) return toError(new FamilyError("validation"));
    return toError(e);
  }
}

export async function removeHomeTaskAction(childId: string, taskId: string): Promise<FamilyActionResult> {
  const ctx = await requireAuth();
  const id = idSchema.parse(childId);
  try {
    await removeHomeTask(ctx, id, idSchema.parse(taskId));
    refresh(id);
    return { ok: true };
  } catch (e) {
    return toError(e);
  }
}

/** Выгрузка по запросу родителя: тот же файл, что и на странице ребёнка (exportChildData, пишется в журнал). */
export async function exportForRequestAction(childId: string, requestId: string): Promise<FamilyActionResult<ChildDataFile>> {
  const ctx = await requireAuth();
  const id = idSchema.parse(childId);
  if (!(await hasOpenRequest(ctx, id, idSchema.parse(requestId), "export"))) return toError(new FamilyError("requestGone"));
  const t = await getTranslations("cabinet");
  const file = await exportChildData(ctx, id, new Date(), t, toLang(await getAppLocale()));
  return { ok: true, ...file };
}

export async function resolveDataRequestAction(
  childId: string,
  requestId: string,
  input: { status: string; comment: string },
): Promise<FamilyActionResult> {
  const ctx = await requireAuth();
  const id = idSchema.parse(childId);
  try {
    const status = z.enum(["done", "rejected"]).parse(input?.status);
    await resolveDataRequest(ctx, id, idSchema.parse(requestId), { status, comment: z.string().max(2000).parse(input?.comment ?? "") });
    refresh(id);
    return { ok: true };
  } catch (e) {
    if (e instanceof z.ZodError) return toError(new FamilyError("validation"));
    return toError(e);
  }
}
