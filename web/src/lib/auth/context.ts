import "server-only";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";

export type OrgRole = "owner" | "admin" | "member";

export interface AuthContext {
  user: { id: string; name: string; email: string; isDemo: boolean; locale: string };
  session: { id: string; token: string };
  org: {
    id: string;
    name: string;
    kind: string;
    city: string | null;
    isDemo: boolean;
    demoExpiresAt: Date | null;
    plan: string;
    planStatus: string;
  };
  member: { id: string; role: OrgRole; title: string | null };
  /** Руководитель или старший специалист: видит всех детей организации. */
  isHead: boolean;
}

/**
 * Контекст текущего запроса: пользователь, активная организация и роль.
 * Проверка идёт на сервере в каждом запросе (proxy.ts делает лишь оптимистичный редирект).
 */
export const getAuthContext = cache(async (): Promise<AuthContext | null> => {
  const s = await auth.api.getSession({ headers: await headers() });
  if (!s) return null;

  const memberships = await prisma.member.findMany({
    where: { userId: s.user.id },
    include: { organization: true },
    orderBy: { createdAt: "asc" },
  });
  if (memberships.length === 0) return null;

  const active =
    memberships.find((m) => m.organizationId === s.session.activeOrganizationId) ?? memberships[0]!;
  const role = (["owner", "admin", "member"].includes(active.role) ? active.role : "member") as OrgRole;
  const u = s.user as typeof s.user & { isDemo?: boolean; locale?: string };

  return {
    user: { id: u.id, name: u.name, email: u.email, isDemo: Boolean(u.isDemo), locale: u.locale ?? "ru" },
    session: { id: s.session.id, token: s.session.token },
    org: {
      id: active.organization.id,
      name: active.organization.name,
      kind: active.organization.kind,
      city: active.organization.city,
      isDemo: active.organization.isDemo,
      demoExpiresAt: active.organization.demoExpiresAt,
      plan: active.organization.plan,
      planStatus: active.organization.planStatus,
    },
    member: { id: active.id, role, title: active.title },
    isHead: role === "owner" || role === "admin",
  };
});

/** Для страниц и Server Actions кабинета: без входа — на /login. */
export async function requireAuth(): Promise<AuthContext> {
  const ctx = await getAuthContext();
  if (!ctx) {
    // Вошёл, но не состоит в центре: законный представитель — в кабинет родителя; бывший участник центра
    // (убран из команды) — туда же: /parent объясняет «нет доступа» и даёт выйти, без входа по кругу через /login.
    const s = await auth.api.getSession({ headers: await headers() });
    if (s) redirect("/parent");
    redirect("/login");
  }
  return ctx;
}

/** Только руководитель/старший специалист. */
export async function requireHead(): Promise<AuthContext> {
  const ctx = await requireAuth();
  if (!ctx.isHead) notFound();
  return ctx;
}

/**
 * Условие Prisma для детей, доступных в контексте: своя организация; рядовой специалист — только свои дети.
 * Используйте во ВСЕХ запросах к Child (и через него — к оценкам и занятиям).
 */
export function childScope(ctx: AuthContext) {
  return ctx.isHead
    ? { organizationId: ctx.org.id }
    : { organizationId: ctx.org.id, specialistId: ctx.member.id };
}
