import type { Metadata } from "next";
import { getLocale } from "next-intl/server";
import { toLang } from "@/components/lesson/format";
import { getParentT } from "@/components/parent/intl";
import { ParentChildView } from "@/components/parent/parent-child-view";
import { getGuardedChild, getParentContext } from "@/lib/auth/parent";
import { getGuardedChildRow, loadParentChildView, logParentView, requireParentPage } from "@/lib/dal/parents";
import { parseReportPeriod } from "@/lib/dal/reports";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const [{ id }, ctx, t] = await Promise.all([params, getParentContext(), getParentT("meta")]);
  // Имя — только законному представителю этого ребёнка; иначе общий заголовок (страница всё равно ответит 404).
  const child = ctx?.children.find((c) => c.childId === id);
  return { title: child ? child.displayName : t("title") };
}

/**
 * Ребёнок в кабинете родителя: отчёт простым языком, задания домой, согласие и права на данные.
 * Доступ: только законный представитель этого ребёнка (requireParent + getGuardedChild, иначе 404); открытие — в журнал.
 */
export default async function ParentChildPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const ctx = await requireParentPage();
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const guarded = getGuardedChild(ctx, id);
  const period = parseReportPeriod(sp.period);
  const now = new Date();

  const child = await getGuardedChildRow(guarded);
  const data = await loadParentChildView(child, guarded.organizationName, period, now, toLang(await getLocale()));
  await logParentView(ctx, guarded, { period: String(period) });

  return (
    <ParentChildView
      data={data}
      mode="parent"
      basePath={`/parent/children/${guarded.childId}`}
      signer={{ name: ctx.user.name, relation: guarded.relation }}
      welcome={sp.welcome === "1"}
      now={now}
    />
  );
}
