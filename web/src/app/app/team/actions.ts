"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { teamErrorMessage, validationError, type TeamActionResult } from "@/components/team/action-errors";
import { TEAM_ROLES } from "@/components/team/team-rules";
import { requireHead } from "@/lib/auth/context";
import {
  INVITE_ROLES,
  TITLE_MAX,
  changeMemberRole,
  createStaffInvite,
  removeMember,
  revokeStaffInvite,
} from "@/lib/dal/team";

const idSchema = z.string().trim().min(1).max(64);

/** Состав команды влияет на навигацию и видимость детей во всём кабинете. */
function refresh() {
  revalidatePath("/app", "layout");
}

const inviteSchema = z.object({
  role: z.enum(INVITE_ROLES),
  title: z.string().trim().max(TITLE_MAX),
});

/** Ссылка-приглашение специалиста: токен показывается один раз (в БД — только sha256). */
export async function createStaffInviteAction(input: {
  role: string;
  title: string;
}): Promise<TeamActionResult<{ token: string; expiresAt: string }>> {
  const ctx = await requireHead();
  const parsed = inviteSchema.safeParse(input);
  if (!parsed.success) return validationError();
  try {
    const { token, expiresAt } = await createStaffInvite(ctx, { role: parsed.data.role, title: parsed.data.title || null });
    refresh();
    return { ok: true, token, expiresAt: expiresAt.toISOString() };
  } catch (e) {
    return teamErrorMessage(e);
  }
}

export async function revokeStaffInviteAction(inviteId: string): Promise<TeamActionResult> {
  const ctx = await requireHead();
  const id = idSchema.safeParse(inviteId);
  if (!id.success) return validationError();
  try {
    await revokeStaffInvite(ctx, id.data);
    refresh();
    return { ok: true };
  } catch (e) {
    return teamErrorMessage(e);
  }
}

export async function changeMemberRoleAction(memberId: string, role: string): Promise<TeamActionResult<{ changed: boolean }>> {
  const ctx = await requireHead();
  const parsed = z.object({ memberId: idSchema, role: z.enum(TEAM_ROLES) }).safeParse({ memberId, role });
  if (!parsed.success) return validationError();
  try {
    const res = await changeMemberRole(ctx, parsed.data.memberId, parsed.data.role);
    refresh();
    return { ok: true, changed: res.changed };
  } catch (e) {
    return teamErrorMessage(e);
  }
}

export async function removeMemberAction(memberId: string): Promise<TeamActionResult> {
  const ctx = await requireHead();
  const id = idSchema.safeParse(memberId);
  if (!id.success) return validationError();
  try {
    await removeMember(ctx, id.data);
    refresh();
    return { ok: true };
  } catch (e) {
    return teamErrorMessage(e);
  }
}
