import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import type { AuditAction } from "@/lib/audit";
import type { AuthContext } from "@/lib/auth/context";
import { prisma } from "@/lib/db";

/**
 * Тариф без онлайн-оплаты: руководитель оставляет заявку, администратор платформы подключает тариф вручную (/admin).
 * Цены — гипотеза пилотного этапа из docs/NUKS_SPEC.md §9 (на лендинге — «предварительно»).
 */

export const PLAN_KEYS = ["pilot", "center", "private"] as const;
export type PlanKey = (typeof PLAN_KEYS)[number];
export const REQUESTABLE_PLANS = ["center", "private"] as const;
export type RequestablePlan = (typeof REQUESTABLE_PLANS)[number];

/** ₸ в месяц. У частного специалиста — «от»: цена зависит от числа детей (уточняется по итогам пилота). */
export const PLAN_PRICES: Record<RequestablePlan, { amount: number; from: boolean }> = {
  center: { amount: 19_900, from: false },
  private: { amount: 3_900, from: true },
};

export const CONTACT_MAX = 120;
export const COMMENT_MAX = 600;

export type TariffErrorCode = "requestOpen" | "requestNotFound" | "ownerOnly";

export class TariffError extends Error {
  readonly code: TariffErrorCode;
  constructor(code: TariffErrorCode) {
    super(code);
    this.code = code;
  }
}

export function isPlanKey(value: string): value is PlanKey {
  return (PLAN_KEYS as readonly string[]).includes(value);
}

/* ───────────────────────── Кабинет руководителя ───────────────────────── */

export interface PlanRequestView {
  id: string;
  plan: RequestablePlan;
  status: "open" | "activated" | "rejected";
  contact: string | null;
  comment: string | null;
  createdAt: Date;
  resolvedAt: Date | null;
}

function toRequestView(r: {
  id: string;
  plan: string;
  status: string;
  contact: string | null;
  comment: string | null;
  createdAt: Date;
  resolvedAt: Date | null;
}): PlanRequestView {
  return {
    id: r.id,
    plan: r.plan === "private" ? "private" : "center",
    status: r.status === "activated" ? "activated" : r.status === "rejected" ? "rejected" : "open",
    contact: r.contact,
    comment: r.comment,
    createdAt: r.createdAt,
    resolvedAt: r.resolvedAt,
  };
}

export async function getTariffOverview(ctx: AuthContext) {
  const [org, requests] = await Promise.all([
    prisma.organization.findUnique({ where: { id: ctx.org.id }, select: { plan: true, planStatus: true, kind: true, isDemo: true } }),
    prisma.planRequest.findMany({ where: { organizationId: ctx.org.id }, orderBy: { createdAt: "desc" }, take: 20 }),
  ]);
  const views = requests.map(toRequestView);
  return {
    plan: (org && isPlanKey(org.plan) ? org.plan : "pilot") as PlanKey,
    planStatus: org?.planStatus ?? "active",
    kind: org?.kind === "private" ? ("private" as const) : ("center" as const),
    isDemo: org?.isDemo ?? false,
    open: views.find((r) => r.status === "open") ?? null,
    requests: views,
  };
}

/** Заявка на тариф. У центра не больше одной открытой заявки (проверка под блокировкой — без дублей при двойном клике). */
export async function createPlanRequest(
  ctx: AuthContext,
  input: { plan: RequestablePlan; contact: string; comment: string | null },
): Promise<PlanRequestView> {
  if (!ctx.isHead) throw new TariffError("ownerOnly");
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`plan:${ctx.org.id}`}))`;
    const open = await tx.planRequest.count({ where: { organizationId: ctx.org.id, status: "open" } });
    if (open > 0) throw new TariffError("requestOpen");
    const request = await tx.planRequest.create({
      data: {
        organizationId: ctx.org.id,
        plan: input.plan,
        requestedByUserId: ctx.user.id,
        contact: input.contact,
        comment: input.comment,
      },
    });
    await tx.auditLog.create({
      data: {
        organizationId: ctx.org.id,
        actorId: ctx.user.id,
        action: "plan.request" satisfies AuditAction,
        payload: { requestId: request.id, plan: input.plan },
      },
    });
    return toRequestView(request);
  });
}

/* ───────────────────────── Администратор платформы ───────────────────────── */

export interface AdminPlanRequest extends PlanRequestView {
  organization: {
    id: string;
    name: string;
    kind: string;
    city: string | null;
    isDemo: boolean;
    plan: string;
    planStatus: string;
  };
  requester: { name: string; email: string } | null;
}

async function withOrgAndRequester(
  rows: Prisma.PlanRequestGetPayload<{ include: { organization: true } }>[],
): Promise<AdminPlanRequest[]> {
  const userIds = [...new Set(rows.map((r) => r.requestedByUserId))];
  const users = userIds.length
    ? await prisma.user.findMany({ where: { id: { in: userIds } }, select: { id: true, name: true, email: true } })
    : [];
  const byId = new Map(users.map((u) => [u.id, u]));
  return rows.map((r) => {
    const u = byId.get(r.requestedByUserId);
    return {
      ...toRequestView(r),
      organization: {
        id: r.organization.id,
        name: r.organization.name,
        kind: r.organization.kind,
        city: r.organization.city,
        isDemo: r.organization.isDemo,
        plan: r.organization.plan,
        planStatus: r.organization.planStatus,
      },
      requester: u ? { name: u.name, email: u.email } : null,
    };
  });
}

/** Открытые заявки: реальные центры первыми, внутри — по времени (давние сверху). */
export async function listOpenPlanRequests(): Promise<AdminPlanRequest[]> {
  const rows = await prisma.planRequest.findMany({
    where: { status: "open" },
    include: { organization: true },
    orderBy: { createdAt: "asc" },
    take: 200,
  });
  const views = await withOrgAndRequester(rows);
  return views.sort((a, b) => Number(a.organization.isDemo) - Number(b.organization.isDemo));
}

export async function listResolvedPlanRequests(limit = 10): Promise<AdminPlanRequest[]> {
  const rows = await prisma.planRequest.findMany({
    where: { status: { in: ["activated", "rejected"] } },
    include: { organization: true },
    orderBy: [{ resolvedAt: "desc" }, { createdAt: "desc" }],
    take: limit,
  });
  return withOrgAndRequester(rows);
}

/**
 * Решение по заявке. «Подключить»: тариф организации = тариф заявки, planStatus = active, заявка закрыта,
 * в журнале центра — plan.activate. «Отклонить»: заявка закрыта, в журнале — plan.request с пометкой rejected.
 */
export async function resolvePlanRequest(
  admin: { id: string; email: string },
  requestId: string,
  decision: "activate" | "reject",
  now = new Date(),
) {
  return prisma.$transaction(async (tx) => {
    const request = await tx.planRequest.findFirst({ where: { id: requestId, status: "open" }, include: { organization: true } });
    if (!request) throw new TariffError("requestNotFound");
    const closed = await tx.planRequest.updateMany({
      where: { id: request.id, status: "open" },
      data: { status: decision === "activate" ? "activated" : "rejected", resolvedAt: now },
    });
    if (closed.count === 0) throw new TariffError("requestNotFound");
    if (decision === "activate") {
      await tx.organization.update({ where: { id: request.organizationId }, data: { plan: request.plan, planStatus: "active" } });
    }
    await tx.auditLog.create({
      data: {
        organizationId: request.organizationId,
        actorId: admin.id,
        action: (decision === "activate" ? "plan.activate" : "plan.request") satisfies AuditAction,
        payload:
          decision === "activate"
            ? { requestId: request.id, plan: request.plan, previousPlan: request.organization.plan, by: "platform-admin" }
            : { requestId: request.id, plan: request.plan, rejected: true, by: "platform-admin" },
      },
    });
    return { orgName: request.organization.name, plan: request.plan };
  });
}

export interface PilotRequestView {
  id: string;
  name: string;
  org: string | null;
  city: string | null;
  role: string | null;
  contact: string;
  message: string | null;
  createdAt: Date;
}

/** Заявки на пилот с лендинга — только чтение, новые первыми. */
export async function listPilotRequests(limit = 100): Promise<{ total: number; items: PilotRequestView[] }> {
  const [total, items] = await Promise.all([
    prisma.pilotRequest.count(),
    prisma.pilotRequest.findMany({ orderBy: { createdAt: "desc" }, take: limit }),
  ]);
  return { total, items };
}

export interface PlatformCounts {
  organizations: { real: number; demo: number };
  children: { real: number; demo: number };
  lessons: { real: number; demo: number };
}

/**
 * Общие показатели. Организации: демо — песочницы посетителей. Дети и занятия: демо — демо-дети из спецификации
 * (в песочницах и в сиде), реальные — остальные. Занятия — только проведённые (completed).
 */
export async function platformCounts(): Promise<PlatformCounts> {
  const [orgReal, orgDemo, childReal, childDemo, lessonReal, lessonDemo] = await Promise.all([
    prisma.organization.count({ where: { isDemo: false } }),
    prisma.organization.count({ where: { isDemo: true } }),
    prisma.child.count({ where: { isDemo: false } }),
    prisma.child.count({ where: { isDemo: true } }),
    prisma.lesson.count({ where: { status: "completed", child: { isDemo: false } } }),
    prisma.lesson.count({ where: { status: "completed", child: { isDemo: true } } }),
  ]);
  return {
    organizations: { real: orgReal, demo: orgDemo },
    children: { real: childReal, demo: childDemo },
    lessons: { real: lessonReal, demo: lessonDemo },
  };
}
