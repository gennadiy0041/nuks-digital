import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import type { AuthContext } from "@/lib/auth/context";
import { prisma } from "@/lib/db";

/**
 * Действия журнала. Доступ к данным ребёнка (child.view) пишется тоже — это требование к работе с данными детей.
 */
export type AuditAction =
  | "account.register"
  | "demo.create"
  | "child.create"
  | "child.view"
  | "child.update"
  | "child.archive"
  | "child.transfer"
  | "consent.grant"
  | "consent.revoke"
  | "assessment.create"
  | "plan.create"
  | "plan.accept"
  | "plan.replace"
  | "plan.remove"
  | "plan.restore"
  | "plan.reset"
  | "lesson.start"
  | "lesson.result"
  | "lesson.stop"
  | "lesson.complete"
  | "lesson.cancel"
  | "kid.pair"
  | "settings.update"
  | "data.export"
  | "data.delete";

export async function logAudit(
  ctx: Pick<AuthContext, "org" | "user">,
  action: AuditAction,
  opts: { childId?: string | null; payload?: Prisma.InputJsonValue } = {},
) {
  await prisma.auditLog.create({
    data: {
      organizationId: ctx.org.id,
      actorId: ctx.user.id,
      childId: opts.childId ?? null,
      action,
      payload: opts.payload,
    },
  });
}
