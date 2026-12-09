import type { Metadata } from "next";
import Link from "next/link";
import { CheckCircle2, UserPlus } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { ChildrenList, type ChildCardData } from "@/components/cabinet/children-list";
import { PageHeader } from "@/components/cabinet/ui";
import { Button } from "@/components/ui/button";
import { getAppLocale } from "@/i18n/locale";
import { requireAuth } from "@/lib/auth/context";
import { listChildren } from "@/lib/dal/children";
import { formatDate } from "@/lib/format";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("cabinet");
  return { title: t("children.title") };
}

export default async function ChildrenPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const ctx = await requireAuth();
  const [t, locale] = await Promise.all([getTranslations("cabinet"), getAppLocale()]);
  const now = new Date();
  // Сюда переводит удаление данных ребёнка по запросу (edit/actions.ts); в адресе — только флаг, без данных.
  const deleted = (await searchParams).deleted === "1";
  const children = await listChildren(ctx, now, locale);
  const items: ChildCardData[] = children.map((c) => ({
    id: c.id,
    displayName: c.displayName,
    ageText: c.ageText,
    coach: c.coach,
    goals: c.goals,
    constraints: c.constraints,
    status: c.status,
    levels: c.levels,
    lastLessonText: c.lastLessonAt ? formatDate(c.lastLessonAt, { locale, now }) : null,
    pausedCount: c.pausedCount,
  }));
  // «В работе» — только с действующим согласием: при остановленной обработке занятия не проводятся (как на главной).
  const inWork = children.filter((c) => c.status === "active").length;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <PageHeader
        title={t("children.title")}
        description={children.length > 0 ? t("children.subtitle", { count: inWork }) : t("children.subtitleEmpty")}
        actions={
          children.length > 0 ? (
            <Button asChild className="h-11 rounded-xl px-5">
              <Link href="/app/children/new">
                <UserPlus className="size-4" aria-hidden />
                {t("children.add")}
              </Link>
            </Button>
          ) : undefined
        }
      />
      {deleted && (
        <p role="status" className="flex items-start gap-2.5 rounded-xl border border-success/30 bg-success-soft/60 px-4 py-3 text-sm">
          <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />
          {t("dataRights.deleted")}
        </p>
      )}
      <ChildrenList items={items} />
    </div>
  );
}
