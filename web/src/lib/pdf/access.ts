import "server-only";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { childScope, getAuthContext, type AuthContext } from "@/lib/auth/context";
import { getParentContext, type ParentContext } from "@/lib/auth/parent";
import { prisma } from "@/lib/db";
import type { ReportAudience } from "./params";

/**
 * Кто скачивает PDF и можно ли ему. Без редиректов и notFound() — route handler сам отвечает 401/404.
 * - Специалист (вход + организация + childScope: рядовой — только свои дети): обе версии, parent и specialist.
 * - Законный представитель (child_guardian): только версия для родителя и только своего ребёнка.
 * Чужой или несуществующий ребёнок → 404 (не раскрываем, что запись есть).
 */

const childSelect = {
  id: true,
  displayName: true,
  specialistId: true,
  organizationId: true,
  coach: true,
  isDemo: true,
  status: true,
  // Фильтры безопасности заданий домой (возраст, ограничения, ручное исключение) — как в кабинете родителя.
  birthYear: true,
  birthMonth: true,
  goals: true,
  constraints: true,
  blocked: true,
} as const;

export interface ReportChild {
  id: string;
  displayName: string;
  specialistId: string | null;
  organizationId: string;
  coach: string;
  isDemo: boolean;
  /** active | archived | stopped */
  status: string;
  birthYear: number;
  birthMonth: number;
  goals: string[];
  constraints: string[];
  blocked: string[];
}

export type ReportAccess =
  | { ok: true; by: "specialist"; ctx: AuthContext; child: ReportChild; centerName: string }
  | { ok: true; by: "parent"; parent: ParentContext; child: ReportChild; centerName: string }
  | { ok: false; status: 401 | 404 };

export async function resolveReportAccess(childId: string, audience: ReportAudience): Promise<ReportAccess> {
  const ctx = await getAuthContext();
  if (ctx) {
    const child = await prisma.child.findFirst({ where: { id: childId, ...childScope(ctx) }, select: childSelect });
    if (child) return { ok: true, by: "specialist", ctx, child, centerName: ctx.org.name };
  }

  // Специалист может быть и родителем ребёнка из другого центра — тогда проверяем связь законного представителя.
  const parent = await getParentContext();
  if (parent && audience === "parent") {
    const link = parent.children.find((c) => c.childId === childId);
    if (link) {
      const child = await prisma.child.findFirst({
        where: { id: link.childId, organizationId: link.organizationId },
        select: childSelect,
      });
      if (child) return { ok: true, by: "parent", parent, child, centerName: link.organizationName };
    }
  }

  if (ctx || parent) return { ok: false, status: 404 };
  const session = await auth.api.getSession({ headers: await headers() });
  return { ok: false, status: session ? 404 : 401 };
}
