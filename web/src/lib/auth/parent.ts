import "server-only";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { auth } from "@/lib/auth";
import { getAuthContext } from "@/lib/auth/context";
import { prisma } from "@/lib/db";

export interface GuardedChild {
  childId: string;
  relation: string;
  displayName: string;
  coach: string;
  organizationId: string;
  organizationName: string;
  /** active | archived | stopped (согласие отозвано — обработка остановлена) */
  status: string;
}

export interface ParentContext {
  user: { id: string; name: string; email: string };
  children: GuardedChild[];
}

/**
 * Кабинет родителя: пользователь и дети, к которым у него есть доступ как у законного представителя
 * (таблица child_guardian). Никаких других детей и никаких данных центра, кроме названия.
 */
export const getParentContext = cache(async (): Promise<ParentContext | null> => {
  const s = await auth.api.getSession({ headers: await headers() });
  if (!s) return null;
  const links = await prisma.childGuardian.findMany({
    where: { userId: s.user.id },
    include: { child: { include: { organization: { select: { name: true } } } } },
    orderBy: { createdAt: "asc" },
  });
  if (links.length === 0) return null;
  return {
    user: { id: s.user.id, name: s.user.name, email: s.user.email },
    children: links.map((l) => ({
      childId: l.childId,
      relation: l.relation,
      displayName: l.child.displayName,
      coach: l.child.coach,
      organizationId: l.child.organizationId,
      organizationName: l.child.organization.name,
      status: l.child.status,
    })),
  };
});

/** Для страниц и Server Actions кабинета родителя. Специалист без детей-подопечных уходит в свой кабинет. */
export async function requireParent(): Promise<ParentContext> {
  const ctx = await getParentContext();
  if (!ctx) {
    if (await getAuthContext()) redirect("/app");
    redirect("/login?next=/parent");
  }
  return ctx;
}

/** Ребёнок, к которому у родителя есть доступ; иначе 404 (не раскрываем, что такой ребёнок существует). */
export function getGuardedChild(ctx: ParentContext, childId: string): GuardedChild {
  const child = ctx.children.find((c) => c.childId === childId);
  if (!child) notFound();
  return child;
}
