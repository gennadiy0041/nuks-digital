import { requireAuth } from "@/lib/auth/context";
import { prisma } from "@/lib/db";

/** ЗАГЛУШКА: главную кабинета пишет агент «Кабинет». */
export default async function DashboardPage() {
  const ctx = await requireAuth();
  const children = await prisma.child.findMany({
    where: { organizationId: ctx.org.id },
    select: { id: true, displayName: true },
    orderBy: { createdAt: "asc" },
  });
  return (
    <div className="space-y-4">
      <h1 className="font-display text-2xl font-bold">Здравствуйте, {ctx.user.name}</h1>
      <ul className="list-disc pl-6">
        {children.map((c) => (
          <li key={c.id}>{c.displayName}</li>
        ))}
      </ul>
    </div>
  );
}
