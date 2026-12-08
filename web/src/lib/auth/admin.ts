import "server-only";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { auth } from "@/lib/auth";

/**
 * Администратор платформы (активация тарифов по заявкам). Список — переменная окружения ADMIN_EMAILS
 * (через запятую). Остальным раздел /admin отвечает 404.
 */
export async function requirePlatformAdmin(): Promise<{ id: string; email: string; name: string }> {
  const s = await auth.api.getSession({ headers: await headers() });
  const admins = (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  if (!s || !admins.includes(s.user.email.toLowerCase())) notFound();
  return { id: s.user.id, email: s.user.email, name: s.user.name };
}

export function isPlatformAdminEmail(email: string): boolean {
  return (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .includes(email.toLowerCase());
}
