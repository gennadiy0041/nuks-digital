import "server-only";
import { getTranslations } from "next-intl/server";
import type { Prisma } from "@/generated/prisma/client";
import { actorHint, actorLabel, groupFilter, type ActionGroupKey, type ActorKind } from "@/components/cabinet/audit-format";
import { intlTag } from "@/lib/format";
import { childScope, type AuthContext } from "@/lib/auth/context";
import { prisma } from "@/lib/db";

export const JOURNAL_PAGE_SIZE = 50;

export interface JournalEntry {
  id: string;
  createdAt: Date;
  action: string;
  payload: unknown;
  isMe: boolean;
  /**
   * Автор для показа на языке запроса: имя участника команды, «Айгерим (родитель)», «Администратор платформы»,
   * «Бекзат (не в команде)», «Пользователь» (аккаунта больше нет). null — запись без автора (система, планшет ребёнка).
   */
  actorName: string | null;
  actorKind: ActorKind;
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

type AuditRow = { id: string; createdAt: Date; action: string; payload: unknown; actorId: string | null; childId: string | null };

/**
 * Кто автор каждой записи. Участники команды — по членству в центре; остальные (родители, бывшие сотрудники,
 * администратор платформы) — по аккаунту и смыслу действия, чтобы живой человек не показывался как «Система».
 * Можно переиспользовать и вне журнала (например, в выгрузке данных ребёнка).
 */
export async function journalActors(
  organizationId: string,
  rows: Pick<AuditRow, "id" | "action" | "payload" | "actorId">[],
): Promise<Map<string, { kind: ActorKind; name: string | null }>> {
  const actorIds = [...new Set(rows.map((r) => r.actorId).filter((x): x is string => !!x))];
  const members = actorIds.length
    ? await prisma.member.findMany({
        where: { organizationId, userId: { in: actorIds } },
        select: { userId: true, user: { select: { name: true } } },
      })
    : [];
  const memberName = new Map(members.map((m) => [m.userId, m.user.name]));
  const others = actorIds.filter((id) => !memberName.has(id));
  const [users, guardians] = others.length
    ? await Promise.all([
        prisma.user.findMany({ where: { id: { in: others } }, select: { id: true, name: true } }),
        prisma.childGuardian.findMany({
          where: { userId: { in: others }, child: { organizationId } },
          select: { userId: true },
        }),
      ])
    : [[], []];
  const userName = new Map(users.map((u) => [u.id, u.name]));
  const guardianIds = new Set(guardians.map((g) => g.userId));

  const out = new Map<string, { kind: ActorKind; name: string | null }>();
  for (const r of rows) {
    if (!r.actorId) {
      out.set(r.id, { kind: "system", name: null });
      continue;
    }
    const hint = actorHint(r);
    if (hint === "platformAdmin") {
      out.set(r.id, { kind: "platformAdmin", name: memberName.get(r.actorId) ?? userName.get(r.actorId) ?? null });
    } else if (memberName.has(r.actorId)) {
      out.set(r.id, { kind: "member", name: memberName.get(r.actorId) ?? null });
    } else if (!userName.has(r.actorId)) {
      out.set(r.id, { kind: "unknown", name: null });
    } else if (hint === "parent" || guardianIds.has(r.actorId)) {
      out.set(r.id, { kind: "parent", name: userName.get(r.actorId) ?? null });
    } else {
      out.set(r.id, { kind: "former", name: userName.get(r.actorId) ?? null });
    }
  }
  return out;
}

async function decorate(ctx: AuthContext, rows: AuditRow[]): Promise<JournalEntry[]> {
  const childIds = [...new Set(rows.map((r) => r.childId).filter((x): x is string => !!x))];
  const [t, actors, children] = await Promise.all([
    getTranslations("cabinet"),
    journalActors(ctx.org.id, rows),
    childIds.length
      ? prisma.child.findMany({ where: { id: { in: childIds }, ...childScope(ctx) }, select: { id: true, displayName: true } })
      : Promise.resolve([]),
  ]);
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
  return rows.map((r) => {
    const actor = actors.get(r.id) ?? { kind: "system" as const, name: null };
    return {
      id: r.id,
      createdAt: r.createdAt,
      action: r.action,
      payload: r.payload,
      isMe: r.actorId === ctx.user.id,
      actorName: actor.kind === "system" ? null : actorLabel(actor.kind, actor.name, t),
      actorKind: actor.kind,
      child: r.childId ? (childById.get(r.childId) ?? null) : null,
      hadChild: !!r.childId,
      childDeleted: !!r.childId && !childById.has(r.childId) && deleted.has(r.childId),
    };
  });
}

/** Последние действия для главной: без просмотров (кабинета и родителя) и поштучных результатов (они есть в журнале). */
export async function getRecentActivity(ctx: AuthContext, limit = 6): Promise<JournalEntry[]> {
  const scope = await journalScope(ctx);
  const rows = await prisma.auditLog.findMany({
    where: { AND: [scope, { action: { notIn: ["child.view", "parent.view", "lesson.result"] } }] },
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

/** Дети для фильтра журнала (включая архив), по алфавиту языка интерфейса. */
export async function journalChildren(ctx: AuthContext, locale: string = "ru") {
  const rows = await prisma.child.findMany({
    where: { ...childScope(ctx) },
    select: { id: true, displayName: true },
  });
  const collator = new Intl.Collator(intlTag(locale));
  return rows.sort((a, b) => collator.compare(a.displayName, b.displayName));
}
