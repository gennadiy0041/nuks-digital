import type { Metadata } from "next";
import Link from "next/link";
import { UserPlus } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { ChildrenList, type ChildCardData } from "@/components/cabinet/children-list";
import { PageHeader } from "@/components/cabinet/ui";
import { Button } from "@/components/ui/button";
import { requireAuth } from "@/lib/auth/context";
import { listChildren } from "@/lib/dal/children";
import { formatDate } from "@/lib/format";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("cabinet");
  return { title: t("children.title") };
}

export default async function ChildrenPage() {
  const ctx = await requireAuth();
  const t = await getTranslations("cabinet");
  const now = new Date();
  const children = await listChildren(ctx, now);
  const items: ChildCardData[] = children.map((c) => ({
    id: c.id,
    displayName: c.displayName,
    ageText: c.ageText,
    coach: c.coach,
    goals: c.goals,
    constraints: c.constraints,
    status: c.status,
    levels: c.levels,
    lastLessonText: c.lastLessonAt ? formatDate(c.lastLessonAt, now) : null,
    pausedCount: c.pausedCount,
  }));
  const inWork = children.filter((c) => c.status !== "archived").length;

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
      <ChildrenList items={items} />
    </div>
  );
}
