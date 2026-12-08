import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import type { AuthContext } from "@/lib/auth/context";
import { prisma } from "@/lib/db";

/**
 * Действия журнала. Доступ к данным ребёнка (child.view, parent.view) пишется тоже — это требование к работе с данными детей.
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
  | "data.delete"
  // Фаза 3: семья
  | "parent.invite"
  | "parent.accept"
  | "parent.revoke"
  | "parent.view"
  | "homework.assign"
  | "homework.remove"
  | "homework.done"
  | "data.request"
  | "data.request.resolve"
  | "report.pdf"
  // Фаза 3: команда центра и тариф
  | "staff.invite"
  | "staff.join"
  | "staff.role"
  | "staff.remove"
  | "exercise.homeSafe"
  | "plan.request"
  | "plan.activate";

export async function logAudit(
  ctx: Pick<AuthContext, "org" | "user">,
  action: AuditAction,
  opts: { childId?: string | null; payload?: Prisma.InputJsonValue } = {},
) {
  await logAuditFor({ organizationId: ctx.org.id, actorId: ctx.user.id }, action, opts);
}

/**
 * Запись в журнал без контекста кабинета (родитель, приглашённый специалист, администратор платформы).
 * organizationId — центр, к которому относится действие (центр ребёнка, центр приглашения).
 */
export async function logAuditFor(
  who: { organizationId: string; actorId: string | null },
  action: AuditAction,
  opts: { childId?: string | null; payload?: Prisma.InputJsonValue } = {},
) {
  await prisma.auditLog.create({
    data: {
      organizationId: who.organizationId,
      actorId: who.actorId,
      childId: opts.childId ?? null,
      action,
      payload: opts.payload,
    },
  });
}
