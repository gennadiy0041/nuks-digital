import "server-only";
import type { AuditActionName } from "@/components/cabinet/audit-format";
import type { Prisma } from "@/generated/prisma/client";
import type { AuthContext } from "@/lib/auth/context";
import { prisma } from "@/lib/db";

/**
 * Действия журнала — список AUDIT_ACTIONS в components/cabinet/audit-format.ts (там же подписи, группы фильтра
 * и подробности на ru/kk/en). Новое действие добавляется туда и в messages/<locale>/cabinet.json (audit.actions),
 * иначе упадёт audit-format.test.ts. Доступ к данным ребёнка (child.view, parent.view) пишется тоже —
 * это требование к работе с данными детей.
 */
export type AuditAction = AuditActionName;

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
