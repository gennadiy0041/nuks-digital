import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { groupFilter, type ActionGroupKey } from "@/components/cabinet/audit-format";
import { childScope, type AuthContext } from "@/lib/auth/context";
import { prisma } from "@/lib/db";

export const JOURNAL_PAGE_SIZE = 50;

export interface JournalEntry {
  id: string;
  createdAt: Date;
  action: string;
  payload: unknown;
  isMe: boolean;
  actorName: string | null;
  /** Ребёнок, если он доступен в контексте (иначе запись показывается без ссылки). */
  child: { id: string; displayName: string } | null;
  hadChild: boolean;
  /** Данные ребёнка удалены по запросу законного представителя (в журнале есть запись data.delete). */
  childDeleted: boolean;
}

/**
 * Записи журнала, видимые в контексте: руководитель — вся организация;
 * специалист — свои действия и записи о своих детях.
 */
async function journalScope(ctx: AuthContext): Promise<Prisma.AuditLogWhereInput> {
  if (ctx.isHead) return { organizationId: ctx.org.id };
  const ids = (await prisma.child.findMany({ where: childScope(ctx), select: { id: true } })).map((c) => c.id);
  return { organizationId: ctx.org.id, OR: [{ actorId: ctx.user.id }, { childId: { in: ids } }] };
}

async function decorate(
  ctx: AuthContext,
  rows: { id: string; createdAt: Date; action: string; payload: unknown; actorId: string | null; childId: string | null }[],
): Promise<JournalEntry[]> {
  const actorIds = [...new Set(rows.map((r) => r.actorId).filter((x): x is string => !!x))];
  const childIds = [...new Set(rows.map((r) => r.childId).filter((x): x is string => !!x))];
  const [actors, children] = await Promise.all([
    actorIds.length
      ? prisma.member.findMany({
          where: { organizationId: ctx.org.id, userId: { in: actorIds } },
          select: { userId: true, user: { select: { name: true } } },
        })
      : Promise.resolve([]),
    childIds.length
      ? prisma.child.findMany({ where: { id: { in: childIds }, ...childScope(ctx) }, select: { id: true, displayName: true } })
      : Promise.resolve([]),
  ]);
  const actorName = new Map(actors.map((a) => [a.userId, a.user.name]));
  const childById = new Map(children.map((c) => [c.id, c]));
  // Ребёнка нет в выборке: либо он недоступен в контексте, либо его данные удалены по запросу.
  const missing = childIds.filter((id) => !childById.has(id));
  const deleted = new Set(
    missing.length
      ? (
          await prisma.auditLog.findMany({
            where: { organizationId: ctx.org.id, action: "data.delete", childId: { in: missing } },
            select: { childId: true },
          })
        ).map((r) => r.childId)
      : [],
  );
  return rows.map((r) => ({
    id: r.id,
    createdAt: r.createdAt,
    action: r.action,
    payload: r.payload,
    isMe: r.actorId === ctx.user.id,
    actorName: r.actorId ? (actorName.get(r.actorId) ?? null) : null,
    child: r.childId ? (childById.get(r.childId) ?? null) : null,
    hadChild: !!r.childId,
    childDeleted: !!r.childId && !childById.has(r.childId) && deleted.has(r.childId),
  }));
}

/** Последние действия для главной: без просмотров профиля и поштучных результатов (они есть в журнале). */
export async function getRecentActivity(ctx: AuthContext, limit = 6): Promise<JournalEntry[]> {
  const scope = await journalScope(ctx);
  const rows = await prisma.auditLog.findMany({
    where: { AND: [scope, { action: { notIn: ["child.view", "lesson.result"] } }] },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: limit,
  });
  return decorate(ctx, rows);
}

export interface JournalQuery {
  childId?: string | null;
  group?: ActionGroupKey | null;
  page: number;
}

export async function listJournal(ctx: AuthContext, query: JournalQuery) {
  const scope = await journalScope(ctx);
  const and: Prisma.AuditLogWhereInput[] = [scope];
  if (query.childId) and.push({ childId: query.childId });
  if (query.group) {
    const { actions, prefixes } = groupFilter(query.group);
    and.push({
      OR: [
        ...(actions.length ? [{ action: { in: [...actions] } }] : []),
        ...prefixes.map((p) => ({ action: { startsWith: p } })),
      ],
    });
  }
  const where: Prisma.AuditLogWhereInput = { AND: and };

  const total = await prisma.auditLog.count({ where });
  const pageCount = Math.max(1, Math.ceil(total / JOURNAL_PAGE_SIZE));
  const page = Math.min(Math.max(1, query.page), pageCount);
  const rows = await prisma.auditLog.findMany({
    where,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    skip: (page - 1) * JOURNAL_PAGE_SIZE,
    take: JOURNAL_PAGE_SIZE,
  });
  return { entries: await decorate(ctx, rows), total, page, pageCount };
}

/** Дети для фильтра журнала (включая архив). */
export async function journalChildren(ctx: AuthContext) {
  const rows = await prisma.child.findMany({
    where: { ...childScope(ctx) },
    select: { id: true, displayName: true },
  });
  return rows.sort((a, b) => a.displayName.localeCompare(b.displayName, "ru"));
}
