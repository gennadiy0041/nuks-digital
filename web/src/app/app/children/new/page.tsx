import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { kzYearMonth } from "@/components/cabinet/child-rules";
import { NewChildForm } from "@/components/cabinet/new-child-form";
import { getRelationLabels } from "@/components/cabinet/relation-labels";
import { PageHeader } from "@/components/cabinet/ui";
import { requireAuth } from "@/lib/auth/context";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("cabinet");
  return { title: t("newChild.metaTitle") };
}

export default async function NewChildPage() {
  await requireAuth();
  const [t, relationLabels] = await Promise.all([getTranslations("cabinet"), getRelationLabels()]);
  // «Сегодня» считается на сервере: в клиентском рендере new Date() недопустим.
  const today = kzYearMonth(new Date());

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <nav aria-label={t("childHeader.breadcrumb")}>
        <ol className="flex items-center gap-1 text-sm text-muted-foreground">
          <li>
            <Link href="/app/children" className="inline-flex min-h-8 items-center rounded-md hover:text-foreground hover:underline">
              {t("children.title")}
            </Link>
          </li>
          <li aria-hidden>
            <ChevronRight className="size-4" />
          </li>
          <li aria-current="page" className="font-medium text-foreground">
            {t("newChild.title")}
          </li>
        </ol>
      </nav>
      <PageHeader title={t("newChild.title")} description={t("newChild.subtitle")} />
      <NewChildForm today={today} relationLabels={relationLabels} />
    </div>
  );
}
