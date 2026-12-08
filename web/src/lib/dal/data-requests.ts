import "server-only";
import { z } from "zod";
import {
  DATA_REQUEST_TYPES,
  FamilyError,
  REJECT_COMMENT_MIN,
  RESOLVE_COMMENT_MAX,
  type DataRequestType,
} from "@/components/parent/rules";
import { logAudit, logAuditFor } from "@/lib/audit";
import type { AuthContext } from "@/lib/auth/context";
import { getGuardedChild, type ParentContext } from "@/lib/auth/parent";
import { prisma } from "@/lib/db";
import { getAccessibleChild } from "@/lib/dal/access";

/**
 * Права законного представителя на данные ребёнка (PROMPT §10): запрос выгрузки или удаления.
 * Родитель только отправляет запрос (не больше одного открытого на тип); исполняет центр — специалист выгружает файл,
 * руководитель удаляет данные на странице ребёнка — и отмечает запрос выполненным или отклоняет с объяснением.
 */

export type DataRequestStatus = "open" | "done" | "rejected";

export interface DataRequestView {
  id: string;
  type: DataRequestType;
  status: DataRequestStatus;
  createdAt: Date;
  resolvedAt: Date | null;
  /** Ответ центра (виден родителю). */
  comment: string | null;
  /** Кто попросил — только для специалиста. */
  requestedBy?: { name: string; relation: string | null } | null;
}

function asType(v: string): DataRequestType | null {
  return (DATA_REQUEST_TYPES as readonly string[]).includes(v) ? (v as DataRequestType) : null;
}

function asStatus(v: string): DataRequestStatus {
  return v === "done" || v === "rejected" ? v : "open";
}

/** Запросы по ребёнку, новые сверху. Доступ к ребёнку проверяет вызывающий код. */
export async function listDataRequests(
  child: { id: string; organizationId: string },
  opts: { withRequester?: boolean } = {},
): Promise<DataRequestView[]> {
  const rows = await prisma.dataRequest.findMany({
    where: { childId: child.id, organizationId: child.organizationId },
    orderBy: { createdAt: "desc" },
    take: 20,
  });
  let names = new Map<string, string>();
  let relations = new Map<string, string>();
  if (opts.withRequester && rows.length > 0) {
    const ids = [...new Set(rows.map((r) => r.requestedByUserId))];
    const [users, guardians] = await Promise.all([
      prisma.user.findMany({ where: { id: { in: ids } }, select: { id: true, name: true } }),
      prisma.childGuardian.findMany({ where: { childId: child.id, userId: { in: ids } }, select: { userId: true, relation: true } }),
    ]);
    names = new Map(users.map((u) => [u.id, u.name]));
    relations = new Map(guardians.map((g) => [g.userId, g.relation]));
  }
  const out: DataRequestView[] = [];
  for (const r of rows) {
    const type = asType(r.type);
    if (!type) continue;
    out.push({
      id: r.id,
      type,
      status: asStatus(r.status),
      createdAt: r.createdAt,
      resolvedAt: r.resolvedAt,
      comment: r.comment,
      ...(opts.withRequester
        ? {
            requestedBy: names.has(r.requestedByUserId)
              ? { name: names.get(r.requestedByUserId)!, relation: relations.get(r.requestedByUserId) ?? null }
              : null,
          }
        : {}),
    });
  }
  return out;
}

/* ───────────────────────── Родитель ───────────────────────── */

const typeSchema = z.enum(DATA_REQUEST_TYPES);

/** Запрос выгрузки или удаления. Не больше одного открытого запроса каждого типа по ребёнку. */
export async function createDataRequest(ctx: ParentContext, childId: string, type: DataRequestType) {
  const parsed = typeSchema.safeParse(type);
  if (!parsed.success) throw new FamilyError("validation");
  const guarded = getGuardedChild(ctx, childId);

  const request = await prisma.$transaction(async (tx) => {
    // Блокировка строки ребёнка: два одновременных нажатия не создадут два открытых запроса.
    const locked = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM child WHERE id = ${guarded.childId} AND "organizationId" = ${guarded.organizationId} FOR UPDATE`;
    if (locked.length === 0) throw new FamilyError("validation");
    const open = await tx.dataRequest.findFirst({
      where: { childId: guarded.childId, organizationId: guarded.organizationId, type: parsed.data, status: "open" },
      select: { id: true },
    });
    if (open) throw new FamilyError("requestOpen");
    return tx.dataRequest.create({
      data: {
        childId: guarded.childId,
        organizationId: guarded.organizationId,
        type: parsed.data,
        requestedByUserId: ctx.user.id,
      },
      select: { id: true },
    });
  });
  await logAuditFor({ organizationId: guarded.organizationId, actorId: ctx.user.id }, "data.request", {
    childId: guarded.childId,
    payload: { requestId: request.id, type: parsed.data },
  });
  return request.id;
}

/* ───────────────────────── Центр ───────────────────────── */

const resolveSchema = z
  .object({
    status: z.enum(["done", "rejected"]),
    comment: z.string().trim().max(RESOLVE_COMMENT_MAX),
  })
  .refine((v) => v.status !== "rejected" || v.comment.length >= REJECT_COMMENT_MIN, { message: "commentRequired" });
export type ResolveDataRequestInput = z.input<typeof resolveSchema>;

/**
 * Отметить запрос выполненным или отклонить (с объяснением — его увидит родитель).
 * Запросы на удаление решает только руководитель или старший специалист: только они могут удалить данные.
 */
export async function resolveDataRequest(ctx: AuthContext, childId: string, requestId: string, input: ResolveDataRequestInput) {
  const parsed = resolveSchema.safeParse(input);
  if (!parsed.success) {
    throw new FamilyError(parsed.error.issues.some((i) => i.message === "commentRequired") ? "commentRequired" : "validation");
  }
  const child = await getAccessibleChild(ctx, childId);
  const request = await prisma.dataRequest.findFirst({
    where: { id: requestId, childId: child.id, organizationId: ctx.org.id },
    select: { id: true, type: true, status: true },
  });
  if (!request || request.status !== "open") throw new FamilyError("requestGone");
  if (request.type === "delete" && !ctx.isHead) throw new FamilyError("headOnly");

  const res = await prisma.dataRequest.updateMany({
    where: { id: request.id, childId: child.id, organizationId: ctx.org.id, status: "open" },
    data: {
      status: parsed.data.status,
      comment: parsed.data.comment || null,
      resolvedAt: new Date(),
      resolvedByUserId: ctx.user.id,
    },
  });
  if (res.count === 0) throw new FamilyError("requestGone");
  await logAudit(ctx, "data.request.resolve", {
    childId: child.id,
    payload: { requestId: request.id, type: request.type, status: parsed.data.status },
  });
}

/** Есть ли открытый запрос на выгрузку по ребёнку (для кнопки «Выгрузить данные» во вкладке «Семья»). */
export async function hasOpenRequest(ctx: AuthContext, childId: string, requestId: string, type: DataRequestType) {
  const child = await getAccessibleChild(ctx, childId);
  const row = await prisma.dataRequest.findFirst({
    where: { id: requestId, childId: child.id, organizationId: ctx.org.id, type, status: "open" },
    select: { id: true },
  });
  return !!row;
}
